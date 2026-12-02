import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAIN_TRACK,
  SAFE_TRACK_INDICES,
  createGameState,
  applyDiceRoll,
  applyTokenMove,
  chooseAIMove,
  getTrackIndex,
} from '../shared/ludoEngine.js';
import {
  calculateHaversineDistanceMeters,
  classifyGpsAccuracy,
  parseNominatimResponse,
  parseOverpassElements,
} from '../server/gpsService.js';
import { resolveDeviceFromSignals } from '../shared/deviceCatalog.js';

test('Main track has exactly 52 unique cells and 8 safe zones', () => {
  assert.equal(MAIN_TRACK.length, 52);
  const keys = new Set(MAIN_TRACK.map(([r, c]) => `${r}-${c}`));
  assert.equal(keys.size, 52);
  assert.equal(SAFE_TRACK_INDICES.size, 8);
});

test('Yard entry requires rolling 6 and grants bonus turn', () => {
  let state = createGameState({
    mode: 'local',
    players: [
      { id: 'p1', name: 'P1', color: 'red' },
      { id: 'p2', name: 'P2', color: 'yellow' },
    ],
  });

  // Roll 4 -> no valid moves, advances to P2
  let res = applyDiceRoll(state, 0, 4);
  assert.equal(res.event.type, 'NO_MOVES');
  assert.equal(res.state.currentTurnIndex, 1);

  // P2 rolls 6 -> can move out of yard
  res = applyDiceRoll(res.state, 1, 6);
  assert.equal(res.event.type, 'ROLLED');
  assert.deepEqual(res.state.validMoves, [0, 1, 2, 3]);

  // Move token 0 out -> progress 0, bonus turn keeps turn on P2
  res = applyTokenMove(res.state, 1, 0);
  assert.equal(res.state.players[1].tokens[0], 0);
  assert.equal(res.event.bonusTurn, true);
  assert.equal(res.state.currentTurnIndex, 1);
  assert.equal(res.state.phase, 'ROLL');
});

test('Three consecutive 6s forfeits turn', () => {
  let state = createGameState({
    mode: 'local',
    players: [
      { id: 'p1', name: 'P1', color: 'red' },
      { id: 'p2', name: 'P2', color: 'yellow' },
    ],
  });
  state.players[0].tokens[0] = 5;

  let res = applyDiceRoll(state, 0, 6);
  res = applyTokenMove(res.state, 0, 0);
  assert.equal(res.state.currentTurnIndex, 0);

  res = applyDiceRoll(res.state, 0, 6);
  res = applyTokenMove(res.state, 0, 0);
  assert.equal(res.state.currentTurnIndex, 0);

  res = applyDiceRoll(res.state, 0, 6);
  assert.equal(res.event.type, 'THREE_SIXES');
  assert.equal(res.state.currentTurnIndex, 1);
  assert.equal(res.state.phase, 'ROLL');
});

test('Capture sends opponent back to yard on non-safe squares and respects safe zones', () => {
  let state = createGameState({
    mode: 'local',
    players: [
      { id: 'p1', name: 'P1', color: 'red' },
      { id: 'p2', name: 'P2', color: 'green' },
    ],
  });

  // Green start is track 13; Green progress 2 => track 15 (non-safe).
  // Red starts at 0 => Red progress 10 + roll 5 => progress 15 => track 15 (capture!)
  state.players[0].tokens[0] = 10;
  state.players[1].tokens[0] = 2;

  let res = applyDiceRoll(state, 0, 5);
  res = applyTokenMove(res.state, 0, 0);
  assert.equal(res.event.captured.length, 1);
  assert.equal(res.state.players[1].tokens[0], -1);
  assert.equal(res.event.bonusTurn, true);

  // Now test Safe Zone at track 8 (Red progress 8)
  let safeState = createGameState({
    mode: 'local',
    players: [
      { id: 'p1', name: 'P1', color: 'red' },
      { id: 'p2', name: 'P2', color: 'blue' },
    ],
  });
  // Blue start is 39. (39 + 21) % 52 = 60 % 52 = 8 (star safe!)
  assert.equal(getTrackIndex('blue', 21), 8);
  safeState.players[0].tokens[0] = 4;
  safeState.players[1].tokens[0] = 21;

  res = applyDiceRoll(safeState, 0, 4);
  res = applyTokenMove(res.state, 0, 0);
  assert.equal(res.event.captured.length, 0);
  assert.equal(res.state.players[1].tokens[0], 21);
});

test('Exact roll required for Home and first player with 4 tokens home wins', () => {
  let state = createGameState({
    mode: 'local',
    players: [
      { id: 'p1', name: 'P1', color: 'red' },
      { id: 'p2', name: 'P2', color: 'yellow' },
    ],
  });
  state.players[0].tokens = [56, 56, 56, 53];

  // Rolling 5 exceeds 56 -> no moves
  let res = applyDiceRoll(state, 0, 5);
  assert.equal(res.event.type, 'NO_MOVES');

  // Rolling 3 reaches 56 -> P1 wins!
  state.currentTurnIndex = 0;
  state.phase = 'ROLL';
  res = applyDiceRoll(state, 0, 3);
  res = applyTokenMove(res.state, 0, 3);
  assert.equal(res.event.gameFinished, true);
  assert.equal(res.state.phase, 'FINISHED');
  assert.equal(res.state.winnerId, 'p1');
  assert.equal(res.state.rankings[0].id, 'p1');
});

