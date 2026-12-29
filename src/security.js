// BLACK TECH NET - upload security & malware scanning.
// Every file uploaded by the administrator passes extension whitelist, size
// limits, magic-byte sniffing, binary-content heuristics and (when available)
// an optional ClamAV clamscan pass. SHA-256 checksums are stored for integrity
// verification at download time.
import { spawnSync } from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { sha256Hex, humanSize } from './utils.js';

export const ALLOWED_CONFIG_EXTS = ['.ovpn', '.conf', '.json', '.txt', '.yaml', '.yml', '.ini', '.xml', '.ehi'];
export const ALLOWED_IMAGE_EXTS = ['.png', '.jpg', '.jpeg', '.webp', '.gif'];
export const MAX_CONFIG_SIZE = 5 * 1024 * 1024;   // 5 MB
export const MAX_IMAGE_SIZE = 2 * 1024 * 1024;    // 2 MB

// Executable / archive magic bytes that must never appear in a config upload.
const FORBIDDEN_MAGIC = [
  Buffer.from([0x4d, 0x5a]),            // MZ - Windows PE
  Buffer.from([0x7f, 0x45, 0x4c, 0x46]), // ELF
  Buffer.from([0xca, 0xfe, 0xba, 0xbe]), // Java class / Mach-O fat
  Buffer.from([0x50, 0x4b, 0x03, 0x04]),  // PK zip (apk, docx, jar...)
  Buffer.from([0x25, 0x50, 0x44, 0x46]),  // %PDF
  Buffer.from([0x1f, 0x8b]),              // gzip
  Buffer.from([0x42, 0x5a, 0x68])         // bzip2
];

function hasForbiddenMagic(buf) {
  return FORBIDDEN_MAGIC.some((magic) => buf.length >= magic.length && magic.equals(buf.slice(0, magic.length)));
}

/** Ratio of non-printable bytes; clean text configs are ~0. */
function binaryRatio(buf) {
  const sample = buf.slice(0, 8192);
  let bad = 0;
  for (const b of sample) {
    if (b === 0 || (b < 9) || (b > 13 && b < 32 && b !== 27)) bad++;
  }
  return sample.length ? bad / sample.length : 1;
}

function hasClamScan() {
  try {
    const r = spawnSync('clamscan', ['--version'], { timeout: 5000, stdio: 'ignore' });
    return r.status === 0;
  } catch { return false; }
}

let clamAvailable = null;
function clamScan(filePath) {
  if (clamAvailable === null) clamAvailable = hasClamScan();
  if (!clamAvailable) return { ok: true, engine: null };
  try {
    const r = spawnSync('clamscan', ['--no-summary', filePath], { timeout: 30000 });
    if (r.status === 0) return { ok: true, engine: 'ClamAV' };
    return { ok: false, engine: 'ClamAV' };
  } catch {
    return { ok: true, engine: null };
  }
}

/**
 * Validate a VPN configuration upload. Returns { ok, reason?, checksum, ext, size }.
 */
export function validateConfigUpload(file) {
  if (!file || !file.filename || !file.data?.length) {
    return { ok: false, reason: 'No configuration file was provided.' };
  }
  if (file.data.length > MAX_CONFIG_SIZE) {
    return { ok: false, reason: `File too large (${humanSize(file.data.length)}). Maximum is ${humanSize(MAX_CONFIG_SIZE)}.` };
  }
  const ext = path.extname(file.filename).toLowerCase();
  if (!ALLOWED_CONFIG_EXTS.includes(ext)) {
    return { ok: false, reason: `File format "${ext || 'unknown'}" is not allowed. Supported: ${ALLOWED_CONFIG_EXTS.join(', ')}` };
  }
  if (hasForbiddenMagic(file.data)) {
    return { ok: false, reason: 'Rejected: the file looks like an executable or archive, not a configuration file.' };
  }
  if (file.data.includes(0)) {
    return { ok: false, reason: 'Rejected: binary content detected. Configuration files must be plain text.' };
  }
  if (binaryRatio(file.data) > 0.01) {
    return { ok: false, reason: 'Rejected: suspicious binary content detected by malware heuristics.' };
  }
  return { ok: true, checksum: sha256Hex(file.data), ext, size: file.data.length };
}

/**
 * Validate a thumbnail image upload (raster images only - SVG rejected to
 * prevent script injection). Returns { ok, reason?, ext }.
 */
export function validateImageUpload(file) {
  if (!file || !file.filename || !file.data?.length) {
    return { ok: false, reason: 'No image provided.' };
  }
  if (file.data.length > MAX_IMAGE_SIZE) {
    return { ok: false, reason: `Image too large. Maximum is ${humanSize(MAX_IMAGE_SIZE)}.` };
  }
  const ext = path.extname(file.filename).toLowerCase();
  if (!ALLOWED_IMAGE_EXTS.includes(ext)) {
    return { ok: false, reason: `Thumbnail format "${ext || 'unknown'}" not allowed. Use PNG, JPG, WEBP or GIF.` };
  }
  const buf = file.data;
  const isPng = buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  const isJpg = buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  const isGif = buf[0] === 0x47 && buf[1] === 0x49 && buf[2] === 0x46;
  const isWebp = buf.length > 12 && buf.slice(8, 12).toString('ascii') === 'WEBP';
  const looksImage = isPng || isJpg || isGif || isWebp;
  if (!looksImage) {
    return { ok: false, reason: 'Rejected: file content does not match a valid image.' };
  }
  return { ok: true, ext };
}

export function imageMimeFor(ext) {
  return { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif' }[ext] || 'application/octet-stream';
}

/** Persist an uploaded config file under a random, unguessable name. */
export function storeConfigFile(data, ext, uploadsDir) {
  const stored = `${Date.now().toString(36)}-${crypto.randomBytes(12).toString('hex')}${ext}`;
  const abs = path.join(uploadsDir, stored);
  fs.writeFileSync(abs, data, { mode: 0o600 });
  return { stored, abs };
}

/** Full malware scan pass on a Buffer (heuristics + ClamAV when installed). */
export function malwareScanBuffer(buf) {
  if (hasForbiddenMagic(buf) || buf.includes(0) || binaryRatio(buf) > 0.01) {
    return { ok: false, engine: 'heuristics' };
  }
  if (clamAvailable) {
    // ClamAV needs a file - scan via a temp file.
    const tmp = path.join(os.tmpdir(), `btn-scan-${Date.now()}-${crypto.randomBytes(4).toString('hex')}`);
    try {
      fs.writeFileSync(tmp, buf, { mode: 0o600 });
      return clamScan(tmp);
    } catch {
      return { ok: true, engine: null };
    } finally {
      try { fs.unlinkSync(tmp); } catch { /* ignore */ }
    }
  }
  return { ok: true, engine: null };
}
