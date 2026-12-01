/**
 * Shared Pure-JS Ludo Game Engine & Smart AI
 * Used identically by both the authoritative Node.js/Socket.IO server
 * and the React client (Single Player AI & Local Multiplayer).
 */

export const COLORS = ['red', 'green', 'yellow', 'blue'];

export const COLOR_META = {
  red: { name: 'Red', hex: '#EF4444', dark: '#B91C1C', light: '#FEE2E2', ring: '#FCA5A5' },
  green: { name: 'Green', hex: '#22C55E', dark: '#15803D', light: '#DCFCE7', ring: '#86EFAC' },
  yellow: { name: 'Yellow', hex: '#EAB308', dark: '#A16207', light: '#FEF9C3', ring: '#FDE047' },
  blue: { name: 'Blue', hex: '#3B82F6', dark: '#1D4ED8', light: '#DBEAFE', ring: '#93C5FD' },
};

/**
 * 52-cell clockwise main track in [row, col] (0..14).
 * Index 0 is Red's starting square [6, 1].
 */
export const MAIN_TRACK = [
  // Red arm top row -> right (0..4)
  [6, 1], [6, 2], [6, 3], [6, 4], [6, 5],
  // Top arm left col -> up (5..10)
  [5, 6], [4, 6], [3, 6], [2, 6], [1, 6], [0, 6],
  // Top middle (11) - Green home entry
  [0, 7],
  // Top arm right col -> down (12..17)
  [0, 8], [1, 8], [2, 8], [3, 8], [4, 8], [5, 8],
  // Right arm top row -> right (18..23)
  [6, 9], [6, 10], [6, 11], [6, 12], [6, 13], [6, 14],
  // Right middle (24) - Yellow home entry
  [7, 14],
  // Right arm bottom row -> left (25..30)
  [8, 14], [8, 13], [8, 12], [8, 11], [8, 10], [8, 9],
  // Bottom arm right col -> down (31..36)
  [9, 8], [10, 8], [11, 8], [12, 8], [13, 8], [14, 8],
  // Bottom middle (37) - Blue home entry
  [14, 7],
  // Bottom arm left col -> up (38..43)
  [14, 6], [13, 6], [12, 6], [11, 6], [10, 6], [9, 6],
  // Left arm bottom row -> left (44..49)
  [8, 5], [8, 4], [8, 3], [8, 2], [8, 1], [8, 0],
  // Left middle (50) - Red home entry
  [7, 0],
  // Left top corner (51)
  [6, 0],
];

export const START_TRACK_INDEX = {
  red: 0,
  green: 13,
  yellow: 26,
  blue: 39,
};

/**
 * 8 safe squares on the 52-cell main track:
 * 4 colored start squares + 4 star squares.
 */
export const SAFE_TRACK_INDICES = new Set([0, 8, 13, 21, 26, 34, 39, 47]);
export const STAR_TRACK_INDICES = new Set([8, 21, 34, 47]);

export const HOME_COLUMNS = {
  red: [[7, 1], [7, 2], [7, 3], [7, 4], [7, 5]],
  green: [[1, 7], [2, 7], [3, 7], [4, 7], [5, 7]],
  yellow: [[7, 13], [7, 12], [7, 11], [7, 10], [7, 9]],
  blue: [[13, 7], [12, 7], [11, 7], [10, 7], [9, 7]],
};

/**
 * Continuous 0..15 grid coordinates [x, y] for yard slots and finish triangle slots.
 * Note: Grid cell [row, col] has center x = col + 0.5, y = row + 0.5.
 */
export const YARD_SLOTS_XY = {
  red: [[2.05, 2.05], [3.95, 2.05], [2.05, 3.95], [3.95, 3.95]],
  green: [[11.05, 2.05], [12.95, 2.05], [11.05, 3.95], [12.95, 3.95]],
  yellow: [[11.05, 11.05], [12.95, 11.05], [11.05, 12.95], [12.95, 12.95]],
  blue: [[2.05, 11.05], [3.95, 11.05], [2.05, 12.95], [3.95, 12.95]],
};

