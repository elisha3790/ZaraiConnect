const mongoose = require('mongoose');

/*
 * Short-lived, single-use ticket handed back to the app after Google sign-in.
 * The app swaps it for a session (POST /api/auth/google/exchange) so no session token
 * ever appears in a redirect URL. Only a SHA-256 hash of the ticket is stored.
 */
const loginTicketSchema = new mongoose.Schema(
  {
    tokenHash: { type: String, required: true, unique: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    name: { type: String, default: '' },
    googleId: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { timestamps: true }
);

loginTicketSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });

module.exports = mongoose.model('LoginTicket', loginTicketSchema);
