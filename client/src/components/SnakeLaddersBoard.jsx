import React, { useMemo } from 'react';
import { Crown, Flag } from 'lucide-react';
import {
  COLOR_META,
  LADDERS,
  SNAKES,
  getSquareAtVisualCell,
  getSquareCenterXY,
  getSnakeCurvePoints,
} from '@shared/snakeLaddersEngine';

const TILE_PALETTE = [
  'bg-amber-50/95 dark:bg-slate-800/95 text-slate-800 dark:text-slate-100',
  'bg-emerald-50/90 dark:bg-emerald-950/55 text-emerald-950 dark:text-emerald-100',
  'bg-sky-50/90 dark:bg-indigo-950/65 text-sky-950 dark:text-sky-100',
  'bg-rose-50/90 dark:bg-slate-900/95 text-rose-950 dark:text-rose-100',
];

const SNAKE_COLORS = [
  { body: '#ef4444', stripe: '#fecaca', dark: '#991b1b' },
  { body: '#10b981', stripe: '#a7f3d0', dark: '#065f46' },
  { body: '#a855f7', stripe: '#e9d5ff', dark: '#6b21a8' },
  { body: '#06b6d4', stripe: '#cffafe', dark: '#155e75' },
  { body: '#ec4899', stripe: '#fbcfe8', dark: '#9d174d' },
  { body: '#f97316', stripe: '#fed7aa', dark: '#9a3412' },
  { body: '#6366f1', stripe: '#c7d2fe', dark: '#3730a3' },
  { body: '#eab308', stripe: '#fef08a', dark: '#854d0e' },
];

const LADDER_ENTRIES = Object.entries(LADDERS).map(([from, to], idx) => ({
  id: `L-${from}-${to}`,
  from: Number(from),
  to: Number(to),
  hue: idx % 2 === 0 ? '#f59e0b' : '#eab308',
  railDark: idx % 2 === 0 ? '#92400e' : '#854d0e',
}));

const SNAKE_ENTRIES = Object.entries(SNAKES).map(([from, to], idx) => ({
  id: `S-${from}-${to}`,
  from: Number(from),
  to: Number(to),
  palette: SNAKE_COLORS[idx % SNAKE_COLORS.length],
}));

const BOARD_CELLS = (() => {
  const cells = [];
  for (let visualRow = 0; visualRow < 10; visualRow++) {
    for (let col = 0; col < 10; col++) {
      const square = getSquareAtVisualCell(visualRow, col);
      cells.push({ visualRow, col, square });
    }
  }
  return cells;
})();

function renderLadderSvg({ id, from, to, hue, railDark }) {
  const start = getSquareCenterXY(from);
  const end = getSquareCenterXY(to);
  const x1 = start.x * 100;
  const y1 = start.y * 100;
  const x2 = end.x * 100;
  const y2 = end.y * 100;

  const dx = x2 - x1;
  const dy = y2 - y1;
  const len = Math.max(1, Math.hypot(dx, dy));
  const nx = -dy / len;
  const ny = dx / len;
  const halfWidth = 14;

  const r1Start = { x: x1 + nx * halfWidth, y: y1 + ny * halfWidth };
  const r1End = { x: x2 + nx * halfWidth, y: y2 + ny * halfWidth };
  const r2Start = { x: x1 - nx * halfWidth, y: y1 - ny * halfWidth };
  const r2End = { x: x2 - nx * halfWidth, y: y2 - ny * halfWidth };

  const rungCount = Math.max(4, Math.floor(len / 34));
  const rungs = [];
  for (let i = 1; i < rungCount; i++) {
    const t = i / rungCount;
    const cx = x1 + dx * t;
    const cy = y1 + dy * t;
    rungs.push({
      x1: cx + nx * halfWidth,
      y1: cy + ny * halfWidth,
      x2: cx - nx * halfWidth,
      y2: cy - ny * halfWidth,
    });
  }

  return (
    <g key={id} opacity="0.93">
      {/* Subtle drop shadow */}
      <g stroke="rgba(15, 23, 42, 0.35)" strokeWidth="8.5" strokeLinecap="round" transform="translate(2, 3)">
        <line x1={r1Start.x} y1={r1Start.y} x2={r1End.x} y2={r1End.y} />
        <line x1={r2Start.x} y1={r2Start.y} x2={r2End.x} y2={r2End.y} />
      </g>

      {/* Cross rungs */}
      {rungs.map((rg, idx) => (
        <g key={idx}>
          <line
            x1={rg.x1}
            y1={rg.y1}
            x2={rg.x2}
            y2={rg.y2}
            stroke={railDark}
            strokeWidth="7.5"
            strokeLinecap="round"
          />
          <line
            x1={rg.x1}
            y1={rg.y1}
            x2={rg.x2}
            y2={rg.y2}
            stroke="#fef3c7"
            strokeWidth="3.5"
            strokeLinecap="round"
          />
        </g>
      ))}

      {/* Side rails */}
      {[
        [r1Start, r1End],
        [r2Start, r2End],
      ].map(([s, e], idx) => (
        <g key={idx}>
          <line x1={s.x} y1={s.y} x2={e.x} y2={e.y} stroke={railDark} strokeWidth="9" strokeLinecap="round" />
          <line x1={s.x} y1={s.y} x2={e.x} y2={e.y} stroke={hue} strokeWidth="4.8" strokeLinecap="round" />
        </g>
      ))}
    </g>
  );
}

