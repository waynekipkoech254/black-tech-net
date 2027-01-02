// BLACK TECH NET - database layer (async dual-mode facade).
//  - local mode : node:sqlite DatabaseSync (default, zero dependencies)
//  - turso mode : @libsql/client (hosted SQLite — used on Vercel/serverless)
//  - blob mode  : node:sqlite file persisted (encrypted) in Vercel Blob —
//                 used on Vercel when Turso is not configured, so data
//                 survives serverless instance recycling (see blob-db.js)
// The SQL schema and every query are identical in both modes.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './env.js';
import { COUNTRIES } from './countries.js';
import { hashPassword } from './passwords.js';
import {
  nowISO, daysAgoISO, slugify, randomHex, sha256Hex, fakeBase64, fakeUUID
} from './utils.js';

let localDb = null;      // node:sqlite DatabaseSync
let turso = null;         // @libsql/client remote client
const stmtCache = new Map();

// ---- Blob persistence state (serverless only; null/inert locally) ---------
let blobGen = null;            // last generation loaded/saved by this instance
let blobFlushTimer = null;
let blobFlushPromise = null;
let blobDirty = false;

function isBlobMode() {
  return blobGen !== null;
}

function markDirty() {
  if (!isBlobMode()) return;
  blobDirty = true;
  // Debounce: coalesce bursts of writes (e.g. seeding) into one upload.
  if (blobFlushTimer) clearTimeout(blobFlushTimer);
  blobFlushTimer = setTimeout(() => { flushBlobDb().catch((e) => console.error('[blob-db]', e.message)); }, 250);
  if (typeof blobFlushTimer.unref === 'function') blobFlushTimer.unref();
}

async function reloadLocalDb() {
  const { loadDbFile } = await import('./blob-db.js');
  try { localDb.close(); } catch { /* already closed */ }
  stmtCache.clear();
  blobGen = await loadDbFile(config.dbFile);
  const { DatabaseSync } = await import('node:sqlite');
  localDb = new DatabaseSync(config.dbFile);
  localDb.exec('PRAGMA journal_mode = WAL');
  localDb.exec('PRAGMA foreign_keys = ON');
  localDb.exec('PRAGMA busy_timeout = 5000');
}

/**
 * Upload the current SQLite file to Blob. If another instance has written
 * newer data, reload from Blob instead of overwriting it (returns false).
 * Must be awaited after mutations that need to be durable before responding.
 */
export async function flushBlobDb() {
  if (!isBlobMode() || !blobDirty) return true;
  if (blobFlushTimer) { clearTimeout(blobFlushTimer); blobFlushTimer = null; }
  if (blobFlushPromise) return blobFlushPromise;
  blobFlushPromise = (async () => {
    const { saveDbFile } = await import('./blob-db.js');
    try {
      // Ensure WAL is checkpointed so the main .db file is complete.
      try { localDb.exec('PRAGMA wal_checkpoint(TRUNCATE)'); } catch { /* ignore */ }
      let result = await saveDbFile(config.dbFile, blobGen);
      if (result === false) {
        console.warn('[blob-db] Newer generation found remotely - reloading.');
        await reloadLocalDb();
        blobDirty = false;
        return false;
      }
      blobGen = result;
      blobDirty = false;
      return true;
    } catch (e) {
      console.error('[blob-db:save]', e.message);
      // One retry for transient network errors.
      try {
        const result = await saveDbFile(config.dbFile, blobGen);
        if (result !== false) { blobGen = result; blobDirty = false; return true; }
        await reloadLocalDb();
        blobDirty = false;
        return false;
      } catch (e2) {
        console.error('[blob-db:save:retry]', e2.message);
        return false;
      }
    } finally {
      blobFlushPromise = null;
    }
  })();
  return blobFlushPromise;
}

export function dbMode() {
  if (turso) return 'turso';
  return isBlobMode() ? 'blob' : 'local';
}

/** Run a statement. Returns { changes, lastInsertRowid }. */
export async function run(sql, ...params) {
  if (turso) {
    const r = await turso.execute({ sql, args: params });
    return {
      changes: Number(r.rowsAffected ?? 0),
      lastInsertRowid: r.lastInsertRowid != null ? Number(r.lastInsertRowid) : undefined
    };
  }
  const r = prepare(sql).run(...params);
  if (Number(r.changes ?? 0) > 0) markDirty();
  return { changes: Number(r.changes ?? 0), lastInsertRowid: Number(r.lastInsertRowid) };
}

