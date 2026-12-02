/* In-app admin dashboard API. */
const router = require('express').Router();
const { z } = require('zod');
const { User, Listing, Bid, Order, DiseaseScan, Transaction } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');
const { HttpError, validate } = require('../utils/http');
const escrow = require('../services/escrow');
const { serialize: serializeOrder, withParties } = require('./orders');
const { serialize: serializeListing } = require('./listings');

router.use(requireAuth, requireRole('admin'));

router.get('/stats', async (_req, res) => {
  const since = new Date(Date.now() - 30 * 86400_000);
  const farmers = await User.countDocuments({ role: 'farmer' });
  const buyers = await User.countDocuments({ role: 'buyer' });
  const activeListings = await Listing.countDocuments({ status: 'active' });
  const soldListings = await Listing.countDocuments({ status: 'sold' });
  const bids = await Bid.countDocuments();
  const scans = await DiseaseScan.countDocuments();
  const ordersByStatus = await Order.aggregate([
    { $group: { _id: '$status', count: { $sum: 1 } } },
  ]);
  const ordersStatusObj = {};
  ordersByStatus.forEach((o) => { ordersStatusObj[o._id] = o.count; });
  // Money currently held: paid orders that are not settled yet.
  const escrowHeld = await Order.aggregate([
    { $match: { status: { $in: ['funded', 'delivered', 'disputed'] } } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const released = await Transaction.aggregate([
    { $match: { type: 'release' } },
    { $group: { _id: null, total: { $sum: '$amount' } } },
  ]);
  const cropsListed = await Listing.aggregate([
    { $match: { createdAt: { $gte: since } } },
    { $group: { _id: '$crop', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
  ]);
  const diseaseCounts = await DiseaseScan.aggregate([
    { $match: { createdAt: { $gte: since } } },
    { $group: { _id: '$label', count: { $sum: 1 } } },
    { $sort: { count: -1 } },
    { $limit: 10 },
  ]);
  res.json({
    users: { farmers, buyers },
    listings: { active: activeListings, sold: soldListings },
    bids,
    diseaseScans: scans,
    orders: ordersStatusObj,
    escrowHeld: escrowHeld[0]?.total || 0,
    paidToFarmers: released[0]?.total || 0,
    last30Days: { cropsListed, diseases: diseaseCounts },
  });
});

router.get('/users', async (req, res) => {
  const q = validate(z.object({ role: z.enum(['farmer', 'buyer', 'admin']).optional(), search: z.string().optional() }), req.query);
  const filter = {};
  if (q.role) filter.role = q.role;
  if (q.search) {
    const rx = new RegExp(q.search.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { username: rx }, { email: rx }, { phone: rx }];
  }
  const users = await User.find(filter).sort({ createdAt: -1 }).limit(200);
  res.json({ items: users.map((u) => u.toPublic()) });
});

router.patch('/users/:id', async (req, res) => {
  const { isBlocked } = validate(z.object({ isBlocked: z.boolean() }), req.body);
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found');
  if (user.role === 'admin') throw new HttpError(400, 'Admins cannot be blocked');
  user.isBlocked = isBlocked;
  await user.save();
  if (isBlocked) await Listing.updateMany({ farmer: user._id, status: 'active' }, { status: 'closed' });
  res.json({ user: user.toPublic() });
});

router.get('/listings', async (req, res) => {
  const { status } = validate(z.object({ status: z.enum(['active', 'sold', 'closed']).optional() }), req.query);
  const items = await Listing.find(status ? { status } : {}).sort({ createdAt: -1 }).limit(200).populate('farmer', 'name username email phone district');
  res.json({ items: items.map((l) => serializeListing(l, req.user)) });
});

router.get('/orders', async (req, res) => {
  const { status } = validate(z.object({ status: z.string().optional() }), req.query);
  const items = await Order.find(status ? { status } : {}).sort({ updatedAt: -1 }).limit(200).populate([
    { path: 'farmer', select: 'name username email phone' },
    { path: 'buyer', select: 'name username email phone' },
  ]);
  res.json({ items: items.map(serializeOrder) });
});

// Manual override of an open dispute (the rules engine normally settles it automatically).
router.post('/orders/:id/resolve', async (req, res) => {
  const body = validate(z.object({ buyerRefund: z.coerce.number().min(0), note: z.string().min(3) }), req.body);
  const order = await Order.findById(req.params.id);
  if (!order) throw new HttpError(404, 'Order not found');
  if (!['delivered', 'disputed'].includes(order.status)) throw new HttpError(409, `Order is ${order.status}`);
  if (body.buyerRefund > order.amount) throw new HttpError(400, 'Refund cannot exceed the order amount');
  const outcome = body.buyerRefund === 0 ? 'release_full' : body.buyerRefund === order.amount ? 'refund_full' : 'partial';
  const settled = await escrow.settle(order._id, { outcome, buyerRefund: body.buyerRefund, rule: `Admin: ${body.note}` }, 'admin');
  res.json({ order: serializeOrder(await withParties(settled)) });
});

router.get('/transactions', async (_req, res) => {
  const items = await Transaction.find().sort({ createdAt: -1 }).limit(200).populate('user', 'name username email phone role');
  res.json({ items });
});

module.exports = router;