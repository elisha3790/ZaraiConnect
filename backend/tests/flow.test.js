require('./setup');
const { describe, test, before, after } = require('node:test');
const { expect } = require('expect');
const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');
const { Listing, Order, Transaction } = require('../src/models');
const { districtById } = require('../src/data/crops');
const demoListings = require('../src/data/demoListings');
const escrow = require('../src/services/escrow');
const config = require('../src/config');
const ml = require('../src/services/mlClient');
const mailer = require('../src/services/mailer');
const google = require('../src/services/googleAuth');
const { EmailCode, User } = require('../src/models');
const marketPrices = require('../src/services/marketPrices');
const fs = require('node:fs/promises');
const path = require('node:path');
const { UPLOAD_DIR } = require('../src/middleware/upload');

let app;

const PASSWORD = 'TestPass123';

async function register(email, username, reg = {}) {
  const body = {
    email,
    username,
    password: PASSWORD,
    name: reg.name || 'Test User',
    role: reg.role || 'buyer',
    district: reg.district || 'lahore',
    ...(reg.phone ? { phone: reg.phone } : {}),
    ...(reg.lat !== undefined ? { lat: reg.lat } : {}),
    ...(reg.lng !== undefined ? { lng: reg.lng } : {}),
  };
  await request(app).post('/api/auth/register').send(body).expect(202);
  const code = lastCode(email);
  const r = await request(app).post('/api/auth/register/verify').send({ email, code }).expect(201);
  return { token: r.body.token, user: r.body.user };
}

/** The 6-digit code in the most recent email sent to `to` (console mail provider in tests). */
function lastCode(to) {
  const message = [...mailer.outbox].reverse().find((m) => m.to === to.toLowerCase());
  if (!message) throw new Error(`no email sent to ${to}`);
  return /Code: (\d{6})/.exec(message.text)[1];
}

async function expireCooldown(email, purpose) {
  await EmailCode.updateOne({ email, purpose }, { $set: { sentAt: new Date(Date.now() - 10 * 60 * 1000) } });
}

async function signIn(identifier, password = PASSWORD) {
  const r = await request(app).post('/api/auth/login').send({ identifier, password }).expect(200);
  return { token: r.body.token, user: r.body.user };
}

const auth = (t) => ({ Authorization: `Bearer ${t}` });

before(async () => {
  await db.connect();
  app = createApp();
});
after(() => db.disconnect());

test('market price endpoint converts weight and uses a per-maund quote for totals', async (t) => {
  const farmer = await register('farmer.price@example.com', 'farmer_price', { role: 'farmer' });
  const lookup = t.mock.method(marketPrices, 'getMarketQuote', async () => ({
    kind: 'reported_market', source: 'AMIS Punjab', date: '2026-12-01',
    market: { en: 'Hazro', ur: 'حضرو' }, pricePerMaund: 2460, low: 2360, high: 2560,
  }));
  const body = { crop: 'potato', district: 'attock', market: 'attock', variant: 'fresh', quantity: 10 };
  const getQuote = (params) => request(app).post('/api/price/predict').set(auth(farmer.token)).send({ ...body, ...params });
  const maunds = (await getQuote().expect(200)).body;
  const kg = (await getQuote({ quantity: 400, quantityUnit: 'kg' }).expect(200)).body;
  for (const result of [maunds, kg]) {
    expect(result.pricePerMaund).toBe(2460);
    expect(result.pricePerKg).toBe(61.5);
    expect(result.quantityMaunds).toBe(10);
    expect(result.quantityKg).toBe(400);
    expect(result.totalPrice).toBe(24600);
    expect(result.totalLow).toBe(23600);
    expect(result.totalHigh).toBe(25600);
    expect(result.date).toBe('2026-12-01');
  }
  expect(lookup.mock.calls[0].arguments[0]).toMatchObject({ district: 'attock', market: 'attock', variant: 'fresh' });
  for (const quantity of ['', null, false, '2e2', 0, -1, 400_000_001]) {
    await getQuote({ quantity }).expect(400);
  }
  expect(lookup.mock.callCount()).toBe(2);

  lookup.mock.mockImplementation(async () => ({ kind: 'market_range', pricePerMaund: null, low: 2360, high: 2560 }));
  const range = (await getQuote().expect(200)).body;
  expect(range.totalPrice).toBeNull();
  expect(range.totalLow).toBe(23600);
  expect(range.totalHigh).toBe(25600);
});

