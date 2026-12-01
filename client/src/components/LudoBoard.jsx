import React, { useMemo } from 'react';
import { Star, Crown } from 'lucide-react';
import {
  COLOR_META,
  MAIN_TRACK,
  STAR_TRACK_INDICES,
  START_TRACK_INDEX,
  HOME_COLUMNS,
  getTokenBoardXY,
} from '@shared/ludoEngine';

const YARD_DEFS = [
  { color: 'red', style: { left: '0%', top: '0%', width: '40%', height: '40%' } },
  { color: 'green', style: { left: '60%', top: '0%', width: '40%', height: '40%' } },
  { color: 'yellow', style: { left: '60%', top: '60%', width: '40%', height: '40%' } },
  { color: 'blue', style: { left: '0%', top: '60%', width: '40%', height: '40%' } },
];

function buildCellMap() {
  const cells = new Map();

  // Map main track
  MAIN_TRACK.forEach(([row, col], idx) => {
    let startColor = null;
    for (const [c, sIdx] of Object.entries(START_TRACK_INDEX)) {
      if (sIdx === idx) startColor = c;
    }
    cells.set(`${row}-${col}`, {
      row,
      col,
      kind: startColor ? 'start' : STAR_TRACK_INDICES.has(idx) ? 'star' : 'track',
      color: startColor,
      trackIdx: idx,
    });
  });

  // Map home columns
  Object.entries(HOME_COLUMNS).forEach(([color, coords]) => {
    coords.forEach(([row, col]) => {
      cells.set(`${row}-${col}`, {
        row,
        col,
        kind: 'homeCol',
        color,
      });
    });
  });

  return Array.from(cells.values());
}

const TRACK_CELLS = buildCellMap();

