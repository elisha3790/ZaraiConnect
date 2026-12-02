/*
 * Issue and check 6-digit email codes.
 *
 * - One active code per (email, purpose); requesting a new one replaces the old one.
 * - Codes expire after OTP_TTL_MINUTES (default 10) and allow 5 wrong tries.
 * - A new code can be requested once per OTP_RESEND_SECONDS (default 60), at most 5 per hour.
 * - Only an HMAC of the code is stored.
 */
const crypto = require('crypto');
const config = require('../config');
const { EmailCode } = require('../models');
const mailer = require('./mailer');
const { HttpError } = require('../utils/http');

const HOUR = 60 * 60 * 1000;

function hashCode(email, purpose, code) {
  return crypto.createHmac('sha256', config.jwtSecret).update(`${purpose}:${email}:${code}`).digest('hex');
}

function sameHash(a, b) {
  const x = Buffer.from(a, 'hex');
  const y = Buffer.from(b, 'hex');
  return x.length === y.length && crypto.timingSafeEqual(x, y);
}

function newCode() {
  return String(crypto.randomInt(0, 10 ** config.otp.length)).padStart(config.otp.length, '0');
}

function secondsUntil(date) {
  return Math.max(0, Math.ceil((new Date(date).getTime() - Date.now()) / 1000));
}

/**
 * Create a code, email it and return { expiresIn, resendIn, devCode? }.
 * `payload` is stored with the code (pending registration); pass `keepPayload` to reuse the stored one.
 */
async function issue(email, purpose, { payload, keepPayload = false, name } = {}) {
  const now = new Date();
  const { ttlMinutes, resendSeconds, maxSendsPerHour } = config.otp;
  const existing = await EmailCode.findOne({ email, purpose });

  if (existing) {
    const wait = secondsUntil(existing.sentAt.getTime() + resendSeconds * 1000);
    if (wait > 0) {
      throw new HttpError(429, `Please wait ${wait} seconds before requesting a new code`, [{ field: 'code', message: `Wait ${wait}s`, retryAfter: wait }]);
    }
  }
  const sameWindow = existing && now - existing.windowStart < HOUR;
  if (sameWindow && existing.sendCount >= maxSendsPerHour) {
    const wait = secondsUntil(existing.windowStart.getTime() + HOUR);
    throw new HttpError(429, `Too many codes requested. Try again in ${Math.ceil(wait / 60)} minutes.`);
  }
  if (keepPayload && !existing?.payload) throw new HttpError(410, 'This sign-up has expired. Please fill in the form again.');

  const code = newCode();
  const expiresAt = new Date(now.getTime() + ttlMinutes * 60 * 1000);
  const doc = {
    codeHash: hashCode(email, purpose, code),
    attempts: 0,
    expiresAt,
    sentAt: now,
    windowStart: sameWindow ? existing.windowStart : now,
    sendCount: sameWindow ? existing.sendCount + 1 : 1,
    payload: keepPayload ? existing.payload : payload,
    // Keep the record a little longer than the code so the hourly limit still applies after expiry.
    purgeAt: new Date(Math.max(expiresAt.getTime(), now.getTime() + HOUR)),
  };
  await EmailCode.updateOne({ email, purpose }, { $set: doc }, { upsert: true });

  try {
    await mailer.sendCode({ to: email, code, purpose, minutes: ttlMinutes, name: name || doc.payload?.name });
  } catch (err) {
    // Sending failed: let the user retry straight away instead of waiting for the cooldown.
    await EmailCode.updateOne({ email, purpose }, { $set: { sentAt: new Date(0), codeHash: 'x' } });
    throw err;
  }

  return {
    expiresIn: ttlMinutes * 60,
    resendIn: resendSeconds,
    ...(config.otp.expose ? { devCode: code } : {}),
  };
}

/** Check a code. On success the code is consumed and its stored payload returned. */
async function consume(email, purpose, code) {
  const cleaned = String(code || '').replace(/\D/g, '');
  const record = await EmailCode.findOneAndUpdate(
    { email, purpose, expiresAt: { $gt: new Date() }, attempts: { $lt: config.otp.maxAttempts } },
    { $inc: { attempts: 1 } },
    { returnDocument: 'after' }
  );
  if (!record) {
    const stale = await EmailCode.exists({ email, purpose });
    const message = stale ? 'This code has expired or was tried too many times. Request a new code.' : 'No code was requested for this email. Request a new code.';
    throw new HttpError(400, message, [{ field: 'code', message }]);
  }
  if (cleaned.length !== config.otp.length || !sameHash(record.codeHash, hashCode(email, purpose, cleaned))) {
    const left = config.otp.maxAttempts - record.attempts;
    const message = left > 0 ? `Incorrect code. ${left} ${left === 1 ? 'try' : 'tries'} left.` : 'Incorrect code. Request a new code.';
    throw new HttpError(400, message, [{ field: 'code', message }]);
  }
  // Delete only this exact record so two simultaneous correct submissions cannot both succeed.
  const removed = await EmailCode.findOneAndDelete({ _id: record._id, codeHash: record.codeHash });
  if (!removed) throw new HttpError(400, 'This code was already used. Request a new code.', [{ field: 'code', message: 'Code already used' }]);
  return removed.payload || null;
}

async function discard(email, purpose) {
  await EmailCode.deleteOne({ email, purpose });
}

module.exports = { issue, consume, discard, hashCode };