function renderSnakeSvg({ id, from, to, palette }) {
  const { p0, c1, c2, p3 } = getSnakeCurvePoints(from, to);
  const P0 = { x: p0.x * 100, y: p0.y * 100 };
  const C1 = { x: c1.x * 100, y: c1.y * 100 };
  const C2 = { x: c2.x * 100, y: c2.y * 100 };
  const P3 = { x: p3.x * 100, y: p3.y * 100 };
  const d = `M ${P0.x} ${P0.y} C ${C1.x} ${C1.y}, ${C2.x} ${C2.y}, ${P3.x} ${P3.y}`;

  // Angle pointing slightly outward/upward at the snake's head
  const angRad = Math.atan2(C1.y - P0.y, C1.x - P0.x);
  const angDeg = (angRad * 180) / Math.PI;

  return (
    <g key={id} opacity="0.93">
      {/* Shadow */}
      <path d={d} fill="none" stroke="rgba(15, 23, 42, 0.36)" strokeWidth="22" strokeLinecap="round" transform="translate(2, 4)" />
      {/* Outer outline */}
      <path d={d} fill="none" stroke={palette.dark} strokeWidth="20" strokeLinecap="round" />
      {/* Main colorful snake body */}
      <path d={d} fill="none" stroke={palette.body} strokeWidth="14" strokeLinecap="round" />
      {/* Playful dashed belly pattern */}
      <path
        d={d}
        fill="none"
        stroke={palette.stripe}
        strokeWidth="5.5"
        strokeDasharray="6 14"
        strokeLinecap="round"
      />
      {/* Tail cap */}
      <circle cx={P3.x} cy={P3.y} r="6.5" fill={palette.body} stroke={palette.dark} strokeWidth="2" />

      {/* Snake Head + Eyes + Tongue at Head Square (`from`) */}
      <g transform={`translate(${P0.x}, ${P0.y}) rotate(${angDeg + 180})`}>
        {/* Forked tongue */}
        <path
          d="M 14 0 L 25 0 L 30 -5 M 25 0 L 30 5"
          fill="none"
          stroke="#fb7185"
          strokeWidth="2.8"
          strokeLinecap="round"
        />
        <ellipse cx="2" cy="0" rx="15" ry="12.5" fill={palette.body} stroke={palette.dark} strokeWidth="2.5" />
        {/* Eyes */}
        <circle cx="7" cy="-5.5" r="4.2" fill="#ffffff" />
        <circle cx="7" cy="5.5" r="4.2" fill="#ffffff" />
        <circle cx="8.2" cy="-5.5" r="2.2" fill="#0f172a" />
        <circle cx="8.2" cy="5.5" r="2.2" fill="#0f172a" />
      </g>
    </g>
  );
}

