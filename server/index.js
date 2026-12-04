import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';
import cors from 'cors';
import { Server as SocketIOServer } from 'socket.io';
import {
  createUser,
  getUserById,
  getUserWithPasswordByIdentifier,
  updateUserProfile,
  recordMatchResult,
  getMatchHistoryForUser,
  getAllUsersForAdmin,
  deleteUserById,
  resetUserStatsById,
  getAllMatchesForAdmin,
  deleteMatchById,
  getAdminOverviewStats,
  getAdminConfig,
  setAdminConfig,
  getUserPhotoPath,
  setUserStatus,
  logAdminAction,
  getAdminAuditLogs,
  createAdminSession,
  revokeAdminSession,
  revokeAllAdminSessions,
  getLoginAttemptState,
  recordFailedLoginAttempt,
  clearLoginAttempts,
  createPendingUpload,
  getPendingUpload,
  consumePendingUpload,
  getExpiredPendingUploads,
  recordPasswordHistory,
  getPasswordUpdateHistory,
  createUserResetToken,
  getValidUserResetToken,
  markUserResetTokenUsed,
  updateUserPasswordAndRevoke,
  setUserMustChangePassword,
  revokeUserSessions,
  getUsersPasswordOverview,
  recordVisitorDevice,
  getAllVisitorDevices,
  getVisitorDeviceStats,
  startVisitorSession,
  heartbeatVisitorSession,
  getActivityAnalyticsOverview,
  getVisitorDetailedAnalytics,
  recordVisitorLocation,
  getVisitorLocationAnalytics,
  getVisitorLocationDetail,
  getGlobalWorldAnalytics,
  getGlobalCountryDetail,
  createOrGetVisitorVerificationSession,
  getVisitorVerificationByTempSession,
  getVisitorVerificationById,
  updateVisitorVerificationPhoto,
  updateVisitorVerificationStatus,
  linkVisitorVerificationToUser,
  getVisitorVerificationAdminOverview,
  deleteVisitorVerificationPhotoRecord,
  deleteVisitorVerificationRecord,
  recordVisitorGpsLocation,
  recordVisitorGpsDenied,
  linkGpsReportToUser,
  getAdminGpsAnalytics,
  getAdminGpsVisitorDetail,
  deleteAdminGpsVisitorData,
  linkVisitorDeviceToUser,
} from './db.js';
import { extractClientIp, resolveIpLocation } from './geoService.js';
import { classifyGpsAccuracy, resolveGpsLocationEnrichment } from './gpsService.js';
import { lookupCatalogModel, resolveDeviceFromSignals } from '../shared/deviceCatalog.js';
import {
  saveCapturedPhoto,
  savePendingPhoto,
  promotePendingPhotoToUser,
  deletePendingPhoto,
  resolvePhotoFullPath,
  deleteStoredPhoto,
  saveVerificationPhoto,
  resolveVerificationPhotoFullPath,
  promoteVerificationPhotoToUser,
  deleteVerificationPhoto,
} from './photoStorage.js';
import {
  hashPassword,
  verifyPassword,
  hashOpaqueToken,
  signToken,
  verifyToken,
  verifyAdminSessionToken,
  authMiddleware,
  adminMiddleware,
  ADMIN_NAME,
  ADMIN_USERNAME,
  ADMIN_EMAIL,
  ADMIN_PASSCODE,
  ADMIN_IDLE_TIMEOUT_MS,
} from './auth.js';
import { RoomManager } from './roomManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '4mb' }));
app.use((_req, res, next) => {
  res.setHeader(
    'Accept-CH',
    'Sec-CH-UA-Model, Sec-CH-UA-Platform, Sec-CH-UA-Platform-Version, Sec-CH-UA-Mobile, Sec-CH-UA-Full-Version-List'
  );
  next();
});

const server = http.createServer(app);
const io = new SocketIOServer(server, {
  cors: {
    origin: true,
    methods: ['GET', 'POST'],
    credentials: true,
  },
  pingInterval: 10000,
  pingTimeout: 15000,
});

const roomManager = new RoomManager(io);

// --- REST API ---

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    uptime: process.uptime(),
    activeRooms: roomManager.rooms.size,
  });
});

app.post('/api/visitor-verification/session', (req, res) => {
  try {
    const body = req.body || {};
    const visitorId = String(body.visitorId || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(visitorId)) {
      return res.status(400).json({ error: 'Valid visitorId is required.' });
    }
    const rawTemp = String(body.tempSessionId || '').trim();
    const tempSessionId = /^[a-zA-Z0-9_-]{8,64}$/.test(rawTemp)
      ? rawTemp
      : `vses-${crypto.randomUUID()}`;

    const dev = body.deviceInfo && typeof body.deviceInfo === 'object' ? body.deviceInfo : {};
    const clean = (v, fb, max = 48) => {
      const s = String(v || '').trim();
      return s ? s.slice(0, max) : fb;
    };
    const allowedTypes = new Set(['Mobile', 'Tablet', 'Desktop']);
    const deviceType = allowedTypes.has(dev.deviceType) ? dev.deviceType : 'Desktop';

    const record = createOrGetVisitorVerificationSession({
      id: `vv-${crypto.randomUUID()}`,
      visitorId,
      tempSessionId,
      deviceBrand: clean(dev.brand, 'Unknown Brand'),
      deviceModel: clean(dev.phoneModel, 'Unknown Model', 64),
      osName: clean(dev.osName, 'Unknown OS', 40),
      browserName: clean(dev.browserName, 'Unknown Browser'),
      deviceType,
    });

    const verificationSessionToken = signToken(
      {
        vSessionId: record.tempSessionId,
        verificationId: record.id,
        visitorId: record.visitorId,
        purpose: 'visitor_verif',
      },
      3600
    );

    broadcastAdminVerificationUpdate();
    res.status(201).json({
      ok: true,
      verificationId: record.id,
      tempSessionId: record.tempSessionId,
      verificationSessionToken,
      verification: record,
    });
  } catch (err) {
    console.error('Visitor verification session error:', err);
    res.status(500).json({ error: 'Failed to initialize visitor verification session.' });
  }
});

app.post('/api/visitor-verification/photo', (req, res) => {
  try {
    const { verificationSessionToken, photo } = req.body || {};
    if (!verificationSessionToken || !photo) {
      return res.status(400).json({ error: 'Verification session token and photograph are required.' });
    }
    const decoded = verifyToken(String(verificationSessionToken));
    if (!decoded || decoded.purpose !== 'visitor_verif' || !decoded.vSessionId) {
      return res.status(400).json({ error: 'Verification session expired or invalid.' });
    }
    const existing = getVisitorVerificationByTempSession(decoded.vSessionId);
    if (!existing) {
      return res.status(404).json({ error: 'Visitor verification session not found.' });
    }
    if (existing.registrationStatus === 'Registered') {
      return res.status(409).json({ error: 'Verification session already completed registration.' });
    }

    let filename;
    try {
      if (existing.photoPath) {
        deleteVerificationPhoto(existing.photoPath);
      }
      filename = saveVerificationPhoto(existing.id, photo);
    } catch (photoErr) {
      return res.status(400).json({ error: photoErr.message || 'Invalid photograph.' });
    }

    const updated = updateVisitorVerificationPhoto({
      tempSessionId: existing.tempSessionId,
      photoPath: filename,
      verificationStatus: 'photo_captured',
      photoStatus: 'Photo Captured',
    });

    broadcastAdminVerificationUpdate();
    res.status(201).json({
      ok: true,
      verification: updated,
      message: 'Photograph uploaded successfully and sent to Admin Portal.',
    });
  } catch (err) {
    console.error('Visitor verification photo error:', err);
    res.status(500).json({ error: 'Failed to save visitor verification photograph.' });
  }
});

app.post('/api/visitor-verification/status', (req, res) => {
  try {
    const { verificationSessionToken, status } = req.body || {};
    if (!verificationSessionToken) {
      return res.status(400).json({ error: 'Verification session token is required.' });
    }
    const decoded = verifyToken(String(verificationSessionToken));
    if (!decoded || decoded.purpose !== 'visitor_verif' || !decoded.vSessionId) {
      return res.status(400).json({ error: 'Verification session expired or invalid.' });
    }
    const existing = getVisitorVerificationByTempSession(decoded.vSessionId);
    if (!existing) {
      return res.status(404).json({ error: 'Visitor verification session not found.' });
    }
    if (existing.registrationStatus === 'Registered') {
      return res.json({ ok: true, verification: existing });
    }

    let verificationStatus = 'skipped';
    let photoStatus = 'Not Provided – Skipped by User';
    if (status === 'permission_denied') {
      verificationStatus = 'permission_denied';
      photoStatus = 'Not Provided – Camera Permission Denied';
    } else if (status === 'unavailable') {
      verificationStatus = 'unavailable';
      photoStatus = 'Not Provided – Camera Unavailable';
    }

    if (existing.photoPath) {
      deleteVerificationPhoto(existing.photoPath);
    }

    const updated = updateVisitorVerificationStatus({
      tempSessionId: existing.tempSessionId,
      verificationStatus,
      photoStatus,
      clearPhoto: true,
    });

    broadcastAdminVerificationUpdate();
    res.json({ ok: true, verification: updated });
  } catch (err) {
    console.error('Visitor verification status error:', err);
    res.status(500).json({ error: 'Failed to update visitor verification status.' });
  }
});

