const mongoose = require('mongoose');

const listingSchema = new mongoose.Schema(
  {
    farmer: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    crop: { type: String, required: true, index: true },
    category: { type: String, required: true, index: true },
    grade: { type: String, enum: ['A', 'B', 'C'], default: 'B' },
    quantity: { type: Number, required: true, min: 1 }, // maunds (40 kg)
    askingPrice: { type: Number, required: true, min: 1 }, // PKR per maund
    description: { type: String, default: '' },
    images: [String],
    district: { type: String, required: true },
    location: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], required: true }, // [lng, lat]
    },
    aiPrice: {
      predicted: Number,
      low: Number,
      high: Number,
      model: String,
    },
    status: { type: String, enum: ['active', 'sold', 'closed'], default: 'active', index: true },
    highestBid: { type: Number, default: 0 },
    bidCount: { type: Number, default: 0 },
    acceptedBid: { type: mongoose.Schema.Types.ObjectId, ref: 'Bid' },
  },
  { timestamps: true }
);

listingSchema.index({ location: '2dsphere' });

module.exports = mongoose.model('Listing', listingSchema);
