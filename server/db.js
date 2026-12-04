import { DatabaseSync } from 'node:sqlite';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { resolveContinent, resolveCountryMeta } from '../shared/geoCountries.js';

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
  PRAGMA busy_timeout = 5000;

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

  CREATE TABLE IF NOT EXISTS user_password_resets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT NOT NULL,
    expires_at INTEGER NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_by TEXT NOT NULL,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS password_update_history (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    username TEXT NOT NULL,
    action TEXT NOT NULL,
    actor TEXT NOT NULL,
    details TEXT,
    created_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS visitor_devices (
    visitor_id TEXT PRIMARY KEY,
    brand TEXT NOT NULL DEFAULT 'Unknown Brand',
    phone_model TEXT NOT NULL DEFAULT 'Unknown Model',
    os_name TEXT NOT NULL DEFAULT 'Unknown OS',
    os_version TEXT NOT NULL DEFAULT '',
    browser_name TEXT NOT NULL DEFAULT 'Unknown Browser',
    browser_version TEXT NOT NULL DEFAULT '',
    screen_resolution TEXT NOT NULL DEFAULT '',
    device_type TEXT NOT NULL DEFAULT 'Desktop',
    first_visit_at INTEGER NOT NULL,
    last_visit_at INTEGER NOT NULL,
    visit_count INTEGER NOT NULL DEFAULT 1,
    is_registered INTEGER NOT NULL DEFAULT 0,
    user_id TEXT,
    username TEXT
  );

  CREATE TABLE IF NOT EXISTS visitor_sessions (
    session_id TEXT PRIMARY KEY,
    visitor_id TEXT NOT NULL,
    user_id TEXT,
    username TEXT,
    device_model TEXT NOT NULL DEFAULT 'Unknown Model',
    brand TEXT NOT NULL DEFAULT 'Unknown Brand',
    ip_masked TEXT,
    started_at INTEGER NOT NULL,
    ended_at INTEGER,
    last_heartbeat_at INTEGER NOT NULL,
    active_ms INTEGER NOT NULL DEFAULT 0,
    inactive_ms INTEGER NOT NULL DEFAULT 0,
    total_ms INTEGER NOT NULL DEFAULT 0,
    is_active INTEGER NOT NULL DEFAULT 1,
    is_paused INTEGER NOT NULL DEFAULT 0,
    current_page TEXT NOT NULL DEFAULT 'home',
    page_durations_json TEXT NOT NULL DEFAULT '{}'
  );

  CREATE TABLE IF NOT EXISTS ip_geo_cache (
    ip_hash TEXT PRIMARY KEY,
    country TEXT NOT NULL DEFAULT 'Unknown',
    country_code TEXT NOT NULL DEFAULT '',
    continent TEXT NOT NULL DEFAULT 'Unknown',
    state TEXT NOT NULL DEFAULT 'Unknown',
    region TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT 'Unknown',
    latitude REAL,
    longitude REAL,
    isp TEXT NOT NULL DEFAULT 'Unknown',
    timezone TEXT NOT NULL DEFAULT '',
    is_proxy INTEGER NOT NULL DEFAULT 0,
    is_local INTEGER NOT NULL DEFAULT 0,
    provider TEXT NOT NULL DEFAULT '',
    geo_status TEXT NOT NULL DEFAULT 'resolved',
    cached_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS visitor_locations (
    visitor_id TEXT PRIMARY KEY,
    ip_masked TEXT NOT NULL DEFAULT 'Unknown',
    country TEXT NOT NULL DEFAULT 'Unknown',
    country_code TEXT NOT NULL DEFAULT '',
    continent TEXT NOT NULL DEFAULT 'Unknown',
    state TEXT NOT NULL DEFAULT 'Unknown',
    region TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT 'Unknown',
    latitude REAL,
    longitude REAL,
    isp TEXT NOT NULL DEFAULT 'Unknown',
    timezone TEXT NOT NULL DEFAULT '',
    is_proxy INTEGER NOT NULL DEFAULT 0,
    is_local INTEGER NOT NULL DEFAULT 0,
    geo_status TEXT NOT NULL DEFAULT 'resolved',
    device_model TEXT NOT NULL DEFAULT 'Unknown Model',
    brand TEXT NOT NULL DEFAULT 'Unknown Brand',
    os_name TEXT NOT NULL DEFAULT 'Unknown OS',
    os_version TEXT NOT NULL DEFAULT '',
    browser_name TEXT NOT NULL DEFAULT 'Unknown Browser',
    browser_version TEXT NOT NULL DEFAULT '',
    user_id TEXT,
    username TEXT,
    first_visit_at INTEGER NOT NULL,
    last_visit_at INTEGER NOT NULL,
    total_visits INTEGER NOT NULL DEFAULT 1
  );

  CREATE TABLE IF NOT EXISTS visitor_location_visits (
    id TEXT PRIMARY KEY,
    visitor_id TEXT NOT NULL,
    ip_masked TEXT NOT NULL DEFAULT 'Unknown',
    country TEXT NOT NULL DEFAULT 'Unknown',
    country_code TEXT NOT NULL DEFAULT '',
    continent TEXT NOT NULL DEFAULT 'Unknown',
    state TEXT NOT NULL DEFAULT 'Unknown',
    region TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT 'Unknown',
    latitude REAL,
    longitude REAL,
    isp TEXT NOT NULL DEFAULT 'Unknown',
    timezone TEXT NOT NULL DEFAULT '',
    is_proxy INTEGER NOT NULL DEFAULT 0,
    is_local INTEGER NOT NULL DEFAULT 0,
    geo_status TEXT NOT NULL DEFAULT 'resolved',
    user_id TEXT,
    username TEXT,
    visited_at INTEGER NOT NULL
  );

  CREATE INDEX IF NOT EXISTS idx_vis_loc_visits_vid ON visitor_location_visits (visitor_id, visited_at);
  CREATE INDEX IF NOT EXISTS idx_vis_loc_visits_time ON visitor_location_visits (visited_at);

  CREATE TABLE IF NOT EXISTS visitor_verifications (
    id TEXT PRIMARY KEY,
    visitor_id TEXT NOT NULL,
    temp_session_id TEXT UNIQUE NOT NULL,
    photo_path TEXT,
    visit_at INTEGER NOT NULL,
    updated_at INTEGER NOT NULL,
    verification_status TEXT NOT NULL DEFAULT 'pending',
    photo_status TEXT NOT NULL DEFAULT 'Pending',
    registration_status TEXT NOT NULL DEFAULT 'Not Registered',
    linked_user_id TEXT,
    linked_username TEXT,
    device_brand TEXT NOT NULL DEFAULT 'Unknown Brand',
    device_model TEXT NOT NULL DEFAULT 'Unknown Model',
    os_name TEXT NOT NULL DEFAULT 'Unknown OS',
    browser_name TEXT NOT NULL DEFAULT 'Unknown Browser',
    device_type TEXT NOT NULL DEFAULT 'Desktop'
  );

  CREATE INDEX IF NOT EXISTS idx_vis_verif_visitor ON visitor_verifications (visitor_id, visit_at);
  CREATE INDEX IF NOT EXISTS idx_vis_verif_status ON visitor_verifications (registration_status, visit_at);

  CREATE TABLE IF NOT EXISTS gps_geocode_cache (
    cell_key TEXT PRIMARY KEY,
    geocode_json TEXT NOT NULL,
    places_json TEXT NOT NULL,
    cached_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS visitor_gps_profiles (
    visitor_id TEXT PRIMARY KEY,
    user_id TEXT,
    username TEXT,
    permission_status TEXT NOT NULL DEFAULT 'Location Not Shared',
    latitude REAL,
    longitude REAL,
    accuracy_meters REAL,
    accuracy_quality TEXT,
    altitude REAL,
    device_timestamp INTEGER,
    collected_at INTEGER NOT NULL,
    first_shared_at INTEGER,
    first_latitude REAL,
    first_longitude REAL,
    first_accuracy_meters REAL,
    first_area_name TEXT,
    country TEXT NOT NULL DEFAULT 'Unknown',
    state TEXT NOT NULL DEFAULT 'Unknown',
    district TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT 'Unknown',
    locality TEXT NOT NULL DEFAULT '',
    sub_locality TEXT NOT NULL DEFAULT '',
    neighbourhood TEXT NOT NULL DEFAULT '',
    road TEXT NOT NULL DEFAULT '',
    pin_code TEXT NOT NULL DEFAULT '',
    exact_area_name TEXT NOT NULL DEFAULT '',
    display_name TEXT NOT NULL DEFAULT '',
    nearest_landmark_name TEXT NOT NULL DEFAULT '',
    nearest_landmark_category TEXT NOT NULL DEFAULT '',
    nearest_landmark_distance_m REAL,
    nearest_landmark_lat REAL,
    nearest_landmark_lon REAL,
    nearby_places_json TEXT NOT NULL DEFAULT '[]',
    total_shares INTEGER NOT NULL DEFAULT 0,
    updated_at INTEGER NOT NULL
  );

  CREATE TABLE IF NOT EXISTS visitor_gps_history (
    id TEXT PRIMARY KEY,
    visitor_id TEXT NOT NULL,
    user_id TEXT,
    username TEXT,
    permission_status TEXT NOT NULL,
    latitude REAL,
    longitude REAL,
    accuracy_meters REAL,
    accuracy_quality TEXT,
    altitude REAL,
    device_timestamp INTEGER,
    collected_at INTEGER NOT NULL,
    country TEXT NOT NULL DEFAULT 'Unknown',
    state TEXT NOT NULL DEFAULT 'Unknown',
    district TEXT NOT NULL DEFAULT '',
    city TEXT NOT NULL DEFAULT 'Unknown',
    locality TEXT NOT NULL DEFAULT '',
    sub_locality TEXT NOT NULL DEFAULT '',
    neighbourhood TEXT NOT NULL DEFAULT '',
    road TEXT NOT NULL DEFAULT '',
    pin_code TEXT NOT NULL DEFAULT '',
    exact_area_name TEXT NOT NULL DEFAULT '',
    display_name TEXT NOT NULL DEFAULT '',
    nearest_landmark_name TEXT NOT NULL DEFAULT '',
    nearest_landmark_category TEXT NOT NULL DEFAULT '',
    nearest_landmark_distance_m REAL,
    nearby_places_json TEXT NOT NULL DEFAULT '[]'
  );

  CREATE INDEX IF NOT EXISTS idx_vis_gps_hist_vid ON visitor_gps_history (visitor_id, collected_at);
`);

for (const tbl of ['ip_geo_cache', 'visitor_locations', 'visitor_location_visits']) {
  const cols = new Set(db.prepare(`PRAGMA table_info(${tbl})`).all().map((c) => c.name));
  if (!cols.has('continent')) {
    db.exec(`ALTER TABLE ${tbl} ADD COLUMN continent TEXT NOT NULL DEFAULT 'Unknown'`);
  }
}

const deviceColumns = new Set(db.prepare(`PRAGMA table_info(visitor_devices)`).all().map((c) => c.name));
if (!deviceColumns.has('ip_masked')) {
  db.exec(`ALTER TABLE visitor_devices ADD COLUMN ip_masked TEXT`);
}
if (!deviceColumns.has('exact_model')) {
  db.exec(`ALTER TABLE visitor_devices ADD COLUMN exact_model TEXT NOT NULL DEFAULT 'Exact Model Not Available'`);
}

const matchColumns = new Set(db.prepare(`PRAGMA table_info(matches)`).all().map((c) => c.name));
if (!matchColumns.has('game_type')) {
  db.exec(`ALTER TABLE matches ADD COLUMN game_type TEXT NOT NULL DEFAULT 'ludo'`);
}
if (!deviceColumns.has('user_agent')) {
  db.exec(`ALTER TABLE visitor_devices ADD COLUMN user_agent TEXT NOT NULL DEFAULT ''`);
}

// Safe column migrations for existing databases
const userColumns = new Set(db.prepare(`PRAGMA table_info(users)`).all().map((c) => c.name));
const migrations = [
  ['full_name', `ALTER TABLE users ADD COLUMN full_name TEXT`],
  ['mobile', `ALTER TABLE users ADD COLUMN mobile TEXT`],
  ['photo_path', `ALTER TABLE users ADD COLUMN photo_path TEXT`],
  ['status', `ALTER TABLE users ADD COLUMN status TEXT NOT NULL DEFAULT 'active'`],
  ['role', `ALTER TABLE users ADD COLUMN role TEXT NOT NULL DEFAULT 'user'`],
  ['password_updated_at', `ALTER TABLE users ADD COLUMN password_updated_at INTEGER`],
  ['must_change_password', `ALTER TABLE users ADD COLUMN must_change_password INTEGER NOT NULL DEFAULT 0`],
  ['session_version', `ALTER TABLE users ADD COLUMN session_version INTEGER NOT NULL DEFAULT 1`],
  ['photo_status', `ALTER TABLE users ADD COLUMN photo_status TEXT`],
  ['linked_verification_id', `ALTER TABLE users ADD COLUMN linked_verification_id TEXT`],
];
for (const [col, sql] of migrations) {
  if (!userColumns.has(col)) {
    db.exec(sql);
  }
}
db.exec(`UPDATE users SET password_updated_at = created_at WHERE password_updated_at IS NULL`);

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
  photoStatus = null,
  linkedVerificationId = null,
  avatar = 'crown',
  status = 'active',
  role = 'user',
}) {
  const now = Date.now();
  const resolvedPhotoStatus = photoStatus || (photoPath ? 'Photo Captured' : 'Not Provided');
  const stmt = db.prepare(`
    INSERT INTO users (
      id, username, email, full_name, display_name, mobile,
      password_hash, photo_path, photo_status, linked_verification_id, avatar, status, role,
      password_updated_at, must_change_password, session_version,
      created_at, updated_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)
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
    resolvedPhotoStatus,
    linkedVerificationId,
    avatar,
    status,
    role,
    now,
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
           photo_status AS photoStatus,
           linked_verification_id AS linkedVerificationId,
           avatar,
           COALESCE(status, 'active') AS status,
           COALESCE(role, 'user') AS role,
           COALESCE(password_updated_at, created_at) AS passwordUpdatedAt,
           COALESCE(must_change_password, 0) AS mustChangePassword,
           COALESCE(session_version, 1) AS sessionVersion,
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
    photoStatus: row.photoStatus || (hasPhoto ? 'Photo Captured' : 'Not Provided'),
    linkedVerificationId: row.linkedVerificationId || null,
    photoUrl: hasPhoto ? `/api/users/${row.id}/photo` : null,
    avatar: row.avatar,
    status: row.status,
    role: row.role,
    passwordUpdatedAt: row.passwordUpdatedAt,
    mustChangePassword: Boolean(row.mustChangePassword),
    sessionVersion: row.sessionVersion,
    gamesPlayed: row.gamesPlayed,
    wins: row.wins,
    captures: row.captures,
    sixesRolled: row.sixesRolled,
    winStreak: row.winStreak,
    bestStreak: row.bestStreak,
    createdAt: row.createdAt,
  };
}

export function getUserSessionSecurity(id) {
  return db.prepare(`
    SELECT id, COALESCE(status, 'active') AS status,
           COALESCE(session_version, 1) AS sessionVersion,
           COALESCE(must_change_password, 0) AS mustChangePassword
    FROM users WHERE id = ?
  `).get(id) || null;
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

export function recordMatchResult({
  id,
  gameType = 'ludo',
  mode,
  roomCode = null,
  winnerId,
  winnerName,
  winnerColor,
  players,
  rankings,
  durationSeconds,
}) {
  const now = Date.now();
  const cleanGameType = gameType === 'snake_ladders' ? 'snake_ladders' : 'ludo';
  db.prepare(`
    INSERT INTO matches (id, game_type, mode, room_code, winner_id, winner_name, winner_color, players_json, rankings_json, duration_seconds, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    id,
    cleanGameType,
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
    gameType: row.game_type || 'ludo',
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
           photo_status AS photoStatus,
           linked_verification_id AS linkedVerificationId,
           avatar,
           COALESCE(status, 'active') AS status,
           COALESCE(role, 'user') AS role,
           games_played AS gamesPlayed, wins, captures, sixes_rolled AS sixesRolled,
           win_streak AS winStreak, best_streak AS bestStreak,
           created_at AS createdAt, updated_at AS updatedAt
    FROM users
    ORDER BY created_at DESC
  `).all();

  const linkedRows = db.prepare(`
    SELECT id, visitor_id AS visitorId, temp_session_id AS tempSessionId,
           photo_path AS photoPath, visit_at AS visitAt, verification_status AS verificationStatus,
           photo_status AS photoStatus, linked_user_id AS linkedUserId
    FROM visitor_verifications
    WHERE linked_user_id IS NOT NULL
  `).all();
  const linkedMap = new Map(linkedRows.map((v) => [v.linkedUserId, v]));

  return rows.map((r) => {
    const linked = linkedMap.get(r.id) || null;
    const hasPhoto = Boolean(r.photoPath);
    return {
      ...r,
      hasPhoto,
      photoStatus: r.photoStatus || (hasPhoto ? 'Photo Captured' : 'Not Provided'),
      photoUrl: hasPhoto ? `/api/users/${r.id}/photo` : null,
      linkedVerification: linked
        ? {
            id: linked.id,
            visitorId: linked.visitorId,
            tempSessionId: linked.tempSessionId,
            visitAt: linked.visitAt,
            verificationStatus: linked.verificationStatus,
            photoStatus: linked.photoStatus,
            hasVerificationPhoto: Boolean(linked.photoPath),
          }
        : null,
    };
  });
}

export function setUserStatus(id, status) {
  const clean = status === 'blocked' ? 'blocked' : 'active';
  db.prepare(`UPDATE users SET status = ?, updated_at = ? WHERE id = ?`).run(clean, Date.now(), id);
  return getUserById(id);
}

export function deleteUserById(id) {
  const existing = db.prepare(`SELECT photo_path AS photoPath FROM users WHERE id = ?`).get(id);
  if (!existing) return { deleted: false, photoPath: null };
  db.prepare(`DELETE FROM user_password_resets WHERE user_id = ?`).run(id);
  const res = db.prepare(`DELETE FROM users WHERE id = ?`).run(id);
  return { deleted: res.changes > 0, photoPath: existing.photoPath || null };
}

export function recordPasswordHistory({ id, userId, username, action, actor, details = '' }) {
  db.prepare(`
    INSERT INTO password_update_history (id, user_id, username, action, actor, details, created_at)
    VALUES (?, ?, ?, ?, ?, ?, ?)
  `).run(id, userId, username, action, actor, details, Date.now());
}

export function getPasswordUpdateHistory(limit = 150) {
  return db.prepare(`
    SELECT id, user_id AS userId, username, action, actor, details, created_at AS createdAt
    FROM password_update_history
    ORDER BY created_at DESC
    LIMIT ?
  `).all(limit);
}

export function createUserResetToken({ id, userId, tokenHash, expiresAt, createdBy = 'AMAN' }) {
  db.prepare(`UPDATE user_password_resets SET used = 1 WHERE user_id = ? AND used = 0`).run(userId);
  db.prepare(`
    INSERT INTO user_password_resets (id, user_id, token_hash, expires_at, used, created_by, created_at)
    VALUES (?, ?, ?, ?, 0, ?, ?)
  `).run(id, userId, tokenHash, expiresAt, createdBy, Date.now());
}

export function getValidUserResetToken(tokenHash) {
  const row = db.prepare(`
    SELECT r.id, r.user_id AS userId, r.expires_at AS expiresAt, r.used,
           u.username, COALESCE(u.full_name, u.display_name) AS fullName, u.email
    FROM user_password_resets r
    JOIN users u ON u.id = r.user_id
    WHERE r.token_hash = ?
  `).get(tokenHash);
  if (!row || row.used || row.expiresAt < Date.now()) return null;
  return row;
}

export function markUserResetTokenUsed(id) {
  db.prepare(`UPDATE user_password_resets SET used = 1 WHERE id = ?`).run(id);
}

export function updateUserPasswordAndRevoke({ userId, passwordHash, mustChangePassword = false }) {
  const now = Date.now();
  db.prepare(`
    UPDATE users
    SET password_hash = ?,
        password_updated_at = ?,
        must_change_password = ?,
        session_version = COALESCE(session_version, 1) + 1,
        updated_at = ?
    WHERE id = ?
  `).run(passwordHash, now, mustChangePassword ? 1 : 0, now, userId);
  return getUserById(userId);
}

export function setUserMustChangePassword(userId, mustChange) {
  db.prepare(`
    UPDATE users
    SET must_change_password = ?,
        updated_at = ?
    WHERE id = ?
  `).run(mustChange ? 1 : 0, Date.now(), userId);
  return getUserById(userId);
}

export function revokeUserSessions(userId) {
  db.prepare(`
    UPDATE users
    SET session_version = COALESCE(session_version, 1) + 1,
        updated_at = ?
    WHERE id = ?
  `).run(Date.now(), userId);
  return getUserById(userId);
}

export function getUsersPasswordOverview() {
  const now = Date.now();
  const rows = db.prepare(`
    SELECT u.id,
           COALESCE(u.full_name, u.display_name) AS fullName,
           u.username,
           u.email,
           COALESCE(u.status, 'active') AS status,
           COALESCE(u.password_updated_at, u.created_at) AS passwordUpdatedAt,
           COALESCE(u.must_change_password, 0) AS mustChangePassword,
           COALESCE(u.session_version, 1) AS sessionVersion,
           u.created_at AS createdAt,
           (
             SELECT MAX(r.expires_at)
             FROM user_password_resets r
             WHERE r.user_id = u.id AND r.used = 0 AND r.expires_at > ?
           ) AS pendingResetExpiresAt
    FROM users u
    ORDER BY u.created_at DESC
  `).all(now);

  return rows.map((r) => {
    const hasPendingReset = Boolean(r.pendingResetExpiresAt);
    const mustChange = Boolean(r.mustChangePassword);
    let passwordStatus = 'Active (Hashed)';
    if (mustChange) passwordStatus = 'Force Change Required';
    else if (hasPendingReset) passwordStatus = 'Reset Link Pending';

    return {
      id: r.id,
      fullName: r.fullName,
      username: r.username,
      email: r.email,
      status: r.status,
      passwordStatus,
      passwordUpdatedAt: r.passwordUpdatedAt,
      mustChangePassword: mustChange,
      hasPendingReset,
      pendingResetExpiresAt: r.pendingResetExpiresAt || null,
      sessionVersion: r.sessionVersion,
      createdAt: r.createdAt,
    };
  });
}

export function recordVisitorDevice({
  visitorId,
  brand = 'Unknown',
  phoneModel = 'Exact Model Not Available',
  exactModel = 'Exact Model Not Available',
  osName = 'Unknown',
  osVersion = '',
  browserName = 'Unknown',
  browserVersion = '',
  screenResolution = '',
  deviceType = 'Desktop / Laptop',
  userAgent = '',
  isRegistered = false,
  userId = null,
  username = null,
  syncOnly = false,
}) {
  const now = Date.now();
  const existing = db.prepare(`SELECT * FROM visitor_devices WHERE visitor_id = ?`).get(visitorId);

  const isBlankBrand = (v) => !v || v === 'Unknown' || v === 'Unknown Brand';
  const isBlankModel = (v) =>
    !v || v === 'Unknown' || v === 'Unknown Model' || v === 'Exact Model Not Available';
  const isBlankOs = (v) => !v || v === 'Unknown' || v === 'Unknown OS';
  const isBlankBrowser = (v) => !v || v === 'Unknown' || v === 'Unknown Browser';

  if (!existing) {
    db.prepare(`
      INSERT INTO visitor_devices (
        visitor_id, brand, phone_model, exact_model, os_name, os_version,
        browser_name, browser_version, screen_resolution, device_type, user_agent,
        first_visit_at, last_visit_at, visit_count, is_registered, user_id, username
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?, ?)
    `).run(
      visitorId,
      brand,
      phoneModel,
      exactModel,
      osName,
      osVersion,
      browserName,
      browserVersion,
      screenResolution,
      deviceType,
      userAgent,
      now,
      now,
      isRegistered ? 1 : 0,
      userId,
      username
    );
  } else {
    const nextBrand = !isBlankBrand(brand) ? brand : existing.brand;
    const nextModel = !isBlankModel(phoneModel) ? phoneModel : existing.phone_model;
    const nextExactModel = !isBlankModel(exactModel) ? exactModel : (existing.exact_model || nextModel);
    const nextOs = !isBlankOs(osName) ? osName : existing.os_name;
    const nextOsVer = osVersion || existing.os_version;
    const nextBrowser = !isBlankBrowser(browserName) ? browserName : existing.browser_name;
    const nextBrowserVer = browserVersion || existing.browser_version;
    const nextScreen = screenResolution || existing.screen_resolution;
    const nextType = deviceType && deviceType !== 'Unknown' ? deviceType : existing.device_type;
    const nextUa = userAgent || existing.user_agent || '';
    const nextRegistered = isRegistered || existing.is_registered ? 1 : 0;
    const nextUserId = userId || existing.user_id;
    const nextUsername = username || existing.username;

    db.prepare(`
      UPDATE visitor_devices
      SET brand = ?,
          phone_model = ?,
          exact_model = ?,
          os_name = ?,
          os_version = ?,
          browser_name = ?,
          browser_version = ?,
          screen_resolution = ?,
          device_type = ?,
          user_agent = ?,
          last_visit_at = ?,
          visit_count = visit_count + ?,
          is_registered = ?,
          user_id = ?,
          username = ?
      WHERE visitor_id = ?
    `).run(
      nextBrand,
      nextModel,
      nextExactModel,
      nextOs,
      nextOsVer,
      nextBrowser,
      nextBrowserVer,
      nextScreen,
      nextType,
      nextUa,
      now,
      syncOnly ? 0 : 1,
      nextRegistered,
      nextUserId,
      nextUsername,
      visitorId
    );
  }

  return getVisitorDeviceById(visitorId);
}

export function linkVisitorDeviceToUser(visitorId, userId, username) {
  if (!visitorId || !userId || !username) return null;
  const now = Date.now();
  db.prepare(`
    UPDATE visitor_devices
    SET is_registered = 1,
        user_id = COALESCE(user_id, ?),
        username = COALESCE(username, ?),
        last_visit_at = ?
    WHERE visitor_id = ?
  `).run(userId, username, now, visitorId);
  db.prepare(`
    UPDATE visitor_locations
    SET user_id = COALESCE(user_id, ?),
        username = COALESCE(username, ?)
    WHERE visitor_id = ?
  `).run(userId, username, visitorId);
  db.prepare(`
    UPDATE visitor_sessions
    SET user_id = COALESCE(user_id, ?),
        username = COALESCE(username, ?)
    WHERE visitor_id = ?
  `).run(userId, username, visitorId);
  return getVisitorDeviceById(visitorId);
}

export function getVisitorDeviceById(visitorId) {
  const row = db.prepare(`
    SELECT visitor_id AS visitorId,
           brand,
           phone_model AS phoneModel,
           COALESCE(NULLIF(exact_model, ''), phone_model) AS exactModel,
           os_name AS osName,
           os_version AS osVersion,
           browser_name AS browserName,
           browser_version AS browserVersion,
           screen_resolution AS screenResolution,
           device_type AS deviceType,
           COALESCE(user_agent, '') AS userAgent,
           first_visit_at AS firstVisitAt,
           last_visit_at AS lastVisitAt,
           visit_count AS visitCount,
           is_registered AS isRegistered,
           user_id AS userId,
           username
    FROM visitor_devices
    WHERE visitor_id = ?
  `).get(visitorId);
  if (!row) return null;
  return { ...row, isRegistered: Boolean(row.isRegistered) };
}

export function getAllVisitorDevices(limit = 500) {
  const rows = db.prepare(`
    SELECT visitor_id AS visitorId,
           brand,
           phone_model AS phoneModel,
           COALESCE(NULLIF(exact_model, ''), phone_model) AS exactModel,
           os_name AS osName,
           os_version AS osVersion,
           browser_name AS browserName,
           browser_version AS browserVersion,
           screen_resolution AS screenResolution,
           device_type AS deviceType,
           COALESCE(user_agent, '') AS userAgent,
           first_visit_at AS firstVisitAt,
           last_visit_at AS lastVisitAt,
           visit_count AS visitCount,
           is_registered AS isRegistered,
           user_id AS userId,
           username
    FROM visitor_devices
    ORDER BY last_visit_at DESC
    LIMIT ?
  `).all(limit);
  return rows.map((r) => ({ ...r, isRegistered: Boolean(r.isRegistered) }));
}

export function getVisitorDeviceStats() {
  const devices = getAllVisitorDevices(1000);
  let newVisitors = 0;
  let returningVisitors = 0;
  let mobileCount = 0;
  let androidPhoneCount = 0;
  let iphoneCount = 0;
  let tabletCount = 0;
  let desktopCount = 0;
  let androidCount = 0;
  let iosCount = 0;
  let otherOsCount = 0;
  let registeredCount = 0;
  let guestCount = 0;

  const modelCounts = new Map();
  const brandCounts = new Map();

  for (const d of devices) {
    if (d.visitCount <= 1) newVisitors += 1;
    else returningVisitors += 1;

    if (d.deviceType === 'Android Phone') {
      mobileCount += 1;
      androidPhoneCount += 1;
    } else if (d.deviceType === 'iPhone') {
      mobileCount += 1;
      iphoneCount += 1;
    } else if (d.deviceType === 'Mobile') {
      mobileCount += 1;
    } else if (d.deviceType === 'Tablet') {
      tabletCount += 1;
    } else {
      desktopCount += 1;
    }

    if (d.osName === 'Android') androidCount += 1;
    else if (d.osName === 'iOS') iosCount += 1;
    else otherOsCount += 1;

    if (d.isRegistered) registeredCount += 1;
    else guestCount += 1;

    const modelDisplay = d.exactModel && d.exactModel !== 'Exact Model Not Available' ? d.exactModel : d.phoneModel;
    if (
      modelDisplay &&
      modelDisplay !== 'Unknown Model' &&
      modelDisplay !== 'Exact Model Not Available' &&
      modelDisplay !== 'Unknown' &&
      !modelDisplay.includes('Exact Model Not Available')
    ) {
      const key = `${d.brand}|||${d.phoneModel}|||${modelDisplay}`;
      modelCounts.set(key, (modelCounts.get(key) || 0) + 1);
    }
    if (d.brand && d.brand !== 'Unknown Brand' && d.brand !== 'Unknown') {
      brandCounts.set(d.brand, (brandCounts.get(d.brand) || 0) + 1);
    }
  }

  const topModels = Array.from(modelCounts.entries())
    .map(([key, count]) => {
      const [brand, phoneModel, exactModel] = key.split('|||');
      return { brand, phoneModel, exactModel, count };
    })
    .sort((a, b) => b.count - a.count)
    .slice(0, 6);

  const topBrands = Array.from(brandCounts.entries())
    .map(([brand, count]) => ({ brand, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 8);

  return {
    totalVisitors: devices.length,
    newVisitors,
    returningVisitors,
    mobileCount,
    androidPhoneCount,
    iphoneCount,
    tabletCount,
    desktopCount,
    androidCount,
    iosCount,
    otherOsCount,
    registeredCount,
    guestCount,
    topModels,
    topBrands,
  };
}

export function sweepStaleVisitorSessions(staleMs = 35000) {
  const cutoff = Date.now() - staleMs;
  db.prepare(`
    UPDATE visitor_sessions
    SET is_active = 0,
        ended_at = COALESCE(ended_at, last_heartbeat_at)
    WHERE is_active = 1 AND last_heartbeat_at < ?
  `).run(cutoff);
}

export function startVisitorSession({
  sessionId,
  visitorId,
  userId = null,
  username = null,
  deviceModel = 'Unknown Model',
  brand = 'Unknown Brand',
  ipMasked = null,
  currentPage = 'home',
}) {
  const now = Date.now();
  const existing = db.prepare(`SELECT * FROM visitor_sessions WHERE session_id = ?`).get(sessionId);
  if (existing) {
    db.prepare(`
      UPDATE visitor_sessions
      SET user_id = COALESCE(?, user_id),
          username = COALESCE(?, username),
          device_model = COALESCE(NULLIF(?, 'Unknown Model'), device_model),
          brand = COALESCE(NULLIF(?, 'Unknown Brand'), brand),
          ip_masked = COALESCE(?, ip_masked),
          last_heartbeat_at = ?,
          is_active = 1,
          is_paused = 0,
          current_page = ?
      WHERE session_id = ?
    `).run(userId, username, deviceModel, brand, ipMasked, now, currentPage, sessionId);
  } else {
    db.prepare(`
      INSERT INTO visitor_sessions (
        session_id, visitor_id, user_id, username, device_model, brand, ip_masked,
        started_at, ended_at, last_heartbeat_at, active_ms, inactive_ms, total_ms,
        is_active, is_paused, current_page, page_durations_json
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 0, 0, 1, 0, ?, '{}')
    `).run(sessionId, visitorId, userId, username, deviceModel, brand, ipMasked, now, now, now, currentPage);
  }

  if (ipMasked) {
    db.prepare(`UPDATE visitor_devices SET ip_masked = ? WHERE visitor_id = ?`).run(ipMasked, visitorId);
  }

  return db.prepare(`SELECT * FROM visitor_sessions WHERE session_id = ?`).get(sessionId);
}

export function heartbeatVisitorSession({
  sessionId,
  visitorId,
  userId = null,
  username = null,
  activeMs = 0,
  inactiveMs = 0,
  isPaused = false,
  currentPage = 'home',
  pageDurations = {},
  isEnding = false,
}) {
  const now = Date.now();
  const existing = db.prepare(`SELECT * FROM visitor_sessions WHERE session_id = ?`).get(sessionId);
  const safeActive = Math.max(0, Math.round(Number(activeMs) || 0));
  const safeInactive = Math.max(0, Math.round(Number(inactiveMs) || 0));
  const finalActive = existing ? Math.max(existing.active_ms, safeActive) : safeActive;
  const finalInactive = existing ? Math.max(existing.inactive_ms, safeInactive) : safeInactive;
  const totalMs = finalActive + finalInactive;
  const cleanJson = JSON.stringify(pageDurations && typeof pageDurations === 'object' ? pageDurations : {});

  if (!existing) {
    db.prepare(`
      INSERT INTO visitor_sessions (
        session_id, visitor_id, user_id, username, started_at, ended_at,
        last_heartbeat_at, active_ms, inactive_ms, total_ms,
        is_active, is_paused, current_page, page_durations_json
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      sessionId,
      visitorId,
      userId,
      username,
      now - totalMs,
      now,
      now,
      finalActive,
      finalInactive,
      totalMs,
      isEnding ? 0 : 1,
      isPaused ? 1 : 0,
      currentPage,
      cleanJson
    );
  } else {
    db.prepare(`
      UPDATE visitor_sessions
      SET user_id = COALESCE(?, user_id),
          username = COALESCE(?, username),
          ended_at = ?,
          last_heartbeat_at = ?,
          active_ms = ?,
          inactive_ms = ?,
          total_ms = ?,
          is_active = ?,
          is_paused = ?,
          current_page = ?,
          page_durations_json = ?
      WHERE session_id = ?
    `).run(
      userId,
      username,
      now,
      now,
      finalActive,
      finalInactive,
      totalMs,
      isEnding ? 0 : 1,
      isPaused ? 1 : 0,
      currentPage,
      cleanJson,
      sessionId
    );
  }

  db.prepare(`UPDATE visitor_devices SET last_visit_at = ? WHERE visitor_id = ?`).run(now, visitorId);
  return db.prepare(`SELECT * FROM visitor_sessions WHERE session_id = ?`).get(sessionId);
}

function parsePageDurations(jsonStr) {
  try {
    const obj = JSON.parse(jsonStr || '{}');
    return obj && typeof obj === 'object' ? obj : {};
  } catch {
    return {};
  }
}

export function getActivityAnalyticsOverview() {
  sweepStaleVisitorSessions();

  const devices = getAllVisitorDevices(1000);
  const sessions = db.prepare(`
    SELECT session_id AS sessionId, visitor_id AS visitorId, user_id AS userId, username,
           device_model AS deviceModel, brand, ip_masked AS ipMasked,
           started_at AS startedAt, ended_at AS endedAt, last_heartbeat_at AS lastHeartbeatAt,
           active_ms AS activeMs, inactive_ms AS inactiveMs, total_ms AS totalMs,
           is_active AS isActive, is_paused AS isPaused, current_page AS currentPage,
           page_durations_json AS pageDurationsJson
    FROM visitor_sessions
    ORDER BY started_at DESC
  `).all();

  const byVisitor = new Map();
  let totalEngagementMs = 0;
  let totalSessionDurationSum = 0;

  for (const s of sessions) {
    totalEngagementMs += s.activeMs;
    totalSessionDurationSum += s.totalMs;
    if (!byVisitor.has(s.visitorId)) byVisitor.set(s.visitorId, []);
    byVisitor.get(s.visitorId).push(s);
  }

  const activeSessions = sessions
    .filter((s) => s.isActive === 1)
    .map((s) => ({
      sessionId: s.sessionId,
      visitorId: s.visitorId,
      userId: s.userId,
      username: s.username,
      deviceModel: s.deviceModel,
      brand: s.brand,
      ipMasked: s.ipMasked,
      startedAt: s.startedAt,
      lastHeartbeatAt: s.lastHeartbeatAt,
      activeMs: s.activeMs,
      inactiveMs: s.inactiveMs,
      totalMs: s.totalMs,
      isPaused: Boolean(s.isPaused),
      currentPage: s.currentPage,
    }));

  const activeVisitorIds = new Set(activeSessions.map((s) => s.visitorId));

  // Combine registered devices + any session-only visitors
  const visitorIds = new Set(devices.map((d) => d.visitorId));
  for (const vid of byVisitor.keys()) visitorIds.add(vid);

  const deviceMap = new Map(devices.map((d) => [d.visitorId, d]));
  const visitorRows = [];
  let newVisitors = 0;
  let returningVisitors = 0;

  for (const vid of visitorIds) {
    const dev = deviceMap.get(vid);
    const vSessions = byVisitor.get(vid) || [];
    const totalVisits = Math.max(dev?.visitCount || 0, vSessions.length);
    if (totalVisits <= 1) newVisitors += 1;
    else returningVisitors += 1;

    let totalTimeMs = 0;
    let totalActiveMs = 0;
    let totalInactiveMs = 0;
    let latestUserId = dev?.userId || null;
    let latestUsername = dev?.username || null;
    let latestIp = dev?.ipMasked || null;
    let firstVisitAt = dev?.firstVisitAt || Date.now();
    let lastVisitAt = dev?.lastVisitAt || 0;

    for (const s of vSessions) {
      totalTimeMs += s.totalMs;
      totalActiveMs += s.activeMs;
      totalInactiveMs += s.inactiveMs;
      if (s.userId && !latestUserId) latestUserId = s.userId;
      if (s.username && !latestUsername) latestUsername = s.username;
      if (s.ipMasked && !latestIp) latestIp = s.ipMasked;
      if (s.startedAt < firstVisitAt) firstVisitAt = s.startedAt;
      if ((s.endedAt || s.lastHeartbeatAt) > lastVisitAt) lastVisitAt = s.endedAt || s.lastHeartbeatAt;
    }

    const sessionDivisor = vSessions.length > 0 ? vSessions.length : Math.max(1, totalVisits);
    visitorRows.push({
      visitorId: vid,
      userId: latestUserId,
      username: latestUsername,
      isRegistered: Boolean(dev?.isRegistered || latestUserId),
      brand: dev?.brand || vSessions[0]?.brand || 'Unknown Brand',
      deviceModel: dev?.phoneModel || vSessions[0]?.deviceModel || 'Unknown Model',
      ipMasked: latestIp,
      firstVisitAt,
      lastVisitAt: lastVisitAt || firstVisitAt,
      totalVisits,
      sessionCount: vSessions.length,
      totalTimeMs,
      totalActiveMs,
      totalInactiveMs,
      avgSessionMs: Math.round(totalTimeMs / sessionDivisor),
      isCurrentlyActive: activeVisitorIds.has(vid),
    });
  }

  visitorRows.sort((a, b) => b.lastVisitAt - a.lastVisitAt);

  const totalVisits = Math.max(
    sessions.length,
    visitorRows.reduce((sum, r) => sum + r.totalVisits, 0)
  );
  const averageTimeSpentMs =
    sessions.length > 0 ? Math.round(totalSessionDurationSum / sessions.length) : 0;

  return {
    stats: {
      totalVisitors: visitorRows.length,
      currentlyActiveVisitors: activeVisitorIds.size,
      totalVisits,
      averageTimeSpentMs,
      totalEngagementMs,
      totalTimeAllMs: totalSessionDurationSum,
      newVisitors,
      returningVisitors,
    },
    activeSessions,
    visitors: visitorRows,
  };
}

export function getVisitorDetailedAnalytics(visitorId) {
  sweepStaleVisitorSessions();
  const device = getVisitorDeviceById(visitorId);
  const sessions = db.prepare(`
    SELECT session_id AS sessionId, visitor_id AS visitorId, user_id AS userId, username,
           device_model AS deviceModel, brand, ip_masked AS ipMasked,
           started_at AS startedAt, ended_at AS endedAt, last_heartbeat_at AS lastHeartbeatAt,
           active_ms AS activeMs, inactive_ms AS inactiveMs, total_ms AS totalMs,
           is_active AS isActive, is_paused AS isPaused, current_page AS currentPage,
           page_durations_json AS pageDurationsJson
    FROM visitor_sessions
    WHERE visitor_id = ?
    ORDER BY started_at DESC
  `).all(visitorId);

  if (!device && sessions.length === 0) return null;

  const now = new Date();
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

  let todayMs = 0;
  let weekMs = 0;
  let monthMs = 0;
  let lifetimeMs = 0;
  let activeLifetimeMs = 0;
  let inactiveLifetimeMs = 0;
  let longestVisitMs = 0;
  let shortestVisitMs = sessions.length > 0 ? Infinity : 0;

  const pageMap = new Map();
  const dayMap = new Map();

  const parsedSessions = sessions.map((s) => {
    const pageDurations = parsePageDurations(s.pageDurationsJson);
    lifetimeMs += s.totalMs;
    activeLifetimeMs += s.activeMs;
    inactiveLifetimeMs += s.inactiveMs;
    if (s.startedAt >= startOfToday) todayMs += s.totalMs;
    if (s.startedAt >= startOfWeek) weekMs += s.totalMs;
    if (s.startedAt >= startOfMonth) monthMs += s.totalMs;
    if (s.totalMs > longestVisitMs) longestVisitMs = s.totalMs;
    if (s.totalMs < shortestVisitMs) shortestVisitMs = s.totalMs;

    for (const [page, ms] of Object.entries(pageDurations)) {
      pageMap.set(page, (pageMap.get(page) || 0) + (Number(ms) || 0));
    }

    const dayKey = new Date(s.startedAt).toISOString().slice(0, 10);
    const prevDay = dayMap.get(dayKey) || { date: dayKey, count: 0, totalMs: 0 };
    prevDay.count += 1;
    prevDay.totalMs += s.totalMs;
    dayMap.set(dayKey, prevDay);

    return {
      sessionId: s.sessionId,
      startedAt: s.startedAt,
      endedAt: s.endedAt || s.lastHeartbeatAt,
      activeMs: s.activeMs,
      inactiveMs: s.inactiveMs,
      totalMs: s.totalMs,
      isActive: s.isActive === 1,
      isPaused: s.isPaused === 1,
      currentPage: s.currentPage,
      pageDurations,
    };
  });

  if (shortestVisitMs === Infinity) shortestVisitMs = 0;

  const pageBreakdown = Array.from(pageMap.entries())
    .map(([page, durationMs]) => ({ page, durationMs }))
    .sort((a, b) => b.durationMs - a.durationMs);

  const visitsPerDay = Array.from(dayMap.values()).sort((a, b) => b.date.localeCompare(a.date));

  const totalVisits = Math.max(device?.visitCount || 0, parsedSessions.length);
  const avgVisitMs = parsedSessions.length > 0 ? Math.round(lifetimeMs / parsedSessions.length) : 0;

  return {
    visitor: {
      visitorId,
      userId: device?.userId || sessions[0]?.userId || null,
      username: device?.username || sessions[0]?.username || null,
      isRegistered: Boolean(device?.isRegistered || sessions.some((s) => s.userId)),
      brand: device?.brand || sessions[0]?.brand || 'Unknown Brand',
      deviceModel: device?.phoneModel || sessions[0]?.deviceModel || 'Unknown Model',
      osName: device?.osName || 'Unknown OS',
      osVersion: device?.osVersion || '',
      browserName: device?.browserName || 'Unknown Browser',
      browserVersion: device?.browserVersion || '',
      ipMasked: device?.ipMasked || sessions[0]?.ipMasked || null,
      firstVisitAt: device?.firstVisitAt || sessions[sessions.length - 1]?.startedAt || Date.now(),
      lastVisitAt: device?.lastVisitAt || sessions[0]?.endedAt || Date.now(),
      totalVisits,
    },
    metrics: {
      todayMs,
      weekMs,
      monthMs,
      lifetimeMs,
      activeLifetimeMs,
      inactiveLifetimeMs,
      avgVisitMs,
      longestVisitMs,
      shortestVisitMs,
    },
    pageBreakdown,
    visitsPerDay,
    sessions: parsedSessions,
  };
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
    gameType: row.game_type || 'ludo',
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

export function getCachedGeoByIpHash(ipHash, ttlMs = 24 * 60 * 60 * 1000) {
  const row = db.prepare(`SELECT * FROM ip_geo_cache WHERE ip_hash = ?`).get(ipHash);
  if (!row) return null;
  if (Date.now() - row.cached_at > ttlMs) return null;
  return {
    country: row.country,
    countryCode: row.country_code,
    continent: row.continent || resolveContinent({ countryCode: row.country_code, country: row.country }),
    state: row.state,
    region: row.region,
    city: row.city,
    latitude: row.latitude,
    longitude: row.longitude,
    isp: row.isp,
    timezone: row.timezone,
    isProxy: Boolean(row.is_proxy),
    isLocal: Boolean(row.is_local),
    provider: row.provider,
    geoStatus: row.geo_status,
    cachedAt: row.cached_at,
  };
}

export function saveCachedGeoByIpHash(ipHash, geo) {
  const now = Date.now();
  const continent = resolveContinent({
    countryCode: geo.countryCode || '',
    country: geo.country || 'Unknown',
    rawContinent: geo.continent || '',
  });
  db.prepare(`
    INSERT INTO ip_geo_cache (
      ip_hash, country, country_code, continent, state, region, city,
      latitude, longitude, isp, timezone, is_proxy, is_local, provider, geo_status, cached_at
    )
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    ON CONFLICT(ip_hash) DO UPDATE SET
      country = excluded.country,
      country_code = excluded.country_code,
      continent = excluded.continent,
      state = excluded.state,
      region = excluded.region,
      city = excluded.city,
      latitude = excluded.latitude,
      longitude = excluded.longitude,
      isp = excluded.isp,
      timezone = excluded.timezone,
      is_proxy = excluded.is_proxy,
      is_local = excluded.is_local,
      provider = excluded.provider,
      geo_status = excluded.geo_status,
      cached_at = excluded.cached_at
  `).run(
    ipHash,
    geo.country || 'Unknown',
    geo.countryCode || '',
    continent,
    geo.state || 'Unknown',
    geo.region || '',
    geo.city || 'Unknown',
    geo.latitude ?? null,
    geo.longitude ?? null,
    geo.isp || 'Unknown',
    geo.timezone || '',
    geo.isProxy ? 1 : 0,
    geo.isLocal ? 1 : 0,
    geo.provider || '',
    geo.geoStatus || 'resolved',
    now
  );
}

export function recordVisitorLocation({
  visitEventId,
  visitorId,
  ipMasked = 'Unknown',
  country = 'Unknown',
  countryCode = '',
  continent = '',
  state = 'Unknown',
  region = '',
  city = 'Unknown',
  latitude = null,
  longitude = null,
  isp = 'Unknown',
  timezone = '',
  isProxy = false,
  isLocal = false,
  geoStatus = 'resolved',
  deviceModel = 'Unknown Model',
  brand = 'Unknown Brand',
  osName = 'Unknown OS',
  osVersion = '',
  browserName = 'Unknown Browser',
  browserVersion = '',
  userId = null,
  username = null,
  syncOnly = false,
}) {
  const now = Date.now();
  const resolvedContinent = resolveContinent({ countryCode, country, rawContinent: continent });
  const existing = db.prepare(`SELECT * FROM visitor_locations WHERE visitor_id = ?`).get(visitorId);

  if (existing) {
    // Only overwrite a valid resolved location with another resolved location (or keep prior valid location if lookup temporarily failed)
    const keepExistingLocation = geoStatus === 'unavailable' && existing.geo_status !== 'unavailable';
    db.prepare(`
      UPDATE visitor_locations
      SET ip_masked = ?,
          country = ?,
          country_code = ?,
          continent = ?,
          state = ?,
          region = ?,
          city = ?,
          latitude = ?,
          longitude = ?,
          isp = ?,
          timezone = ?,
          is_proxy = ?,
          is_local = ?,
          geo_status = ?,
          device_model = COALESCE(NULLIF(?, 'Unknown Model'), device_model),
          brand = COALESCE(NULLIF(?, 'Unknown Brand'), brand),
          os_name = COALESCE(NULLIF(?, 'Unknown OS'), os_name),
          os_version = COALESCE(NULLIF(?, ''), os_version),
          browser_name = COALESCE(NULLIF(?, 'Unknown Browser'), browser_name),
          browser_version = COALESCE(NULLIF(?, ''), browser_version),
          user_id = COALESCE(?, user_id),
          username = COALESCE(?, username),
          last_visit_at = ?,
          total_visits = total_visits + ?
      WHERE visitor_id = ?
    `).run(
      ipMasked || existing.ip_masked,
      keepExistingLocation ? existing.country : country,
      keepExistingLocation ? existing.country_code : countryCode,
      keepExistingLocation ? (existing.continent || resolvedContinent) : resolvedContinent,
      keepExistingLocation ? existing.state : state,
      keepExistingLocation ? existing.region : region,
      keepExistingLocation ? existing.city : city,
      keepExistingLocation ? existing.latitude : latitude,
      keepExistingLocation ? existing.longitude : longitude,
      keepExistingLocation ? existing.isp : isp,
      keepExistingLocation ? existing.timezone : timezone,
      keepExistingLocation ? existing.is_proxy : isProxy ? 1 : 0,
      keepExistingLocation ? existing.is_local : isLocal ? 1 : 0,
      keepExistingLocation ? existing.geo_status : geoStatus,
      deviceModel,
      brand,
      osName,
      osVersion,
      browserName,
      browserVersion,
      userId,
      username,
      now,
      syncOnly ? 0 : 1,
      visitorId
    );
  } else {
    db.prepare(`
      INSERT INTO visitor_locations (
        visitor_id, ip_masked, country, country_code, continent, state, region, city,
        latitude, longitude, isp, timezone, is_proxy, is_local, geo_status,
        device_model, brand, os_name, os_version, browser_name, browser_version,
        user_id, username, first_visit_at, last_visit_at, total_visits
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
    `).run(
      visitorId,
      ipMasked,
      country,
      countryCode,
      resolvedContinent,
      state,
      region,
      city,
      latitude,
      longitude,
      isp,
      timezone,
      isProxy ? 1 : 0,
      isLocal ? 1 : 0,
      geoStatus,
      deviceModel,
      brand,
      osName,
      osVersion,
      browserName,
      browserVersion,
      userId,
      username,
      now,
      now
    );
  }

  if (!syncOnly && visitEventId) {
    db.prepare(`
      INSERT INTO visitor_location_visits (
        id, visitor_id, ip_masked, country, country_code, continent, state, region, city,
        latitude, longitude, isp, timezone, is_proxy, is_local, geo_status,
        user_id, username, visited_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      visitEventId,
      visitorId,
      ipMasked,
      country,
      countryCode,
      resolvedContinent,
      state,
      region,
      city,
      latitude,
      longitude,
      isp,
      timezone,
      isProxy ? 1 : 0,
      isLocal ? 1 : 0,
      geoStatus,
      userId,
      username,
      now
    );
  } else if (userId || username) {
    db.prepare(`
      UPDATE visitor_location_visits
      SET user_id = COALESCE(user_id, ?),
          username = COALESCE(username, ?)
      WHERE visitor_id = ?
    `).run(userId, username, visitorId);
  }

  return db.prepare(`SELECT * FROM visitor_locations WHERE visitor_id = ?`).get(visitorId);
}

function getRangeBounds(range, startDate, endDate) {
  const now = new Date();
  let minTs = 0;
  let maxTs = Number.MAX_SAFE_INTEGER;
  if (range === 'today') {
    minTs = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  } else if (range === '7d') {
    minTs = Date.now() - 7 * 24 * 60 * 60 * 1000;
  } else if (range === '30d') {
    minTs = Date.now() - 30 * 24 * 60 * 60 * 1000;
  } else if (range === 'custom') {
    if (startDate) {
      const parsedStart = new Date(`${startDate}T00:00:00`).getTime();
      if (!Number.isNaN(parsedStart)) minTs = parsedStart;
    }
    if (endDate) {
      const parsedEnd = new Date(`${endDate}T23:59:59.999`).getTime();
      if (!Number.isNaN(parsedEnd)) maxTs = parsedEnd;
    }
  }
  return { minTs, maxTs };
}

export function getVisitorLocationAnalytics({
  country = 'all',
  state = 'all',
  city = 'all',
  range = 'all',
  startDate = '',
  endDate = '',
  search = '',
} = {}) {
  sweepStaleVisitorSessions();
  const activeRows = db.prepare(`SELECT DISTINCT visitor_id AS visitorId FROM visitor_sessions WHERE is_active = 1`).all();
  const activeSet = new Set(activeRows.map((r) => r.visitorId));

  const allProfiles = db.prepare(`
    SELECT visitor_id AS visitorId,
           ip_masked AS ipMasked,
           country,
           country_code AS countryCode,
           state,
           region,
           city,
           latitude,
           longitude,
           isp,
           timezone,
           is_proxy AS isProxy,
           is_local AS isLocal,
           geo_status AS geoStatus,
           device_model AS deviceModel,
           brand,
           os_name AS osName,
           os_version AS osVersion,
           browser_name AS browserName,
           browser_version AS browserVersion,
           user_id AS userId,
           username,
           first_visit_at AS firstVisitAt,
           last_visit_at AS lastVisitAt,
           total_visits AS totalVisits
    FROM visitor_locations
    ORDER BY last_visit_at DESC
  `).all();

  const { minTs, maxTs } = getRangeBounds(range, startDate, endDate);
  const hasDateFilter = range && range !== 'all';

  let visitCountByVisitor = null;
  if (hasDateFilter) {
    const visitRows = db.prepare(`
      SELECT visitor_id AS visitorId, COUNT(*) AS cnt, MAX(visited_at) AS latestAt
      FROM visitor_location_visits
      WHERE visited_at >= ? AND visited_at <= ?
      GROUP BY visitor_id
    `).all(minTs, maxTs);
    visitCountByVisitor = new Map(visitRows.map((r) => [r.visitorId, { cnt: r.cnt, latestAt: r.latestAt }]));
  }

  // Distinct dropdown options from all profiles (unfiltered except date if active)
  const dateScopedProfiles = hasDateFilter
    ? allProfiles.filter((p) => visitCountByVisitor.has(p.visitorId) || (p.lastVisitAt >= minTs && p.lastVisitAt <= maxTs))
    : allProfiles;

  const countriesSet = new Set();
  const statesSet = new Set();
  const citiesSet = new Set();
  for (const p of dateScopedProfiles) {
    if (p.country && p.country !== 'Unknown') countriesSet.add(p.country);
    if (p.state && p.state !== 'Unknown') statesSet.add(p.state);
    if (p.city && p.city !== 'Unknown') citiesSet.add(p.city);
  }

  const q = String(search || '').trim().toLowerCase();
  const filtered = dateScopedProfiles
    .map((p) => {
      const rangeInfo = visitCountByVisitor?.get(p.visitorId);
      return {
        ...p,
        isProxy: Boolean(p.isProxy),
        isLocal: Boolean(p.isLocal),
        isCurrentlyActive: activeSet.has(p.visitorId),
        filteredVisits: hasDateFilter ? (rangeInfo?.cnt || 1) : p.totalVisits,
      };
    })
    .filter((p) => {
      if (country && country !== 'all' && p.country !== country) return false;
      if (state && state !== 'all' && p.state !== state) return false;
      if (city && city !== 'all' && p.city !== city) return false;
      if (q) {
        const hay = `${p.visitorId} ${p.username || ''} ${p.country} ${p.state} ${p.city} ${p.ipMasked} ${p.isp}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  const countryAgg = new Map();
  const stateAgg = new Map();
  const indiaStateAgg = new Map();
  const cityAgg = new Map();
  let activeMatchingCount = 0;

  for (const p of filtered) {
    if (p.isCurrentlyActive) activeMatchingCount += 1;
    const isMeaningfulLoc = p.country && p.country !== 'Unknown' && p.country !== 'Local Network';

    if (p.country && p.country !== 'Unknown') {
      const prevC = countryAgg.get(p.country) || {
        country: p.country,
        countryCode: p.countryCode,
        visitorCount: 0,
        visitCount: 0,
      };
      prevC.visitorCount += 1;
      prevC.visitCount += p.filteredVisits;
      countryAgg.set(p.country, prevC);
    }

    if (p.state && p.state !== 'Unknown' && isMeaningfulLoc) {
      const stKey = `${p.country}|||${p.state}`;
      const prevS = stateAgg.get(stKey) || {
        country: p.country,
        countryCode: p.countryCode,
        state: p.state,
        visitorCount: 0,
        visitCount: 0,
      };
      prevS.visitorCount += 1;
      prevS.visitCount += p.filteredVisits;
      stateAgg.set(stKey, prevS);

      if (p.countryCode === 'IN' || p.country === 'India') {
        const prevIn = indiaStateAgg.get(p.state) || {
          state: p.state,
          visitorCount: 0,
          visitCount: 0,
        };
        prevIn.visitorCount += 1;
        prevIn.visitCount += p.filteredVisits;
        indiaStateAgg.set(p.state, prevIn);
      }
    }

    if (p.city && p.city !== 'Unknown' && isMeaningfulLoc) {
      const ctKey = `${p.country}|||${p.state}|||${p.city}`;
      const prevCt = cityAgg.get(ctKey) || {
        country: p.country,
        state: p.state,
        city: p.city,
        visitorCount: 0,
        visitCount: 0,
      };
      prevCt.visitorCount += 1;
      prevCt.visitCount += p.filteredVisits;
      cityAgg.set(ctKey, prevCt);
    }
  }

  // Also compute global India state map counts (for map shading even when inspecting/filtering states)
  const allIndiaStateCounts = new Map();
  for (const p of dateScopedProfiles) {
    if (country && country !== 'all' && p.country !== country) continue;
    if ((p.countryCode === 'IN' || p.country === 'India') && p.state && p.state !== 'Unknown') {
      const prev = allIndiaStateCounts.get(p.state) || { state: p.state, visitorCount: 0, visitCount: 0 };
      prev.visitorCount += 1;
      prev.visitCount += hasDateFilter ? (visitCountByVisitor?.get(p.visitorId)?.cnt || 1) : p.totalVisits;
      allIndiaStateCounts.set(p.state, prev);
    }
  }

  const stateStats = Array.from(stateAgg.values()).sort((a, b) => b.visitorCount - a.visitorCount);
  const indiaStateStats = Array.from(allIndiaStateCounts.values()).sort((a, b) => b.visitorCount - a.visitorCount);
  const cityStats = Array.from(cityAgg.values()).sort((a, b) => b.visitorCount - a.visitorCount);
  const countryStats = Array.from(countryAgg.values()).sort((a, b) => b.visitorCount - a.visitorCount);

  return {
    stats: {
      totalVisitors: filtered.length,
      totalCountries: new Set(filtered.filter((p) => p.country !== 'Unknown' && p.country !== 'Local Network').map((p) => p.country)).size,
      totalStates: new Set(filtered.filter((p) => p.state !== 'Unknown' && p.state !== 'Localhost').map((p) => p.state)).size,
      totalCities: new Set(filtered.filter((p) => p.city !== 'Unknown' && p.city !== 'Local Development').map((p) => p.city)).size,
      mostVisitedState: stateStats[0] ? { state: stateStats[0].state, country: stateStats[0].country, count: stateStats[0].visitorCount } : null,
      mostVisitedCity: cityStats[0] ? { city: cityStats[0].city, state: cityStats[0].state, count: cityStats[0].visitorCount } : null,
      currentlyActiveVisitors: activeMatchingCount,
    },
    indiaStateStats,
    stateStats,
    cityStats,
    countryStats,
    visitors: filtered,
    filterOptions: {
      countries: Array.from(countriesSet).sort(),
      states: Array.from(statesSet).sort(),
      cities: Array.from(citiesSet).sort(),
    },
  };
}

export function getVisitorLocationDetail(visitorId) {
  const profile = db.prepare(`
    SELECT visitor_id AS visitorId,
           ip_masked AS ipMasked,
           country,
           country_code AS countryCode,
           state,
           region,
           city,
           latitude,
           longitude,
           isp,
           timezone,
           is_proxy AS isProxy,
           is_local AS isLocal,
           geo_status AS geoStatus,
           device_model AS deviceModel,
           brand,
           os_name AS osName,
           os_version AS osVersion,
           browser_name AS browserName,
           browser_version AS browserVersion,
           user_id AS userId,
           username,
           first_visit_at AS firstVisitAt,
           last_visit_at AS lastVisitAt,
           total_visits AS totalVisits
    FROM visitor_locations
    WHERE visitor_id = ?
  `).get(visitorId);

  if (!profile) return null;

  const visits = db.prepare(`
    SELECT id,
           ip_masked AS ipMasked,
           country,
           country_code AS countryCode,
           state,
           region,
           city,
           latitude,
           longitude,
           isp,
           timezone,
           is_proxy AS isProxy,
           is_local AS isLocal,
           geo_status AS geoStatus,
           visited_at AS visitedAt
    FROM visitor_location_visits
    WHERE visitor_id = ?
    ORDER BY visited_at DESC
    LIMIT 50
  `).all(visitorId);

  const dev = getVisitorDeviceById(visitorId);

  return {
    visitor: {
      ...profile,
      isProxy: Boolean(profile.isProxy),
      isLocal: Boolean(profile.isLocal),
      deviceModel: dev?.phoneModel || profile.deviceModel,
      brand: dev?.brand || profile.brand,
      osName: dev?.osName || profile.osName,
      osVersion: dev?.osVersion || profile.osVersion,
      browserName: dev?.browserName || profile.browserName,
      browserVersion: dev?.browserVersion || profile.browserVersion,
      userId: dev?.userId || profile.userId,
      username: dev?.username || profile.username,
    },
    visitHistory: visits.map((v) => ({
      ...v,
      isProxy: Boolean(v.isProxy),
      isLocal: Boolean(v.isLocal),
    })),
  };
}

function getSessionDurationSummaryMap() {
  const rows = db.prepare(`
    SELECT visitor_id AS visitorId,
           COUNT(*) AS sessionCount,
           COALESCE(SUM(total_ms), 0) AS totalMs,
           COALESCE(SUM(active_ms), 0) AS activeMs
    FROM visitor_sessions
    GROUP BY visitor_id
  `).all();
  return new Map(rows.map((r) => [r.visitorId, r]));
}

export function getGlobalWorldAnalytics({
  country = 'all',
  city = 'all',
  device = 'all',
  continent = 'all',
  range = 'all',
  startDate = '',
  endDate = '',
  search = '',
} = {}) {
  sweepStaleVisitorSessions();
  const activeRows = db.prepare(`SELECT DISTINCT visitor_id AS visitorId FROM visitor_sessions WHERE is_active = 1`).all();
  const activeSet = new Set(activeRows.map((r) => r.visitorId));
  const sessionStatsMap = getSessionDurationSummaryMap();

  const devices = getAllVisitorDevices(2000);
  const deviceTypeMap = new Map(devices.map((d) => [d.visitorId, d]));

  const allProfiles = db.prepare(`
    SELECT visitor_id AS visitorId,
           ip_masked AS ipMasked,
           country,
           country_code AS countryCode,
           continent,
           state,
           region,
           city,
           latitude,
           longitude,
           isp,
           timezone,
           is_proxy AS isProxy,
           is_local AS isLocal,
           geo_status AS geoStatus,
           device_model AS deviceModel,
           brand,
           os_name AS osName,
           os_version AS osVersion,
           browser_name AS browserName,
           browser_version AS browserVersion,
           user_id AS userId,
           username,
           first_visit_at AS firstVisitAt,
           last_visit_at AS lastVisitAt,
           total_visits AS totalVisits
    FROM visitor_locations
    ORDER BY last_visit_at DESC
  `).all();

  const { minTs, maxTs } = getRangeBounds(range, startDate, endDate);
  const hasDateFilter = range && range !== 'all';

  let visitCountByVisitor = null;
  if (hasDateFilter) {
    const visitRows = db.prepare(`
      SELECT visitor_id AS visitorId, COUNT(*) AS cnt
      FROM visitor_location_visits
      WHERE visited_at >= ? AND visited_at <= ?
      GROUP BY visitor_id
    `).all(minTs, maxTs);
    visitCountByVisitor = new Map(visitRows.map((r) => [r.visitorId, r.cnt]));
  }

  const enrichedProfiles = allProfiles.map((p) => {
    const dev = deviceTypeMap.get(p.visitorId);
    const ses = sessionStatsMap.get(p.visitorId);
    const meta = resolveCountryMeta({ countryCode: p.countryCode, country: p.country });
    const resolvedCountry = meta?.name || p.country || 'Unknown';
    const resolvedCode = meta?.countryCode || p.countryCode || '';
    const resolvedContinent =
      p.continent && p.continent !== 'Unknown'
        ? p.continent
        : resolveContinent({ countryCode: resolvedCode, country: resolvedCountry });
    const deviceType = dev?.deviceType || 'Desktop';
    const isRegistered = Boolean(dev?.isRegistered || p.userId);
    return {
      ...p,
      country: resolvedCountry,
      countryCode: resolvedCode,
      numericId: meta?.numericId || '',
      continent: resolvedContinent,
      deviceType,
      deviceLabel: `${p.brand} ${p.deviceModel}`.trim(),
      isRegistered,
      isProxy: Boolean(p.isProxy),
      isLocal: Boolean(p.isLocal),
      isCurrentlyActive: activeSet.has(p.visitorId),
      sessionCount: ses?.sessionCount || 0,
      totalTimeMs: ses?.totalMs || 0,
    };
  });

  const dateScoped = hasDateFilter
    ? enrichedProfiles.filter((p) => visitCountByVisitor.has(p.visitorId) || (p.lastVisitAt >= minTs && p.lastVisitAt <= maxTs))
    : enrichedProfiles;

  const countriesOpt = new Set();
  const citiesOpt = new Set();
  const continentsOpt = new Set();
  const devicesOpt = new Set();
  for (const p of dateScoped) {
    if (p.country && p.country !== 'Unknown') countriesOpt.add(p.country);
    if (p.city && p.city !== 'Unknown') citiesOpt.add(p.city);
    if (p.continent && p.continent !== 'Unknown' && p.continent !== 'Local Network') continentsOpt.add(p.continent);
    if (p.deviceType) devicesOpt.add(p.deviceType);
  }

  const q = String(search || '').trim().toLowerCase();
  const filtered = dateScoped
    .map((p) => ({
      ...p,
      filteredVisits: hasDateFilter ? (visitCountByVisitor.get(p.visitorId) || 1) : p.totalVisits,
    }))
    .filter((p) => {
      if (country && country !== 'all' && p.country !== country) return false;
      if (city && city !== 'all' && p.city !== city) return false;
      if (continent && continent !== 'all' && p.continent !== continent) return false;
      if (device && device !== 'all' && p.deviceType !== device) return false;
      if (q) {
        const hay = `${p.visitorId} ${p.username || ''} ${p.country} ${p.countryCode} ${p.continent} ${p.state} ${p.city} ${p.deviceLabel} ${p.deviceType} ${p.ipMasked} ${p.isp}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

  const countryMap = new Map();
  const cityMap = new Map();
  const continentMap = new Map();
  const markerMap = new Map();

  let totalVisits = 0;
  let currentlyActiveVisitors = 0;
  let totalTimeSumMs = 0;
  let totalSessionCount = 0;
  let newVisitors = 0;
  let returningVisitors = 0;

  for (const p of filtered) {
    totalVisits += p.filteredVisits;
    if (p.isCurrentlyActive) currentlyActiveVisitors += 1;
    totalTimeSumMs += p.totalTimeMs;
    totalSessionCount += p.sessionCount || 1;
    if (p.totalVisits <= 1) newVisitors += 1;
    else returningVisitors += 1;

    const isGeoCountry = p.country && p.country !== 'Unknown' && p.country !== 'Local Network';
    if (isGeoCountry) {
      const cPrev = countryMap.get(p.country) || {
        country: p.country,
        countryCode: p.countryCode,
        numericId: p.numericId,
        continent: p.continent,
        totalVisitors: 0,
        currentlyActiveVisitors: 0,
        registeredUsers: 0,
        guestVisitors: 0,
        totalVisits: 0,
        totalTimeMs: 0,
        sessionDivisor: 0,
        lastVisitorActivity: 0,
        cities: new Map(),
      };
      cPrev.totalVisitors += 1;
      if (p.isCurrentlyActive) cPrev.currentlyActiveVisitors += 1;
      if (p.isRegistered) cPrev.registeredUsers += 1;
      else cPrev.guestVisitors += 1;
      cPrev.totalVisits += p.filteredVisits;
      cPrev.totalTimeMs += p.totalTimeMs;
      cPrev.sessionDivisor += p.sessionCount || 1;
      if (p.lastVisitAt > cPrev.lastVisitorActivity) cPrev.lastVisitorActivity = p.lastVisitAt;
      if (p.city && p.city !== 'Unknown') {
        cPrev.cities.set(p.city, (cPrev.cities.get(p.city) || 0) + 1);
      }
      countryMap.set(p.country, cPrev);

      if (p.continent && p.continent !== 'Unknown' && p.continent !== 'Local Network') {
        const contPrev = continentMap.get(p.continent) || {
          continent: p.continent,
          visitorCount: 0,
          visitCount: 0,
          activeCount: 0,
        };
        contPrev.visitorCount += 1;
        contPrev.visitCount += p.filteredVisits;
        if (p.isCurrentlyActive) contPrev.activeCount += 1;
        continentMap.set(p.continent, contPrev);
      }

      if (p.city && p.city !== 'Unknown') {
        const ctKey = `${p.country}|||${p.city}`;
        const ctPrev = cityMap.get(ctKey) || {
          city: p.city,
          country: p.country,
          countryCode: p.countryCode,
          state: p.state,
          visitorCount: 0,
          visitCount: 0,
          activeCount: 0,
        };
        ctPrev.visitorCount += 1;
        ctPrev.visitCount += p.filteredVisits;
        if (p.isCurrentlyActive) ctPrev.activeCount += 1;
        cityMap.set(ctKey, ctPrev);
      }

      if (typeof p.latitude === 'number' && typeof p.longitude === 'number' && !Number.isNaN(p.latitude) && !Number.isNaN(p.longitude)) {
        const coordKey = `${p.latitude.toFixed(2)},${p.longitude.toFixed(2)}`;
        const mPrev = markerMap.get(coordKey) || {
          id: coordKey,
          latitude: p.latitude,
          longitude: p.longitude,
          city: p.city,
          state: p.state,
          country: p.country,
          countryCode: p.countryCode,
          visitorCount: 0,
          activeCount: 0,
          visitCount: 0,
          lastVisitAt: 0,
        };
        mPrev.visitorCount += 1;
        if (p.isCurrentlyActive) mPrev.activeCount += 1;
        mPrev.visitCount += p.filteredVisits;
        if (p.lastVisitAt > mPrev.lastVisitAt) mPrev.lastVisitAt = p.lastVisitAt;
        markerMap.set(coordKey, mPrev);
      }
    }
  }

  const geoVisitorDenom = Math.max(1, Array.from(countryMap.values()).reduce((sum, c) => sum + c.totalVisitors, 0));
  const countryStats = Array.from(countryMap.values())
    .map((c) => ({
      country: c.country,
      countryCode: c.countryCode,
      numericId: c.numericId,
      continent: c.continent,
      totalVisitors: c.totalVisitors,
      currentlyActiveVisitors: c.currentlyActiveVisitors,
      registeredUsers: c.registeredUsers,
      guestVisitors: c.guestVisitors,
      totalVisits: c.totalVisits,
      averageTimeSpentMs: Math.round(c.totalTimeMs / Math.max(1, c.sessionDivisor)),
      lastVisitorActivity: c.lastVisitorActivity,
      percentage: Math.round((c.totalVisitors / geoVisitorDenom) * 1000) / 10,
      topCities: Array.from(c.cities.entries())
        .map(([cityName, count]) => ({ city: cityName, count }))
        .sort((a, b) => b.count - a.count)
        .slice(0, 6),
    }))
    .sort((a, b) => b.totalVisitors - a.totalVisitors);

  const cityStats = Array.from(cityMap.values()).sort((a, b) => b.visitorCount - a.visitorCount);
  const continentStats = Array.from(continentMap.values()).sort((a, b) => b.visitorCount - a.visitorCount);
  const markers = Array.from(markerMap.values()).sort((a, b) => b.activeCount - a.activeCount || b.visitorCount - a.visitorCount);

  // Daily, weekly, monthly traffic & 14-day trend from real visitor_location_visits
  const now = new Date();
  const dayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const weekStart = Date.now() - 7 * 24 * 60 * 60 * 1000;
  const monthStart = Date.now() - 30 * 24 * 60 * 60 * 1000;

  const visitFilterSet = new Set(filtered.map((v) => v.visitorId));
  const recentVisits = db.prepare(`
    SELECT visitor_id AS visitorId, visited_at AS visitedAt
    FROM visitor_location_visits
    WHERE visited_at >= ?
    ORDER BY visited_at ASC
  `).all(monthStart);

  const dailyVisitors = new Set();
  const weeklyVisitors = new Set();
  const monthlyVisitors = new Set();
  let dailyVisits = 0;
  let weeklyVisits = 0;
  let monthlyVisits = 0;

  const trendMap = new Map();
  for (let i = 13; i >= 0; i--) {
    const dt = new Date(dayStart - i * 24 * 60 * 60 * 1000);
    const key = dt.toISOString().slice(0, 10);
    trendMap.set(key, { date: key, visits: 0, visitors: new Set() });
  }

  for (const v of recentVisits) {
    if (visitFilterSet.size > 0 && !visitFilterSet.has(v.visitorId)) continue;
    monthlyVisits += 1;
    monthlyVisitors.add(v.visitorId);
    if (v.visitedAt >= weekStart) {
      weeklyVisits += 1;
      weeklyVisitors.add(v.visitorId);
    }
    if (v.visitedAt >= dayStart) {
      dailyVisits += 1;
      dailyVisitors.add(v.visitorId);
    }
    const dayKey = new Date(v.visitedAt).toISOString().slice(0, 10);
    const bucket = trendMap.get(dayKey);
    if (bucket) {
      bucket.visits += 1;
      bucket.visitors.add(v.visitorId);
    }
  }

  const trafficTrends = Array.from(trendMap.values()).map((t) => ({
    date: t.date,
    visits: t.visits,
    visitors: t.visitors.size,
  }));

  return {
    stats: {
      totalGlobalVisitors: filtered.length,
      totalCountriesReached: countryStats.length,
      currentlyActiveVisitors,
      totalWebsiteVisits: totalVisits,
      mostVisitedCountry: countryStats[0]
        ? { country: countryStats[0].country, countryCode: countryStats[0].countryCode, count: countryStats[0].totalVisitors }
        : null,
      mostVisitedCity: cityStats[0]
        ? { city: cityStats[0].city, country: cityStats[0].country, count: cityStats[0].visitorCount }
        : null,
      averageSessionDurationMs: totalSessionCount > 0 ? Math.round(totalTimeSumMs / totalSessionCount) : 0,
    },
    countries: countryStats,
    top10Countries: countryStats.slice(0, 10),
    top10Cities: cityStats.slice(0, 10),
    continentStats,
    markers,
    trafficPeriods: {
      daily: { visits: dailyVisits, visitors: dailyVisitors.size },
      weekly: { visits: weeklyVisits, visitors: weeklyVisitors.size },
      monthly: { visits: monthlyVisits, visitors: monthlyVisitors.size },
    },
    visitorBreakdown: {
      newVisitors,
      returningVisitors,
    },
    trafficTrends,
    visitors: filtered,
    filterOptions: {
      countries: Array.from(countriesOpt).sort(),
      cities: Array.from(citiesOpt).sort(),
      continents: Array.from(continentsOpt).sort(),
      devices: Array.from(devicesOpt).sort(),
    },
  };
}

export function getGlobalCountryDetail(countryQuery) {
  const meta = resolveCountryMeta({
    countryCode: countryQuery,
    numericId: /^\d+$/.test(String(countryQuery || '')) ? countryQuery : '',
    country: countryQuery,
  });
  const targetName = meta?.name || String(countryQuery || '').trim() || 'Unknown';
  const targetCode = meta?.countryCode || '';
  const targetContinent = meta?.continent || resolveContinent({ countryCode: targetCode, country: targetName });

  const analytics = getGlobalWorldAnalytics({});
  const summary = analytics.countries.find(
    (c) =>
      c.country.toLowerCase() === targetName.toLowerCase() ||
      (targetCode && c.countryCode === targetCode)
  );
  const visitors = analytics.visitors.filter(
    (v) =>
      v.country.toLowerCase() === targetName.toLowerCase() ||
      (targetCode && v.countryCode === targetCode)
  );

  return {
    countryName: summary?.country || targetName,
    countryCode: summary?.countryCode || targetCode,
    numericId: meta?.numericId || summary?.numericId || '',
    continent: summary?.continent || targetContinent,
    totalVisitors: summary?.totalVisitors || 0,
    currentlyActiveVisitors: summary?.currentlyActiveVisitors || 0,
    registeredUsers: summary?.registeredUsers || 0,
    guestVisitors: summary?.guestVisitors || 0,
    totalVisits: summary?.totalVisits || 0,
    averageTimeSpentMs: summary?.averageTimeSpentMs || 0,
    mostPopularCities: summary?.topCities || [],
    lastVisitorActivity: summary?.lastVisitorActivity || null,
    visitors: visitors.slice(0, 50),
  };
}

function mapVisitorVerificationRow(row) {
  if (!row) return null;
  const hasPhoto = Boolean(row.photo_path || row.photoPath);
  const id = row.id;
  return {
    id,
    visitorId: row.visitor_id ?? row.visitorId,
    tempSessionId: row.temp_session_id ?? row.tempSessionId,
    hasPhoto,
    photoPath: row.photo_path ?? row.photoPath ?? null,
    photoUrl: hasPhoto ? `/api/admin/visitor-verifications/${id}/photo` : null,
    visitAt: row.visit_at ?? row.visitAt,
    updatedAt: row.updated_at ?? row.updatedAt,
    verificationStatus: row.verification_status ?? row.verificationStatus,
    photoStatus: row.photo_status ?? row.photoStatus,
    registrationStatus: row.registration_status ?? row.registrationStatus,
    linkedUserId: row.linked_user_id ?? row.linkedUserId ?? null,
    linkedUsername: row.linked_username ?? row.linkedUsername ?? null,
    deviceBrand: row.device_brand ?? row.deviceBrand ?? 'Unknown Brand',
    deviceModel: row.device_model ?? row.deviceModel ?? 'Unknown Model',
    osName: row.os_name ?? row.osName ?? 'Unknown OS',
    browserName: row.browser_name ?? row.browserName ?? 'Unknown Browser',
    deviceType: row.device_type ?? row.deviceType ?? 'Desktop',
  };
}

export function createOrGetVisitorVerificationSession({
  id,
  visitorId,
  tempSessionId,
  deviceBrand = 'Unknown Brand',
  deviceModel = 'Unknown Model',
  osName = 'Unknown OS',
  browserName = 'Unknown Browser',
  deviceType = 'Desktop',
}) {
  const now = Date.now();
  const existing = db.prepare(`SELECT * FROM visitor_verifications WHERE temp_session_id = ?`).get(tempSessionId);
  if (existing) {
    db.prepare(`
      UPDATE visitor_verifications
      SET device_brand = COALESCE(NULLIF(?, 'Unknown Brand'), device_brand),
          device_model = COALESCE(NULLIF(?, 'Unknown Model'), device_model),
          os_name = COALESCE(NULLIF(?, 'Unknown OS'), os_name),
          browser_name = COALESCE(NULLIF(?, 'Unknown Browser'), browser_name),
          device_type = COALESCE(?, device_type),
          updated_at = ?
      WHERE temp_session_id = ?
    `).run(deviceBrand, deviceModel, osName, browserName, deviceType, now, tempSessionId);
    return mapVisitorVerificationRow(
      db.prepare(`SELECT * FROM visitor_verifications WHERE temp_session_id = ?`).get(tempSessionId)
    );
  }

  db.prepare(`
    INSERT INTO visitor_verifications (
      id, visitor_id, temp_session_id, photo_path, visit_at, updated_at,
      verification_status, photo_status, registration_status,
      linked_user_id, linked_username,
      device_brand, device_model, os_name, browser_name, device_type
    )
    VALUES (?, ?, ?, NULL, ?, ?, 'pending', 'Pending', 'Not Registered', NULL, NULL, ?, ?, ?, ?, ?)
  `).run(
    id,
    visitorId,
    tempSessionId,
    now,
    now,
    deviceBrand,
    deviceModel,
    osName,
    browserName,
    deviceType
  );
  return mapVisitorVerificationRow(
    db.prepare(`SELECT * FROM visitor_verifications WHERE id = ?`).get(id)
  );
}

export function getVisitorVerificationByTempSession(tempSessionId) {
  return mapVisitorVerificationRow(
    db.prepare(`SELECT * FROM visitor_verifications WHERE temp_session_id = ?`).get(tempSessionId)
  );
}

export function getVisitorVerificationById(id) {
  return mapVisitorVerificationRow(
    db.prepare(`SELECT * FROM visitor_verifications WHERE id = ?`).get(id)
  );
}

export function updateVisitorVerificationPhoto({
  tempSessionId,
  photoPath,
  verificationStatus = 'photo_captured',
  photoStatus = 'Photo Captured',
}) {
  const now = Date.now();
  db.prepare(`
    UPDATE visitor_verifications
    SET photo_path = ?,
        verification_status = ?,
        photo_status = ?,
        updated_at = ?
    WHERE temp_session_id = ? AND registration_status = 'Not Registered'
  `).run(photoPath, verificationStatus, photoStatus, now, tempSessionId);
  return getVisitorVerificationByTempSession(tempSessionId);
}

export function updateVisitorVerificationStatus({
  tempSessionId,
  verificationStatus,
  photoStatus,
  clearPhoto = true,
}) {
  const now = Date.now();
  if (clearPhoto) {
    db.prepare(`
      UPDATE visitor_verifications
      SET photo_path = NULL,
          verification_status = ?,
          photo_status = ?,
          updated_at = ?
      WHERE temp_session_id = ? AND registration_status = 'Not Registered'
    `).run(verificationStatus, photoStatus, now, tempSessionId);
  } else {
    db.prepare(`
      UPDATE visitor_verifications
      SET verification_status = ?,
          photo_status = ?,
          updated_at = ?
      WHERE temp_session_id = ? AND registration_status = 'Not Registered'
    `).run(verificationStatus, photoStatus, now, tempSessionId);
  }
  return getVisitorVerificationByTempSession(tempSessionId);
}

export function linkVisitorVerificationToUser({ tempSessionId, userId, username }) {
  const existing = db.prepare(`SELECT * FROM visitor_verifications WHERE temp_session_id = ?`).get(tempSessionId);
  if (!existing || (existing.linked_user_id && existing.linked_user_id !== userId)) {
    return null;
  }
  const now = Date.now();
  db.prepare(`
    UPDATE visitor_verifications
    SET registration_status = 'Registered',
        linked_user_id = ?,
        linked_username = ?,
        updated_at = ?
    WHERE temp_session_id = ?
  `).run(userId, username, now, tempSessionId);
  return getVisitorVerificationByTempSession(tempSessionId);
}

export function getVisitorVerificationAdminOverview() {
  const rows = db.prepare(`SELECT * FROM visitor_verifications ORDER BY updated_at DESC`).all();
  const mapped = rows.map(mapVisitorVerificationRow);
  const unregistered = mapped.filter((r) => r.registrationStatus === 'Not Registered');
  const registeredLinked = mapped.filter((r) => r.registrationStatus === 'Registered');
  return {
    unregistered,
    registeredLinked,
    all: mapped,
    stats: {
      totalVerifications: mapped.length,
      unregisteredCount: unregistered.length,
      unregisteredWithPhotoCount: unregistered.filter((r) => r.hasPhoto).length,
      permissionDeniedCount: mapped.filter((r) => r.verificationStatus === 'permission_denied').length,
      linkedRegisteredCount: registeredLinked.length,
    },
  };
}

export function deleteVisitorVerificationPhotoRecord(id) {
  const existing = db.prepare(`SELECT * FROM visitor_verifications WHERE id = ?`).get(id);
  if (!existing) return { deleted: false, photoPath: null };
  db.prepare(`
    UPDATE visitor_verifications
    SET photo_path = NULL,
        photo_status = 'Removed by Admin',
        updated_at = ?
    WHERE id = ?
  `).run(Date.now(), id);
  return { deleted: true, photoPath: existing.photo_path || null };
}

export function deleteVisitorVerificationRecord(id) {
  const existing = db.prepare(`SELECT * FROM visitor_verifications WHERE id = ?`).get(id);
  if (!existing) return { deleted: false, photoPath: null };
  db.prepare(`UPDATE users SET linked_verification_id = NULL WHERE linked_verification_id = ?`).run(id);
  const res = db.prepare(`DELETE FROM visitor_verifications WHERE id = ?`).run(id);
  return { deleted: res.changes > 0, photoPath: existing.photo_path || null };
}

export function getCachedGpsEnrichment(cellKey, ttlMs = 24 * 60 * 60 * 1000) {
  const row = db.prepare(`SELECT * FROM gps_geocode_cache WHERE cell_key = ?`).get(cellKey);
  if (!row) return null;
  if (Date.now() - row.cached_at > ttlMs) return null;
  try {
    return {
      geocode: JSON.parse(row.geocode_json),
      nearbyPlaces: JSON.parse(row.places_json),
      cachedAt: row.cached_at,
    };
  } catch {
    return null;
  }
}

export function saveCachedGpsEnrichment(cellKey, geocode, nearbyPlaces) {
  db.prepare(`
    INSERT INTO gps_geocode_cache (cell_key, geocode_json, places_json, cached_at)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(cell_key) DO UPDATE SET
      geocode_json = excluded.geocode_json,
      places_json = excluded.places_json,
      cached_at = excluded.cached_at
  `).run(
    cellKey,
    JSON.stringify(geocode || {}),
    JSON.stringify(Array.isArray(nearbyPlaces) ? nearbyPlaces : []),
    Date.now()
  );
}

function parseJsonArray(str) {
  try {
    const arr = JSON.parse(str || '[]');
    return Array.isArray(arr) ? arr : [];
  } catch {
    return [];
  }
}

function mapGpsProfileRow(r) {
  if (!r) return null;
  return {
    visitorId: r.visitor_id,
    userId: r.user_id || null,
    username: r.username || null,
    permissionStatus: r.permission_status,
    latitude: r.latitude ?? null,
    longitude: r.longitude ?? null,
    accuracyMeters: r.accuracy_meters ?? null,
    accuracyQuality: r.accuracy_quality || '',
    altitude: r.altitude ?? null,
    deviceTimestamp: r.device_timestamp ?? null,
    collectedAt: r.collected_at,
    firstSharedAt: r.first_shared_at ?? null,
    firstLatitude: r.first_latitude ?? null,
    firstLongitude: r.first_longitude ?? null,
    firstAccuracyMeters: r.first_accuracy_meters ?? null,
    firstAreaName: r.first_area_name || '',
    country: r.country || 'Unknown',
    state: r.state || 'Unknown',
    district: r.district || '',
    city: r.city || 'Unknown',
    locality: r.locality || '',
    subLocality: r.sub_locality || '',
    neighbourhood: r.neighbourhood || '',
    road: r.road || '',
    pinCode: r.pin_code || '',
    exactAreaName: r.exact_area_name || '',
    displayName: r.display_name || '',
    nearestLandmarkName: r.nearest_landmark_name || '',
    nearestLandmarkCategory: r.nearest_landmark_category || '',
    nearestLandmarkDistanceMeters: r.nearest_landmark_distance_m ?? null,
    nearestLandmarkLat: r.nearest_landmark_lat ?? null,
    nearestLandmarkLon: r.nearest_landmark_lon ?? null,
    nearbyPlaces: parseJsonArray(r.nearby_places_json),
    totalShares: r.total_shares || 0,
    updatedAt: r.updated_at,
  };
}

export function recordVisitorGpsLocation({
  historyId,
  visitorId,
  userId = null,
  username = null,
  latitude,
  longitude,
  accuracyMeters = null,
  accuracyQuality = 'Unknown',
  altitude = null,
  deviceTimestamp = null,
  geocode = {},
  nearbyPlaces = [],
}) {
  const now = Date.now();
  const placesList = Array.isArray(nearbyPlaces) ? nearbyPlaces : [];
  const nearest = placesList[0] || null;
  const placesJson = JSON.stringify(placesList);

  const country = geocode.country || 'Unknown';
  const state = geocode.state || 'Unknown';
  const district = geocode.district || '';
  const city = geocode.city || 'Unknown';
  const locality = geocode.locality || '';
  const subLocality = geocode.subLocality || '';
  const neighbourhood = geocode.neighbourhood || '';
  const road = geocode.road || '';
  const pinCode = geocode.pinCode || '';
  const exactAreaName = geocode.exactAreaName || '';
  const displayName = geocode.displayName || '';

  const nearestName = nearest?.name || '';
  const nearestCategory = nearest?.category || '';
  const nearestDist = nearest?.distanceMeters ?? null;
  const nearestLat = nearest?.latitude ?? null;
  const nearestLon = nearest?.longitude ?? null;

  db.prepare(`
    INSERT INTO visitor_gps_history (
      id, visitor_id, user_id, username, permission_status,
      latitude, longitude, accuracy_meters, accuracy_quality, altitude,
      device_timestamp, collected_at,
      country, state, district, city, locality, sub_locality, neighbourhood,
      road, pin_code, exact_area_name, display_name,
      nearest_landmark_name, nearest_landmark_category, nearest_landmark_distance_m,
      nearby_places_json
    )
    VALUES (?, ?, ?, ?, 'Shared', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    historyId,
    visitorId,
    userId,
    username,
    latitude,
    longitude,
    accuracyMeters,
    accuracyQuality,
    altitude,
    deviceTimestamp,
    now,
    country,
    state,
    district,
    city,
    locality,
    subLocality,
    neighbourhood,
    road,
    pinCode,
    exactAreaName,
    displayName,
    nearestName,
    nearestCategory,
    nearestDist,
    placesJson
  );

  const existing = db.prepare(`SELECT * FROM visitor_gps_profiles WHERE visitor_id = ?`).get(visitorId);
  if (existing && existing.first_shared_at) {
    db.prepare(`
      UPDATE visitor_gps_profiles
      SET user_id = COALESCE(?, user_id),
          username = COALESCE(?, username),
          permission_status = 'Shared',
          latitude = ?,
          longitude = ?,
          accuracy_meters = ?,
          accuracy_quality = ?,
          altitude = ?,
          device_timestamp = ?,
          collected_at = ?,
          country = ?,
          state = ?,
          district = ?,
          city = ?,
          locality = ?,
          sub_locality = ?,
          neighbourhood = ?,
          road = ?,
          pin_code = ?,
          exact_area_name = ?,
          display_name = ?,
          nearest_landmark_name = ?,
          nearest_landmark_category = ?,
          nearest_landmark_distance_m = ?,
          nearest_landmark_lat = ?,
          nearest_landmark_lon = ?,
          nearby_places_json = ?,
          total_shares = total_shares + 1,
          updated_at = ?
      WHERE visitor_id = ?
    `).run(
      userId,
      username,
      latitude,
      longitude,
      accuracyMeters,
      accuracyQuality,
      altitude,
      deviceTimestamp,
      now,
      country,
      state,
      district,
      city,
      locality,
      subLocality,
      neighbourhood,
      road,
      pinCode,
      exactAreaName,
      displayName,
      nearestName,
      nearestCategory,
      nearestDist,
      nearestLat,
      nearestLon,
      placesJson,
      now,
      visitorId
    );
  } else {
    db.prepare(`
      INSERT INTO visitor_gps_profiles (
        visitor_id, user_id, username, permission_status,
        latitude, longitude, accuracy_meters, accuracy_quality, altitude,
        device_timestamp, collected_at,
        first_shared_at, first_latitude, first_longitude, first_accuracy_meters, first_area_name,
        country, state, district, city, locality, sub_locality, neighbourhood,
        road, pin_code, exact_area_name, display_name,
        nearest_landmark_name, nearest_landmark_category, nearest_landmark_distance_m,
        nearest_landmark_lat, nearest_landmark_lon,
        nearby_places_json, total_shares, updated_at
      )
      VALUES (?, ?, ?, 'Shared', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?)
      ON CONFLICT(visitor_id) DO UPDATE SET
        user_id = COALESCE(excluded.user_id, visitor_gps_profiles.user_id),
        username = COALESCE(excluded.username, visitor_gps_profiles.username),
        permission_status = 'Shared',
        latitude = excluded.latitude,
        longitude = excluded.longitude,
        accuracy_meters = excluded.accuracy_meters,
        accuracy_quality = excluded.accuracy_quality,
        altitude = excluded.altitude,
        device_timestamp = excluded.device_timestamp,
        collected_at = excluded.collected_at,
        first_shared_at = COALESCE(visitor_gps_profiles.first_shared_at, excluded.first_shared_at),
        first_latitude = COALESCE(visitor_gps_profiles.first_latitude, excluded.first_latitude),
        first_longitude = COALESCE(visitor_gps_profiles.first_longitude, excluded.first_longitude),
        first_accuracy_meters = COALESCE(visitor_gps_profiles.first_accuracy_meters, excluded.first_accuracy_meters),
        first_area_name = COALESCE(NULLIF(visitor_gps_profiles.first_area_name, ''), excluded.first_area_name),
        country = excluded.country,
        state = excluded.state,
        district = excluded.district,
        city = excluded.city,
        locality = excluded.locality,
        sub_locality = excluded.sub_locality,
        neighbourhood = excluded.neighbourhood,
        road = excluded.road,
        pin_code = excluded.pin_code,
        exact_area_name = excluded.exact_area_name,
        display_name = excluded.display_name,
        nearest_landmark_name = excluded.nearest_landmark_name,
        nearest_landmark_category = excluded.nearest_landmark_category,
        nearest_landmark_distance_m = excluded.nearest_landmark_distance_m,
        nearest_landmark_lat = excluded.nearest_landmark_lat,
        nearest_landmark_lon = excluded.nearest_landmark_lon,
        nearby_places_json = excluded.nearby_places_json,
        total_shares = visitor_gps_profiles.total_shares + 1,
        updated_at = excluded.updated_at
    `).run(
      visitorId,
      userId,
      username,
      latitude,
      longitude,
      accuracyMeters,
      accuracyQuality,
      altitude,
      deviceTimestamp,
      now,
      now,
      latitude,
      longitude,
      accuracyMeters,
      exactAreaName || city || nearestName,
      country,
      state,
      district,
      city,
      locality,
      subLocality,
      neighbourhood,
      road,
      pinCode,
      exactAreaName,
      displayName,
      nearestName,
      nearestCategory,
      nearestDist,
      nearestLat,
      nearestLon,
      placesJson,
      now
    );
  }

  return mapGpsProfileRow(db.prepare(`SELECT * FROM visitor_gps_profiles WHERE visitor_id = ?`).get(visitorId));
}

export function recordVisitorGpsDenied({
  visitorId,
  userId = null,
  username = null,
  permissionStatus = 'Location Not Shared',
}) {
  const now = Date.now();
  const existing = db.prepare(`SELECT * FROM visitor_gps_profiles WHERE visitor_id = ?`).get(visitorId);
  if (existing && existing.permission_status === 'Shared') {
    if (userId || username) {
      db.prepare(`
        UPDATE visitor_gps_profiles
        SET user_id = COALESCE(user_id, ?),
            username = COALESCE(username, ?),
            updated_at = ?
        WHERE visitor_id = ?
      `).run(userId, username, now, visitorId);
    }
    return mapGpsProfileRow(db.prepare(`SELECT * FROM visitor_gps_profiles WHERE visitor_id = ?`).get(visitorId));
  }

  db.prepare(`
    INSERT INTO visitor_gps_profiles (
      visitor_id, user_id, username, permission_status,
      collected_at, updated_at, total_shares
    )
    VALUES (?, ?, ?, ?, ?, ?, 0)
    ON CONFLICT(visitor_id) DO UPDATE SET
      user_id = COALESCE(excluded.user_id, visitor_gps_profiles.user_id),
      username = COALESCE(excluded.username, visitor_gps_profiles.username),
      permission_status = excluded.permission_status,
      updated_at = excluded.updated_at
  `).run(visitorId, userId, username, permissionStatus, now, now);

  return mapGpsProfileRow(db.prepare(`SELECT * FROM visitor_gps_profiles WHERE visitor_id = ?`).get(visitorId));
}

export function linkGpsReportToUser({ historyId, visitorId, userId, username }) {
  if (!userId || !username) return;
  db.prepare(`
    UPDATE visitor_gps_history
    SET user_id = ?, username = ?
    WHERE id = ? AND visitor_id = ? AND user_id IS NULL
  `).run(userId, username, historyId, visitorId);
  db.prepare(`
    UPDATE visitor_gps_profiles
    SET user_id = COALESCE(user_id, ?),
        username = COALESCE(username, ?),
        updated_at = ?
    WHERE visitor_id = ?
  `).run(userId, username, Date.now(), visitorId);
}

export function getAdminGpsAnalytics({ permission = 'all', country = 'all', state = 'all', search = '' } = {}) {
  const rows = db.prepare(`SELECT * FROM visitor_gps_profiles ORDER BY updated_at DESC`).all();
  const allProfiles = rows.map(mapGpsProfileRow);

  const q = String(search || '').trim().toLowerCase();
  const filtered = allProfiles.filter((p) => {
    if (permission !== 'all' && p.permissionStatus !== permission) return false;
    if (country !== 'all' && p.country !== country) return false;
    if (state !== 'all' && p.state !== state) return false;
    if (q) {
      const hay = `${p.visitorId} ${p.username || ''} ${p.country} ${p.state} ${p.city} ${p.district} ${p.exactAreaName} ${p.nearestLandmarkName}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    return true;
  });

  const sharedList = allProfiles.filter((p) => p.permissionStatus === 'Shared');
  const deniedList = allProfiles.filter((p) => p.permissionStatus !== 'Shared');
  const withLandmark = sharedList.filter((p) => Boolean(p.nearestLandmarkName));

  const countries = Array.from(new Set(sharedList.map((p) => p.country).filter((c) => c && c !== 'Unknown'))).sort();
  const states = Array.from(new Set(sharedList.map((p) => p.state).filter((s) => s && s !== 'Unknown'))).sort();

  return {
    stats: {
      totalTrackedVisitors: allProfiles.length,
      consentedSharedCount: sharedList.length,
      deniedCount: deniedList.length,
      nearbyLandmarkCount: withLandmark.length,
      countriesCount: countries.length,
      statesCount: states.length,
    },
    visitors: filtered,
    filterOptions: {
      countries,
      states,
    },
  };
}

export function getAdminGpsVisitorDetail(visitorId) {
  const profileRow = db.prepare(`SELECT * FROM visitor_gps_profiles WHERE visitor_id = ?`).get(visitorId);
  if (!profileRow) return null;
  const historyRows = db.prepare(`
    SELECT * FROM visitor_gps_history
    WHERE visitor_id = ?
    ORDER BY collected_at DESC
    LIMIT 100
  `).all(visitorId);

  return {
    profile: mapGpsProfileRow(profileRow),
    history: historyRows.map((h) => ({
      id: h.id,
      visitorId: h.visitor_id,
      userId: h.user_id || null,
      username: h.username || null,
      permissionStatus: h.permission_status,
      latitude: h.latitude ?? null,
      longitude: h.longitude ?? null,
      accuracyMeters: h.accuracy_meters ?? null,
      accuracyQuality: h.accuracy_quality || '',
      altitude: h.altitude ?? null,
      deviceTimestamp: h.device_timestamp ?? null,
      collectedAt: h.collected_at,
      country: h.country || 'Unknown',
      state: h.state || 'Unknown',
      district: h.district || '',
      city: h.city || 'Unknown',
      locality: h.locality || '',
      subLocality: h.sub_locality || '',
      neighbourhood: h.neighbourhood || '',
      road: h.road || '',
      pinCode: h.pin_code || '',
      exactAreaName: h.exact_area_name || '',
      displayName: h.display_name || '',
      nearestLandmarkName: h.nearest_landmark_name || '',
      nearestLandmarkCategory: h.nearest_landmark_category || '',
      nearestLandmarkDistanceMeters: h.nearest_landmark_distance_m ?? null,
      nearbyPlaces: parseJsonArray(h.nearby_places_json),
    })),
  };
}

export function deleteAdminGpsVisitorData(visitorId) {
  const existing = db.prepare(`SELECT visitor_id FROM visitor_gps_profiles WHERE visitor_id = ?`).get(visitorId);
  const hRes = db.prepare(`DELETE FROM visitor_gps_history WHERE visitor_id = ?`).run(visitorId);
  const pRes = db.prepare(`DELETE FROM visitor_gps_profiles WHERE visitor_id = ?`).run(visitorId);
  return Boolean(existing || hRes.changes > 0 || pRes.changes > 0);
}

export default db;
