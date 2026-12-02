/*
 * Escrow engine.
 *
 *  1. Farmer accepts a bid            -> order `awaiting_payment`
 *  *  2. Buyer pays into escrow           -> `funded`
 *  *  3. Farmer marks delivered (+photos) -> `delivered`, buyer gets an inspection window (24 h)
 *  *  4a. Buyer confirms, or the window expires          -> `released` (farmer paid)
 *  *  4b. Buyer disputes inside the window (+evidence)   -> `disputed`, farmer gets 24 h to respond
 *  *  5. Farmer responds or the response window expires  -> `resolved` by the predefined rules below
 *
 * Every rule is deterministic and based only on photos, timestamps and quantities, so no admin is
 * needed. Admins can still override a resolution from the dashboard.
 */
const config = require('../config');
const { Order, Listing, Bid, Transaction, User } = require('../models');
const { gateway } = require('./payments');
const { notify } = require('./notify');
const { emitToUser } = require('../socket');
const { HttpError } = require('../utils/http');
const { cropById } = require('../data/crops');

const PAYMENT_WINDOW_HOURS = 48;
const GRADE_RANK = { A: 3, B: 2, C: 1 };
const GRADE_DISCOUNT_PER_STEP = 0.15;

const hours = (h) => h * 3600_000;
const money = (n) => Math.round(n);
const cropName = (id) => cropById[id] || { en: id, ur: id };

function broadcast(order) {
  const payload = { id: String(order._id), status: order.status };
  emitToUser(order.farmer, 'order:updated', payload);
  emitToUser(order.buyer, 'order:updated', payload);
}

async function createOrderFromBid(bid, listing) {
  const amount = money(bid.pricePerUnit * bid.quantity);
  const order = new Order({
    listing: listing._id,
    bid: bid._id,
    farmer: listing.farmer,
    buyer: bid.buyer,
    crop: listing.crop,
    grade: listing.grade,
    quantity: bid.quantity,
    pricePerUnit: bid.pricePerUnit,
    amount,
  });
  order.log('awaiting_payment', 'Bid accepted by farmer');
  await order.save();
  broadcast(order); // the buyer's Orders tab updates live
  return order;
}

async function pay(order, buyer, { method, payerAccount }) {
  if (String(order.buyer) !== String(buyer._id)) throw new HttpError(403, 'Not your order');
  if (order.status !== 'awaiting_payment') throw new HttpError(409, `Order is ${order.status}`);

  // Claim the order first, so a double tap or a retried request cannot collect the money twice.
  const paidAt = new Date();
  const claimed = await Order.findOneAndUpdate(
    { _id: order._id, status: 'awaiting_payment' },
    {
      $set: { status: 'funded', payment: { method, paidAt } },
      $push: { timeline: { status: 'funded', note: `PKR ${order.amount} held in escrow via ${method}`, at: paidAt } },
    },
    { returnDocument: 'after' }
  );
  if (!claimed) throw new HttpError(409, 'This order is already paid or was cancelled');

  let res;
  try {
    res = await gateway.collect({ amount: order.amount, method, payerAccount });
  } catch (err) {
    await Order.updateOne(
      { _id: order._id, status: 'funded', 'payment.reference': { $exists: false } },
      { $set: { status: 'awaiting_payment' }, $unset: { payment: 1 }, $pop: { timeline: 1 } }
    );
    throw err;
  }
  claimed.payment.reference = res.reference;
  await Order.updateOne({ _id: order._id }, { $set: { 'payment.reference': res.reference } });
  order = claimed;
  await Transaction.create({ order: order._id, user: buyer._id, type: 'deposit', amount: order.amount, method, reference: res.reference });

  const c = cropName(order.crop);
  await notify(order.farmer, 'order_funded', {
    title: { en: 'Payment secured in escrow', ur: 'رقم ایسکرو میں محفوظ ہو گئی' },
    body: {
      en: `The buyer has paid PKR ${order.amount} for ${order.quantity} maund ${c.en}. Deliver the crop and mark it delivered.`,
      ur: `خریدار نے ${order.quantity} من ${c.ur} کے لیے ${order.amount} روپے جمع کرا دیے ہیں۔ فصل پہنچا کر "ڈیلیور ہو گیا" دبائیں۔`,
    },
    data: { orderId: String(order._id) },
  });
  broadcast(order);
  return order;
}