test('disease scans show a localized plan only when the original prediction is decisive', async (t) => {
  const farmer = await register('farmer.scan@example.com', 'farmer_scan', { role: 'farmer' });
  const leafBlast = 'rice__leaf_blast';
  const brownSpot = 'rice__brown_spot';
  const predict = t.mock.method(ml, 'predictDisease', async () => null);
  const catalog = await request(app).get('/api/disease/treatments').set(auth(farmer.token)).expect(200);
  expect(catalog.body.items.find((guide) => guide.name.en === 'Cotton leaf curl disease').treatment.organic.ur).toBeTruthy();

  // score: the averaged score among the crop's classes that the ML service decides on.
  async function scan(score, runnerUp, fields = { crop: 'rice', symptoms: 'yes' }, overrides = {}, status = 200) {
    predict.mock.mockImplementation(async () => ({
      label: leafBlast,
      model: 'MobileNetV2',
      confidence: score,
      raw_confidence: score * 0.9,
      validation: { method: 'leaf-gate-v1', crop: 'rice' },
      stability: { views: 3, matched: 3, score, required_score: 0.6, passed: true },
      top: [
        { label: leafBlast, confidence: score, raw_confidence: score * 0.9 },
        { label: brownSpot, confidence: runnerUp, raw_confidence: runnerUp * 0.9 },
      ],
      ...overrides,
    }));
    const response = await request(app).post('/api/disease/detect').set(auth(farmer.token))
      .field(fields)
      .attach('image', Buffer.from('stubbed image'), { filename: 'leaf.jpg', contentType: 'image/jpeg' })
      .expect(status);
    if (response.body.image) await fs.unlink(path.join(UPLOAD_DIR, path.basename(response.body.image)));
    return response.body;
  }

  const diagnosed = await scan(0.78, 0.2);
  expect(diagnosed.confidence).toBe(0.78);
  expect(diagnosed.treatment.crop).toBe('rice');
  expect(diagnosed.treatment.treatment.spray.en).toMatch(/district extension/);
  expect(diagnosed.treatment.reviewNotice.en).toMatch(/not been verified/);
  expect(diagnosed.treatment.sources.some(({ url }) => url.includes('niab.org.pk'))).toBe(true);
  expect(diagnosed.treatment.treatment.prevention.ur).toBeTruthy();
  expect(diagnosed.message).toBeNull();

  await scan(0.28, 0.05, undefined, {}, 502); // below the 0.6 floor
  await scan(0.92, 0.05, undefined, { stability: { views: 3, matched: 1, score: 0.92, required_score: 0.6, passed: true } }, 502);
  await scan(0.92, 0.05, undefined, { stability: { views: 3, matched: 2, score: 0.5, required_score: 0.6, passed: true } }, 502);
  await scan(0.92, 0.95, undefined, {}, 502); // runner-up ranked above the winner
  await scan(0.92, 0.05, undefined, { validation: undefined }, 502);
  await scan(0.92, 0.05, undefined, { validation: { method: 'leaf-gate-v1', crop: 'maize' } }, 502);

  const automatic = await scan(0.78, 0.2, {});
  expect(automatic.reason).toBe('confirm_crop');
  expect(automatic.treatment).toBeNull();
  const healthyRice = await scan(0.78, 0.2, { crop: 'rice_basmati', symptoms: 'no' });
  expect(healthyRice.reason).toBe('rice_symptoms_required');
  expect(healthyRice.scanId).toBeNull();
  expect(healthyRice.top).toEqual([]);
  const history = await request(app).get('/api/disease/history').set(auth(farmer.token)).expect(200);
  expect(history.body.items).toHaveLength(2);
  expect(history.body.items.find((item) => item._id === automatic.scanId)).toMatchObject({
    weakMatch: true, reviewReason: 'confirm_crop',
  });
});

describe('email verification codes', () => {
  const form = (email, username, extra = {}) => ({
    email, username, password: PASSWORD, name: 'Code User', role: 'farmer', district: 'attock', ...extra,
  });

  test('sign-up creates no account until the emailed code is confirmed', async () => {
    const start = await request(app).post('/api/auth/register').send(form('Code.User@Example.com', 'code_user')).expect(202);
    expect(start.body).toMatchObject({ status: 'verification_required', email: 'code.user@example.com', expiresIn: 600, resendIn: 60 });
    expect(start.body.token).toBeUndefined();
    expect(start.body.devCode).toBeUndefined();
    expect(await User.exists({ email: 'code.user@example.com' })).toBeNull();

    const sent = mailer.outbox.at(-1);
    expect(sent.to).toBe('code.user@example.com');
    expect(sent.subject).toMatch(/^\d{6} - /);
    const stored = await EmailCode.findOne({ email: 'code.user@example.com' }).lean();
    expect(stored.codeHash).not.toContain(lastCode('code.user@example.com')); // only a hash is kept
    expect(stored.payload.password).toBeUndefined();

    // Not verified yet: login explains why instead of "wrong password".
    const early = await request(app).post('/api/auth/login').send({ identifier: 'code.user@example.com', password: PASSWORD }).expect(403);
    expect(early.body.error).toMatch(/not verified/);

    const wrong = await request(app).post('/api/auth/register/verify').send({ email: 'code.user@example.com', code: '000000' === lastCode('code.user@example.com') ? '111111' : '000000' }).expect(400);
    expect(wrong.body.error).toMatch(/4 tries left/);
    await request(app).post('/api/auth/register/verify').send({ email: 'code.user@example.com', code: '12ab' }).expect(400);

    const done = await request(app).post('/api/auth/register/verify').send({ email: 'code.user@example.com', code: lastCode('code.user@example.com') }).expect(201);
    expect(done.body.user).toMatchObject({ email: 'code.user@example.com', username: 'code_user', role: 'farmer', emailVerified: true });
    expect(done.body.token).toBeTruthy();
    // A code works only once.
    await request(app).post('/api/auth/register/verify').send({ email: 'code.user@example.com', code: lastCode('code.user@example.com') }).expect(400);
    await request(app).post('/api/auth/login').send({ identifier: 'code_user', password: PASSWORD }).expect(200);
  });

  test('resend has a cooldown, replaces the old code and keeps the pending form', async () => {
    const email = 'resend.user@example.com';
    await request(app).post('/api/auth/register').send(form(email, 'resend_user')).expect(202);
    const first = lastCode(email);
    const tooSoon = await request(app).post('/api/auth/code/resend').send({ email, purpose: 'register' }).expect(429);
    expect(tooSoon.body.error).toMatch(/wait \d+ seconds/);

    await expireCooldown(email, 'register');
    await request(app).post('/api/auth/code/resend').send({ email, purpose: 'register' }).expect(200);
    const second = lastCode(email);
    if (first !== second) await request(app).post('/api/auth/register/verify').send({ email, code: first }).expect(400);
    const done = await request(app).post('/api/auth/register/verify').send({ email, code: second }).expect(201);
    expect(done.body.user.username).toBe('resend_user');

    await request(app).post('/api/auth/code/resend').send({ email: 'never.started@example.com', purpose: 'register' }).expect(410);
  });

  test('too many wrong codes locks the code', async () => {
    const email = 'locked.user@example.com';
    await request(app).post('/api/auth/register').send(form(email, 'locked_user')).expect(202);
    const right = lastCode(email);
    const bad = right === '999999' ? '888888' : '999999';
    for (let i = 0; i < 5; i += 1) await request(app).post('/api/auth/register/verify').send({ email, code: bad }).expect(400);
    const after = await request(app).post('/api/auth/register/verify').send({ email, code: right }).expect(400);
    expect(after.body.error).toMatch(/Request a new code/);
  });

  test('expired codes are rejected', async () => {
    const email = 'expired.user@example.com';
    await request(app).post('/api/auth/register').send(form(email, 'expired_user')).expect(202);
    await EmailCode.updateOne({ email, purpose: 'register' }, { $set: { expiresAt: new Date(Date.now() - 1000) } });
    await request(app).post('/api/auth/register/verify').send({ email, code: lastCode(email) }).expect(400);
  });

  test('forgot password emails a code that sets a new password', async () => {
    const email = 'reset.user@example.com';
    await register(email, 'reset_user');
    const before = mailer.outbox.length;
    const unknown = await request(app).post('/api/auth/password/forgot').send({ email: 'nobody.here@example.com' }).expect(200);
    expect(mailer.outbox.length).toBe(before); // no email, same answer
    const known = await request(app).post('/api/auth/password/forgot').send({ email }).expect(200);
    expect(Object.keys(known.body).sort()).toEqual(Object.keys(unknown.body).sort());

    const code = lastCode(email);
    await request(app).post('/api/auth/password/reset').send({ email, code, password: 'short' }).expect(400);
    const reset = await request(app).post('/api/auth/password/reset').send({ email, code, password: 'NewPassword456' }).expect(200);
    expect(reset.body.user.email).toBe(email);
    await request(app).post('/api/auth/login').send({ identifier: email, password: PASSWORD }).expect(401);
    const login = await request(app).post('/api/auth/login').send({ identifier: email, password: 'NewPassword456' }).expect(200);

    await request(app).post('/api/auth/password/change').set(auth(login.body.token))
      .send({ currentPassword: 'wrong-one', newPassword: 'Another789x' }).expect(400);
    await request(app).post('/api/auth/password/change').set(auth(login.body.token))
      .send({ currentPassword: 'NewPassword456', newPassword: 'Another789x' }).expect(200);
    await request(app).post('/api/auth/login').send({ identifier: 'reset_user', password: 'Another789x' }).expect(200);
  });

  test('OTP_EXPOSE returns the code outside production only', async () => {
    const previous = config.otp.expose;
    config.otp.expose = true;
    try {
      const r = await request(app).post('/api/auth/register').send(form('dev.code@example.com', 'dev_code')).expect(202);
      expect(r.body.devCode).toBe(lastCode('dev.code@example.com'));
    } finally {
      config.otp.expose = previous;
    }
  });
});

