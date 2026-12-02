const router = require('express').Router();
const { z } = require('zod');
const { User, EmailCode } = require('../models');
const { signToken, requireAuth } = require('../middleware/auth');
const { HttpError, validate, normalizePhone } = require('../utils/http');
const { districtById } = require('../data/crops');
const { METHODS } = require('../services/payments');
const bcrypt = require('bcryptjs');
const { rateLimit } = require('express-rate-limit');
const config = require('../config');
const codes = require('../services/emailCodes');

const usernameField = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Username must be at least 3 characters')
  .max(24, 'Username must be 24 characters or fewer')
  .regex(/^[a-z0-9._]+$/, 'Use only letters, numbers, dots and underscores');

const emailField = z.string().trim().toLowerCase().max(254)
  .regex(/^[a-z0-9_+-]+(?:\.[a-z0-9_+-]+)*@(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i, 'Enter a valid email address')
  .email('Enter a valid email address');

const passwordField = z.string().min(8, 'Password must be at least 8 characters').max(72, 'Password is too long');

// Optional contact number: empty means "not provided".
const optionalPhone = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || Boolean(normalizePhone(v)), 'Enter a valid mobile number (03XXXXXXXXX)')
  .transform((v) => (v ? normalizePhone(v) : undefined));

const profile = z.object({
  username: usernameField,
  name: z.string().trim().min(2, 'Name is required'),
  role: z.enum(['farmer', 'buyer']),
  district: z.string().refine((d) => districtById[d], 'Select your district'),
  phone: optionalPhone,
  lat: z.number().optional(),
  lng: z.number().optional(),
  language: z.enum(['ur', 'en']).optional(),
});
const registration = profile.extend({ email: emailField, password: passwordField });

const loginBody = z.object({
  identifier: z.string().trim().min(3, 'Enter your email or username'),
  password: z.string().min(1, 'Enter your password'),
});

const pointFor = (district, lat, lng) => {
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { type: 'Point', coordinates: [lng, lat] };
  const d = districtById[district];
  return d ? { type: 'Point', coordinates: [d.lng, d.lat] } : undefined;
};

const emailOnly = z.object({ email: emailField });
const codeField = z.string().trim().regex(/^\d{6}$/, 'Enter the 6-digit code from your email');

// Per-IP limits. Codes cost real emails, so sending is limited harder than checking.
const limiter = (limit, extra = {}) => rateLimit({
  windowMs: 15 * 60 * 1000,
  limit,
  standardHeaders: 'draft-8',
  legacyHeaders: false,
  skip: () => config.env === 'test',
  handler: (_req, _res, next) => next(new HttpError(429, 'Too many attempts. Please wait a few minutes and try again.')),
  ...extra,
});
const sendLimiter = limiter(10);
const checkLimiter = limiter(30, { skipSuccessfulRequests: true });

async function assertAvailable({ email, username, phone }) {
  const taken = await User.findOne({
    $or: [{ email }, { username }, ...(phone ? [{ phone }] : [])],
  }).select('email username phone');
  if (!taken) return;
  const field = taken.email === email ? 'email' : taken.username === username ? 'username' : 'phone';
  const label = { email: 'email address', username: 'username', phone: 'mobile number' }[field];
  throw new HttpError(409, `This ${label} is already registered`, [{ field, message: `This ${label} is already registered` }]);
}

function session(user) {
  return { token: signToken(user), user: user.toPublic() };
}

/*
 * Sign-up, step 1: check the form, keep it as a pending registration and email a 6-digit code.
 * Nothing is written to the users collection until the code is confirmed.
 */
router.post('/register', sendLimiter, async (req, res) => {
  const body = validate(registration, req.body);
  await assertAvailable(body);

  const { password, lat, lng, ...profileFields } = body;
  const pending = {
    ...profileFields,
    language: body.language || 'ur',
    lat,
    lng,
    passwordHash: await bcrypt.hash(password, 10),
  };
  const sent = await codes.issue(body.email, 'register', { payload: pending, name: body.name });
  res.status(202).json({ status: 'verification_required', email: body.email, ...sent });
});

/* Sign-up, step 2: confirm the emailed code and create the account. */
router.post('/register/verify', checkLimiter, async (req, res) => {
  const { email, code } = validate(emailOnly.extend({ code: codeField }), req.body);
  const pending = await codes.consume(email, 'register', code);
  if (!pending?.passwordHash) throw new HttpError(410, 'This sign-up has expired. Please fill in the form again.');

  // Someone may have taken the username or phone while the code was in the inbox.
  await assertAvailable({ email, username: pending.username, phone: pending.phone });
  const { lat, lng, passwordHash, ...fields } = pending;
  let user;
  try {
    user = await User.create({
      ...fields,
      email,
      passwordHash,
      emailVerifiedAt: new Date(),
      location: pointFor(fields.district, lat, lng),
      lastLoginAt: new Date(),
    });
  } catch (err) {
    if (err.code === 11000) {
      const field = Object.keys(err.keyPattern || {})[0] || 'email';
      throw new HttpError(409, `This ${field} is already registered`, [{ field, message: `This ${field} is already registered` }]);
    }
    throw err;
  }
  res.status(201).json({ ...session(user), isNew: true });
});

