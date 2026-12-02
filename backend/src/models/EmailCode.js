const mongoose = require('mongoose');

/*
 * One-time email codes. One active code per (email, purpose); a new code replaces the old one.
 * Only a keyed hash of the code is stored. MongoDB deletes the document after `purgeAt`.
 */
const emailCodeSchema = new mongoose.Schema(
  {
    email: { type: String, required: true, lowercase: true, trim: true },
    purpose: { type: String, enum: ['register', 'reset'], required: true },
    codeHash: { type: String, required: true },
    attempts: { type: Number, default: 0 },
    expiresAt: { type: Date, required: true },
    sentAt: { type: Date, required: true },
    // Sends within the current hour window, to stop the endpoint being used to flood an inbox.
    windowStart: { type: Date, required: true },
    sendCount: { type: Number, default: 1 },
    // Pending registration (profile + password hash) until the email is verified.
    payload: { type: mongoose.Schema.Types.Mixed, default: undefined },
    purgeAt: { type: Date, required: true },
  },
  { timestamps: true }
);

emailCodeSchema.index({ email: 1, purpose: 1 }, { unique: true });
emailCodeSchema.index({ purgeAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('EmailCode', emailCodeSchema);
