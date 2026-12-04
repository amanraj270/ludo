/**
 * Shared Pure-JS Snake and Ladders Game Engine
 * Used identically by both the authoritative Node.js/Socket.IO server
 * and the React client (Local Multiplayer & Animated Replay).
 */

import { COLORS, COLOR_META, getDefaultColorsForCount } from './ludoEngine.js';

export { COLORS, COLOR_META, getDefaultColorsForCount };

export const BOARD_SIZE = 100;

/**
 * Traditional 10x10 Snakes & Ladders portals (all disjoint, no overlap/chains).
 * Bottom row is 1..10 (L->R), second row 11..20 (R->L), ..., top row 91..100 (R->L).
 */
export const LADDERS = {
  4: 25,
  13: 46,
  33: 49,
  42: 63,
  50: 69,
  62: 81,
  74: 92,
};

export const SNAKES = {
  27: 5,
  40: 3,
  43: 18,
  54: 31,
  66: 45,
  76: 58,
  89: 53,
  99: 41,
};

/**
 * Returns { square, rowFromBottom, visualRow, col } for square 1..100
 * using standard alternating zigzag numbering.
 */
export function getSquareCoords(square) {
  if (!Number.isFinite(square) || square < 1) {
    return { square: 0, rowFromBottom: -1, visualRow: 10, col: 0 };
  }
  const clamped = Math.min(BOARD_SIZE, Math.max(1, Math.floor(square)));
  const zeroBased = clamped - 1;
  const rowFromBottom = Math.floor(zeroBased / 10);
  const colInRow = zeroBased % 10;
  const col = rowFromBottom % 2 === 0 ? colInRow : 9 - colInRow;
  const visualRow = 9 - rowFromBottom;
  return { square: clamped, rowFromBottom, visualRow, col };
}

/**
 * Returns zigzag square number (1..100) for top-down grid position (visualRow 0..9, col 0..9).
 */
export function getSquareAtVisualCell(visualRow, col) {
  const rowFromBottom = 9 - visualRow;
  const base = rowFromBottom * 10;
  return rowFromBottom % 2 === 0 ? base + col + 1 : base + (10 - col);
}

/**
 * Returns continuous board coordinates { x, y } in 0..10 space (center of square).
 */
export function getSquareCenterXY(square) {
  const { visualRow, col } = getSquareCoords(square);
  return { x: col + 0.5, y: visualRow + 0.5 };
}

/**
 * Returns cubic Bezier control points in 0..10 board coordinates for a snake from head -> tail.
 */
