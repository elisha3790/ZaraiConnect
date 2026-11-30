import Constants from 'expo-constants';

/*
 * API base URL for local development.
 *
 * Priority:
 *  1. EXPO_PUBLIC_API_URL (mobile/.env or the build environment).
 *  2. `http://<machine-running-Expo>:5000` for Expo Go on the same Wi-Fi.
 *  3. `http://localhost:5000` when the web app runs on this machine.
 *
 * No tunnel or `?api=` override is needed: the app and the servers all run locally.
 */
function devHost() {
  const hostUri = Constants.expoConfig?.hostUri || Constants.expoGoConfig?.debuggerHost || '';
  return hostUri.split(':')[0] || 'localhost';
}

function normalize(value) {
  return typeof value === 'string' ? value.trim().replace(/\/+$/, '') : '';
}

export const API_URL = normalize(process.env.EXPO_PUBLIC_API_URL) || `http://${devHost()}:5000`;

/** Absolute URL for an uploaded file path like /uploads/abc.jpg */
export const fileUrl = (path) => (!path ? null : path.startsWith('http') ? path : `${API_URL}${path}`);