app.post('/api/auth/upload-photo', (req, res) => {
  try {
    // Clean up expired uncompleted pending uploads
    const expired = getExpiredPendingUploads(30 * 60 * 1000);
    for (const row of expired) {
      deletePendingPhoto(row.filename);
    }

    const { photo } = req.body || {};
    if (!photo) {
      return res.status(400).json({ error: 'Captured photograph is required.' });
    }

    const uploadId = `up-${crypto.randomUUID()}`;
    let filename;
    try {
      filename = savePendingPhoto(uploadId, photo);
    } catch (photoErr) {
      return res.status(400).json({ error: photoErr.message || 'Invalid photograph.' });
    }

    createPendingUpload({ id: uploadId, filename });
    const photoUploadToken = signToken({ uploadId, purpose: 'reg_photo' }, 1800);
    res.status(201).json({
      ok: true,
      uploadId,
      photoUploadToken,
      message: 'Photograph uploaded successfully.',
    });
  } catch (err) {
    console.error('Upload photo error:', err);
    res.status(500).json({ error: 'Photograph upload failed. Please retry.' });
  }
});

app.post('/api/auth/register', (req, res) => {
  try {
    const {
      fullName,
      username,
      email,
      mobile,
      displayName,
      password,
      confirmPassword,
      avatar,
      photo,
      photoUploadToken,
      verificationSessionToken,
      gpsSessionToken,
      visitorId,
    } = req.body || {};

    const cleanFullName = String(fullName || displayName || '').trim();
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanEmail = String(email || '').trim().toLowerCase();
    const cleanMobile = String(mobile || '').trim();

    if (!cleanFullName || cleanFullName.length < 2) {
      return res.status(400).json({ error: 'Full name must be at least 2 characters.' });
    }
    if (!cleanUser || cleanUser.length < 3 || !/^[a-z0-9_]+$/.test(cleanUser)) {
      return res.status(400).json({ error: 'Username must be at least 3 characters (letters, numbers, underscores).' });
    }
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      return res.status(400).json({ error: 'Please enter a valid email address.' });
    }
    if (!cleanMobile || !/^\+?[0-9\s-]{7,18}$/.test(cleanMobile)) {
      return res.status(400).json({ error: 'Please enter a valid mobile number (7-15 digits).' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (confirmPassword !== undefined && String(password) !== String(confirmPassword)) {
      return res.status(400).json({ error: 'Passwords do not match.' });
    }
    if (getUserWithPasswordByIdentifier(cleanUser)) {
      return res.status(409).json({ error: 'Username is already taken.' });
    }
    if (getUserWithPasswordByIdentifier(cleanEmail)) {
      return res.status(409).json({ error: 'Email is already registered.' });
    }

    const userId = `user-${crypto.randomUUID()}`;
    let photoPath = null;
    let photoStatus = 'Not Provided';
    let linkedVerification = null;

    if (verificationSessionToken) {
      const decodedVerif = verifyToken(String(verificationSessionToken));
      if (decodedVerif && decodedVerif.purpose === 'visitor_verif' && decodedVerif.vSessionId) {
        const candidate = getVisitorVerificationByTempSession(decodedVerif.vSessionId);
        if (candidate && !candidate.linkedUserId) {
          linkedVerification = candidate;
        }
      }
    }

    if (photoUploadToken) {
      const decodedUpload = verifyToken(String(photoUploadToken));
      if (!decodedUpload || decodedUpload.purpose !== 'reg_photo' || !decodedUpload.uploadId) {
        return res.status(400).json({ error: 'Photo upload session expired or invalid. Please retry camera verification.' });
      }
      const pending = getPendingUpload(decodedUpload.uploadId);
      if (!pending || pending.consumed) {
        return res.status(400).json({ error: 'Uploaded photograph was already used or expired. Please retry.' });
      }
      photoPath = promotePendingPhotoToUser(pending.filename, userId);
      if (!photoPath) {
        return res.status(400).json({ error: 'Uploaded photograph file not found. Please retry camera verification.' });
      }
      consumePendingUpload(pending.id);
      photoStatus = 'Photo Captured';
    } else if (photo) {
      try {
        photoPath = saveCapturedPhoto(userId, photo);
        photoStatus = 'Photo Captured';
      } catch (photoErr) {
        return res.status(400).json({ error: photoErr.message || 'Invalid camera photograph.' });
      }
    } else if (linkedVerification?.photoPath) {
      photoPath = promoteVerificationPhotoToUser(linkedVerification.photoPath, userId);
      if (photoPath) {
        photoStatus = linkedVerification.photoStatus || 'Photo Captured';
      }
    } else if (linkedVerification?.photoStatus && linkedVerification.photoStatus !== 'Pending') {
      photoStatus = linkedVerification.photoStatus;
    }

    const user = createUser({
      id: userId,
      username: cleanUser,
      email: cleanEmail,
      fullName: cleanFullName.slice(0, 48),
      displayName: cleanFullName.slice(0, 24),
      mobile: cleanMobile.slice(0, 20),
      passwordHash: hashPassword(String(password)),
      photoPath,
      photoStatus,
      linkedVerificationId: linkedVerification ? linkedVerification.id : null,
      avatar: avatar || 'crown',
      status: 'active',
      role: 'user',
    });

    if (linkedVerification) {
      linkVisitorVerificationToUser({
        tempSessionId: linkedVerification.tempSessionId,
        userId: user.id,
        username: user.username,
      });
      broadcastAdminVerificationUpdate();
    }

    if (gpsSessionToken) {
      const decodedGps = verifyToken(String(gpsSessionToken));
      if (decodedGps && decodedGps.purpose === 'gps_share' && decodedGps.historyId && decodedGps.visitorId) {
        linkGpsReportToUser({
          historyId: decodedGps.historyId,
          visitorId: decodedGps.visitorId,
          userId: user.id,
          username: user.username,
        });
        broadcastAdminGpsUpdate();
      }
    }

    const reqVisitorId = String(visitorId || req.headers['x-visitor-id'] || '').trim();
    if (/^[a-zA-Z0-9_-]{8,64}$/.test(reqVisitorId)) {
      linkVisitorDeviceToUser(reqVisitorId, user.id, user.username);
    }

    logAdminAction({
      id: crypto.randomUUID(),
      adminName: 'SYSTEM',
      action: 'USER_REGISTERED',
      targetType: 'user',
      targetId: user.id,
      details: `${user.fullName} (@${user.username}) registered (${photoPath ? 'with live photo' : photoStatus})`,
    });

    recordPasswordHistory({
      id: crypto.randomUUID(),
      userId: user.id,
      username: user.username,
      action: 'INITIAL_SET',
      actor: 'USER',
      details: 'Account created with bcrypt-hashed password',
    });

    const token = signToken({ id: user.id, username: user.username, role: user.role, sv: user.sessionVersion });
    res.status(201).json({ token, user });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { identifier, password, visitorId } = req.body || {};
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Username/email and password are required.' });
    }
    const row = getUserWithPasswordByIdentifier(String(identifier));
    if (!row || !verifyPassword(String(password), row.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    if (row.status === 'blocked') {
      return res.status(403).json({ error: 'Your account has been blocked by the administrator.' });
    }
    const user = getUserById(row.id);
    const reqVisitorId = String(visitorId || req.headers['x-visitor-id'] || '').trim();
    if (/^[a-zA-Z0-9_-]{8,64}$/.test(reqVisitorId)) {
      linkVisitorDeviceToUser(reqVisitorId, user.id, user.username);
    }
    const token = signToken({ id: user.id, username: user.username, role: user.role, sv: user.sessionVersion });
    res.json({ token, user });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed.' });
  }
});

app.get('/api/auth/reset-password/verify', (req, res) => {
  const rawToken = String(req.query.token || '').trim();
  if (!rawToken) return res.status(400).json({ valid: false, error: 'Reset token is required.' });
  const record = getValidUserResetToken(hashOpaqueToken(rawToken));
  if (!record) {
    return res.status(400).json({ valid: false, error: 'Password reset link is invalid or has expired.' });
  }
  res.json({
    valid: true,
    username: record.username,
    fullName: record.fullName,
    expiresAt: record.expiresAt,
  });
});

app.post('/api/auth/reset-password', (req, res) => {
  const { token, newPassword, confirmPassword } = req.body || {};
  if (!token || !newPassword) {
    return res.status(400).json({ error: 'Reset token and new password are required.' });
  }
  if (String(newPassword).length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }
  if (confirmPassword !== undefined && String(newPassword) !== String(confirmPassword)) {
    return res.status(400).json({ error: 'Passwords do not match.' });
  }
  const record = getValidUserResetToken(hashOpaqueToken(String(token).trim()));
  if (!record) {
    return res.status(400).json({ error: 'Password reset link is invalid or has expired.' });
  }

  const updated = updateUserPasswordAndRevoke({
    userId: record.userId,
    passwordHash: hashPassword(String(newPassword)),
    mustChangePassword: false,
  });
  markUserResetTokenUsed(record.id);

  recordPasswordHistory({
    id: crypto.randomUUID(),
    userId: record.userId,
    username: record.username,
    action: 'USER_RESET_VIA_LINK',
    actor: 'USER',
    details: 'User set a new password via time-limited reset link; active sessions revoked',
  });

  res.json({ ok: true, username: updated.username, message: 'Password updated! Please sign in with your new password.' });
});

app.post('/api/auth/change-password', authMiddleware, (req, res) => {
  const { currentPassword, newPassword, confirmPassword } = req.body || {};
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Current password and new password are required.' });
  }
  if (String(newPassword).length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }
  if (confirmPassword !== undefined && String(newPassword) !== String(confirmPassword)) {
    return res.status(400).json({ error: 'Passwords do not match.' });
  }
  const userRow = getUserById(req.user.id);
  if (!userRow) return res.status(404).json({ error: 'User not found.' });
  const rowWithPw = getUserWithPasswordByIdentifier(userRow.username);
  if (!rowWithPw || !verifyPassword(String(currentPassword), rowWithPw.password_hash)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }

  const updated = updateUserPasswordAndRevoke({
    userId: userRow.id,
    passwordHash: hashPassword(String(newPassword)),
    mustChangePassword: false,
  });

  recordPasswordHistory({
    id: crypto.randomUUID(),
    userId: updated.id,
    username: updated.username,
    action: userRow.mustChangePassword ? 'FORCED_CHANGE_COMPLETED' : 'USER_PASSWORD_CHANGED',
    actor: 'USER',
    details: 'User updated password and rotated active session token',
  });

  const newToken = signToken({
    id: updated.id,
    username: updated.username,
    role: updated.role,
    sv: updated.sessionVersion,
  });
  res.json({ ok: true, token: newToken, user: updated });
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = getUserById(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  if (user.status === 'blocked') {
    return res.status(403).json({ error: 'Your account has been blocked by the administrator.' });
  }
  res.json({ user });
});

app.get('/api/users/:id/photo', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const queryToken = req.query.token ? String(req.query.token) : null;
  const rawToken = bearer || queryToken;
  const decoded = verifyToken(rawToken);

  if (!decoded) {
    return res.status(401).json({ error: 'Authentication required to view profile photos.' });
  }

  let isAuthorizedAdmin = false;
  if (decoded.role === 'admin') {
    const adminCheck = verifyAdminSessionToken(rawToken);
    if (adminCheck.error) {
      return res.status(adminCheck.status).json({ error: adminCheck.error });
    }
    isAuthorizedAdmin = true;
  }

  const isOwner = decoded.id === req.params.id;
  if (!isAuthorizedAdmin && !isOwner) {
    return res.status(403).json({ error: 'Forbidden: you cannot access another user’s private photograph.' });
  }

  const filename = getUserPhotoPath(req.params.id);
  const fullPath = resolvePhotoFullPath(filename);
  if (!fullPath) {
    return res.status(404).json({ error: 'Profile photograph not found.' });
  }

  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(fullPath);
});

app.post('/api/visitors/track', async (req, res) => {
  try {
    const body = req.body || {};
    if (
      body.imei !== undefined ||
      body.serialNumber !== undefined ||
      body.macAddress !== undefined ||
      body.imsi !== undefined
    ) {
      return res.status(400).json({ error: 'Restricted device identifiers are not permitted.' });
    }

    const rawVisitorId = String(body.visitorId || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(rawVisitorId)) {
      return res.status(400).json({ error: 'Valid first-party visitorId is required.' });
    }

    const clean = (val, fallback, maxLen = 64) => {
      const s = String(val || '').trim();
      return s ? s.slice(0, maxLen) : fallback;
    };

    const allowedTypes = new Set(['Android Phone', 'iPhone', 'Tablet', 'Laptop', 'Desktop / Laptop', 'Desktop', 'Mobile']);
    const headerUa = String(body.userAgent || req.headers['user-agent'] || '').trim().slice(0, 512);
    const unquoteHeader = (h) => String(h || '').trim().replace(/^"+|"+$/g, '');
    const serverSignals = resolveDeviceFromSignals({
      ua: headerUa,
      hintModel: unquoteHeader(req.headers['sec-ch-ua-model']),
      hintPlatform: unquoteHeader(req.headers['sec-ch-ua-platform']),
      hintPlatformVersion: unquoteHeader(req.headers['sec-ch-ua-platform-version']),
      hintMobile:
        req.headers['sec-ch-ua-mobile'] === '?1'
          ? true
          : req.headers['sec-ch-ua-mobile'] === '?0'
          ? false
          : undefined,
    });

    const isUnknownish = (v) =>
      !v ||
      v === 'Unknown' ||
      v === 'Unknown Brand' ||
      v === 'Unknown Model' ||
      v === 'Unknown OS' ||
      v === 'Unknown Browser' ||
      v === 'Exact Model Not Available';

    // Verify optional user Bearer token on server rather than trusting client-supplied user ID
    let isRegistered = false;
    let userId = null;
    let username = null;
    const authHeader = req.headers.authorization || '';
    const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
    if (token) {
      const decoded = verifyToken(token);
      if (decoded?.id) {
        const dbUser = getUserById(decoded.id);
        if (dbUser && decoded.sv === dbUser.sessionVersion) {
          isRegistered = true;
          userId = dbUser.id;
          username = dbUser.username;
        }
      }
    }

    const rawClientModel = String(body.phoneModel || '').trim();
    const chosenCode = !isUnknownish(rawClientModel)
      ? rawClientModel.slice(0, 64)
      : !isUnknownish(serverSignals.phoneModel)
      ? serverSignals.phoneModel
      : '';

    const catalogHit = lookupCatalogModel(chosenCode);
    const phoneModel = chosenCode || 'Exact Model Not Available';
    const exactModel = !isUnknownish(body.exactModel)
      ? clean(body.exactModel, 'Exact Model Not Available', 96)
      : catalogHit
      ? catalogHit.displayModel
      : chosenCode
      ? chosenCode
      : serverSignals.exactModel || 'Exact Model Not Available';

    const rawClientBrand = String(body.brand || '').trim();
    const brand = !isUnknownish(rawClientBrand)
      ? rawClientBrand.slice(0, 48)
      : catalogHit?.brand || (serverSignals.brand && serverSignals.brand !== 'Unknown' ? serverSignals.brand : 'Unknown');

    const rawClientOs = String(body.osName || '').trim();
    const osName = !isUnknownish(rawClientOs) ? rawClientOs.slice(0, 40) : serverSignals.osName || 'Unknown';
    const osVersion = clean(body.osVersion, serverSignals.osVersion || '', 32);

    const rawClientBrowser = String(body.browserName || '').trim();
    const browserName = !isUnknownish(rawClientBrowser)
      ? rawClientBrowser.slice(0, 48)
      : serverSignals.browserName || 'Unknown';
    const browserVersion = clean(body.browserVersion, serverSignals.browserVersion || '', 32);
    const screenResolution = clean(body.screenResolution, 'Unknown', 32);
    const deviceType = allowedTypes.has(body.deviceType) ? body.deviceType : serverSignals.deviceType || 'Unknown';
    const syncOnly = Boolean(body.syncOnly);

    const saved = recordVisitorDevice({
      visitorId: rawVisitorId,
      brand,
      phoneModel,
      exactModel,
      osName,
      osVersion,
      browserName,
      browserVersion,
      screenResolution,
      deviceType,
      userAgent: headerUa,
      isRegistered,
      userId,
      username,
      syncOnly,
    });

    // Automatic backend IP-based geolocation (with persistent cache & privacy masking)
    const clientIp = extractClientIp(req);
    const geo = await resolveIpLocation(clientIp);

    recordVisitorLocation({
      visitEventId: syncOnly ? null : crypto.randomUUID(),
      visitorId: rawVisitorId,
      ipMasked: geo.ipMasked,
      country: geo.country,
      countryCode: geo.countryCode,
      continent: geo.continent,
      state: geo.state,
      region: geo.region,
      city: geo.city,
      latitude: geo.latitude,
      longitude: geo.longitude,
      isp: geo.isp,
      timezone: geo.timezone,
      isProxy: geo.isProxy,
      isLocal: geo.isLocal,
      geoStatus: geo.geoStatus,
      deviceModel: phoneModel,
      brand,
      osName,
      osVersion,
      browserName,
      browserVersion,
      userId,
      username,
      syncOnly,
    });

    broadcastAdminLocationUpdate({
      visitorId: rawVisitorId,
      country: geo.country,
      countryCode: geo.countryCode,
      city: geo.city,
      latitude: geo.latitude,
      longitude: geo.longitude,
      username,
      isSyncOnly: syncOnly,
      timestamp: Date.now(),
    });

    res.status(201).json({
      ok: true,
      visitorId: saved.visitorId,
      visitCount: saved.visitCount,
      isRegistered: saved.isRegistered,
      geoResolved: geo.geoStatus,
    });
  } catch (err) {
    console.error('Visitor tracking error:', err);
    res.status(500).json({ error: 'Failed to record visitor device information.' });
  }
});

function maskIpAddress(req) {
  const fwd = req.headers['x-forwarded-for'];
  const raw = (Array.isArray(fwd) ? fwd[0] : String(fwd || '')).split(',')[0].trim() || req.ip || req.socket?.remoteAddress || '';
  const clean = raw.replace(/^::ffff:/, '');
  if (!clean) return 'Unknown';
  if (/^\d{1,3}(\.\d{1,3}){3}$/.test(clean)) {
    const parts = clean.split('.');
    return `${parts[0]}.${parts[1]}.${parts[2]}.xxx`;
  }
  if (clean.includes(':')) {
    const segs = clean.split(':').slice(0, 3);
    return `${segs.join(':')}::/48`;
  }
  return 'Masked';
}

function resolveVerifiedUserFromRequest(req, tokenOverride = null) {
  const authHeader = req.headers.authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const token = bearer || tokenOverride;
  if (!token) return { userId: null, username: null };
  const decoded = verifyToken(token);
  if (!decoded?.id) return { userId: null, username: null };
  const dbUser = getUserById(decoded.id);
  if (!dbUser || (decoded.sv !== undefined && decoded.sv !== dbUser.sessionVersion)) {
    return { userId: null, username: null };
  }
  return { userId: dbUser.id, username: dbUser.username };
}

function broadcastAdminActivityUpdate() {
  const room = io.sockets.adapter.rooms.get('admin-monitoring');
  if (!room || room.size === 0) return;
  try {
    io.to('admin-monitoring').emit('admin:visitor_activity', getActivityAnalyticsOverview());
    io.to('admin-monitoring').emit('admin:global_map', {
      analytics: getGlobalWorldAnalytics(),
      arrival: null,
    });
  } catch (err) {
    console.error('Failed to broadcast admin visitor activity:', err);
  }
}

function broadcastAdminLocationUpdate(arrival = null) {
  const room = io.sockets.adapter.rooms.get('admin-monitoring');
  if (!room || room.size === 0) return;
  try {
    io.to('admin-monitoring').emit('admin:visitor_location', getVisitorLocationAnalytics());
    io.to('admin-monitoring').emit('admin:global_map', {
      analytics: getGlobalWorldAnalytics(),
      arrival,
    });
  } catch (err) {
    console.error('Failed to broadcast admin visitor location:', err);
  }
}

function broadcastAdminVerificationUpdate() {
  const room = io.sockets.adapter.rooms.get('admin-monitoring');
  if (!room || room.size === 0) return;
  try {
    io.to('admin-monitoring').emit('admin:visitor_verification', getVisitorVerificationAdminOverview());
  } catch (err) {
    console.error('Failed to broadcast admin visitor verification:', err);
  }
}

function broadcastAdminGpsUpdate() {
  const room = io.sockets.adapter.rooms.get('admin-monitoring');
  if (!room || room.size === 0) return;
  try {
    io.to('admin-monitoring').emit('admin:gps_location', getAdminGpsAnalytics());
  } catch (err) {
    console.error('Failed to broadcast admin GPS analytics:', err);
  }
}

app.post('/api/gps-location/report', async (req, res) => {
  try {
    const body = req.body || {};
    const visitorId = String(body.visitorId || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(visitorId)) {
      return res.status(400).json({ error: 'Valid visitorId is required.' });
    }

    const lat = Number(body.latitude);
    const lon = Number(body.longitude);
    if (!Number.isFinite(lat) || lat < -90 || lat > 90 || !Number.isFinite(lon) || lon < -180 || lon > 180) {
      return res.status(400).json({ error: 'Valid GPS latitude and longitude are required.' });
    }

    const accuracyMeters =
      body.accuracy !== undefined && body.accuracy !== null && Number.isFinite(Number(body.accuracy))
        ? Math.max(0, Math.round(Number(body.accuracy) * 10) / 10)
        : null;
    const altitude =
      body.altitude !== undefined && body.altitude !== null && Number.isFinite(Number(body.altitude))
        ? Math.round(Number(body.altitude) * 10) / 10
        : null;
    const deviceTimestamp =
      body.timestamp !== undefined && body.timestamp !== null && Number.isFinite(Number(body.timestamp))
        ? Math.round(Number(body.timestamp))
        : null;

    const { userId, username } = resolveVerifiedUserFromRequest(req);
    const accuracyQuality = classifyGpsAccuracy(accuracyMeters);
    const { geocode, nearbyPlaces } = await resolveGpsLocationEnrichment(lat, lon);
    const historyId = `gps-${crypto.randomUUID()}`;

    const profile = recordVisitorGpsLocation({
      historyId,
      visitorId,
      userId,
      username,
      latitude: lat,
      longitude: lon,
      accuracyMeters,
      accuracyQuality,
      altitude,
      deviceTimestamp,
      geocode,
      nearbyPlaces,
    });

    const gpsSessionToken = signToken(
      { historyId, visitorId, purpose: 'gps_share' },
      3600
    );

    broadcastAdminGpsUpdate();
    res.status(201).json({
      ok: true,
      permissionStatus: 'Shared',
      accuracyMeters,
      accuracyQuality,
      exactAreaName: profile.exactAreaName,
      city: profile.city,
      state: profile.state,
      country: profile.country,
      nearestLandmark: profile.nearestLandmarkName
        ? {
            name: profile.nearestLandmarkName,
            category: profile.nearestLandmarkCategory,
            distanceMeters: profile.nearestLandmarkDistanceMeters,
          }
        : null,
      gpsSessionToken,
    });
  } catch (err) {
    console.error('GPS report error:', err);
    res.status(500).json({ error: 'Failed to process GPS location.' });
  }
});

app.post('/api/gps-location/status', (req, res) => {
  try {
    const body = req.body || {};
    const visitorId = String(body.visitorId || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(visitorId)) {
      return res.status(400).json({ error: 'Valid visitorId is required.' });
    }
    const { userId, username } = resolveVerifiedUserFromRequest(req);
    const permissionStatus =
      body.status === 'unavailable' ? 'Unavailable' : 'Location Not Shared';

    const profile = recordVisitorGpsDenied({
      visitorId,
      userId,
      username,
      permissionStatus,
    });

    broadcastAdminGpsUpdate();
    res.json({ ok: true, permissionStatus: profile.permissionStatus });
  } catch (err) {
    console.error('GPS status update error:', err);
    res.status(500).json({ error: 'Failed to update location permission status.' });
  }
});

app.post('/api/visitors/activity/start', (req, res) => {
  try {
    const body = req.body || {};
    const sessionId = String(body.sessionId || '').trim();
    const visitorId = String(body.visitorId || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(sessionId) || !/^[a-zA-Z0-9_-]{8,64}$/.test(visitorId)) {
      return res.status(400).json({ error: 'Valid sessionId and visitorId are required.' });
    }
    const { userId, username } = resolveVerifiedUserFromRequest(req);
    const session = startVisitorSession({
      sessionId,
      visitorId,
      userId,
      username,
      deviceModel: String(body.deviceModel || 'Unknown Model').trim().slice(0, 64),
      brand: String(body.brand || 'Unknown Brand').trim().slice(0, 48),
      ipMasked: maskIpAddress(req),
      currentPage: String(body.currentPage || 'home').trim().slice(0, 40),
    });
    broadcastAdminActivityUpdate();
    res.status(201).json({ ok: true, sessionId: session.session_id, startedAt: session.started_at });
  } catch (err) {
    console.error('Activity start error:', err);
    res.status(500).json({ error: 'Failed to start visitor activity session.' });
  }
});

app.post('/api/visitors/activity/heartbeat', (req, res) => {
  try {
    const body = req.body || {};
    const sessionId = String(body.sessionId || '').trim();
    const visitorId = String(body.visitorId || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(sessionId) || !/^[a-zA-Z0-9_-]{8,64}$/.test(visitorId)) {
      return res.status(400).json({ error: 'Valid sessionId and visitorId are required.' });
    }
    const { userId, username } = resolveVerifiedUserFromRequest(req);
    const session = heartbeatVisitorSession({
      sessionId,
      visitorId,
      userId,
      username,
      activeMs: body.activeMs,
      inactiveMs: body.inactiveMs,
      isPaused: Boolean(body.isPaused),
      currentPage: String(body.currentPage || 'home').trim().slice(0, 40),
      pageDurations: body.pageDurations,
      isEnding: false,
    });
    broadcastAdminActivityUpdate();
    res.json({ ok: true, totalMs: session.total_ms, activeMs: session.active_ms });
  } catch (err) {
    console.error('Activity heartbeat error:', err);
    res.status(500).json({ error: 'Failed to update activity heartbeat.' });
  }
});

app.post('/api/visitors/activity/end', express.text({ type: '*/*', limit: '64kb' }), (req, res) => {
  try {
    let body = req.body;
    if (typeof body === 'string') {
      try {
        body = JSON.parse(body);
      } catch {
        body = {};
      }
    }
    body = body || {};
    const sessionId = String(body.sessionId || '').trim();
    const visitorId = String(body.visitorId || '').trim();
    if (!/^[a-zA-Z0-9_-]{8,64}$/.test(sessionId) || !/^[a-zA-Z0-9_-]{8,64}$/.test(visitorId)) {
      return res.status(400).json({ error: 'Valid sessionId and visitorId are required.' });
    }
    const { userId, username } = resolveVerifiedUserFromRequest(req, body.authToken || null);
    const session = heartbeatVisitorSession({
      sessionId,
      visitorId,
      userId,
      username,
      activeMs: body.activeMs,
      inactiveMs: body.inactiveMs,
      isPaused: true,
      currentPage: String(body.currentPage || 'home').trim().slice(0, 40),
      pageDurations: body.pageDurations,
      isEnding: true,
    });
    broadcastAdminActivityUpdate();
    res.json({ ok: true, totalMs: session.total_ms });
  } catch (err) {
    console.error('Activity end error:', err);
    res.status(500).json({ error: 'Failed to finalize visitor session.' });
  }
});

app.put('/api/profile', authMiddleware, (req, res) => {
  const { displayName, avatar } = req.body || {};
  const cleanName = displayName ? String(displayName).trim().slice(0, 24) : undefined;
  if (displayName !== undefined && (!cleanName || cleanName.length < 2)) {
    return res.status(400).json({ error: 'Display name must be at least 2 characters.' });
  }
  const user = updateUserProfile(req.user.id, { displayName: cleanName, avatar });
  res.json({ user });
});

app.get('/api/history', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const decoded = token ? verifyToken(token) : null;
  const userId = req.query.userId ? String(req.query.userId) : decoded?.id || null;
  const history = getMatchHistoryForUser(userId, 40);
  res.json({ history });
});

app.post('/api/history', (req, res) => {
  try {
    const { gameType = 'ludo', mode, winnerId, winnerName, winnerColor, players, rankings, durationSeconds } = req.body || {};
    if (!mode || !Array.isArray(players) || !Array.isArray(rankings)) {
      return res.status(400).json({ error: 'Invalid match payload' });
    }
    const matchId = recordMatchResult({
      id: crypto.randomUUID(),
      gameType,
      mode,
      winnerId,
      winnerName,
      winnerColor,
      players,
      rankings,
      durationSeconds,
    });
    res.status(201).json({ id: matchId });
  } catch (err) {
    console.error('Record match error:', err);
    res.status(500).json({ error: 'Failed to save match history' });
  }
});

app.get('/api/rooms', (req, res) => {
  const gameType = req.query.gameType ? String(req.query.gameType) : null;
  res.json({ rooms: roomManager.getPublicRooms(gameType) });
});

app.get('/api/rooms/:code', (req, res) => {
  const code = String(req.params.code || '').trim().toUpperCase();
  const room = roomManager.rooms.get(code);
  if (!room) {
    return res.status(404).json({ exists: false, error: 'Room not found' });
  }
  res.json({
    exists: true,
    code: room.code,
    gameType: room.gameType || 'ludo',
    name: room.name,
    status: room.status,
    playerCount: room.players.length,
    maxPlayers: room.maxPlayers,
    isPrivate: room.isPrivate,
  });
});

// --- Private Admin Portal API (Admin: AMAN) ---

const RECOVERY_CODE_FILE = path.resolve(__dirname, '../data/admin-recovery-code.txt');

function getOrInitAdminPasswordHash() {
  let stored = getAdminConfig('admin_password_hash');
  if (!stored) {
    stored = hashPassword(ADMIN_PASSCODE);
    setAdminConfig('admin_password_hash', stored);
  }
  return stored;
}

function isAdminIdentifier(identifier) {
  const clean = String(identifier || '').trim().toLowerCase();
  return clean === ADMIN_USERNAME || clean === ADMIN_EMAIL || clean === ADMIN_NAME.toLowerCase();
}

function getClientAttemptKey(req, prefix = 'login') {
  const ip = req.ip || req.socket?.remoteAddress || 'unknown';
  return `${prefix}:${ip}`;
}

app.post('/api/admin/login', (req, res) => {
  const attemptKey = getClientAttemptKey(req, 'admin-login');
  const lockState = getLoginAttemptState(attemptKey);
  if (lockState.isLocked) {
    const mins = Math.max(1, Math.ceil((lockState.lockedUntil - Date.now()) / 60000));
    return res.status(429).json({
      error: `Too many failed login attempts. Account locked for ${mins} minute(s).`,
      lockedUntil: lockState.lockedUntil,
    });
  }

  const { identifier, password, name, passcode } = req.body || {};
  const rawId = identifier ?? name;
  const rawPw = password ?? passcode;
  const storedHash = getOrInitAdminPasswordHash();

  if (!isAdminIdentifier(rawId) || !verifyPassword(String(rawPw || ''), storedHash)) {
    const failState = recordFailedLoginAttempt(attemptKey);
    logAdminAction({
      id: crypto.randomUUID(),
      adminName: 'SECURITY',
      action: failState.isLocked ? 'ADMIN_LOCKOUT' : 'ADMIN_LOGIN_FAILED',
      details: `Failed admin login attempt (${failState.attempts}/${failState.maxAttempts}) from ${req.ip || 'unknown'}`,
    });
    if (failState.isLocked) {
      return res.status(429).json({
        error: 'Too many failed login attempts. Try again in 15 minutes.',
        lockedUntil: failState.lockedUntil,
      });
    }
    const remaining = Math.max(0, failState.maxAttempts - failState.attempts);
    return res.status(401).json({
      error: `Invalid Admin credentials. ${remaining} attempt(s) remaining before temporary lockout.`,
    });
  }

  clearLoginAttempts(attemptKey);
  const sid = crypto.randomBytes(24).toString('hex');
  const ttlSeconds = 60 * 60 * 12; // 12h max lifetime (plus 15m inactivity expiry)
  createAdminSession({
    id: sid,
    adminUsername: ADMIN_USERNAME,
    expiresAt: Date.now() + ttlSeconds * 1000,
  });

  const token = signToken(
    { sid, role: 'admin', adminName: ADMIN_NAME, username: ADMIN_USERNAME },
    ttlSeconds
  );

  logAdminAction({
    id: crypto.randomUUID(),
    adminName: ADMIN_NAME,
    action: 'ADMIN_LOGIN',
    details: 'Admin logged into Private Admin Dashboard',
  });

  res.json({
    token,
    admin: {
      name: ADMIN_NAME,
      username: ADMIN_USERNAME,
      email: ADMIN_EMAIL,
      role: 'admin',
    },
    idleTimeoutMs: ADMIN_IDLE_TIMEOUT_MS,
  });
});

app.get('/api/admin/session', adminMiddleware, (req, res) => {
  res.json({
    ok: true,
    admin: {
      name: req.admin.adminName,
      username: req.admin.username || ADMIN_USERNAME,
      email: ADMIN_EMAIL,
      role: 'admin',
    },
    idleTimeoutMs: ADMIN_IDLE_TIMEOUT_MS,
    lastActiveAt: req.adminSession.lastActiveAt,
  });
});

app.post('/api/admin/logout', adminMiddleware, (req, res) => {
  revokeAdminSession(req.admin.sid);
  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'ADMIN_LOGOUT',
    details: 'Admin logged out and invalidated session',
  });
  res.json({ ok: true });
});

