/*
 * Demo data: an admin, two farmers, two buyers and a few listings around Attock / Punjab.
 * Runs automatically with the in-memory database, or with `npm run seed` against a real one.
 * Log in with any of the phone numbers below; in development the OTP is shown in the app.
 */
const { User, Listing } = require('./models');
const { cropById, districtById } = require('./data/crops');
const ml = require('./services/mlClient');

const USERS = [
  { phone: process.env.ADMIN_PHONE || '03000000000', name: 'Admin', role: 'admin', district: 'attock', cnic: '3710100000001' },
  { phone: '03011111111', name: 'Muhammad Aslam', role: 'farmer', district: 'attock', cnic: '3710111111111' },
  { phone: '03022222222', name: 'Ghulam Rasool', role: 'farmer', district: 'multan', cnic: '3630122222222' },
  { phone: '03033333333', name: 'Ali Traders', role: 'buyer', district: 'rawalpindi', cnic: '3740133333333' },
  { phone: '03044444444', name: 'Lahore Flour Mills', role: 'buyer', district: 'lahore', cnic: '3520144444444' },
];

const LISTINGS = [
  { farmer: '03011111111', crop: 'wheat', grade: 'A', quantity: 150, askingPrice: 3900, district: 'attock', jitter: [0.02, -0.03], description: 'Fresh wheat, cleaned and dried. Available for pickup in Attock.' },
  { farmer: '03011111111', crop: 'chickpea', grade: 'B', quantity: 40, askingPrice: 10500, district: 'attock', jitter: [-0.04, 0.05], description: 'Desi chana from barani land.' },
  { farmer: '03011111111', crop: 'maize', grade: 'B', quantity: 200, askingPrice: 2700, district: 'rawalpindi', jitter: [0.05, 0.02], description: 'Dried maize grain, bagged.' },
  { farmer: '03022222222', crop: 'cotton', grade: 'A', quantity: 120, askingPrice: 8400, district: 'multan', jitter: [0.03, 0.04], description: 'Clean phutti, first picking.' },
  { farmer: '03022222222', crop: 'mango', grade: 'A', quantity: 60, askingPrice: 5200, district: 'multan', jitter: [-0.02, -0.06], description: 'Chaunsa mango, orchard fresh.' },
  { farmer: '03022222222', crop: 'wheat', grade: 'B', quantity: 300, askingPrice: 3700, district: 'bahawalpur', jitter: [0.01, 0.01], description: 'Wheat ready for loading.' },
];

async function seed({ quiet = false } = {}) {
  const byPhone = {};
  for (const u of USERS) {
    const d = districtById[u.district];
    byPhone[u.phone] = await User.findOneAndUpdate(
      { phone: u.phone },
      { $setOnInsert: { ...u, location: { type: 'Point', coordinates: [d.lng, d.lat] } } },
      { upsert: true, returnDocument: 'after' }
    );
  }

  if ((await Listing.estimatedDocumentCount()) === 0) {
    for (const l of LISTINGS) {
      const d = districtById[l.district];
      const p = await ml.tryPredictPrice({ crop: l.crop, grade: l.grade, quantity: l.quantity, district: l.district, month: new Date().getMonth() + 1 });
      await Listing.create({
        farmer: byPhone[l.farmer]._id,
        crop: l.crop,
        category: cropById[l.crop].category,
        grade: l.grade,
        quantity: l.quantity,
        askingPrice: l.askingPrice,
        description: l.description,
        district: l.district,
        location: { type: 'Point', coordinates: [d.lng + l.jitter[1], d.lat + l.jitter[0]] },
        aiPrice: p ? { predicted: p.predicted, low: p.low, high: p.high, model: p.model } : undefined,
      });
    }
  }
  if (!quiet) {
    console.log('[seed] demo accounts (log in with OTP):');
    for (const u of USERS) console.log(`        ${u.role.padEnd(6)} ${u.phone}  ${u.name}`);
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
