import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { io } from '../client/node_modules/socket.io-client/build/esm/index.js';

const PORT = 3199;
const BASE = `http://127.0.0.1:${PORT}`;

function waitForServer(url, proc, timeoutMs = 10000) {
  const start = Date.now();
  let lastErr = '';
  return new Promise((resolve, reject) => {
    const attempt = async () => {
      try {
        const res = await fetch(`${url}/api/health`);
        if (res.ok) return resolve(await res.json());
        lastErr = `HTTP ${res.status}`;
      } catch (err) {
        lastErr = err?.cause?.code || err?.message || String(err);
      }
      if (Date.now() - start > timeoutMs) {
        return reject(new Error(`Server failed to start in time (lastErr=${lastErr})`));
      }
      setTimeout(attempt, 200);
    };
    attempt();
  });
}

function emitAck(socket, event, ...args) {
  return new Promise((resolve) => {
    socket.emit(event, ...args, (res) => resolve(res));
  });
}

async function run() {
  const proc = spawn('node', ['server/index.js'], {
    env: { ...process.env, PORT: String(PORT) },
    stdio: ['ignore', 'pipe', 'pipe'],
  });

  let stdout = '';
  let stderr = '';
  proc.stdout.on('data', (d) => (stdout += d.toString()));
  proc.stderr.on('data', (d) => (stderr += d.toString()));

  try {
    const health = await waitForServer(BASE, proc);
    assert.equal(health.ok, true);
    console.log('✓ Server health check passed');

    // 1. Register & Login & Profile & History REST tests
    const uniq = Date.now();
    const regRes = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        username: `testuser_${uniq}`,
        displayName: 'Test Champ',
        password: 'password123',
        avatar: 'dragon',
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert.ok(regData.token);
    assert.equal(regData.user.displayName, 'Test Champ');
    console.log('✓ Auth register passed');

    const loginRes = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: `testuser_${uniq}`, password: 'password123' }),
    });
    assert.equal(loginRes.status, 200);
    console.log('✓ Auth login passed');

    const profRes = await fetch(`${BASE}/api/profile`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${regData.token}`,
      },
      body: JSON.stringify({ displayName: 'Royal Champ', avatar: 'crown' }),
    });
    assert.equal(profRes.status, 200);
    const profData = await profRes.json();
    assert.equal(profData.user.displayName, 'Royal Champ');
    console.log('✓ Profile update passed');

    // 2. Serve built frontend HTML check
    const htmlRes = await fetch(`${BASE}/`);
    assert.equal(htmlRes.status, 200);
    const htmlText = await htmlRes.text();
    assert.ok(htmlText.includes('Ludo Royale'));
    console.log('✓ Production frontend serving passed');

    // 3. Real-time Socket.IO two-player match + reconnection + anti-cheat
    const s1 = io(BASE, { transports: ['websocket'] });
    const s2 = io(BASE, { transports: ['websocket'] });

    await Promise.all([
      new Promise((r) => s1.on('connect', r)),
      new Promise((r) => s2.on('connect', r)),
    ]);

    const p1 = { id: regData.user.id, name: 'Royal Champ', avatar: 'crown' };
    const p2 = { id: `guest-e2e-${uniq}`, name: 'Friend Two', avatar: 'rocket' };

    const createRes = await emitAck(s1, 'room:create', {
      roomName: 'E2E Match',
      isPrivate: false,
      maxPlayers: 2,
      turnTimerSeconds: 20,
      player: p1,
    });
    assert.ok(createRes.room?.code);
    const code = createRes.room.code;
    console.log(`✓ Room created (${code})`);

    // Public room check
    const roomsRes = await fetch(`${BASE}/api/rooms`);
    const roomsJson = await roomsRes.json();
    assert.ok(roomsJson.rooms.some((r) => r.code === code));
    console.log('✓ Public room listed');

    const joinRes = await emitAck(s2, 'room:join', { code, player: p2 });
    assert.equal(joinRes.room.players.length, 2);
    console.log('✓ Player 2 joined via code');

    // Ready & Start
    await emitAck(s2, 'room:toggle_ready');
    const startRes = await emitAck(s1, 'room:start');
    assert.equal(startRes.ok, true);
    console.log('✓ Match started');

    // Anti-cheat: Player 2 tries to roll out of turn (Player 1 is red -> index 0)
    const cheatRoll = await emitAck(s2, 'game:roll');
    assert.ok(cheatRoll.error);
    console.log('✓ Server rejected out-of-turn roll');

    // Player 1 rolls dice on server
    const roll1 = await emitAck(s1, 'game:roll');
    assert.equal(roll1.ok, true);
    assert.ok(roll1.event.diceValue >= 1 && roll1.event.diceValue <= 6);
    console.log(`✓ Authoritative server roll succeeded (rolled ${roll1.event.diceValue})`);

    // Chat & Emoji test
    const chatPromise = new Promise((resolve) => {
      s2.once('chat:message', (msg) => {
        if (msg.text === 'Good luck!') resolve(msg);
      });
    });
    s1.emit('chat:send', 'Good luck!');
    await chatPromise;
    console.log('✓ Real-time chat verified');

    const emojiPromise = new Promise((resolve) => {
      s1.once('emoji:reaction', (r) => resolve(r));
    });
    s2.emit('emoji:send', '🎲');
    const emojiEvt = await emojiPromise;
    assert.equal(emojiEvt.emoji, '🎲');
    console.log('✓ Real-time emoji reaction verified');

    // Reconnection test for Player 2
    s2.disconnect();
    await new Promise((r) => setTimeout(r, 250));
    const s2Re = io(BASE, { transports: ['websocket'] });
    await new Promise((r) => s2Re.on('connect', r));
    const reJoin = await emitAck(s2Re, 'room:join', { code, player: p2 });
    assert.equal(reJoin.reconnected, true);
    assert.equal(reJoin.room.status, 'PLAYING');
    console.log('✓ Player 2 mid-game reconnection verified');

    // 4. Admin Portal (AMAN) tests
    const unauthAdmin = await fetch(`${BASE}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${regData.token}` },
    });
    assert.equal(unauthAdmin.status, 403);
    console.log('✓ Non-admin blocked from Admin API (403)');

    const adminLoginRes = await fetch(`${BASE}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'AMAN', passcode: process.env.LUDO_ADMIN_KEY || 'aman1234' }),
    });
    assert.equal(adminLoginRes.status, 200);
    const adminAuth = await adminLoginRes.json();
    assert.equal(adminAuth.admin.name, 'AMAN');
    console.log('✓ Admin AMAN login verified');

    const adminRoomsRes = await fetch(`${BASE}/api/admin/rooms`, {
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    });
    const adminRoomsJson = await adminRoomsRes.json();
    assert.ok(adminRoomsJson.rooms.some((r) => r.code === code));
    console.log('✓ Admin live rooms inspection verified');

    const announcePromise = new Promise((resolve) => {
      s1.once('admin:announcement', (payload) => resolve(payload));
    });
    const announceRes = await fetch(`${BASE}/api/admin/announce`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify({ message: 'Welcome from Admin AMAN!' }),
    });
    assert.equal(announceRes.status, 200);
    const announced = await announcePromise;
    assert.equal(announced.adminName, 'AMAN');
    console.log('✓ Admin global live broadcast verified');

    const closeRes = await fetch(`${BASE}/api/admin/rooms/${code}/close`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminAuth.token}` },
    });
    assert.equal(closeRes.status, 200);
    console.log('✓ Admin close room verified');

    const origPass = process.env.LUDO_ADMIN_KEY || 'aman1234';
    const badPwChange = await fetch(`${BASE}/api/admin/password`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify({ currentPassword: 'wrong_password', newPassword: 'new_secure_pw' }),
    });
    assert.equal(badPwChange.status, 401);

    const goodPwChange = await fetch(`${BASE}/api/admin/password`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminAuth.token}`,
      },
      body: JSON.stringify({ currentPassword: origPass, newPassword: 'new_secure_pw' }),
    });
    assert.equal(goodPwChange.status, 200);

    const oldLogin = await fetch(`${BASE}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'AMAN', passcode: origPass }),
    });
    assert.equal(oldLogin.status, 401);

    const newLogin = await fetch(`${BASE}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ name: 'AMAN', passcode: 'new_secure_pw' }),
    });
    assert.equal(newLogin.status, 200);
    const newAuth = await newLogin.json();

    // Restore original password so test leaves DB clean
    const restorePw = await fetch(`${BASE}/api/admin/password`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newAuth.token}`,
      },
      body: JSON.stringify({ currentPassword: 'new_secure_pw', newPassword: origPass }),
    });
    assert.equal(restorePw.status, 200);
    console.log('✓ Admin password change & verification passed');

    s1.disconnect();
    s2Re.disconnect();
    console.log('ALL E2E CHECKS PASSED');
  } finally {
    proc.kill();
    if (stderr) console.error('Server stderr:', stderr);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
