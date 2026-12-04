import assert from 'node:assert/strict';
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { io } from '../client/node_modules/socket.io-client/build/esm/index.js';
import {
  clearLoginAttempts,
  saveCachedGeoByIpHash,
  saveCachedGpsEnrichment,
} from '../server/db.js';
import { hashIpAddress, normalizeIndianStateName } from '../server/geoService.js';
import { formatGpsCacheCell } from '../server/gpsService.js';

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

    // 1. Camera-Based Register & Validation & Photo Security tests
    const uniq = Date.now();
    // Minimal valid 12-byte JPEG header bytes for server-side magic-byte validation
    const validJpegBytes = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
    const validPhotoDataUrl = `data:image/jpeg;base64,${validJpegBytes.toString('base64')}`;

    // Optional camera photo: registering without photo succeeds cleanly (Case 2 / optional signup)
    const noPhotoRes = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Optional Photo User',
        username: `optphoto_${uniq}`,
        email: `optphoto_${uniq}@example.com`,
        mobile: '+919876543210',
        password: 'password123',
        confirmPassword: 'password123',
      }),
    });
    assert.equal(noPhotoRes.status, 201);
    const noPhotoData = await noPhotoRes.json();
    assert.equal(noPhotoData.user.hasPhoto, false);
    assert.equal(noPhotoData.user.photoStatus, 'Not Provided');

    // Reject forged non-image bytes pretending to be JPEG when photo is provided
    const fakePhotoRes = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Fake Photo User',
        username: `fakephoto_${uniq}`,
        email: `fakephoto_${uniq}@example.com`,
        mobile: '+919876543210',
        password: 'password123',
        confirmPassword: 'password123',
        photo: `data:image/jpeg;base64,${Buffer.from('not-an-image-payload').toString('base64')}`,
      }),
    });
    assert.equal(fakePhotoRes.status, 400);
    console.log('✓ Optional registration without photo passed and invalid camera images rejected');

    // Automatic photo upload endpoint: reject invalid image, accept valid JPEG
    const badUploadRes = await fetch(`${BASE}/api/auth/upload-photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        photo: `data:image/jpeg;base64,${Buffer.from('not-an-image-payload').toString('base64')}`,
      }),
    });
    assert.equal(badUploadRes.status, 400);

    const autoUploadRes = await fetch(`${BASE}/api/auth/upload-photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ photo: validPhotoDataUrl }),
    });
    assert.equal(autoUploadRes.status, 201);
    const autoUploadData = await autoUploadRes.json();
    assert.ok(autoUploadData.photoUploadToken);
    console.log('✓ Automatic camera photo upload endpoint verified');

    // Valid registration linked to automatically uploaded photo token
    const regRes = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Test Champ',
        username: `testuser_${uniq}`,
        email: `testuser_${uniq}@example.com`,
        mobile: '+91 9876543210',
        displayName: 'Test Champ',
        password: 'password123',
        confirmPassword: 'password123',
        avatar: 'dragon',
        photoUploadToken: autoUploadData.photoUploadToken,
      }),
    });
    assert.equal(regRes.status, 201);
    const regData = await regRes.json();
    assert.ok(regData.token);
    assert.equal(regData.user.fullName, 'Test Champ');
    assert.equal(regData.user.hasPhoto, true);
    assert.equal(regData.user.status, 'active');
    console.log('✓ Registration linked to automatic photo upload passed');

    // Reusing consumed photoUploadToken must fail (400)
    const reuseTokenRes = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Reuse User',
        username: `reuse_${uniq}`,
        email: `reuse_${uniq}@example.com`,
        mobile: '+91 9876543210',
        password: 'password123',
        confirmPassword: 'password123',
        photoUploadToken: autoUploadData.photoUploadToken,
      }),
    });
    assert.equal(reuseTokenRes.status, 400);
    console.log('✓ Single-use photoUploadToken enforcement verified');

    // Prevent duplicate email
    const dupEmailRes = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Dup User',
        username: `other_${uniq}`,
        email: `testuser_${uniq}@example.com`,
        mobile: '+91 9998887776',
        password: 'password123',
        confirmPassword: 'password123',
        photo: validPhotoDataUrl,
      }),
    });
    assert.equal(dupEmailRes.status, 409);

    // Register second regular user to verify private photo isolation
    const reg2Res = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Second User',
        username: `second_${uniq}`,
        email: `second_${uniq}@example.com`,
        mobile: '+91 9112233445',
        password: 'password123',
        confirmPassword: 'password123',
        photo: validPhotoDataUrl,
      }),
    });
    assert.equal(reg2Res.status, 201);
    const reg2Data = await reg2Res.json();

    // Photo access control: unauth=401, other user=403, owner=200
    const unauthPhoto = await fetch(`${BASE}/api/users/${regData.user.id}/photo`);
    assert.equal(unauthPhoto.status, 401);
    const otherUserPhoto = await fetch(`${BASE}/api/users/${regData.user.id}/photo`, {
      headers: { Authorization: `Bearer ${reg2Data.token}` },
    });
    assert.equal(otherUserPhoto.status, 403);
    const ownerPhoto = await fetch(`${BASE}/api/users/${regData.user.id}/photo`, {
      headers: { Authorization: `Bearer ${regData.token}` },
    });
    assert.equal(ownerPhoto.status, 200);
    console.log('✓ Private profile photo access control verified');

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

    // 4. Admin Portal () tests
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

    // Admin User Photo Gallery & Controls tests
    const adminPhotoRes = await fetch(`${BASE}/api/users/${regData.user.id}/photo`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(adminPhotoRes.status, 200);
    console.log('✓ Admin can view registered user camera photo');

    const overviewRes = await fetch(`${BASE}/api/admin/overview`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    const overviewData = await overviewRes.json();
    assert.ok(overviewData.totalUsers >= 2);
    assert.ok(overviewData.registeredToday >= 2);
    assert.ok(overviewData.registeredThisMonth >= 2);
    console.log('✓ Admin dashboard KPIs verified');

    // Block user -> login rejected (403) -> Unblock -> login succeeds (200)
    const blockRes = await fetch(`${BASE}/api/admin/users/${reg2Data.user.id}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newAuth.token}`,
      },
      body: JSON.stringify({ status: 'blocked' }),
    });
    assert.equal(blockRes.status, 200);

    const blockedLogin = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: `second_${uniq}`, password: 'password123' }),
    });
    assert.equal(blockedLogin.status, 403);

    const unblockRes = await fetch(`${BASE}/api/admin/users/${reg2Data.user.id}/status`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newAuth.token}`,
      },
      body: JSON.stringify({ status: 'active' }),
    });
    assert.equal(unblockRes.status, 200);
    console.log('✓ Admin block/unblock enforcement verified');

    // CSV Export
    const csvRes = await fetch(`${BASE}/api/admin/users/export.csv`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(csvRes.status, 200);
    const csvText = await csvRes.text();
    assert.ok(csvText.includes(`testuser_${uniq}@example.com`));
    console.log('✓ Admin CSV export verified');

    // Delete user & confirm stored photo is also deleted (404)
    const delUserRes = await fetch(`${BASE}/api/admin/users/${reg2Data.user.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(delUserRes.status, 200);
    const deletedPhotoCheck = await fetch(`${BASE}/api/users/${reg2Data.user.id}/photo`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(deletedPhotoCheck.status, 404);
    console.log('✓ Admin delete user & photo cleanup verified');

    // User Password Management (bcrypt, never expose hashes, reset link, direct reset, force change, revoke sessions)
    const nonAdminPwMgmt = await fetch(`${BASE}/api/admin/password-management`, {
      headers: { Authorization: `Bearer ${regData.token}` },
    });
    assert.equal(nonAdminPwMgmt.status, 403);

    const pwMgmtRes = await fetch(`${BASE}/api/admin/password-management`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(pwMgmtRes.status, 200);
    const pwMgmtJson = await pwMgmtRes.json();
    const targetUserEntry = pwMgmtJson.users.find((u) => u.id === regData.user.id);
    assert.ok(targetUserEntry);
    assert.equal(targetUserEntry.password_hash, undefined);
    assert.equal(targetUserEntry.passwordHash, undefined);
    assert.ok(targetUserEntry.passwordUpdatedAt);
    console.log('✓ Admin Password Management overview & hash redaction verified');

    // Generate time-limited reset link -> revokes user session -> user resets via link
    const resetLinkRes = await fetch(`${BASE}/api/admin/users/${regData.user.id}/reset-link`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newAuth.token}`,
      },
      body: JSON.stringify({ revokeSessions: true }),
    });
    assert.equal(resetLinkRes.status, 200);
    const resetLinkData = await resetLinkRes.json();
    const resetTokenParam = new URL(`http://localhost${resetLinkData.resetPath}`).searchParams.get('resetToken');
    assert.ok(resetTokenParam);

    // Old user token was revoked
    const revokedMe = await fetch(`${BASE}/api/auth/me`, {
      headers: { Authorization: `Bearer ${regData.token}` },
    });
    assert.equal(revokedMe.status, 401);

    const verifyLinkRes = await fetch(`${BASE}/api/auth/reset-password/verify?token=${encodeURIComponent(resetTokenParam)}`);
    assert.equal(verifyLinkRes.status, 200);

    const applyResetRes = await fetch(`${BASE}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: resetTokenParam,
        newPassword: 'user_reset_pw1',
        confirmPassword: 'user_reset_pw1',
      }),
    });
    assert.equal(applyResetRes.status, 200);

    // Reusing consumed reset token fails
    const reuseLinkRes = await fetch(`${BASE}/api/auth/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        token: resetTokenParam,
        newPassword: 'user_reset_pw2',
        confirmPassword: 'user_reset_pw2',
      }),
    });
    assert.equal(reuseLinkRes.status, 400);
    console.log('✓ Time-limited user reset link & session revocation verified');

    // Admin direct reset with forceChangeNextLogin -> user logs in -> forced to change password
    const directResetRes = await fetch(`${BASE}/api/admin/users/${regData.user.id}/reset-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${newAuth.token}`,
      },
      body: JSON.stringify({ newPassword: 'temp_pw_888', forceChangeNextLogin: true }),
    });
    assert.equal(directResetRes.status, 200);

    const tempLoginRes = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: `testuser_${uniq}`, password: 'temp_pw_888' }),
    });
    assert.equal(tempLoginRes.status, 200);
    const tempLoginData = await tempLoginRes.json();
    assert.equal(tempLoginData.user.mustChangePassword, true);

    const forcedChangeRes = await fetch(`${BASE}/api/auth/change-password`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${tempLoginData.token}`,
      },
      body: JSON.stringify({
        currentPassword: 'temp_pw_888',
        newPassword: 'final_user_pw99',
        confirmPassword: 'final_user_pw99',
      }),
    });
    assert.equal(forcedChangeRes.status, 200);
    const forcedData = await forcedChangeRes.json();
    assert.equal(forcedData.user.mustChangePassword, false);

    // Admin explicit revoke sessions
    const revokeSessRes = await fetch(`${BASE}/api/admin/users/${regData.user.id}/revoke-sessions`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(revokeSessRes.status, 200);
    const afterRevokeMe = await fetch(`${BASE}/api/auth/me`, {
      headers: { Authorization: `Bearer ${forcedData.token}` },
    });
    assert.equal(afterRevokeMe.status, 401);
    console.log('✓ Admin direct reset, forced change at login, and session revocation verified');

    // Device Detection & Admin Device Monitoring tests
    const freshLogin = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: `testuser_${uniq}`, password: 'final_user_pw99' }),
    });
    const freshUserAuth = await freshLogin.json();

    const imeiRejected = await fetch(`${BASE}/api/visitors/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorId: `vis-${uniq}-1`, imei: '123456789012345' }),
    });
    assert.equal(imeiRejected.status, 400);

    const visId = `vis-${uniq}-phone`;
    const firstVisitRes = await fetch(`${BASE}/api/visitors/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitorId: visId,
        brand: 'Samsung',
        phoneModel: 'SM-S918B',
        osName: 'Android',
        osVersion: '14',
        browserName: 'Chrome',
        browserVersion: '130.0',
        screenResolution: '412 x 915',
        deviceType: 'Mobile',
      }),
    });
    assert.equal(firstVisitRes.status, 201);
    const firstVisitData = await firstVisitRes.json();
    assert.equal(firstVisitData.visitCount, 1);
    assert.equal(firstVisitData.isRegistered, false);

    // Returning visit with authenticated user token updates visitCount=2 and links Registered account
    const returnVisitRes = await fetch(`${BASE}/api/visitors/track`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${freshUserAuth.token}`,
      },
      body: JSON.stringify({
        visitorId: visId,
        brand: 'Samsung',
        phoneModel: 'SM-S918B',
        osName: 'Android',
        osVersion: '14',
        browserName: 'Chrome',
        browserVersion: '130.0',
        screenResolution: '412 x 915',
        deviceType: 'Mobile',
      }),
    });
    assert.equal(returnVisitRes.status, 201);
    const returnVisitData = await returnVisitRes.json();
    assert.equal(returnVisitData.visitCount, 2);
    assert.equal(returnVisitData.isRegistered, true);

    // Missing phone model defaults cleanly to 'Exact Model Not Available' & 'Unknown' brand
    const unknownModelRes = await fetch(`${BASE}/api/visitors/track`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitorId: `vis-${uniq}-desk`,
        brand: 'Unknown',
        phoneModel: '',
        osName: 'Windows',
        osVersion: '11',
        browserName: 'Edge',
        browserVersion: '130.0',
        screenResolution: '1920 x 1080',
        deviceType: 'Desktop / Laptop',
      }),
    });
    assert.equal(unknownModelRes.status, 201);

    // Server-side User-Agent detection (iPhone Safari hiding exact model + later login linking via visitorId)
    const iphoneVisId = `vis-${uniq}-iphone`;
    const iphoneRes = await fetch(`${BASE}/api/visitors/track`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1',
      },
      body: JSON.stringify({
        visitorId: iphoneVisId,
        screenResolution: '390 x 844',
      }),
    });
    assert.equal(iphoneRes.status, 201);

    // Logging in with visitorId links anonymous device record to account
    const loginLinkRes = await fetch(`${BASE}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: `optphoto_${uniq}`,
        password: 'password123',
        visitorId: iphoneVisId,
      }),
    });
    assert.equal(loginLinkRes.status, 200);

    // Non-admin user blocked from Admin Device Monitoring API
    const nonAdminDevices = await fetch(`${BASE}/api/admin/devices`, {
      headers: { Authorization: `Bearer ${freshUserAuth.token}` },
    });
    assert.equal(nonAdminDevices.status, 403);

    // Admin fetches devices & usage stats
    const adminDevicesRes = await fetch(`${BASE}/api/admin/devices`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(adminDevicesRes.status, 200);
    const adminDevicesJson = await adminDevicesRes.json();
    const samsungRec = adminDevicesJson.devices.find((d) => d.visitorId === visId);
    const deskRec = adminDevicesJson.devices.find((d) => d.visitorId === `vis-${uniq}-desk`);
    const iphoneRec = adminDevicesJson.devices.find((d) => d.visitorId === iphoneVisId);
    assert.ok(samsungRec);
    assert.equal(samsungRec.brand, 'Samsung');
    assert.equal(samsungRec.phoneModel, 'SM-S918B');
    assert.equal(samsungRec.exactModel, 'Galaxy S23 Ultra (SM-S918B)');
    assert.equal(samsungRec.visitCount, 2);
    assert.equal(samsungRec.isRegistered, true);
    assert.equal(deskRec.phoneModel, 'Exact Model Not Available');
    assert.equal(deskRec.brand, 'Unknown');
    assert.ok(iphoneRec);
    assert.equal(iphoneRec.brand, 'Apple');
    assert.equal(iphoneRec.deviceType, 'iPhone');
    assert.equal(iphoneRec.phoneModel, 'Exact Model Not Available');
    assert.equal(iphoneRec.isRegistered, true);
    assert.equal(iphoneRec.username, `optphoto_${uniq}`);
    assert.ok(iphoneRec.userAgent.includes('iPhone'));
    assert.ok(adminDevicesJson.stats.totalVisitors >= 3);
    assert.ok(adminDevicesJson.stats.topModels.some((m) => m.phoneModel === 'SM-S918B'));

    const deviceCsvRes = await fetch(`${BASE}/api/admin/devices/export.csv`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(deviceCsvRes.status, 200);
    const deviceCsvText = await deviceCsvRes.text();
    assert.ok(deviceCsvText.includes('Galaxy S23 Ultra (SM-S918B)'));
    console.log('✓ Automatic device catalog, server-side UA/Client Hints detection, login linking, and CSV export verified');

    // Visitor Duration & Activity Tracking + Real-Time Admin Socket.IO Monitoring
    const adminMonitorSocket = io(BASE, { transports: ['websocket'] });
    await new Promise((r) => adminMonitorSocket.on('connect', r));

    // Reject non-admin subscription
    const badSub = await emitAck(adminMonitorSocket, 'admin:subscribe', freshUserAuth.token);
    assert.ok(badSub.error);

    // Valid Admin subscription
    const goodSub = await emitAck(adminMonitorSocket, 'admin:subscribe', newAuth.token);
    assert.equal(goodSub.ok, true);

    const liveActivityPromise = new Promise((resolve) => {
      adminMonitorSocket.once('admin:visitor_activity', (payload) => resolve(payload));
    });

    const sesId = `ses-${uniq}-1`;
    const actStartRes = await fetch(`${BASE}/api/visitors/activity/start`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${freshUserAuth.token}`,
      },
      body: JSON.stringify({
        sessionId: sesId,
        visitorId: visId,
        deviceModel: 'SM-S918B',
        brand: 'Samsung',
        currentPage: 'home',
      }),
    });
    assert.equal(actStartRes.status, 201);

    // Duplicate start with same sessionId must NOT create duplicate session rows
    const dupStartRes = await fetch(`${BASE}/api/visitors/activity/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: sesId, visitorId: visId, currentPage: 'home' }),
    });
    assert.equal(dupStartRes.status, 201);

    const liveActPayload = await liveActivityPromise;
    assert.ok(liveActPayload.stats.currentlyActiveVisitors >= 1);

    const hbRes = await fetch(`${BASE}/api/visitors/activity/heartbeat`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${freshUserAuth.token}`,
      },
      body: JSON.stringify({
        sessionId: sesId,
        visitorId: visId,
        activeMs: 42000,
        inactiveMs: 8000,
        isPaused: true,
        currentPage: 'board',
        pageDurations: { home: 12000, board: 30000 },
      }),
    });
    assert.equal(hbRes.status, 200);

    // Beacon-style text/plain end request
    const endRes = await fetch(`${BASE}/api/visitors/activity/end`, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({
        sessionId: sesId,
        visitorId: visId,
        authToken: freshUserAuth.token,
        activeMs: 50000,
        inactiveMs: 10000,
        currentPage: 'board',
        pageDurations: { home: 12000, board: 38000 },
      }),
    });
    assert.equal(endRes.status, 200);

    // Non-admin blocked from Admin Activity Analytics
    const nonAdminAct = await fetch(`${BASE}/api/admin/activity/overview`, {
      headers: { Authorization: `Bearer ${freshUserAuth.token}` },
    });
    assert.equal(nonAdminAct.status, 403);

    const actOvRes = await fetch(`${BASE}/api/admin/activity/overview`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(actOvRes.status, 200);
    const actOvJson = await actOvRes.json();
    const visRow = actOvJson.visitors.find((v) => v.visitorId === visId);
    assert.ok(visRow);
    assert.equal(visRow.totalTimeMs, 60000);
    assert.equal(visRow.sessionCount, 1);

    const visDetailRes = await fetch(`${BASE}/api/admin/activity/visitor/${encodeURIComponent(visId)}`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(visDetailRes.status, 200);
    const visDetailJson = await visDetailRes.json();
    assert.equal(visDetailJson.metrics.lifetimeMs, 60000);
    assert.equal(visDetailJson.metrics.activeLifetimeMs, 50000);
    assert.equal(visDetailJson.metrics.inactiveLifetimeMs, 10000);
    assert.equal(visDetailJson.pageBreakdown[0].page, 'board');
    assert.equal(visDetailJson.pageBreakdown[0].durationMs, 38000);
    assert.equal(visDetailJson.sessions.length, 1);
    assert.equal(visDetailJson.sessions[0].isActive, false);

    // Geographic Visitor & State Tracking Analytics (India map, cache, filters, privacy masking)
    assert.equal(normalizeIndianStateName('IN', 'Orissa'), 'Odisha');
    assert.equal(normalizeIndianStateName('IN', 'NCT of Delhi'), 'Delhi');

    const odishaIp = '103.55.100.10';
    const mhIp = '49.36.88.20';
    saveCachedGeoByIpHash(hashIpAddress(odishaIp), {
      country: 'India',
      countryCode: 'IN',
      state: 'Orissa',
      region: 'Odisha',
      city: 'Bhubaneswar',
      latitude: 20.2961,
      longitude: 85.8245,
      isp: 'Reliance Jio Infocomm',
      timezone: 'Asia/Kolkata',
      isProxy: false,
      isLocal: false,
      provider: 'ipwho.is',
      geoStatus: 'resolved',
    });
    saveCachedGeoByIpHash(hashIpAddress(mhIp), {
      country: 'India',
      countryCode: 'IN',
      state: 'Maharashtra',
      region: 'Maharashtra',
      city: 'Mumbai',
      latitude: 19.076,
      longitude: 72.8777,
      isp: 'Bharti Airtel',
      timezone: 'Asia/Kolkata',
      isProxy: true,
      isLocal: false,
      provider: 'ip-api.com',
      geoStatus: 'proxy',
    });

    const locPushPromise = new Promise((resolve) => {
      adminMonitorSocket.once('admin:visitor_location', (payload) => resolve(payload));
    });

    const odVisId1 = `vis-${uniq}-od1`;
    const odVisId2 = `vis-${uniq}-od2`;
    const mhVisId = `vis-${uniq}-mh1`;

    for (const [vid, fwdIp] of [
      [odVisId1, odishaIp],
      [odVisId2, odishaIp],
      [mhVisId, mhIp],
    ]) {
      const geoTrackRes = await fetch(`${BASE}/api/visitors/track`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-forwarded-for': fwdIp,
        },
        body: JSON.stringify({
          visitorId: vid,
          brand: 'Realme',
          phoneModel: 'RMX3700',
          osName: 'Android',
          browserName: 'Chrome',
          deviceType: 'Mobile',
        }),
      });
      assert.equal(geoTrackRes.status, 201);
      const geoTrackJson = await geoTrackRes.json();
      assert.ok(geoTrackJson.geoResolved === 'resolved' || geoTrackJson.geoResolved === 'proxy');
    }

    const locPushPayload = await locPushPromise;
    assert.ok(locPushPayload.stats.totalVisitors >= 3);

    // Non-admin blocked from Location Analytics
    const nonAdminLoc = await fetch(`${BASE}/api/admin/locations/analytics`, {
      headers: { Authorization: `Bearer ${freshUserAuth.token}` },
    });
    assert.equal(nonAdminLoc.status, 403);

    // Filtered Admin Query for Odisha
    const locOdishaRes = await fetch(
      `${BASE}/api/admin/locations/analytics?country=India&state=Odisha&range=today`,
      { headers: { Authorization: `Bearer ${newAuth.token}` } }
    );
    assert.equal(locOdishaRes.status, 200);
    const locOdishaJson = await locOdishaRes.json();
    assert.ok(locOdishaJson.visitors.some((v) => v.visitorId === odVisId1));
    assert.ok(!locOdishaJson.visitors.some((v) => v.visitorId === mhVisId));
    const odishaStat = locOdishaJson.indiaStateStats.find((s) => s.state === 'Odisha');
    assert.ok(odishaStat && odishaStat.visitorCount >= 2);
    assert.ok(locOdishaJson.visitors.every((v) => v.ipMasked.endsWith('.xxx')));
    assert.ok(!JSON.stringify(locOdishaJson).includes(odishaIp));

    // Detailed visitor location profile
    const locDetailRes = await fetch(`${BASE}/api/admin/locations/visitor/${encodeURIComponent(mhVisId)}`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(locDetailRes.status, 200);
    const locDetailJson = await locDetailRes.json();
    assert.equal(locDetailJson.visitor.state, 'Maharashtra');
    assert.equal(locDetailJson.visitor.city, 'Mumbai');
    assert.equal(locDetailJson.visitor.isProxy, true);
    assert.equal(locDetailJson.visitor.ipMasked, '49.36.88.xxx');
    assert.ok(locDetailJson.visitHistory.length >= 1);

    // Location CSV Export
    const locCsvRes = await fetch(`${BASE}/api/admin/locations/export.csv?country=India`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(locCsvRes.status, 200);
    const locCsvText = await locCsvRes.text();
    assert.ok(locCsvText.includes('Bhubaneswar'));
    assert.ok(locCsvText.includes('103.55.100.xxx'));
    assert.ok(!locCsvText.includes(odishaIp));
    console.log('✓ IP geolocation, Indian state normalization, India map analytics, privacy masking, and CSV export verified');

    // Global Visitor Tracking - 3D World Map Analytics, Country Popup, Continents & Trends
    const usIp = '8.8.4.4';
    const ukIp = '151.101.64.81';
    saveCachedGeoByIpHash(hashIpAddress(usIp), {
      country: 'United States',
      countryCode: 'US',
      continent: 'North America',
      state: 'New York',
      region: 'New York',
      city: 'New York',
      latitude: 40.7128,
      longitude: -74.006,
      isp: 'Level 3 Communications',
      timezone: 'America/New_York',
      isProxy: false,
      isLocal: false,
      provider: 'ipwho.is',
      geoStatus: 'resolved',
    });
    saveCachedGeoByIpHash(hashIpAddress(ukIp), {
      country: 'United Kingdom',
      countryCode: 'GB',
      continent: 'Europe',
      state: 'England',
      region: 'England',
      city: 'London',
      latitude: 51.5072,
      longitude: -0.1276,
      isp: 'Fastly UK',
      timezone: 'Europe/London',
      isProxy: false,
      isLocal: false,
      provider: 'ipwho.is',
      geoStatus: 'resolved',
    });

    const globalMapPushPromise = new Promise((resolve) => {
      const onGlobalMap = (payload) => {
        if (
          payload?.analytics?.stats?.totalCountriesReached >= 3 &&
          payload?.analytics?.stats?.currentlyActiveVisitors >= 1
        ) {
          adminMonitorSocket.off('admin:global_map', onGlobalMap);
          resolve(payload);
        }
      };
      adminMonitorSocket.on('admin:global_map', onGlobalMap);
    });

    const usVisId = `vis-${uniq}-us1`;
    const ukVisId = `vis-${uniq}-uk1`;
    const trackUsRes = await fetch(`${BASE}/api/visitors/track`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': usIp,
        Authorization: `Bearer ${freshUserAuth.token}`,
      },
      body: JSON.stringify({
        visitorId: usVisId,
        brand: 'Apple',
        phoneModel: 'iPhone 15',
        osName: 'iOS',
        browserName: 'Safari',
        deviceType: 'Mobile',
      }),
    });
    assert.equal(trackUsRes.status, 201);

    const trackUkRes = await fetch(`${BASE}/api/visitors/track`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'x-forwarded-for': ukIp,
      },
      body: JSON.stringify({
        visitorId: ukVisId,
        brand: 'Dell',
        phoneModel: 'XPS 15',
        osName: 'Windows',
        browserName: 'Chrome',
        deviceType: 'Desktop',
      }),
    });
    assert.equal(trackUkRes.status, 201);

    // Start live session for UK visitor so active marker & currentlyActiveVisitors > 0
    await fetch(`${BASE}/api/visitors/activity/start`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ sessionId: `ses-${uniq}-uk`, visitorId: ukVisId, currentPage: 'home' }),
    });

    const globalPush = await globalMapPushPromise;
    assert.ok(globalPush.analytics?.stats?.totalCountriesReached >= 3);

    // Non-admin blocked from Global World Map APIs
    const badGlobalRes = await fetch(`${BASE}/api/admin/global-map/analytics`, {
      headers: { Authorization: `Bearer ${freshUserAuth.token}` },
    });
    assert.equal(badGlobalRes.status, 403);

    // Admin fetches full Global Map Analytics
    const globalRes = await fetch(`${BASE}/api/admin/global-map/analytics`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(globalRes.status, 200);
    const globalJson = await globalRes.json();
    assert.ok(globalJson.stats.totalCountriesReached >= 3); // India, United States, United Kingdom
    assert.ok(globalJson.stats.currentlyActiveVisitors >= 1);
    assert.ok(globalJson.markers.some((m) => m.country === 'United States' && m.city === 'New York'));
    assert.ok(globalJson.markers.some((m) => m.country === 'United Kingdom' && m.activeCount >= 1));
    assert.ok(globalJson.continentStats.some((c) => c.continent === 'North America'));
    assert.ok(globalJson.continentStats.some((c) => c.continent === 'Europe'));
    assert.ok(globalJson.continentStats.some((c) => c.continent === 'Asia'));
    assert.equal(globalJson.trafficTrends.length, 14);
    assert.ok(!JSON.stringify(globalJson).includes(usIp));

    // Filtered Global Map query (continent=Europe & device=Desktop)
    const europeRes = await fetch(
      `${BASE}/api/admin/global-map/analytics?continent=Europe&device=Desktop&range=today`,
      { headers: { Authorization: `Bearer ${newAuth.token}` } }
    );
    assert.equal(europeRes.status, 200);
    const europeJson = await europeRes.json();
    assert.ok(europeJson.visitors.some((v) => v.visitorId === ukVisId));
    assert.ok(!europeJson.visitors.some((v) => v.visitorId === usVisId));

    // Country Information Popup endpoint (handles "United States of America" alias cleanly too)
    const countryRes = await fetch(
      `${BASE}/api/admin/global-map/country/${encodeURIComponent('United States of America')}`,
      { headers: { Authorization: `Bearer ${newAuth.token}` } }
    );
    assert.equal(countryRes.status, 200);
    const countryJson = await countryRes.json();
    assert.equal(countryJson.countryName, 'United States');
    assert.equal(countryJson.continent, 'North America');
    assert.ok(countryJson.totalVisitors >= 1);
    assert.ok(countryJson.registeredUsers >= 1);
    assert.ok(countryJson.mostPopularCities.some((c) => c.city === 'New York'));
    console.log('✓ Global 3D World Map analytics, live markers, continent charts, filters, and country popup verified');

    // Smart Camera Verification & Pre-Registration Identification Flows (Case 1 + Case 2 + Admin Cleanup)
    const verifSocketPromise = new Promise((resolve) => {
      const onVerif = (payload) => {
        if (payload?.unregistered?.some((v) => v.visitorId === `vis-${uniq}-pre1` && v.hasPhoto)) {
          adminMonitorSocket.off('admin:visitor_verification', onVerif);
          resolve(payload);
        }
      };
      adminMonitorSocket.on('admin:visitor_verification', onVerif);
    });

    // Session initialization & deduplication for same tempSessionId
    const preSes1 = await fetch(`${BASE}/api/visitor-verification/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitorId: `vis-${uniq}-pre1`,
        tempSessionId: `vses-${uniq}-1`,
        deviceInfo: {
          brand: 'OnePlus',
          phoneModel: 'CPH2449',
          osName: 'Android',
          browserName: 'Chrome',
          deviceType: 'Mobile',
        },
      }),
    });
    assert.equal(preSes1.status, 201);
    const preSes1Json = await preSes1.json();

    const preSesDup = await fetch(`${BASE}/api/visitor-verification/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitorId: `vis-${uniq}-pre1`,
        tempSessionId: `vses-${uniq}-1`,
      }),
    });
    assert.equal(preSesDup.status, 201);
    const preSesDupJson = await preSesDup.json();
    assert.equal(preSes1Json.verificationId, preSesDupJson.verificationId);

    // Pre-registration automatic photo upload immediately appears in Unregistered Visitors
    const prePhotoRes = await fetch(`${BASE}/api/visitor-verification/photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        verificationSessionToken: preSes1Json.verificationSessionToken,
        photo: validPhotoDataUrl,
      }),
    });
    assert.equal(prePhotoRes.status, 201);

    const verifSocketPayload = await verifSocketPromise;
    assert.ok(verifSocketPayload.unregistered.some((v) => v.id === preSes1Json.verificationId && v.hasPhoto));

    // Non-admin blocked from viewing unregistered visitor verification list or photo
    const nonAdminVerif = await fetch(`${BASE}/api/admin/visitor-verifications`, {
      headers: { Authorization: `Bearer ${freshUserAuth.token}` },
    });
    assert.equal(nonAdminVerif.status, 403);
    const nonAdminVerifPhoto = await fetch(
      `${BASE}/api/admin/visitor-verifications/${preSes1Json.verificationId}/photo`,
      { headers: { Authorization: `Bearer ${freshUserAuth.token}` } }
    );
    assert.equal(nonAdminVerifPhoto.status, 403);

    // Admin can fetch unregistered photo immediately before registration
    const adminPrePhotoRes = await fetch(
      `${BASE}/api/admin/visitor-verifications/${preSes1Json.verificationId}/photo`,
      { headers: { Authorization: `Bearer ${newAuth.token}` } }
    );
    assert.equal(adminPrePhotoRes.status, 200);

    // Register user via verificationSessionToken (Case 1) -> promotes photo & links record
    const linkedRegRes = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Linked Camera User',
        username: `linkedcam_${uniq}`,
        email: `linkedcam_${uniq}@example.com`,
        mobile: '+91 9811122233',
        password: 'password123',
        confirmPassword: 'password123',
        verificationSessionToken: preSes1Json.verificationSessionToken,
      }),
    });
    assert.equal(linkedRegRes.status, 201);
    const linkedRegData = await linkedRegRes.json();
    assert.equal(linkedRegData.user.hasPhoto, true);
    assert.equal(linkedRegData.user.linkedVerificationId, preSes1Json.verificationId);

    // Already-linked token cannot be claimed by another user
    const stealAttemptRes = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Separate User',
        username: `separate_${uniq}`,
        email: `separate_${uniq}@example.com`,
        mobile: '+91 9811122244',
        password: 'password123',
        confirmPassword: 'password123',
        verificationSessionToken: preSes1Json.verificationSessionToken,
      }),
    });
    assert.equal(stealAttemptRes.status, 201);
    const stealAttemptData = await stealAttemptRes.json();
    assert.equal(stealAttemptData.user.hasPhoto, false);
    assert.equal(stealAttemptData.user.linkedVerificationId, null);

    // Case 2: User denies camera permission -> status recorded -> registers smoothly without photo
    const deniedSesRes = await fetch(`${BASE}/api/visitor-verification/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitorId: `vis-${uniq}-denied`,
        tempSessionId: `vses-${uniq}-denied`,
      }),
    });
    const deniedSesJson = await deniedSesRes.json();

    const deniedStatusRes = await fetch(`${BASE}/api/visitor-verification/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        verificationSessionToken: deniedSesJson.verificationSessionToken,
        status: 'permission_denied',
      }),
    });
    assert.equal(deniedStatusRes.status, 200);
    const deniedStatusJson = await deniedStatusRes.json();
    assert.equal(deniedStatusJson.verification.photoStatus, 'Not Provided – Camera Permission Denied');

    const deniedRegRes = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'Denied Camera User',
        username: `deniedcam_${uniq}`,
        email: `deniedcam_${uniq}@example.com`,
        mobile: '+91 9822233344',
        password: 'password123',
        confirmPassword: 'password123',
        verificationSessionToken: deniedSesJson.verificationSessionToken,
      }),
    });
    assert.equal(deniedRegRes.status, 201);
    const deniedRegData = await deniedRegRes.json();
    assert.equal(deniedRegData.user.hasPhoto, false);
    assert.equal(deniedRegData.user.photoStatus, 'Not Provided – Camera Permission Denied');

    // Unregistered visitor stays in Unregistered Visitors; Admin can delete photo or full record
    const stayUnregRes = await fetch(`${BASE}/api/visitor-verification/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitorId: `vis-${uniq}-stayunreg`,
        tempSessionId: `vses-${uniq}-stayunreg`,
      }),
    });
    const stayUnregJson = await stayUnregRes.json();
    await fetch(`${BASE}/api/visitor-verification/photo`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        verificationSessionToken: stayUnregJson.verificationSessionToken,
        photo: validPhotoDataUrl,
      }),
    });

    const delPhotoRes = await fetch(
      `${BASE}/api/admin/visitor-verifications/${stayUnregJson.verificationId}/photo`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${newAuth.token}` } }
    );
    assert.equal(delPhotoRes.status, 200);

    const delRecRes = await fetch(
      `${BASE}/api/admin/visitor-verifications/${stayUnregJson.verificationId}`,
      { method: 'DELETE', headers: { Authorization: `Bearer ${newAuth.token}` } }
    );
    assert.equal(delRecRes.status, 200);
    console.log('✓ Smart optional camera verification, Unregistered Visitors, session linking, and Admin controls verified');

    // Precise Visitor GPS Location, 500m Nearby Landmarks, History & Privacy Controls
    const gpsLat1 = 20.2961;
    const gpsLon1 = 85.8245;
    const gpsLat2 = 20.2974;
    const gpsLon2 = 85.8251;

    saveCachedGpsEnrichment(
      formatGpsCacheCell(gpsLat1, gpsLon1),
      {
        country: 'India',
        countryCode: 'IN',
        state: 'Odisha',
        district: 'Khordha',
        city: 'Bhubaneswar',
        locality: 'Saheed Nagar',
        subLocality: 'Unit IX',
        neighbourhood: 'Master Canteen Square',
        road: 'Janpath Road',
        pinCode: '751007',
        exactAreaName: 'Master Canteen Square',
        displayName: 'Master Canteen Square, Saheed Nagar, Bhubaneswar, Odisha 751007, India',
      },
      [
        {
          id: 'node-101',
          name: 'Master Canteen Railway Station',
          category: 'Railway Station',
          distanceMeters: 145.2,
          address: 'Station Square, Bhubaneswar',
          latitude: 20.2972,
          longitude: 85.8249,
        },
        {
          id: 'way-102',
          name: 'Kalinga Hospital Clinic',
          category: 'Hospital',
          distanceMeters: 310.5,
          address: 'Janpath Rd, Bhubaneswar',
          latitude: 20.2981,
          longitude: 85.8262,
        },
      ]
    );
    saveCachedGpsEnrichment(
      formatGpsCacheCell(gpsLat2, gpsLon2),
      {
        country: 'India',
        countryCode: 'IN',
        state: 'Odisha',
        district: 'Khordha',
        city: 'Bhubaneswar',
        locality: 'Vani Vihar',
        subLocality: 'Utkal Campus',
        neighbourhood: '',
        road: 'NH-16',
        pinCode: '751004',
        exactAreaName: 'Utkal Campus',
        displayName: 'Utkal Campus, Vani Vihar, Bhubaneswar, Odisha',
      },
      [
        {
          id: 'way-201',
          name: 'Utkal University',
          category: 'University',
          distanceMeters: 190.4,
          address: 'Vani Vihar, Bhubaneswar',
          latitude: 20.2989,
          longitude: 85.8258,
        },
      ]
    );

    const gpsSocketPromise = new Promise((resolve) => {
      const onGps = (payload) => {
        if (payload?.visitors?.some((v) => v.visitorId === `vis-${uniq}-gps1` && v.permissionStatus === 'Shared')) {
          adminMonitorSocket.off('admin:gps_location', onGps);
          resolve(payload);
        }
      };
      adminMonitorSocket.on('admin:gps_location', onGps);
    });

    const gpsVisId = `vis-${uniq}-gps1`;
    const gpsReport1Res = await fetch(`${BASE}/api/gps-location/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitorId: gpsVisId,
        latitude: gpsLat1,
        longitude: gpsLon1,
        accuracy: 16.4,
        altitude: 45.2,
        timestamp: Date.now() - 5000,
      }),
    });
    assert.equal(gpsReport1Res.status, 201);
    const gpsReport1Json = await gpsReport1Res.json();
    assert.equal(gpsReport1Json.permissionStatus, 'Shared');
    assert.equal(gpsReport1Json.accuracyQuality, 'High Accuracy GPS');
    assert.equal(gpsReport1Json.exactAreaName, 'Master Canteen Square');
    assert.equal(gpsReport1Json.nearestLandmark.name, 'Master Canteen Railway Station');
    assert.ok(gpsReport1Json.gpsSessionToken);

    await gpsSocketPromise;

    // Second consented share updates latest & preserves first for history comparison
    const gpsReport2Res = await fetch(`${BASE}/api/gps-location/report`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        visitorId: gpsVisId,
        latitude: gpsLat2,
        longitude: gpsLon2,
        accuracy: 850, // intentionally coarse reading
        timestamp: Date.now(),
      }),
    });
    assert.equal(gpsReport2Res.status, 201);
    const gpsReport2Json = await gpsReport2Res.json();
    assert.ok(gpsReport2Json.accuracyQuality.includes('Poor Accuracy'));

    // Linking consented GPS session on registration attaches username securely
    const gpsRegRes = await fetch(`${BASE}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        fullName: 'GPS Consented Player',
        username: `gpsuser_${uniq}`,
        email: `gpsuser_${uniq}@example.com`,
        mobile: '+91 9833344455',
        password: 'password123',
        confirmPassword: 'password123',
        gpsSessionToken: gpsReport2Json.gpsSessionToken,
      }),
    });
    assert.equal(gpsRegRes.status, 201);

    // Denied visitor reports "Location Not Shared" without blocking gameplay/registration
    const gpsDeniedVisId = `vis-${uniq}-gpsdenied`;
    const gpsDeniedRes = await fetch(`${BASE}/api/gps-location/status`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ visitorId: gpsDeniedVisId, status: 'denied' }),
    });
    assert.equal(gpsDeniedRes.status, 200);
    const gpsDeniedJson = await gpsDeniedRes.json();
    assert.equal(gpsDeniedJson.permissionStatus, 'Location Not Shared');

    // Non-admin blocked from viewing Admin GPS data (403)
    const nonAdminGpsRes = await fetch(`${BASE}/api/admin/gps-locations`, {
      headers: { Authorization: `Bearer ${freshUserAuth.token}` },
    });
    assert.equal(nonAdminGpsRes.status, 403);

    // Admin inspects overview & individual visitor history comparison (first vs latest)
    const adminGpsRes = await fetch(`${BASE}/api/admin/gps-locations`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(adminGpsRes.status, 200);
    const adminGpsJson = await adminGpsRes.json();
    assert.ok(adminGpsJson.visitors.some((v) => v.visitorId === gpsVisId && v.username === `gpsuser_${uniq}`));
    assert.ok(adminGpsJson.visitors.some((v) => v.visitorId === gpsDeniedVisId && v.permissionStatus === 'Location Not Shared'));

    const gpsDetailRes = await fetch(`${BASE}/api/admin/gps-locations/${encodeURIComponent(gpsVisId)}`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(gpsDetailRes.status, 200);
    const gpsDetailJson = await gpsDetailRes.json();
    assert.equal(gpsDetailJson.profile.firstLatitude, gpsLat1);
    assert.equal(gpsDetailJson.profile.latitude, gpsLat2);
    assert.equal(gpsDetailJson.profile.nearestLandmarkName, 'Utkal University');
    assert.equal(gpsDetailJson.history.length, 2);

    // Admin deletion control cleans profile and history
    const delGpsRes = await fetch(`${BASE}/api/admin/gps-locations/${encodeURIComponent(gpsDeniedVisId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    assert.equal(delGpsRes.status, 200);
    console.log('✓ Consented GPS tracking, Nominatim/Overpass 500m landmarks, accuracy honesty, history comparison, and Admin deletion verified');

    adminMonitorSocket.disconnect();
    console.log('✓ Visitor duration tracking, active/inactive split, page breakdown, and Admin Socket.IO monitoring verified');

    // Audit Logs & Password Update History
    const pwMgmtAfter = await fetch(`${BASE}/api/admin/password-management`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    const pwMgmtAfterJson = await pwMgmtAfter.json();
    assert.ok(pwMgmtAfterJson.history.some((h) => h.action === 'RESET_LINK_GENERATED'));
    assert.ok(pwMgmtAfterJson.history.some((h) => h.action === 'USER_RESET_VIA_LINK'));
    assert.ok(pwMgmtAfterJson.history.some((h) => h.action === 'ADMIN_DIRECT_RESET'));
    assert.ok(pwMgmtAfterJson.history.some((h) => h.action === 'FORCED_CHANGE_COMPLETED'));
    assert.ok(pwMgmtAfterJson.history.some((h) => h.action === 'SESSIONS_REVOKED'));

    const auditRes = await fetch(`${BASE}/api/admin/audit-logs`, {
      headers: { Authorization: `Bearer ${newAuth.token}` },
    });
    const auditJson = await auditRes.json();
    assert.ok(auditJson.logs.some((l) => l.action === 'USER_REGISTERED'));
    assert.ok(auditJson.logs.some((l) => l.action === 'USER_DELETED'));
    assert.ok(auditJson.logs.some((l) => l.action === 'CSV_EXPORTED'));
    console.log('✓ Admin audit logs verified');

    // Private admin routes served cleanly
    const adminRouteRes = await fetch(`${BASE}/admin-secure-login`);
    assert.equal(adminRouteRes.status, 200);
    const adminDashRouteRes = await fetch(`${BASE}/admin-dashboard`);
    assert.equal(adminDashRouteRes.status, 200);
    console.log('✓ Private Admin URLs served cleanly');

    // Admin email login + session check + Forgot/Reset password + Logout revocation + Lockout
    const emailLoginRes = await fetch(`${BASE}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'aman@ludoroyale.local', password: origPass }),
    });
    assert.equal(emailLoginRes.status, 200);
    const emailAuth = await emailLoginRes.json();

    const sessionOk = await fetch(`${BASE}/api/admin/session`, {
      headers: { Authorization: `Bearer ${emailAuth.token}` },
    });
    assert.equal(sessionOk.status, 200);

    // Logout revokes session and blocks subsequent dashboard/photo requests
    const logoutRes = await fetch(`${BASE}/api/admin/logout`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${emailAuth.token}` },
    });
    assert.equal(logoutRes.status, 200);

    const sessionAfterLogout = await fetch(`${BASE}/api/admin/session`, {
      headers: { Authorization: `Bearer ${emailAuth.token}` },
    });
    assert.equal(sessionAfterLogout.status, 401);

    const photoAfterLogout = await fetch(`${BASE}/api/users/${regData.user.id}/photo`, {
      headers: { Authorization: `Bearer ${emailAuth.token}` },
    });
    assert.equal(photoAfterLogout.status, 401);
    console.log('✓ Admin logout session revocation verified');

    // Forgot Password -> Server-side recovery code -> Reset Password -> Restore
    const forgotRes = await fetch(`${BASE}/api/admin/forgot-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'aman@ludoroyale.local' }),
    });
    assert.equal(forgotRes.status, 200);
    const recoveryText = fs.readFileSync('data/admin-recovery-code.txt', 'utf8');
    const codeMatch = recoveryText.match(/:\s*([A-Z0-9]+)\s*$/);
    assert.ok(codeMatch && codeMatch[1]);

    const resetRes = await fetch(`${BASE}/api/admin/reset-password`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: 'aman@ludoroyale.local',
        recoveryCode: codeMatch[1],
        newPassword: 'recovered_pw_99',
        confirmPassword: 'recovered_pw_99',
      }),
    });
    assert.equal(resetRes.status, 200);

    const recoveredLogin = await fetch(`${BASE}/api/admin/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ identifier: 'aman', password: 'recovered_pw_99' }),
    });
    assert.equal(recoveredLogin.status, 200);
    const recoveredAuth = await recoveredLogin.json();

    // Restore original password
    await fetch(`${BASE}/api/admin/password`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${recoveredAuth.token}`,
      },
      body: JSON.stringify({ currentPassword: 'recovered_pw_99', newPassword: origPass }),
    });
    console.log('✓ Admin forgot/reset password flow verified');

    // Brute-force login attempt limit (5 failed attempts -> 429)
    let lastStatus = 0;
    for (let i = 0; i < 5; i++) {
      const failRes = await fetch(`${BASE}/api/admin/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: 'aman', password: 'wrong_attempt_xyz' }),
      });
      lastStatus = failRes.status;
    }
    assert.equal(lastStatus, 429);
    console.log('✓ Brute-force login lockout (429) verified');

    // Snake and Ladders Real-Time Multiplayer, Anti-Cheat, Sync, Restart, Reconnect & Random Matchmaking
    const sl1 = io(BASE, { transports: ['websocket'] });
    const sl2 = io(BASE, { transports: ['websocket'] });
    await Promise.all([
      new Promise((r) => sl1.on('connect', r)),
      new Promise((r) => sl2.on('connect', r)),
    ]);

    const slP1 = { id: `sl-p1-${uniq}`, name: 'SnakeHost', avatar: 'crown' };
    const slP2 = { id: `sl-p2-${uniq}`, name: 'SnakeGuest', avatar: 'fox' };

    const slCreateRes = await emitAck(sl1, 'room:create', {
      gameType: 'snake_ladders',
      roomName: 'S&L Private E2E',
      isPrivate: true,
      maxPlayers: 2,
      turnTimerSeconds: 20,
      player: slP1,
    });
    assert.ok(slCreateRes.room?.code?.startsWith('SL'), 'S&L room code should carry SL prefix');
    assert.equal(slCreateRes.room.gameType, 'snake_ladders');
    const slCode = slCreateRes.room.code;

    // Cross-game isolation: joining an SL room as Ludo is rejected
    const crossGameJoin = await emitAck(sl2, 'room:join', {
      code: slCode,
      gameType: 'ludo',
      player: slP2,
    });
    assert.ok(crossGameJoin.error);

    // Player 2 joins S&L room properly, marks ready, host starts match
    const slJoinRes = await emitAck(sl2, 'room:join', {
      code: slCode,
      gameType: 'snake_ladders',
      player: slP2,
    });
    assert.equal(slJoinRes.room.players.length, 2);
    await emitAck(sl2, 'room:toggle_ready');
    const slStartRes = await emitAck(sl1, 'room:start');
    assert.equal(slStartRes.ok, true);

    // Out-of-turn roll rejected
    const slCheat = await emitAck(sl2, 'game:roll');
    assert.ok(slCheat.error);

    // Synchronized roll received identically on both sockets
    const slSyncPromise = new Promise((resolve) => {
      const onState = (rm) => {
        if (rm?.code === slCode && rm?.gameState?.turnNumber >= 2) {
          sl2.off('room:state', onState);
          resolve(rm);
        }
      };
      sl2.on('room:state', onState);
    });
    const slRoll1 = await emitAck(sl1, 'game:roll');
    assert.equal(slRoll1.ok, true);
    assert.equal(slRoll1.event.type, 'SL_MOVED');
    const slSyncedState = await slSyncPromise;
    assert.equal(slSyncedState.gameState.players[0].position, slRoll1.event.finalPos);

    // Non-host restart rejected, Host restart resets positions to 0
    const nonHostRestart = await emitAck(sl2, 'room:restart');
    assert.ok(nonHostRestart.error);
    const hostRestart = await emitAck(sl1, 'room:restart');
    assert.equal(hostRestart.ok, true);

    // Disconnect & Reconnect on S&L match
    sl2.disconnect();
    await new Promise((r) => setTimeout(r, 200));
    const sl2Re = io(BASE, { transports: ['websocket'] });
    await new Promise((r) => sl2Re.on('connect', r));
    const slReJoin = await emitAck(sl2Re, 'room:join', { code: slCode, player: slP2 });
    assert.equal(slReJoin.reconnected, true);
    assert.equal(slReJoin.room.gameType, 'snake_ladders');
    assert.equal(slReJoin.room.status, 'PLAYING');
    assert.equal(slReJoin.room.gameState.players[0].position, 0);

    // Play Again / Return to Lobby (rematch) preserves same room
    const slRematchRes = await emitAck(sl1, 'room:rematch');
    assert.equal(slRematchRes.ok, true);
    sl1.disconnect();
    sl2Re.disconnect();

    // Random Players Matchmaking auto-matches & auto-starts 2-player S&L match
    const rndA = io(BASE, { transports: ['websocket'] });
    const rndB = io(BASE, { transports: ['websocket'] });
    await Promise.all([
      new Promise((r) => rndA.on('connect', r)),
      new Promise((r) => rndB.on('connect', r)),
    ]);

    const autoStartPromise = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('Random matchmaking did not auto-start')), 5000);
      const onState = (rm) => {
        if (rm?.gameType === 'snake_ladders' && rm?.status === 'PLAYING' && rm.players.length === 2) {
          clearTimeout(timer);
          rndA.off('room:state', onState);
          resolve(rm);
        }
      };
      rndA.on('room:state', onState);
    });

    const rndWaitRes = await emitAck(rndA, 'room:find_random', {
      gameType: 'snake_ladders',
      maxPlayers: 2,
      turnTimerSeconds: 20,
      player: { id: `sl-rndA-${uniq}`, name: 'RandomA', avatar: 'dragon' },
    });
    assert.equal(rndWaitRes.room.gameType, 'snake_ladders');
    assert.equal(rndWaitRes.room.players.length, 1);

    const rndJoinRes = await emitAck(rndB, 'room:find_random', {
      gameType: 'snake_ladders',
      maxPlayers: 2,
      turnTimerSeconds: 20,
      player: { id: `sl-rndB-${uniq}`, name: 'RandomB', avatar: 'star' },
    });
    assert.equal(rndJoinRes.matched, true);
    assert.equal(rndJoinRes.room.code, rndWaitRes.room.code);
    assert.equal(rndJoinRes.room.players.length, 2);

    const startedRandomRoom = await autoStartPromise;
    assert.equal(startedRandomRoom.gameState.gameType, 'snake_ladders');
    assert.equal(startedRandomRoom.status, 'PLAYING');
    rndA.disconnect();
    rndB.disconnect();
    console.log('✓ Snake and Ladders online multiplayer, isolation, sync, restart, reconnect & random matchmaking verified');

    s1.disconnect();
    s2Re.disconnect();
    console.log('ALL E2E CHECKS PASSED');
  } finally {
    proc.kill();
    await new Promise((r) => setTimeout(r, 150));
    clearLoginAttempts('admin-login:::ffff:127.0.0.1');
    clearLoginAttempts('admin-login:127.0.0.1');
    clearLoginAttempts('admin-recovery:::ffff:127.0.0.1');
    clearLoginAttempts('admin-recovery:127.0.0.1');
    if (stderr) console.error('Server stderr:', stderr);
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
