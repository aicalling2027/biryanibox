// Automation → the WhatsApp Automation module for the restaurant ERP.
//
// This is the admin-panel home of the standalone whatsappaotms product. The
// module keeps its own ten sub-sections behind one dashboard tab, and deep links
// work through the dashboard's URL (`?tab=automation&sub=inbox`).
import { useEffect, useMemo, useState } from 'react';
import {
  LayoutDashboard, Inbox as InboxIcon, Megaphone, FileText, Bot, Sparkles, BarChart3,
  MessageCircle, Users, Store, Phone, ShieldCheck, Copy, Check, RefreshCw, ArrowRight, Plug, Eye, EyeOff,
} from 'lucide-react';
import { whatsappAutomationAPI } from '../../services/api';
import {
  Pane, Field, INPUT, TEXTAREA, Status, Empty, Loading, Kpi, useLoader, useAction,
  Flash, Busy, timeAgo, prettyPhone,
} from './ui';
import { TemplatesPane, CampaignsPane, ChatBotsPane } from './panes-engagement';
import { InboxPane, AssistantPane, AnalyticsPane } from './panes-inbox';

export const AUTOMATION_SUBS = [
  { id: 'overview', label: 'Overview', icon: LayoutDashboard },
  { id: 'inbox', label: 'Inbox', icon: InboxIcon },
  { id: 'campaigns', label: 'Campaigns', icon: Megaphone },
  { id: 'templates', label: 'Templates', icon: FileText },
  { id: 'chatbots', label: 'Chat bots', icon: Bot },
  { id: 'assistant', label: 'AI Assistant', icon: Sparkles },
  { id: 'analytics', label: 'Analytics', icon: BarChart3 },
  { id: 'whatsapp', label: 'WhatsApp', icon: MessageCircle },
  { id: 'team', label: 'Team & Permission', icon: Users },
  { id: 'profile', label: 'Business Profile', icon: Store },
];

const subOf = (value) => (AUTOMATION_SUBS.some((item) => item.id === value) ? value : 'overview');

// ── Overview ────────────────────────────────────────────────────────────────

