// BLACK TECH NET - shared utilities: escaping, formatting, slugs, validation.
import crypto from 'node:crypto';

/** HTML-escape any value for safe interpolation into templates. */
export function esc(value) {
  return String(value ?? '').replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

/** Current UTC timestamp in ISO format (used for all DB dates). */
export function nowISO() {
  return new Date().toISOString();
}

export function daysAgoISO(days) {
  return new Date(Date.now() - days * 86400000).toISOString();
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/** "2026-12-29T10:00:00.000Z" -> "Dec 29, 2026" */
export function formatDate(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '—';
  return `${MONTHS[d.getUTCMonth()]} ${d.getUTCDate()}, ${d.getUTCFullYear()}`;
}

export function formatDateTime(iso) {
  const d = new Date(iso);
  if (isNaN(d)) return '—';
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${formatDate(iso)}, ${hh}:${mm} UTC`;
}

export function timeAgo(iso) {
  const s = Math.max(0, (Date.now() - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} hour${Math.floor(s / 3600) === 1 ? '' : 's'} ago`;
  const d = Math.floor(s / 86400);
  if (d < 30) return `${d} day${d === 1 ? '' : 's'} ago`;
  if (d < 365) return `${Math.floor(d / 30)} month${Math.floor(d / 30) === 1 ? '' : 's'} ago`;
  return `${Math.floor(d / 365)} year${Math.floor(d / 365) === 1 ? '' : 's'} ago`;
}

export function humanSize(bytes) {
  if (bytes == null) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function formatNumber(n) {
  return Number(n || 0).toLocaleString('en-US');
}

/** URL-safe, lowercase slug. */
export function slugify(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

/** Header-safe filename (ASCII only, no path separators). */
export function sanitizeFilename(name) {
  const base = String(name || 'file').split(/[\\/]/).pop();
  const cleaned = base.replace(/[^A-Za-z0-9._\- ]/g, '_').replace(/\s+/g, ' ').trim();
  return (cleaned || 'file').slice(0, 100);
}

export function randomHex(bytes = 16) {
  return crypto.randomBytes(bytes).toString('hex');
}

export function sha256Hex(data) {
  return crypto.createHash('sha256').update(data).digest('hex');
}

export function validEmail(email) {
  return typeof email === 'string' && /^[^\s@]{1,64}@[^\s@]{1,255}\.[^\s@]{2,}$/.test(email) && email.length <= 254;
}

export function validUsername(username) {
  return typeof username === 'string' && /^[A-Za-z0-9._-]{3,30}$/.test(username);
}

/** Strong-enough password: min 8 chars, at least one letter and one digit. */
export function validPassword(pw) {
  return typeof pw === 'string' && pw.length >= 8 && pw.length <= 200 && /[A-Za-z]/.test(pw) && /\d/.test(pw);
}

export function truncate(text, max = 140) {
  const t = String(text || '');
  return t.length > max ? `${t.slice(0, max - 1).trimEnd()}…` : t;
}

export function clampInt(v, min, max, fallback) {
  const n = parseInt(v, 10);
  if (isNaN(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

/** Escape for SQL LIKE pattern (combined with ESCAPE '\'). */
export function likeEscape(s) {
  return String(s || '').replace(/[\\%_]/g, (c) => `\\${c}`);
}

/** Generate a random fake base64 block (used only for seeded DEMO configs). */
export function fakeBase64(lines = 4, len = 64) {
  const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
  const out = [];
  for (let i = 0; i < lines; i++) {
    let line = '';
    for (let j = 0; j < len; j++) line += chars[Math.floor(Math.random() * chars.length)];
    out.push(line);
  }
  return out.join('\n');
}

export function fakeUUID() {
  return crypto.randomUUID();
}