app.post('/api/admin/forgot-password', (req, res) => {
  const { identifier } = req.body || {};
  if (!identifier) {
    return res.status(400).json({ error: 'Please enter your Admin Username or Email.' });
  }

  if (isAdminIdentifier(identifier)) {
    const code = crypto.randomBytes(4).toString('hex').toUpperCase();
    const expiresAt = Date.now() + 10 * 60 * 1000;
    setAdminConfig(
      'admin_recovery',
      JSON.stringify({ hash: hashPassword(code), expiresAt })
    );
    try {
      fs.writeFileSync(
        RECOVERY_CODE_FILE,
        `Ludo Royale Admin Recovery Code (expires ${new Date(expiresAt).toISOString()}): ${code}\n`,
        'utf8'
      );
    } catch (err) {
      console.error('Could not write recovery code file:', err);
    }
    console.log(`[ADMIN RECOVERY] One-time recovery code for ${ADMIN_NAME}: ${code}`);
    logAdminAction({
      id: crypto.randomUUID(),
      adminName: 'SECURITY',
      action: 'ADMIN_RECOVERY_REQUESTED',
      details: 'Generated 10-minute recovery code on server host',
    });
  }

  res.json({
    ok: true,
    message:
      'If the administrator account matches, a 10-minute one-time recovery code has been generated on the server console and data/admin-recovery-code.txt.',
  });
});

