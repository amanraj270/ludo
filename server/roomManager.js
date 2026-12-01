import crypto from 'node:crypto';
import {
  COLORS,
  getDefaultColorsForCount,
  createGameState,
  applyDiceRoll,
  applyTokenMove,
  chooseAIMove,
} from '../shared/ludoEngine.js';
import {
  saveRoomSnapshot,
  loadActiveRooms,
  deleteSavedRoom,
  recordMatchResult,
} from './db.js';

const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateRoomCode(existing) {
  for (let attempt = 0; attempt < 25; attempt++) {
    let code = '';
    for (let i = 0; i < 6; i++) {
      code += CODE_CHARS[crypto.randomInt(0, CODE_CHARS.length)];
    }
    if (!existing.has(code)) return code;
  }
  return crypto.randomBytes(3).toString('hex').toUpperCase();
}

export class RoomManager {
  constructor(io) {
    this.io = io;
    this.rooms = new Map();
    this.socketToPlayer = new Map(); // socketId -> { roomCode, playerId }
    this.restoreFromDatabase();
  }

  restoreFromDatabase() {
    try {
      const saved = loadActiveRooms();
      for (const snap of saved) {
        // Mark all human players disconnected until they reconnect
        snap.players = snap.players.map((p) => ({
          ...p,
          socketId: null,
          connected: p.isAI ? true : false,
        }));
        if (snap.gameState) {
          snap.gameState.players = snap.gameState.players.map((p) => ({
            ...p,
            connected: p.isAI ? true : false,
          }));
        }
        snap.actionLock = false;
        snap.turnTimerHandle = null;
        snap.aiTimerHandle = null;
        this.rooms.set(snap.code, snap);
        if (snap.status === 'PLAYING' && snap.gameState?.phase !== 'FINISHED') {
          this.scheduleTurnTimer(snap);
        }
      }
      if (saved.length > 0) {
        console.log(`Restored ${saved.length} active room(s) from SQLite.`);
      }
    } catch (err) {
      console.error('Failed to restore rooms:', err);
    }
  }

  serializeRoom(room) {
    return {
      code: room.code,
      name: room.name,
      isPrivate: room.isPrivate,
      maxPlayers: room.maxPlayers,
      turnTimerSeconds: room.turnTimerSeconds,
      status: room.status,
      hostId: room.hostId,
      players: room.players.map((p) => ({
        id: p.id,
        name: p.name,
        avatar: p.avatar,
        color: p.color,
        ready: p.ready,
        isAI: p.isAI,
        aiDifficulty: p.aiDifficulty,
        connected: p.connected,
      })),
      gameState: room.gameState,
      chat: room.chat.slice(-50),
      turnDeadline: room.turnDeadline || null,
      startedAt: room.startedAt || null,
      createdAt: room.createdAt,
    };
  }

  persistRoom(room) {
    try {
      saveRoomSnapshot(room.code, this.serializeRoom(room));
    } catch (err) {
      console.error('Failed to save room snapshot:', err);
    }
  }

  getPublicRooms() {
    const list = [];
    for (const room of this.rooms.values()) {
      if (!room.isPrivate && room.status === 'WAITING' && room.players.length < room.maxPlayers) {
        const host = room.players.find((p) => p.id === room.hostId);
        list.push({
          code: room.code,
          name: room.name,
          hostName: host?.name || 'Host',
          playerCount: room.players.length,
          maxPlayers: room.maxPlayers,
          turnTimerSeconds: room.turnTimerSeconds,
          createdAt: room.createdAt,
        });
      }
    }
    return list.sort((a, b) => b.createdAt - a.createdAt);
  }

  broadcastPublicRooms() {
    this.io.emit('rooms:public_list', this.getPublicRooms());
  }

  broadcastRoomState(room) {
    const payload = this.serializeRoom(room);
    this.io.to(room.code).emit('room:state', payload);
    this.persistRoom(room);
  }

  pickNextColor(room) {
    const used = new Set(room.players.map((p) => p.color));
    const preferred = getDefaultColorsForCount(room.maxPlayers);
    for (const c of preferred) {
      if (!used.has(c)) return c;
    }
    for (const c of COLORS) {
      if (!used.has(c)) return c;
    }
    return 'red';
  }

