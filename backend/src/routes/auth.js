const router = require('express').Router();
const { z } = require('zod');
const { User } = require('../models');
const { signToken, requireAuth } = require('../middleware/auth');
const { HttpError, validate, normalizePhone } = require('../utils/http');
const { districtById } = require('../data/crops');
const { METHODS } = require('../services/payments');

const usernameField = z
  .string()
  .trim()
  .toLowerCase()
  .min(3, 'Username must be at least 3 characters')
  .max(24, 'Username must be 24 characters or fewer')
  .regex(/^[a-z0-9._]+$/, 'Use only letters, numbers, dots and underscores');

const emailField = z.string().trim().toLowerCase().email('Enter a valid email address');

const passwordField = z.string().min(8, 'Password must be at least 8 characters').max(72, 'Password is too long');

// Optional contact number: empty means "not provided".
const optionalPhone = z
  .string()
  .trim()
  .optional()
  .refine((v) => !v || Boolean(normalizePhone(v)), 'Enter a valid mobile number (03XXXXXXXXX)')
  .transform((v) => (v ? normalizePhone(v) : undefined));

const registration = z.object({
  username: usernameField,
  name: z.string().trim().min(2, 'Name is required'),
  email: emailField,
  password: passwordField,
  role: z.enum(['farmer', 'buyer']),
  district: z.string().refine((d) => districtById[d], 'Select your district'),
  phone: optionalPhone,
  lat: z.number().optional(),
  lng: z.number().optional(),
  language: z.enum(['ur', 'en']).optional(),
});

const loginBody = z.object({
  identifier: z.string().trim().min(3, 'Enter your email or username'),
  password: z.string().min(1, 'Enter your password'),
});

const pointFor = (district, lat, lng) => {
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { type: 'Point', coordinates: [lng, lat] };
  const d = districtById[district];
  return d ? { type: 'Point', coordinates: [d.lng, d.lat] } : undefined;
};

router.post('/register', async (req, res) => {
  const body = validate(registration, req.body);

  const taken = await User.findOne({
    $or: [{ email: body.email }, { username: body.username }, ...(body.phone ? [{ phone: body.phone }] : [])],
  }).select('email username phone');
  if (taken) {
    const field = taken.email === body.email ? 'email' : taken.username === body.username ? 'username' : 'phone';
    const label = { email: 'email address', username: 'username', phone: 'mobile number' }[field];
    throw new HttpError(409, `This ${label} is already registered`, [{ field, message: `This ${label} is already registered` }]);
  }

  const user = new User({
    username: body.username,
    name: body.name,
    email: body.email,
    role: body.role,
    phone: body.phone || undefined,
    district: body.district,
    language: body.language || 'ur',
    location: pointFor(body.district, body.lat, body.lng),
    lastLoginAt: new Date(),
  });
  await user.setPassword(body.password);
  try {
    await user.save();
  } catch (err) {
    if (err.code === 11000) {
      const field = Object.keys(err.keyPattern || {})[0] || 'email';
      throw new HttpError(409, `This ${field} is already registered`, [{ field, message: `This ${field} is already registered` }]);
    }
    throw err;
  }

  res.status(201).json({ token: signToken(user), user: user.toPublic(), isNew: true });
});

router.post('/login', async (req, res) => {
  const body = validate(loginBody, req.body);
  const identifier = body.identifier.toLowerCase();
  const user = await User.findOne({ $or: [{ email: identifier }, { username: identifier }] }).select('+passwordHash');

  // Same message for "no account" and "wrong password" so the endpoint cannot be used to discover emails.
  if (!user || !(await user.checkPassword(body.password))) throw new HttpError(401, 'Incorrect email/username or password');
  if (user.isBlocked) throw new HttpError(403, 'This account is blocked');

  user.lastLoginAt = new Date();
  await user.save();
  res.json({ token: signToken(user), user: user.toPublic() });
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
  if (body.district) u.district = body.district;
  if (body.district || Number.isFinite(body.lat)) u.location = pointFor(u.district, body.lat, body.lng);
  await u.save();
  res.json({ user: u.toPublic() });
});

module.exports = router;
