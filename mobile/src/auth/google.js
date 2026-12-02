/*
 * "Continue with Google". The API runs the OAuth flow and sends the browser back to the app's
 * /auth address with a one-time ticket, which the login screen swaps for a session.
 * Web: a normal full-page redirect. Phone (Expo Go or an installed build): an in-app browser.
 */
import { Platform } from 'react-native';
import * as Linking from 'expo-linking';
import * as WebBrowser from 'expo-web-browser';
import { API_URL } from '../config';

// Tickets already being handled (the phone can deliver the same return link twice).
export const handledTickets = new Set();

function returnUrl() {
  if (Platform.OS === 'web') return `${window.location.origin}/auth`;
  return Linking.createURL('auth'); // exp://<ip>:8081/--/auth in Expo Go, zaraiconnect://auth in a build
}

/** Starts Google sign-in. Resolves to { ticket } or { error } on phones; the web page navigates away. */
export async function startGoogleSignIn() {
  const redirect = returnUrl();
  const url = `${API_URL}/api/auth/google/start?redirect=${encodeURIComponent(redirect)}`;
  if (Platform.OS === 'web') {
    window.location.assign(url);
    return { pending: true };
  }
  const result = await WebBrowser.openAuthSessionAsync(url, redirect);
  if (result.type !== 'success') return { error: 'cancelled' };
  const params = Linking.parse(result.url).queryParams || {};
  return params.ticket ? { ticket: String(params.ticket) } : { error: String(params.googleError || 'failed') };
}