test('Continue with Google: new users finish a profile, existing users are linked, redirects are locked down', async (t) => {
  const saved = { ...config.googleOAuth };
  t.after(() => Object.assign(config.googleOAuth, saved));
  expect((await request(app).get('/api/auth/google/config').expect(200)).body).toEqual({ enabled: false });
  await request(app).get('/api/auth/google/start?redirect=http://localhost:8081/auth').expect(503);
  Object.assign(config.googleOAuth, { clientId: 'test-client.apps.googleusercontent.com', clientSecret: 'secret' });
  expect((await request(app).get('/api/auth/google/config').expect(200)).body).toEqual({ enabled: true });

  // Only the app's own addresses may receive the ticket.
  await request(app).get(`/api/auth/google/start?redirect=${encodeURIComponent('https://evil.example.com/steal')}`).expect(400);
  await request(app).get(`/api/auth/google/start?redirect=${encodeURIComponent('javascript:alert(1)')}`).expect(400);
  const start = await request(app).get(`/api/auth/google/start?redirect=${encodeURIComponent('http://localhost:8081/auth')}`).expect(302);
  const googleUrl = new URL(start.headers.location);
  expect(googleUrl.origin).toBe('https://accounts.google.com');
  expect(googleUrl.searchParams.get('client_id')).toBe('test-client.apps.googleusercontent.com');
  expect(googleUrl.searchParams.get('redirect_uri')).toMatch(/\/api\/auth\/google\/callback$/);
  const state = googleUrl.searchParams.get('state');

  await request(app).get('/api/auth/google/callback?code=x&state=forged').expect(400);
  const cancelled = await request(app).get(`/api/auth/google/callback?error=access_denied&state=${state}`).expect(302);
  expect(cancelled.headers.location).toBe('http://localhost:8081/auth?googleError=cancelled');

  const identity = t.mock.method(google, 'identityFromCode', async () => ({ googleId: 'g-new-1', email: 'new.google@gmail.com', name: 'Google Farmer' }));
  const signIn = async () => {
    const back = await request(app).get(`/api/auth/google/callback?code=abc&state=${state}`).expect(302);
    const url = new URL(back.headers.location);
    expect(url.origin + url.pathname).toBe('http://localhost:8081/auth');
    return url.searchParams.get('ticket');
  };

  // New Google user: profile first, then the account exists and is verified.
  const ticket = await signIn();
  const ask = (await request(app).post('/api/auth/google/exchange').send({ ticket }).expect(200)).body;
  expect(ask).toEqual({ needsProfile: true, email: 'new.google@gmail.com', name: 'Google Farmer' });
  await request(app).post('/api/auth/google/complete')
    .send({ ticket, profile: { username: 'g_farmer', name: 'Google Farmer', role: 'admin', district: 'attock' } }).expect(400);
  const made = (await request(app).post('/api/auth/google/complete')
    .send({ ticket, profile: { username: 'g_farmer', name: 'Google Farmer', role: 'farmer', district: 'attock', email: 'ignored@x.com' } }).expect(201)).body;
  expect(made.user).toMatchObject({ email: 'new.google@gmail.com', username: 'g_farmer', role: 'farmer', emailVerified: true });
  expect(made.user.googleId).toBeUndefined();
  await request(app).post('/api/auth/google/exchange').send({ ticket }).expect(400); // used up

  // Same Google account again: straight in.
  const again = (await request(app).post('/api/auth/google/exchange').send({ ticket: await signIn() }).expect(200)).body;
  expect(again.user.id).toBe(made.user.id);

  // Existing email/password account with the same Gmail: linked, keeps its id.
  const existing = await register('linked.user@gmail.com', 'linked_user', { role: 'buyer' });
  identity.mock.mockImplementation(async () => ({ googleId: 'g-linked', email: 'linked.user@gmail.com', name: 'Linked' }));
  const linked = (await request(app).post('/api/auth/google/exchange').send({ ticket: await signIn() }).expect(200)).body;
  expect(linked.user.id).toBe(existing.user.id);
  await request(app).post('/api/auth/login').send({ identifier: 'linked_user', password: PASSWORD }).expect(200); // password still works

  // A different Google account claiming the same email is refused.
  identity.mock.mockImplementation(async () => ({ googleId: 'g-other', email: 'linked.user@gmail.com', name: 'Other' }));
  await request(app).post('/api/auth/google/exchange').send({ ticket: await signIn() }).expect(409);
  await request(app).post('/api/auth/google/exchange').send({ ticket: 'x'.repeat(43) }).expect(400);
});