const OverviewPane = ({ overview, connected, go, reload }) => {
  const stats = overview?.stats || {};
  const account = overview?.account;
  const recent = overview?.recent_conversations || [];

  const steps = [
    { label: 'Connect your WhatsApp number', done: connected, target: 'whatsapp' },
    { label: 'Store the Meta App Secret that signs deliveries', done: Boolean(overview?.app_secret_configured), target: 'whatsapp' },
    { label: 'Save at least one message template', done: (stats.templates || 0) > 0, target: 'templates' },
    { label: 'Write the business facts the assistant may use', done: Boolean(overview?.ai_facts), target: 'assistant' },
    { label: 'Invite the team that answers chats', done: (stats.team_members || 0) > 0, target: 'team' },
  ];

  return (
    <Pane
      eyebrow="Automation"
      title="Overview"
      description="WhatsApp for this restaurant: the number customers message, the team that answers, and what runs without a person."
      actions={<button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={() => reload()}><RefreshCw size={13} /> Refresh</button>}
    >
      <div
        className="gl-panel"
        style={{
          background: connected ? 'linear-gradient(135deg, #FFFFFF 0%, #FFF7ED 100%)' : 'var(--gl-surface)',
          borderColor: connected ? 'var(--gl-accent-line)' : 'var(--gl-line)',
        }}
      >
        <div className="gl-row" style={{ justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
          <div className="gl-row" style={{ gap: 12, minWidth: 0 }}>
            <span style={{
              width: 42, height: 42, borderRadius: 14, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
              background: connected ? 'var(--gl-accent-soft)' : 'var(--gl-surface-sunken)',
              color: connected ? 'var(--gl-accent)' : 'var(--gl-ink-faint)',
            }}>
              <MessageCircle size={20} />
            </span>
            <div style={{ minWidth: 0 }}>
              <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
                <span style={{ fontWeight: 800, fontSize: 14, color: 'var(--gl-ink-strong)' }}>
                  {account?.verified_name || account?.business_name || 'WhatsApp Business'}
                </span>
                <Status value={account?.status || 'disconnected'} />
              </div>
              <span className="gl-mono" style={{ fontSize: 11.5, color: 'var(--gl-ink-muted)' }}>
                {account?.display_phone_number || (connected ? account?.phone_number_id : 'No number connected')}
              </span>
              {account?.last_error && (
                <p style={{ fontSize: 11.5, color: '#b91c1c', marginTop: 4 }}>{account.last_error}</p>
              )}
            </div>
          </div>
          <button type="button" className="gl-btn gl-btn-primary gl-btn-sm" onClick={() => go(connected ? 'inbox' : 'whatsapp')}>
            {connected ? <><InboxIcon size={13} /> Open inbox</> : <><Plug size={13} /> Connect number</>}
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
        <Kpi label="Contacts" value={stats.contacts ?? 0} icon={Users} />
        <Kpi label="Open chats" value={stats.open_conversations ?? 0} icon={InboxIcon} ink="var(--gl-accent-hover)" soft="var(--gl-accent-soft)" />
        <Kpi label="Unread" value={stats.unread ?? 0} icon={MessageCircle} ink="#b45309" soft="var(--gl-warning-soft)" />
        <Kpi label="Sent today" value={stats.outbound_today ?? 0} icon={Megaphone} ink="var(--gl-info)" soft="var(--gl-info-soft)" />
        <Kpi label="Campaigns" value={stats.campaigns ?? 0} icon={BarChart3} />
        <Kpi label="Active bots" value={stats.active_bots ?? 0} icon={Bot} ink="#15803d" soft="var(--gl-success-soft)" />
      </div>

      <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', alignItems: 'start' }}>
        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">Live</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>Recent conversations</h4>
            </div>
            <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => go('inbox')}>All <ArrowRight size={12} /></button>
          </div>

          {recent.length === 0 ? (
            <Empty icon={InboxIcon} title="No conversations yet" body="Messages land here once Meta delivers them to the webhook." />
          ) : (
            <div className="gl-stack" style={{ gap: 2 }}>
              {recent.map((row) => (
                <button
                  key={row._id}
                  type="button"
                  onClick={() => go('inbox')}
                  style={{ display: 'block', width: '100%', textAlign: 'left', padding: '9px 2px', borderBottom: '1px solid var(--gl-line)', background: 'none', cursor: 'pointer' }}
                >
                  <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8 }}>
                    <span style={{ fontSize: 13, fontWeight: 700, color: 'var(--gl-ink-strong)' }}>
                      {row.contact?.name || prettyPhone(row.contact?.phone)}
                    </span>
                    <span className="gl-muted" style={{ fontSize: 10.5 }}>{timeAgo(row.last_message_at)}</span>
                  </div>
                  <div className="gl-row" style={{ justifyContent: 'space-between', gap: 8, marginTop: 2 }}>
                    <span className="gl-muted" style={{ fontSize: 11.5, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {row.last_message?.body || 'No messages'}
                    </span>
                    {row.unread > 0 && <span className="gl-badge gl-badge--accent">{row.unread}</span>}
                  </div>
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="gl-panel">
          <div className="gl-panel-head">
            <div>
              <span className="gl-eyebrow">Setup</span>
              <h4 className="gl-h3" style={{ fontSize: 15 }}>What still needs doing</h4>
            </div>
          </div>
          <div className="gl-stack" style={{ gap: 8 }}>
            {steps.map((step) => (
              <button
                key={step.label}
                type="button"
                onClick={() => go(step.target)}
                className="gl-row"
                style={{ gap: 10, width: '100%', textAlign: 'left', padding: '8px 4px', background: 'none', cursor: 'pointer' }}
              >
                <span style={{
                  width: 18, height: 18, borderRadius: 999, flexShrink: 0, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: step.done ? 'var(--gl-success)' : 'var(--gl-surface-sunken)',
                  color: step.done ? '#fff' : 'var(--gl-ink-faint)',
                }}>
                  <Check size={11} />
                </span>
                <span style={{
                  fontSize: 12.5, fontWeight: 600,
                  color: step.done ? 'var(--gl-ink-faint)' : 'var(--gl-ink-strong)',
                  textDecoration: step.done ? 'line-through' : 'none',
                }}>
                  {step.label}
                </span>
              </button>
            ))}
          </div>
          <p className="gl-help" style={{ marginTop: 10 }}>
            Inbound messages arrive once the webhook URL from the WhatsApp screen is saved in Meta's app dashboard.
          </p>
        </div>
      </div>
    </Pane>
  );
};

// ── WhatsApp connection ─────────────────────────────────────────────────────

/** The server's value wins: only the deployment knows its own public origin. */
const webhookUrl = (fromServer) => {
  if (fromServer) return fromServer;
  const base = import.meta.env.VITE_API_URL || 'http://localhost:5000/api';
  return `${String(base).replace(/\/+$/, '')}/whatsapp-automation/webhook`;
};

/** Password-style field with a reveal toggle. The value lives in React state
 *  only until it is saved — never in localStorage, a URL, or a response. */
const SecretInput = ({ value, onChange, placeholder }) => {
  const [shown, setShown] = useState(false);

  return (
    <div style={{ position: 'relative' }}>
      <input
        className={INPUT}
        type={shown ? 'text' : 'password'}
        autoComplete="off"
        spellCheck={false}
        value={value}
        onChange={onChange}
        placeholder={placeholder}
        style={{ paddingRight: 38 }}
      />
      <button
        type="button"
        onClick={() => setShown((current) => !current)}
        aria-label={shown ? 'Hide value' : 'Show value'}
        aria-pressed={shown}
        style={{
          position: 'absolute', right: 6, top: '50%', transform: 'translateY(-50%)',
          display: 'flex', alignItems: 'center', justifyContent: 'center',
          width: 26, height: 26, border: 0, borderRadius: 8, background: 'none',
          color: 'var(--gl-ink-faint)', cursor: 'pointer',
        }}
      >
        {shown ? <EyeOff size={14} /> : <Eye size={14} />}
      </button>
    </div>
  );
};

const WhatsAppPane = ({ account, webhookUrl: configuredUrl, reload, go }) => {
  const { busy, flash, setFlash, run } = useAction();
  const [draft, setDraft] = useState(null);
  const [copied, setCopied] = useState('');

  useEffect(() => {
    if (!account) return;
    setDraft({
      business_name: account.business_name || '',
      phone_number_id: account.phone_number_id || '',
      waba_id: account.waba_id || '',
      meta_app_id: account.meta_app_id || '',
      app_secret: '',
      access_token: '',
      verify_token: '',
    });
  }, [account]);

  const save = async () => {
    const result = await run(
      () => whatsappAutomationAPI.updateAccount(draft),
      draft.app_secret.trim()
        ? 'Credentials saved — the App Secret is stored encrypted'
        : 'Credentials saved — verify the number next',
    );
    if (result) {
      // Drop the typed secret from component state; the server now reports it
      // only as "configured".
      setDraft((current) => (current ? { ...current, app_secret: '' } : current));
      reload();
    }
  };

  const verify = async () => {
    const result = await run(() => whatsappAutomationAPI.verifyAccount());
    if (result) reload();
  };

  const disconnect = async () => {
    const result = await run(() => whatsappAutomationAPI.disconnect(), 'WhatsApp disconnected');
    if (result) reload();
  };

  const copy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(''), 1600);
    } catch {
      setFlash({ tone: 'bad', text: 'The browser blocked clipboard access — select and copy the text instead' });
    }
  };

  if (!draft) return <Loading rows={4} />;

  const url = webhookUrl(configuredUrl);

  return (
    <Pane
      eyebrow="Channel"
      title="WhatsApp"
      description="The Meta Cloud API number this restaurant sends from. Credentials stay on the server and are never sent back to the browser."
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      <div className="gl-panel">
        <div className="gl-panel-head">
          <div>
            <span className="gl-eyebrow">Connection</span>
            <h4 className="gl-h3" style={{ fontSize: 15 }}>Phone number & credentials</h4>
          </div>
          <div className="gl-row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            {account?.has_app_secret && (
              <span className="gl-badge gl-badge--success"><ShieldCheck size={11} /> App Secret configured</span>
            )}
            <Status value={account?.status || 'disconnected'} />
          </div>
        </div>

        <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <Field label="Business name">
            <input className={INPUT} value={draft.business_name} onChange={(e) => setDraft({ ...draft, business_name: e.target.value })} placeholder="Biryani Box" />
          </Field>
          <Field label="Phone number ID" help="Meta → WhatsApp → API setup.">
            <input className={INPUT} value={draft.phone_number_id} onChange={(e) => setDraft({ ...draft, phone_number_id: e.target.value })} placeholder="123456789012345" />
          </Field>
          <Field label="WhatsApp Business Account ID">
            <input className={INPUT} value={draft.waba_id} onChange={(e) => setDraft({ ...draft, waba_id: e.target.value })} placeholder="987654321098765" />
          </Field>
        </div>

        <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
          <Field label="Meta App ID" help="App Dashboard → Settings → Basic. The numeric id shown above the secret.">
            <input
              className={INPUT}
              inputMode="numeric"
              value={draft.meta_app_id}
              onChange={(e) => setDraft({ ...draft, meta_app_id: e.target.value })}
              placeholder="1207473174896357"
            />
          </Field>
          <Field
            label="Meta App Secret"
            help={account?.has_app_secret
              ? 'App Secret configured. Leave blank to keep the stored one.'
              : 'Required: every inbound message is signature-checked against it, and deliveries are rejected until it is saved.'}
          >
            <SecretInput
              value={draft.app_secret}
              onChange={(e) => setDraft({ ...draft, app_secret: e.target.value })}
              placeholder={account?.has_app_secret ? '•••••••• (unchanged)' : '32 hex characters'}
            />
          </Field>
        </div>

        <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))' }}>
          <Field label="Access token" help={account?.has_access_token ? `A token is stored (${account.token_hint}). Leave blank to keep it.` : 'Permanent system-user token from Meta.'}>
            <input className={INPUT} type="password" autoComplete="off" value={draft.access_token} onChange={(e) => setDraft({ ...draft, access_token: e.target.value })} placeholder={account?.has_access_token ? '•••••••• (unchanged)' : 'EAAG…'} />
          </Field>
          <Field label="Webhook verify token" help={account?.has_verify_token ? 'A verify token is stored. Leave blank to keep it.' : 'Any secret you choose; Meta echoes it back during setup.'}>
            <input className={INPUT} type="password" autoComplete="off" value={draft.verify_token} onChange={(e) => setDraft({ ...draft, verify_token: e.target.value })} placeholder={account?.has_verify_token ? '•••••••• (unchanged)' : 'biryani-box-webhook'} />
          </Field>
        </div>

        <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          {account?.has_access_token && (
            <button type="button" className="gl-btn gl-btn-ghost" onClick={disconnect} disabled={busy}>Disconnect</button>
          )}
          <button type="button" className="gl-btn gl-btn-secondary" onClick={save} disabled={busy}><Busy busy={busy} /> Save credentials</button>
          <button type="button" className="gl-btn gl-btn-primary" onClick={verify} disabled={busy}>
            <ShieldCheck size={14} /> Verify with Meta
          </button>
        </div>

        {account?.display_phone_number && (
          <div className="gl-row" style={{ gap: 10, marginTop: 10, flexWrap: 'wrap' }}>
            <span className="gl-badge gl-badge--success"><Phone size={11} /> {account.display_phone_number}</span>
            {account.verified_name && <span className="gl-badge gl-badge--neutral">{account.verified_name}</span>}
            {account.quality_rating && <span className="gl-badge gl-badge--info">Quality: {account.quality_rating}</span>}
            <span className="gl-help">Verified {timeAgo(account.verified_at)}</span>
          </div>
        )}
      </div>

      <div className="gl-panel">
        <div className="gl-panel-head">
          <div>
            <span className="gl-eyebrow">Meta app</span>
            <h4 className="gl-h3" style={{ fontSize: 15 }}>Callback URL</h4>
          </div>
        </div>

        <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <code className="gl-mono" style={{ flex: 1, minWidth: 220, padding: '8px 10px', borderRadius: 'var(--gl-r-sm)', background: 'var(--gl-surface-sunken)', border: '1px solid var(--gl-line)', fontSize: 11.5, wordBreak: 'break-all' }}>
            {url}
          </code>
          <button type="button" className="gl-btn gl-btn-secondary gl-btn-sm" onClick={() => copy(url, 'url')}>
            {copied === 'url' ? <><Check size={13} /> Copied</> : <><Copy size={13} /> Copy</>}
          </button>
        </div>

        <p className="gl-help" style={{ marginTop: 8 }}>
          Paste this into Meta → App → WhatsApp → Configuration → Callback URL, subscribe to the <strong>messages</strong> field,
          then use the verify token above. Meta needs a public HTTPS address — a localhost URL only works through a tunnel.
        </p>

        <ol className="gl-muted" style={{ fontSize: 12, marginTop: 8, paddingLeft: 18, lineHeight: 1.9 }}>
          <li>Save the phone number id, WABA id and access token above.</li>
          <li>Add the callback URL in Meta and subscribe to <code className="gl-mono">messages</code>.</li>
          <li>Press <strong>Verify with Meta</strong> — the card turns green when the token works.</li>
          <li>Send a WhatsApp to your number; it should appear in the <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" style={{ padding: '0 4px' }} onClick={() => go('inbox')}>Inbox</button>.</li>
        </ol>
      </div>
    </Pane>
  );
};

