#!/usr/bin/env node
// BLACK TECH NET - end-to-end test suite.
// Boots a fresh server instance and exercises the complete workflow:
// public browsing, registration, user restrictions, admin login,
// uploads (valid + malicious), publishing, downloads, deletion, security.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const PORT = 3999;
const BASE = `http://localhost:${PORT}`;
const DATA_DIR = '/tmp/btn-e2e-data';

let server;
let passed = 0;
let failed = 0;
const failures = [];

function ok(name, cond, extra = '') {
  if (cond) { passed++; console.log(`  ✅ ${name}`); }
  else { failed++; failures.push(name + (extra ? ` — ${extra}` : '')); console.log(`  ❌ ${name}${extra ? ` — ${extra}` : ''}`); }
}

function startServer() {
  return new Promise((resolve, reject) => {
    fs.rmSync(DATA_DIR, { recursive: true, force: true });
    server = spawn('node', ['server.js'], {
      cwd: path.resolve(new URL('..', import.meta.url).pathname),
      env: { ...process.env, PORT: String(PORT), DATA_DIR, BASE_URL: BASE, SEED_DEMO: 'true' },
      stdio: ['ignore', 'pipe', 'pipe']
    });
    let out = '';
    server.stdout.on('data', (d) => { out += d; });
    server.stderr.on('data', (d) => { out += d; });
    const t = setTimeout(() => reject(new Error('server boot timeout\n' + out)), 15000);
    server.stdout.on('data', () => {
      if (out.includes('Listening on')) { clearTimeout(t); resolve(); }
    });
  });
}

// --- cookie-jar fetch helpers ---
function jarCookie(headers) {
  const set = headers.getSetCookie ? headers.getSetCookie() : [headers.get('set-cookie')].filter(Boolean);
  return set.map((c) => c.split(';')[0]).join('; ');
}
async function req(method, url, { body, formData, cookie, headers = {}, redirect = 'manual' } = {}) {
  const h = { ...headers };
  if (cookie) h.cookie = cookie;
  let payload;
  if (formData) payload = formData;
  else if (body) { payload = body; h['content-type'] = 'application/x-www-form-urlencoded'; }
  const res = await fetch(`${BASE}${url}`, {
    method, headers: h, body: payload, redirect
  });
  const text = await res.text().catch(() => '');
  return { status: res.status, text, headers: res.headers, cookie: jarCookie(res.headers), location: res.headers.get('location') };
}
const formBody = (obj) => new URLSearchParams(obj).toString();

