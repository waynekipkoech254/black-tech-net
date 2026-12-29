// BLACK TECH NET - authentication & sessions.
// DB-backed opaque session tokens (hashed at rest), role-based access control
// guards, and in-memory sliding-window rate limiting.
import crypto from 'node:crypto';
import { get, run, logActivity } from './db.js';
import { hashPassword, verifyPassword } from './passwords.js';

export { hashPassword, verifyPassword };

const SESSION_COOKIE = 'btn_session';
const SESSION_TTL_MS = 7 * 24 * 3600 * 1000; // 7 days
const ROLLING_REFRESH_MS = 3 * 24 * 3600 * 1000;

export const SESSION_COOKIE_NAME = SESSION_COOKIE;

// ---------------------------------------------------------------- sessions
export async function createSession(ctx, userId) {
  const token = crypto.randomBytes(32).toString('hex');
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const expires = new Date(Date.now() + SESSION_TTL_MS).toISOString();
  await run('INSERT INTO sessions (token_hash, user_id, expires_at, user_agent, created_at) VALUES (?,?,?,?,?)',
    tokenHash, userId, expires, ctx.userAgent, new Date().toISOString());
  ctx.setCookie(SESSION_COOKIE, token, { maxAge: Math.floor(SESSION_TTL_MS / 1000) });
  return token;
}

export async function destroySession(ctx) {
  const token = ctx.cookies[SESSION_COOKIE];
  if (token) {
    const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
    await run('DELETE FROM sessions WHERE token_hash = ?', tokenHash);
  }
  ctx.clearCookie(SESSION_COOKIE);
}

export async function destroyAllUserSessions(userId) {
  await run('DELETE FROM sessions WHERE user_id = ?', userId);
}

/** Resolve the logged-in user for this request (null when anonymous). */
export async function attachUser(ctx) {
  const token = ctx.cookies[SESSION_COOKIE];
  if (!token) return;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const row = await get(`
    SELECT s.token_hash, s.expires_at, s.user_id, u.id, u.username, u.email, u.role, u.is_active
    FROM sessions s JOIN users u ON u.id = s.user_id
    WHERE s.token_hash = ?
  `, tokenHash);
  if (!row) return;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    await run('DELETE FROM sessions WHERE token_hash = ?', tokenHash);
    return;
  }
  if (!row.is_active) return; // suspended accounts keep no live session
  ctx.user = { id: row.id, username: row.username, email: row.email, role: row.role };
  // Rolling expiry - only write when less than half the TTL remains
  if (new Date(row.expires_at).getTime() - Date.now() < ROLLING_REFRESH_MS) {
    await run('UPDATE sessions SET expires_at = ? WHERE token_hash = ?',
      new Date(Date.now() + SESSION_TTL_MS).toISOString(), tokenHash);
  }
}

// ------------------------------------------------------------- access guards
export function requireUser(ctx) {
  if (!ctx.user) {
    ctx.flash('error', 'Please log in to continue.');
    ctx.redirect(`/login?next=${encodeURIComponent(ctx.path)}`);
    return null;
  }
  return ctx.user;
}

/** Hard guard for admin pages/APIs - backend enforcement, never frontend-only. */
export async function requireAdmin(ctx) {
  if (!ctx.user || ctx.user.role !== 'admin') {
    await logActivity(ctx.user?.id || null, 'unauthorized_admin_access', `Blocked ${ctx.method} ${ctx.path}`, ctx.ip);
    if (ctx.method !== 'GET' || ctx.path.startsWith('/api/')) {
      ctx.json({ error: 'Administrator access required' }, 403);
    } else {
      ctx.flash('error', 'Administrator access required.');
      ctx.redirect('/admin/login');
    }
    return null;
  }
  return ctx.user;
}

// ------------------------------------------------------------ rate limiting
const buckets = new Map();

/** Sliding-window rate limiter. Returns { ok, retryAfter } */
export function rateLimit(bucket, key, limit, windowMs) {
  const mapKey = `${bucket}:${key}`;
  const now = Date.now();
  let b = buckets.get(mapKey);
  if (!b || now - b.start > windowMs) {
    b = { start: now, count: 0 };
    buckets.set(mapKey, b);
  }
  b.count += 1;
  if (buckets.size > 20000) {
    for (const [k, v] of buckets) if (now - v.start > windowMs) buckets.delete(k);
  }
  if (b.count > limit) {
    return { ok: false, retryAfter: Math.ceil((b.start + windowMs - now) / 1000) };
  }
  return { ok: true };
}

export function rateLimitGuard(ctx, bucket, limit, windowMs) {
  const rl = rateLimit(bucket, ctx.ip, limit, windowMs);
  if (!rl.ok) {
    if (ctx.path.startsWith('/api/')) {
      ctx.json({ error: 'Too many requests. Please slow down.' }, 429, { 'Retry-After': String(rl.retryAfter) });
    } else {
      ctx.res.writeHead(429, {
        'Content-Type': 'text/html; charset=utf-8',
        'Retry-After': String(rl.retryAfter),
        'Cache-Control': 'no-store'
      });
      ctx.res.end(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Slow down — BLACK TECH NET</title><link rel="stylesheet" href="/css/style.css"></head><body><main class="container error-page"><span class="error-code">429</span><h1>Too many requests</h1><p class="muted">You are going too fast. Please wait ${rl.retryAfter} seconds and try again.</p><div class="hero-cta"><a class="btn btn-primary" href="/">Back to Homepage</a></div></main></body></html>`);
    }
    return false;
  }
  return true;
}
