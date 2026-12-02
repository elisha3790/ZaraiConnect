const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const BCRYPT_ROUNDS = 10;

const pointSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['Point'], default: 'Point' },
    coordinates: { type: [Number], default: undefined }, // [lng, lat]
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    username: { type: String, required: true, unique: true, lowercase: true, trim: true, minlength: 3, maxlength: 24 },
    email: { type: String, required: true, unique: true, lowercase: true, trim: true },
    // Never returned by a normal query; auth/login selects it explicitly.
    passwordHash: { type: String, required: true, select: false },
    // Set when the user proved they own the email (6-digit code). Seeded demo accounts are pre-verified.
    emailVerifiedAt: Date,
    // Google account id ("sub") once the user has used Continue with Google.
    googleId: { type: String, unique: true, sparse: true, select: false },
    name: { type: String, required: true, trim: true },
    role: { type: String, enum: ['farmer', 'buyer', 'admin'], required: true },
    // Optional contact number, used after a bid is accepted. Not used for login.
    phone: { type: String, unique: true, sparse: true, trim: true },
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

userSchema.methods.setPassword = async function setPassword(password) {
  this.passwordHash = await bcrypt.hash(password, BCRYPT_ROUNDS);
};

userSchema.methods.checkPassword = function checkPassword(password) {
  if (!this.passwordHash) return Promise.resolve(false);
  return bcrypt.compare(password, this.passwordHash);
};

userSchema.methods.toPublic = function toPublic() {
  return {
    id: this._id,
    username: this.username,
    name: this.name,
    email: this.email,
    role: this.role,
    phone: this.phone || null,
    district: this.district,
    language: this.language,
    payoutAccount: this.payoutAccount?.method ? this.payoutAccount : null,
    location: this.location?.coordinates?.length
      ? { lng: this.location.coordinates[0], lat: this.location.coordinates[1] }
      : null,
    isBlocked: this.isBlocked,
    emailVerified: Boolean(this.emailVerifiedAt),
    createdAt: this.createdAt,
  };
};

module.exports = mongoose.model('User', userSchema);