export const HOME_SLOTS_XY = {
  red: [[6.45, 7.15], [6.45, 7.85], [6.85, 7.5], [6.28, 7.5]],
  green: [[7.15, 6.45], [7.85, 6.45], [7.5, 6.85], [7.5, 6.28]],
  yellow: [[8.55, 7.15], [8.55, 7.85], [8.15, 7.5], [8.72, 7.5]],
  blue: [[7.15, 8.55], [7.85, 8.55], [7.5, 8.15], [7.5, 8.72]],
};

/**
 * Returns the main-track index (0..51) for a color and progress (0..50).
 */
export function getTrackIndex(color, progress) {
  if (progress < 0 || progress > 50) return -1;
  return (START_TRACK_INDEX[color] + progress) % 52;
}

/**
 * Returns continuous board coordinates { x, y } in 0..15 space for a token.
 */
export function getTokenBoardXY(color, tokenIndex, progress) {
  if (progress === -1) {
    const [x, y] = YARD_SLOTS_XY[color][tokenIndex];
    return { x, y };
  }
  if (progress >= 0 && progress <= 50) {
    const idx = getTrackIndex(color, progress);
    const [row, col] = MAIN_TRACK[idx];
    return { x: col + 0.5, y: row + 0.5 };
  }
  if (progress >= 51 && progress <= 55) {
    const [row, col] = HOME_COLUMNS[color][progress - 51];
    return { x: col + 0.5, y: row + 0.5 };
  }
  const [x, y] = HOME_SLOTS_XY[color][tokenIndex];
  return { x, y };
}

/**
 * Returns default opposite-seat colors for 2, 3, or 4 players.
 */
export function getDefaultColorsForCount(count) {
  if (count === 2) return ['red', 'yellow'];
  if (count === 3) return ['red', 'green', 'yellow'];
  return ['red', 'green', 'yellow', 'blue'];
}

/**
 * Creates a fresh Ludo game state from a player configuration list.
 * Each player config: { id, name, color, isAI, aiDifficulty, avatar, connected }
 */
export function createGameState({
  mode = 'single',
  players = [],
  turnTimerSeconds = 25,
  roomCode = null,
}) {
  const orderedPlayers = [...players]
    .sort((a, b) => COLORS.indexOf(a.color) - COLORS.indexOf(b.color))
    .map((p, idx) => ({
      id: p.id || `player-${idx}`,
      name: p.name || `Player ${idx + 1}`,
      color: p.color,
      isAI: Boolean(p.isAI),
      aiDifficulty: p.aiDifficulty || 'medium',
      avatar: p.avatar || 'crown',
      connected: p.connected !== false,
      tokens: [-1, -1, -1, -1],
      finished: false,
      finishRank: null,
      stats: {
        turns: 0,
        sixes: 0,
        captures: 0,
        captured: 0,
        stepsMoved: 0,
      },
    }));

  return {
    mode,
    roomCode,
    players: orderedPlayers,
    currentTurnIndex: 0,
    phase: 'ROLL', // 'ROLL' | 'MOVE' | 'FINISHED'
    diceValue: null,
    lastDiceValue: null,
    consecutiveSixes: 0,
    validMoves: [],
    turnTimerSeconds,
    turnNumber: 1,
    winnerId: null,
    rankings: [],
    lastEvent: null,
    createdAt: Date.now(),
    updatedAt: Date.now(),
  };
}

/**
 * Computes valid token indices (0..3) for a given player's tokens and dice value.
 */
export function getValidMovesForTokens(tokens, diceValue) {
  if (!diceValue || diceValue < 1 || diceValue > 6) return [];
  const valid = [];
  for (let i = 0; i < 4; i++) {
    const pos = tokens[i];
    if (pos === -1) {
      if (diceValue === 6) valid.push(i);
    } else if (pos >= 0 && pos < 56) {
      if (pos + diceValue <= 56) valid.push(i);
    }
  }
  return valid;
}

/**
 * Finds the next non-finished player index clockwise.
 */
