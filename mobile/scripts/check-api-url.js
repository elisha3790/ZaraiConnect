/*
 * Run before the production web export (Vercel). The API address is baked into the bundle at build
 * time, so a missing EXPO_PUBLIC_API_URL would ship a site that calls http://localhost:5000.
 */
const url = (process.env.EXPO_PUBLIC_API_URL || '').trim();
const fail = (message) => {
  console.error(`\n[check-api-url] ${message}\n`);
  console.error('Set EXPO_PUBLIC_API_URL to your backend, e.g. https://zaraiconnect-api.onrender.com');
  console.error('Vercel: Project → Settings → Environment Variables, then redeploy.\n');
  process.exit(1);
};
if (!url) fail('EXPO_PUBLIC_API_URL is not set.');
let parsed;
try {
  parsed = new URL(url);
} catch {
  fail(`EXPO_PUBLIC_API_URL is not a valid URL: ${url}`);
}
const local = ['localhost', '127.0.0.1', '0.0.0.0'].includes(parsed.hostname);
if (!local && parsed.protocol !== 'https:') fail('EXPO_PUBLIC_API_URL must use https:// (browsers block http calls from an https site).');
if (parsed.pathname.replace(/\/+$/, '').endsWith('/api')) fail('Leave /api off the end of EXPO_PUBLIC_API_URL; the app adds it.');
console.log(`[check-api-url] API: ${url}`);