/** Fetch a single row (or undefined). */
export async function get(sql, ...params) {
  if (turso) {
    const r = await turso.execute({ sql, args: params });
    return r.rows[0];
  }
  return prepare(sql).get(...params);
}

/** Fetch all rows. */
export async function all(sql, ...params) {
  if (turso) {
    const r = await turso.execute({ sql, args: params });
    return r.rows;
  }
  return prepare(sql).all(...params);
}

/** Execute a multi-statement script (schema). */
export async function exec(sql) {
  if (turso) return turso.executeMultiple(sql);
  localDb.exec(sql);
  markDirty();
}

function prepare(sql) {
  let stmt = stmtCache.get(sql);
  if (!stmt) {
    if (stmtCache.size > 400) stmtCache.clear();
    stmt = localDb.prepare(sql);
    stmtCache.set(sql, stmt);
  }
  return stmt;
}

/** Audit trail writer. */
export async function logActivity(userId, action, details, ip) {
  try {
    await run('INSERT INTO activity_logs (user_id, action, details, ip_address, created_at) VALUES (?,?,?,?,?)',
      userId ?? null, action, String(details || '').slice(0, 400), ip || null, nowISO());
  } catch (e) {
    console.error('[activity-log]', e.message);
  }
}

const SCHEMA = `
CREATE TABLE IF NOT EXISTS users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  username TEXT NOT NULL UNIQUE COLLATE NOCASE,
  email TEXT NOT NULL UNIQUE COLLATE NOCASE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  last_login_at TEXT,
  reset_token TEXT,
  reset_token_expires TEXT
);

CREATE TABLE IF NOT EXISTS administrators (
  user_id INTEGER PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  permissions TEXT NOT NULL DEFAULT 'all',
  assigned_at TEXT NOT NULL,
  assigned_by INTEGER
);

CREATE TABLE IF NOT EXISTS countries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  name TEXT NOT NULL,
  region TEXT NOT NULL,
  flag_emoji TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS configurations (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  slug TEXT NOT NULL UNIQUE,
  title TEXT NOT NULL,
  country_id INTEGER NOT NULL REFERENCES countries(id),
  protocol TEXT NOT NULL,
  file_format TEXT NOT NULL,
  original_filename TEXT NOT NULL,
  stored_filename TEXT NOT NULL UNIQUE,
  file_size INTEGER NOT NULL,
  mime_type TEXT NOT NULL,
  checksum TEXT NOT NULL,
  description TEXT NOT NULL,
  compatibility TEXT NOT NULL,
  thumbnail TEXT,
  published INTEGER NOT NULL DEFAULT 0,
  featured INTEGER NOT NULL DEFAULT 0,
  download_count INTEGER NOT NULL DEFAULT 0,
  uploaded_by INTEGER NOT NULL REFERENCES users(id),
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_configs_country ON configurations(country_id);
CREATE INDEX IF NOT EXISTS idx_configs_protocol ON configurations(protocol);
CREATE INDEX IF NOT EXISTS idx_configs_published ON configurations(published);
CREATE INDEX IF NOT EXISTS idx_configs_downloads ON configurations(download_count);
CREATE INDEX IF NOT EXISTS idx_configs_created ON configurations(created_at);

CREATE TABLE IF NOT EXISTS downloads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  config_id INTEGER NOT NULL REFERENCES configurations(id) ON DELETE CASCADE,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  ip_address TEXT,
  user_agent TEXT,
  downloaded_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_downloads_config ON downloads(config_id);
CREATE INDEX IF NOT EXISTS idx_downloads_user ON downloads(user_id);

CREATE TABLE IF NOT EXISTS favorites (
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  config_id INTEGER NOT NULL REFERENCES configurations(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL,
  PRIMARY KEY (user_id, config_id)
);

CREATE TABLE IF NOT EXISTS notifications (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  message TEXT NOT NULL,
  is_read INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);

CREATE TABLE IF NOT EXISTS activity_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  user_id INTEGER REFERENCES users(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  details TEXT,
  ip_address TEXT,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_activity_created ON activity_logs(created_at);

CREATE TABLE IF NOT EXISTS sessions (
  token_hash TEXT PRIMARY KEY,
  user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  user_agent TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_sessions_user ON sessions(user_id);

CREATE TABLE IF NOT EXISTS contact_messages (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  subject TEXT NOT NULL,
  message TEXT NOT NULL,
  is_handled INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT
);
`;