  createRoom(socket, { roomName, isPrivate = true, maxPlayers = 4, turnTimerSeconds = 25, player }) {
    this.leaveCurrentRoom(socket, true);

    const code = generateRoomCode(this.rooms);
    const clampedMax = Math.min(4, Math.max(2, Number(maxPlayers) || 4));
    const clampedTimer = Math.min(60, Math.max(10, Number(turnTimerSeconds) || 25));

    const hostPlayer = {
      id: player.id,
      name: player.name || 'Host',
      avatar: player.avatar || 'crown',
      color: getDefaultColorsForCount(clampedMax)[0],
      ready: true,
      isAI: false,
      connected: true,
      socketId: socket.id,
    };

    const room = {
      code,
      name: (roomName || `${hostPlayer.name}'s Room`).trim().slice(0, 32),
      isPrivate: Boolean(isPrivate),
      maxPlayers: clampedMax,
      turnTimerSeconds: clampedTimer,
      status: 'WAITING', // 'WAITING' | 'PLAYING' | 'FINISHED'
      hostId: hostPlayer.id,
      players: [hostPlayer],
      gameState: null,
      chat: [
        {
          id: crypto.randomUUID(),
          system: true,
          text: `Room ${code} created. Share the code or invite link with friends!`,
          timestamp: Date.now(),
        },
      ],
      turnDeadline: null,
      turnTimerHandle: null,
      aiTimerHandle: null,
      actionLock: false,
      startedAt: null,
      createdAt: Date.now(),
    };

    this.rooms.set(code, room);
    socket.join(code);
    this.socketToPlayer.set(socket.id, { roomCode: code, playerId: hostPlayer.id });
    this.broadcastRoomState(room);
    this.broadcastPublicRooms();
    return { room: this.serializeRoom(room) };
  }

  joinRoom(socket, { code, player }) {
    const cleanCode = String(code || '').trim().toUpperCase();
    const room = this.rooms.get(cleanCode);
    if (!room) {
      return { error: `Room "${cleanCode}" not found. Check the code and try again.` };
    }

    // Check if this player is already in the room (Reconnection!)
    const existing = room.players.find((p) => p.id === player.id);
    if (existing) {
      this.leaveCurrentRoom(socket, false, cleanCode);
      existing.socketId = socket.id;
      existing.connected = true;
      if (player.name) existing.name = player.name;
      if (player.avatar) existing.avatar = player.avatar;

      if (room.gameState) {
        const gp = room.gameState.players.find((p) => p.id === player.id);
        if (gp) gp.connected = true;
      }

      socket.join(cleanCode);
      this.socketToPlayer.set(socket.id, { roomCode: cleanCode, playerId: existing.id });

      room.chat.push({
        id: crypto.randomUUID(),
        system: true,
        text: `${existing.name} reconnected.`,
        timestamp: Date.now(),
      });

      this.broadcastRoomState(room);
      return { room: this.serializeRoom(room), reconnected: true };
    }

    if (room.status !== 'WAITING') {
      return { error: 'This match has already started.' };
    }
    if (room.players.length >= room.maxPlayers) {
      return { error: 'This room is already full.' };
    }

    this.leaveCurrentRoom(socket, true);

    const newPlayer = {
      id: player.id,
      name: player.name || `Player ${room.players.length + 1}`,
      avatar: player.avatar || 'rocket',
      color: this.pickNextColor(room),
      ready: false,
      isAI: false,
      connected: true,
      socketId: socket.id,
    };

    room.players.push(newPlayer);
    room.chat.push({
      id: crypto.randomUUID(),
      system: true,
      text: `${newPlayer.name} joined the room.`,
      timestamp: Date.now(),
    });

    socket.join(cleanCode);
    this.socketToPlayer.set(socket.id, { roomCode: cleanCode, playerId: newPlayer.id });
    this.broadcastRoomState(room);
    this.broadcastPublicRooms();
    return { room: this.serializeRoom(room) };
  }

  switchColor(socket, targetColor) {
    const ref = this.socketToPlayer.get(socket.id);
    if (!ref) return { error: 'Not in a room' };
    const room = this.rooms.get(ref.roomCode);
    if (!room || room.status !== 'WAITING') return { error: 'Cannot change color now' };
    if (!COLORS.includes(targetColor)) return { error: 'Invalid color' };

    const takenByOther = room.players.some((p) => p.color === targetColor && p.id !== ref.playerId);
    if (takenByOther) return { error: 'Color already taken' };

    const player = room.players.find((p) => p.id === ref.playerId);
    if (!player) return { error: 'Player not found' };
    player.color = targetColor;
    this.broadcastRoomState(room);
    return { ok: true };
  }