/* Send another code for a pending sign-up or a password reset. */
router.post('/code/resend', sendLimiter, async (req, res) => {
  const { email, purpose } = validate(emailOnly.extend({ purpose: z.enum(['register', 'reset']) }), req.body);
  if (purpose === 'register') {
    return res.json({ status: 'code_sent', email, ...(await codes.issue(email, 'register', { keepPayload: true })) });
  }
  const user = await User.findOne({ email });
  if (!user || user.isBlocked) return res.json({ status: 'code_sent', email, expiresIn: config.otp.ttlMinutes * 60, resendIn: config.otp.resendSeconds });
  res.json({ status: 'code_sent', email, ...(await codes.issue(email, 'reset', { name: user.name })) });
});

router.post('/login', checkLimiter, async (req, res) => {
  const body = validate(loginBody, req.body);
  const identifier = body.identifier.toLowerCase();
  const user = await User.findOne({ $or: [{ email: identifier }, { username: identifier }] }).select('+passwordHash');

  // Same message for "no account" and "wrong password" so the endpoint cannot be used to discover emails.
  if (!user || !(await user.checkPassword(body.password))) {
    const pending = identifier.includes('@') && await EmailCode.exists({ email: identifier, purpose: 'register' });
    if (pending && !user) {
      throw new HttpError(403, 'Your email is not verified yet. Enter the code we sent, or sign up again to get a new one.', [{ field: 'identifier', message: 'Email not verified yet' }]);
    }
    throw new HttpError(401, 'Incorrect email/username or password');
  }
  if (user.isBlocked) throw new HttpError(403, 'This account is blocked');

  user.lastLoginAt = new Date();
  await user.save();
  res.json(session(user));
});

/*
 * Forgot password: email a reset code. The answer is the same whether or not the email has an
 * account, so this cannot be used to find out who is registered.
 */
router.post('/password/forgot', sendLimiter, async (req, res) => {
  const { email } = validate(emailOnly, req.body);
  const user = await User.findOne({ email });
  let sent = { expiresIn: config.otp.ttlMinutes * 60, resendIn: config.otp.resendSeconds };
  if (user && !user.isBlocked) sent = await codes.issue(email, 'reset', { name: user.name });
  res.json({ status: 'code_sent', email, ...sent });
});

router.post('/password/reset', checkLimiter, async (req, res) => {
  const { email, code, password } = validate(emailOnly.extend({ code: codeField, password: passwordField }), req.body);
  await codes.consume(email, 'reset', code);
  const user = await User.findOne({ email });
  if (!user) throw new HttpError(400, 'No account uses this email');
  if (user.isBlocked) throw new HttpError(403, 'This account is blocked');
  await user.setPassword(password);
  // Receiving the code proves the user owns the inbox.
  user.emailVerifiedAt ??= new Date();
  user.lastLoginAt = new Date();
  await user.save();
  res.json(session(user));
});

router.post('/password/change', requireAuth, checkLimiter, async (req, res) => {
  const body = validate(z.object({ currentPassword: z.string().min(1, 'Enter your current password'), newPassword: passwordField }), req.body);
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await user.checkPassword(body.currentPassword))) {
    throw new HttpError(400, 'Current password is incorrect', [{ field: 'currentPassword', message: 'Current password is incorrect' }]);
  }
  await user.setPassword(body.newPassword);
  await user.save();
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user.toPublic() }));

router.patch('/me', requireAuth, async (req, res) => {
  const body = validate(
    z.object({
      name: z.string().trim().min(2).optional(),
      district: z.string().refine((d) => districtById[d], 'Unknown district').optional(),
      language: z.enum(['ur', 'en']).optional(),
      phone: optionalPhone,
      lat: z.number().optional(),
      lng: z.number().optional(),
      payoutAccount: z
        .object({ method: z.enum(METHODS), accountNumber: z.string().min(5), accountTitle: z.string().min(2) })
        .optional(),
    }),
    req.body
  );
  const u = req.user;
  if (body.name) u.name = body.name;
  if (body.language) u.language = body.language;
  if (body.payoutAccount) u.payoutAccount = body.payoutAccount;
  if (body.phone !== undefined) {
    if (body.phone && body.phone !== u.phone) {
      const clash = await User.exists({ phone: body.phone, _id: { $ne: u._id } });
      if (clash) throw new HttpError(409, 'This mobile number is already registered', [{ field: 'phone', message: 'This mobile number is already registered' }]);
    }
    u.phone = body.phone || undefined;
  }
  // Saving the form re-sends the same district; keep an exact GPS location unless the district really changed.
  const districtChanged = Boolean(body.district) && body.district !== u.district;
  if (body.district) u.district = body.district;
  if (districtChanged || Number.isFinite(body.lat)) u.location = pointFor(u.district, body.lat, body.lng);
  await u.save();
  res.json({ user: u.toPublic() });
});

module.exports = router;
