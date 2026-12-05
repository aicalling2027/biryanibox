// WhatsApp Cloud API + AI assistant helpers for the Automation module.
//
// The standalone whatsappaotms product talks to Meta through a NestJS
// MetaGraph class with resumable uploads, coexistence sync and template
// analytics. This restaurant build keeps only the calls the admin panel
// actually drives: verify a number, send text/template, update the business
// profile and ask the assistant for a reply. Every call is scoped to the
// single stored account row, because the restaurant is one workspace.

const prisma = require('../config/prisma');

const GRAPH_BASE = (process.env.META_GRAPH_BASE_URL || 'https://graph.facebook.com').replace(/\/+$/, '');
const GRAPH_VERSION = process.env.META_GRAPH_VERSION || 'v20.0';

/** Meta answers slowly on a bad day; never let a request hang the API. */
const TIMEOUT_MS = 12000;

/** A failure that carries the code the UI classifies on. */
class WhatsappError extends Error {
  constructor(message, code = 'WHATSAPP_ERROR') {
    super(message);
    this.name = 'WhatsappError';
    this.code = code;
  }
}

/** Meta wants bare digits with the country code, never `+` or spaces. */
const normalizePhone = (raw) => String(raw || '').replace(/\D/g, '');

/** The singleton account row, created on first read. */
const getAccount = async () => {
  const existing = await prisma.whatsAppAccount.findFirst();
  return existing || prisma.whatsAppAccount.create({ data: {} });
};

const graphUrl = (path) =>
  `${GRAPH_BASE}/${encodeURIComponent(GRAPH_VERSION)}/${path.split('/').map(encodeURIComponent).join('/')}`;

/**
 * One Graph call. The token travels in the Authorization header so it cannot
 * leak into proxy logs; Meta's error sentence is surfaced instead of "HTTP 400".
 */
