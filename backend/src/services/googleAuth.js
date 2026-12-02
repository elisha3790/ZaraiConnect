/*
 * "Continue with Google" using the standard OAuth 2.0 authorization-code flow, run by the API:
 *
 *   app ──> GET /api/auth/google/start?redirect=<app url>        (302 to Google)
 *   Google ──> GET /api/auth/google/callback?code&state          (code swapped for a verified ID token)
 *   API ──> 302 <app url>?ticket=<one-time ticket>
 *   app ──> POST /api/auth/google/exchange { ticket }            (session, or "finish your profile")
 *
 * The same flow works on the web app, in Expo Go and in an installed build, and needs no Firebase.
 */
const { OAuth2Client } = require('google-auth-library');
const config = require('../config');
const { HttpError } = require('../utils/http');

const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';

/** Why Google sign-in cannot run, or null when it is ready. */
function problem() {
  const { clientId, clientSecret } = config.googleOAuth;
  if (!clientId && !clientSecret) return 'not configured';
  if (!clientId || !clientSecret) return 'set both GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET';
  if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(clientId)) {
    return 'GOOGLE_CLIENT_ID must be the full Client ID ending in .apps.googleusercontent.com';
  }
  return null;
}

function enabled() {
  return problem() === null;
}

/** The callback URL registered in Google Cloud Console. PUBLIC_URL wins; otherwise it follows the request. */
function callbackUrl(req) {
  const base = (process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).trim().replace(/\/+$/, '');
  return `${base}/api/auth/google/callback`;
}

function authorizationUrl(state, redirectUri) {
  const params = new URLSearchParams({
    client_id: config.googleOAuth.clientId,
    redirect_uri: redirectUri,
    response_type: 'code',
    scope: 'openid email profile',
    state,
    prompt: 'select_account',
    access_type: 'online',
  });
  return `${AUTH_URL}?${params}`;
}

let client = null;

/** Swap the authorization code for Google's ID token and return the verified identity. */
async function identityFromCode(code, redirectUri) {
  client ??= new OAuth2Client(config.googleOAuth.clientId, config.googleOAuth.clientSecret);
  let idToken;
  try {
    const { tokens } = await client.getToken({ code, redirect_uri: redirectUri });
    idToken = tokens.id_token;
  } catch (err) {
    console.error('[google] code exchange failed:', err.response?.data?.error_description || err.message);
    throw new HttpError(502, 'Google sign-in could not be completed. Try again.');
  }
  const ticket = await client.verifyIdToken({ idToken, audience: config.googleOAuth.clientId });
  const payload = ticket.getPayload();
  if (!payload?.email || !payload.email_verified) throw new HttpError(403, 'Your Google account email is not verified');
  return { googleId: payload.sub, email: payload.email.toLowerCase(), name: payload.name || '' };
}

module.exports = { enabled, problem, callbackUrl, authorizationUrl, identityFromCode };