describe('auth', () => {
  test('registers with email + username + password, then logs in with either identifier', async () => {
    const first = await register('farmer1@example.com', 'farmer_one', {
      name: 'Test Farmer', role: 'farmer', district: 'attock', phone: '0300 1234567',
    });
    expect(first.user.role).toBe('farmer');
    expect(first.user.username).toBe('farmer_one');
    expect(first.user.email).toBe('farmer1@example.com');
    expect(first.user.phone).toBe('03001234567');
    expect(first.user.passwordHash).toBeUndefined(); // never leaked to clients

    const byEmail = await signIn('FARMER1@EXAMPLE.COM');
    const byUsername = await signIn('farmer_one');
    expect(byEmail.user.id).toBe(first.user.id);
    expect(byUsername.user.id).toBe(first.user.id);
  });

  test('rejects a wrong password and does not leak which identifier exists', async () => {
    const missing = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'nobody@example.com', password: PASSWORD });
    const wrong = await request(app)
      .post('/api/auth/login')
      .send({ identifier: 'farmer1@example.com', password: 'not-the-password' });
    expect(missing.status).toBe(401);
    expect(wrong.status).toBe(401);
    expect(missing.body.error).toBe(wrong.body.error);
  });

  test('rejects duplicate email / username and invalid email', async () => {
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'farmer1@example.com', username: 'someone_else', password: PASSWORD, name: 'X Y', role: 'buyer', district: 'lahore' })
      .expect(409);
    expect(mailer.outbox.some((m) => m.to === 'farmer1@example.com' && /someone_else/.test(m.text))).toBe(false);
    await request(app)
      .post('/api/auth/register')
      .send({ email: 'someone@example.com', username: 'farmer_one', password: PASSWORD, name: 'X Y', role: 'buyer', district: 'lahore' })
      .expect(409);
    const bad = await request(app)
      .post('/api/auth/register')
      .send({ email: 'not-an-email', username: 'new_user', password: PASSWORD, name: 'X Y', role: 'buyer', district: 'lahore' })
      .expect(400);
    expect(bad.body.details[0].field).toBe('email');
  });

  test('phone is optional and not part of login', async () => {
    const u = await register('nophone@example.com', 'no_phone_user', { name: 'No Phone', role: 'buyer', district: 'lahore' });
    expect(u.user.phone).toBeNull();
    const again = await signIn('nophone@example.com');
    expect(again.user.id).toBe(u.user.id);
  });
});

test('listing photos survive a wiped disk (GridFS backup)', async () => {
  const seller = await register('photo.seller@example.com', 'photo_seller', { role: 'farmer' });
  const jpeg = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3, 4, 5, 0xff, 0xd9]);
  const created = await request(app).post('/api/listings').set(auth(seller.token))
    .field({ crop: 'onion', quantity: '5', askingPrice: '1500', district: 'multan' })
    .attach('images', jpeg, { filename: 'onion.jpg', contentType: 'image/jpeg' }).expect(201);
  const [image] = created.body.listing.images;
  expect(image).toMatch(/^\/uploads\/[0-9a-f-]{36}\.jpg$/);
  await fs.unlink(path.join(UPLOAD_DIR, path.basename(image)));
  const served = await request(app).get(image).buffer(true).parse((res, cb) => {
    const chunks = [];
    res.on('data', (c) => chunks.push(c));
    res.on('end', () => cb(null, Buffer.concat(chunks)));
  }).expect(200);
  expect(served.headers['content-type']).toBe('image/jpeg');
  expect(Buffer.compare(served.body, jpeg)).toBe(0);
  await request(app).get('/uploads/not-a-real-file.jpg').expect(404);
  await request(app).get('/uploads/..%2F..%2Fpackage.json').expect(404);
  await Listing.deleteOne({ _id: created.body.listing.id || created.body.listing._id }); // keep later map counts exact
});

