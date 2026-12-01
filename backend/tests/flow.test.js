require('./setup');
const { describe, test, before, after } = require('node:test');
const { expect } = require('expect');
const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');
const { Order, Transaction } = require('../src/models');
const escrow = require('../src/services/escrow');
const config = require('../src/config');
const ml = require('../src/services/mlClient');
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
  const r = await request(app).post('/api/auth/register').send(body).expect(201);
  return { token: r.body.token, user: r.body.user };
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

test('disease scans show a localized plan only when the original prediction is decisive', async (t) => {
  const farmer = await register('farmer.scan@example.com', 'farmer_scan', { role: 'farmer' });
  const leafBlast = 'rice__leaf_blast';
  const brownSpot = 'rice__brown_spot';
  const predict = t.mock.method(ml, 'predictDisease', async () => null);
  const catalog = await request(app).get('/api/disease/treatments').set(auth(farmer.token)).expect(200);
  expect(catalog.body.items.find((guide) => guide.name.en === 'Cotton leaf curl disease').treatment.organic.ur).toBeTruthy();

  async function scan(rawConfidence, runnerUp) {
    predict.mock.mockImplementation(async () => ({
      label: leafBlast,
      raw_confidence: rawConfidence,
      confidence: 1 - runnerUp,
      top: [
        { label: leafBlast, confidence: 1 - runnerUp, raw_confidence: rawConfidence },
        { label: brownSpot, confidence: runnerUp, raw_confidence: rawConfidence * runnerUp / (1 - runnerUp) },
      ],
    }));
    const response = await request(app).post('/api/disease/detect').set(auth(farmer.token))
      .field('crop', 'rice')
      .attach('image', Buffer.from('stubbed image'), { filename: 'leaf.jpg', contentType: 'image/jpeg' })
      .expect(200);
    await fs.unlink(path.join(UPLOAD_DIR, path.basename(response.body.image)));
    return response.body;
  }

  const diagnosed = await scan(0.78, 0.2);
  expect(diagnosed.treatment.crop).toBe('rice');
  expect(diagnosed.treatment.treatment.spray.en).toMatch(/Azoxystrobin/);
  expect(diagnosed.treatment.treatment.prevention.ur).toBeTruthy();
  expect(diagnosed.message).toBeNull();

  const weak = await scan(0.28, 0.05);
  expect(weak.confident).toBe(false);
  expect(weak.confidence).toBe(0.28);
  expect(weak.treatment).toBeNull();
  expect(weak.message.en).toMatch(/uncertain/);

  const ambiguous = await scan(0.52, 0.46);
  expect(ambiguous.confident).toBe(false);
  expect(ambiguous.treatment).toBeNull();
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
    const paid = await request(app).post(`/api/orders/${id}/pay`).set(auth(buyer.token)).send({ method: 'jazzcash', payerAccount: '03110000002' }).expect(200);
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