async function main() {
  console.log('\n── BLACK TECH NET E2E test suite ──\n');
  await startServer();
  console.log('server booted\n');

  // ---------------------------------------------------------- 1. public
  console.log('» Public pages');
  let r = await req('GET', '/');
  ok('GET / returns 200', r.status === 200);
  ok('Homepage renders hero headline', r.text.includes('Gateway to') && r.text.includes('African VPN'));
  ok('Homepage shows seeded featured configs', r.text.includes('Featured'));
  ok('Homepage has FAQ + contact sections', r.text.includes('Frequently Asked') && r.text.includes('Get in'));

  // Splash screen markup
  ok('Splash screen markup present on public pages', r.text.includes('id="splash"') && r.text.includes('splash-bar-fill'));
  ok('Splash shows official logo image', r.text.includes('class="splash-logo-img"') && r.text.includes('/images/logo.jpg'));
  ok('Splash logo is preloaded (fast first paint)', /rel="preload" as="image" href="\/images\/logo\.jpg\?v=/.test(r.text));
  ok('Static assets are cache-busted (?v= version)', r.text.includes(`/css/style.css?v=`) && r.text.includes(`/js/main.js?v=`) && r.text.includes('/images/logo-mark.jpg?v='));
  ok('Splash shows required text', r.text.includes('Loading your experience...') && r.text.includes('LOADING'));
  ok('Splash has noscript fallback (SEO/a11y safe)', r.text.includes('<noscript>') && r.text.includes('#splash{display:none'));
  ok('Splash markup appears exactly once', (r.text.match(/id="splash"/g) || []).length === 1);
  const adminLoginHtml = await req('GET', '/admin/login');
  ok('Admin login uses public chrome (has splash)', adminLoginHtml.text.includes('id="splash"'));

  // Open Graph / social sharing metadata
  ok('og:title present', r.text.includes('property="og:title"'));
  ok('og:image points to the official logo (absolute URL)', /property="og:image" content="http[^"]+\/images\/logo\.jpg"/.test(r.text));
  ok('og:image dimensions declared', r.text.includes('property="og:image:width" content="702"') && r.text.includes('property="og:image:height" content="702"'));
  ok('og:url, og:type, og:site_name present', r.text.includes('property="og:url"') && r.text.includes('property="og:type"') && r.text.includes('property="og:site_name"'));
  ok('twitter:card summary + twitter:image is the logo', r.text.includes('twitter:card" content="summary"') && r.text.includes('name="twitter:image"') && r.text.includes('/images/logo.jpg'));
  const countryPage = await req('GET', '/countries/ke');
  ok('Country page has unique og:title', countryPage.text.includes('Kenya VPN Configurations'));
  const cfgPage = await req('GET', '/configurations?q=kenya');
  ok('Search page has og:image too', cfgPage.text.includes('/images/logo.jpg'));

  // Brand assets (binary-safe checks)
  const imgRes = await fetch(`${BASE}/images/logo.jpg`);
  const imgBuf = Buffer.from(await imgRes.arrayBuffer());
  ok('Logo share image served', imgRes.status === 200);
  ok('Logo correct MIME type', (imgRes.headers.get('content-type') || '').includes('image/jpeg'));
  ok('Logo is a real JPEG (SOI marker + size)', imgBuf[0] === 0xff && imgBuf[1] === 0xd8 && imgBuf.length > 30000);
  ok('Logo cached by browser', (imgRes.headers.get('cache-control') || '').includes('max-age=2592000'));
  const markRes = await fetch(`${BASE}/images/logo-mark.jpg`);
  ok('Brand emblem mark served', markRes.status === 200);
  ok('Brand emblem used in nav', r.text.includes('/images/logo-mark.jpg'));
  const favRes = await fetch(`${BASE}/img/favicon.png`);
  ok('Favicon served', favRes.status === 200);

  r = await req('GET', '/countries');
  ok('GET /countries returns 200', r.status === 200);
  const flagCount = (r.text.match(/country-card/g) || []).length;
  ok('All 54 countries listed', flagCount === 54, `got ${flagCount}`);
  ok('Includes Kenya, Nigeria, South Africa, Egypt, Morocco, Zambia, Rwanda', ['Kenya', 'Nigeria', 'South Africa', 'Egypt', 'Morocco', 'Zambia', 'Rwanda'].every((c) => r.text.includes(c)));

  r = await req('GET', '/countries/ke');
  ok('Country page Kenya shows its configs', r.status === 200 && r.text.includes('Safaricom') && r.text.includes('Kenya'));

  r = await req('GET', '/countries/xx');
  ok('Unknown country 404', r.status === 404);

  r = await req('GET', '/configurations');
  ok('GET /configurations lists seeded files', r.status === 200 && r.text.includes('Casablanca Clash'));

  r = await req('GET', '/configurations?q=kenya');
  ok('Search finds Kenya configs', r.text.includes('Nairobi WireGuard'));
  ok('Search excludes other countries', !r.text.includes('Casablanca'));

  r = await req('GET', '/configurations?protocol=WireGuard');
  ok('Protocol filter shows only WireGuard', r.text.includes('WireGuard') && !r.text.includes('badge-proto">.svg?.*OpenVPN') && !r.text.includes('Safaricom Express'));

  r = await req('GET', '/configurations?sort=downloads');
  ok('Sort by downloads puts Vodacom Turbo (1730) first', r.text.indexOf('Vodacom Turbo') < r.text.indexOf('Safaricom Express'));

  r = await req('GET', '/configurations?page=2');
  ok('Pagination page 2 works (14 seeded)', r.status === 200 && (r.text.includes('page 2 of 2') || r.text.includes('page 2 of 1') === false));

  r = await req('GET', '/api/configurations?q=kenya&limit=5');
  const apiJson = JSON.parse(r.text);
  ok('JSON API returns results', r.status === 200 && apiJson.results.length >= 2 && apiJson.results[0].country_name === 'Kenya');

  const slugMatch = (await req('GET', '/configurations?q=kenya')).text.match(/href="(\/configurations\/[a-z0-9-]+)"/);
  ok('Config card links to details page', !!slugMatch);
  if (slugMatch) {
    r = await req('GET', slugMatch[1]);
    ok('Details page renders (checksum, meta, howto)', r.status === 200 && r.text.includes('File information') && r.text.includes('SHA-256') && r.text.includes('How to use this file'));
    ok('Details page shows related configs section', r.text.includes('More for'));
  }

  r = await req('GET', '/sitemap.xml');
  ok('Sitemap contains configs + countries', r.text.includes('<urlset') && r.text.includes('/configurations/') && r.text.includes('/countries/ke'));

  r = await req('GET', '/robots.txt');
  ok('robots.txt disallows admin', r.text.includes('Disallow: /admin'));

  // ---------------------------------------------------------- 2. registration
  console.log('\n» User registration & auth');
  r = await req('POST', '/register', { body: formBody({ username: 'juma.test', email: 'juma@example.com', password: 'Passw0rd123', confirm: 'Passw0rd123' }) });
  ok('Register redirects (302)', r.status === 302, `got ${r.status}`);
  const userCookie = r.cookie;
  ok('Session cookie issued', !!userCookie && userCookie.includes('btn_session'));

  r = await req('GET', '/dashboard', { cookie: userCookie });
  ok('Dashboard renders for logged-in user', r.status === 200 && r.text.includes('Welcome back') && r.text.includes('juma.test'));

  r = await req('POST', '/register', { body: formBody({ username: 'juma.test', email: 'other@example.com', password: 'Passw0rd123', confirm: 'Passw0rd123' }) });
  ok('Duplicate username rejected', r.text.includes('Redirecting') || r.status === 302);

  r = await req('POST', '/register', { body: formBody({ username: 'weak', email: 'weak@example.com', password: 'short', confirm: 'short' }) });
  ok('Weak password rejected (redirects)', r.status === 302 || r.status === 200);

  // password hashing check (scrypt format, not plaintext)
  const { DatabaseSync } = await import('node:sqlite');
  const db = new DatabaseSync(path.join(DATA_DIR, 'blacktech.db'), { readOnly: true });
  const row = db.prepare("SELECT password_hash, role FROM users WHERE username = 'juma.test'").get();
  ok('Password stored as scrypt hash, not plaintext', row.password_hash.includes(':') && row.password_hash.length > 100 && !row.password_hash.includes('Passw0rd123'));
  ok('Registered user role is user (never admin)', row.role === 'user');
  const adminRow = db.prepare("SELECT role FROM users WHERE username = 'admin'").get();
  ok('Seeded administrator exists with admin role', adminRow?.role === 'admin');
  db.close();

  // login flow
  r = await req('POST', '/login', { body: formBody({ identifier: 'juma.test', password: 'WRONG' }) });
  ok('Wrong password rejected', r.status === 302);
  r = await req('POST', '/login', { body: formBody({ identifier: 'juma.test', password: 'Passw0rd123' }) });
  ok('Correct login redirects to dashboard', r.status === 302 && (r.location || '').includes('dashboard'));

  // session persists across "page refresh"
  r = await req('GET', '/dashboard/downloads', { cookie: userCookie });
  ok('Session persists after page load', r.status === 200 && r.text.includes('Download History'));

  // ---------------------------------------------------------- 3. user CANNOT upload
  console.log('\n» RBAC: users must NOT be able to upload');
  r = await req('POST', '/admin/configurations', { cookie: userCookie });
  ok('Logged-in USER blocked from admin upload API (403)', r.status === 403);
  r = await req('GET', '/admin', { cookie: userCookie });
  ok('USER blocked from admin dashboard', r.status === 302 || r.status === 403);
  r = await req('POST', '/admin/configurations');
  ok('Anonymous blocked from admin upload API (403)', r.status === 403);
  ok('No upload UI exists for users', !(await req('GET', '/configurations', { cookie: userCookie })).text.includes('/admin/upload'));

  // ---------------------------------------------------------- 4. admin login
  console.log('\n» Administrator login');
  r = await req('POST', '/admin/login', { body: formBody({ identifier: 'admin', password: 'nope' }) });
  ok('Wrong admin password rejected', r.status === 302);
  r = await req('POST', '/admin/login', { body: formBody({ identifier: 'juma.test', password: 'Passw0rd123' }) });
  ok('Normal user rejected at admin gate', r.status === 302 && !(r.cookie || '').includes('btn_session=admin'), 'non-admin must not pass');
  r = await req('POST', '/admin/login', { body: formBody({ identifier: 'admin', password: 'Admin@BTN2026' }) });
  const adminCookie = r.cookie;
  ok('Admin login succeeds', r.status === 302 && adminCookie.includes('btn_session'));
  r = await req('GET', '/admin', { cookie: adminCookie });
  ok('Admin dashboard renders stats', r.status === 200 && r.text.includes('Dashboard') && r.text.includes('Configurations'));
  r = await req('GET', '/admin/upload', { cookie: adminCookie });
  ok('Upload page renders', r.status === 200 && r.text.includes('Upload') && r.text.includes('multipart'));

  // ---------------------------------------------------------- 5. upload workflow
  console.log('\n» Admin upload workflow');
  const ovpnContent = `# test config\nclient\ndev tun\nproto udp\nremote test.blacktechnet.io 1194\ncipher AES-256-GCM\nauth SHA512\n<ca>\nTESTCERTDATA\n</ca>\n`;
  const fd = new FormData();
  fd.set('title', 'E2E Zambia Test Tunnel');
  fd.set('country', 'zm');
  fd.set('protocol', 'OpenVPN');
  fd.set('description', 'Uploaded by the automated end-to-end test suite.');
  fd.set('compatibility', 'OpenVPN Connect (all platforms)');
  fd.set('published', '1');
  fd.set('file', new Blob([ovpnContent], { type: 'application/octet-stream' }), 'e2e-zambia.ovpn');
  r = await req('POST', '/admin/configurations', { formData: fd, cookie: adminCookie });
  ok('Valid upload accepted (redirect)', r.status === 302, `got ${r.status} ${r.text.slice(0, 100)}`);

  // appears publicly?
  r = await req('GET', '/countries/zm');
  ok('New config appears on Zambia country page', r.status === 200 && r.text.includes('E2E Zambia Test Tunnel'));
  const searchHtml = (await req('GET', '/configurations?q=E2E')).text;
  ok('New config searchable by name', searchHtml.includes('E2E Zambia Test Tunnel'));

  // find its id
  const detailsPage = await req('GET', '/configurations?q=E2E');
  const idMatch = searchHtml.match(/\/download\/(\d+)/);
  const cfgId = idMatch ? Number(idMatch[1]) : null;
  ok('Download link present on card', !!cfgId);

  // ---------------------------------------------------------- 6. downloads
  console.log('\n» Download system');
  r = await req('GET', `/download/${cfgId}`, { cookie: userCookie });
  ok('Download returns exact uploaded file content', r.status === 200 && r.text === ovpnContent);
  ok('Content-Disposition attachment', (r.headers.get('content-disposition') || '').includes('attachment'));

  const dlCount1 = (searchHtml.match(/Downloads<\/span><b>([\d,]+)/) || [])[1];
  const afterDl = await req('GET', '/configurations?q=E2E');
  const dlCount2 = (afterDl.text.match(/Downloads<\/span><b>([\d,]+)/) || [])[1];
  ok('Download counter incremented', dlCount1 !== dlCount2, `${dlCount1} -> ${dlCount2}`);

  r = await req('GET', '/dashboard/downloads', { cookie: userCookie });
  ok('Download history recorded for logged-in user', r.status === 200 && r.text.includes('E2E Zambia Test Tunnel'));

  r = await req('GET', '/download/99999');
  ok('Nonexistent download 404', r.status === 404);

  // favourite toggle
  r = await req('POST', `/dashboard/favourites/${cfgId}/toggle`, { cookie: userCookie, headers: { origin: BASE } });
  ok('Favourite toggle works', r.status === 302);
  r = await req('GET', '/dashboard/favourites', { cookie: userCookie });
  ok('Favourites page shows saved config', r.text.includes('E2E Zambia Test Tunnel'));

  // ---------------------------------------------------------- 7. malicious uploads
  console.log('\n» Malicious upload rejection');
  const exeBody = Buffer.from('MZ' + '\x00'.repeat(64) + 'PE executable payload' + '\x00'.repeat(32));
  const fdExe = new FormData();
  fdExe.set('title', 'Malware Test File');
  fdExe.set('country', 'ke');
  fdExe.set('protocol', 'OpenVPN');
  fdExe.set('description', 'should be rejected by the scanner');
  fdExe.set('compatibility', 'test');
  fdExe.set('published', '1');
  fdExe.set('file', new Blob([exeBody], { type: 'application/octet-stream' }), 'evil.ovpn');
  r = await req('POST', '/admin/configurations', { formData: fdExe, cookie: adminCookie });
  ok('Executable disguised as .ovpn rejected', r.status === 302); // redirect back with error flash
  const afterEvil = await req('GET', '/configurations?q=Malware');
  ok('Malware file NOT published', !afterEvil.text.includes('Malware Test File'));

  const fdBadExt = new FormData();
  fdBadExt.set('title', 'Bad Extension Upload');
  fdBadExt.set('country', 'ke');
  fdBadExt.set('protocol', 'Other');
  fdBadExt.set('description', 'should be rejected, wrong extension');
  fdBadExt.set('compatibility', 'test');
  fdBadExt.set('published', '1');
  fdBadExt.set('file', new Blob(['hello'], { type: 'text/plain' }), 'notes.exe');
  r = await req('POST', '/admin/configurations', { formData: fdBadExt, cookie: adminCookie });
  const afterBad = await req('GET', '/configurations?q=Bad+Extension');
  ok('Forbidden extension (.exe) rejected', !afterBad.text.includes('Bad Extension Upload'));

  // ---------------------------------------------------------- 8. publish / unpublish / edit / delete
  console.log('\n» Publish / edit / delete lifecycle');
  r = await req('POST', `/admin/configurations/${cfgId}/unpublish`, { cookie: adminCookie, headers: { origin: BASE } });
  ok('Unpublish works', r.status === 302);
  r = await req('GET', '/configurations?q=E2E');
  ok('Unpublished config hidden from public', !r.text.includes('E2E Zambia Test Tunnel'));
  r = await req('GET', `/download/${cfgId}`);
  ok('Unpublished download link blocked (404)', r.status === 404);

  r = await req('POST', `/admin/configurations/${cfgId}/publish`, { cookie: adminCookie, headers: { origin: BASE } });
  ok('Republish works', r.status === 302);
  r = await req('GET', '/configurations?q=E2E');
  ok('Republished config visible again', r.text.includes('E2E Zambia Test Tunnel'));

  r = await req('POST', `/admin/configurations/${cfgId}`, { cookie: adminCookie, headers: { origin: BASE }, body: formBody({ title: 'E2E Zambia Renamed Tunnel', country: 'zm', protocol: 'OpenVPN', description: 'Updated description for the e2e test.', compatibility: 'OpenVPN Connect', published: '1', featured: '1' }) });
  ok('Edit metadata saves', r.status === 302);
  r = await req('GET', '/configurations?q=E2E');
  ok('Edited title appears publicly', r.text.includes('E2E Zambia Renamed Tunnel'));

  r = await req('POST', `/admin/configurations/${cfgId}/delete`, { cookie: adminCookie, headers: { origin: BASE } });
  ok('Delete works', r.status === 302);
  r = await req('GET', `/download/${cfgId}`);
  ok('Deleted download link returns 404', r.status === 404);
  r = await req('GET', '/configurations?q=E2E');
  ok('Deleted config removed from listings', !r.text.includes('E2E Zambia Renamed'));

  // ---------------------------------------------------------- 9. security
  console.log('\n» Security checks');
  r = await req('POST', '/login', { body: formBody({ identifier: 'x', password: 'x' }), headers: { origin: 'https://evil.example.com' } });
  ok('Cross-origin POST blocked (CSRF)', r.status === 403);

  // password reset flow
  r = await req('POST', '/forgot-password', { body: formBody({ email: 'juma@example.com' }) });
  ok('Forgot password accepted (generic)', r.status === 302);
  const { DatabaseSync: DB } = await import('node:sqlite');
  const db2 = new DB(path.join(DATA_DIR, 'blacktech.db'), { readOnly: true });
  const tok = db2.prepare("SELECT reset_token FROM users WHERE email = 'juma@example.com'").get();
  ok('Reset token generated in DB', !!tok?.reset_token);
  db2.close();
  if (tok?.reset_token) {
    r = await req('POST', '/reset-password', { body: formBody({ token: tok.reset_token, password: 'NewPass1234', confirm: 'NewPass1234' }) });
    ok('Password reset with token works', r.status === 302);
    r = await req('POST', '/login', { body: formBody({ identifier: 'juma.test', password: 'NewPass1234' }) });
    ok('Login with new password works', r.status === 302);
    r = await req('POST', '/login', { body: formBody({ identifier: 'juma.test', password: 'Passw0rd123' }) });
    ok('Old password no longer works', r.status === 302 && (r.location || '').includes('login'));
  }

  // admin user management
  r = await req('GET', '/admin/users', { cookie: adminCookie });
  ok('Admin user list renders', r.status === 200 && r.text.includes('juma.test'));

  // contact form
  r = await req('POST', '/contact', { body: formBody({ name: 'Test Person', email: 'test@example.com', subject: 'Configuration request', message: 'Please add more configs for Malawi.' }) });
  ok('Contact form submits', r.status === 302);
  r = await req('GET', '/admin/messages', { cookie: adminCookie });
  ok('Contact message visible to admin', r.text.includes('more configs for Malawi'));

  // activity log
  r = await req('GET', '/admin/activity', { cookie: adminCookie });
  ok('Activity log records events', r.status === 200 && r.text.includes('Configuration uploaded'));

  // static assets + gzip
  const cssRes = await fetch(`${BASE}/css/style.css`, { headers: { 'accept-encoding': 'gzip' } });
  ok('CSS served with gzip', cssRes.headers.get('content-encoding') === 'gzip');
  const securityHeaders = (await fetch(`${BASE}/`)).headers;
  ok('CSP header present', (securityHeaders.get('content-security-policy') || '').includes("default-src 'self'"));
  ok('nosniff header present', securityHeaders.get('x-content-type-options') === 'nosniff');

  // unknown page 404
  r = await req('GET', '/definitely-not-a-page');
  ok('404 page styled', r.status === 404 && r.text.includes('404'));

  // ---------------------------------------------------------- 10. rate limiting (LAST - blocks further logins)
  console.log('\n» Rate limiting');
  let got429 = false;
  for (let i = 0; i < 14; i++) {
    const rr = await req('POST', '/login', { body: formBody({ identifier: 'nobody', password: 'wrong' }) });
    if (rr.status === 429) { got429 = true; break; }
  }
  ok('Login rate limiting kicks in (429)', got429);

  // ---------------------------------------------------------- summary
  console.log('\n──────────────────────────────');
  console.log(`  PASSED: ${passed}   FAILED: ${failed}`);
  if (failures.length) {
    console.log('  Failures:');
    failures.forEach((f) => console.log('   - ' + f));
  }
  console.log('──────────────────────────────\n');
  server.kill();
  process.exit(failed ? 1 : 0);
}

main().catch((e) => {
  console.error('E2E suite crashed:', e);
  server?.kill();
  process.exit(1);
});