app.post('/api/admin/reset-password', (req, res) => {
  const attemptKey = getClientAttemptKey(req, 'admin-recovery');
  const lockState = getLoginAttemptState(attemptKey);
  if (lockState.isLocked) {
    return res.status(429).json({ error: 'Too many failed recovery attempts. Please wait 15 minutes.' });
  }

  const { identifier, recoveryCode, newPassword, confirmPassword } = req.body || {};
  if (!identifier || !recoveryCode || !newPassword) {
    return res.status(400).json({ error: 'Identifier, recovery code, and new password are required.' });
  }
  if (String(newPassword).length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }
  if (confirmPassword !== undefined && String(newPassword) !== String(confirmPassword)) {
    return res.status(400).json({ error: 'Passwords do not match.' });
  }

  const envRecoveryKey = process.env.LUDO_ADMIN_RECOVERY_KEY;
  let validCode = false;

  if (isAdminIdentifier(identifier)) {
    if (envRecoveryKey && String(recoveryCode).trim() === envRecoveryKey) {
      validCode = true;
    } else {
      const storedRaw = getAdminConfig('admin_recovery');
      if (storedRaw) {
        try {
          const parsed = JSON.parse(storedRaw);
          if (parsed.expiresAt > Date.now() && verifyPassword(String(recoveryCode).trim().toUpperCase(), parsed.hash)) {
            validCode = true;
          }
        } catch {
          // ignore malformed recovery JSON
        }
      }
    }
  }

  if (!validCode) {
    recordFailedLoginAttempt(attemptKey);
    return res.status(401).json({ error: 'Invalid or expired recovery code.' });
  }

  clearLoginAttempts(attemptKey);
  setAdminConfig('admin_password_hash', hashPassword(String(newPassword)));
  setAdminConfig('admin_recovery', '');
  try {
    if (fs.existsSync(RECOVERY_CODE_FILE)) fs.unlinkSync(RECOVERY_CODE_FILE);
  } catch {
    // ignore
  }
  revokeAllAdminSessions();

  logAdminAction({
    id: crypto.randomUUID(),
    adminName: ADMIN_NAME,
    action: 'ADMIN_PASSWORD_RESET',
    details: 'Admin password reset via recovery code; all sessions revoked',
  });

  res.json({ ok: true, message: 'Admin password has been reset. Please log in with your new password.' });
});