test('buyer map uses exact seller locations and leaves missing or legacy approximate locations unpinned', async () => {
  const seller = await register('map.seller@example.com', 'map_seller', { role: 'farmer', name: 'Map Seller' });
  const secondSeller = await register('map.second@example.com', 'map_second', { role: 'farmer' });
  const buyer = await register('map.buyer@example.com', 'map_buyer');
  const post = (token, coordinates, crop = 'onion') => request(app).post('/api/listings').set(auth(token))
    .field({ crop, quantity: '12', askingPrice: '1800', district: 'multan', ...coordinates });
  const farPoint = { lat: '30.17921', lng: '71.48173' };
  const first = (await post(seller.token, farPoint).expect(201)).body.listing;
  const same = (await post(secondSeller.token, farPoint).expect(201)).body.listing;
  const unavailable = (await post(seller.token, {}).expect(201)).body.listing;
  const confirmedDistrict = (await post(seller.token, { lat: '30.1575', lng: '71.5249' }).expect(201)).body.listing;
  await post(seller.token, { lat: '30' }).expect(400);
  await post(seller.token, { lat: ' ', lng: '71' }).expect(400);
  await post(seller.token, { lat: '215', lng: '71' }).expect(400);
  await post(seller.token, { lat: '0', lng: '0' }).expect(400);
  const { lat, lng } = districtById.multan;
  const { _id: legacy } = await Listing.create({
    farmer: seller.user.id, crop: 'onion', category: 'vegetables', district: 'multan', quantity: 1, askingPrice: 1,
    location: { type: 'Point', coordinates: [lng, lat] },
  });
  const stored = await Listing.findById(first.id).lean();
  expect(stored.location.coordinates).toEqual([71.48173, 30.17921]);
  expect(stored.locationSource).toBe('seller');
  expect((await Listing.findById(unavailable.id).lean()).location).toBeUndefined();
  const response = await request(app).get('/api/listings/nearby?scope=all&crop=onion').set(auth(buyer.token)).expect(200);
  const byId = new Map(response.body.items.map((item) => [item.id, item]));
  for (const id of [first.id, same.id]) {
    expect(byId.get(id)).toMatchObject({ lat: 30.17921, lng: 71.48173, locationAvailable: true });
    expect(Object.keys(byId.get(id).farmer).sort()).toEqual(['_id', 'district', 'name']);
  }
  expect(byId.get(first.id).farmer.name).toBe('Map Seller');
  expect(byId.get(confirmedDistrict.id).locationAvailable).toBe(true);
  for (const id of [unavailable.id, String(legacy)]) {
    expect(byId.get(id)).toMatchObject({ lat: null, lng: null, locationAvailable: false });
    expect(byId.get(id).location).toBeUndefined();
  }
  const near = await request(app).get('/api/listings/nearby?lat=30.17&lng=71.48&radiusKm=25&crop=onion')
    .set(auth(buyer.token)).expect(200);
  expect(near.body.items.map((item) => item.id).sort()).toEqual([first.id, same.id, confirmedDistrict.id].sort());
  const otherArea = await request(app).get('/api/listings/nearby?lat=33.5651&lng=73.0169&radiusKm=100&crop=onion')
    .set(auth(buyer.token)).expect(200);
  expect(otherArea.body.items).toEqual([]);

  const demo = demoListings[0];
  const demoDistrict = districtById[demo.district];
  const oldDemo = await Listing.create({
    farmer: seller.user.id, crop: demo.crop, category: 'cereals', district: demo.district, description: demo.description,
    quantity: demo.quantity, askingPrice: demo.askingPrice,
    location: { type: 'Point', coordinates: [demoDistrict.lng + demo.jitter[1], demoDistrict.lat + demo.jitter[0]] },
  });
  const historical = await request(app).get('/api/listings/nearby?scope=all&crop=wheat').set(auth(buyer.token)).expect(200);
  expect(historical.body.items.find((item) => item.id === String(oldDemo._id))).toMatchObject({
    locationAvailable: false, lat: null, lng: null,
  });

  await Listing.insertMany(Array.from({ length: 200 }, () => ({
    farmer: seller.user.id, crop: 'onion', category: 'vegetables', district: 'multan', quantity: 1, askingPrice: 1,
  })));
  const pages = await Promise.all([1, 2].map((page) => request(app)
    .get(`/api/listings/nearby?scope=all&crop=onion&page=${page}`).set(auth(buyer.token)).expect(200)));
  expect(pages[0].body.hasMore).toBe(true);
  expect(pages[1].body.hasMore).toBe(false);
  const paginatedIds = pages.flatMap(({ body }) => body.items.map((item) => item.id));
  expect(new Set(paginatedIds).size).toBe(205);
});

