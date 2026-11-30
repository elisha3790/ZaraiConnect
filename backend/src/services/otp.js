const crypto = require('crypto');
const axios = require('axios');
const config = require('../config');
const { Otp } = require('../models');
const { HttpError } = require('../utils/http');

const MAX_ATTEMPTS = 5;

const hash = (phone, code) => crypto.createHmac('sha256', config.jwtSecret).update(`${phone}:${code}`).digest('hex');

async function sendSms(phone, text) {
  const { twilioSid, twilioToken, twilioFrom } = config.otp;
  if (!twilioSid) {
    console.log(`[otp] SMS to ${phone}: ${text}`);
    return;
  }
  const to = `+92${phone.slice(1)}`;
  await axios.post(
    `https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`,
    new URLSearchParams({ To: to, From: twilioFrom, Body: text }),
    { auth: { username: twilioSid, password: twilioToken } }
  );
}

/** Create a fresh 6-digit code for `phone`, replacing any earlier one, and send it by SMS. */
async function issueOtp(phone) {
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await Otp.deleteMany({ phone });
  await Otp.create({ phone, codeHash: hash(phone, code), expiresAt: new Date(Date.now() + config.otp.ttlMinutes * 60_000) });
  await sendSms(phone, `ZaraiConnect code: ${code}. Valid for ${config.otp.ttlMinutes} minutes.`);
  return code;
}

/** Check a code; consumes it on success, counts failed attempts otherwise. */
async function verifyOtp(phone, code) {
  const otp = await Otp.findOne({ phone });
  if (!otp || otp.expiresAt < new Date()) throw new HttpError(400, 'Code expired. Please request a new one.');
  if (otp.attempts >= MAX_ATTEMPTS) throw new HttpError(429, 'Too many wrong attempts. Please request a new code.');
  const a = Buffer.from(otp.codeHash, 'hex');
  const b = Buffer.from(hash(phone, String(code)), 'hex');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    otp.attempts += 1;
    await otp.save();
    throw new HttpError(400, 'Wrong code');
  }
  await otp.deleteOne();
}

module.exports = { issueOtp, verifyOtp };
