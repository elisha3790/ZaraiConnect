const mongoose = require('mongoose');

const diseaseScanSchema = new mongoose.Schema(
  {
    user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    image: String,
    label: String,
    crop: String,
    confidence: Number,
    reviewReason: String,
    top: [{ label: String, confidence: Number, _id: false }],
  },
  { timestamps: true }
);

module.exports = mongoose.model('DiseaseScan', diseaseScanSchema);