  toggleReady(socket) {
    const ref = this.socketToPlayer.get(socket.id);
    if (!ref) return { error: 'Not in a room' };
    const room = this.rooms.get(ref.roomCode);
    if (!room || room.status !== 'WAITING') return { error: 'Not in lobby' };
    const player = room.players.find((p) => p.id === ref.playerId);
    if (!player) return { error: 'Player not found' };

    player.ready = !player.ready;
    this.broadcastRoomState(room);
    return { ok: true };
  }

  addBot(socket, difficulty = 'medium') {
    const ref = this.socketToPlayer.get(socket.id);
    if (!ref) return { error: 'Not in a room' };
    const room = this.rooms.get(ref.roomCode);
    if (!room || room.status !== 'WAITING') return { error: 'Cannot add bot now' };
    if (room.hostId !== ref.playerId) return { error: 'Only host can add AI bots' };
    if (room.players.length >= room.maxPlayers) return { error: 'Room is full' };

    const botNum = room.players.filter((p) => p.isAI).length + 1;
    const bot = {
      id: `ai-bot-${crypto.randomUUID().slice(0, 6)}`,
      name: `Bot ${botNum} (${difficulty[0].toUpperCase() + difficulty.slice(1)})`,
      avatar: 'robot',
      color: this.pickNextColor(room),
      ready: true,
      isAI: true,
      aiDifficulty: difficulty,
      connected: true,
      socketId: null,
    };
    room.players.push(bot);
    room.chat.push({
      id: crypto.randomUUID(),
      system: true,
      text: `${bot.name} added to the lobby.`,
      timestamp: Date.now(),
    });
    this.broadcastRoomState(room);
    this.broadcastPublicRooms();
    return { ok: true };
  }

  removePlayerFromLobby(socket, targetPlayerId) {
    const ref = this.socketToPlayer.get(socket.id);
    if (!ref) return { error: 'Not in a room' };
    const room = this.rooms.get(ref.roomCode);
    if (!room || room.status !== 'WAITING') return { error: 'Cannot remove player now' };
    if (room.hostId !== ref.playerId) return { error: 'Only host can remove players' };
    if (targetPlayerId === room.hostId) return { error: 'Host cannot remove self' };

    const idx = room.players.findIndex((p) => p.id === targetPlayerId);
    if (idx === -1) return { error: 'Player not found' };
    const [removed] = room.players.splice(idx, 1);
    if (removed.socketId) {
      this.io.to(removed.socketId).emit('room:kicked', { code: room.code });
      const s = this.io.sockets.sockets.get(removed.socketId);
      if (s) s.leave(room.code);
      this.socketToPlayer.delete(removed.socketId);
    }
    this.broadcastRoomState(room);
    this.broadcastPublicRooms();
    return { ok: true };
  }

  startMatch(socket) {
    const ref = this.socketToPlayer.get(socket.id);
    if (!ref) return { error: 'Not in a room' };
    const room = this.rooms.get(ref.roomCode);
    if (!room) return { error: 'Room not found' };
    if (room.hostId !== ref.playerId) return { error: 'Only the host can start the match' };
    if (room.status !== 'WAITING') return { error: 'Match already started' };
    if (room.players.length < 2) return { error: 'Need at least 2 players to start' };

    const notReady = room.players.filter((p) => p.id !== room.hostId && !p.isAI && !p.ready);
    if (notReady.length > 0) {
      return { error: `Waiting for ${notReady.map((p) => p.name).join(', ')} to mark Ready.` };
    }

    room.status = 'PLAYING';
    room.startedAt = Date.now();
    room.gameState = createGameState({
      mode: 'online',
      roomCode: room.code,
      players: room.players,
      turnTimerSeconds: room.turnTimerSeconds,
    });

    room.chat.push({
      id: crypto.randomUUID(),
      system: true,
      text: 'Match started! Good luck everyone!',
      timestamp: Date.now(),
    });

    this.scheduleTurnTimer(room);
    this.broadcastRoomState(room);
    this.broadcastPublicRooms();
    this.maybeTriggerAITurn(room);
    return { ok: true };
  }