export function getNextTurnIndex(state, fromIndex = state.currentTurnIndex) {
  const n = state.players.length;
  for (let offset = 1; offset <= n; offset++) {
    const idx = (fromIndex + offset) % n;
    if (!state.players[idx].finished) return idx;
  }
  return fromIndex;
}

/**
 * Advances turn to next player and resets roll phase.
 */
function advanceTurn(state) {
  state.currentTurnIndex = getNextTurnIndex(state);
  state.phase = 'ROLL';
  state.diceValue = null;
  state.consecutiveSixes = 0;
  state.validMoves = [];
  state.turnNumber += 1;
}

/**
 * Applies a dice roll to the game state (mutates cloned copy and returns { state, event }).
 */
export function applyDiceRoll(prevState, playerIndex, diceValue) {
  if (prevState.phase !== 'ROLL') {
    return { error: 'Not in ROLL phase' };
  }
  if (prevState.currentTurnIndex !== playerIndex) {
    return { error: 'Not your turn' };
  }
  if (!Number.isInteger(diceValue) || diceValue < 1 || diceValue > 6) {
    return { error: 'Invalid dice value' };
  }

  const state = structuredClone(prevState);
  const player = state.players[playerIndex];
  player.stats.turns += 1;
  if (diceValue === 6) {
    player.stats.sixes += 1;
    state.consecutiveSixes += 1;
  } else {
    state.consecutiveSixes = 0;
  }

  state.lastDiceValue = diceValue;
  state.updatedAt = Date.now();

  // Three consecutive 6s forfeits turn
  if (state.consecutiveSixes >= 3) {
    const event = {
      type: 'THREE_SIXES',
      playerIndex,
      playerId: player.id,
      color: player.color,
      diceValue,
      message: `${player.name} rolled three 6s in a row! Turn forfeited.`,
    };
    state.lastEvent = event;
    advanceTurn(state);
    return { state, event };
  }

  const validMoves = getValidMovesForTokens(player.tokens, diceValue);
  if (validMoves.length === 0) {
    const event = {
      type: 'NO_MOVES',
      playerIndex,
      playerId: player.id,
      color: player.color,
      diceValue,
      validMoves: [],
      message: `${player.name} rolled ${diceValue} with no valid moves.`,
    };
    state.lastEvent = event;
    advanceTurn(state);
    return { state, event };
  }

  state.diceValue = diceValue;
  state.phase = 'MOVE';
  state.validMoves = validMoves;

  const event = {
    type: 'ROLLED',
    playerIndex,
    playerId: player.id,
    color: player.color,
    diceValue,
    validMoves,
    message: `${player.name} rolled ${diceValue}.`,
  };
  state.lastEvent = event;
  return { state, event };
}

/**
 * Computes final rankings when a winner finishes (sorted by finish rank, then progress sum).
 */
export function computeRankings(players) {
  return [...players]
    .map((p) => {
      const totalProgress = p.tokens.reduce((sum, pos) => sum + (pos === -1 ? 0 : pos + 1), 0);
      const tokensHome = p.tokens.filter((pos) => pos === 56).length;
      return {
        id: p.id,
        name: p.name,
        color: p.color,
        avatar: p.avatar,
        isAI: p.isAI,
        finished: p.finished,
        finishRank: p.finishRank,
        tokensHome,
        totalProgress,
        stats: { ...p.stats },
      };
    })
    .sort((a, b) => {
      if (a.finished && !b.finished) return -1;
      if (!a.finished && b.finished) return 1;
      if (a.finished && b.finished) return a.finishRank - b.finishRank;
      if (b.tokensHome !== a.tokensHome) return b.tokensHome - a.tokensHome;
      if (b.totalProgress !== a.totalProgress) return b.totalProgress - a.totalProgress;
      return b.stats.captures - a.stats.captures;
    })
    .map((entry, idx) => ({ ...entry, rank: idx + 1 }));
}

/**
 * Applies a token move to the game state. Returns { state, event } or { error }.
 */
