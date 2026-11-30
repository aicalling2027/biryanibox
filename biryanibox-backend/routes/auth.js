const express = require('express');
const router  = express.Router();
const crypto  = require('crypto');
const nodemailer = require('nodemailer');
const { Resend } = require('resend');
const User    = require('../models/User');
const { protect } = require('../middleware/auth');

// ─── Roles ────────────────────────────────────────────────────────────────────
// Roles the rest of the API actually authorizes (see middleware/auth.js and the
// routes). Anything outside this list would get a dashboard it cannot load.
const SELF_SERVICE_ROLES = ['customer', 'waiter', 'chef', 'delivery'];
const PRIVILEGED_ROLES   = ['owner', 'manager'];

// Older clients/UIs used other names for the same job. They are mapped onto the
// canonical role so a signup can never land on a role no route authorizes.
const ROLE_ALIASES = { staff: 'waiter', captain: 'waiter', rider: 'delivery' };

// Escape hatch for demos/seeding where self-signup of privileged roles is wanted.
const privilegedSignupAllowed = () => process.env.ALLOW_PRIVILEGED_SIGNUP === 'true';

// ─── Helpers ──────────────────────────────────────────────────────────────────
const normalizeEmail = (value) => (typeof value === 'string' ? value.trim().toLowerCase() : '');
const isValidEmail   = (value) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value || '');

// Password stored for signups that have not verified their OTP yet. It is
// random, so a pending account can never be signed into before verification.
const pendingPassword = () => `pending-${crypto.randomBytes(24).toString('hex')}`;

// Returns the role a self-signup may take, or null when a privileged role was
// requested and the escape hatch is off.
const resolveSignupRole = (role) => {
  const requested = ROLE_ALIASES[role] || role;
  if (PRIVILEGED_ROLES.includes(requested)) return privilegedSignupAllowed() ? requested : null;
  return SELF_SERVICE_ROLES.includes(requested) ? requested : 'customer';
};

const escapeHtml = (value = '') =>
  String(value).replace(/[&<>"']/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[ch]));

const safeEqual = (a = '', b = '') => {
  const bufA = Buffer.from(String(a));
  const bufB = Buffer.from(String(b));
  return bufA.length === bufB.length && crypto.timingSafeEqual(bufA, bufB);
};

const isExpired = (date) => !date || new Date(date).getTime() < Date.now();

// Single shape for every endpoint that returns a session.
const authPayload = (user) => ({
  id:             user._id,
  name:           user.name,
  first_name:     user.first_name,
  last_name:      user.last_name,
  email:          user.email,
  phone:          user.phone,
  role:           user.role,
  loyalty_points: user.loyalty_points,
  total_spent:    user.total_spent,
  reward_coupons: user.reward_coupons,
  avatar_url:     user.avatar_url,
});

// ─── Email delivery ───────────────────────────────────────────────────────────
// Two providers are supported: Resend (needs a verified sending domain) and
// Gmail SMTP (works for any recipient with an app password). Whichever is
// healthy delivers the message, so a Resend domain problem can never block OTPs.
let resendClient   = null;
let smtpTransport  = null;

const getResendClient = () => {
  if (!process.env.RESEND_API_KEY) return null;
  if (!resendClient) resendClient = new Resend(process.env.RESEND_API_KEY);
  return resendClient;
};

const getSmtpTransport = () => {
  if (!process.env.SMTP_HOST || !process.env.SMTP_USER || !process.env.SMTP_PASS) return null;
  if (!smtpTransport) {
    smtpTransport = nodemailer.createTransport({
      host:   process.env.SMTP_HOST,
      port:   Number(process.env.SMTP_PORT || 587),
      secure: process.env.SMTP_SECURE === 'true',
      auth:   { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS },
    });
  }
  return smtpTransport;
};

// Resend reports API failures in the returned `error` field instead of throwing,
// so a plain try/catch would silently swallow "domain not verified" and similar.
const sendViaResend = async ({ to, subject, html }) => {
  const client = getResendClient();
  if (!client) return false;

  const { data, error } = await client.emails.send({
    from: process.env.RESEND_FROM || 'Biryani Box <no-reply@biriyani-box.com>',
    to,
    subject,
    html,
  });
  if (error) throw new Error(error.message || 'Resend rejected the request');

  console.log(`[Email] "${subject}" sent to ${to} via resend (${data?.id || 'no id'})`);
  return true;
};

// Gmail requires the From address to be the authenticated account or an alias.
const sendViaSmtp = async ({ to, subject, html }) => {
  const transport = getSmtpTransport();
  if (!transport) return false;

  const info = await transport.sendMail({
    from:    `"Biryani Box" <${process.env.SMTP_USER}>`,
    to,
    subject,
    html,
  });

  console.log(`[Email] "${subject}" sent to ${to} via smtp (${info.messageId})`);
  return true;
};

const sendEmail = async ({ to, subject, html }) => {
  const failures = [];

  if (getResendClient()) {
    try {
      if (await sendViaResend({ to, subject, html })) return { provider: 'resend' };
    } catch (err) {
      failures.push(`resend: ${err.message}`);
    }
  }

  if (getSmtpTransport()) {
    try {
      if (await sendViaSmtp({ to, subject, html })) return { provider: 'smtp' };
    } catch (err) {
      failures.push(`smtp: ${err.message}`);
    }
  }

  // Nothing is configured at all — keep local development usable.
  if (failures.length === 0) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('No email provider is configured (set RESEND_API_KEY or SMTP_HOST/SMTP_USER/SMTP_PASS)');
    }
    console.warn(`[Email] No provider configured — "${subject}" was not sent to ${to}`);
    return { provider: null, skipped: true };
  }

  throw new Error(failures.join(' | '));
};

