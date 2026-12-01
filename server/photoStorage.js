import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const uploadsDir = path.resolve(__dirname, '../data/uploads/users');

if (!fs.existsSync(uploadsDir)) {
  fs.mkdirSync(uploadsDir, { recursive: true });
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

/**
 * Validates a data-URI camera photograph, verifies magic bytes & size,
 * and saves it outside public web roots under data/uploads/users/.
 */
export function saveCapturedPhoto(userId, photoDataUrl) {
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

  const safeId = String(userId).replace(/[^a-zA-Z0-9_-]/g, '');
  const filename = `${safeId}.${ext}`;
  const fullPath = path.join(uploadsDir, filename);
  fs.writeFileSync(fullPath, buffer);
  return filename;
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
