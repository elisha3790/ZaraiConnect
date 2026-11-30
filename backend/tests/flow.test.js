require('./setup');
const { describe, test, before, after } = require('node:test');
const { expect } = require('expect');
const request = require('supertest');
const db = require('../src/db');
const { createApp } = require('../src/app');
const { Order, Transaction } = require('../src/models');
const escrow = require('../src/services/escrow');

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
