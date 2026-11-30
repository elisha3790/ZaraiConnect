/*
 * Payment gateway adapter.
 *
 * Collecting real money through EasyPaisa / JazzCash requires a registered merchant account and an
 * escrow arrangement with a licensed bank, which a student project cannot obtain. The platform
 * therefore talks to this adapter interface, and ships with a sandbox implementation that simulates
 * successful collections and payouts. A production adapter only has to implement the same three calls.
 */
const crypto = require('crypto');

const METHODS = ['easypaisa', 'jazzcash', 'bank'];

const sandbox = {
  name: 'sandbox',
  async collect({ amount, method, payerAccount }) {
    if (!METHODS.includes(method)) throw new Error('Unsupported payment method');
    if (!(amount > 0)) throw new Error('Invalid amount');
    if (!payerAccount) throw new Error('Payer account is required');
    return { reference: `SBX-IN-${crypto.randomBytes(5).toString('hex').toUpperCase()}`, status: 'success' };
  },
  async payout({ amount, account }) {
    if (!(amount > 0)) return { reference: null, status: 'skipped' };
    return { reference: `SBX-OUT-${crypto.randomBytes(5).toString('hex').toUpperCase()}`, status: 'success', account };
  },
};

module.exports = { gateway: sandbox, METHODS };
