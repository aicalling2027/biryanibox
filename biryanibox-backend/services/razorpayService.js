// Razorpay integration without the SDK: Node 18+ ships fetch and crypto, so the
// two calls we need (create order, fetch payment) are a Basic-auth fetch, and
// both signatures are HMAC-SHA256. Fewer dependencies to audit, same wire format.
const crypto = require('crypto');

const API_BASE = 'https://api.razorpay.com/v1';

const keyId     = () => String(process.env.RAZORPAY_KEY_ID || '').trim();
const keySecret = () => String(process.env.RAZORPAY_KEY_SECRET || '').trim();
const hookSecret = () => String(process.env.RAZORPAY_WEBHOOK_SECRET || '').trim();

const isConfigured = () => Boolean(keyId() && keySecret());
const isWebhookConfigured = () => Boolean(hookSecret());

/** Constant-time comparison that tolerates different lengths. */
const safeEqualHex = (expected, received) => {
  const a = Buffer.from(String(expected), 'utf8');
  const b = Buffer.from(String(received || ''), 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
};

const authHeader = () =>
  `Basic ${Buffer.from(`${keyId()}:${keySecret()}`).toString('base64')}`;

/**
 * Small wrapper around the REST API. Razorpay puts the useful message in
 * error.description, so surface that instead of a bare status code.
 */
const call = async (path, { method = 'GET', body } = {}) => {
  if (!isConfigured()) {
    const err = new Error('Razorpay is not configured');
    err.statusCode = 503;
    err.code = 'PAYMENTS_NOT_CONFIGURED';
    throw err;
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        Authorization: authHeader(),
        'Content-Type': 'application/json',
      },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(12000),
    });
  } catch (networkErr) {
    const err = new Error('Could not reach Razorpay. Check the connection and try again.');
    err.statusCode = 502;
    err.code = 'PAYMENT_PROVIDER_UNREACHABLE';
    throw err;
  }

  let data = {};
  try { data = await res.json(); } catch { data = {}; }

  if (!res.ok) {
    const err = new Error(
      data?.error?.description
      || (res.status === 401 ? 'Razorpay rejected the API keys' : `Razorpay returned ${res.status}`),
    );
    err.statusCode = res.status >= 500 ? 502 : 400;
    err.code = 'PAYMENT_PROVIDER_ERROR';
    err.provider = data?.error || null;
    throw err;
  }
  return data;
};

/** Create a provider order. `amount` is in paise. */
const createOrder = ({ amount, currency = 'INR', receipt, notes }) =>
  call('/orders', {
    method: 'POST',
    body: { amount, currency, receipt, notes, payment_capture: 1 },
  });

/** Read a payment so the amount and captured state are confirmed server-side. */
const fetchPayment = (paymentId) => call(`/payments/${encodeURIComponent(paymentId)}`);

/**
 * Checkout hands back three values; the signature proves Razorpay produced them
 * for OUR key pair, so a client cannot invent a successful payment.
 */
const verifyCheckoutSignature = ({ razorpay_order_id, razorpay_payment_id, razorpay_signature }) => {
  if (!isConfigured()) return false;
  if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) return false;
  const expected = crypto
    .createHmac('sha256', keySecret())
    .update(`${razorpay_order_id}|${razorpay_payment_id}`)
    .digest('hex');
  return safeEqualHex(expected, razorpay_signature);
};

/** Webhooks sign the raw request body with a separate secret. */
const verifyWebhookSignature = (rawBody, signature) => {
  if (!isWebhookConfigured() || !signature || !rawBody) return false;
  const expected = crypto
    .createHmac('sha256', hookSecret())
    .update(rawBody)
    .digest('hex');
  return safeEqualHex(expected, signature);
};

module.exports = {
  isConfigured,
  isWebhookConfigured,
  keyId,
  createOrder,
  fetchPayment,
  verifyCheckoutSignature,
  verifyWebhookSignature,
};
