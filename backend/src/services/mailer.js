/*
 * Outgoing email (verification and password-reset codes).
 *
 * Providers, picked automatically from the environment unless EMAIL_PROVIDER is set:
 *   brevo   BREVO_API_KEY  - HTTPS API, 300 emails/day free. Works on hosts that block SMTP (Render free).
 *   resend  RESEND_API_KEY - HTTPS API. Needs a verified domain to send to any address.
 *   smtp    SMTP_USER + SMTP_PASS - e.g. a Gmail address + Gmail App Password (smtp.gmail.com:465).
 *   console no keys        - development only: the message is printed in the server log.
 */
const nodemailer = require('nodemailer');
const axios = require('axios');
const config = require('../config');
const { HttpError } = require('../utils/http');

const PROVIDERS = ['brevo', 'resend', 'smtp', 'console'];
const outbox = []; // last messages sent by the console provider (used by tests)
let transport = null;

function providerName() {
  const e = config.email;
  if (PROVIDERS.includes(e.provider)) return e.provider;
  if (e.brevoKey) return 'brevo';
  if (e.resendKey) return 'resend';
  if (e.smtp.user && e.smtp.pass) return 'smtp';
  return 'console';
}

/** "Zarai Connect <me@gmail.com>" -> { name, email } */
function parseAddress(value) {
  const match = /^\s*"?([^"<]*?)"?\s*<([^>]+)>\s*$/.exec(value || '');
  if (match) return { name: match[1].trim() || 'Zarai Connect', email: match[2].trim() };
  return { name: 'Zarai Connect', email: String(value || '').trim() };
}

function sender() {
  const from = parseAddress(config.email.from || config.email.smtp.user);
  if (!from.email) throw new HttpError(503, 'Email sender is not configured (set EMAIL_FROM)');
  return from;
}

function status() {
  const provider = providerName();
  return { provider, ready: provider !== 'console' || config.env !== 'production' };
}

async function sendViaSmtp(message) {
  const { host, port, user, pass } = config.email.smtp;
  transport ??= nodemailer.createTransport({
    host,
    port,
    secure: port === 465,
    auth: { user, pass },
    connectionTimeout: 15_000,
    greetingTimeout: 15_000,
    socketTimeout: 20_000,
  });
  const from = sender();
  await transport.sendMail({ from: { name: from.name, address: from.email }, to: message.to, subject: message.subject, text: message.text, html: message.html });
}

async function sendViaBrevo(message) {
  await axios.post(
    'https://api.brevo.com/v3/smtp/email',
    { sender: sender(), to: [{ email: message.to }], subject: message.subject, htmlContent: message.html, textContent: message.text },
    { headers: { 'api-key': config.email.brevoKey, accept: 'application/json' }, timeout: 15_000 }
  );
}

async function sendViaResend(message) {
  const from = sender();
  await axios.post(
    'https://api.resend.com/emails',
    { from: `${from.name} <${from.email}>`, to: [message.to], subject: message.subject, html: message.html, text: message.text },
    { headers: { Authorization: `Bearer ${config.email.resendKey}` }, timeout: 15_000 }
  );
}

async function send(message) {
  const provider = providerName();
  if (provider === 'console') {
    if (config.env === 'production') throw new HttpError(503, 'Email service is not configured. Contact the administrator.');
    outbox.push({ ...message, at: new Date() });
    if (outbox.length > 50) outbox.shift();
    if (config.env !== 'test') console.log(`[mail] (console) to ${message.to}: ${message.subject}\n${message.text}`);
    return { provider };
  }
  try {
    if (provider === 'smtp') await sendViaSmtp(message);
    else if (provider === 'brevo') await sendViaBrevo(message);
    else await sendViaResend(message);
    return { provider };
  } catch (err) {
    const detail = err.response?.data ? JSON.stringify(err.response.data) : err.message;
    console.error(`[mail] ${provider} failed to send to ${message.to}: ${detail}`);
    if (err.code === 'EAUTH') transport = null;
    throw new HttpError(502, 'We could not send the email right now. Please try again in a minute.');
  }
}

const COPY = {
  register: {
    subject: 'Your Zarai Connect verification code',
    en: 'Use this code to verify your email and create your Zarai Connect account.',
    ur: 'اپنا ای میل تصدیق کرنے اور زرعی کنیکٹ اکاؤنٹ بنانے کے لیے یہ کوڈ استعمال کریں۔',
  },
  reset: {
    subject: 'Your Zarai Connect password reset code',
    en: 'Use this code to set a new password for your Zarai Connect account.',
    ur: 'اپنے زرعی کنیکٹ اکاؤنٹ کا نیا پاس ورڈ بنانے کے لیے یہ کوڈ استعمال کریں۔',
  },
};

function codeEmail({ to, code, purpose, minutes, name }) {
  const copy = COPY[purpose] || COPY.register;
  const hello = name ? `Assalam-o-Alaikum ${name},` : 'Assalam-o-Alaikum,';
  const text = [
    hello,
    '',
    copy.en,
    '',
    `Code: ${code}`,
    '',
    `It expires in ${minutes} minutes. If you did not request it, ignore this email.`,
    '',
    copy.ur,
    '',
    '— Zarai Connect',
  ].join('\n');
  const html = `<!doctype html><html><body style="margin:0;background:#f4f0e4;font-family:Segoe UI,Arial,sans-serif;color:#1c2a22">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="padding:24px 12px"><tr><td align="center">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:480px;background:#ffffff;border-radius:16px;overflow:hidden">
<tr><td style="background:#17382c;color:#f4f0e4;padding:18px 24px;font-size:20px;font-weight:700">Zarai Connect</td></tr>
<tr><td style="padding:24px">
<p style="margin:0 0 12px">${escapeHtml(hello)}</p>
<p style="margin:0 0 20px">${copy.en}</p>
<div style="font-size:34px;font-weight:700;letter-spacing:10px;text-align:center;background:#eef4ea;border-radius:12px;padding:16px 0;color:#17382c">${code}</div>
<p style="margin:20px 0 0;font-size:14px;color:#55625a">This code expires in ${minutes} minutes. If you did not request it, you can ignore this email.</p>
<p dir="rtl" style="margin:16px 0 0;font-size:16px;text-align:right">${copy.ur}</p>
</td></tr></table></td></tr></table></body></html>`;
  // The code in the subject shows up in the phone's notification, so the user need not open the email.
  return { to, subject: `${code} - ${copy.subject}`, text, html };
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

async function sendCode(args) {
  return send(codeEmail(args));
}

/** Check the SMTP login at startup so a wrong Gmail app password shows up in the log immediately. */
async function verifyConnection() {
  const provider = providerName();
  if (provider !== 'smtp') return { provider, ok: true };
  try {
    sender();
    const { host, port, user, pass } = config.email.smtp;
    const probe = nodemailer.createTransport({ host, port, secure: port === 465, auth: { user, pass }, connectionTimeout: 10_000 });
    await probe.verify();
    probe.close();
    return { provider, ok: true };
  } catch (err) {
    return { provider, ok: false, error: err.message };
  }
}

module.exports = { sendCode, send, status, verifyConnection, providerName, outbox, parseAddress };
