import React, { useEffect, useState } from 'react';
import { COLOR_META } from '@shared/ludoEngine';

const PIP_LAYOUTS = {
  1: [4],
  2: [0, 8],
  3: [0, 4, 8],
  4: [0, 2, 6, 8],
  5: [0, 2, 4, 6, 8],
  6: [0, 2, 3, 5, 6, 8],
};

export default function Dice3D({
  value,
  rolling = false,
  canRoll = false,
  color = 'red',
  onRoll,
  size = 'md',
}) {
  const [displayFace, setDisplayFace] = useState(value || 6);

  useEffect(() => {
    if (!rolling) {
      if (value) setDisplayFace(value);
      return;
    }
    const interval = setInterval(() => {
      setDisplayFace(Math.floor(Math.random() * 6) + 1);
    }, 75);
    return () => clearInterval(interval);
  }, [rolling, value]);

  const meta = COLOR_META[color] || COLOR_META.red;
  const pips = PIP_LAYOUTS[displayFace] || PIP_LAYOUTS[6];
  const dims = size === 'lg' ? 'w-20 h-20' : 'w-16 h-16';
  const pipSize = size === 'lg' ? 'w-3.5 h-3.5' : 'w-2.5 h-2.5';

  return (
    <button
      type="button"
      disabled={!canRoll || rolling}
      onClick={() => canRoll && !rolling && onRoll?.()}
      className={`relative group select-none focus:outline-none ${
        canRoll && !rolling ? 'cursor-pointer' : 'cursor-default'
      }`}
      aria-label="Roll Dice"
    >
      {/* Active glow halo */}
      {canRoll && !rolling && (
        <span
          className="absolute -inset-2 rounded-3xl opacity-65 blur-md animate-pulse transition"
          style={{ backgroundColor: meta.hex }}
        />
      )}

      {/* 3D Dice Cube */}
      <div
        className={`relative ${dims} rounded-2xl p-2.5 grid grid-cols-3 grid-rows-3 place-items-center transition-all duration-200 ${
          rolling ? 'animate-dice-roll' : canRoll ? 'group-hover:-translate-y-1 group-active:scale-95' : ''
        }`}
        style={{
          background: 'linear-gradient(145deg, #ffffff 0%, #e2e8f0 100%)',
          boxShadow: canRoll
            ? `0 10px 25px -5px ${meta.hex}66, inset 0 -4px 6px rgba(15,23,42,0.18), inset 0 3px 5px rgba(255,255,255,0.95)`
            : '0 8px 18px -4px rgba(15,23,42,0.35), inset 0 -4px 6px rgba(15,23,42,0.15), inset 0 3px 5px rgba(255,255,255,0.9)',
          border: `2.5px solid ${canRoll ? meta.hex : '#cbd5e1'}`,
        }}
      >
        {Array.from({ length: 9 }).map((_, idx) => {
          const active = pips.includes(idx);
          return (
            <span
              key={idx}
              className={`${pipSize} rounded-full transition-all duration-100 ${
                active ? 'scale-100 opacity-100' : 'scale-0 opacity-0'
              }`}
              style={{
                backgroundColor: displayFace === 6 || displayFace === 1 ? meta.dark : '#0f172a',
                boxShadow: active ? 'inset 0 2px 3px rgba(0,0,0,0.45)' : 'none',
              }}
            />
          );
        })}
      </div>
    </button>
  );
}