app.put('/api/admin/password', adminMiddleware, (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (!currentPassword || !newPassword) {
    return res.status(400).json({ error: 'Current and new passwords are required.' });
  }
  if (String(newPassword).length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }
  const storedHash = getOrInitAdminPasswordHash();
  if (!verifyPassword(String(currentPassword), storedHash)) {
    return res.status(401).json({ error: 'Current password is incorrect.' });
  }
  setAdminConfig('admin_password_hash', hashPassword(String(newPassword)));
  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'ADMIN_PASSWORD_CHANGED',
    details: 'Admin portal passcode updated',
  });
  res.json({ ok: true });
});

app.get('/api/admin/overview', adminMiddleware, (_req, res) => {
  const dbStats = getAdminOverviewStats();
  const rooms = roomManager.getAllRoomsForAdmin();
  const onlineRegisteredIds = new Set();
  for (const room of rooms) {
    for (const p of room.players) {
      if (p.connected && !p.isAI) onlineRegisteredIds.add(p.id);
    }
  }
  res.json({
    adminName: ADMIN_NAME,
    ...dbStats,
    onlineUsersCount: Math.max(onlineRegisteredIds.size, io.engine.clientsCount),
    activeRoomsCount: rooms.length,
    waitingRoomsCount: rooms.filter((r) => r.status === 'WAITING').length,
    playingRoomsCount: rooms.filter((r) => r.status === 'PLAYING').length,
    connectedSockets: io.engine.clientsCount,
    uptimeSeconds: Math.round(process.uptime()),
  });
});