async function markDelivered(order, farmer, { note, photos = [], quantity }) {
  if (String(order.farmer) !== String(farmer._id)) throw new HttpError(403, 'Not your order');
  if (order.status !== 'funded') throw new HttpError(409, `Order is ${order.status}`);

  order.delivery = { note, photos, quantity: quantity ?? order.quantity, at: new Date() };
  order.inspectionDeadline = new Date(Date.now() + hours(config.escrow.inspectionHours));
  order.log('delivered', 'Farmer marked the order as delivered');
  await order.save();

  await notify(order.buyer, 'order_delivered', {
    title: { en: 'Crop delivered — please inspect', ur: 'فصل پہنچ گئی — معائنہ کریں' },
    body: {
      en: `Inspect the delivery and confirm within ${config.escrow.inspectionHours} hours, or raise a dispute. Payment is released automatically after that.`,
      ur: `${config.escrow.inspectionHours} گھنٹوں میں مال چیک کر کے تصدیق کریں یا شکایت درج کریں، ورنہ رقم خودبخود کسان کو منتقل ہو جائے گی۔`,
    },
    data: { orderId: String(order._id) },
  });
  broadcast(order);
  return order;
}

async function fileDispute(order, buyer, { reason, description, photos = [], receivedQuantity, receivedGrade }) {
  if (String(order.buyer) !== String(buyer._id)) throw new HttpError(403, 'Not your order');
  if (order.status !== 'delivered') throw new HttpError(409, 'Disputes can only be raised after delivery');
  if (order.inspectionDeadline < new Date()) throw new HttpError(409, 'The inspection window has closed');
  if (reason === 'quantity_short' && !(receivedQuantity >= 0 && receivedQuantity < order.quantity)) {
    throw new HttpError(400, 'Enter the quantity you actually received (less than the ordered quantity)');
  }
  if (reason === 'quality_issue') {
    if (!photos.length) throw new HttpError(400, 'Attach at least one photo of the crop quality');
    if (!receivedGrade) throw new HttpError(400, 'Select the grade you actually received');
  }

  order.dispute = {
    reason,
    description,
    photos,
    receivedQuantity,
    receivedGrade,
    filedAt: new Date(),
    responseDeadline: new Date(Date.now() + hours(config.escrow.disputeResponseHours)),
  };
  order.log('disputed', `Buyer raised a dispute: ${reason}`);
  await order.save();

  await notify(order.farmer, 'order_disputed', {
    title: { en: 'Buyer raised a dispute', ur: 'خریدار نے شکایت درج کی ہے' },
    body: {
      en: `Respond with photos within ${config.escrow.disputeResponseHours} hours, otherwise the dispute is settled on the buyer's evidence.`,
      ur: `${config.escrow.disputeResponseHours} گھنٹوں میں تصاویر کے ساتھ جواب دیں، ورنہ فیصلہ خریدار کے ثبوت پر ہوگا۔`,
    },
    data: { orderId: String(order._id) },
  });
  broadcast(order);
  return order;
}

async function respondToDispute(order, farmer, { note, photos = [] }) {
  if (String(order.farmer) !== String(farmer._id)) throw new HttpError(403, 'Not your order');
  if (order.status !== 'disputed') throw new HttpError(409, 'There is no open dispute on this order');
  if (order.dispute.farmerResponse?.at) throw new HttpError(409, 'You have already responded');

  order.dispute.farmerResponse = { note, photos, at: new Date() };
  await order.save();
  return settle(order._id, decideDispute(order), 'system');
}