export default function SnakeLaddersBoard({
  gameState,
  animOverride = null, // { playerIndex, square, xy?, isCurve? }
  emojiReactions = [],
}) {
  const currentPlayer = gameState?.players?.[gameState.currentTurnIndex];

  const { boardTokens, startDockTokens, activeHighlightSquare } = useMemo(() => {
    if (!gameState) {
      return { boardTokens: [], startDockTokens: [], activeHighlightSquare: null };
    }

    const onBoardRaw = [];
    const startDock = [];
    let activeSq = null;

    gameState.players.forEach((player, pIdx) => {
      const hasOverride = animOverride && animOverride.playerIndex === pIdx;
      const effectiveSquare = hasOverride && animOverride.square !== undefined ? animOverride.square : player.position;
      const isTurn = pIdx === gameState.currentTurnIndex && gameState.phase !== 'FINISHED';

      if (isTurn) {
        activeSq = effectiveSquare;
      }

      if (effectiveSquare <= 0 && !animOverride?.xy) {
        startDock.push({
          key: player.id,
          playerIndex: pIdx,
          player,
          isTurn,
        });
        return;
      }

      const xy = hasOverride && animOverride.xy ? animOverride.xy : getSquareCenterXY(effectiveSquare);
      onBoardRaw.push({
        key: player.id,
        playerIndex: pIdx,
        player,
        square: effectiveSquare,
        x: xy.x,
        y: xy.y,
        isMoving: hasOverride,
        isCurve: Boolean(hasOverride && animOverride.isCurve),
        isTurn,
      });
    });

    // Fan tokens sharing the exact same square when stationary/hopped
    const groups = new Map();
    onBoardRaw.forEach((tok) => {
      if (tok.isCurve) return;
      const bucket = Math.round(tok.x * 10) * 1000 + Math.round(tok.y * 10);
      if (!groups.has(bucket)) groups.set(bucket, []);
      groups.get(bucket).push(tok);
    });

    groups.forEach((list) => {
      if (list.length <= 1) return;
      const radius = 0.21;
      list.forEach((tok, i) => {
        const angle = (Math.PI * 2 * i) / list.length - Math.PI / 4;
        tok.x += Math.cos(angle) * radius;
        tok.y += Math.sin(angle) * radius;
        tok.scale = 0.84;
      });
    });

    return {
      boardTokens: onBoardRaw,
      startDockTokens: startDock,
      activeHighlightSquare: activeSq,
    };
  }, [gameState, animOverride]);

  return (
    <div className="relative w-full max-w-[min(94vw,600px)] mx-auto select-none space-y-2.5">
      {/* Live Floating Emoji Reactions Overlay */}
      <div className="pointer-events-none fixed sm:absolute inset-x-0 top-12 sm:-top-4 z-30 flex justify-center gap-3">
        {emojiReactions.slice(-5).map((r) => {
          const meta = COLOR_META[r.color] || COLOR_META.red;
          return (
            <div
              key={r.id}
              className="animate-emoji-float flex items-center gap-1.5 px-3 py-1 rounded-full bg-slate-900/90 border text-white text-sm shadow-xl"
              style={{ borderColor: meta.hex }}
            >
              <span className="text-xl">{r.emoji}</span>
              <span className="w-2 h-2 rounded-full" style={{ backgroundColor: meta.hex }} />
            </div>
          );
        })}
      </div>

      {/* Main Square 10x10 Zigzag Board Frame */}
      <div className="rounded-3xl p-2 sm:p-3 bg-gradient-to-br from-slate-800 via-slate-900 to-slate-950 shadow-[0_20px_60px_-15px_rgba(0,0,0,0.65)] border border-white/10">
        <div className="relative aspect-square w-full rounded-2xl overflow-hidden border-2 border-slate-900 bg-slate-900">
          {/* 10x10 Zigzag Grid Layer */}
          <div className="grid grid-cols-10 grid-rows-10 w-full h-full">
            {BOARD_CELLS.map(({ visualRow, col, square }) => {
              const tileStyle = TILE_PALETTE[(visualRow + col) % TILE_PALETTE.length];
              const isHighlighted = activeHighlightSquare === square;
              const isFinish = square === 100;
              const isStart = square === 1;
              const ladderDest = LADDERS[square];
              const snakeDest = SNAKES[square];

              return (
                <div
                  key={square}
                  className={`relative border border-slate-900/15 dark:border-slate-700/35 flex flex-col justify-between p-0.5 sm:p-1 ${tileStyle} ${
                    isFinish ? 'ring-2 ring-inset ring-amber-400 bg-amber-300/30 dark:bg-amber-500/25' : ''
                  } ${isHighlighted ? 'ring-2 ring-inset ring-white shadow-inner' : ''}`}
                >
                  <div className="flex items-start justify-between leading-none">
                    <span
                      className={`text-[9px] sm:text-[11px] font-display font-extrabold tracking-tight ${
                        isFinish ? 'text-amber-600 dark:text-amber-300' : 'opacity-80'
                      }`}
                    >
                      {square}
                    </span>
                    {isFinish && <Crown className="w-3 h-3 sm:w-3.5 sm:h-3.5 text-amber-500 shrink-0" />}
                    {isStart && <Flag className="w-2.5 h-2.5 sm:w-3 sm:h-3 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                  </div>

                  {(ladderDest || snakeDest) && (
                    <span
                      className={`hidden sm:inline-block self-end text-[8px] font-black px-1 rounded leading-tight ${
                        ladderDest
                          ? 'bg-amber-500/25 text-amber-800 dark:text-amber-200'
                          : 'bg-rose-500/20 text-rose-800 dark:text-rose-200'
                      }`}
                    >
                      {ladderDest ? `↑${ladderDest}` : `↓${snakeDest}`}
                    </span>
                  )}
                </div>
              );
            })}
          </div>

          {/* Colorful Ladders & Wavy Snakes SVG Layer */}
          <svg
            viewBox="0 0 1000 1000"
            className="absolute inset-0 w-full h-full pointer-events-none z-10"
            aria-hidden="true"
          >
            {LADDER_ENTRIES.map(renderLadderSvg)}
            {SNAKE_ENTRIES.map(renderSnakeSvg)}
          </svg>

          {/* Animated Glossy 3D Player Tokens */}
          {boardTokens.map((tok) => {
            const meta = COLOR_META[tok.player.color] || COLOR_META.red;
            const scale = tok.isMoving ? 1.2 : tok.scale || 1;
            const initial = (tok.player.name || 'P').trim().charAt(0).toUpperCase();

            return (
              <div
                key={tok.key}
                style={{
                  position: 'absolute',
                  left: `${(tok.x / 10) * 100}%`,
                  top: `${(tok.y / 10) * 100}%`,
                  width: `${(100 / 10) * 0.68}%`,
                  height: `${(100 / 10) * 0.68}%`,
                  transform: `translate(-50%, -50%) scale(${scale})`,
                  transition: tok.isCurve
                    ? 'none'
                    : 'left 135ms cubic-bezier(0.34, 1.56, 0.64, 1), top 135ms cubic-bezier(0.34, 1.56, 0.64, 1), transform 135ms ease',
                  zIndex: tok.isMoving ? 35 : tok.isTurn ? 28 : 22,
                }}
                className="pointer-events-none flex items-center justify-center"
                title={`${tok.player.name} — Square ${tok.square}`}
              >
                {tok.isTurn && (
                  <span
                    className="absolute -inset-1.5 rounded-full animate-token-pulse border-2 border-white"
                    style={{ backgroundColor: `${meta.hex}44` }}
                  />
                )}
                <span
                  className="relative w-full h-full rounded-full border-2 border-white flex items-center justify-center shadow-lg"
                  style={{
                    background: `radial-gradient(circle at 32% 28%, #ffffff99 0%, ${meta.hex} 38%, ${meta.dark} 100%)`,
                    boxShadow: tok.isTurn
                      ? `0 6px 12px rgba(0,0,0,0.45), 0 0 12px ${meta.hex}`
                      : '0 4px 7px rgba(0,0,0,0.4)',
                  }}
                >
                  <span className="text-[9px] sm:text-[11px] font-display font-black text-white drop-shadow">
                    {initial}
                  </span>
                </span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Start Staging Dock (Position 0 before first move) */}
      <div className="rounded-2xl bg-white/90 dark:bg-slate-900/90 border border-slate-200 dark:border-slate-800 px-3.5 py-2 flex items-center justify-between gap-3 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-bold text-slate-600 dark:text-slate-300">
          <span className="inline-flex items-center justify-center w-6 h-6 rounded-lg bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 font-black">
            0
          </span>
          <span>Start Staging</span>
        </div>

        <div className="flex items-center gap-2 flex-wrap justify-end">
          {startDockTokens.length === 0 ? (
            <span className="text-[11px] text-slate-400 font-medium">All players on board</span>
          ) : (
            startDockTokens.map(({ key, player, isTurn }) => {
              const meta = COLOR_META[player.color] || COLOR_META.red;
              const initial = (player.name || 'P').trim().charAt(0).toUpperCase();
              return (
                <div
                  key={key}
                  className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border text-xs font-bold ${
                    isTurn
                      ? 'bg-amber-500/10 border-amber-500/40 text-slate-900 dark:text-white'
                      : 'bg-slate-100 dark:bg-slate-800 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                  }`}
                >
                  <span
                    className="w-5 h-5 rounded-full border border-white flex items-center justify-center text-[10px] font-black text-white shadow"
                    style={{
                      background: `radial-gradient(circle at 32% 28%, #ffffff88 0%, ${meta.hex} 40%, ${meta.dark} 100%)`,
                    }}
                  >
                    {initial}
                  </span>
                  <span className="max-w-[75px] truncate">{player.name}</span>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Turn Indicator Footer Pill if game active */}
      {currentPlayer && gameState.phase !== 'FINISHED' && (
        <div className="text-center text-[11px] font-semibold text-slate-500 dark:text-slate-400">
          Glowing ring highlights <strong className="text-slate-700 dark:text-slate-200">{currentPlayer.name}</strong> at Square{' '}
          <strong className="text-emerald-500">{currentPlayer.position}</strong>
        </div>
      )}
    </div>
  );
}
