import test from 'node:test';
import assert from 'node:assert/strict';
import {
  BOARD_SIZE,
  LADDERS,
  SNAKES,
  getSquareCoords,
  getSquareAtVisualCell,
  createSnakeLaddersGameState,
  applySnakeLaddersRoll,
} from '../shared/snakeLaddersEngine.js';

test('Board zigzag numbering covers squares 1..100 cleanly', () => {
  const seen = new Set();
  for (let visualRow = 0; visualRow < 10; visualRow++) {
    for (let col = 0; col < 10; col++) {
      const sq = getSquareAtVisualCell(visualRow, col);
      seen.add(sq);
      const back = getSquareCoords(sq);
      assert.equal(back.visualRow, visualRow);
      assert.equal(back.col, col);
    }
  }
  assert.equal(seen.size, BOARD_SIZE);
  assert.equal(getSquareAtVisualCell(9, 0), 1);
  assert.equal(getSquareAtVisualCell(9, 9), 10);
  assert.equal(getSquareAtVisualCell(8, 9), 11);
  assert.equal(getSquareAtVisualCell(8, 0), 20);
  assert.equal(getSquareAtVisualCell(0, 0), 100);
});

test('All snakes and ladders have disjoint squares, valid direction, and avoid 0/100', () => {
  const touched = new Set();
  for (const [k, to] of Object.entries(LADDERS)) {
    const from = Number(k);
    assert.ok(from > 1 && from < to && to < BOARD_SIZE, `Invalid ladder ${from}->${to}`);
    assert.equal(touched.has(from), false);
    assert.equal(touched.has(to), false);
    touched.add(from);
    touched.add(to);
  }
  for (const [k, to] of Object.entries(SNAKES)) {
    const from = Number(k);
    assert.ok(from < BOARD_SIZE && from > to && to >= 1, `Invalid snake ${from}->${to}`);
    assert.equal(touched.has(from), false);
    assert.equal(touched.has(to), false);
    touched.add(from);
    touched.add(to);
  }
});

test('Players start at 0, climb ladders, slide down snakes, and earn extra turn on 6', () => {
  let state = createSnakeLaddersGameState({
    mode: 'online',
    players: [
      { id: 'p1', name: 'Alice', color: 'red' },
      { id: 'p2', name: 'Bob', color: 'yellow' },
    ],
  });
  assert.equal(state.players[0].position, 0);
  assert.equal(state.players[1].position, 0);

  // Rolling 4 from 0 lands on 4 -> ladder to 25, turn advances to Bob
  let res = applySnakeLaddersRoll(state, 0, 4);
  assert.equal(res.state.players[0].position, 25);
  assert.equal(res.event.special.type, 'LADDER');
  assert.equal(res.state.currentTurnIndex, 1);

  // Bob rolls 6 from 0 -> moves to 6 and retains turn (bonus turn on 6)
  res = applySnakeLaddersRoll(res.state, 1, 6);
  assert.equal(res.state.players[1].position, 6);
  assert.equal(res.event.bonusTurn, true);
  assert.equal(res.state.currentTurnIndex, 1);

  // Move Bob to 22 then roll 5 -> lands on 27 -> snake to 5
  res.state.players[1].position = 22;
  res = applySnakeLaddersRoll(res.state, 1, 5);
  assert.equal(res.state.players[1].position, 5);
  assert.equal(res.event.special.type, 'SNAKE');
  assert.equal(res.state.currentTurnIndex, 0);
});

test('Out-of-turn roll rejected and exact 100 roll required to win', () => {
  let state = createSnakeLaddersGameState({
    mode: 'local',
    players: [
      { id: 'p1', name: 'Alice', color: 'red' },
      { id: 'p2', name: 'Bob', color: 'yellow' },
    ],
  });
  assert.ok(applySnakeLaddersRoll(state, 1, 3).error);

  state.players[0].position = 97;
  state.players[1].position = 60;

  // Rolling 5 overshoots 100 -> stays at 97, advances to player 1
  let res = applySnakeLaddersRoll(state, 0, 5);
  assert.equal(res.event.type, 'SL_OVERSHOT');
  assert.equal(res.state.players[0].position, 97);
  assert.equal(res.state.currentTurnIndex, 1);

  // Even rolling 6 while at 97 overshoots 100 -> stays at 97 and grants bonus turn on 6
  res.state.currentTurnIndex = 0;
  res = applySnakeLaddersRoll(res.state, 0, 6);
  assert.equal(res.event.type, 'SL_OVERSHOT');
  assert.equal(res.state.players[0].position, 97);
  assert.equal(res.event.bonusTurn, true);
  assert.equal(res.state.currentTurnIndex, 0);

  // Rolling exact 3 wins the game & produces rankings
  res = applySnakeLaddersRoll(res.state, 0, 3);
  assert.equal(res.state.phase, 'FINISHED');
  assert.equal(res.state.winnerId, 'p1');
  assert.equal(res.state.rankings.length, 2);
  assert.equal(res.state.rankings[0].id, 'p1');
  assert.equal(res.state.rankings[0].rank, 1);
  assert.equal(res.state.rankings[1].id, 'p2');
  assert.equal(res.state.rankings[1].rank, 2);
});