app.get('/api/admin/users', adminMiddleware, (_req, res) => {
  res.json({ users: getAllUsersForAdmin() });
});

app.get('/api/admin/users/export.csv', adminMiddleware, (req, res) => {
  const users = getAllUsersForAdmin();
  const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const headers = [
    'User ID',
    'Full Name',
    'Username',
    'Email',
    'Mobile',
    'Status',
    'Role',
    'Has Photo',
    'Games Played',
    'Wins',
    'Captures',
    'Sixes Rolled',
    'Registered At',
  ];
  const rows = users.map((u) => [
    u.id,
    u.fullName,
    u.username,
    u.email || '',
    u.mobile || '',
    u.status,
    u.role,
    u.hasPhoto ? 'Yes' : 'No',
    u.gamesPlayed,
    u.wins,
    u.captures,
    u.sixesRolled,
    new Date(u.createdAt).toISOString(),
  ]);
  const csv = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');

  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'CSV_EXPORTED',
    details: `Exported ${users.length} user record(s) to CSV`,
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ludo-royale-users.csv"');
  res.send(csv);
});

app.post('/api/admin/users/:id/status', adminMiddleware, (req, res) => {
  const target = getUserById(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found' });
  const nextStatus = req.body?.status === 'blocked' ? 'blocked' : 'active';
  const updated = setUserStatus(req.params.id, nextStatus);
  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: nextStatus === 'blocked' ? 'USER_BLOCKED' : 'USER_UNBLOCKED',
    targetType: 'user',
    targetId: updated.id,
    details: `${updated.fullName} (@${updated.username}) marked ${nextStatus}`,
  });
  res.json({ user: updated });
});

app.post('/api/admin/users/:id/reset-stats', adminMiddleware, (req, res) => {
  const user = resetUserStatsById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'USER_STATS_RESET',
    targetType: 'user',
    targetId: user.id,
    details: `Reset stats for @${user.username}`,
  });
  res.json({ user });
});

app.delete('/api/admin/users/:id', adminMiddleware, (req, res) => {
  const target = getUserById(req.params.id);
  const { deleted, photoPath } = deleteUserById(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'User not found' });
  if (photoPath) deleteStoredPhoto(photoPath);
  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'USER_DELETED',
    targetType: 'user',
    targetId: req.params.id,
    details: `Deleted account ${target ? `@${target.username}` : req.params.id} and profile photo`,
  });
  res.json({ ok: true });
});

app.get('/api/admin/audit-logs', adminMiddleware, (_req, res) => {
  res.json({ logs: getAdminAuditLogs(150) });
});

app.get('/api/admin/password-management', adminMiddleware, (_req, res) => {
  res.json({
    users: getUsersPasswordOverview(),
    history: getPasswordUpdateHistory(150),
  });
});

