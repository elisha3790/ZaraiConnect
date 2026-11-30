const crypto = require('crypto');
const axios = require('axios');
const config = require('../config');
const { Otp } = require('../models');
const { HttpError } = require('../utils/http');

const MAX_ATTEMPTS = 5;
const e164 = (phone) => `+92${phone.slice(1)}`;
const hash = (phone, code) => crypto.createHmac('sha256', config.jwtSecret).update(`${phone}:${code}`).digest('hex');
const makeCode = () => String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');

function twilioCredentials() {
  const { twilioSid, twilioToken } = config.otp;
  if (!twilioSid || !twilioToken) throw new HttpError(500, 'SMS is not configured on the server. Set TWILIO_ACCOUNT_SID and TWILIO_AUTH_TOKEN.');
  return { username: twilioSid, password: twilioToken };
}

async function twilioPost(url, body) {
  try {
    const { data } = await axios.post(url, new URLSearchParams(body), { auth: twilioCredentials(), timeout: 10_000 });
    return data;
  } catch (err) {
    const message = err.response?.data?.message || err.message || 'SMS provider request failed';
    throw new HttpError(502, `SMS provider error: ${message}`);
  }
}

/** Twilio Verify owns generation, storage, expiry and attempt limiting. */
async function verifyStart(phone) {
  const { verifyServiceSid } = config.otp;
  if (!verifyServiceSid) throw new HttpError(500, 'Twilio Verify is not configured. Set TWILIO_VERIFY_SERVICE_SID or use OTP_PROVIDER=sms.');
  await twilioPost(`https://verify.twilio.com/v2/Services/${verifyServiceSid}/Verifications`, { To: e164(phone), Channel: 'sms' });
}

async function verifyCheck(phone, code) {
  const { verifyServiceSid } = config.otp;
  if (!verifyServiceSid) throw new HttpError(500, 'Twilio Verify is not configured. Set TWILIO_VERIFY_SERVICE_SID or use OTP_PROVIDER=sms.');
  const data = await twilioPost(`https://verify.twilio.com/v2/Services/${verifyServiceSid}/VerificationChecks`, { To: e164(phone), Code: code });
  if (data.status !== 'approved') throw new HttpError(400, 'Wrong code');
}

/** Fallback: generate the code here and send it with a normal Twilio SMS. */
async function sendSms(phone, text) {
  const { twilioSid, twilioFrom } = config.otp;
  if (!twilioFrom) throw new HttpError(500, 'SMS is not configured. Set TWILIO_FROM or use OTP_PROVIDER=verify.');
  await twilioPost(`https://api.twilio.com/2010-04-01/Accounts/${twilioSid}/Messages.json`, { To: e164(phone), From: twilioFrom, Body: text });
}

async function storeLocalCode(phone) {
  const code = makeCode();
  await Otp.deleteMany({ phone });
  await Otp.create({ phone, codeHash: hash(phone, code), expiresAt: new Date(Date.now() + config.otp.ttlMinutes * 60_000) });
  return code;
}

async function checkLocalCode(phone, code) {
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

/** Send a code. Returns a code only for local/test providers, never for Twilio Verify. */
async function issueOtp(phone) {
  const { provider, ttlMinutes } = config.otp;
  if (provider === 'verify') {
    await verifyStart(phone);
    return null;
  }
  if (provider === 'console') {
    const code = await storeLocalCode(phone);
    console.log(`[otp] SMS to ${phone}: ${code} (valid ${ttlMinutes} minutes)`);
    return code;
  }
  if (provider === 'sms') {
    const code = await storeLocalCode(phone);
    await sendSms(phone, `ZaraiConnect code: ${code}. Valid for ${ttlMinutes} minutes.`);
    return code;
  }
  throw new HttpError(500, `Unknown OTP_PROVIDER: ${provider}`);
}

async function verifyOtp(phone, code) {
  const { provider } = config.otp;
  if (provider === 'verify') return verifyCheck(phone, code);
  if (provider === 'console' || provider === 'sms') return checkLocalCode(phone, code);
  throw new HttpError(500, `Unknown OTP_PROVIDER: ${provider}`);
}

module.exports = { issueOtp, verifyOtp };
