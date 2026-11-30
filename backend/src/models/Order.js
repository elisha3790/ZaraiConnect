const mongoose = require('mongoose');

/*
 * Escrow order lifecycle:
 *   awaiting_payment -> funded -> delivered -> released
 *                                    \-> disputed -> resolved
 *   awaiting_payment -> cancelled
 */
const STATUSES = ['awaiting_payment', 'funded', 'delivered', 'disputed', 'released', 'resolved', 'cancelled'];

const evidenceSchema = new mongoose.Schema({ note: String, photos: [String], at: Date }, { _id: false });

const orderSchema = new mongoose.Schema(
  {
    listing: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true },
    bid: { type: mongoose.Schema.Types.ObjectId, ref: 'Bid', required: true, unique: true },
    farmer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    buyer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    crop: String,
    grade: { type: String, enum: ['A', 'B', 'C'] },
    quantity: { type: Number, required: true },
    pricePerUnit: { type: Number, required: true },
    amount: { type: Number, required: true }, // total PKR held in escrow
    fee: { type: Number, default: 0 },
    status: { type: String, enum: STATUSES, default: 'awaiting_payment', index: true },
    payment: {
      method: { type: String, enum: ['easypaisa', 'jazzcash', 'bank'] },
      reference: String,
      paidAt: Date,
    },
    delivery: {
      note: String,
      photos: [String],
      quantity: Number,
      at: Date,
    },
    inspectionDeadline: { type: Date, index: true },
    dispute: {
      reason: { type: String, enum: ['not_delivered', 'quantity_short', 'quality_issue'] },
      description: String,
      photos: [String],
      receivedQuantity: Number,
      receivedGrade: { type: String, enum: ['A', 'B', 'C'] },
      filedAt: Date,
      responseDeadline: { type: Date, index: true },
      farmerResponse: evidenceSchema,
    },
    resolution: {
      outcome: { type: String, enum: ['release_full', 'refund_full', 'partial'] },
      farmerAmount: Number,
      buyerRefund: Number,
      rule: String,
      by: { type: String, enum: ['system', 'admin'] },
      at: Date,
    },
    timeline: [{ status: String, note: String, at: { type: Date, default: Date.now }, _id: false }],
  },
  { timestamps: true }
);

orderSchema.methods.log = function log(status, note) {
  this.status = status;
  this.timeline.push({ status, note, at: new Date() });
};

orderSchema.statics.STATUSES = STATUSES;

module.exports = mongoose.model('Order', orderSchema);