  rematch(socket) {
    const ref = this.socketToPlayer.get(socket.id);
    if (!ref) return { error: 'Not in a room' };
    const room = this.rooms.get(ref.roomCode);
    if (!room) return { error: 'Room not found' };

    this.clearTimers(room);
    room.status = 'WAITING';
    room.gameState = null;
    room.turnDeadline = null;
    room.players.forEach((p) => {
      p.ready = p.id === room.hostId || p.isAI;
    });
    room.chat.push({
      id: crypto.randomUUID(),
      system: true,
      text: 'Returned to lobby for a rematch!',
      timestamp: Date.now(),
    });
    this.broadcastRoomState(room);
    this.broadcastPublicRooms();
    return { ok: true };
  }

  clearTimers(room) {
    if (room.turnTimerHandle) {
      clearTimeout(room.turnTimerHandle);
      room.turnTimerHandle = null;
    }
    if (room.aiTimerHandle) {
      clearTimeout(room.aiTimerHandle);
      room.aiTimerHandle = null;
    }
  }

  scheduleTurnTimer(room) {
    if (room.turnTimerHandle) {
      clearTimeout(room.turnTimerHandle);
      room.turnTimerHandle = null;
    }
    if (!room.gameState || room.gameState.phase === 'FINISHED') {
      room.turnDeadline = null;
      return;
    }
    const seconds = room.turnTimerSeconds || 25;
    room.turnDeadline = Date.now() + seconds * 1000;
    const expectedTurn = room.gameState.turnNumber;
    const expectedPhase = room.gameState.phase;

    room.turnTimerHandle = setTimeout(() => {
      this.handleTurnTimeout(room.code, expectedTurn, expectedPhase);
    }, seconds * 1000 + 250);
  }

  handleTurnTimeout(roomCode, expectedTurn, expectedPhase) {
    const room = this.rooms.get(roomCode);
    if (!room || room.status !== 'PLAYING' || !room.gameState) return;
    if (room.gameState.phase === 'FINISHED') return;
    if (room.gameState.turnNumber !== expectedTurn || room.gameState.phase !== expectedPhase) return;

    const currentPlayer = room.gameState.players[room.gameState.currentTurnIndex];
    if (!currentPlayer) return;

    if (room.gameState.phase === 'ROLL') {
      this.executeRoll(room, currentPlayer.id, true);
    } else if (room.gameState.phase === 'MOVE') {
      const tokenIdx = chooseAIMove(room.gameState, room.gameState.currentTurnIndex);
      if (tokenIdx !== null) {
        this.executeMove(room, currentPlayer.id, tokenIdx, true);
      }
    }
  }

  maybeTriggerAITurn(room) {
    if (room.aiTimerHandle) {
      clearTimeout(room.aiTimerHandle);
      room.aiTimerHandle = null;
    }
    if (!room.gameState || room.gameState.phase === 'FINISHED') return;
    const current = room.gameState.players[room.gameState.currentTurnIndex];
    if (!current || !current.isAI) return;

    const delay = room.gameState.phase === 'ROLL' ? 750 : 650;
    room.aiTimerHandle = setTimeout(() => {
      if (!room.gameState || room.gameState.phase === 'FINISHED') return;
      const curr = room.gameState.players[room.gameState.currentTurnIndex];
      if (!curr || !curr.isAI) return;
      if (room.gameState.phase === 'ROLL') {
        this.executeRoll(room, curr.id, false);
      } else if (room.gameState.phase === 'MOVE') {
        const tokenIdx = chooseAIMove(room.gameState, room.gameState.currentTurnIndex);
        if (tokenIdx !== null) {
          this.executeMove(room, curr.id, tokenIdx, false);
        }
      }
    }, delay);
  }

  rollDice(socket) {
    const ref = this.socketToPlayer.get(socket.id);
    if (!ref) return { error: 'Not in a room' };
    const room = this.rooms.get(ref.roomCode);
    if (!room || room.status !== 'PLAYING' || !room.gameState) {
      return { error: 'Game is not active' };
    }
    return this.executeRoll(room, ref.playerId, false);
  }

