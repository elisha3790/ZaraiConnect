import { Platform } from 'react-native';
import Constants from 'expo-constants';

/*
 * API base URL, in priority order:
 *  1. Web only: `?api=https://...` in the current page link.
 *  2. Web only: a server deliberately saved with the Server box on the welcome screen.
 *  3. EXPO_PUBLIC_API_URL (mobile/.env or the build environment).
 *  4. Web only: the last `?api` link seen in this browser.
 *  5. Development: port 5000 on the machine serving the Expo bundle (phone on the same Wi-Fi).
 *
 * Older builds saved every `?api` link under `zc_api_url` with no marker. That let a dead tunnel
 * keep winning over a fresh deployment, so those legacy values are ignored and removed. Link-saved
 * values are kept only as a last resort and are overridden by a build-time EXPO_PUBLIC_API_URL.
 */
const API_KEY = 'zc_api_url';
const MANUAL_KEY = 'zc_api_url_manual';

function devHost() {
  const hostUri = Constants.expoConfig?.hostUri || Constants.expoGoConfig?.debuggerHost || '';
  return hostUri.split(':')[0] || 'localhost';
}

function normalizeApiUrl(value) {
  if (typeof value !== 'string') return null;
  const clean = value.trim().replace(/\/+$/, '');
  return /^https?:\/\/\S+$/i.test(clean) ? clean : null;
}

function isWeb() {
  return Platform.OS === 'web' && typeof window !== 'undefined';
}

function webApiFromLink() {
  if (!isWeb()) return null;
  try {
    const fromLink = normalizeApiUrl(new URLSearchParams(window.location.search).get('api'));
    if (fromLink) {
      window.localStorage.setItem(API_KEY, fromLink);
      window.localStorage.setItem(MANUAL_KEY, 'link');
      return fromLink;
    }
    // Remove values written by older builds (they have no marker) or invalid entries.
    const marker = window.localStorage.getItem(MANUAL_KEY);
    if (window.localStorage.getItem(API_KEY) && marker !== '1' && marker !== 'link') {
      window.localStorage.removeItem(API_KEY);
      window.localStorage.removeItem(MANUAL_KEY);
    }
  } catch {
    // storage/location unavailable: ignore and use the next source
  }
  return null;
}

function savedApiUrl(marker) {
  if (!isWeb()) return null;
  try {
    if (window.localStorage.getItem(MANUAL_KEY) !== marker) return null;
    const saved = normalizeApiUrl(window.localStorage.getItem(API_KEY));
    if (!saved) {
      window.localStorage.removeItem(API_KEY);
      window.localStorage.removeItem(MANUAL_KEY);
    }
    return saved;
  } catch {
    return null;
  }
}

/** Resolve the backend URL at call time so a changed link is picked up immediately. */
export function getApiUrl() {
  const configured = normalizeApiUrl(process.env.EXPO_PUBLIC_API_URL);
  return (
    webApiFromLink() ||
    savedApiUrl('1') ||
    configured ||
    savedApiUrl('link') ||
    `http://${devHost()}:5000`
  ).replace(/\/$/, '');
}

export const API_URL = getApiUrl();

/** Web only: save a server chosen by the user and reload without the old query string. */
export function setWebApiUrl(url) {
  const clean = normalizeApiUrl(url);
  if (!clean || !isWeb()) return;
  try {
    window.localStorage.setItem(API_KEY, clean);
    window.localStorage.setItem(MANUAL_KEY, '1');
  } catch {
    // private mode / storage disabled: the setting lasts for this page load only
  }
  window.location.href = window.location.pathname;
}

/** Web only: forget any saved server and reload using EXPO_PUBLIC_API_URL / the dev host. */
export function clearWebApiUrl() {
  if (!isWeb()) return;
  try {
    window.localStorage.removeItem(API_KEY);
    window.localStorage.removeItem(MANUAL_KEY);
  } catch {
    // ignore
  }
  window.location.href = window.location.pathname;
}

/** Absolute URL for an uploaded file path like /uploads/abc.jpg */
export const fileUrl = (path) => (!path ? null : path.startsWith('http') ? path : `${getApiUrl()}${path}`);