// ---------------------------------------------------------------------------
// Demo VPN configuration files (clearly-marked sample content).
function openvpnContent(host, port = 1194) {
  return `# BLACK TECH NET - demo OpenVPN configuration (sample)
# Replace with your production server details before use.
client
dev tun
proto udp
remote ${host} ${port}
resolv-retry infinite
nobind
persist-key
persist-tun
cipher AES-256-GCM
auth SHA512
key-direction 1
remote-cert-tls server
verb 3

<ca>
-----BEGIN CERTIFICATE-----
${fakeBase64(3, 64)}
-----END CERTIFICATE-----
</ca>
<cert>
-----BEGIN CERTIFICATE-----
${fakeBase64(3, 64)}
-----END CERTIFICATE-----
</cert>
<key>
-----BEGIN PRIVATE KEY-----
${fakeBase64(3, 64)}
-----END PRIVATE KEY-----
</key>
`;
}

function wireguardContent(host) {
  return `# BLACK TECH NET - demo WireGuard configuration (sample)
# Replace with your production keys and endpoint before use.
[Interface]
PrivateKey = ${fakeBase64(1, 44)}
Address = 10.7.0.2/32
DNS = 1.1.1.1, 1.0.0.1
MTU = 1420

[Peer]
PublicKey = ${fakeBase64(1, 44)}
AllowedIPs = 0.0.0.0/0, ::/0
Endpoint = ${host}:51820
PersistentKeepalive = 25
`;
}

function sshTunnelContent(host) {
  return `# BLACK TECH NET - demo SSH / SSL tunnel configuration (sample)
# Import into your tunnel client; replace with production details.
Host: ${host}
Port: 22
Username: btnguest
Authentication: password
SNI / Bug Host: ${host}
SSL Payload:
GET http://${host}/ HTTP/1.1[crlf]Host: ${host}[crlf]Connection: Keep-Alive[crlf][crlf]
Remote Proxy: ${host}:80
`;
}

function httpInjectorContent(host) {
  return `{
  "config_version": "2",
  "app": "BLACK TECH NET demo",
  "url": "http://${host}",
  "remote_proxy": "${host}:8080",
  "ssh": {
    "host": "${host}",
    "port": 22,
    "username": "btnguest",
    "password": "demo-password",
    "payload": "GET http://${host}/ HTTP/1.1[crlf]Host: ${host}[crlf][crlf]"
  }
}
`;
}

function v2rayContent(host, port = 443) {
  return `{
  "log": { "loglevel": "warning" },
  "inbounds": [
    { "port": 10808, "listen": "127.0.0.1", "protocol": "socks", "settings": { "udp": true } }
  ],
  "outbounds": [
    {
      "protocol": "vmess",
      "settings": {
        "vnext": [
          { "address": "${host}", "port": ${port}, "users": [ { "id": "${fakeUUID()}", "security": "auto", "level": 8 } ] }
        ]
      },
      "streamSettings": { "network": "ws", "security": "tls", "wsSettings": { "path": "/btn" } }
    }
  ]
}
`;
}

function clashContent(host) {
  return `# BLACK TECH NET - demo Clash configuration (sample)
mixed-port: 7890
mode: rule
log-level: warning

proxies:
  - name: "BTN ${host}"
    type: vless
    server: ${host}
    port: 443
    uuid: ${fakeUUID()}
    tls: true
    network: ws

rules:
  - MATCH,DIRECT
`;
}

