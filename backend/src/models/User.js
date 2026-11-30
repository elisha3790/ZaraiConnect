const mongoose = require('mongoose');

const pointSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: { type: [Number], default: undefined }, // [lng, lat]
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    phone: { type: String, required: true, unique: true }, // normalised to 03XXXXXXXXX
    name: { type: String, required: true, trim: true },
    cnic: { type: String, unique: true, sparse: true }, // 13 digits, no dashes
    role: { type: String, enum: ['farmer', 'buyer', 'admin'], required: true },
    district: { type: String },
    location: { type: pointSchema, default: undefined },
    language: { type: String, enum: ['ur', 'en'], default: 'ur' },
    payoutAccount: {
      method: { type: String, enum: ['easypaisa', 'jazzcash', 'bank'] },
      accountNumber: String,
      accountTitle: String,
    },
    isBlocked: { type: Boolean, default: false },
    lastLoginAt: Date,
  },
  { timestamps: true }
);

userSchema.index({ location: '2dsphere' });

userSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id,
    phone: this.phone,
    name: this.name,
    role: this.role,
    district: this.district,
    language: this.language,
    cnicMasked: this.cnic ? `${this.cnic.slice(0, 5)}-*******-${this.cnic.slice(-1)}` : null,
    payoutAccount: this.payoutAccount?.method ? this.payoutAccount : null,
    location: this.location?.coordinates?.length
      ? { lng: this.location.coordinates[0], lat: this.location.coordinates[1] }
      : null,
    isBlocked: this.isBlocked,
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
