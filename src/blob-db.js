// BLACK TECH NET - persistent database on Vercel Blob (serverless mode).
//
// Why this exists: Vercel serverless functions have an ephemeral filesystem.
// The previous setup kept the SQLite database in /tmp, so every cold start
// after an instance recycle wiped all accounts, sessions, uploads and
// history and re-seeded demo content. This module stores the SQLite file in
// Vercel Blob storage instead, so data survives instance recycling.
//
// Design (deliberately uses ONLY put/head/get on fixed paths - the
// list() operation is not reliable with store tokens in some runtimes):
//  - The whole SQLite database is one file (typically < 1 MB at this scale),
//    encrypted with AES-256-GCM (key derived from BLOB_READ_WRITE_TOKEN) and
//    stored at system/blacktech.db.enc.
//  - A small manifest at system/db-manifest.json records { gen, updatedAt }.
//    Each save increments the generation. Before saving, an instance reads
//    the manifest: if another instance wrote newer data, this instance
//    reloads instead of overwriting (last-writer-wins with reload).
//  - The database file is downloaded once per function instance (cached in
//    /tmp), all queries run locally, and after writes it is re-uploaded
//    (debounced, awaited on writes that must be durable - see db.js).
//
// Fallback order in db.js: Turso (if configured) > Blob DB (if
// BLOB_READ_WRITE_TOKEN is set) > local SQLite file.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const DB_BLOB_PATH = 'system/blacktech.db.enc';
const MANIFEST_PATH = 'system/db-manifest.json';
const MAGIC = Buffer.from('BTNENC1\0', 'utf8'); // 8 bytes
const IV_LEN = 12;
const TAG_LEN = 16;

let key = null;
function getKey() {
  if (key) return key;
  const secret = process.env.BLOB_READ_WRITE_TOKEN || '';
  key = crypto.createHash('sha256').update(`black-tech-net-db:${secret}`).digest();
  return key;
}

function encryptDb(buf) {
  const iv = crypto.randomBytes(IV_LEN);
  const cipher = crypto.createCipheriv('aes-256-gcm', getKey(), iv);
  const enc = Buffer.concat([cipher.update(buf), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([MAGIC, iv, tag, enc]);
}

function decryptDb(buf) {
  if (buf.length < MAGIC.length + IV_LEN + TAG_LEN || !buf.subarray(0, MAGIC.length).equals(MAGIC)) {
    throw new Error('Blob DB payload has unexpected format');
  }
  const iv = buf.subarray(MAGIC.length, MAGIC.length + IV_LEN);
  const tag = buf.subarray(MAGIC.length + IV_LEN, MAGIC.length + IV_LEN + TAG_LEN);
  const data = buf.subarray(MAGIC.length + IV_LEN + TAG_LEN);
  const decipher = crypto.createDecipheriv('aes-256-gcm', getKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]);
}

/** Read a blob by pathname via head + fetch. Returns Buffer or null. */
async function fetchBlob(pathname) {
  const { head } = await import('@vercel/blob');
  const meta = await head(pathname).catch(() => null);
  if (!meta || !meta.url) return null;
  const res = await fetch(meta.url, { cache: 'no-store' });
  if (!res.ok) return null;
  return Buffer.from(await res.arrayBuffer());
}

/** Current remote generation from the manifest (0 when none exists). */
export async function remoteGeneration() {
  try {
    const buf = await fetchBlob(MANIFEST_PATH);
    if (!buf) return 0;
    const manifest = JSON.parse(buf.toString('utf8'));
    return Number(manifest.gen) || 0;
  } catch {
    return 0;
  }
}

/**
 * Load the remote database into the local SQLite file.
 * Returns the generation loaded (0 = no remote DB yet, fresh local file).
 */
export async function loadDbFile(localFile) {
  const dir = path.dirname(localFile);
  fs.mkdirSync(dir, { recursive: true });
  const gen = await remoteGeneration();
  const enc = await fetchBlob(DB_BLOB_PATH);
  if (enc) {
    const plain = decryptDb(enc);
    fs.writeFileSync(localFile, plain);
    // Remove stale WAL/SHM from any previous local file so SQLite starts
    // cleanly against the downloaded database.
    for (const suffix of ['-wal', '-shm']) {
      try { fs.unlinkSync(localFile + suffix); } catch { /* not present */ }
    }
    return gen;
  }
  if (fs.existsSync(localFile)) fs.unlinkSync(localFile);
  return 0;
}

/**
 * Persist the local SQLite file to Blob.
 * Returns the new generation on success, or false when a newer generation
 * exists remotely (caller should reload). Throws on transient errors.
 */
export async function saveDbFile(localFile, myGeneration) {
  const { put } = await import('@vercel/blob');
  const remote = await remoteGeneration();
  if (remote > myGeneration) return false; // another instance is ahead
  const nextGen = remote + 1;
  const plain = fs.readFileSync(localFile);
  const enc = encryptDb(plain);
  await put(DB_BLOB_PATH, enc, {
    access: 'public',
    contentType: 'application/octet-stream',
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 0
  });
  await put(MANIFEST_PATH, Buffer.from(JSON.stringify({ gen: nextGen, updatedAt: new Date().toISOString() })), {
    access: 'public',
    contentType: 'application/json',
    addRandomSuffix: false,
    allowOverwrite: true,
    cacheControlMaxAge: 0
  });
  return nextGen;
}