const DEMO_CONFIGS = [
  { title: 'Safaricom Express — OpenVPN Tunnel', country: 'ke', protocol: 'OpenVPN', ext: '.ovpn', featured: true, downloads: 1284, days: 25, content: () => openvpnContent('ke1.demo.blacktechnet.net'), desc: 'High-speed OpenVPN tunnel optimised for Safaricom mobile data. UDP 1194, AES-256-GCM encryption with inline certificates.', compat: 'OpenVPN Connect (Android, iOS, Windows, macOS, Linux)' },
  { title: 'Nairobi WireGuard Edge', country: 'ke', protocol: 'WireGuard', ext: '.conf', downloads: 942, days: 21, content: () => wireguardContent('ke2.demo.blacktechnet.net'), desc: 'Lightweight WireGuard tunnel with modern ChaCha20 encryption. Best for battery life on long browsing sessions.', compat: 'WireGuard official apps (Android, iOS, Windows, macOS)' },
  { title: 'MTN Secure Tunnel — OpenVPN', country: 'ng', protocol: 'OpenVPN', ext: '.ovpn', featured: true, downloads: 1521, days: 24, content: () => openvpnContent('ng1.demo.blacktechnet.net'), desc: 'Battle-tested OpenVPN configuration tuned for MTN Nigeria data bundles. Stable handshake even on weak 3G links.', compat: 'OpenVPN Connect, OpenVPN for Android' },
  { title: 'Lagos V2Ray VMess Config', country: 'ng', protocol: 'V2Ray', ext: '.json', downloads: 833, days: 16, content: () => v2rayContent('ng2.demo.blacktechnet.net'), desc: 'V2Ray VMess configuration over WebSocket + TLS. SOCKS5 inbound on 127.0.0.1:10808.', compat: 'v2rayNG (Android), V2Box (iOS), Nekoray (Desktop)' },
  { title: 'Vodacom Turbo OpenVPN', country: 'za', protocol: 'OpenVPN', ext: '.ovpn', featured: true, downloads: 1730, days: 28, content: () => openvpnContent('za1.demo.blacktechnet.net'), desc: 'Flagship South African tunnel with the highest recorded download speed. UDP transport with 256-bit cipher.', compat: 'OpenVPN Connect (all platforms)' },
  { title: 'Johannesburg WireGuard Core', country: 'za', protocol: 'WireGuard', ext: '.conf', downloads: 654, days: 18, content: () => wireguardContent('za2.demo.blacktechnet.net'), desc: 'WireGuard endpoint in Johannesburg with 1.1.1.1 DNS and roaming-friendly keepalive settings.', compat: 'WireGuard official apps (all platforms)' },
  { title: 'Ghana Telekom SSH Tunnel', country: 'gh', protocol: 'SSH Tunnel', ext: '.txt', downloads: 445, days: 13, content: () => sshTunnelContent('gh1.demo.blacktechnet.net'), desc: 'SSH tunnel configuration with SSL payload for Ghana Telekom access points. Copy host details into your tunnel app.', compat: 'HTTP Injector, NapsternetV, KPN Tunnel' },
  { title: 'Kampala HTTP Injector Pack', country: 'ug', protocol: 'HTTP Injector', ext: '.ehi', downloads: 312, days: 11, content: () => httpInjectorContent('ug1.demo.blacktechnet.net'), desc: 'Ready-to-import .ehi file for HTTP Injector on Ugandan networks. Includes remote proxy and payload.', compat: 'HTTP Injector (Android)' },
  { title: 'Zanzibar OpenVPN Gateway', country: 'tz', protocol: 'OpenVPN', ext: '.ovpn', downloads: 501, days: 9, content: () => openvpnContent('tz1.demo.blacktechnet.net'), desc: 'OpenVPN gateway for Tanzania with balanced latency for streaming and everyday browsing.', compat: 'OpenVPN Connect (all platforms)' },
  { title: 'EthioNet WireGuard Tunnel', country: 'et', protocol: 'WireGuard', ext: '.conf', downloads: 289, days: 7, content: () => wireguardContent('et1.demo.blacktechnet.net'), desc: 'WireGuard tunnel configured for EthioNet subscribers, MTU tuned for mobile networks.', compat: 'WireGuard official apps (all platforms)' },
  { title: 'Lusaka SSL Tunnel Config', country: 'zm', protocol: 'SSH Tunnel', ext: '.txt', downloads: 198, days: 6, content: () => sshTunnelContent('zm1.demo.blacktechnet.net'), desc: 'SSL tunnel configuration for Zambian ISPs with SNI bug host and payload template.', compat: 'HTTP Injector, NapsternetV' },
  { title: 'Kigali V2Ray Config', country: 'rw', protocol: 'V2Ray', ext: '.json', downloads: 176, days: 4, content: () => v2rayContent('rw1.demo.blacktechnet.net'), desc: 'V2Ray VMess config for Rwanda with WebSocket transport and TLS camouflage.', compat: 'v2rayNG (Android), V2Box (iOS)' },
  { title: 'Cairo OpenVPN Gateway', country: 'eg', protocol: 'OpenVPN', ext: '.ovpn', downloads: 421, days: 3, content: () => openvpnContent('eg1.demo.blacktechnet.net'), desc: 'Northern Africa gateway serving Egypt with low-latency routing to Europe and inline certificates.', compat: 'OpenVPN Connect (all platforms)' },
  { title: 'Casablanca Clash Config', country: 'ma', protocol: 'Clash', ext: '.yaml', downloads: 254, days: 1, content: () => clashContent('ma1.demo.blacktechnet.net'), desc: 'Clash proxy configuration with VLESS node for Morocco. Import into Clash / Stash / ClashMeta.', compat: 'Clash for Android, ClashMeta, Stash (iOS)' }
];

