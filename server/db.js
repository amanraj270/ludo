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
`);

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

export function createUser({ id, username, email, displayName, passwordHash, avatar = 'crown' }) {
  const now = Date.now();
  const stmt = db.prepare(`
    INSERT INTO users (id, username, email, display_name, password_hash, avatar, created_at, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  stmt.run(id, username.toLowerCase(), email ? email.toLowerCase() : null, displayName, passwordHash, avatar, now, now);
  return getUserById(id);
}

export function getUserById(id) {
  return db.prepare(`
    SELECT id, username, email, display_name AS displayName, avatar,
           games_played AS gamesPlayed, wins, captures, sixes_rolled AS sixesRolled,
           win_streak AS winStreak, best_streak AS bestStreak, created_at AS createdAt
    FROM users WHERE id = ?
  `).get(id) || null;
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
  return db.prepare(`
    SELECT id, username, email, display_name AS displayName, avatar,
           games_played AS gamesPlayed, wins, captures, sixes_rolled AS sixesRolled,
           win_streak AS winStreak, best_streak AS bestStreak,
           created_at AS createdAt, updated_at AS updatedAt
    FROM users
    ORDER BY created_at DESC
  `).all();
}

export function deleteUserById(id) {
  const res = db.prepare(`DELETE FROM users WHERE id = ?`).run(id);
  return res.changes > 0;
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
  const userAgg = db.prepare(`
    SELECT COUNT(*) AS totalUsers,
           COALESCE(SUM(captures), 0) AS totalUserCaptures,
           COALESCE(SUM(sixes_rolled), 0) AS totalUserSixes
    FROM users
  `).get();

  const matchAgg = db.prepare(`
    SELECT COUNT(*) AS totalMatches,
           SUM(CASE WHEN mode = 'single' THEN 1 ELSE 0 END) AS singleMatches,
           SUM(CASE WHEN mode = 'local' THEN 1 ELSE 0 END) AS localMatches,
           SUM(CASE WHEN mode = 'online' THEN 1 ELSE 0 END) AS onlineMatches
    FROM matches
  `).get();

  return {
    totalUsers: userAgg?.totalUsers || 0,
    totalMatches: matchAgg?.totalMatches || 0,
    singleMatches: matchAgg?.singleMatches || 0,
    localMatches: matchAgg?.localMatches || 0,
    onlineMatches: matchAgg?.onlineMatches || 0,
    totalUserCaptures: userAgg?.totalUserCaptures || 0,
    totalUserSixes: userAgg?.totalUserSixes || 0,
  };
}

export default db;