function decideDispute(order) {
  const d = order.dispute;
  const buyerHasPhotos = (d.photos || []).length > 0;
  const farmerResponded = Boolean(d.farmerResponse?.at);
  const farmerHasPhotos = (order.delivery?.photos || []).length > 0 || (d.farmerResponse?.photos || []).length > 0;
  const full = order.amount;

  if (d.reason === 'not_delivered') {
    if (!farmerHasPhotos) {
      return { outcome: 'refund_full', buyerRefund: full, rule: 'R1: no photo proof of delivery from the farmer — full refund' };
    }
    if (!buyerHasPhotos) {
      return { outcome: 'release_full', buyerRefund: 0, rule: 'R2: farmer has photo proof of delivery, buyer has no counter-evidence — payment released' };
    }
    return { outcome: 'partial', buyerRefund: money(full / 2), rule: 'R3: both parties submitted conflicting photo evidence — amount split equally' };
  }

  if (d.reason === 'quantity_short') {
    const shortfall = order.quantity - d.receivedQuantity;
    const proRata = money(shortfall * order.pricePerUnit);
    if (buyerHasPhotos || !farmerResponded) {
      return {
        outcome: 'partial',
        buyerRefund: proRata,
        rule: `R4: ${shortfall} maund short (${buyerHasPhotos ? 'buyer weighing photos' : 'farmer did not respond'}) — refund for the missing quantity`,
      };
    }
    if (farmerHasPhotos) {
      return { outcome: 'release_full', buyerRefund: 0, rule: 'R5: farmer proved full quantity with photos, buyer gave no evidence — payment released' };
    }
    return { outcome: 'partial', buyerRefund: proRata, rule: 'R4: quantity claim not contested with evidence — refund for the missing quantity' };
  }

  if (d.reason === 'quality_issue') {
    const steps = (GRADE_RANK[order.grade] || 2) - (GRADE_RANK[d.receivedGrade] || 2);
    if (steps <= 0) {
      return { outcome: 'release_full', buyerRefund: 0, rule: 'R6: received grade is not lower than the listed grade — payment released' };
    }
    let rate = steps * GRADE_DISCOUNT_PER_STEP;
    if (farmerResponded && farmerHasPhotos) rate /= 2;
    return {
      outcome: 'partial',
      buyerRefund: money(full * rate),
      rule: `R7: grade ${order.grade}→${d.receivedGrade} — ${Math.round(rate * 100)}% price reduction${farmerResponded && farmerHasPhotos ? ' (halved: farmer contested with photos)' : ''}`,
    };
  }

  return { outcome: 'release_full', buyerRefund: 0, rule: 'R0: unknown dispute reason — payment released' };
}

async function settle(orderId, { outcome, buyerRefund, rule }, by) {
  const claimed = await Order.findOneAndUpdate(
    { _id: orderId, status: { $in: ['delivered', 'disputed'] }, 'resolution.at': { $exists: false } },
    { $set: { 'resolution.at': new Date() } },
    { returnDocument: 'after' }
  );
  if (!claimed) throw new HttpError(409, 'Order has already been settled');

  const order = claimed;
  const refund = Math.min(Math.max(0, buyerRefund), order.amount);
  const gross = order.amount - refund;
  const fee = money((gross * config.escrow.platformFeePercent) / 100);
  const farmerAmount = gross - fee;

  const farmer = await User.findById(order.farmer);
  const buyer = await User.findById(order.buyer);
  if (farmerAmount > 0) {
    const p = await gateway.payout({ amount: farmerAmount, account: farmer?.payoutAccount });
    await Transaction.create({ order: order._id, user: order.farmer, type: 'release', amount: farmerAmount, method: farmer?.payoutAccount?.method, reference: p.reference });
  }
  if (refund > 0) {
    const p = await gateway.payout({ amount: refund, account: { method: order.payment?.method } });
    await Transaction.create({ order: order._id, user: order.buyer, type: 'refund', amount: refund, method: order.payment?.method, reference: p.reference });
  }
  if (fee > 0) {
    await Transaction.create({ order: order._id, user: order.farmer, type: 'fee', amount: fee });
  }
  const wasDisputed = order.status === 'disputed';
  order.fee = fee;
  order.resolution = { outcome, farmerAmount, buyerRefund: refund, rule, by, at: order.resolution.at };
  order.log(wasDisputed ? 'resolved' : 'released', rule);
  await order.save();

  const msg = {
    en: `Order settled: PKR ${farmerAmount} paid to the farmer${refund ? `, PKR ${refund} refunded to the buyer` : ''}. ${rule}`,
    ur: `سودا مکمل: کسان کو ${farmerAmount} روپے ادا${refund ? `، خریدار کو ${refund} روپے واپس` : ''}۔`,
  };
  for (const u of [farmer, buyer].filter(Boolean)) {
    await notify(u._id, 'order_settled', { title: { en: 'Payment settled', ur: 'ادائیگی مکمل' }, body: msg, data: { orderId: String(order._id) } });
  }
  broadcast(order);
  return order;
}

