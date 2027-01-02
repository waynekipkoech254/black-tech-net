// BLACK TECH NET - persistent database on Vercel Blob (serverless mode).
//
// Why this exists: Vercel serverless functions have an ephemeral filesystem.
// The previous setup kept the SQLite database in /tmp, so every cold start
// after an instance recycle wiped all accounts, sessions, uploads and
// history and re-seeded demo content. This module stores the SQLite file in
// Vercel Blob storage instead, so data survives instance recycling.
//
// Design:
//  - The whole SQLite database is one file (typically < 1 MB at this scale).
//    It is downloaded once per function instance (cached in /tmp), all
//    queries run locally against it, and after every write the file is
//    re-uploaded to Blob (debounced, awaited on writes that must be durable
//    before responding - see db.js flush hook).
//  - The blob is encrypted with AES-256-GCM using a key derived from
//    BLOB_READ_WRITE_TOKEN, so the database (which contains password hashes)
//    is never stored in plaintext in object storage.
//  - Concurrent instances: uploads use a monotonically increasing generation
//    number in the blob pathname. Before uploading, the instance re-checks
//    the remote generation; if another instance wrote newer data, this
//    instance reloads instead of overwriting. This is last-writer-wins with
//    reload-on-conflict - correct enough for this app's write volume
//    (admin uploads, registrations, download counters). For high-traffic
//    deployments, prefer Turso (see README) - the code paths are identical.
//
// Fallback order in db.js: Turso (if configured) > Blob DB (if
// BLOB_READ_WRITE_TOKEN is set) > local SQLite file.
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { config } from './env.js';

const DB_BLOB_PATH = 'system/blacktech.db.enc';
const GEN_PREFIX = 'system/db-gen-';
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

async function blobList(prefix) {
  const { list } = await import('@vercel/blob');
  const res = await list({ prefix, limit: 1000 });
  return res.blobs || [];
}

/** Current remote generation number (0 when no database blob exists yet). */
export async function remoteGeneration() {
  const blobs = await blobList(GEN_PREFIX);
  let max = 0;
  for (const b of blobs) {
    const m = /db-gen-(\d+)\.json$/.exec(b.pathname);
    if (m) max = Math.max(max, parseInt(m[1], 10));
  }
  return max;
}

async function downloadEncrypted() {
  const { head, get } = await import('@vercel/blob');
  const meta = await head(DB_BLOB_PATH).catch(() => null);
  if (!meta) return null;
  // @vercel/blob v3: get(pathname) returns { blob } with a stream/body.
  // Fall back to fetching the public URL when needed.
  try {
    const got = await get(DB_BLOB_PATH, { access: 'public' });
    if (got && got.blob) {
      const buf = Buffer.from(await new Response(got.blob).arrayBuffer());
      if (buf.length) return buf;
    }
  } catch { /* fall through to URL fetch */ }
  const res = await fetch(meta.url);
  if (!res.ok) return null;
  return Buffer.from(await res.arrayBuffer());
}

/**
 * Load the remote database into the local SQLite file.
 * Returns the generation loaded (0 = no remote DB yet, fresh local file).
 */
export async function loadDbFile(localFile) {
  fs.mkdirSync(path.dirname(localFile), { recursive: true });
  const gen = await remoteGeneration();
  const enc = await downloadEncrypted();
  if (enc) {
    const plain = decryptDb(enc);
    fs.writeFileSync(localFile, plain);
    return gen;
  }
  // No remote database yet: start empty, initDb() will create + seed, and
  // the first flush will persist it.
  if (fs.existsSync(localFile)) fs.unlinkSync(localFile);
  return 0;
}

/**
 * Persist the local SQLite file to Blob.
 * Returns true when uploaded, false when skipped because a newer generation
 * exists remotely (caller should reload). Throws on transient errors so the
 * caller can retry once.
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
  await put(`${GEN_PREFIX}${String(nextGen).padStart(12, '0')}.json`,
    Buffer.from(JSON.stringify({ gen: nextGen, at: new Date().toISOString() })),
    {
      access: 'public',
      contentType: 'application/json',
      addRandomSuffix: false,
      allowOverwrite: true,
      cacheControlMaxAge: 0
    });
  return nextGen;
}

/** Generation marker blobs are tiny; prune all but the newest few. */
export async function pruneGenerations() {
  try {
    const { del } = await import('@vercel/blob');
    const blobs = await blobList(GEN_PREFIX);
    const gens = blobs
      .map((b) => ({ url: b.url, gen: parseInt((/db-gen-(\d+)/.exec(b.pathname) || [])[1] || '0', 10) }))
      .filter((b) => b.gen > 0)
      .sort((a, b) => b.gen - a.gen);
    const stale = gens.slice(3);
    if (stale.length) await del(stale.map((b) => b.url));
  } catch (e) {
    console.error('[blob-db:prune]', e.message);
  }
}