describe('marketplace + bidding + escrow', () => {
  let farmer, buyer, buyer2, listingId;

  before(async () => {
    farmer = await register('farmer.market@example.com', 'farmer_market', { name: 'Farmer One', role: 'farmer', district: 'attock', phone: '03110000001' });
    buyer = await register('buyer.market@example.com', 'buyer_market', { name: 'Buyer One', role: 'buyer', district: 'rawalpindi', phone: '03110000002' });
    buyer2 = await register('buyer2.market@example.com', 'buyer2_market', { name: 'Buyer Two', role: 'buyer', district: 'lahore', phone: '03110000003' });
  });

  test('farmer creates a listing; buyers cannot', async () => {
    const r = await request(app)
      .post('/api/listings')
      .set(auth(farmer.token))
      .field('crop', 'wheat')
      .field('grade', 'A')
      .field('quantity', '100')
      .field('askingPrice', '3800')
      .field('district', 'attock')
      .field('lat', '33.77')
      .field('lng', '72.36')
      .expect(201);
    listingId = r.body.listing.id;
    expect(r.body.listing.category).toBe('cereals');

    await request(app).post('/api/listings').set(auth(buyer.token)).field('crop', 'wheat').expect(403);
  });

  test('listing appears in browse and in the nearby map query', async () => {
    const list = await request(app).get('/api/listings?crop=wheat').set(auth(buyer.token)).expect(200);
    expect(list.body.items.map((l) => l.id)).toContain(listingId);

    const near = await request(app).get('/api/listings/nearby?lat=33.6&lng=73.0&radiusKm=100').set(auth(buyer.token)).expect(200);
    const hit = near.body.items.find((l) => l.id === listingId);
    expect(hit).toBeTruthy();
    expect(hit.distanceKm).toBeGreaterThan(30);

    const far = await request(app).get('/api/listings/nearby?lat=24.86&lng=67.0&radiusKm=50').set(auth(buyer.token)).expect(200);
    expect(far.body.items.find((l) => l.id === listingId)).toBeFalsy();
  });

  test('bids update the highest bid; raising replaces the buyer\'s own bid', async () => {
    await request(app).post(`/api/listings/${listingId}/bids`).set(auth(buyer.token)).send({ pricePerUnit: 3700 }).expect(201);
    await request(app).post(`/api/listings/${listingId}/bids`).set(auth(buyer2.token)).send({ pricePerUnit: 3750 }).expect(201);
    await request(app).post(`/api/listings/${listingId}/bids`).set(auth(buyer.token)).send({ pricePerUnit: 3850 }).expect(200);

    const l = await request(app).get(`/api/listings/${listingId}`).set(auth(farmer.token)).expect(200);
    expect(l.body.listing.highestBid).toBe(3850);
    expect(l.body.listing.bidCount).toBe(2);

    const mine = await request(app).get(`/api/listings/${listingId}/bids`).set(auth(buyer2.token)).expect(200);
    expect(mine.body.items).toHaveLength(1); // buyers only see their own bids
  });

  test('accepting a bid sells the listing, rejects the others and opens an escrow order', async () => {
    const bids = await request(app).get(`/api/listings/${listingId}/bids`).set(auth(farmer.token)).expect(200);
    const top = bids.body.items[0];
    expect(top.pricePerUnit).toBe(3850);

    const acc = await request(app).post(`/api/bids/${top.id}/accept`).set(auth(farmer.token)).expect(200);
    expect(acc.body.order.amount).toBe(385000);
    expect(acc.body.buyerContact.phone).toBe('03110000002');
    expect(acc.body.buyerContact.email).toBe('buyer.market@example.com');

    const other = bids.body.items[1];
    await request(app).post(`/api/bids/${other.id}/accept`).set(auth(farmer.token)).expect(409);
    await request(app).post(`/api/listings/${listingId}/bids`).set(auth(buyer2.token)).send({ pricePerUnit: 4000 }).expect(409);
  });

  test('pay -> deliver -> confirm releases funds to the farmer exactly once', async () => {
    const orders = await request(app).get('/api/orders').set(auth(buyer.token)).expect(200);
    const id = orders.body.items[0].id;

    await request(app).post(`/api/orders/${id}/deliver`).set(auth(farmer.token)).expect(409); // not paid yet
    // A double tap sends the payment twice at once: only one may go through.
    const pay = () => request(app).post(`/api/orders/${id}/pay`).set(auth(buyer.token)).send({ method: 'jazzcash', payerAccount: '03110000002' });
    const [first, second] = await Promise.all([pay(), pay()]);
    expect([first.status, second.status].sort()).toEqual([200, 409]);
    const paid = first.status === 200 ? first : second;
    expect(await Transaction.countDocuments({ order: id, type: 'deposit' })).toBe(1);
    expect(paid.body.order.status).toBe('funded');
    expect(paid.body.order.farmer.phone).toBe('03110000001');

    const del = await request(app).post(`/api/orders/${id}/deliver`).set(auth(farmer.token)).field('note', 'Delivered at warehouse').expect(200);
    expect(del.body.order.status).toBe('delivered');

    const conf = await request(app).post(`/api/orders/${id}/confirm`).set(auth(buyer.token)).expect(200);
    expect(conf.body.order.status).toBe('released');
    expect(conf.body.order.resolution.farmerAmount).toBe(385000);

    // A late sweep must not pay out a second time.
    await Order.updateOne({ _id: id }, { inspectionDeadline: new Date(0) });
    await escrow.sweep();
    expect(await Transaction.countDocuments({ order: id, type: 'release' })).toBe(1);
  });
});

