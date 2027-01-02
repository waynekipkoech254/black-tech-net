// BLACK TECH NET - minimal zero-dependency HTTP framework.
// Provides routing, request context, body parsing (json / urlencoded / multipart),
// cookies, flash messages, gzip, security headers, static file serving with ETag caching.
import fs from 'node:fs';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { parseMultipart } from './multipart.js';
import { config } from './env.js';
import { flushBlobDb } from './db.js';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.json': 'application/json',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml',
  '.ovpn': 'application/octet-stream',
  '.conf': 'application/octet-stream',
  '.ehi': 'application/octet-stream',
  '.yaml': 'application/octet-stream',
  '.yml': 'application/octet-stream',
  '.ini': 'application/octet-stream'
};

const GZIP_TYPES = new Set([
  'text/html', 'text/css', 'text/javascript', 'application/json', 'image/svg+xml', 'text/plain', 'application/xml'
]);

const CSP = [
  "default-src 'self'",
  "img-src 'self' data:",
  "style-src 'self' 'unsafe-inline'",
  "script-src 'self'",
  "connect-src 'self'",
  "font-src 'self'",
  "object-src 'none'",
  "frame-ancestors 'none'",
  "base-uri 'self'",
  "form-action 'self'"
].join('; ');

function etagOf(buf) {
  let h = 5381;
  for (let i = 0; i < buf.length; i++) h = ((h << 5) + h + buf[i]) >>> 0;
  return `"${buf.length.toString(16)}-${h.toString(16)}"`;
}

function parseCookies(header) {
  const out = {};
  for (const part of String(header || '').split(';')) {
    const i = part.indexOf('=');
    if (i > 0) {
      try { out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim()); }
      catch { out[part.slice(0, i).trim()] = part.slice(i + 1).trim(); }
    }
  }
  return out;
}

function cookieHeader(name, value, opts = {}) {
  let s = `${name}=${encodeURIComponent(value)}; Path=${opts.path || '/'}`;
  if (opts.maxAge != null) s += `; Max-Age=${opts.maxAge}`;
  if (opts.httpOnly !== false) s += '; HttpOnly';
  s += `; SameSite=${opts.sameSite || 'Lax'}`;
  if (opts.secure ?? config.secureCookies) s += '; Secure';
  return s;
}

function readBody(req, limit) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on('data', (c) => {
      size += c.length;
      if (size > limit) {
        reject(new HttpError(413, 'Payload too large'));
        req.destroy();
      } else chunks.push(c);
    });
    req.on('end', () => resolve(Buffer.concat(chunks)));
    req.on('error', reject);
  });
}

