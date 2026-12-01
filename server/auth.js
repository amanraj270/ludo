import crypto from 'node:crypto';
import { getAdminSession, revokeAdminSession, touchAdminSession } from './db.js';

const SECRET = process.env.LUDO_JWT_SECRET || 'ludo-royale-dev-secret-change-in-prod-2026';

export function hashPassword(password) {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `${salt}:${derived}`;
}

export function verifyPassword(password, storedHash) {
  const [salt, keyHex] = String(storedHash).split(':');
  if (!salt || !keyHex) return false;
  const derived = crypto.scryptSync(password, salt, 64);
  const keyBuf = Buffer.from(keyHex, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
}

function base64url(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

export function signToken(payload, ttlSeconds = 60 * 60 * 24 * 30) {
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64url(
    JSON.stringify({
      ...payload,
      exp: Math.floor(Date.now() / 1000) + ttlSeconds,
    })
  );
  const sig = crypto
    .createHmac('sha256', SECRET)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${header}.${body}.${sig}`;
}

export function verifyToken(token) {
  if (!token || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [header, body, sig] = parts;
  const expected = crypto
    .createHmac('sha256', SECRET)
    .update(`${header}.${body}`)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  const sigBuf = Buffer.from(sig);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }
  try {
    const decoded = JSON.parse(Buffer.from(body, 'base64url').toString('utf8'));
    if (decoded.exp && decoded.exp < Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}

export const ADMIN_NAME = 'AMAN';
export const ADMIN_USERNAME = (process.env.LUDO_ADMIN_USERNAME || 'aman').trim().toLowerCase();
export const ADMIN_EMAIL = (process.env.LUDO_ADMIN_EMAIL || 'aman@ludoroyale.local').trim().toLowerCase();
export const ADMIN_PASSCODE = process.env.LUDO_ADMIN_KEY || 'aman1234';
export const ADMIN_IDLE_TIMEOUT_MS = Number(process.env.LUDO_ADMIN_IDLE_MS) || 15 * 60 * 1000;

export function verifyAdminSessionToken(token) {
  if (!token) return { error: 'Admin authentication required', status: 401 };
  const decoded = verifyToken(token);
  if (!decoded) return { error: 'Invalid or expired admin token', status: 401 };
  if (decoded.role !== 'admin' || !decoded.sid) {
    return { error: 'Admin privileges required', status: 403 };
  }
  const session = getAdminSession(decoded.sid);
  if (!session || session.revoked) {
    return { error: 'Admin session has been logged out or revoked', status: 401 };
  }
  const now = Date.now();
  if (session.expiresAt < now) {
    revokeAdminSession(session.id);
    return { error: 'Admin session expired', status: 401 };
  }
  if (now - session.lastActiveAt > ADMIN_IDLE_TIMEOUT_MS) {
    revokeAdminSession(session.id);
    return { error: 'Admin session expired due to inactivity', status: 401 };
  }
  touchAdminSession(session.id);
  return { decoded, session };
}

export function authMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: 'Authentication required' });
  }
  const decoded = verifyToken(token);
  if (!decoded) {
    return res.status(401).json({ error: 'Invalid or expired session token' });
  }
  req.user = decoded;
  next();
}

export function adminMiddleware(req, res, next) {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const result = verifyAdminSessionToken(token);
  if (result.error) {
    return res.status(result.status).json({ error: result.error });
  }
  req.admin = result.decoded;
  req.adminSession = result.session;
  next();
}