  executeRoll(room, playerId, autoPlayed = false) {
    if (room.actionLock) return { error: 'Action in progress' };
    room.actionLock = true;
    try {
      const state = room.gameState;
      const playerIdx = state.players.findIndex((p) => p.id === playerId);
      if (playerIdx === -1 || playerIdx !== state.currentTurnIndex) {
        return { error: 'Wait for your turn!' };
      }

      const diceValue = crypto.randomInt(1, 7);
      const result = applyDiceRoll(state, playerIdx, diceValue);
      if (result.error) return { error: result.error };

      room.gameState = result.state;
      result.event.autoPlayed = autoPlayed;
      this.scheduleTurnTimer(room);

      this.io.to(room.code).emit('game:event', result.event);
      this.broadcastRoomState(room);

      // If still AI's turn (rolled valid moves), trigger AI move
      this.maybeTriggerAITurn(room);
      return { ok: true, event: result.event };
    } finally {
      room.actionLock = false;
    }
  }

  moveToken(socket, tokenIndex) {
    const ref = this.socketToPlayer.get(socket.id);
    if (!ref) return { error: 'Not in a room' };
    const room = this.rooms.get(ref.roomCode);
    if (!room || room.status !== 'PLAYING' || !room.gameState) {
      return { error: 'Game is not active' };
    }
    return this.executeMove(room, ref.playerId, Number(tokenIndex), false);
  }

  executeMove(room, playerId, tokenIndex, autoPlayed = false) {
    if (room.actionLock) return { error: 'Action in progress' };
    room.actionLock = true;
    try {
      const state = room.gameState;
      const playerIdx = state.players.findIndex((p) => p.id === playerId);
      if (playerIdx === -1 || playerIdx !== state.currentTurnIndex) {
        return { error: 'Wait for your turn!' };
      }

      const result = applyTokenMove(state, playerIdx, tokenIndex);
      if (result.error) return { error: result.error };

      room.gameState = result.state;
      result.event.autoPlayed = autoPlayed;

      if (result.state.phase === 'FINISHED') {
        room.status = 'FINISHED';
        this.clearTimers(room);
        room.turnDeadline = null;
        const winner = result.state.players.find((p) => p.id === result.state.winnerId);
        const durationSeconds = room.startedAt ? (Date.now() - room.startedAt) / 1000 : 0;
        try {
          recordMatchResult({
            id: crypto.randomUUID(),
            mode: 'online',
            roomCode: room.code,
            winnerId: winner?.id,
            winnerName: winner?.name,
            winnerColor: winner?.color,
            players: result.state.players.map((p) => ({
              id: p.id,
              name: p.name,
              color: p.color,
              avatar: p.avatar,
              isAI: p.isAI,
            })),
            rankings: result.state.rankings,
            durationSeconds,
          });
        } catch (err) {
          console.error('Failed to record online match result:', err);
        }
      } else {
        this.scheduleTurnTimer(room);
      }

      this.io.to(room.code).emit('game:event', result.event);
      this.broadcastRoomState(room);

      if (result.state.phase !== 'FINISHED') {
        this.maybeTriggerAITurn(room);
      }
      return { ok: true, event: result.event };
    } finally {
      room.actionLock = false;
    }
  }

  sendChat(socket, text) {
    const ref = this.socketToPlayer.get(socket.id);
    if (!ref) return;
    const room = this.rooms.get(ref.roomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === ref.playerId);
    if (!player) return;
    const clean = String(text || '').trim().slice(0, 220);
    if (!clean) return;

    const msg = {
      id: crypto.randomUUID(),
      playerId: player.id,
      playerName: player.name,
      color: player.color,
      avatar: player.avatar,
      text: clean,
      timestamp: Date.now(),
    };
    room.chat.push(msg);
    if (room.chat.length > 80) room.chat = room.chat.slice(-80);
    this.io.to(room.code).emit('chat:message', msg);
    this.persistRoom(room);
  }

  sendEmoji(socket, emoji) {
    const ref = this.socketToPlayer.get(socket.id);
    if (!ref) return;
    const room = this.rooms.get(ref.roomCode);
    if (!room) return;
    const player = room.players.find((p) => p.id === ref.playerId);
    if (!player) return;

    const clean = String(emoji || '').trim().slice(0, 8);
    if (!clean) return;

    this.io.to(room.code).emit('emoji:reaction', {
      id: crypto.randomUUID(),
      playerId: player.id,
      playerName: player.name,
      color: player.color,
      emoji: clean,
      timestamp: Date.now(),
    });
  }

