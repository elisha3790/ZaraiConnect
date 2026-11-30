const router = require('express').Router();
const { z } = require('zod');
const config = require('../config');
const { User } = require('../models');
const { issueOtp, verifyOtp } = require('../services/otp');
const { signToken, requireAuth } = require('../middleware/auth');
const { HttpError, validate, normalizePhone, normalizeCnic } = require('../utils/http');
const { districtById } = require('../data/crops');
const { METHODS } = require('../services/payments');

const phoneField = z.string().transform((v, ctx) => {
  const p = normalizePhone(v);
  if (!p) ctx.addIssue({ code: 'custom', message: 'Enter a valid Pakistani mobile number (03XXXXXXXXX)' });
  return p;
});

const registration = z.object({
  name: z.string().trim().min(2, 'Name is required'),
  cnic: z.string().transform((v, ctx) => {
    const c = normalizeCnic(v);
    if (!c) ctx.addIssue({ code: 'custom', message: 'CNIC must be 13 digits (XXXXX-XXXXXXX-X)' });
    return c;
  }),
  role: z.enum(['farmer', 'buyer']),
  district: z.string().refine((d) => districtById[d], 'Select your district'),
  lat: z.number().optional(),
  lng: z.number().optional(),
  language: z.enum(['ur', 'en']).optional(),
});

const pointFor = (district, lat, lng) => {
  if (Number.isFinite(lat) && Number.isFinite(lng)) return { type: 'Point', coordinates: [lng, lat] };
  const d = districtById[district];
  return d ? { type: 'Point', coordinates: [d.lng, d.lat] } : undefined;
};

router.post('/otp/request', async (req, res) => {
  const { phone } = validate(z.object({ phone: phoneField }), req.body);
  const existing = await User.findOne({ phone });
  if (existing?.isBlocked) throw new HttpError(403, 'This account is blocked');
  const code = await issueOtp(phone);
  res.json({ sent: true, phone, isRegistered: Boolean(existing), ...(config.otp.exposeInResponse && code ? { devCode: code } : {}) });
});

router.post('/otp/verify', async (req, res) => {
  const { phone, code } = validate(z.object({ phone: phoneField, code: z.string().regex(/^\d{6}$/, 'Code must be 6 digits') }), req.body);
  let user = await User.findOne({ phone });

  // Validate registration details before consuming the code, so a form mistake doesn't burn the OTP.
  let reg = null;
  if (!user) {
    reg = validate(registration, req.body);
    if (await User.exists({ cnic: reg.cnic })) throw new HttpError(409, 'This CNIC is already registered');
  }

  await verifyOtp(phone, code);

  if (!user) {
    user = await User.create({
      phone,
      name: reg.name,
      cnic: reg.cnic,
      role: reg.role,
      district: reg.district,
      language: reg.language || 'ur',
      location: pointFor(reg.district, reg.lat, reg.lng),
    });
  }
  if (user.isBlocked) throw new HttpError(403, 'This account is blocked');
  user.lastLoginAt = new Date();
  await user.save();
  res.json({ token: signToken(user), user: user.toPublic(), isNew: Boolean(reg) });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user.toPublic() }));

router.patch('/me', requireAuth, async (req, res) => {
  const body = validate(
    z.object({
      name: z.string().trim().min(2).optional(),
      district: z.string().refine((d) => districtById[d], 'Unknown district').optional(),
      language: z.enum(['ur', 'en']).optional(),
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
  if (body.district) u.district = body.district;
  if (body.district || Number.isFinite(body.lat)) u.location = pointFor(u.district, body.lat, body.lng);
  await u.save();
  res.json({ user: u.toPublic() });
});

module.exports = router;
