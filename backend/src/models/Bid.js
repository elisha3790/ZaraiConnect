const mongoose = require('mongoose');

const bidSchema = new mongoose.Schema(
  {
    listing: { type: mongoose.Schema.Types.ObjectId, ref: 'Listing', required: true, index: true },
    buyer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    pricePerUnit: { type: Number, required: true, min: 1 },
    quantity: { type: Number, required: true, min: 1 },
    message: { type: String, default: '' },
    status: { type: String, enum: ['pending', 'accepted', 'rejected', 'withdrawn'], default: 'pending', index: true },
  },
  { timestamps: true }
);

module.exports = mongoose.model('Bid', bidSchema);
