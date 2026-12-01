import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const dataDir = path.resolve(__dirname, '../data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

const dbPath = path.join(dataDir, 'ludo.db');
const db = new DatabaseSync(dbPath);

// Initialize schema
db.exec(`
  PRAGMA journal_mode = WAL;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    username TEXT UNIQUE NOT NULL,
    email TEXT UNIQUE,
    display_name TEXT NOT NULL,
    password_hash TEXT NOT NULL,
    avatar TEXT NOT NULL DEFAULT 'crown',
    games_played INTEGER NOT NULL DEFAULT 0,
    wins INTEGER NOT NULL DEFAULT 0,
    captures INTEGER NOT NULL DEFAULT 0,
    sixes_rolled INTEGER NOT NULL DEFAULT 0,
    win_streak INTEGER NOT NULL DEFAULT 0,
    best_streak INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS matches (
    id TEXT PRIMARY KEY,
    mode TEXT NOT NULL,
    room_code TEXT,
    winner_id TEXT,
    winner_name TEXT,
    winner_color TEXT,
    players_json TEXT NOT NULL,
    rankings_json TEXT NOT NULL,
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS saved_rooms (
    code TEXT PRIMARY KEY,
    data_json TEXT NOT NULL,
    status TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_config (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_audit_logs (
    id TEXT PRIMARY KEY,
    admin_name TEXT NOT NULL,
    action TEXT NOT NULL,
    target_type TEXT,
    target_id TEXT,
    details TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS admin_sessions (
    id TEXT PRIMARY KEY,
    admin_username TEXT NOT NULL,
    created_at INTEGER NOT NULL,
    last_active_at INTEGER NOT NULL,
    expires_at INTEGER NOT NULL,
    revoked INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS admin_login_attempts (
    attempt_key TEXT PRIMARY KEY,
    attempts INTEGER NOT NULL DEFAULT 0,
    first_attempt_at INTEGER NOT NULL,
    locked_until INTEGER NOT NULL DEFAULT 0
  );

  CREATE TABLE IF NOT EXISTS pending_photo_uploads (
    id TEXT PRIMARY KEY,
    filename TEXT NOT NULL,
    consumed INTEGER NOT NULL DEFAULT 0,
    created_at INTEGER NOT NULL
  );
`);

// Safe column migrations for existing databases
const userColumns = new Set(db.prepare(`PRAGMA table_info(users)`).all().map((c) => c.name));
const migrations = [
  ['full_name', `ALTER TABLE users ADD COLUMN full_name TEXT`],
  ['mobile', `ALTER TABLE users ADD COLUMN mobile TEXT`],
  ['photo_path', `ALTER TABLE users ADD COLUMN photo_path TEXT`],
  ['status', `ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active'`],
  ['role', `ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'`],
];
for (const [col, sql] of migrations) {
  if (!userColumns.has(col)) {
    db.exec(sql);
  }
}

export function logAdminAction({ id, adminName = 'AMAN', action, targetType = null, targetId = null, details = '' }) {
  db.prepare(`
    INSERT INTO admin_audit_logs (id, admin_name, action, target_type, target_id, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, adminName, action, targetType, targetId, details, Date.now());
}

export function getAdminAuditLogs(limit = 100) {
  return db.prepare(`
    SELECT id, admin_name AS adminName, action, target_type AS targetType,
           target_id AS targetId, details, created_at AS createdAt
    FROM admin_audit_logs
    ORDER BY created_at DESC
    LIMIT ?
  `).all(limit);
}

export function createAdminSession({ id, adminUsername, expiresAt }) {
  const now = Date.now();
  db.prepare(`
    INSERT INTO admin_sessions (id, admin_username, created_at, last_active_at, expires_at, revoked)
    VALUES (?, ?, ?, ?, ?, 0)
  `).run(id, adminUsername, now, now, expiresAt);
}

export function getAdminSession(id) {
  return db.prepare(`
    SELECT id, admin_username AS adminUsername, created_at AS createdAt,
           last_active_at AS lastActiveAt, expires_at AS expiresAt, revoked
    FROM admin_sessions WHERE id = ?
  `).get(id) || null;
}

export function touchAdminSession(id) {
  db.prepare(`UPDATE admin_sessions SET last_active_at = ? WHERE id = ?`).run(Date.now(), id);
}

export function revokeAdminSession(id) {
  db.prepare(`UPDATE admin_sessions SET revoked = 1 WHERE id = ?`).run(id);
}

export function revokeAllAdminSessions() {
  db.prepare(`UPDATE admin_sessions SET revoked = 1`).run();
}

export function getLoginAttemptState(attemptKey) {
  const row = db.prepare(`
    SELECT attempts, first_attempt_at AS firstAttemptAt, locked_until AS lockedUntil
    FROM admin_login_attempts WHERE attempt_key = ?
  `).get(attemptKey);
  if (!row) return { attempts: 0, lockedUntil: 0, isLocked: false };
  const now = Date.now();
  if (row.lockedUntil > now) {
    return { ...row, isLocked: true };
  }
  return { ...row, isLocked: false };
}

export function recordFailedLoginAttempt(
  attemptKey,
  maxAttempts = 5,
  windowMs = 15 * 60 * 1000,
  lockMs = 15 * 60 * 1000
) {
  const now = Date.now();
  const existing = db.prepare(`
    SELECT attempts, first_attempt_at AS firstAttemptAt, locked_until AS lockedUntil
    FROM admin_login_attempts WHERE attempt_key = ?
  `).get(attemptKey);

  let attempts = 1;
  let firstAttemptAt = now;
  if (existing && now - existing.firstAttemptAt <= windowMs && existing.lockedUntil <= now) {
    attempts = existing.attempts + 1;
    firstAttemptAt = existing.firstAttemptAt;
  }

  const lockedUntil = attempts >= maxAttempts ? now + lockMs : 0;
  db.prepare(`
    INSERT INTO admin_login_attempts (attempt_key, attempts, first_attempt_at, locked_until)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(attempt_key) DO UPDATE SET
      attempts = excluded.attempts,
      first_attempt_at = excluded.first_attempt_at,
      locked_until = excluded.locked_until
  `).run(attemptKey, attempts, firstAttemptAt, lockedUntil);

  return { attempts, maxAttempts, lockedUntil, isLocked: lockedUntil > now };
}

export function clearLoginAttempts(attemptKey) {
  db.prepare(`DELETE FROM admin_login_attempts WHERE attempt_key = ?`).run(attemptKey);
}

export function createPendingUpload({ id, filename }) {
  db.prepare(`
    INSERT INTO pending_photo_uploads (id, filename, consumed, created_at)
    VALUES (?, ?, 0, ?)
  `).run(id, filename, Date.now());
}

export function getPendingUpload(id) {
  return db.prepare(`
    SELECT id, filename, consumed, created_at AS createdAt
    FROM pending_photo_uploads WHERE id = ?
  `).get(id) || null;
}

export function consumePendingUpload(id) {
  db.prepare(`UPDATE pending_photo_uploads SET consumed = 1 WHERE id = ?`).run(id);
}

export function getExpiredPendingUploads(maxAgeMs = 30 * 60 * 1000) {
  const cutoff = Date.now() - maxAgeMs;
  const rows = db.prepare(`
    SELECT id, filename FROM pending_photo_uploads WHERE created_at < ?
  `).all(cutoff);
  db.prepare(`DELETE FROM pending_photo_uploads WHERE created_at < ?`).run(cutoff);
  return rows;
}

export function getAdminConfig(key) {
  const row = db.prepare(`SELECT value FROM admin_config WHERE key = ?`).get(key);
  return row ? row.value : null;
}

export function setAdminConfig(key, value) {
  db.prepare(`
    INSERT INTO admin_config (key, value, updated_at)
    VALUES (?, ?, ?)
    ON CONFLICT(key) DO UPDATE SET
      value = excluded.value,
      updated_at = excluded.updated_at
  `).run(key, String(value), Date.now());
}

export function createUser({
  id,
  username,
  email,
  fullName,
  displayName,
  mobile = null,
  passwordHash,
  photoPath = null,
  avatar = 'crown',
  status = 'active',
  role = 'user',
}) {
  const now = Date.now();
  const stmt = db.prepare(`
    INSERT INTO users (
      id, username, email, full_name, display_name, mobile,
      password_hash, photo_path, avatar, status, role, created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(
    id,
    username.toLowerCase(),
    email ? email.toLowerCase() : null,
    fullName || displayName,
    displayName || fullName,
    mobile || null,
    passwordHash,
    photoPath,
    avatar,
    status,
    role,
    now,
    now
  );
  return getUserById(id);
}

export function getUserById(id) {
  const row = db.prepare(`
    SELECT id, username, email,
           COALESCE(full_name, display_name) AS fullName,
           display_name AS displayName,
           mobile,
           photo_path AS photoPath,
           avatar,
           COALESCE(status, 'active') AS status,
           COALESCE(role, 'user') AS role,
           games_played AS gamesPlayed, wins, captures, sixes_rolled AS sixesRolled,
           win_streak AS winStreak, best_streak AS bestStreak, created_at AS createdAt
    FROM users WHERE id = ?
  `).get(id);
  if (!row) return null;
  const hasPhoto = Boolean(row.photoPath);
  return {
    id: row.id,
    username: row.username,
    email: row.email,
    fullName: row.fullName,
    displayName: row.displayName,
    mobile: row.mobile,
    hasPhoto,
    photoUrl: hasPhoto ? `/api/users/${row.id}/photo` : null,
    avatar: row.avatar,
    status: row.status,
    role: row.role,
    gamesPlayed: row.gamesPlayed,
    wins: row.wins,
    captures: row.captures,
    sixesRolled: row.sixesRolled,
    winStreak: row.winStreak,
    bestStreak: row.bestStreak,
    createdAt: row.createdAt,
  };
}

export function getUserPhotoPath(id) {
  const row = db.prepare(`SELECT photo_path AS photoPath FROM users WHERE id = ?`).get(id);
  return row ? row.photoPath : null;
}

export function getUserWithPasswordByIdentifier(identifier) {
  const norm = identifier.trim().toLowerCase();
  return db.prepare(`
    SELECT * FROM users WHERE username = ? OR email = ?
  `).get(norm, norm) || null;
}

export function updateUserProfile(id, { displayName, avatar }) {
  const now = Date.now();
  db.prepare(`
    UPDATE users
    SET display_name = COALESCE(?, display_name),
        avatar = COALESCE(?, avatar),
        updated_at = ?
    WHERE id = ?
  `).run(displayName ?? null, avatar ?? null, now, id);
  return getUserById(id);
}

export function recordMatchResult({ id, mode, roomCode = null, winnerId, winnerName, winnerColor, players, rankings, durationSeconds }) {
  const now = Date.now();
  db.prepare(`
    INSERT INTO matches (id, mode, room_code, winner_id, winner_name, winner_color, players_json, rankings_json, duration_seconds, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    mode,
    roomCode,
    winnerId || null,
    winnerName || null,
    winnerColor || null,
    JSON.stringify(players),
    JSON.stringify(rankings),
    Math.max(0, Math.round(durationSeconds || 0)),
    now
  );

  // Update stats for any registered user who participated
  for (const r of rankings) {
    if (!r.id || r.id.startsWith('guest-') || r.id.startsWith('ai-') || r.id.startsWith('local-')) continue;
    const user = getUserById(r.id);
    if (!user) continue;
    const isWin = r.id === winnerId;
    const newStreak = isWin ? user.winStreak + 1 : 0;
    const bestStreak = Math.max(user.bestStreak, newStreak);
    db.prepare(`
      UPDATE users
      SET games_played = games_played + 1,
          wins = wins + ?,
          captures = captures + ?,
          sixes_rolled = sixes_rolled + ?,
          win_streak = ?,
          best_streak = ?,
          updated_at = ?
      WHERE id = ?
    `).run(
      isWin ? 1 : 0,
      r.stats?.captures || 0,
      r.stats?.sixes || 0,
      newStreak,
      bestStreak,
      now,
      r.id
    );
  }

  return id;
}

export function getMatchHistoryForUser(userId, limit = 30) {
  const rows = db.prepare(`
    SELECT * FROM matches ORDER BY created_at DESC LIMIT 200
  `).all();

  const parsed = rows.map((row) => ({
    id: row.id,
    mode: row.mode,
    roomCode: row.room_code,
    winnerId: row.winner_id,
    winnerName: row.winner_name,
    winnerColor: row.winner_color,
    players: JSON.parse(row.players_json),
    rankings: JSON.parse(row.rankings_json),
    durationSeconds: row.duration_seconds,
    createdAt: row.created_at,
  }));

  if (!userId) return parsed.slice(0, limit);
  return parsed
    .filter((m) => m.players.some((p) => p.id === userId))
    .slice(0, limit);
}

export function saveRoomSnapshot(code, roomSnapshot) {
  const now = Date.now();
  db.prepare(`
    INSERT INTO saved_rooms (code, data_json, status, updated_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(code) DO UPDATE SET
      data_json = excluded.data_json,
      status = excluded.status,
      updated_at = excluded.updated_at
  `).run(code, JSON.stringify(roomSnapshot), roomSnapshot.status, now);
}

export function loadActiveRooms() {
  const cutoff = Date.now() - 1000 * 60 * 60 * 6; // Keep last 6 hours of rooms
  db.prepare(`DELETE FROM saved_rooms WHERE updated_at < ?`).run(cutoff);
  const rows = db.prepare(`SELECT data_json FROM saved_rooms WHERE status IN ('WAITING', 'PLAYING')`).all();
  return rows.map((r) => JSON.parse(r.data_json));
}

export function deleteSavedRoom(code) {
  db.prepare(`DELETE FROM saved_rooms WHERE code = ?`).run(code);
}

export function getAllUsersForAdmin() {
  const rows = db.prepare(`
    SELECT id, username, email,
           COALESCE(full_name, display_name) AS fullName,
           display_name AS displayName,
           mobile,
           photo_path AS photoPath,
           avatar,
           COALESCE(status, 'active') AS status,
           COALESCE(role, 'user') AS role,
           games_played AS gamesPlayed, wins, captures, sixes_rolled AS sixesRolled,
           win_streak AS winStreak, best_streak AS bestStreak,
           created_at AS createdAt, updated_at AS updatedAt
    FROM users
    ORDER BY created_at DESC
  `).all();

  return rows.map((r) => ({
    ...r,
    hasPhoto: Boolean(r.photoPath),
    photoUrl: r.photoPath ? `/api/users/${r.id}/photo` : null,
  }));
}

export function setUserStatus(id, status) {
  const clean = status === 'blocked' ? 'blocked' : 'active';
  db.prepare(`UPDATE users SET status = ?, updated_at = ? WHERE id = ?`).run(clean, Date.now(), id);
  return getUserById(id);
}

export function deleteUserById(id) {
  const existing = db.prepare(`SELECT photo_path AS photoPath FROM users WHERE id = ?`).get(id);
  if (!existing) return { deleted: false, photoPath: null };
  const res = db.prepare(`DELETE FROM users WHERE id = ?`).run(id);
  return { deleted: res.changes > 0, photoPath: existing.photoPath || null };
}

export function resetUserStatsById(id) {
  const now = Date.now();
  db.prepare(`
    UPDATE users
    SET games_played = 0, wins = 0, captures = 0, sixes_rolled = 0,
        win_streak = 0, best_streak = 0, updated_at = ?
    WHERE id = ?
  `).run(now, id);
  return getUserById(id);
}

export function getAllMatchesForAdmin(limit = 100) {
  const rows = db.prepare(`
    SELECT * FROM matches ORDER BY created_at DESC LIMIT ?
  `).all(limit);
  return rows.map((row) => ({
    id: row.id,
    mode: row.mode,
    roomCode: row.room_code,
    winnerId: row.winner_id,
    winnerName: row.winner_name,
    winnerColor: row.winner_color,
    players: JSON.parse(row.players_json),
    rankings: JSON.parse(row.rankings_json),
    durationSeconds: row.duration_seconds,
    createdAt: row.created_at,
  }));
}

export function deleteMatchById(id) {
  const res = db.prepare(`DELETE FROM matches WHERE id = ?`).run(id);
  return res.changes > 0;
}

export function getAdminOverviewStats() {
  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  const userAgg = db.prepare(`
    SELECT COUNT(*) AS totalUsers,
           SUM(CASE WHEN COALESCE(status, 'active') = 'active' THEN 1 ELSE 0 END) AS activeUsers,
           SUM(CASE WHEN status = 'blocked' THEN 1 ELSE 0 END) AS blockedUsers,
           SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS registeredToday,
           SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS registeredThisMonth,
           COALESCE(SUM(captures), 0) AS totalUserCaptures,
           COALESCE(SUM(sixes_rolled), 0) AS totalUserSixes
    FROM users
  `).get(startOfToday, startOfMonth);

  const matchAgg = db.prepare(`
    SELECT COUNT(*) AS totalMatches,
           SUM(CASE WHEN mode = 'single' THEN 1 ELSE 0 END) AS singleMatches,
           SUM(CASE WHEN mode = 'local' THEN 1 ELSE 0 END) AS localMatches,
           SUM(CASE WHEN mode = 'online' THEN 1 ELSE 0 END) AS onlineMatches
    FROM matches
  `).get();

  return {
    totalUsers: userAgg?.totalUsers || 0,
    activeUsers: userAgg?.activeUsers || 0,
    blockedUsers: userAgg?.blockedUsers || 0,
    registeredToday: userAgg?.registeredToday || 0,
    registeredThisMonth: userAgg?.registeredThisMonth || 0,
    totalMatches: matchAgg?.totalMatches || 0,
    singleMatches: matchAgg?.singleMatches || 0,
    localMatches: matchAgg?.localMatches || 0,
    onlineMatches: matchAgg?.onlineMatches || 0,
    totalUserCaptures: userAgg?.totalUserCaptures || 0,
    totalUserSixes: userAgg?.totalUserSixes || 0,
  };
}

export default db;