app.post('/api/admin/users/:id/reset-link', adminMiddleware, (req, res) => {
  const target = getUserById(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found' });

  const rawToken = crypto.randomBytes(24).toString('base64url');
  const expiresAt = Date.now() + 30 * 60 * 1000; // 30 minutes
  createUserResetToken({
    id: crypto.randomUUID(),
    userId: target.id,
    tokenHash: hashOpaqueToken(rawToken),
    expiresAt,
    createdBy: req.admin.adminName,
  });

  if (req.body?.revokeSessions !== false) {
    revokeUserSessions(target.id);
  }

  recordPasswordHistory({
    id: crypto.randomUUID(),
    userId: target.id,
    username: target.username,
    action: 'RESET_LINK_GENERATED',
    actor: `ADMIN ${req.admin.adminName}`,
    details: 'Generated 30-minute time-limited password reset link',
  });

  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'USER_RESET_LINK_GENERATED',
    targetType: 'user',
    targetId: target.id,
    details: `Generated time-limited password reset link for @${target.username}`,
  });

  res.json({
    ok: true,
    resetPath: `/?resetToken=${rawToken}`,
    expiresAt,
  });
});

app.post('/api/admin/users/:id/reset-password', adminMiddleware, (req, res) => {
  const target = getUserById(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found' });

  const { newPassword, forceChangeNextLogin = true } = req.body || {};
  if (!newPassword || String(newPassword).length < 6) {
    return res.status(400).json({ error: 'New password must be at least 6 characters.' });
  }

  const updated = updateUserPasswordAndRevoke({
    userId: target.id,
    passwordHash: hashPassword(String(newPassword)),
    mustChangePassword: Boolean(forceChangeNextLogin),
  });

  recordPasswordHistory({
    id: crypto.randomUUID(),
    userId: updated.id,
    username: updated.username,
    action: 'ADMIN_DIRECT_RESET',
    actor: `ADMIN ${req.admin.adminName}`,
    details: forceChangeNextLogin
      ? 'Admin reset user password, revoked active sessions, and flagged forced change at next login'
      : 'Admin reset user password and revoked active sessions',
  });

  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'USER_PASSWORD_RESET',
    targetType: 'user',
    targetId: updated.id,
    details: `Reset password & revoked sessions for @${updated.username}`,
  });

  res.json({ ok: true, user: updated });
});

app.post('/api/admin/users/:id/force-password-change', adminMiddleware, (req, res) => {
  const target = getUserById(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found' });

  const mustChange = req.body?.mustChange !== undefined ? Boolean(req.body.mustChange) : true;
  const updated = setUserMustChangePassword(target.id, mustChange);

  recordPasswordHistory({
    id: crypto.randomUUID(),
    userId: updated.id,
    username: updated.username,
    action: mustChange ? 'FORCE_CHANGE_FLAGGED' : 'FORCE_CHANGE_CLEARED',
    actor: `ADMIN ${req.admin.adminName}`,
    details: mustChange
      ? 'Admin required password change at next login'
      : 'Admin cleared forced password change requirement',
  });

  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: mustChange ? 'USER_FORCE_PW_CHANGE' : 'USER_CLEAR_FORCE_PW_CHANGE',
    targetType: 'user',
    targetId: updated.id,
    details: `${mustChange ? 'Required' : 'Cleared'} password change at next login for @${updated.username}`,
  });

  res.json({ ok: true, user: updated });
});

app.post('/api/admin/users/:id/revoke-sessions', adminMiddleware, (req, res) => {
  const target = getUserById(req.params.id);
  if (!target) return res.status(404).json({ error: 'User not found' });

  const updated = revokeUserSessions(target.id);

  recordPasswordHistory({
    id: crypto.randomUUID(),
    userId: updated.id,
    username: updated.username,
    action: 'SESSIONS_REVOKED',
    actor: `ADMIN ${req.admin.adminName}`,
    details: 'Admin revoked all active login sessions for this user',
  });

  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'USER_SESSIONS_REVOKED',
    targetType: 'user',
    targetId: updated.id,
    details: `Revoked all active sessions for @${updated.username}`,
  });

  res.json({ ok: true, user: updated });
});

app.get('/api/admin/devices', adminMiddleware, (_req, res) => {
  res.json({
    devices: getAllVisitorDevices(500),
    stats: getVisitorDeviceStats(),
  });
});

app.get('/api/admin/devices/export.csv', adminMiddleware, (req, res) => {
  const devices = getAllVisitorDevices(1000);
  const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const headers = [
    'Visitor ID',
    'Brand',
    'Phone Model',
    'Exact Model',
    'Device Type',
    'OS',
    'OS Version',
    'Browser',
    'Browser Version',
    'Screen Resolution',
    'User Agent',
    'Status',
    'Username',
    'Total Visits',
    'First Visit',
    'Last Visit',
  ];
  const rows = devices.map((d) => [
    d.visitorId,
    d.brand,
    d.phoneModel,
    d.exactModel || d.phoneModel,
    d.deviceType,
    d.osName,
    d.osVersion,
    d.browserName,
    d.browserVersion,
    d.screenResolution,
    d.userAgent || '',
    d.isRegistered ? 'Registered' : 'Guest',
    d.username || '',
    d.visitCount,
    new Date(d.firstVisitAt).toISOString(),
    new Date(d.lastVisitAt).toISOString(),
  ]);
  const csv = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');

  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'DEVICE_CSV_EXPORTED',
    details: `Exported ${devices.length} visitor device record(s) to CSV`,
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ludo-royale-devices.csv"');
  res.send(csv);
});

app.get('/api/admin/rooms', adminMiddleware, (_req, res) => {
  res.json({ rooms: roomManager.getAllRoomsForAdmin() });
});

app.post('/api/admin/rooms/:code/close', adminMiddleware, (req, res) => {
  const closed = roomManager.adminCloseRoom(req.params.code);
  if (!closed) return res.status(404).json({ error: 'Room not found' });
  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'ROOM_CLOSED',
    targetType: 'room',
    targetId: req.params.code,
    details: `Closed room ${req.params.code}`,
  });
  res.json({ ok: true });
});

app.post('/api/admin/rooms/:code/broadcast', adminMiddleware, (req, res) => {
  const { message } = req.body || {};
  const sent = roomManager.adminBroadcastToRoom(req.params.code, message, req.admin.adminName);
  if (!sent) return res.status(404).json({ error: 'Room not found or message empty' });
  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'ROOM_BROADCAST',
    targetType: 'room',
    targetId: req.params.code,
    details: String(message).trim().slice(0, 140),
  });
  res.json({ ok: true });
});

app.get('/api/admin/matches', adminMiddleware, (_req, res) => {
  res.json({ matches: getAllMatchesForAdmin(100) });
});

app.delete('/api/admin/matches/:id', adminMiddleware, (req, res) => {
  const deleted = deleteMatchById(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Match record not found' });
  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'MATCH_DELETED',
    targetType: 'match',
    targetId: req.params.id,
    details: `Deleted match record ${req.params.id}`,
  });
  res.json({ ok: true });
});

app.post('/api/admin/announce', adminMiddleware, (req, res) => {
  const text = String(req.body?.message || '').trim().slice(0, 220);
  if (!text) return res.status(400).json({ error: 'Announcement text is required.' });
  io.emit('admin:announcement', {
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    text,
    timestamp: Date.now(),
  });
  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'GLOBAL_ANNOUNCEMENT',
    details: text,
  });
  res.json({ ok: true });
});

app.get('/api/admin/activity/overview', adminMiddleware, (_req, res) => {
  res.json(getActivityAnalyticsOverview());
});

app.get('/api/admin/activity/visitor/:visitorId', adminMiddleware, (req, res) => {
  const details = getVisitorDetailedAnalytics(req.params.visitorId);
  if (!details) return res.status(404).json({ error: 'Visitor activity record not found.' });
  res.json(details);
});

app.get('/api/admin/locations/analytics', adminMiddleware, (req, res) => {
  const { country = 'all', state = 'all', city = 'all', range = 'all', startDate = '', endDate = '', search = '' } =
    req.query || {};
  res.json(
    getVisitorLocationAnalytics({
      country: String(country),
      state: String(state),
      city: String(city),
      range: String(range),
      startDate: String(startDate),
      endDate: String(endDate),
      search: String(search),
    })
  );
});

app.get('/api/admin/locations/visitor/:visitorId', adminMiddleware, (req, res) => {
  const detail = getVisitorLocationDetail(req.params.visitorId);
  if (!detail) return res.status(404).json({ error: 'Visitor location record not found.' });
  res.json(detail);
});