const sendOTPEmail = async (email, otp, name, subject = 'Your Biryani Box OTP Code') => {
  const result = await sendEmail({
    to: email,
    subject,
    html: `
      <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:32px;background:#111;color:#fff;border-radius:16px;">
        <h2 style="color:#f97316;">Biryani Box 🍛</h2>
        <p>Hi <strong>${escapeHtml(name || 'there')}</strong>,</p>
        <p>Your one-time verification code is:</p>
        <div style="font-size:40px;font-weight:900;letter-spacing:8px;color:#f97316;padding:20px 0;">${otp}</div>
        <p style="color:#888;font-size:12px;">This code expires in 10 minutes. Do not share it.</p>
      </div>
    `,
  });
  // Local development without an API key — surface the code in the server log.
  if (result.skipped) console.warn(`[Email] OTP for ${email}: ${otp}`);
};

// ─── POST /api/auth/send-otp ──────────────────────────────────────────────────
// Step 1 of registration: create/refresh a PENDING account and email an OTP.
router.post('/send-otp', async (req, res, next) => {
  try {
    const { email, name, first_name, last_name, mobile, phone, role } = req.body;

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) return res.status(400).json({ success: false, message: 'Email required' });
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    }

    const selectedRole = resolveSignupRole(role);
    if (!selectedRole) {
      return res.status(403).json({
        success: false,
        message: 'Owner and manager accounts can only be created by an existing owner.',
      });
    }

    const existing = await User.findOne({ email: normalizedEmail });
    if (existing && existing.is_verified) {
      return res.status(409).json({ success: false, message: 'Email already registered. Please sign in instead.' });
    }

    const fullName = (name || `${first_name || ''} ${last_name || ''}`.trim()) || existing?.name || 'Guest';

    const user = existing || new User({ email: normalizedEmail });
    user.name          = fullName;
    user.first_name    = first_name ? String(first_name).trim() : user.first_name;
    user.last_name     = last_name ? String(last_name).trim() : user.last_name;
    user.phone         = mobile || phone || user.phone;
    user.role          = selectedRole;
    // Never keep a usable password until the address is verified.
    user.password_hash = pendingPassword();
    user.is_verified   = false;

    const otp = user.generateOTP();
    await user.save({ validateBeforeSave: false });

    try {
      await sendOTPEmail(normalizedEmail, otp, fullName);
    } catch (mailErr) {
      console.error('[Email] OTP delivery failed:', mailErr.message);
      return res.status(502).json({
        success: false,
        message: 'Could not send the verification email. Please try again in a moment.',
      });
    }

    res.json({ success: true, message: 'OTP sent to your email' });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/verify-otp ────────────────────────────────────────────────
// Step 2 of registration: check the OTP, set the real password, issue a session.
router.post('/verify-otp', async (req, res, next) => {
  try {
    const { email, otp, name, first_name, last_name, mobile, phone, password } = req.body;

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !otp) {
      return res.status(400).json({ success: false, message: 'Email and OTP required' });
    }
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    }
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) return res.status(400).json({ success: false, message: 'Please request an OTP first' });
    if (user.is_verified) {
      return res.status(409).json({ success: false, message: 'Email already registered. Please sign in instead.' });
    }
    if (!user.otp_code || !safeEqual(user.otp_code, String(otp).trim())) {
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }
    if (isExpired(user.otp_expires)) {
      return res.status(400).json({ success: false, message: 'OTP expired. Request a new one.' });
    }

    const fullName = (name || `${first_name || ''} ${last_name || ''}`.trim()) || user.name;

    // The role is intentionally NOT read from this request — it was validated and
    // stored by /send-otp, so an OTP cannot be reused to escalate privileges.
    // Re-resolve it so rows pending from an older UI land on a usable role.
    user.role          = resolveSignupRole(user.role) || 'customer';
    user.name          = fullName;
    if (first_name) user.first_name = String(first_name).trim();
    if (last_name)  user.last_name  = String(last_name).trim();
    if (mobile || phone) user.phone = mobile || phone;
    user.password_hash = password;
    user.is_verified   = true;
    user.otp_code      = undefined;
    user.otp_expires   = undefined;
    await user.save();

    res.json({
      success: true,
      token:   user.getSignedToken(),
      user:    authPayload(user),
    });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/register ──────────────────────────────────────────────────
// Direct signup without email verification (used by legacy clients).
router.post('/register', async (req, res, next) => {
  try {
    const { name, first_name, last_name, email, mobile, phone, role, password } = req.body;

    const fullName = name || `${first_name || ''} ${last_name || ''}`.trim();
    if (!fullName) return res.status(400).json({ success: false, message: 'Name required' });
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail) return res.status(400).json({ success: false, message: 'Email required' });
    if (!isValidEmail(normalizedEmail)) {
      return res.status(400).json({ success: false, message: 'Enter a valid email address' });
    }

    const selectedRole = resolveSignupRole(role);
    if (!selectedRole) {
      return res.status(403).json({
        success: false,
        message: 'Owner and manager accounts can only be created by an existing owner.',
      });
    }

    // Check every row, not just verified ones, so a pending signup isn't hit with
    // a duplicate-key 500 when it already owns this email.
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing?.is_verified) {
      return res.status(409).json({ success: false, message: 'Email already registered' });
    }
    if (existing) {
      return res.status(409).json({
        success: false,
        message: 'This email is already pending verification. Use the OTP sent to it, or resend the OTP.',
      });
    }

    const user = await User.create({
      name:          fullName,
      first_name:    first_name ? String(first_name).trim() : undefined,
      last_name:     last_name ? String(last_name).trim() : undefined,
      email:         normalizedEmail,
      phone:         mobile || phone,
      password_hash: password,
      role:          selectedRole,
      is_verified:   true,
    });

    res.status(201).json({
      success: true,
      token:   user.getSignedToken(),
      user:    authPayload(user),
    });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/login ─────────────────────────────────────────────────────
router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body;

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !password) {
      return res.status(400).json({ success: false, message: 'Email and password required' });
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user || !user.password_hash) {
      return res.status(401).json({ success: false, message: 'Invalid credentials' });
    }

    // A malformed/garbage hash makes bcrypt throw — treat it as a failed login.
    let isMatch = false;
    try { isMatch = await user.matchPassword(password); } catch { isMatch = false; }
    if (!isMatch) return res.status(401).json({ success: false, message: 'Invalid credentials' });

    // Accounts that never finished the OTP step used to keep the literal "TEMP"
    // as the password; that must never produce a session.
    if (!user.is_verified && password === 'TEMP') {
      return res.status(403).json({
        success: false,
        message: 'Please verify your email address to finish creating your account.',
      });
    }

    if (!user.is_active) return res.status(403).json({ success: false, message: 'Account deactivated' });
    if (user.is_approved === false) {
      return res.status(403).json({ success: false, message: 'Your account is awaiting owner approval.' });
    }

    res.json({
      success: true,
      token:   user.getSignedToken(),
      user:    authPayload(user),
    });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/logout ────────────────────────────────────────────────────
router.post('/logout', protect, (req, res) => {
  res.json({ success: true, message: 'Logged out successfully' });
});

// ─── GET /api/auth/me ─────────────────────────────────────────────────────────
router.get('/me', protect, async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).select('-password_hash -reset_token -reset_expire -otp_code');
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    res.json({ success: true, data: user });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/refresh ───────────────────────────────────────────────────
router.post('/refresh', protect, (req, res) => {
  if (!req.user.is_active || req.user.is_approved === false) {
    return res.status(403).json({ success: false, message: 'Account is not allowed to sign in' });
  }
  res.json({ success: true, token: req.user.getSignedToken() });
});

// ─── POST /api/auth/forgot-password ──────────────────────────────────────────
// Emails a reset link. The token is never returned in the response body.
router.post('/forgot-password', async (req, res, next) => {
  try {
    const normalizedEmail = normalizeEmail(req.body.email);
    if (!normalizedEmail) return res.status(400).json({ success: false, message: 'Email required' });

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) return res.status(404).json({ success: false, message: 'No user with that email' });

    const resetToken = crypto.randomBytes(20).toString('hex');
    user.reset_token  = crypto.createHash('sha256').update(resetToken).digest('hex');
    user.reset_expire = new Date(Date.now() + 10 * 60 * 1000);
    await user.save({ validateBeforeSave: false });

    const clientUrl  = (process.env.CLIENT_URL || 'http://localhost:5173').split(',')[0].trim().replace(/\/+$/, '');
    const resetLink  = `${clientUrl}/reset-password?token=${resetToken}`;

    try {
      const result = await sendEmail({
        to: normalizedEmail,
        subject: 'Reset your Biryani Box password',
        html: `
          <div style="font-family:sans-serif;max-width:480px;margin:auto;padding:32px;background:#111;color:#fff;border-radius:16px;">
            <h2 style="color:#f97316;">Biryani Box 🍛</h2>
            <p>Hi <strong>${escapeHtml(user.name || 'there')}</strong>,</p>
            <p>We received a request to reset your password. This link expires in 10 minutes.</p>
            <p style="padding:20px 0;">
              <a href="${resetLink}" style="background:#f97316;color:#fff;padding:14px 24px;border-radius:12px;text-decoration:none;font-weight:700;">Reset password</a>
            </p>
            <p style="color:#888;font-size:12px;">If you didn't ask for this, you can safely ignore this email.</p>
          </div>
        `,
      });
      if (result.skipped) console.warn(`[Email] Password reset token for ${normalizedEmail}: ${resetToken}`);
    } catch (mailErr) {
      console.error('[Email] Reset link delivery failed:', mailErr.message);
      return res.status(502).json({
        success: false,
        message: 'Could not send the reset email. Please try again in a moment.',
      });
    }

    res.json({ success: true, message: 'Password reset link sent to your email.' });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/reset-password ───────────────────────────────────────────
router.post('/reset-password', async (req, res, next) => {
  try {
    const { token, password } = req.body;
    if (!token) return res.status(400).json({ success: false, message: 'Reset token required' });
    if (typeof password !== 'string' || password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const hashed = crypto.createHash('sha256').update(String(token)).digest('hex');
    const user = await User.findOne({ reset_token: hashed, reset_expire: { $gt: Date.now() } });
    if (!user) return res.status(400).json({ success: false, message: 'Invalid or expired token' });

    user.password_hash = password;
    user.is_verified   = true;
    user.reset_token   = undefined;
    user.reset_expire  = undefined;
    await user.save();

    res.json({ success: true, token: user.getSignedToken() });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/forgot-password-otp ─────────────────────────────────────
router.post('/forgot-password-otp', async (req, res, next) => {
  try {
    const normalizedEmail = normalizeEmail(req.body.email);
    if (!normalizedEmail) return res.status(400).json({ success: false, message: 'Email required' });

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) return res.status(404).json({ success: false, message: 'No account found with that email' });

    const otp = user.generateOTP();
    await user.save({ validateBeforeSave: false });

    try {
      await sendOTPEmail(normalizedEmail, otp, user.name, 'Reset Your Biryani Box Password');
    } catch (mailErr) {
      console.error('[Email] Reset OTP delivery failed:', mailErr.message);
      return res.status(502).json({
        success: false,
        message: 'Could not send the verification email. Please try again in a moment.',
      });
    }

    res.json({ success: true, message: 'OTP sent to your email. Enter it to set a new password.' });
  } catch (err) { next(err); }
});

// ─── POST /api/auth/reset-password-otp ──────────────────────────────────────
router.post('/reset-password-otp', async (req, res, next) => {
  try {
    const { email, otp, new_password } = req.body;

    const normalizedEmail = normalizeEmail(email);
    if (!normalizedEmail || !otp || !new_password) {
      return res.status(400).json({ success: false, message: 'Email, OTP and new password are required' });
    }
    if (typeof new_password !== 'string' || new_password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters' });
    }

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) return res.status(404).json({ success: false, message: 'No account found with that email' });
    if (!user.otp_code || !safeEqual(user.otp_code, String(otp).trim())) {
      return res.status(400).json({ success: false, message: 'Invalid OTP' });
    }
    if (isExpired(user.otp_expires)) {
      return res.status(400).json({ success: false, message: 'OTP expired. Request a new one.' });
    }

    user.password_hash = new_password;
    // Proving control of the inbox also verifies the address and clears any
    // half-finished signup state.
    user.is_verified   = true;
    user.otp_code      = undefined;
    user.otp_expires   = undefined;
    await user.save();

    res.json({ success: true, message: 'Password updated successfully.' });
  } catch (err) { next(err); }
});

module.exports = router;
