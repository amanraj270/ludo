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
} from './db.js';
import {
  hashPassword,
  verifyPassword,
  signToken,
  verifyToken,
  authMiddleware,
  adminMiddleware,
  ADMIN_NAME,
  ADMIN_PASSCODE,
} from './auth.js';
import { RoomManager } from './roomManager.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3001;

const app = express();
app.use(cors({ origin: true, credentials: true }));
app.use(express.json({ limit: '1mb' }));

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

app.post('/api/auth/register', (req, res) => {
  try {
    const { username, email, displayName, password, avatar } = req.body || {};
    const cleanUser = String(username || '').trim().toLowerCase();
    const cleanEmail = email ? String(email).trim().toLowerCase() : null;
    const cleanName = String(displayName || username || '').trim();

    if (!cleanUser || cleanUser.length < 3 || !/^[a-z0-9_]+$/.test(cleanUser)) {
      return res.status(400).json({ error: 'Username must be at least 3 characters (letters, numbers, underscores).' });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ error: 'Password must be at least 6 characters.' });
    }
    if (getUserWithPasswordByIdentifier(cleanUser)) {
      return res.status(409).json({ error: 'Username is already taken.' });
    }
    if (cleanEmail && getUserWithPasswordByIdentifier(cleanEmail)) {
      return res.status(409).json({ error: 'Email is already registered.' });
    }

    const user = createUser({
      id: `user-${crypto.randomUUID()}`,
      username: cleanUser,
      email: cleanEmail,
      displayName: cleanName.slice(0, 24) || cleanUser,
      passwordHash: hashPassword(String(password)),
      avatar: avatar || 'crown',
    });

    const token = signToken({ id: user.id, username: user.username });
    res.status(201).json({ token, user });
  } catch (err) {
    console.error('Register error:', err);
    res.status(500).json({ error: 'Registration failed. Please try again.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  try {
    const { identifier, password } = req.body || {};
    if (!identifier || !password) {
      return res.status(400).json({ error: 'Username/email and password are required.' });
    }
    const row = getUserWithPasswordByIdentifier(String(identifier));
    if (!row || !verifyPassword(String(password), row.password_hash)) {
      return res.status(401).json({ error: 'Invalid credentials.' });
    }
    const user = getUserById(row.id);
    const token = signToken({ id: user.id, username: user.username });
    res.json({ token, user });
  } catch (err) {
    console.error('Login error:', err);
    res.status(500).json({ error: 'Login failed.' });
  }
});

app.get('/api/auth/me', authMiddleware, (req, res) => {
  const user = getUserById(req.user.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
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
    const { mode, winnerId, winnerName, winnerColor, players, rankings, durationSeconds } = req.body || {};
    if (!mode || !Array.isArray(players) || !Array.isArray(rankings)) {
      return res.status(400).json({ error: 'Invalid match payload' });
    }
    const matchId = recordMatchResult({
      id: crypto.randomUUID(),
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

app.get('/api/rooms', (_req, res) => {
  res.json({ rooms: roomManager.getPublicRooms() });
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
    name: room.name,
    status: room.status,
    playerCount: room.players.length,
    maxPlayers: room.maxPlayers,
    isPrivate: room.isPrivate,
  });
});

// --- Admin Portal API (Admin: AMAN) ---

function getOrInitAdminPasswordHash() {
  let stored = getAdminConfig('admin_password_hash');
  if (!stored) {
    stored = hashPassword(ADMIN_PASSCODE);
    setAdminConfig('admin_password_hash', stored);
  }
  return stored;
}

app.post('/api/admin/login', (req, res) => {
  const { name, passcode } = req.body || {};
  const cleanName = String(name || '').trim().toUpperCase();
  const storedHash = getOrInitAdminPasswordHash();
  if (cleanName !== ADMIN_NAME || !verifyPassword(String(passcode || ''), storedHash)) {
    return res.status(401).json({ error: 'Invalid Admin credentials.' });
  }
  const token = signToken({ role: 'admin', adminName: ADMIN_NAME }, 60 * 60 * 24 * 7);
  res.json({ token, admin: { name: ADMIN_NAME, role: 'admin' } });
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
  res.json({ ok: true });
});

app.get('/api/admin/overview', adminMiddleware, (_req, res) => {
  const dbStats = getAdminOverviewStats();
  const rooms = roomManager.getAllRoomsForAdmin();
  res.json({
    adminName: ADMIN_NAME,
    ...dbStats,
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

app.post('/api/admin/users/:id/reset-stats', adminMiddleware, (req, res) => {
  const user = resetUserStatsById(req.params.id);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json({ user });
});

app.delete('/api/admin/users/:id', adminMiddleware, (req, res) => {
  const deleted = deleteUserById(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'User not found' });
  res.json({ ok: true });
});

app.get('/api/admin/rooms', adminMiddleware, (_req, res) => {
  res.json({ rooms: roomManager.getAllRoomsForAdmin() });
});

app.post('/api/admin/rooms/:code/close', adminMiddleware, (req, res) => {
  const closed = roomManager.adminCloseRoom(req.params.code);
  if (!closed) return res.status(404).json({ error: 'Room not found' });
  res.json({ ok: true });
});

app.post('/api/admin/rooms/:code/broadcast', adminMiddleware, (req, res) => {
  const { message } = req.body || {};
  const sent = roomManager.adminBroadcastToRoom(req.params.code, message, req.admin.adminName);
  if (!sent) return res.status(404).json({ error: 'Room not found or message empty' });
  res.json({ ok: true });
});

app.get('/api/admin/matches', adminMiddleware, (_req, res) => {
  res.json({ matches: getAllMatchesForAdmin(100) });
});

app.delete('/api/admin/matches/:id', adminMiddleware, (req, res) => {
  const deleted = deleteMatchById(req.params.id);
  if (!deleted) return res.status(404).json({ error: 'Match record not found' });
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
  res.json({ ok: true });
});

// --- Socket.IO Real-Time Multiplayer ---

io.on('connection', (socket) => {
  socket.emit('rooms:public_list', roomManager.getPublicRooms());

  socket.on('rooms:get_public', (cb) => {
    cb?.({ rooms: roomManager.getPublicRooms() });
  });

  socket.on('room:create', (payload, cb) => {
    cb?.(roomManager.createRoom(socket, payload || {}));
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
