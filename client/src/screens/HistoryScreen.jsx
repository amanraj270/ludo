import React, { useEffect, useState } from 'react';
import { Trophy, Swords, Dices, Flame, RefreshCw, Clock } from 'lucide-react';
import { COLOR_META } from '@shared/ludoEngine';
import { useAuth } from '../context/AuthContext';
import { apiRequest } from '../utils/api';
import { soundManager } from '../utils/soundManager';

export default function HistoryScreen({ navigate }) {
  const { activePlayer, isAuthenticated } = useAuth();
  const [history, setHistory] = useState([]);
  const [filter, setFilter] = useState('all'); // 'all' | 'single' | 'local' | 'online'
  const [loading, setLoading] = useState(true);

  const fetchHistory = async () => {
    setLoading(true);
    try {
      const query = isAuthenticated ? `?userId=${encodeURIComponent(activePlayer.id)}` : '';
      const data = await apiRequest(`/api/history${query}`);
      setHistory(data.history || []);
    } catch {
      setHistory([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchHistory();
  }, [activePlayer.id]);

  const filtered = history.filter((m) => (filter === 'all' ? true : m.mode === filter));
  const winRate =
    activePlayer.gamesPlayed > 0
      ? Math.round((activePlayer.wins / activePlayer.gamesPlayed) * 100)
      : 0;

  return (
    <div className="max-w-5xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl font-black text-slate-900 dark:text-white">
            Game History & Stats
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Track your victories, captures, sixes rolled, and recent match results.
          </p>
        </div>

        <button
          onClick={() => {
            soundManager.playClick();
            fetchHistory();
          }}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-200/80 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-300 dark:hover:bg-slate-700 transition cursor-pointer"
        >
          <RefreshCw className="w-3.5 h-3.5" /> Refresh
        </button>
      </div>

      {/* Stat Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { icon: Trophy, label: 'Wins / Matches', val: `${activePlayer.wins || 0} / ${activePlayer.gamesPlayed || 0}`, sub: `${winRate}% Win Rate`, color: 'text-amber-500' },
          { icon: Swords, label: 'Total Captures', val: activePlayer.captures || 0, sub: 'Rival tokens sent home', color: 'text-rose-500' },
          { icon: Dices, label: 'Sixes Rolled', val: activePlayer.sixesRolled || 0, sub: 'Lucky bonus rolls', color: 'text-sky-500' },
          { icon: Flame, label: 'Best Win Streak', val: activePlayer.bestStreak || 0, sub: `Current: ${activePlayer.winStreak || 0}`, color: 'text-emerald-500' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm"
            >
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{card.label}</span>
                <Icon className={`w-5 h-5 ${card.color}`} />
              </div>
              <div className="font-display text-2xl font-black text-slate-900 dark:text-white">
                {card.val}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">{card.sub}</div>
            </div>
          );
        })}
      </div>

      {/* Match History List */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xl space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
            Recent Matches
          </h2>
          <div className="flex items-center gap-1.5 bg-slate-100 dark:bg-slate-800 p-1 rounded-xl">
            {['all', 'single', 'local', 'online'].map((f) => (
              <button
                key={f}
                onClick={() => {
                  soundManager.playClick();
                  setFilter(f);
                }}
                className={`px-3 py-1 rounded-lg text-xs font-bold capitalize transition cursor-pointer ${
                  filter === f
                    ? 'bg-white dark:bg-slate-900 text-amber-500 shadow-sm'
                    : 'text-slate-500 dark:text-slate-400'
                }`}
              >
                {f}
              </button>
            ))}
          </div>
        </div>

        {loading ? (
          <div className="py-12 text-center text-sm text-slate-400">Loading match history...</div>
        ) : filtered.length === 0 ? (
          <div className="py-12 text-center space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No recorded matches found for this filter yet.
            </p>
            <button
              onClick={() => navigate('modes')}
              className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold text-xs cursor-pointer"
            >
              Play a Match
            </button>
          </div>
        ) : (
          <div className="space-y-3">
            {filtered.map((m) => {
              const winnerMeta = COLOR_META[m.winnerColor || 'red'];
              return (
                <div
                  key={m.id}
                  className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <span
                        className={`px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase ${
                          m.gameType === 'snake_ladders'
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
                        }`}
                      >
                        {m.gameType === 'snake_ladders' ? 'Snake & Ladders' : 'Ludo'}
                      </span>
                      <span className="px-2 py-0.5 rounded-md text-[10px] font-extrabold uppercase bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200">
                        {m.mode}
                      </span>
                      {m.roomCode && (
                        <span className="font-mono text-xs font-bold text-sky-500">#{m.roomCode}</span>
                      )}
                      <span className="text-xs text-slate-400 flex items-center gap-1">
                        <Clock className="w-3 h-3" /> {Math.max(1, Math.round((m.durationSeconds || 0) / 60))}m
                      </span>
                    </div>
                    <div className="font-display font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <Trophy className="w-4 h-4 text-amber-500" />
                      <span>Winner:</span>
                      <span style={{ color: winnerMeta.hex }}>{m.winnerName || 'Unknown'}</span>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {m.rankings?.map((r) => (
                      <span
                        key={r.id}
                        className="px-2.5 py-1 rounded-xl text-xs font-semibold bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 flex items-center gap-1.5"
                      >
                        <span
                          className="w-2 h-2 rounded-full"
                          style={{ backgroundColor: COLOR_META[r.color]?.hex || '#94a3b8' }}
                        />
                        <span className="text-slate-700 dark:text-slate-200">
                          #{r.rank} {r.name}
                        </span>
                      </span>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