async function confirmReceipt(order, buyer) {
  if (String(order.buyer) !== String(buyer._id)) throw new HttpError(403, 'Not your order');
  if (order.status !== 'delivered') throw new HttpError(409, `Order is ${order.status}`);
  return settle(order._id, { outcome: 'release_full', buyerRefund: 0, rule: 'Buyer confirmed receipt' }, 'system');
}

async function cancelUnpaid(order, note) {
  // Only cancel if the buyer has still not paid; the payment may have landed since the order was loaded.
  const cancelled = await Order.findOneAndUpdate(
    { _id: order._id, status: 'awaiting_payment' },
    { $set: { status: 'cancelled' }, $push: { timeline: { status: 'cancelled', note, at: new Date() } } },
    { returnDocument: 'after' }
  );
  if (!cancelled) return false;
  await Bid.updateOne({ _id: order.bid }, { status: 'rejected' });
  // Relist with fresh bid totals: the other bids were rejected when this one was accepted.
  const pending = await Bid.find({ listing: order.listing, status: 'pending' }).select('pricePerUnit').lean();
  await Listing.updateOne(
    { _id: order.listing },
    {
      $set: { status: 'active', bidCount: pending.length, highestBid: Math.max(0, ...pending.map((b) => b.pricePerUnit)) },
      $unset: { acceptedBid: 1 },
    }
  );
  broadcast(cancelled);
  return true;
}

/** Background job: auto-release, auto-resolve and expire orders whose deadlines passed. */
async function sweep(now = new Date()) {
  const results = { released: 0, resolved: 0, cancelled: 0 };

  const toRelease = await Order.find({ status: 'delivered', inspectionDeadline: { $lte: now } });
  for (const o of toRelease) {
    try {
      await settle(o._id, { outcome: 'release_full', buyerRefund: 0, rule: 'Inspection window expired without a dispute — auto-released' }, 'system');
      results.released += 1;
    } catch (err) {
      if (err.status !== 409) console.error('[escrow] release failed', o._id, err);
    }
  }

  const toResolve = await Order.find({ status: 'disputed', 'dispute.responseDeadline': { $lte: now } });
  for (const o of toResolve) {
    try {
      await settle(o._id, decideDispute(o), 'system');
      results.resolved += 1;
    } catch (err) {
      if (err.status !== 409) console.error('[escrow] resolve failed', o._id, err);
    }
  }

  const unpaid = await Order.find({ status: 'awaiting_payment', createdAt: { $lte: new Date(now - hours(PAYMENT_WINDOW_HOURS)) } });
  for (const o of unpaid) {
    if (await cancelUnpaid(o, `Buyer did not pay within ${PAYMENT_WINDOW_HOURS} hours`)) results.cancelled += 1;
  }
  return results;
}

let timer = null;
function startSweeper() {
  if (timer) return;
  timer = setInterval(() => sweep().catch((e) => console.error('[escrow] sweep failed', e)), config.escrow.sweepIntervalMs);
  timer.unref();
}
function stopSweeper() {
  clearInterval(timer);
  timer = null;
}

module.exports = {
  createOrderFromBid,
  pay,
  markDelivered,
  fileDispute,
  respondToDispute,
  confirmReceipt,
  decideDispute,
  settle,
  cancelUnpaid,
  sweep,
  startSweeper,
  stopSweeper,
};