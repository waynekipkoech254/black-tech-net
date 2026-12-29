// BLACK TECH NET - environment configuration loader.
// Reads optional .env file, exposes typed configuration for the whole app.
import fs from 'node:fs';
import path from 'node:path';

const envPath = path.resolve(process.cwd(), '.env');
if (fs.existsSync(envPath)) {
  for (const line of fs.readFileSync(envPath, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z0-9_]+)\s*=\s*(.*?)\s*$/);
    if (m && !m[1].startsWith('#') && process.env[m[1]] === undefined) {
      process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
    }
  }
}

// On serverless platforms the code directory is read-only; the only writable
// path is /tmp. (For persistent storage use TURSO_* + BLOB_* env vars.)
const isServerless = !!process.env.VERCEL || !!process.env.AWS_LAMBDA_FUNCTION_NAME;
const defaultDataDir = isServerless ? '/tmp/btn-data' : 'data';

// Cache-busting version for static assets. Browsers cache CSS/JS for 30 days,
// so every deploy that changes them MUST bump "version" in package.json -
// the URL changes (?v=1.2.0) and visitors get the new files instantly.
let pkgVersion = '0';
try {
  pkgVersion = JSON.parse(fs.readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version || '0';
} catch { /* keep default */ }
export const assetVersion = pkgVersion;

export const config = {
  port: parseInt(process.env.PORT || '3000', 10),
  baseUrl: (process.env.BASE_URL || 'http://localhost:3000').replace(/\/+$/, ''),
  dataDir: path.resolve(process.env.DATA_DIR || defaultDataDir),
  uploadsDir: '',
  thumbsDir: '',
  dbFile: '',
  seedDemo: process.env.SEED_DEMO !== 'false',
  adminUsername: process.env.ADMIN_USERNAME || 'admin',
  adminEmail: (process.env.ADMIN_EMAIL || 'admin@blacktechnet.africa').toLowerCase(),
  adminPassword: process.env.ADMIN_PASSWORD || 'Admin@BTN2026',
  trustProxy: process.env.TRUST_PROXY === 'true',
  secureCookies:
    process.env.SECURE_COOKIES === 'true' ||
    (process.env.BASE_URL || '').startsWith('https'),
  siteName: 'BLACK TECH NET',
  tagline: 'Connecting Africa Through Smart VPN Technology',
  supportEmail: 'support@blacktechnet.africa'
};

config.uploadsDir = path.join(config.dataDir, 'uploads');
config.thumbsDir = path.join(config.dataDir, 'uploads', 'thumbs');
config.dbFile = path.join(config.dataDir, 'blacktech.db');

export const VERSION = '1.0.0';