  leaveCurrentRoom(socket, explicitLeave = true, exceptRoomCode = null) {
    const ref = this.socketToPlayer.get(socket.id);
    if (!ref) return;
    if (exceptRoomCode && ref.roomCode === exceptRoomCode) return;

    this.socketToPlayer.delete(socket.id);
    const room = this.rooms.get(ref.roomCode);
    if (!room) return;
    socket.leave(room.code);

    const player = room.players.find((p) => p.id === ref.playerId);
    if (!player) return;

    if (room.status === 'WAITING' && explicitLeave) {
      room.players = room.players.filter((p) => p.id !== ref.playerId);
      room.chat.push({
        id: crypto.randomUUID(),
        system: true,
        text: `${player.name} left the room.`,
        timestamp: Date.now(),
      });

      const remainingHumans = room.players.filter((p) => !p.isAI);
      if (remainingHumans.length === 0) {
        this.clearTimers(room);
        this.rooms.delete(room.code);
        deleteSavedRoom(room.code);
        this.broadcastPublicRooms();
        return;
      }

      if (room.hostId === ref.playerId) {
        room.hostId = remainingHumans[0].id;
        remainingHumans[0].ready = true;
        room.chat.push({
          id: crypto.randomUUID(),
          system: true,
          text: `${remainingHumans[0].name} is now the host.`,
          timestamp: Date.now(),
        });
      }

      this.broadcastRoomState(room);
      this.broadcastPublicRooms();
    } else {
      // Mid-game or transient disconnect: keep seat & allow reconnection!
      player.connected = false;
      player.socketId = null;
      if (room.gameState) {
        const gp = room.gameState.players.find((p) => p.id === player.id);
        if (gp) gp.connected = false;
      }
      room.chat.push({
        id: crypto.randomUUID(),
        system: true,
        text: `${player.name} disconnected. Waiting for reconnection...`,
        timestamp: Date.now(),
      });
      this.broadcastRoomState(room);
    }
  }

  handleDisconnect(socket) {
    this.leaveCurrentRoom(socket, false);
  }

  getAllRoomsForAdmin() {
    const list = [];
    for (const room of this.rooms.values()) {
      const host = room.players.find((p) => p.id === room.hostId);
      list.push({
        code: room.code,
        name: room.name,
        isPrivate: room.isPrivate,
        status: room.status,
        maxPlayers: room.maxPlayers,
        turnTimerSeconds: room.turnTimerSeconds,
        hostName: host?.name || 'Host',
        turnNumber: room.gameState?.turnNumber || 0,
        phase: room.gameState?.phase || null,
        players: room.players.map((p) => ({
          id: p.id,
          name: p.name,
          color: p.color,
          isAI: p.isAI,
          connected: p.connected,
        })),
        createdAt: room.createdAt,
      });
    }
    return list.sort((a, b) => b.createdAt - a.createdAt);
  }

  adminCloseRoom(code) {
    const cleanCode = String(code || '').trim().toUpperCase();
    const room = this.rooms.get(cleanCode);
    if (!room) return false;

    this.clearTimers(room);
    this.io.to(cleanCode).emit('room:kicked', { code: cleanCode, reason: 'Closed by Admin AMAN' });
    for (const p of room.players) {
      if (p.socketId) {
        const s = this.io.sockets.sockets.get(p.socketId);
        if (s) s.leave(cleanCode);
        this.socketToPlayer.delete(p.socketId);
      }
    }
    this.rooms.delete(cleanCode);
    deleteSavedRoom(cleanCode);
    this.broadcastPublicRooms();
    return true;
  }

  adminBroadcastToRoom(code, text, adminName = 'AMAN') {
    const cleanCode = String(code || '').trim().toUpperCase();
    const room = this.rooms.get(cleanCode);
    if (!room) return false;
    const clean = String(text || '').trim().slice(0, 220);
    if (!clean) return false;

    const msg = {
      id: crypto.randomUUID(),
      system: true,
      text: `[ADMIN ${adminName}]: ${clean}`,
      timestamp: Date.now(),
    };
    room.chat.push(msg);
    if (room.chat.length > 80) room.chat = room.chat.slice(-80);
    this.io.to(cleanCode).emit('chat:message', msg);
    this.persistRoom(room);
    return true;
  }
}