describe('KisaanAwaaz listing conversation', () => {
  const ask = (token, text, listingDraft) => request(app).post('/api/voice/query')
    .set(auth(token)).send({ text, listingDraft, lang: 'ur' }).expect(200);

  test('returns Gemini-generated text and passes recent context for follow-ups', async (t) => {
    const farmer = await register('voice.chat@example.com', 'voice_chat', { role: 'farmer' });
    config.gemini.apiKey = 'test-gemini-key';
    t.after(() => { config.gemini.apiKey = ''; });
    const history = [{ user: 'What is crop rotation?', assistant: 'It means growing different crops in sequence.' }];
    const message = 'Why does it help the soil?';
    const answer = 'Rotating crops can improve soil structure and break pest cycles.';
    t.mock.method(globalThis, 'fetch', async (_url, options) => {
      const body = JSON.parse(options.body);
      expect(JSON.parse(body.contents[0].parts[0].text)).toEqual({ history, message });
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ intent: 'chat', crop: 'none', district: 'none', answer }) }] } }] });
    });
    const reply = await request(app).post('/api/voice/query').set(auth(farmer.token))
      .send({ mode: 'chat', text: message, history, lang: 'en' }).expect(200);
    expect(reply.body).toMatchObject({ replySource: 'gemini', engine: 'gemini', reply: { en: answer }, action: null, audio: null });
  });

  test('routes a Gemini chat action through the existing farmer listing workflow', async (t) => {
    const farmer = await register('voice.chat.listing@example.com', 'voice_chat_listing', { role: 'farmer' });
    config.gemini.apiKey = 'test-gemini-key';
    t.after(() => { config.gemini.apiKey = ''; });
    t.mock.method(globalThis, 'fetch', async () => Response.json({
      candidates: [{ content: { parts: [{ text: '{"intent":"create_listing","crop":"wheat","district":"none","answer":"Published"}' }] } }],
    }));
    const reply = await request(app).post('/api/voice/query').set(auth(farmer.token))
      .send({ mode: 'chat', text: 'I want to sell wheat', lang: 'en' }).expect(200);
    expect(reply.body).toMatchObject({ intent: 'create_listing', engine: 'gemini', replySource: 'app', action: null });
    expect(reply.body.reply.en).toMatch(/How many maunds/);
    expect(reply.body.listingDraft).toBeDefined();
  });

  test('uses Gemini for unfamiliar phrasing and keeps listing confirmation local', async (t) => {
    const farmer = await register('voice.intent@example.com', 'voice_intent', { role: 'farmer' });
    const text = 'مجھے اپنی پیداوار کے لیے گاہک چاہیے';
    config.gemini.apiKey = 'test-gemini-key';
    t.after(() => { config.gemini.apiKey = ''; });
    const gemini = t.mock.method(globalThis, 'fetch', async (_url, options) => {
      const body = JSON.parse(options.body);
      expect(body.contents[0].parts).toEqual([{ text }]);
      expect(body.generationConfig.responseSchema.properties.intent.enum).toContain('create_listing');
      return Response.json({ candidates: [{ content: { parts: [{ text: '{"intent":"create_listing","crop":"none","district":"none"}' }] } }] });
    });
    const draft = await ask(farmer.token, text);
    expect(draft.body).toMatchObject({ intent: 'create_listing', engine: 'gemini' });
    expect(draft.body.listingDraft).toBeDefined();
    const premature = await ask(farmer.token, 'publish', draft.body.listingDraft);
    expect(premature.body).toMatchObject({ intent: 'create_listing', engine: 'built-in', action: null });
    expect(premature.body.reply.en).toBe('Which crop are you selling?');
    expect(gemini.mock.callCount()).toBe(1);
  });

  test('enables the microphone with a Gemini key and routes an Urdu transcript', async (t) => {
    const farmer = await register('voice.audio@example.com', 'voice_audio', { role: 'farmer' });
    config.gemini.apiKey = 'test-gemini-key';
    t.after(() => { config.gemini.apiKey = ''; });
    const transcript = 'مجھے گندم بیچنی ہے';
    t.mock.method(globalThis, 'fetch', async (url, options) => {
      expect(url).toMatch(/generativelanguage\.googleapis\.com/);
      expect(options.headers['x-goog-api-key']).toBe('test-gemini-key');
      const audio = JSON.parse(options.body).contents[0].parts[0].inlineData;
      expect(audio.mimeType).toBe('audio/wav');
      expect(Buffer.from(audio.data, 'base64').toString('ascii', 0, 4)).toBe('RIFF');
      return Response.json({ candidates: [{ content: { parts: [{ text: JSON.stringify({ transcript }) }] } }] });
    });
    const wav = Buffer.alloc(44 + 3200);
    wav.write('RIFF', 0);
    wav.writeUInt32LE(wav.length - 8, 4);
    wav.write('WAVEfmt ', 8);
    wav.writeUInt32LE(16, 16);
    wav.writeUInt16LE(1, 20);
    wav.writeUInt16LE(1, 22);
    wav.writeUInt32LE(16000, 24);
    wav.writeUInt32LE(32000, 28);
    wav.writeUInt16LE(2, 32);
    wav.writeUInt16LE(16, 34);
    wav.write('data', 36);
    wav.writeUInt32LE(3200, 40);

    await request(app).get('/api/voice/status').set(auth(farmer.token))
      .expect(200, { speechToText: true, serverTts: false });
    const reply = await request(app).post('/api/voice/query').set(auth(farmer.token))
      .field('lang', 'ur').attach('audio', wav, { filename: 'voice.wav', contentType: 'audio/wav' }).expect(200);
    expect(reply.body).toMatchObject({ transcript, intent: 'create_listing', params: { crop: 'wheat' } });
    expect(reply.body.listingDraft).toBeDefined();
  });

  test('only publishes a reviewed farmer draft and retries without duplicating it', async () => {
    const farmer = await register('voice.farmer@example.com', 'voice_farmer', { role: 'farmer', district: 'attock' });
    const otherFarmer = await register('voice.other@example.com', 'voice_other', { role: 'farmer' });
    const buyer = await register('voice.buyer@example.com', 'voice_buyer');
    const rejected = await ask(buyer.token, 'مجھے گندم بیچنی ہے');
    expect(rejected.body.listingDraft).toBeUndefined();

    const start = await ask(farmer.token, 'مجھے گندم بیچنی ہے');
    const premature = await ask(farmer.token, 'شائع کرو', start.body.listingDraft);
    expect(premature.body.reply.en).toMatch(/How many maunds/);
    const quantity = await ask(farmer.token, 'پچاس من', premature.body.listingDraft);
    const ambiguous = await ask(farmer.token, '3000 or 3500', quantity.body.listingDraft);
    expect(ambiguous.body.reply.en).toMatch(/What is your asking price/);
    const reviewed = await ask(farmer.token, 'تین ہزار پانچ سو روپے', ambiguous.body.listingDraft);
    expect(reviewed.body.reply.en).toMatch(/50 maunds of Wheat in Attock, at PKR 3500 per maund/);
    const draft = reviewed.body.listingDraft;

    const empty = await request(app).get('/api/listings/mine').set(auth(farmer.token)).expect(200);
    expect(empty.body.items).toHaveLength(0);
    const wrongOwner = await ask(otherFarmer.token, 'شائع کرو', draft);
    expect(wrongOwner.body.action).toBeNull();
    await request(app).get('/api/listings/mine').set(auth(draft)).expect(401);

    const [published, retried] = await Promise.all([ask(farmer.token, 'شائع کرو', draft), ask(farmer.token, 'publish', draft)]);
    expect(retried.body.action).toEqual(published.body.action);
    expect(published.body.action.screen).toBe('Listing');
    const mine = await request(app).get('/api/listings/mine').set(auth(farmer.token)).expect(200);
    expect(mine.body.items).toHaveLength(1);
    expect(mine.body.items[0]).toMatchObject({ crop: 'wheat', quantity: 50, askingPrice: 3500, grade: 'B', images: [] });
  });

  test('allows cancelling a draft before publishing', async () => {
    const farmer = await register('voice.cancel@example.com', 'voice_cancel', { role: 'farmer' });
    const start = await ask(farmer.token, 'sell a crop');
    const cancelled = await ask(farmer.token, 'منسوخ کرو', start.body.listingDraft);
    expect(cancelled.body.reply.en).toBe('Listing draft cancelled.');
    expect(cancelled.body.listingDraft).toBeUndefined();
    const mine = await request(app).get('/api/listings/mine').set(auth(farmer.token)).expect(200);
    expect(mine.body.items).toHaveLength(0);
  });
});

