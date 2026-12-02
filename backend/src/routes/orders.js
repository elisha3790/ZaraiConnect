/* Escrow orders. Contact details of the other party are shared once a bid is accepted. */
const router = require('express').Router();
const { z } = require('zod');
const { Order } = require('../models');
const { requireAuth, requireRole } = require('../middleware/auth');
const { images, fileUrl } = require('../middleware/upload');
const { HttpError, validate } = require('../utils/http');
const { cropById } = require('../data/crops');
const { METHODS } = require('../services/payments');
const escrow = require('../services/escrow');

const PARTY = 'name username email phone district';

function serialize(order) {
  const o = order.toObject ? order.toObject() : order;
  const crop = cropById[o.crop];
  return { ...o, id: o._id, cropName: crop ? { en: crop.en, ur: crop.ur } : { en: o.crop, ur: o.crop } };
}

async function loadOrder(req) {
  const order = await Order.findById(req.params.id);
  if (!order) throw new HttpError(404, 'Order not found');
  const mine = [String(order.farmer), String(order.buyer)].includes(String(req.user._id));
  if (!mine && req.user.role !== 'admin') throw new HttpError(403, 'Not your order');
  return order;
}

const withParties = (order) => order.populate([{ path: 'farmer', select: PARTY }, { path: 'buyer', select: PARTY }, { path: 'listing', select: 'images grade district' }]);

router.get('/', requireAuth, async (req, res) => {
  const filter = req.user.role === 'farmer' ? { farmer: req.user._id } : { buyer: req.user._id };
  const orders = await Order.find(filter).sort({ updatedAt: -1 }).populate([{ path: 'farmer', select: PARTY }, { path: 'buyer', select: PARTY }]);
  res.json({ items: orders.map(serialize) });
});

router.get('/:id', requireAuth, async (req, res) => {
  const order = await loadOrder(req);
  await withParties(order);
  res.json({ order: serialize(order) });
});

router.post('/:id/pay', requireAuth, requireRole('buyer'), async (req, res) => {
  const body = validate(z.object({ method: z.enum(METHODS), payerAccount: z.string().min(5, 'Enter your account / mobile number') }), req.body);
  const order = await escrow.pay(await loadOrder(req), req.user, body);
  res.json({ order: serialize(await withParties(order)) });
});

router.post('/:id/deliver', requireAuth, requireRole('farmer'), images.array('photos', 6), async (req, res) => {
  const body = validate(z.object({ note: z.string().max(500).optional(), quantity: z.coerce.number().min(1).optional() }), req.body);
  const order = await escrow.markDelivered(await loadOrder(req), req.user, { ...body, photos: (req.files || []).map(fileUrl) });
  res.json({ order: serialize(await withParties(order)) });
});

router.post('/:id/confirm', requireAuth, requireRole('buyer'), async (req, res) => {
  const order = await escrow.confirmReceipt(await loadOrder(req), req.user);
  res.json({ order: serialize(await withParties(order)) });
});

router.post('/:id/dispute', requireAuth, requireRole('buyer'), images.array('photos', 6), async (req, res) => {
  const body = validate(
    z.object({
      reason: z.enum(['not_delivered', 'quantity_short', 'quality_issue']),
      description: z.string().max(1000).default(''),
      receivedQuantity: z.coerce.number().min(0).optional(),
      receivedGrade: z.enum(['A', 'B', 'C']).optional(),
    }),
    req.body
  );
  const order = await escrow.fileDispute(await loadOrder(req), req.user, { ...body, photos: (req.files || []).map(fileUrl) });
  res.json({ order: serialize(await withParties(order)) });
});

router.post('/:id/respond', requireAuth, requireRole('farmer'), images.array('photos', 6), async (req, res) => {
  const body = validate(z.object({ note: z.string().max(1000).default('') }), req.body);
  const order = await escrow.respondToDispute(await loadOrder(req), req.user, { ...body, photos: (req.files || []).map(fileUrl) });
  res.json({ order: serialize(await withParties(order)) });
});

module.exports = { router, serialize, withParties };
