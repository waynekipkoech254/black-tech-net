// BLACK TECH NET - file download route + thumbnail serving.
// Atomic download counting, per-IP rate limiting, SHA-256 integrity
// verification, and safe attachment delivery.
// File bytes come from the storage layer (local disk or Vercel Blob).
import { get, run, logActivity } from '../db.js';
import { rateLimitGuard } from '../auth.js';
import { HttpError } from '../http.js';
import { sha256Hex, sanitizeFilename } from '../utils.js';
import { readFile, validRef } from '../storage.js';
import { imageMimeFor } from '../security.js';
import path from 'node:path';

export function registerDownloadRoutes(app) {
  app.get('/download/:id', async (ctx) => {
    if (!rateLimitGuard(ctx, 'download', 40, 3600 * 1000)) return;
    const id = parseInt(ctx.params.id, 10);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, 'Configuration not found');
    const cfg = await get(`
      SELECT c.*, co.name AS country_name, co.code AS country_code
      FROM configurations c JOIN countries co ON co.id = c.country_id
      WHERE c.id = ? AND c.published = 1`, id);
    if (!cfg) throw new HttpError(404, 'This configuration is no longer available.');

    const buf = await readFile(cfg.stored_filename);
    if (!buf) {
      await logActivity(null, 'integrity_failure', `Missing file for "${cfg.title}" (id ${cfg.id})`, ctx.ip);
      throw new HttpError(410, 'This file is no longer available. The administrator has removed it.');
    }

    // File integrity verification - guard against tampering in storage.
    const actual = sha256Hex(buf);
    if (actual !== cfg.checksum) {
      await logActivity(null, 'integrity_failure', `Checksum mismatch for "${cfg.title}" (id ${cfg.id})`, ctx.ip);
      throw new HttpError(410, 'File integrity check failed. This download has been blocked.');
    }

    // Atomic counter increment + download record.
    await run('UPDATE configurations SET download_count = download_count + 1 WHERE id = ?', id);
    await run('INSERT INTO downloads (config_id, user_id, ip_address, user_agent, downloaded_at) VALUES (?,?,?,?,?)',
      id, ctx.user?.id || null, ctx.ip, ctx.userAgent, new Date().toISOString());
    if (ctx.user) {
      await logActivity(ctx.user.id, 'config_downloaded', `${ctx.user.username} downloaded "${cfg.title}"`, ctx.ip);
    }

    ctx.attachment(buf, {
      filename: sanitizeFilename(cfg.original_filename),
      contentType: 'application/octet-stream',
      checksum: cfg.checksum
    });
  });

  app.get('/download/:id/thumb', async (ctx) => {
    const id = parseInt(ctx.params.id, 10);
    const cfg = await get('SELECT thumbnail, published FROM configurations WHERE id = ?', id);
    if (!cfg?.thumbnail || !cfg.published || !validRef(cfg.thumbnail)) throw new HttpError(404, 'No thumbnail');
    const buf = await readFile(cfg.thumbnail);
    if (!buf) throw new HttpError(404, 'No thumbnail');
    ctx.res.writeHead(200, {
      'Content-Type': imageMimeFor(path.extname(cfg.thumbnail).toLowerCase()),
      'Content-Length': buf.length,
      'Cache-Control': 'public, max-age=86400',
      'X-Content-Type-Options': 'nosniff'
    });
    ctx.res.end(buf);
  });
}