describe('escrow sweep + dispute flow', () => {
  let farmer, buyer;

  async function makeFundedOrder(qty = 10, price = 4000, grade = 'A') {
    const l = await request(app)
      .post('/api/listings')
      .set(auth(farmer.token))
      .field('crop', 'cotton').field('grade', grade).field('quantity', String(qty)).field('askingPrice', String(price)).field('district', 'multan')
      .expect(201);
    const b = await request(app).post(`/api/listings/${l.body.listing.id}/bids`).set(auth(buyer.token)).send({ pricePerUnit: price }).expect(201);
    const a = await request(app).post(`/api/bids/${b.body.bid.id}/accept`).set(auth(farmer.token)).expect(200);
    await request(app).post(`/api/orders/${a.body.order._id}/pay`).set(auth(buyer.token)).send({ method: 'easypaisa', payerAccount: '03120000002' }).expect(200);
    return a.body.order._id;
  }

  before(async () => {
    farmer = await register('farmer.escrow@example.com', 'farmer_escrow', { name: 'Farmer Two', role: 'farmer', district: 'multan', phone: '03120000001' });
    buyer = await register('buyer.escrow@example.com', 'buyer_escrow', { name: 'Buyer Three', role: 'buyer', district: 'lahore', phone: '03120000002' });
  });

  test('auto-releases after the inspection window with no dispute', async () => {
    const id = await makeFundedOrder();
    await request(app).post(`/api/orders/${id}/deliver`).set(auth(farmer.token)).expect(200);
    await Order.updateOne({ _id: id }, { inspectionDeadline: new Date(Date.now() - 1000) });
    const res = await escrow.sweep();
    expect(res.released).toBeGreaterThanOrEqual(1);
    expect((await Order.findById(id)).status).toBe('released');
  });

  test('quantity dispute ignored by the farmer refunds the missing quantity pro-rata', async () => {
    const id = await makeFundedOrder(10, 4000);
    await request(app).post(`/api/orders/${id}/deliver`).set(auth(farmer.token)).expect(200);
    await request(app).post(`/api/orders/${id}/dispute`).set(auth(buyer.token)).field('reason', 'quantity_short').field('receivedQuantity', '8').expect(200);
    await Order.updateOne({ _id: id }, { 'dispute.responseDeadline': new Date(Date.now() - 1000) });
    await escrow.sweep();
    const o = await Order.findById(id);
    expect(o.status).toBe('resolved');
    expect(o.resolution.buyerRefund).toBe(8000);
    expect(o.resolution.farmerAmount).toBe(32000);
  });

  test('quality dispute requires photos', async () => {
    const id = await makeFundedOrder();
    await request(app).post(`/api/orders/${id}/deliver`).set(auth(farmer.token)).expect(200);
    await request(app).post(`/api/orders/${id}/dispute`).set(auth(buyer.token)).field('reason', 'quality_issue').field('receivedGrade', 'C').expect(400);
  });
});

describe('dispute rules (pure)', () => {
  const base = { amount: 100000, quantity: 10, pricePerUnit: 10000, grade: 'A', delivery: { photos: [] } };
  const withDispute = (dispute, extra = {}) => ({ ...base, ...extra, dispute: { photos: [], ...dispute } });

  test('R1: not delivered and no farmer proof -> full refund', () => {
    expect(escrow.decideDispute(withDispute({ reason: 'not_delivered' }))).toMatchObject({ outcome: 'refund_full', buyerRefund: 100000 });
  });
  test('R2: farmer delivery photo, buyer no evidence -> release', () => {
    const o = withDispute({ reason: 'not_delivered' }, { delivery: { photos: ['/uploads/a.jpg'] } });
    expect(escrow.decideDispute(o)).toMatchObject({ outcome: 'release_full', buyerRefund: 0 });
  });
  test('R3: conflicting photo evidence -> split', () => {
    const o = withDispute({ reason: 'not_delivered', photos: ['/b.jpg'] }, { delivery: { photos: ['/a.jpg'] } });
    expect(escrow.decideDispute(o)).toMatchObject({ outcome: 'partial', buyerRefund: 50000 });
  });
  test('R5: farmer proves full quantity, buyer has no photos -> release', () => {
    const o = withDispute({ reason: 'quantity_short', receivedQuantity: 7, farmerResponse: { at: new Date(), photos: ['/w.jpg'] } });
    expect(escrow.decideDispute(o)).toMatchObject({ outcome: 'release_full' });
  });
  test('R7: grade A -> C is a 30% reduction, halved when the farmer contests with photos', () => {
    expect(escrow.decideDispute(withDispute({ reason: 'quality_issue', receivedGrade: 'C', photos: ['/q.jpg'] })).buyerRefund).toBe(30000);
    const contested = withDispute({ reason: 'quality_issue', receivedGrade: 'C', photos: ['/q.jpg'], farmerResponse: { at: new Date(), photos: ['/f.jpg'] } });
    expect(escrow.decideDispute(contested).buyerRefund).toBe(15000);
  });
  test('R6: claimed grade not lower than listed -> release', () => {
    expect(escrow.decideDispute(withDispute({ reason: 'quality_issue', receivedGrade: 'A', photos: ['/q.jpg'] })).outcome).toBe('release_full');
  });
});