export async function initDb() {
  const url = process.env.TURSO_DATABASE_URL || process.env.DATABASE_URL || '';
  if (url.startsWith('libsql:') || url.startsWith('https://') || url.startsWith('http://')) {
    const { createClient } = await import('@libsql/client');
    turso = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN || '' });
    console.log('[db] Remote libSQL / Turso mode (persistent hosted database).');
  } else {
    fs.mkdirSync(config.dataDir, { recursive: true });
    // Serverless + Blob token (no Turso): persist the SQLite file in Vercel
    // Blob so accounts/uploads survive instance recycling. Local dev and
    // Docker keep using the plain on-disk file.
    const onServerless = !!process.env.VERCEL || !!process.env.AWS_LAMBDA_FUNCTION_NAME
      || config.dataDir.startsWith('/tmp');
    if (!!process.env.BLOB_READ_WRITE_TOKEN && onServerless) {
      try {
        const { loadDbFile } = await import('./blob-db.js');
        blobGen = await loadDbFile(config.dbFile);
        console.log(`[db] Blob-persisted SQLite mode (generation ${blobGen}).`);
      } catch (e) {
        console.error('[db] Blob load failed, falling back to ephemeral local file:', e.message);
        blobGen = null;
      }
    }
    const { DatabaseSync } = await import('node:sqlite');
    localDb = new DatabaseSync(config.dbFile);
    localDb.exec('PRAGMA journal_mode = WAL');
    localDb.exec('PRAGMA foreign_keys = ON');
    localDb.exec('PRAGMA busy_timeout = 5000');
    if (!isBlobMode()) console.log(`[db] Local SQLite mode (${config.dbFile}).`);
  }

  await exec(SCHEMA);
  // Seeding is fault-tolerant: on serverless platforms two cold starts can
  // race. UNIQUE constraints plus the settings marker make it idempotent.
  await seedCountries().catch((e) => console.error('[seed:countries]', e.message));
  const adminId = await ensureAdmin();
  if (config.seedDemo) {
    // Atomic claim: only the first instance to run seeds demo content.
    const claim = await run("INSERT OR IGNORE INTO settings (key, value) VALUES ('content_seeded', ?)", new Date().toISOString())
      .catch(() => ({ changes: 0 }));
    if (claim.changes > 0) {
      await seedDemoContent(adminId).catch((e) => console.error('[seed:demo]', e.message));
    }
  }
  // Persist first-boot seeding immediately so the next cold start reuses it.
  if (isBlobMode()) await flushBlobDb();
}

async function seedCountries() {
  const count = (await get('SELECT COUNT(*) AS c FROM countries')).c;
  if (count > 0) return;
  for (const c of COUNTRIES) {
    try {
      await run('INSERT INTO countries (code, name, region, flag_emoji) VALUES (?,?,?,?)', c.code, c.name, c.region, c.emoji);
    } catch (e) {
      if (!String(e.message).includes('UNIQUE')) throw e; // another instance already inserted it
    }
  }
  console.log(`[seed] Inserted ${COUNTRIES.length} African countries.`);
}