export default function LudoBoard({
  gameState,
  animOverride = null, // { playerIndex, tokenIndex, progress }
  canInteract = false,
  onTokenClick,
  emojiReactions = [],
}) {
  const currentPlayer = gameState?.players?.[gameState.currentTurnIndex];
  const validMoves = gameState?.phase === 'MOVE' && canInteract ? gameState.validMoves : [];

  // Compute all token positions + stack offsets for overlapping tokens
  const renderedTokens = useMemo(() => {
    if (!gameState) return [];
    const raw = [];
    gameState.players.forEach((player, pIdx) => {
      player.tokens.forEach((pos, tIdx) => {
        const effectivePos =
          animOverride && animOverride.playerIndex === pIdx && animOverride.tokenIndex === tIdx
            ? animOverride.progress
            : pos;
        const xy = getTokenBoardXY(player.color, tIdx, effectivePos);
        const isCurrentTurn = pIdx === gameState.currentTurnIndex;
        const isMovable = isCurrentTurn && validMoves.includes(tIdx) && !animOverride;
        raw.push({
          key: `${player.id}-${tIdx}`,
          playerIndex: pIdx,
          tokenIndex: tIdx,
          playerId: player.id,
          color: player.color,
          progress: effectivePos,
          x: xy.x,
          y: xy.y,
          isMovable,
          isMoving: animOverride?.playerIndex === pIdx && animOverride?.tokenIndex === tIdx,
        });
      });
    });

    // Group tokens sharing the same square (excluding yard slots which never overlap)
    const groups = new Map();
    raw.forEach((t) => {
      const bucket = `${Math.round(t.x * 10)}-${Math.round(t.y * 10)}`;
      if (!groups.has(bucket)) groups.set(bucket, []);
      groups.get(bucket).push(t);
    });

    const clusterOffsets = [
      [0, 0],
      [-0.17, -0.15],
      [0.17, 0.15],
      [0.17, -0.15],
      [-0.17, 0.15],
      [0, -0.2],
      [0, 0.2],
    ];

    return raw.map((t) => {
      const bucket = `${Math.round(t.x * 10)}-${Math.round(t.y * 10)}`;
      const peers = groups.get(bucket);
      if (!peers || peers.length <= 1 || t.progress === -1) {
        return { ...t, drawX: t.x, drawY: t.y, scale: 1 };
      }
      const idx = peers.indexOf(t);
      const [dx, dy] = clusterOffsets[idx % clusterOffsets.length];
      return {
        ...t,
        drawX: t.x + dx,
        drawY: t.y + dy,
        scale: peers.length >= 3 ? 0.72 : 0.82,
      };
    });
  }, [gameState, animOverride, validMoves]);

  // Map floating emojis onto player yards
  const yardReactions = useMemo(() => {
    const map = {};
    emojiReactions.forEach((r) => {
      if (r.color) map[r.color] = r;
    });
    return map;
  }, [emojiReactions]);

  return (
    <div className="relative w-full max-w-[540px] aspect-square mx-auto select-none">
      {/* 3D Outer Board Frame */}
      <div className="w-full h-full rounded-[26px] p-2 sm:p-3 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 dark:from-slate-700 dark:via-slate-900 dark:to-black shadow-[0_24px_60px_-12px_rgba(0,0,0,0.65),inset_0_2px_4px_rgba(255,255,255,0.2)] border border-white/15">
        <div className="relative w-full h-full rounded-2xl overflow-hidden bg-slate-100 dark:bg-slate-200 shadow-inner border-2 border-slate-900/20">
          {/* 15x15 Track & Home Columns */}
          {TRACK_CELLS.map((cell) => {
            const meta = cell.color ? COLOR_META[cell.color] : null;
            let bg = '#ffffff';
            if (cell.kind === 'start' || cell.kind === 'homeCol') {
              bg = meta.hex;
            } else if (cell.kind === 'star') {
              bg = '#f8fafc';
            }

            return (
              <div
                key={`${cell.row}-${cell.col}`}
                style={{
                  position: 'absolute',
                  left: `${(cell.col / 15) * 100}%`,
                  top: `${(cell.row / 15) * 100}%`,
                  width: `${100 / 15}%`,
                  height: `${100 / 15}%`,
                  backgroundColor: bg,
                }}
                className="border-[0.5px] border-slate-300/90 flex items-center justify-center"
              >
                {cell.kind === 'start' && (
                  <Star className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-white fill-white/90 drop-shadow" />
                )}
                {cell.kind === 'star' && (
                  <Star className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-amber-500 fill-amber-400/40" />
                )}
              </div>
            );
          })}

          {/* 4 Colored Home Yards (6x6 each) */}
          {YARD_DEFS.map(({ color, style }) => {
            const meta = COLOR_META[color];
            const isActiveTurn = currentPlayer?.color === color && gameState?.phase !== 'FINISHED';
            const reaction = yardReactions[color];

            return (
              <div
                key={color}
                style={{
                  position: 'absolute',
                  ...style,
                  background: `linear-gradient(145deg, ${meta.hex}, ${meta.dark})`,
                }}
                className={`border border-slate-900/20 transition-all duration-300 ${
                  isActiveTurn ? 'ring-4 ring-inset ring-white/85 z-10' : ''
                }`}
              >
                {/* Inner white token arena */}
                <div
                  className="absolute inset-[16.666%] rounded-2xl bg-white/95 shadow-[inset_0_3px_8px_rgba(0,0,0,0.18)] border border-black/10"
                >
                  {/* 4 circular token bases */}
                  {[
                    { left: '26.25%', top: '26.25%' },
                    { left: '73.75%', top: '26.25%' },
                    { left: '26.25%', top: '73.75%' },
                    { left: '73.75%', top: '73.75%' },
                  ].map((pos, idx) => (
                    <div
                      key={idx}
                      style={{
                        position: 'absolute',
                        left: pos.left,
                        top: pos.top,
                        transform: 'translate(-50%, -50%)',
                        backgroundColor: meta.light,
                        borderColor: meta.hex,
                      }}
                      className="w-[26%] aspect-square rounded-full border-2 shadow-inner"
                    />
                  ))}
                </div>

                {/* Floating reaction on player yard */}
                {reaction && (
                  <div
                    key={reaction.id}
                    className="absolute inset-0 flex items-center justify-center z-40 pointer-events-none"
                  >
                    <div className="animate-emoji-float bg-white/95 dark:bg-slate-900/95 px-3 py-1.5 rounded-full shadow-xl border border-amber-400/50 text-2xl sm:text-3xl">
                      {reaction.emoji}
                    </div>
                  </div>
                )}
              </div>
            );
          })}

          {/* Center 3x3 Finish Home */}
          <div
            style={{
              position: 'absolute',
              left: '40%',
              top: '40%',
              width: '20%',
              height: '20%',
            }}
            className="border border-slate-900/25 overflow-hidden"
          >
            <svg viewBox="0 0 100 100" className="w-full h-full block">
              <polygon points="0,0 50,50 0,100" fill={COLOR_META.red.hex} stroke="#1e293b" strokeWidth="1.2" />
              <polygon points="0,0 100,0 50,50" fill={COLOR_META.green.hex} stroke="#1e293b" strokeWidth="1.2" />
              <polygon points="100,0 100,100 50,50" fill={COLOR_META.yellow.hex} stroke="#1e293b" strokeWidth="1.2" />
              <polygon points="0,100 100,100 50,50" fill={COLOR_META.blue.hex} stroke="#1e293b" strokeWidth="1.2" />
              <circle cx="50" cy="50" r="16" fill="#0f172a" stroke="#fbbf24" strokeWidth="2.5" />
            </svg>
            <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
              <Crown className="w-4 h-4 sm:w-5 sm:h-5 text-amber-400 drop-shadow" />
            </div>
          </div>

          {/* Interactive 3D Tokens */}
          {renderedTokens.map((t) => {
            const meta = COLOR_META[t.color];
            return (
              <button
                key={t.key}
                type="button"
                disabled={!t.isMovable}
                onClick={() => t.isMovable && onTokenClick?.(t.tokenIndex)}
                style={{
                  position: 'absolute',
                  left: `${(t.drawX / 15) * 100}%`,
                  top: `${(t.drawY / 15) * 100}%`,
                  width: `${(100 / 15) * 0.84}%`,
                  height: `${(100 / 15) * 0.84}%`,
                  transform: `translate(-50%, -50%) scale(${t.isMoving ? 1.18 : t.scale})`,
                  transition: 'left 135ms cubic-bezier(0.34, 1.56, 0.64, 1), top 135ms cubic-bezier(0.34, 1.56, 0.64, 1), transform 135ms ease',
                  zIndex: t.isMoving ? 35 : t.isMovable ? 30 : 20,
                }}
                className={`rounded-full flex items-center justify-center focus:outline-none ${
                  t.isMovable ? 'cursor-pointer' : 'cursor-default'
                }`}
                aria-label={`${t.color} token ${t.tokenIndex + 1}`}
              >
                {/* Glowing pulse ring for movable tokens */}
                {t.isMovable && (
                  <span
                    className="absolute -inset-1.5 rounded-full animate-token-pulse border-2 border-white"
                    style={{ backgroundColor: `${meta.hex}55` }}
                  />
                )}

                {/* 3D Glossy Pawn Token */}
                <span
                  className="relative w-full h-full rounded-full border-2 border-white flex items-center justify-center"
                  style={{
                    background: `radial-gradient(circle at 32% 28%, #ffffff99 0%, ${meta.hex} 38%, ${meta.dark} 100%)`,
                    boxShadow: t.isMovable
                      ? `0 6px 12px rgba(0,0,0,0.45), 0 0 12px ${meta.hex}`
                      : '0 4px 7px rgba(0,0,0,0.4), inset 0 -2px 3px rgba(0,0,0,0.28)',
                  }}
                >
                  <span className="w-[46%] h-[46%] rounded-full border border-white/75 bg-white/25" />
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
