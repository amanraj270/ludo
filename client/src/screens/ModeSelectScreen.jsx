import React, { useState, useEffect } from 'react';
import { Bot, Users, Globe, Play, PlusCircle, KeyRound, Check } from 'lucide-react';
import { COLORS, COLOR_META, getDefaultColorsForCount } from '@shared/ludoEngine';
import { useAuth } from '../context/AuthContext';
import { soundManager } from '../utils/soundManager';

export default function ModeSelectScreen({ initialTab = 'single', navigate, onStartLocalGame }) {
  const { activePlayer } = useAuth();
  const [tab, setTab] = useState(initialTab);

  // Single player state
  const [aiCount, setAiCount] = useState(3);
  const [difficulty, setDifficulty] = useState('medium');
  const [humanColor, setHumanColor] = useState('red');

  // Local multiplayer state
  const [localCount, setLocalCount] = useState(2);
  const [localPlayers, setLocalPlayers] = useState(() => [
    { name: activePlayer.displayName || 'Player 1', color: 'red' },
    { name: 'Player 2', color: 'yellow' },
    { name: 'Player 3', color: 'green' },
    { name: 'Player 4', color: 'blue' },
  ]);

  useEffect(() => {
    if (initialTab) setTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    const defaults = getDefaultColorsForCount(localCount);
    setLocalPlayers((prev) =>
      prev.map((p, i) => ({
        ...p,
        color: defaults[i] || COLORS[i],
      }))
    );
  }, [localCount]);

  const startSinglePlayer = () => {
    soundManager.playClick();
    const total = aiCount + 1;
    const baseColors = getDefaultColorsForCount(total);
    // Ensure humanColor is used, then fill remaining colors
    const remainingColors = COLORS.filter((c) => c !== humanColor);
    const botColors = baseColors.filter((c) => c !== humanColor);
    while (botColors.length < aiCount) {
      const next = remainingColors.find((c) => !botColors.includes(c));
      if (next) botColors.push(next);
      else break;
    }

    const players = [
      {
        id: activePlayer.id,
        name: activePlayer.displayName,
        color: humanColor,
        isAI: false,
        avatar: activePlayer.avatar,
      },
      ...botColors.slice(0, aiCount).map((color, idx) => ({
        id: `ai-${idx + 1}`,
        name: `${COLOR_META[color].name} Bot`,
        color,
        isAI: true,
        aiDifficulty: difficulty,
        avatar: 'robot',
      })),
    ];

    onStartLocalGame({ mode: 'single', players });
  };

  const startLocalMultiplayer = () => {
    soundManager.playClick();
    const chosen = localPlayers.slice(0, localCount);
    const uniqueColors = new Set(chosen.map((p) => p.color));
    // Guarantee distinct colors
    let fallbackPool = COLORS.filter((c) => !uniqueColors.has(c));
    const seen = new Set();
    const players = chosen.map((p, idx) => {
      let color = p.color;
      if (seen.has(color)) {
        color = fallbackPool.shift() || COLORS[idx];
      }
      seen.add(color);
      return {
        id: idx === 0 ? activePlayer.id : `local-${idx + 1}`,
        name: p.name.trim() || `Player ${idx + 1}`,
        color,
        isAI: false,
        avatar: idx === 0 ? activePlayer.avatar : ['rocket', 'dragon', 'fox', 'star'][idx % 4],
      };
    });

    onStartLocalGame({ mode: 'local', players });
  };

  return (
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="text-center space-y-2">
        <h1 className="font-display text-3xl sm:text-4xl font-black text-slate-900 dark:text-white">
          Select Game Mode
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Play solo against AI, pass-and-play locally, or battle friends online.
        </p>
      </div>

      {/* Mode Tabs */}
      <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'single', label: 'Single Player', icon: Bot },
          { id: 'local', label: 'Local Pass & Play', icon: Users },
          { id: 'online', label: 'Online Multiplayer', icon: Globe },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              onClick={() => {
                soundManager.playClick();
                setTab(item.id);
              }}
              className={`flex items-center justify-center gap-2 py-3 px-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                active
                  ? 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-md'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* SINGLE PLAYER CONFIG */}
      {tab === 'single' && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xl space-y-6">
          <div className="grid sm:grid-cols-2 gap-6">
            {/* Opponents */}
            <div className="space-y-2.5">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                AI Opponents
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {[1, 2, 3].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      soundManager.playClick();
                      setAiCount(n);
                    }}
                    className={`py-3 rounded-2xl border font-bold text-sm transition cursor-pointer ${
                      aiCount === n
                        ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {n} {n === 1 ? 'Bot' : 'Bots'}
                  </button>
                ))}
              </div>
            </div>

            {/* Difficulty */}
            <div className="space-y-2.5">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                AI Difficulty
              </label>
              <div className="grid grid-cols-3 gap-2.5">
                {[
                  { id: 'easy', label: 'Easy' },
                  { id: 'medium', label: 'Medium' },
                  { id: 'hard', label: 'Hard' },
                ].map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => {
                      soundManager.playClick();
                      setDifficulty(d.id);
                    }}
                    className={`py-3 rounded-2xl border font-bold text-sm transition cursor-pointer ${
                      difficulty === d.id
                        ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Your Color */}
          <div className="space-y-2.5">
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Your Token Color
            </label>
            <div className="grid grid-cols-4 gap-3">
              {COLORS.map((c) => {
                const meta = COLOR_META[c];
                const selected = humanColor === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => {
                      soundManager.playClick();
                      setHumanColor(c);
                    }}
                    className={`flex items-center justify-center gap-2 py-3 rounded-2xl border-2 font-bold text-sm transition cursor-pointer ${
                      selected
                        ? 'border-slate-900 dark:border-white scale-[1.02] shadow-md'
                        : 'border-transparent opacity-75 hover:opacity-100'
                    }`}
                    style={{ backgroundColor: `${meta.hex}22`, color: meta.hex }}
                  >
                    <span className="w-4 h-4 rounded-full" style={{ backgroundColor: meta.hex }} />
                    <span>{meta.name}</span>
                  </button>
                );
              })}
            </div>
          </div>

          <button
            onClick={startSinglePlayer}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-base shadow-xl shadow-orange-500/25 hover:brightness-105 active:scale-[0.99] transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Start Solo Match ({aiCount + 1} Players)</span>
          </button>
        </div>
      )}

      {/* LOCAL MULTIPLAYER CONFIG */}
      {tab === 'local' && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xl space-y-6">
          <div className="space-y-2.5">
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Number of Players on This Device
            </label>
            <div className="grid grid-cols-3 gap-3">
              {[2, 3, 4].map((n) => (
                <button
                  key={n}
                  type="button"
                  onClick={() => {
                    soundManager.playClick();
                    setLocalCount(n);
                  }}
                  className={`py-3 rounded-2xl border font-bold text-sm transition cursor-pointer ${
                    localCount === n
                      ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                      : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                  }`}
                >
                  {n} Players
                </button>
              ))}
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            {localPlayers.slice(0, localCount).map((p, idx) => (
              <div
                key={idx}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 space-y-3"
              >
                <div className="flex items-center justify-between">
                  <span className="text-xs font-extrabold uppercase text-slate-500 dark:text-slate-400">
                    Seat {idx + 1}
                  </span>
                  <div className="flex items-center gap-1.5">
                    {COLORS.map((c) => {
                      const active = p.color === c;
                      return (
                        <button
                          key={c}
                          type="button"
                          onClick={() => {
                            setLocalPlayers((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, color: c } : item))
                            );
                          }}
                          className={`w-6 h-6 rounded-full flex items-center justify-center transition cursor-pointer ${
                            active ? 'ring-2 ring-offset-2 ring-slate-900 dark:ring-white scale-110' : 'opacity-50 hover:opacity-100'
                          }`}
                          style={{ backgroundColor: COLOR_META[c].hex }}
                          title={COLOR_META[c].name}
                        >
                          {active && <Check className="w-3.5 h-3.5 text-white" />}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <input
                  type="text"
                  maxLength={20}
                  value={p.name}
                  onChange={(e) => {
                    const val = e.target.value;
                    setLocalPlayers((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, name: val } : item))
                    );
                  }}
                  placeholder={`Player ${idx + 1}`}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
                />
              </div>
            ))}
          </div>

          <button
            onClick={startLocalMultiplayer}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 font-extrabold text-base shadow-xl shadow-emerald-500/25 hover:brightness-105 transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Start Pass & Play Match</span>
          </button>
        </div>
      )}

      {/* ONLINE MULTIPLAYER OPTIONS */}
      {tab === 'online' && (
        <div className="grid sm:grid-cols-2 gap-5">
          <button
            onClick={() => {
              soundManager.playClick();
              navigate('create-room');
            }}
            className="text-left rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 shadow-lg hover:shadow-2xl hover:border-sky-500/50 transition-all group cursor-pointer"
          >
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-sky-400 to-indigo-600 text-white flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
              <PlusCircle className="w-6 h-6" />
            </div>
            <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white mb-2">
              Create Online Room
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Host a private or public match for 2–4 players, customize turn timers, and share your invite link.
            </p>
          </button>

          <button
            onClick={() => {
              soundManager.playClick();
              navigate('join-room');
            }}
            className="text-left rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 shadow-lg hover:shadow-2xl hover:border-amber-500/50 transition-all group cursor-pointer"
          >
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
              <KeyRound className="w-6 h-6" />
            </div>
            <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white mb-2">
              Join Room with Code
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Enter a 6-character room code from a friend or browse open public rooms ready to play.
            </p>
          </button>
        </div>
      )}
    </div>
  );
}
