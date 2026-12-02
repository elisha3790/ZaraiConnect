/*
 * Demo data: an admin, two farmers, two buyers and a few listings around Attock / Punjab.
 * Runs automatically with the in-memory database, or with `npm run seed` against a real one.
 * Log in with any email below and the demo password (printed on seed; default "zaraiconnect").
 */
const bcrypt = require('bcryptjs');
const { User, Listing } = require('./models');
const { cropById, districtById } = require('./data/crops');
const ml = require('./services/mlClient');
const LISTINGS = require('./data/demoListings');

const DEMO_PASSWORD = process.env.SEED_PASSWORD || 'zaraiconnect';

const USERS = [
  { username: 'admin', name: 'Admin', email: process.env.ADMIN_EMAIL || 'admin@zaraiconnect.pk', phone: '03000000000', role: 'admin', district: 'attock' },
  { username: 'aslam', name: 'Muhammad Aslam', email: 'aslam@zaraiconnect.pk', phone: '03011111111', role: 'farmer', district: 'attock' },
  { username: 'ghulam', name: 'Ghulam Rasool', email: 'ghulam@zaraiconnect.pk', phone: '03022222222', role: 'farmer', district: 'multan' },
  { username: 'alitraders', name: 'Ali Traders', email: 'ali@zaraiconnect.pk', phone: '03033333333', role: 'buyer', district: 'rawalpindi' },
  { username: 'flourmills', name: 'Lahore Flour Mills', email: 'mills@zaraiconnect.pk', phone: '03044444444', role: 'buyer', district: 'lahore' },
];

async function seed({ quiet = false } = {}) {
  const passwordHash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const byEmail = {};
  for (const u of USERS) {
    const d = districtById[u.district];
    const existing = await User.findOne({ email: u.email });
    if (existing) {
      Object.assign(existing, u, { passwordHash, emailVerifiedAt: existing.emailVerifiedAt || new Date(), location: { type: 'Point', coordinates: [d.lng, d.lat] } });
      await existing.save();
      byEmail[u.email] = existing;
    } else {
      byEmail[u.email] = await User.create({
        ...u,
        passwordHash,
        emailVerifiedAt: new Date(),
        language: 'ur',
        location: { type: 'Point', coordinates: [d.lng, d.lat] },
      });
    }
  }

  if ((await Listing.estimatedDocumentCount()) === 0) {
    for (const l of LISTINGS) {
      const p = await ml.tryPredictPrice({ crop: l.crop, grade: l.grade, quantity: l.quantity, district: l.district, month: new Date().getMonth() + 1 });
      await Listing.create({
        farmer: byEmail[l.farmer]._id,
        crop: l.crop,
        category: cropById[l.crop].category,
        grade: l.grade,
        quantity: l.quantity,
        askingPrice: l.askingPrice,
        description: l.description,
        district: l.district,
        locationSource: 'demo',
        aiPrice: p ? { predicted: p.predicted, low: p.low, high: p.high, model: p.model } : undefined,
      });
    }
  }
  if (!quiet) {
    console.log(`[seed] demo accounts (password: ${DEMO_PASSWORD}):`);
    for (const u of USERS) console.log(`        ${u.role.padEnd(6)} ${u.email.padEnd(28)} @${u.username}`);
  }
}

module.exports = { seed };

if (require.main === module) {
  const db = require('./db');
  db.connect()
    .then(() => seed())
    .then(() => db.disconnect())
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