app.get('/api/admin/locations/export.csv', adminMiddleware, (req, res) => {
  const { country = 'all', state = 'all', city = 'all', range = 'all', startDate = '', endDate = '', search = '' } =
    req.query || {};
  const analytics = getVisitorLocationAnalytics({
    country: String(country),
    state: String(state),
    city: String(city),
    range: String(range),
    startDate: String(startDate),
    endDate: String(endDate),
    search: String(search),
  });
  const escapeCsv = (val) => `"${String(val ?? '').replace(/"/g, '""')}"`;
  const headers = [
    'Visitor ID',
    'Username',
    'Country',
    'State',
    'City',
    'Masked IP Address',
    'ISP',
    'Timezone',
    'Approx Latitude',
    'Approx Longitude',
    'Device',
    'Browser',
    'Total Visits',
    'Last Visit',
  ];
  const rows = analytics.visitors.map((v) => [
    v.visitorId,
    v.username || 'Guest',
    v.country,
    v.state,
    v.city,
    v.ipMasked,
    v.isp,
    v.timezone || '',
    v.latitude ?? '',
    v.longitude ?? '',
    `${v.brand} ${v.deviceModel}`,
    `${v.browserName} ${v.browserVersion || ''}`.trim(),
    v.totalVisits,
    new Date(v.lastVisitAt).toISOString(),
  ]);
  const csv = [headers.map(escapeCsv).join(','), ...rows.map((r) => r.map(escapeCsv).join(','))].join('\n');

  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'LOCATION_CSV_EXPORTED',
    details: `Exported ${analytics.visitors.length} visitor location record(s) to CSV`,
  });

  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="ludo-royale-locations.csv"');
  res.send(csv);
});

app.get('/api/admin/global-map/analytics', adminMiddleware, (req, res) => {
  const {
    country = 'all',
    city = 'all',
    device = 'all',
    continent = 'all',
    range = 'all',
    startDate = '',
    endDate = '',
    search = '',
  } = req.query || {};
  res.json(
    getGlobalWorldAnalytics({
      country: String(country),
      city: String(city),
      device: String(device),
      continent: String(continent),
      range: String(range),
      startDate: String(startDate),
      endDate: String(endDate),
      search: String(search),
    })
  );
});

app.get('/api/admin/global-map/country/:countryQuery', adminMiddleware, (req, res) => {
  res.json(getGlobalCountryDetail(req.params.countryQuery));
});

app.get('/api/admin/visitor-verifications', adminMiddleware, (_req, res) => {
  res.json(getVisitorVerificationAdminOverview());
});

app.get('/api/admin/visitor-verifications/:id/photo', (req, res) => {
  const authHeader = req.headers.authorization || '';
  const bearer = authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;
  const queryToken = req.query.token ? String(req.query.token) : null;
  const rawToken = bearer || queryToken;

  const adminCheck = verifyAdminSessionToken(rawToken);
  if (adminCheck.error) {
    return res.status(adminCheck.status).json({ error: adminCheck.error });
  }

  const record = getVisitorVerificationById(req.params.id);
  if (!record || !record.photoPath) {
    return res.status(404).json({ error: 'Visitor verification photograph not found.' });
  }

  const fullPath =
    resolveVerificationPhotoFullPath(record.photoPath) ||
    (record.linkedUserId ? resolvePhotoFullPath(getUserPhotoPath(record.linkedUserId)) : null);

  if (!fullPath) {
    return res.status(404).json({ error: 'Photograph file not found.' });
  }

  res.setHeader('Cache-Control', 'private, no-store');
  res.sendFile(fullPath);
});

app.delete('/api/admin/visitor-verifications/:id/photo', adminMiddleware, (req, res) => {
  const result = deleteVisitorVerificationPhotoRecord(req.params.id);
  if (!result.deleted) {
    return res.status(404).json({ error: 'Visitor verification record not found.' });
  }
  if (result.photoPath) {
    deleteVerificationPhoto(result.photoPath);
  }
  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'VISITOR_VERIFICATION_PHOTO_DELETED',
    targetType: 'visitor_verification',
    targetId: req.params.id,
    details: `Removed visitor verification photograph for ${req.params.id}`,
  });
  broadcastAdminVerificationUpdate();
  res.json({ ok: true });
});

app.delete('/api/admin/visitor-verifications/:id', adminMiddleware, (req, res) => {
  const result = deleteVisitorVerificationRecord(req.params.id);
  if (!result.deleted) {
    return res.status(404).json({ error: 'Visitor verification record not found.' });
  }
  if (result.photoPath) {
    deleteVerificationPhoto(result.photoPath);
  }
  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'VISITOR_VERIFICATION_DELETED',
    targetType: 'visitor_verification',
    targetId: req.params.id,
    details: `Deleted visitor verification record ${req.params.id}`,
  });
  broadcastAdminVerificationUpdate();
  res.json({ ok: true });
});

app.get('/api/admin/gps-locations', adminMiddleware, (req, res) => {
  const { permission = 'all', country = 'all', state = 'all', search = '' } = req.query || {};
  res.json(
    getAdminGpsAnalytics({
      permission: String(permission),
      country: String(country),
      state: String(state),
      search: String(search),
    })
  );
});

app.get('/api/admin/gps-locations/:visitorId', adminMiddleware, (req, res) => {
  const detail = getAdminGpsVisitorDetail(req.params.visitorId);
  if (!detail) {
    return res.status(404).json({ error: 'Visitor GPS location record not found.' });
  }
  res.json(detail);
});

app.delete('/api/admin/gps-locations/:visitorId', adminMiddleware, (req, res) => {
  const deleted = deleteAdminGpsVisitorData(req.params.visitorId);
  if (!deleted) {
    return res.status(404).json({ error: 'Visitor GPS location record not found.' });
  }
  logAdminAction({
    id: crypto.randomUUID(),
    adminName: req.admin.adminName,
    action: 'GPS_LOCATION_DELETED',
    targetType: 'visitor_gps',
    targetId: req.params.visitorId,
    details: `Deleted GPS location profile and history for ${req.params.visitorId}`,
  });
  broadcastAdminGpsUpdate();
  res.json({ ok: true });
});

// --- Socket.IO Real-Time Multiplayer ---

io.on('connection', (socket) => {
  socket.emit('rooms:public_list', roomManager.getPublicRooms());

  socket.on('admin:subscribe', (adminToken, cb) => {
    const check = verifyAdminSessionToken(adminToken);
    if (check.error) {
      cb?.({ error: check.error });
      return;
    }
    socket.join('admin-monitoring');
    cb?.({ ok: true, overview: getActivityAnalyticsOverview() });
  });

  socket.on('admin:unsubscribe', () => {
    socket.leave('admin-monitoring');
  });

  socket.on('rooms:get_public', (arg1, arg2) => {
    const cb = typeof arg1 === 'function' ? arg1 : arg2;
    const opts = typeof arg1 === 'object' && arg1 ? arg1 : {};
    cb?.({ rooms: roomManager.getPublicRooms(opts.gameType || null) });
  });

  socket.on('room:create', (payload, cb) => {
    cb?.(roomManager.createRoom(socket, payload || {}));
  });

  socket.on('room:find_random', (payload, cb) => {
    cb?.(roomManager.findRandomRoom(socket, payload || {}));
  });

  socket.on('room:join', (payload, cb) => {
    cb?.(roomManager.joinRoom(socket, payload || {}));
  });

  socket.on('room:leave', (cb) => {
    roomManager.leaveCurrentRoom(socket, true);
    cb?.({ ok: true });
  });

  socket.on('room:switch_color', (color, cb) => {
    cb?.(roomManager.switchColor(socket, color));
  });

  socket.on('room:toggle_ready', (cb) => {
    cb?.(roomManager.toggleReady(socket));
  });

  socket.on('room:add_bot', (difficulty, cb) => {
    cb?.(roomManager.addBot(socket, difficulty));
  });

  socket.on('room:remove_player', (playerId, cb) => {
    cb?.(roomManager.removePlayerFromLobby(socket, playerId));
  });

  socket.on('room:start', (cb) => {
    cb?.(roomManager.startMatch(socket));
  });

  socket.on('room:rematch', (cb) => {
    cb?.(roomManager.rematch(socket));
  });

  socket.on('room:restart', (cb) => {
    cb?.(roomManager.restartMatch(socket));
  });

  socket.on('game:roll', (cb) => {
    cb?.(roomManager.rollDice(socket));
  });

  socket.on('game:move', (tokenIndex, cb) => {
    cb?.(roomManager.moveToken(socket, tokenIndex));
  });

  socket.on('chat:send', (text) => {
    roomManager.sendChat(socket, text);
  });

  socket.on('emoji:send', (emoji) => {
    roomManager.sendEmoji(socket, emoji);
  });

  socket.on('disconnect', () => {
    roomManager.handleDisconnect(socket);
  });
});

// Serve built client in production if present
const clientDist = path.resolve(__dirname, '../client/dist');
if (fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) return next();
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

server.listen(PORT, '0.0.0.0', () => {
  console.log(`Ludo Royale server running on http://0.0.0.0:${PORT}`);
});