async function ensureAdmin() {
  let admin = await get("SELECT id, username FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
  if (!admin) {
    let id;
    try {
      const info = await run('INSERT INTO users (username, email, password_hash, role, created_at) VALUES (?,?,?,?,?)',
        config.adminUsername, config.adminEmail, hashPassword(config.adminPassword), 'admin', nowISO());
      id = info.lastInsertRowid;
      await run('INSERT INTO administrators (user_id, permissions, assigned_at, assigned_by) VALUES (?,?,?,?)',
        id, 'all', nowISO(), null);
      console.log('================================================================');
      console.log('  Administrator account created (first boot)');
      console.log(`  Username: ${config.adminUsername}`);
      console.log(`  Email:    ${config.adminEmail}`);
      console.log('  Password: (value of ADMIN_PASSWORD, default "Admin@BTN2026")');
      console.log('  >> Change this password immediately after first login. <<');
      console.log('================================================================');
      await logActivity(id, 'admin_account_created', `Administrator "${config.adminUsername}" provisioned`, 'system');
    } catch (e) {
      if (!String(e.message).includes('UNIQUE')) throw e;
      admin = await get("SELECT id, username FROM users WHERE role = 'admin' ORDER BY id LIMIT 1");
      return admin.id;
    }
    admin = { id, username: config.adminUsername };
  }
  return admin.id;
}

async function seedDemoContent(adminId) {
  const { saveFile } = await import('./storage.js');
  const countries = await all('SELECT id, code FROM countries');
  const countryIdByCode = Object.fromEntries(countries.map((r) => [r.code, r.id]));
  const adminName = (await get('SELECT username FROM users WHERE id = ?', adminId))?.username || 'admin';

  const demoUserId = (await run('INSERT INTO users (username, email, password_hash, role, created_at) VALUES (?,?,?,?,?)',
    'demo_user', 'demo@blacktechnet.africa', hashPassword('Demo@BTN2026'), 'user', daysAgoISO(20))).lastInsertRowid;

  const configIds = [];
  for (const d of DEMO_CONFIGS) {
    // Fault-tolerant per config: a storage failure for one file must not
    // abort seeding of the remaining demo content.
    try {
      const content = d.content();
      const stored = await saveFile(`configs/demo-${randomHex(10)}${d.ext}`, Buffer.from(content, 'utf8'));
      const slug = `${slugify(d.title)}-${randomHex(3)}`;
      const info = await run(`
        INSERT INTO configurations
          (slug, title, country_id, protocol, file_format, original_filename, stored_filename,
           file_size, mime_type, checksum, description, compatibility, thumbnail,
           published, featured, download_count, uploaded_by, created_at, updated_at)
        VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
        slug, d.title, countryIdByCode[d.country], d.protocol, d.ext.slice(1).toUpperCase(),
        slugify(d.title) + d.ext, stored, Buffer.byteLength(content), 'application/octet-stream',
        sha256Hex(content), d.desc, d.compat, null,
        1, d.featured ? 1 : 0, d.downloads, adminId, daysAgoISO(d.days), daysAgoISO(d.days));
      configIds.push({ id: info.lastInsertRowid, title: d.title });
      await logActivity(adminId, 'config_uploaded', `${adminName} uploaded "${d.title}" (${d.protocol})`, 'system');
    } catch (e) {
      console.error(`[seed:demo] Skipped "${d.title}":`, e.message);
    }
  }

  // Demo user activity: favourites, downloads, notifications
  for (const c of configIds.slice(0, 3)) {
    await run('INSERT INTO favorites (user_id, config_id, created_at) VALUES (?,?,?)', demoUserId, c.id, daysAgoISO(5));
  }
  for (const c of [configIds[0], configIds[4], configIds[2]].filter(Boolean)) {
    await run('INSERT INTO downloads (config_id, user_id, ip_address, user_agent, downloaded_at) VALUES (?,?,?,?,?)',
      c.id, demoUserId, '41.90.64.12', 'Mozilla/5.0 (Android) BLACK TECH NET demo', daysAgoISO(2));
  }
  await run('INSERT INTO notifications (user_id, title, message, is_read, created_at) VALUES (?,?,?,?,?)',
    demoUserId, 'Welcome to BLACK TECH NET', 'Your account is ready. Browse configurations by country and download instantly.', 0, daysAgoISO(20));
  await run('INSERT INTO notifications (user_id, title, message, is_read, created_at) VALUES (?,?,?,?,?)',
    demoUserId, 'New OpenVPN config for Kenya', 'A new OpenVPN configuration was published for Kenya. Check it out!', 1, daysAgoISO(4));
  await run('INSERT INTO notifications (user_id, title, message, is_read, created_at) VALUES (?,?,?,?,?)',
    null, 'BLACK TECH NET is live', 'Welcome to the launch of BLACK TECH NET - 54 African countries, one platform.', 1, daysAgoISO(29));

  await logActivity(demoUserId, 'user_registered', 'demo_user registered an account', 'system');
  await logActivity(demoUserId, 'user_login', 'demo_user logged in', 'system');
  await logActivity(null, 'config_downloaded', 'demo_user downloaded 3 configurations', 'system');

  console.log(`[seed] Seeded ${DEMO_CONFIGS.length} demo configurations + 1 demo user (demo_user / Demo@BTN2026).`);
  console.log('[seed] Set SEED_DEMO=false before production deployment to skip demo content.');
}