test('Hard AI prefers capturing opponent or reaching home', () => {
  let state = createGameState({
    mode: 'single',
    players: [
      { id: 'p1', name: 'Human', color: 'red' },
      { id: 'ai1', name: 'Hard Bot', color: 'green', isAI: true, aiDifficulty: 'hard' },
    ],
  });
  state.currentTurnIndex = 1;
  state.players[1].tokens = [10, 52, -1, -1]; // token 1 at 52 can reach 56 on roll 4!
  const res = applyDiceRoll(state, 1, 4);
  const chosen = chooseAIMove(res.state, 1);
  assert.equal(chosen, 1);
});

test('GPS distance, accuracy honesty classification, Nominatim, and Overpass 500m filtering', () => {
  const dist = calculateHaversineDistanceMeters(20.2961, 85.8245, 20.2975, 85.8245);
  assert.ok(dist > 140 && dist < 170);

  assert.equal(classifyGpsAccuracy(12), 'High Accuracy GPS');
  assert.ok(classifyGpsAccuracy(1200).includes('Poor Accuracy'));

  const parsedNom = parseNominatimResponse({
    display_name: 'Saheed Nagar, Bhubaneswar, Odisha, India',
    address: {
      country: 'India',
      country_code: 'in',
      state: 'Odisha',
      state_district: 'Khordha',
      city: 'Bhubaneswar',
      suburb: 'Saheed Nagar',
      road: 'Janpath Road',
      postcode: '751007',
    },
  });
  assert.equal(parsedNom.country, 'India');
  assert.equal(parsedNom.district, 'Khordha');
  assert.equal(parsedNom.exactAreaName, 'Saheed Nagar');
  assert.equal(parsedNom.pinCode, '751007');

  const places = parseOverpassElements(
    [
      { type: 'node', id: 1, lat: 20.2962, lon: 85.8245, tags: { amenity: 'hospital' } }, // unnamed -> excluded!
      { type: 'node', id: 2, lat: 20.2979, lon: 85.8245, tags: { amenity: 'school', name: 'Unit 9 High School' } },
      { type: 'way', id: 3, center: { lat: 20.2965, lon: 85.8245 }, tags: { amenity: 'place_of_worship', religion: 'hindu', name: 'Ram Mandir' } },
      { type: 'node', id: 4, lat: 20.305, lon: 85.8245, tags: { tourism: 'hotel', name: 'Far Hotel Outside 500m' } }, // > 500m -> excluded!
    ],
    20.2961,
    85.8245,
    500
  );
  assert.equal(places.length, 2);
  assert.equal(places[0].name, 'Ram Mandir');
  assert.equal(places[0].category, 'Temple');
  assert.equal(places[1].name, 'Unit 9 High School');
  assert.equal(places[1].category, 'School');
  assert.ok(places[0].distanceMeters < places[1].distanceMeters);
});

test('Device model catalog resolves known SKUs and never guesses hidden iPhone/Chrome-K models', () => {
  const s23 = resolveDeviceFromSignals({
    ua: 'Mozilla/5.0 (Linux; Android 14; SM-S918B) AppleWebKit/537.36 Chrome/130.0.0.0 Mobile Safari/537.36',
    hintModel: 'SM-S918B',
    hintPlatform: 'Android',
    hintPlatformVersion: '14',
    hintMobile: true,
  });
  assert.equal(s23.brand, 'Samsung');
  assert.equal(s23.phoneModel, 'SM-S918B');
  assert.equal(s23.exactModel, 'Galaxy S23 Ultra (SM-S918B)');
  assert.equal(s23.deviceType, 'Android Phone');

  const iphone = resolveDeviceFromSignals({
    ua: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_4 like Mac OS X) AppleWebKit/605.1.15 Version/17.4 Mobile/15E148 Safari/604.1',
  });
  assert.equal(iphone.brand, 'Apple');
  assert.equal(iphone.deviceType, 'iPhone');
  assert.equal(iphone.osName, 'iOS');
  assert.equal(iphone.phoneModel, 'Exact Model Not Available');
  assert.equal(iphone.exactModel, 'iPhone (Exact Model Not Available)');

  const maskedAndroid = resolveDeviceFromSignals({
    ua: 'Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 Chrome/129.0.0.0 Mobile Safari/537.36',
    hintModel: 'K',
    hintMobile: true,
  });
  assert.equal(maskedAndroid.brand, 'Unknown');
  assert.equal(maskedAndroid.deviceType, 'Android Phone');
  assert.equal(maskedAndroid.phoneModel, 'Exact Model Not Available');
});
