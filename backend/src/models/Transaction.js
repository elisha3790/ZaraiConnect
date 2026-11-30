const mongoose = require('mongoose');

// Escrow ledger: every movement of money in or out of escrow is recorded here.
const transactionSchema = new mongoose.Schema(
  {
    order: { type: mongoose.Schema.Types.ObjectId, ref: 'Order', required: true, index: true },
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    type: { type: String, enum: ['deposit', 'release', 'refund', 'fee'], required: true },
    amount: { type: Number, required: true },
    method: String,
    reference: String,
  },
  { timestamps: true }
);

module.exports = mongoose.model('Transaction', transactionSchema);