export function applyTokenMove(prevState, playerIndex, tokenIndex) {
  if (prevState.phase !== 'MOVE') {
    return { error: 'Not in MOVE phase' };
  }
  if (prevState.currentTurnIndex !== playerIndex) {
    return { error: 'Not your turn' };
  }
  if (!prevState.validMoves.includes(tokenIndex)) {
    return { error: 'Invalid token move' };
  }

  const state = structuredClone(prevState);
  const player = state.players[playerIndex];
  const diceValue = state.diceValue;
  const fromProgress = player.tokens[tokenIndex];
  const toProgress = fromProgress === -1 ? 0 : fromProgress + diceValue;

  // Build step-by-step progress path for smooth animation
  const progressSteps = [];
  if (fromProgress === -1) {
    progressSteps.push(0);
  } else {
    for (let p = fromProgress + 1; p <= toProgress; p++) {
      progressSteps.push(p);
    }
  }

  player.tokens[tokenIndex] = toProgress;
  player.stats.stepsMoved += fromProgress === -1 ? 1 : diceValue;

  const reachedHome = toProgress === 56;
  const captured = [];

  // Check capture on main track
  if (toProgress >= 0 && toProgress <= 50) {
    const targetTrackIdx = getTrackIndex(player.color, toProgress);
    if (!SAFE_TRACK_INDICES.has(targetTrackIdx)) {
      state.players.forEach((other, otherIdx) => {
        if (otherIdx === playerIndex) return;
        for (let t = 0; t < 4; t++) {
          const otherPos = other.tokens[t];
          if (otherPos >= 0 && otherPos <= 50) {
            const otherTrackIdx = getTrackIndex(other.color, otherPos);
            if (otherTrackIdx === targetTrackIdx) {
              other.tokens[t] = -1;
              other.stats.captured += 1;
              player.stats.captures += 1;
              captured.push({
                playerIndex: otherIdx,
                playerId: other.id,
                playerName: other.name,
                color: other.color,
                tokenIndex: t,
                fromProgress: otherPos,
                trackIndex: targetTrackIdx,
              });
            }
          }
        }
      });
    }
  }

  // Check if player brought all 4 tokens home
  const allHome = player.tokens.every((pos) => pos === 56);
  let gameFinished = false;
  if (allHome) {
    player.finished = true;
    player.finishRank = 1;
    state.phase = 'FINISHED';
    state.winnerId = player.id;
    state.validMoves = [];
    state.diceValue = null;
    state.rankings = computeRankings(state.players);
    gameFinished = true;
  }

  let bonusTurn = false;
  if (!gameFinished) {
    bonusTurn = diceValue === 6 || reachedHome || captured.length > 0;
    if (bonusTurn) {
      state.phase = 'ROLL';
      state.diceValue = null;
      state.validMoves = [];
      state.turnNumber += 1;
    } else {
      advanceTurn(state);
    }
  }

  state.updatedAt = Date.now();
  const event = {
    type: 'MOVED',
    playerIndex,
    playerId: player.id,
    color: player.color,
    tokenIndex,
    diceValue,
    fromProgress,
    toProgress,
    progressSteps,
    captured,
    reachedHome,
    bonusTurn,
    gameFinished,
    message: gameFinished
      ? `${player.name} won the match!`
      : captured.length > 0
      ? `${player.name} captured ${captured.map((c) => c.playerName).join(', ')}!`
      : reachedHome
      ? `${player.name} reached Home!`
      : `${player.name} moved a token.`,
  };
  state.lastEvent = event;
  return { state, event };
}

/**
 * Smart AI Move Selection for Easy, Medium, and Hard difficulties.
 */
