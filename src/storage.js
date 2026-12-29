// BLACK TECH NET - file storage abstraction.
//  - local mode : files on disk under DATA_DIR/uploads (default)
//  - blob mode  : Vercel Blob object storage when BLOB_READ_WRITE_TOKEN is set
//    (required on Vercel — serverless filesystems are ephemeral)
//
// Every reference is a path-like string: "configs/<name>.ovpn" or "thumbs/<name>.png".
// The database stores only this reference, so both modes are interchangeable.
import fs from 'node:fs';
import path from 'node:path';
import { config } from './env.js';

let blobMode = null;

function usingBlob() {
  if (blobMode === null) blobMode = !!process.env.BLOB_READ_WRITE_TOKEN;
  return blobMode;
}

export function storageInfo() {
  return usingBlob() ? 'vercel-blob' : 'local-disk';
}

/** Validate a storage reference to prevent path traversal in local mode. */
export function validRef(ref) {
  return typeof ref === 'string' && /^[a-z0-9][a-z0-9\/._-]{2,120}$/i.test(ref)
    && !ref.includes('..') && (ref.startsWith('configs/') || ref.startsWith('thumbs/'));
}

function localAbs(ref) {
  return path.join(config.dataDir, 'uploads', ref);
}

/** Persist a file. Returns the storage reference. */
export async function saveFile(ref, data) {
  if (usingBlob()) {
    const { put } = await import('@vercel/blob');
    const ext = path.extname(ref).toLowerCase();
    const contentType = {
      '.ovpn': 'application/octet-stream', '.conf': 'application/octet-stream',
      '.json': 'application/octet-stream', '.txt': 'text/plain',
      '.yaml': 'application/octet-stream', '.yml': 'application/octet-stream',
      '.ini': 'application/octet-stream', '.xml': 'application/octet-stream',
      '.ehi': 'application/octet-stream',
      '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
      '.webp': 'image/webp', '.gif': 'image/gif'
    }[ext] || 'application/octet-stream';
    const result = await put(ref, data, { access: 'public', contentType, addRandomSuffix: false, allowOverwrite: false });
    return result.pathname;
  }
  const abs = localAbs(ref);
  fs.mkdirSync(path.dirname(abs), { recursive: true });
  fs.writeFileSync(abs, data, { mode: 0o600 });
  return ref;
}

/** Read a file. Returns Buffer or null when missing. */
export async function readFile(ref) {
  if (!ref) return null;
  if (usingBlob()) {
    try {
      const { head } = await import('@vercel/blob');
      const meta = await head(ref);
      if (!meta) return null;
      const res = await fetch(meta.url);
      if (!res.ok) return null;
      return Buffer.from(await res.arrayBuffer());
    } catch (e) {
      console.error('[storage:read]', e.message);
      return null;
    }
  }
  try {
    return fs.readFileSync(localAbs(ref));
  } catch {
    // Legacy layout (pre-blob references without folder prefix)
    try { return fs.readFileSync(path.join(config.dataDir, 'uploads', path.basename(ref))); }
    catch { return null; }
  }
}

/** Delete a file (never throws). */
export async function deleteFile(ref) {
  if (!ref) return;
  if (usingBlob()) {
    try {
      const { del } = await import('@vercel/blob');
      await del(ref);
    } catch (e) {
      console.error('[storage:delete]', e.message);
    }
    return;
  }
  try { fs.unlinkSync(localAbs(ref)); } catch { /* already gone */ }
}