export function createApp({ publicDir, notFoundHandler, errorHandler, middleware }) {
  const routes = [];
  const staticCache = new Map(); // absPath -> { buf, gz, etag, mime, gzipOk }

  function addRoute(method, pattern, handler) {
    routes.push({ method, pattern: pattern.split('/').filter(Boolean), handler });
  }

  function matchRoute(method, pathname) {
    const segs = pathname.split('/').filter(Boolean);
    outer: for (const r of routes) {
      if (r.method !== method || r.pattern.length !== segs.length) continue;
      const params = {};
      for (let i = 0; i < segs.length; i++) {
        const p = r.pattern[i];
        if (p.startsWith(':')) params[p.slice(1)] = safeDecode(segs[i]);
        else if (p !== segs[i]) continue outer;
      }
      return { handler: r.handler, params };
    }
    return null;
  }

  function safeDecode(s) {
    try { return decodeURIComponent(s); } catch { return s; }
  }

  function loadStatic(absPath) {
    const hit = staticCache.get(absPath);
    if (hit) return hit;
    let buf;
    try { buf = fs.readFileSync(absPath); }
    catch { return null; }
    const ext = path.extname(absPath).toLowerCase();
    const mime = MIME[ext] || 'application/octet-stream';
    const gzipOk = GZIP_TYPES.has(mime.split(';')[0].trim());
    const entry = { buf, etag: etagOf(buf), mime, gzipOk, gz: gzipOk ? gzipSync(buf) : null };
    if (staticCache.size > 400) staticCache.clear();
    staticCache.set(absPath, entry);
    return entry;
  }

  function serveStatic(ctx, relPathFromPublic) {
    const abs = path.join(publicDir, relPathFromPublic);
    const resolved = path.resolve(abs);
    if (!resolved.startsWith(publicDir + path.sep) && resolved !== publicDir) {
      throw new HttpError(403, 'Forbidden');
    }
    const entry = loadStatic(resolved);
    if (!entry) throw new HttpError(404, 'File not found');
    if (ctx.req.headers['if-none-match'] === entry.etag) {
      ctx.res.writeHead(304, { ETag: entry.etag, 'Cache-Control': 'public, max-age=2592000' });
      ctx.res.end();
      return;
    }
    const useGzip = entry.gzipOk && /gzip/.test(String(ctx.req.headers['accept-encoding'] || ''));
    const headers = {
      'Content-Type': entry.mime,
      'Cache-Control': 'public, max-age=2592000',
      ETag: entry.etag,
      'X-Content-Type-Options': 'nosniff'
    };
    if (useGzip) {
      headers['Content-Encoding'] = 'gzip';
      headers['Content-Length'] = entry.gz.length;
      ctx.res.writeHead(200, headers);
      ctx.res.end(entry.gz);
    } else {
      headers['Content-Length'] = entry.buf.length;
      ctx.res.writeHead(200, headers);
      ctx.res.end(entry.buf);
    }
  }

  function makeCtx(req, res) {
    const u = new URL(req.url, 'http://internal');
    const cookiesToSet = [];
    const parsedCookies = parseCookies(req.headers.cookie);
    let flashConsumed = null;

    const ctx = {
      req,
      res,
      method: req.method,
      path: u.pathname,
      query: u.searchParams,
      params: {},
      cookies: parsedCookies,
      user: null,
      sessionToken: null,
      setCookie(name, value, opts) { cookiesToSet.push(cookieHeader(name, value, opts)); },
      clearCookie(name) { cookiesToSet.push(`${name}=; Path=/; Max-Age=0; HttpOnly; SameSite=Lax`); },
      ip: getClientIp(req),
      userAgent: String(req.headers['user-agent'] || '').slice(0, 250),

      // ---- flash messages (persist across one redirect via cookie) ----
      flash(type, message) {
        ctx.setCookie('btn_flash', Buffer.from(JSON.stringify({ t: type, m: String(message).slice(0, 300) })).toString('base64url'), { maxAge: 30 });
      },
      consumeFlash() {
        if (flashConsumed) return null;
        flashConsumed = true;
        const raw = parsedCookies.btn_flash;
        if (!raw) return null;
        try {
          const obj = JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'));
          ctx.clearCookie('btn_flash');
          if (obj && obj.t && obj.m) return { type: obj.t, message: obj.m };
        } catch { /* corrupted flash cookie - ignore */ }
        return null;
      },

      // ---- request body ----
      async body(limit = 8 * 1024 * 1024) {
        const ct = String(req.headers['content-type'] || '');
        const buf = await readBody(req, limit);
        if (ct.includes('application/json')) {
          try { return { fields: JSON.parse(buf.toString('utf8') || '{}') || {}, files: [] }; }
          catch { throw new HttpError(400, 'Invalid JSON body'); }
        }
        if (ct.includes('application/x-www-form-urlencoded')) {
          const fields = {};
          for (const [k, v] of new URLSearchParams(buf.toString('utf8'))) fields[k] = v;
          return { fields, files: [] };
        }
        if (ct.includes('multipart/form-data')) {
          return parseMultipart(buf, ct);
        }
        return { fields: {}, files: [] };
      },

      // ---- responses ----
      _finalizeHeaders(extra = {}) {
        const h = { ...extra };
        for (const c of cookiesToSet) {
          h['Set-Cookie'] = h['Set-Cookie'] ? [].concat(h['Set-Cookie'], c) : c;
        }
        return h;
      },
      html(str, status = 200, extra = {}) {
        const acceptGzip = /gzip/.test(String(req.headers['accept-encoding'] || ''));
        let payload = Buffer.from(str, 'utf8');
        if (acceptGzip) payload = gzipSync(payload);
        const headers = ctx._finalizeHeaders({
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-cache',
          ...extra
        });
        if (acceptGzip) headers['Content-Encoding'] = 'gzip';
        headers['Content-Length'] = payload.length;
        res.writeHead(status, headers);
        res.end(payload);
      },
      json(obj, status = 200) {
        const payload = Buffer.from(JSON.stringify(obj), 'utf8');
        const headers = ctx._finalizeHeaders({
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store',
          'Content-Length': payload.length
        });
        res.writeHead(status, headers);
        res.end(payload);
      },
      text(t, status = 200) {
        const headers = ctx._finalizeHeaders({
          'Content-Type': 'text/plain; charset=utf-8',
          'Content-Length': Buffer.byteLength(t)
        });
        res.writeHead(status, headers);
        res.end(t);
      },
      redirect(location) {
        const headers = ctx._finalizeHeaders({ Location: location, 'Content-Type': 'text/html; charset=utf-8' });
        res.writeHead(302, headers);
        res.end(`<html><body>Redirecting to <a href="${location}">${location}</a></body></html>`);
      },
      noContent() {
        res.writeHead(204, ctx._finalizeHeaders());
        res.end();
      },
      attachment(buf, { filename, contentType = 'application/octet-stream', checksum } = {}) {
        const headers = ctx._finalizeHeaders({
          'Content-Type': contentType,
          'Content-Length': buf.length,
          'Content-Disposition': `attachment; filename="${filename}"`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff'
        });
        if (checksum) headers['X-Checksum-Sha256'] = checksum;
        res.writeHead(200, headers);
        res.end(buf);
      },
      serveStatic(relPath) { serveStatic(ctx, relPath); }
    };
    return ctx;
  }

  async function dispatch(req, res) {
    const started = Date.now();
    const ctx = makeCtx(req, res);
    try {
      // Global security headers
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
      res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
      res.setHeader('Content-Security-Policy', CSP);
      if (config.secureCookies) res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');

      if (middleware) await middleware(ctx);

      const p = ctx.path;
      if (p === '/favicon.ico') return ctx.serveStatic('img/favicon.png');
      if (p.startsWith('/css/') || p.startsWith('/js/') || p.startsWith('/img/') || p.startsWith('/flags/') || p.startsWith('/images/')) {
        return ctx.serveStatic(p.slice(1));
      }

      const matched = matchRoute(ctx.method === 'HEAD' ? 'GET' : ctx.method, p);
      if (!matched) {
        if (notFoundHandler) return notFoundHandler(ctx);
        return ctx.html('<h1>404</h1>', 404);
      }
      ctx.params = matched.params;
      await matched.handler(ctx);
      // Serverless durability: persist any DB writes made during this
      // request before the function can be frozen/recycled (downloads and
      // session refreshes write on GET too). No-op when nothing changed or
      // in local/Turso modes. Errors are logged, never fail the response.
      try { await flushBlobDb(); } catch (e) { console.error('[blob-db:flush]', e.message); }
      if (!res.writableEnded) {
        res.writeHead(204);
        res.end();
      }
    } catch (err) {
      const status = err instanceof HttpError ? err.status : 500;
      if (status >= 500) console.error(`[error] ${ctx.method} ${ctx.path}:`, err);
      try { await flushBlobDb(); } catch { /* best effort on error paths too */ }
      if (errorHandler) return errorHandler(ctx, err, status);
      if (!res.headersSent) ctx.json({ error: err.message || 'Server error' }, status);
      else res.end();
    } finally {
      const ms = Date.now() - started;
      console.log(`${new Date().toISOString()} ${ctx.method} ${ctx.path} ${res.statusCode} ${ms}ms`);
    }
  }

  return {
    get: (p, h) => addRoute('GET', p, h),
    post: (p, h) => addRoute('POST', p, h),
    dispatch,
    makeCtx
  };
}

export function getClientIp(req) {
  if (config.trustProxy) {
    const fwd = String(req.headers['x-forwarded-for'] || '');
    const first = fwd.split(',')[0].trim();
    if (first) return first;
  }
  return req.socket?.remoteAddress || '0.0.0.0';
}

/** Reject cross-origin POSTs (CSRF hardening on top of SameSite=Lax cookies). */
export function assertSameOrigin(ctx) {
  const origin = ctx.req.headers.origin;
  if (!origin) return true; // non-browser client; cookies still required for auth
  let host = ctx.req.headers.host;
  try {
    if (new URL(origin).host !== host) throw new Error();
    return true;
  } catch {
    throw new HttpError(403, 'Cross-origin request blocked');
  }
}