// ── Team & permissions ──────────────────────────────────────────────────────

const ROLES = [
  { value: 'admin', label: 'Admin — full control' },
  { value: 'agent', label: 'Agent — inbox & contacts' },
  { value: 'viewer', label: 'Viewer — read only' },
];

const TeamPane = () => {
  const { data, loading, error, reload } = useLoader(() => whatsappAutomationAPI.team.list());
  const candidates = useLoader(() => whatsappAutomationAPI.team.candidates());
  const { busy, flash, setFlash, run } = useAction();
  const [pick, setPick] = useState('');
  const [role, setRole] = useState('agent');

  const rows = data || [];
  const available = candidates.data || [];

  const add = async () => {
    if (!pick) { setFlash({ tone: 'bad', text: 'Pick a staff member first' }); return; }
    const result = await run(() => whatsappAutomationAPI.team.add({ user_id: pick, role }), 'Added to the WhatsApp team');
    if (result) { setPick(''); reload(); candidates.reload(); }
  };

  const changeRole = async (row, next) => {
    const result = await run(() => whatsappAutomationAPI.team.updateRole(row._id, next), 'Role updated');
    if (result) reload(true);
  };

  const remove = async (row) => {
    const result = await run(async () => {
      await whatsappAutomationAPI.team.remove(row._id);
      await reload(true);
      await candidates.reload(true);
    }, 'Removed from the WhatsApp team');
    return result;
  };

  return (
    <Pane
      eyebrow="Access"
      title="Team & permission"
      description="Who may answer WhatsApp chats. This list is separate from ERP logins — a waiter can be an agent here without gaining any other admin screen."
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      <div className="gl-panel">
        <div className="gl-panel-head">
          <div>
            <span className="gl-eyebrow">Invite</span>
            <h4 className="gl-h3" style={{ fontSize: 15 }}>Add a staff member</h4>
          </div>
        </div>
        <div className="gl-row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <select className={INPUT} style={{ flex: 1, minWidth: 200 }} value={pick} onChange={(e) => setPick(e.target.value)}>
            <option value="">{available.length ? 'Choose a staff member' : 'Everyone active is already added'}</option>
            {available.map((user) => (
              <option key={user._id} value={user._id}>{user.name} · {user.role}</option>
            ))}
          </select>
          <select className={INPUT} style={{ width: 220 }} value={role} onChange={(e) => setRole(e.target.value)}>
            {ROLES.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
          </select>
          <button type="button" className="gl-btn gl-btn-primary" onClick={add} disabled={busy || !pick}><Busy busy={busy} /> Add</button>
        </div>
      </div>

      {loading && !rows.length ? <Loading /> : error ? (
        <Empty icon={Users} title="Could not load the team" body={error} />
      ) : rows.length === 0 ? (
        <Empty icon={Users} title="Nobody on the WhatsApp team yet" body="Add the people who answer customer chats." />
      ) : (
        <div className="gl-table-wrap">
          <table className="gl-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>ERP role</th>
                <th>WhatsApp role</th>
                <th aria-label="Actions" />
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row._id}>
                  <td>
                    <div style={{ fontWeight: 700, color: 'var(--gl-ink-strong)' }}>{row.name}</div>
                    <div className="gl-muted" style={{ fontSize: 11 }}>{row.email || '—'}</div>
                  </td>
                  <td>
                    <span className="gl-badge gl-badge--neutral">{row.erp_role || 'removed'}</span>
                  </td>
                  <td>
                    <select className={INPUT} style={{ maxWidth: 190, height: 32, fontSize: 12 }} value={row.role} onChange={(e) => changeRole(row, e.target.value)}>
                      {ROLES.map((option) => <option key={option.value} value={option.value}>{option.value}</option>)}
                    </select>
                  </td>
                  <td>
                    <div className="gl-row" style={{ justifyContent: 'flex-end' }}>
                      <button type="button" className="gl-btn gl-btn-ghost gl-btn-sm" onClick={() => remove(row)} aria-label={`Remove ${row.name}`}>Remove</button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="gl-panel">
        <p className="gl-help">
          <strong>Admin</strong> manages the number, templates and campaigns. <strong>Agent</strong> answers the inbox and edits contacts.
          <strong> Viewer</strong> can read everything but change nothing. These labels are recorded for the WhatsApp module; ERP permissions are unchanged.
        </p>
      </div>
    </Pane>
  );
};

// ── Business profile ────────────────────────────────────────────────────────

const ProfilePane = () => {
  const { data, loading, error, reload } = useLoader(() => whatsappAutomationAPI.getProfile());
  const { busy, flash, setFlash, run } = useAction();
  const [draft, setDraft] = useState(null);

  useEffect(() => {
    if (!data) return;
    setDraft({
      display_name: data.display_name || '',
      about: data.about || '',
      address: data.address || '',
      hours: data.hours || '',
      website: data.website || '',
    });
  }, [data]);

  const save = async () => {
    const result = await run(() => whatsappAutomationAPI.updateProfile(draft));
    if (result) {
      if (result.synced) setFlash({ tone: 'ok', text: 'Saved and pushed to WhatsApp' });
      else if (result.sync_error) setFlash({ tone: 'bad', text: `Saved here, but Meta rejected the push: ${result.sync_error}` });
      else setFlash({ tone: 'ok', text: 'Saved — connect the number to publish it to WhatsApp' });
      reload(true);
    }
  };

  if (loading && !draft) return <Loading rows={4} />;
  if (error) return <Empty icon={Store} title="Could not load the profile" body={error} />;
  if (!draft) return null;

  return (
    <Pane
      eyebrow="Identity"
      title="Business profile"
      description="What customers see when they open the chat. Values are stored here; they are pushed to Meta whenever the number is connected."
    >
      <Flash flash={flash} onDismiss={() => setFlash(null)} />

      <div className="gl-panel">
        <div className="gl-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))' }}>
          <Field label="Display name">
            <input className={INPUT} value={draft.display_name} onChange={(e) => setDraft({ ...draft, display_name: e.target.value })} placeholder="Biryani Box" />
          </Field>
          <Field label="Website">
            <input className={INPUT} value={draft.website} onChange={(e) => setDraft({ ...draft, website: e.target.value })} placeholder="https://biriyani-box.com" />
          </Field>
        </div>

        <Field label="About" help="Up to 139 characters — the line under your name in WhatsApp.">
          <input className={INPUT} value={draft.about} onChange={(e) => setDraft({ ...draft, about: e.target.value })} placeholder="Slow-cooked biryani, since 2019." />
        </Field>

        <Field label="Address">
          <input className={INPUT} value={draft.address} onChange={(e) => setDraft({ ...draft, address: e.target.value })} placeholder="12, Anna Nagar Main Road, Chennai" />
        </Field>

        <Field label="Opening hours" help="Free text; also used by the assistant when it answers timing questions.">
          <textarea className={TEXTAREA} rows={2} value={draft.hours} onChange={(e) => setDraft({ ...draft, hours: e.target.value })} placeholder="Every day, 11:00 – 23:00" />
        </Field>

        <div className="gl-row" style={{ justifyContent: 'flex-end' }}>
          <button type="button" className="gl-btn gl-btn-primary" onClick={save} disabled={busy}><Busy busy={busy} /> Save profile</button>
        </div>
      </div>
    </Pane>
  );
};

// ── Module shell ────────────────────────────────────────────────────────────

export default function WhatsAppAutomation({ initialSub, onSubChange }) {
  const [sub, setSub] = useState(subOf(initialSub));

  // The dashboard owns the URL; when it changes (back/forward, deep link) follow it.
  useEffect(() => {
    const next = subOf(initialSub);
    setSub((current) => (current === next ? current : next));
  }, [initialSub]);

  const go = (next) => {
    setSub(next);
    if (onSubChange) onSubChange(next);
  };

  // One context load serves the shell: connection state for the banners and the
  // template list the campaign editor needs.
  const context = useLoader(
    () => Promise.all([whatsappAutomationAPI.overview(), whatsappAutomationAPI.templates.list()])
      .then(([overview, templates]) => ({
        overview: overview.data,
        templates: templates.data,
      })),
    [],
  );

  const overview = context.data?.overview;
  const templates = context.data?.templates || [];
  const account = overview?.account;
  const connected = Boolean(account?.phone_number_id && account?.has_access_token);

  const active = useMemo(() => AUTOMATION_SUBS.find((item) => item.id === sub) || AUTOMATION_SUBS[0], [sub]);

  const pane = (() => {
    switch (sub) {
      case 'inbox':
        return <InboxPane connected={connected} />;
      case 'campaigns':
        return <CampaignsPane templates={templates} connected={connected} />;
      case 'templates':
        return <TemplatesPane />;
      case 'chatbots':
        return <ChatBotsPane />;
      case 'assistant':
        return <AssistantPane />;
      case 'analytics':
        return <AnalyticsPane />;
      case 'whatsapp':
        return <WhatsAppPane account={account} webhookUrl={overview?.webhook_url} reload={() => context.reload(true)} go={go} />;
      case 'team':
        return <TeamPane />;
      case 'profile':
        return <ProfilePane />;
      default:
        return (
          <OverviewPane
            overview={overview}
            connected={connected}
            go={go}
            reload={() => context.reload()}
          />
        );
    }
  })();

  return (
    <div className="gl-page" style={{ padding: 0 }}>
      <div className="gl-stack" style={{ gap: 14 }}>
        {/* Module nav — a scrollable chip rail keeps ten screens reachable on a phone. */}
        <div
          style={{
            position: 'sticky', top: 0, zIndex: 5, padding: '8px 0',
            background: 'linear-gradient(180deg, #F8FAFC 70%, rgba(248,250,252,0))',
          }}
        >
          <div className="gl-row" style={{ gap: 6, overflowX: 'auto', paddingBottom: 6 }} role="tablist" aria-label="Automation sections">
            {AUTOMATION_SUBS.map((item) => {
              const Icon = item.icon;
              const selected = item.id === sub;
              return (
                <button
                  key={item.id}
                  type="button"
                  role="tab"
                  aria-selected={selected}
                  onClick={() => go(item.id)}
                  className={`gl-chip gl-chip--interactive ${selected ? 'is-active' : ''}`}
                  style={{ flexShrink: 0, height: 30, fontSize: 12, fontWeight: selected ? 700 : 600 }}
                >
                  <Icon size={13} />
                  {item.label}
                  {item.id === 'inbox' && (overview?.stats?.unread || 0) > 0 && (
                    <span style={{ background: 'var(--gl-accent)', color: '#fff', fontSize: 9, fontWeight: 800, borderRadius: 999, padding: '0 5px' }}>
                      {overview.stats.unread}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>

        {context.error && !context.data ? (
          <Empty icon={Plug} title="Could not reach the automation API" body={context.error} />
        ) : context.loading && !context.data ? (
          <Loading rows={4} />
        ) : pane}
      </div>
    </div>
  );
}
