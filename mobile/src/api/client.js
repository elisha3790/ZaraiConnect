import { Platform } from 'react-native';
import { getApiUrl } from '../config';

let authToken = null;
let onUnauthorized = null;

export const setAuthToken = (t) => {
  authToken = t;
};
export const setUnauthorizedHandler = (fn) => {
  onUnauthorized = fn;
};

export class ApiError extends Error {
  constructor(status, message, details) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

async function request(method, path, { body, form, query, timeoutMs = 30000 } = {}) {
  const qs = query
    ? `?${Object.entries(query)
        .filter(([, v]) => v !== undefined && v !== null && v !== '')
        .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`)
        .join('&')}`
    : '';
  const headers = { Accept: 'application/json' };
  if (authToken) headers.Authorization = `Bearer ${authToken}`;
  let payload;
  if (form) payload = await form; // FormData (or a promise of one) sets its own multipart content type
  else if (body !== undefined) {
    headers['Content-Type'] = 'application/json';
    payload = JSON.stringify(body);
  }

  const apiUrl = getApiUrl();
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let res;
  try {
    res = await fetch(`${apiUrl}/api${path}${qs}`, { method, headers, body: payload, signal: controller.signal });
  } catch {
    throw new ApiError(0, `Cannot reach the server at ${apiUrl}. Check that the backend is running and your phone is on the same Wi-Fi.`);
  } finally {
    clearTimeout(timer);
  }

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && onUnauthorized) onUnauthorized();
    const detail = data.details?.map((d) => d.message).join('\n');
    throw new ApiError(res.status, detail || data.error || `Request failed (${res.status})`, data.details);
  }
  return data;
}

/**
 * Build FormData from plain fields + local files ({ uri } objects from the image picker / recorder).
 * Phones accept { uri, name, type } parts; browsers need real Blobs, so on web the file is read first.
 */
export async function toForm(fields = {}, files = {}) {
  const form = new FormData();
  for (const [k, v] of Object.entries(fields)) {
    if (v !== undefined && v !== null && v !== '') form.append(k, String(v));
  }
  for (const [field, list] of Object.entries(files)) {
    for (const f of [].concat(list).filter(Boolean)) {
      const type = f.mimeType || guessType(f.fileName || f.uri);
      const name = f.fileName || (f.uri.startsWith('data:') || f.uri.startsWith('blob:') ? `upload.${type.split('/')[1] || 'bin'}` : f.uri.split('/').pop()) || 'file';
      if (Platform.OS === 'web') {
        const blob = f.file || (await (await fetch(f.uri)).blob());
        form.append(field, blob, name);
      } else {
        form.append(field, { uri: f.uri, name, type });
      }
    }
  }
  return form;
}

function guessType(name) {
  const ext = String(name).split('.').pop().toLowerCase();
  return { jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', m4a: 'audio/m4a', mp4: 'audio/mp4', wav: 'audio/wav', webm: 'audio/webm', '3gp': 'audio/3gpp', caf: 'audio/x-caf' }[ext] || 'application/octet-stream';
}

export const api = {
  get: (path, query) => request('GET', path, { query }),
  post: (path, body) => request('POST', path, { body }),
  patch: (path, body) => request('PATCH', path, { body }),
  del: (path) => request('DELETE', path),
  upload: (path, form, method = 'POST') => request(method, path, { form, timeoutMs: 60000 }),
};