const graphRequest = async (path, { method = 'GET', token, body, query } = {}) => {
  const url = new URL(graphUrl(path));
  for (const [key, value] of Object.entries(query || {})) {
    if (value !== undefined && value !== null) url.searchParams.set(key, String(value));
  }

  const headers = { accept: 'application/json' };
  if (token) headers.authorization = `Bearer ${token}`;
  if (body !== undefined) headers['content-type'] = 'application/json';

  let response;
  try {
    response = await fetch(url, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    const reason = err?.name === 'TimeoutError' || err?.name === 'AbortError'
      ? `no answer within ${TIMEOUT_MS / 1000}s`
      : err?.message || 'unknown network failure';
    throw new WhatsappError(`Could not reach Meta: ${reason}`, 'META_UNREACHABLE');
  }

  const text = await response.text();
  let payload = null;
  try { payload = text ? JSON.parse(text) : null; } catch { payload = null; }

  if (!response.ok) {
    const detail = payload?.error?.error_data?.details
      || payload?.error?.message
      || text.slice(0, 200)
      || response.statusText;
    throw new WhatsappError(`Meta rejected the call: ${detail}`, 'META_REJECTED');
  }

  if (payload === null) throw new WhatsappError('Meta returned a body that is not JSON', 'META_BAD_RESPONSE');
  return payload;
};

/** Throws unless the row holds a number id and a token. */
const requireConnected = (account) => {
  if (!account?.phone_number_id || !account?.access_token) {
    throw new WhatsappError('WhatsApp is not connected yet. Add the phone number id and access token first.', 'WHATSAPP_NOT_CONNECTED');
  }
};

/** Reads the number back from Meta — proof the credentials really work. */
const verifyAccount = async (account) => {
  requireConnected(account);
  const payload = await graphRequest(account.phone_number_id, {
    token: account.access_token,
    query: { fields: 'id,display_phone_number,verified_name,quality_rating,platform_type' },
  });
  return {
    display_phone_number: payload.display_phone_number || null,
    verified_name: payload.verified_name || null,
    quality_rating: payload.quality_rating || null,
    platform_type: payload.platform_type || null,
  };
};

/** Fire-and-forget safe: records the failure on the account row so the UI says why. */
const noteFailure = async (accountId, message) => {
  try {
    await prisma.whatsAppAccount.update({
      where: { id: accountId },
      data: { status: 'error', last_error: String(message || '').slice(0, 500) },
    });
  } catch { /* the account row may be gone mid-request */ }
};

/** A plain text message. Returns Meta's `wamid` when it answers with one. */
const sendText = async (account, to, text) => {
  requireConnected(account);
  const body = String(text || '').trim();
  if (!body) throw new WhatsappError('A message needs text', 'EMPTY_MESSAGE');

  const payload = await graphRequest(`${account.phone_number_id}/messages`, {
    method: 'POST',
    token: account.access_token,
    body: {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: normalizePhone(to),
      type: 'text',
      text: { preview_url: false, body: body.slice(0, 4096) },
    },
  });

  return payload?.messages?.[0]?.id || null;
};

/**
 * Sends an approved template. `variables` fill `{{1}}`, `{{2}}` … in order;
 * Meta rejects a mismatch, so the count is the template's, never the caller's.
 */
const sendTemplate = async (account, to, template, variables = []) => {
  requireConnected(account);
  if (!template?.name) throw new WhatsappError('Pick a template before sending', 'TEMPLATE_REQUIRED');

  const components = variables.length
    ? [{ type: 'body', parameters: variables.map((value) => ({ type: 'text', text: String(value) })) }]
    : [];

  const payload = await graphRequest(`${account.phone_number_id}/messages`, {
    method: 'POST',
    token: account.access_token,
    body: {
      messaging_product: 'whatsapp',
      recipient_type: 'individual',
      to: normalizePhone(to),
      type: 'template',
      template: {
        name: template.name,
        language: { code: template.language || 'en' },
        ...(components.length ? { components } : {}),
      },
    },
  });

  return payload?.messages?.[0]?.id || null;
};

/** Pushes the stored profile to the number customers see. */
const pushProfile = async (account, profile) => {
  requireConnected(account);
  await graphRequest(`${account.phone_number_id}/whatsapp_business_profile`, {
    method: 'POST',
    token: account.access_token,
    body: {
      messaging_product: 'whatsapp',
      about: String(profile.about || '').slice(0, 139),
      address: String(profile.address || '').slice(0, 256),
      description: String(profile.about || '').slice(0, 512),
      websites: profile.website ? [profile.website] : [],
      vertical: 'RESTAURANT',
    },
  });
  return true;
};

// ── AI assistant ─────────────────────────────────────────────────────────────
// The standalone app reads OPENAI_API_KEY or OPEN_ROUTER_API_KEY. This build
// accepts the same two names so an operator can paste a key into .env without
// touching code; with neither set the assistant answers from the stored
// knowledge base instead of pretending a model is configured.

const aiKey = () => (process.env.OPENAI_API_KEY || process.env.OPENROUTER_API_KEY || '').trim();

const aiVendor = () => {
  if ((process.env.OPENAI_API_KEY || '').trim()) {
    return {
      name: 'OpenAI',
      base: (process.env.OPENAI_BASE_URL || 'https://api.openai.com/v1').replace(/\/+$/, ''),
      model: process.env.OPENAI_MODEL || 'gpt-4o-mini',
      key: process.env.OPENAI_API_KEY.trim(),
    };
  }
  if ((process.env.OPENROUTER_API_KEY || '').trim()) {
    return {
      name: 'OpenRouter',
      base: (process.env.OPENROUTER_BASE_URL || 'https://openrouter.ai/api/v1').replace(/\/+$/, ''),
      model: process.env.OPENROUTER_MODEL || 'openrouter/free',
      key: process.env.OPENROUTER_API_KEY.trim(),
    };
  }
  return null;
};

const aiConfigured = () => aiKey().length > 0;

/**
 * Removes every path in a leading `[label]` that the extractive fallback uses
 * to pick the best knowledge line. Kept tiny — this is not a RAG pipeline.
 */
const knowledgeLines = (knowledge) =>
  String(knowledge || '')
    .split(/\r?\n/)
    .map((line) => line.replace(/^[-*•]\s*/, '').trim())
    .filter(Boolean);

/** Keyword overlap picks the knowledge line that shares the most words. */
const fallbackAnswer = (question, settings, businessName) => {
  const lines = knowledgeLines(settings.knowledge);
  const asked = new Set(
    String(question || '').toLowerCase().split(/[^a-z0-9\u0900-\u097F]+/).filter((w) => w.length > 2),
  );

  let best = null;
  let bestScore = 0;
  for (const line of lines) {
    const words = line.toLowerCase().split(/[^a-z0-9\u0900-\u097F]+/).filter((w) => w.length > 2);
    const score = words.reduce((total, word) => total + (asked.has(word) ? 1 : 0), 0);
    if (score > bestScore) { best = line; bestScore = score; }
  }

  const greeting = settings.greeting ? `${settings.greeting}\n\n` : '';
  if (best) return `${greeting}${best}`;

  const name = businessName || 'Biryani Box';
  return `${greeting}Thanks for reaching out to ${name}. Our team will reply shortly — you can also call us or order from the website.`;
};

/**
 * Asks the model for a reply, or returns the knowledge fallback.
 * `history` is oldest-first `{ direction, body }` rows from the conversation.
 */
const aiReply = async ({ question, settings, history = [], businessName }) => {
  const vendor = aiVendor();
  if (!vendor) {
    return {
      ok: true,
      configured: false,
      provider: 'knowledge-base',
      text: fallbackAnswer(question, settings, businessName),
    };
  }

  const tone = settings.ai_tone || 'friendly';
  const system = [
    `You are the WhatsApp assistant for ${businessName || 'Biryani Box'}, a restaurant.`,
    `Tone: ${tone}. Keep answers under 90 words, warm and specific.`,
    'Never invent prices, offers or delivery times that are not in the facts below.',
    settings.business_hours_only ? 'If asked outside opening hours, say the team will reply when it opens.' : '',
    settings.knowledge ? `Business facts:\n${knowledgeLines(settings.knowledge).join('\n')}` : '',
  ].filter(Boolean).join('\n\n');

  const turns = history.slice(-10).map((row) => ({
    role: row.direction === 'out' ? 'assistant' : 'user',
    content: String(row.body || '').slice(0, 1000),
  }));

  let response;
  try {
    response = await fetch(`${vendor.base}/chat/completions`, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${vendor.key}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        model: vendor.model,
        temperature: 0.4,
        max_tokens: 400,
        messages: [
          { role: 'system', content: system },
          ...turns,
          { role: 'user', content: String(question || '').slice(0, 2000) },
        ],
      }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch (err) {
    return {
      ok: false,
      configured: true,
      provider: vendor.name,
      text: fallbackAnswer(question, settings, businessName),
      detail: err?.name === 'TimeoutError' ? `${vendor.name} did not answer in time.` : `${vendor.name} could not be reached.`,
    };
  }

  if (!response.ok) {
    return {
      ok: false,
      configured: true,
      provider: vendor.name,
      text: fallbackAnswer(question, settings, businessName),
      detail: `${vendor.name} answered ${response.status}.`,
    };
  }

  const payload = await response.json().catch(() => null);
  const text = String(payload?.choices?.[0]?.message?.content || '').trim();

  if (!text) {
    return {
      ok: false,
      configured: true,
      provider: vendor.name,
      text: fallbackAnswer(question, settings, businessName),
      detail: 'The model returned no text.',
    };
  }

  return { ok: true, configured: true, provider: vendor.name, text };
};

/** Keyword bots run before the assistant — they are deterministic on purpose. */
const matchBot = async (text) => {
  const body = String(text || '').toLowerCase();
  const bots = await prisma.whatsAppBot.findMany({ where: { enabled: true } });

  const byKeyword = bots
    .filter((bot) => bot.trigger_type === 'keyword' && bot.keyword.trim())
    .find((bot) => body.includes(bot.keyword.trim().toLowerCase()));
  if (byKeyword) return byKeyword;

  // `any` bots answer when nothing else matches; `new_contact` is handled by
  // the caller because only it knows whether the contact is new.
  return bots.find((bot) => bot.trigger_type === 'any') || null;
};

module.exports = {
  WhatsappError,
  normalizePhone,
  getAccount,
  verifyAccount,
  noteFailure,
  sendText,
  sendTemplate,
  pushProfile,
  aiConfigured,
  aiVendor,
  aiReply,
  fallbackAnswer,
  matchBot,
};