export function chooseAIMove(state, playerIndex) {
  const player = state.players[playerIndex];
  const validMoves = state.validMoves;
  const dice = state.diceValue;

  if (!validMoves || validMoves.length === 0) return null;
  if (validMoves.length === 1) return validMoves[0];

  const difficulty = player.aiDifficulty || 'medium';

  // Avoid picking between identical yard tokens arbitrarily -> normalize duplicates
  if (difficulty === 'easy') {
    // Easy: slight bias for leaving yard, otherwise random valid token
    const yardToken = validMoves.find((idx) => player.tokens[idx] === -1);
    if (yardToken !== undefined && Math.random() < 0.6) return yardToken;
    return validMoves[Math.floor(Math.random() * validMoves.length)];
  }

  // Helper: count opponent tokens within 1..6 steps behind a main-track index
  const countThreatsAt = (trackIdx) => {
    if (trackIdx < 0 || SAFE_TRACK_INDICES.has(trackIdx)) return 0;
    let threats = 0;
    state.players.forEach((other, idx) => {
      if (idx === playerIndex) return;
      other.tokens.forEach((pos) => {
        if (pos >= 0 && pos <= 50) {
          const otherIdx = getTrackIndex(other.color, pos);
          const dist = (trackIdx - otherIdx + 52) % 52;
          if (dist >= 1 && dist <= 6) {
            threats += 1;
          }
        }
      });
    });
    return threats;
  };

  // Helper: check if landing at trackIdx captures any opponent token
  const getCapturesAt = (trackIdx) => {
    if (trackIdx < 0 || SAFE_TRACK_INDICES.has(trackIdx)) return [];
    const targets = [];
    state.players.forEach((other, idx) => {
      if (idx === playerIndex) return;
      other.tokens.forEach((pos) => {
        if (pos >= 0 && pos <= 50 && getTrackIndex(other.color, pos) === trackIdx) {
          targets.push(pos);
        }
      });
    });
    return targets;
  };

  let bestToken = validMoves[0];
  let bestScore = -Infinity;

  for (const tokenIdx of validMoves) {
    const fromPos = player.tokens[tokenIdx];
    const toPos = fromPos === -1 ? 0 : fromPos + dice;
    let score = 0;

    // 1. Exact Home Finish
    if (toPos === 56) {
      score += 120;
    }

    // 2. Entering safe Home Column (51..55)
    if (fromPos <= 50 && toPos >= 51 && toPos < 56) {
      score += 65;
    } else if (toPos >= 51 && toPos < 56) {
      score += 18;
    }

    // 3. Leaving yard on 6
    if (fromPos === -1 && toPos === 0) {
      const activeCount = player.tokens.filter((p) => p >= 0 && p < 56).length;
      score += activeCount === 0 ? 110 : 55;
    }

    // 4. Main track tactical evaluation
    if (toPos >= 0 && toPos <= 50) {
      const toTrack = getTrackIndex(player.color, toPos);
      const captures = getCapturesAt(toTrack);
      if (captures.length > 0) {
        // Capturing an opponent far along the track is super valuable
        const maxVictimPos = Math.max(...captures);
        score += 95 + maxVictimPos * 0.9;
      }

      if (SAFE_TRACK_INDICES.has(toTrack)) {
        score += 38;
      }

      if (difficulty === 'hard') {
        const threatsAfter = countThreatsAt(toTrack);
        score -= threatsAfter * 28;

        // Check if moving from a threatened spot
        if (fromPos >= 0 && fromPos <= 50) {
          const fromTrack = getTrackIndex(player.color, fromPos);
          const threatsBefore = countThreatsAt(fromTrack);
          if (SAFE_TRACK_INDICES.has(fromTrack) && threatsAfter > 0) {
            score -= 22; // Reluctant to leave a safe zone into danger
          } else if (threatsBefore > 0 && threatsAfter === 0) {
            score += 42 + fromPos * 0.4; // Escaping danger!
          }
        }

        // Stacking with own token on safe zone or advancing lead token
        const ownAtDest = player.tokens.some(
          (p, idx) => idx !== tokenIdx && p >= 0 && p <= 50 && getTrackIndex(player.color, p) === toTrack
        );
        if (ownAtDest && SAFE_TRACK_INDICES.has(toTrack)) {
          score += 8;
        }
        score += toPos * 0.35;
      } else {
        // Medium difficulty: simpler progress bonus
        score += toPos * 0.25 + (Math.random() * 6 - 3);
      }
    }

    // Slight jitter on equal scores
    score += Math.random() * 0.5;
    if (score > bestScore) {
      bestScore = score;
      bestToken = tokenIdx;
    }
  }

  return bestToken;
}
