import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.resolve(__dirname, '../data/uploads/users');
const pendingDir = path.resolve(__dirname, '../data/uploads/pending');
const verificationsDir = path.resolve(__dirname, '../data/uploads/verifications');

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
}
if (!fs.existsSync(pendingDir)) {
  fs.mkdirSync(pendingDir, { recursive: true });
}
if (!fs.existsSync(verificationsDir)) {
  fs.mkdirSync(verificationsDir, { recursive: true });
}

const MAX_PHOTO_BYTES = 2 * 1024 * 1024; // 2 MB

const MIME_TO_EXT = {
  'image/jpeg': 'jpg',
  'image/jpg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
};

function matchesImageMagicBytes(buf, ext) {
  if (!Buffer.isBuffer(buf) || buf.length < 12) return false;
  if (ext === 'jpg') {
    return buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff;
  }
  if (ext === 'png') {
    return buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47;
  }
  if (ext === 'webp') {
    return (
      buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buf.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function parseAndValidatePhotoDataUrl(photoDataUrl) {
  if (typeof photoDataUrl !== 'string' || !photoDataUrl.startsWith('data:image/')) {
    throw new Error('A valid camera photograph (JPEG, PNG, or WebP) is required.');
  }

  const match = photoDataUrl.match(/^data:(image\/[a-zA-Z0-9+.-]+);base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    throw new Error('Invalid photograph data format.');
  }

  const mime = match[1].toLowerCase();
  const ext = MIME_TO_EXT[mime];
  if (!ext) {
    throw new Error('Unsupported image format. Use JPEG, PNG, or WebP.');
  }

  const buffer = Buffer.from(match[2], 'base64');
  if (buffer.length === 0 || buffer.length > MAX_PHOTO_BYTES) {
    throw new Error('Photograph size must be under 2 MB.');
  }

  if (!matchesImageMagicBytes(buffer, ext)) {
    throw new Error('Uploaded file content does not match a valid image.');
  }

  return { ext, buffer };
}

/**
 * Validates a data-URI camera photograph, verifies magic bytes & size,
 * and saves it outside public web roots under data/uploads/users/.
 */
export function saveCapturedPhoto(userId, photoDataUrl) {
  const { ext, buffer } = parseAndValidatePhotoDataUrl(photoDataUrl);
  const safeId = String(userId).replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `${safeId}.${ext}`;
  const fullPath = path.join(uploadsDir, filename);
  fs.writeFileSync(fullPath, buffer);
  return filename;
}

export function savePendingPhoto(uploadId, photoDataUrl) {
  const { ext, buffer } = parseAndValidatePhotoDataUrl(photoDataUrl);
  const safeId = String(uploadId).replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `${safeId}.${ext}`;
  const fullPath = path.join(pendingDir, filename);
  fs.writeFileSync(fullPath, buffer);
  return filename;
}

export function promotePendingPhotoToUser(pendingFilename, userId) {
  if (!pendingFilename) return null;
  const safePending = path.basename(pendingFilename);
  const srcPath = path.join(pendingDir, safePending);
  if (!srcPath.startsWith(pendingDir) || !fs.existsSync(srcPath)) {
    return null;
  }
  const ext = path.extname(safePending).replace('.', '') || 'jpg';
  const safeUserId = String(userId).replace(/[^a-zA-Z0-9_-]/g, '');
  const destFilename = `${safeUserId}.${ext}`;
  const destPath = path.join(uploadsDir, destFilename);
  fs.renameSync(srcPath, destPath);
  return destFilename;
}

export function deletePendingPhoto(pendingFilename) {
  try {
    if (!pendingFilename) return false;
    const safePending = path.basename(pendingFilename);
    const fullPath = path.join(pendingDir, safePending);
    if (fullPath.startsWith(pendingDir) && fs.existsSync(fullPath)) {
      fs.unlinkSync(fullPath);
      return true;
    }
  } catch {
    // ignore
  }
  return false;
}

export function resolvePhotoFullPath(filename) {
  if (!filename) return null;
  const safeName = path.basename(filename);
  const fullPath = path.join(uploadsDir, safeName);
  if (!fullPath.startsWith(uploadsDir)) return null;
  return fs.existsSync(fullPath) ? fullPath : null;
}

export function deleteStoredPhoto(filename) {
  try {
    const fullPath = resolvePhotoFullPath(filename);
    if (fullPath) {
      fs.unlinkSync(fullPath);
      return true;
    }
  } catch (err) {
    console.error('Failed to delete stored photo:', err);
  }
  return false;
}

export function saveVerificationPhoto(verificationId, photoDataUrl) {
  const { ext, buffer } = parseAndValidatePhotoDataUrl(photoDataUrl);
  const safeId = String(verificationId).replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `${safeId}.${ext}`;
  const fullPath = path.join(verificationsDir, filename);
  fs.writeFileSync(fullPath, buffer);
  return filename;
}

export function resolveVerificationPhotoFullPath(filename) {
  if (!filename) return null;
  const safeName = path.basename(filename);
  const fullPath = path.join(verificationsDir, safeName);
  if (!fullPath.startsWith(verificationsDir)) return null;
  return fs.existsSync(fullPath) ? fullPath : null;
}

export function promoteVerificationPhotoToUser(verificationFilename, userId) {
  const srcPath = resolveVerificationPhotoFullPath(verificationFilename);
  if (!srcPath) return null;
  const ext = path.extname(srcPath).replace('.', '') || 'jpg';
  const safeUserId = String(userId).replace(/[^a-zA-Z0-9_-]/g, '');
  const destFilename = `${safeUserId}.${ext}`;
  const destPath = path.join(uploadsDir, destFilename);
  fs.copyFileSync(srcPath, destPath);
  return destFilename;
}

export function deleteVerificationPhoto(filename) {
  try {
    const fullPath = resolveVerificationPhotoFullPath(filename);
    if (fullPath) {
      fs.unlinkSync(fullPath);
      return true;
    }
  } catch (err) {
    console.error('Failed to delete verification photo:', err);
  }
  return false;
}