export function getSnakeCurvePoints(fromSquare, toSquare) {
  const p0 = getSquareCenterXY(fromSquare);
  const p3 = getSquareCenterXY(toSquare);
  const dx = p3.x - p0.x;
  const dy = p3.y - p0.y;
  const len = Math.max(0.001, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const swing = Math.min(0.85, Math.max(0.42, len * 0.22));
  const c1 = { x: p0.x + dx * 0.33 + nx * swing, y: p0.y + dy * 0.33 + ny * swing };
  const c2 = { x: p0.x + dx * 0.67 - nx * swing, y: p0.y + dy * 0.67 - ny * swing };
  return { p0, c1, c2, p3 };
}

/**
 * Evaluates smooth XY position along a snake's S-curve (t in [0, 1]).
 */
export function evalSnakeSlideXY(fromSquare, toSquare, t) {
  const { p0, c1, c2, p3 } = getSnakeCurvePoints(fromSquare, toSquare);
  const u = Math.max(0, Math.min(1, t));
  const inv = 1 - u;
  return {
    x: inv ** 3 * p0.x + 3 * inv ** 2 * u * c1.x + 3 * inv * u ** 2 * c2.x + u ** 3 * p3.x,
    y: inv ** 3 * p0.y + 3 * inv ** 2 * u * c1.y + 3 * inv * u ** 2 * c2.y + u ** 3 * p3.y,
  };
}

function buildRankings(players, winnerId) {
  const sorted = [...players].sort((a, b) => {
    if (a.id === winnerId) return -1;
    if (b.id === winnerId) return 1;
    if (b.position !== a.position) return b.position - a.position;
    if (b.stats.laddersClimbed !== a.stats.laddersClimbed) {
      return b.stats.laddersClimbed - a.stats.laddersClimbed;
    }
    return (a.seatIndex ?? 0) - (b.seatIndex ?? 0);
  });

  return sorted.map((p, idx) => ({
    rank: idx + 1,
    id: p.id,
    name: p.name,
    color: p.color,
    avatar: p.avatar || 'crown',
    isAI: Boolean(p.isAI),
    position: p.position,
    stats: { ...p.stats },
  }));
}

/**
 * Creates a fresh Snake and Ladders game state from a player configuration list.
 * Every player starts at position 0.
 */
export function createSnakeLaddersGameState({
  mode = 'local',
  players = [],
  turnTimerSeconds = 25,
  roomCode = null,
} = {}) {
  const orderedPlayers = [...players]
    .sort((a, b) => COLORS.indexOf(a.color) - COLORS.indexOf(b.color))
    .map((p, idx) => ({
      id: p.id || `player-${idx + 1}`,
      name: p.name || `Player ${idx + 1}`,
      color: COLORS.includes(p.color) ? p.color : COLORS[idx % COLORS.length],
      isAI: Boolean(p.isAI),
      aiDifficulty: p.aiDifficulty || 'medium',
      avatar: p.avatar || (p.isAI ? 'robot' : 'crown'),
      connected: p.connected !== undefined ? Boolean(p.connected) : true,
      seatIndex: idx,
      position: 0,
      stats: {
        rolls: 0,
        sixes: 0,
        laddersClimbed: 0,
        snakesBitten: 0,
        overshoots: 0,
      },
    }));

  return {
    gameType: 'snake_ladders',
    mode,
    roomCode,
    turnTimerSeconds,
    phase: 'ROLL', // 'ROLL' | 'FINISHED'
    currentTurnIndex: 0,
    diceValue: null,
    lastDiceValue: null,
    consecutiveSixes: 0,
    turnNumber: 1,
    winnerId: null,
    rankings: [],
    players: orderedPlayers,
    history: [],
    createdAt: Date.now(),
  };
}

/**
 * Applies a server/local dice roll (1..6) for `playerIndex` and returns
 * `{ state, event }` or `{ error }`.
 */
export function applySnakeLaddersRoll(state, playerIndex, diceValue) {
  if (!state || state.phase !== 'ROLL') {
    return { error: 'Cannot roll dice right now.' };
  }
  if (playerIndex !== state.currentTurnIndex) {
    return { error: 'Not your turn.' };
  }
  if (!Number.isInteger(diceValue) || diceValue < 1 || diceValue > 6) {
    return { error: 'Invalid dice value.' };
  }

  const players = state.players.map((p) => ({
    ...p,
    stats: { ...p.stats },
  }));
  const player = players[playerIndex];
  const fromPos = player.position;
  player.stats.rolls += 1;
  if (diceValue === 6) {
    player.stats.sixes += 1;
  }

  const rolledSix = diceValue === 6;

  // Exact 100 check: exceeding 100 leaves token in same position
  if (fromPos + diceValue > BOARD_SIZE) {
    player.stats.overshoots += 1;
    const bonusTurn = rolledSix;
    const nextTurnIndex = bonusTurn ? playerIndex : (playerIndex + 1) % players.length;
    const message = `${player.name} rolled ${diceValue} (needs ${BOARD_SIZE - fromPos} for 100).${
      bonusTurn ? ' Bonus roll on 6!' : ''
    }`;

    const logEntry = {
      id: `${state.turnNumber}-${player.id}-${Date.now()}`,
      turn: state.turnNumber,
      playerId: player.id,
      playerName: player.name,
      color: player.color,
      diceValue,
      from: fromPos,
      landed: fromPos,
      to: fromPos,
      specialType: null,
      overshot: true,
      bonusTurn,
      text: message,
      timestamp: Date.now(),
    };

    const nextState = {
      ...state,
      players,
      diceValue: null,
      lastDiceValue: diceValue,
      consecutiveSixes: rolledSix ? state.consecutiveSixes + 1 : 0,
      currentTurnIndex: nextTurnIndex,
      turnNumber: state.turnNumber + 1,
      history: [logEntry, ...(state.history || [])].slice(0, 50),
    };

    return {
      state: nextState,
      event: {
        type: 'SL_OVERSHOT',
        playerIndex,
        playerId: player.id,
        playerName: player.name,
        color: player.color,
        diceValue,
        fromPos,
        landedPos: fromPos,
        finalPos: fromPos,
        stepPath: [],
        special: null,
        overshot: true,
        bonusTurn,
        gameFinished: false,
        message,
      },
    };
  }

  // Advance step-by-step from fromPos + 1 to landedPos
  const landedPos = fromPos + diceValue;
  const stepPath = [];
  for (let sq = fromPos + 1; sq <= landedPos; sq++) {
    stepPath.push(sq);
  }

  let finalPos = landedPos;
  let special = null;

  if (LADDERS[landedPos]) {
    finalPos = LADDERS[landedPos];
    special = { type: 'LADDER', from: landedPos, to: finalPos };
    player.stats.laddersClimbed += 1;
  } else if (SNAKES[landedPos]) {
    finalPos = SNAKES[landedPos];
    special = { type: 'SNAKE', from: landedPos, to: finalPos };
    player.stats.snakesBitten += 1;
  }

  player.position = finalPos;
  const won = finalPos === BOARD_SIZE;
  const bonusTurn = !won && rolledSix;
  const nextTurnIndex = won ? playerIndex : bonusTurn ? playerIndex : (playerIndex + 1) % players.length;

  let message = `${player.name} rolled ${diceValue} (${fromPos} → ${landedPos})`;
  if (special?.type === 'LADDER') {
    message = `${player.name} rolled ${diceValue} and climbed Ladder ${landedPos} → ${finalPos}!`;
  } else if (special?.type === 'SNAKE') {
    message = `${player.name} rolled ${diceValue} and slid down Snake ${landedPos} → ${finalPos}!`;
  }
  if (won) {
    message = `👑 ${player.name} reached 100 and won the match!`;
  } else if (bonusTurn) {
    message += ' Bonus turn for rolling 6!';
  }

  const logEntry = {
    id: `${state.turnNumber}-${player.id}-${Date.now()}`,
    turn: state.turnNumber,
    playerId: player.id,
    playerName: player.name,
    color: player.color,
    diceValue,
    from: fromPos,
    landed: landedPos,
    to: finalPos,
    specialType: special?.type || null,
    overshot: false,
    bonusTurn,
    text: message,
    timestamp: Date.now(),
  };

  const rankings = won ? buildRankings(players, player.id) : [];

  const nextState = {
    ...state,
    players,
    phase: won ? 'FINISHED' : 'ROLL',
    diceValue: null,
    lastDiceValue: diceValue,
    consecutiveSixes: won || !rolledSix ? 0 : state.consecutiveSixes + 1,
    currentTurnIndex: nextTurnIndex,
    turnNumber: state.turnNumber + 1,
    winnerId: won ? player.id : null,
    rankings,
    history: [logEntry, ...(state.history || [])].slice(0, 50),
  };

  return {
    state: nextState,
    event: {
      type: 'SL_MOVED',
      playerIndex,
      playerId: player.id,
      playerName: player.name,
      color: player.color,
      diceValue,
      fromPos,
      landedPos,
      finalPos,
      stepPath,
      special,
      overshot: false,
      bonusTurn,
      gameFinished: won,
      message,
    },
  };
}
