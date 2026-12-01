import React, { useEffect } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, RotateCcw, Home, History, Crown } from 'lucide-react';
import { COLOR_META } from '@shared/ludoEngine';
import AvatarBadge from '../components/AvatarBadge';
import { soundManager } from '../utils/soundManager';

export default function ResultScreen({
  finishedState,
  isOnline,
  onPlayAgain,
  onReturnLobby,
  navigate,
}) {
  useEffect(() => {
    confetti({
      particleCount: 110,
      spread: 75,
      origin: { y: 0.6 },
    });
  }, []);

  if (!finishedState) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <p className="text-slate-500">No match result available.</p>
        <button
          onClick={() => navigate('home')}
          className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold cursor-pointer"
        >
          Go Home
        </button>
      </div>
    );
  }

  const rankings = finishedState.rankings || [];
  const winner = rankings[0];
  const winnerMeta = COLOR_META[winner?.color || 'red'];

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 sm:py-12 space-y-6">
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-10 text-center space-y-6">
        <div className="relative inline-flex">
          <div className="w-20 h-20 rounded-3xl bg-gradient-to-br from-amber-300 via-amber-500 to-orange-600 flex items-center justify-center shadow-xl shadow-amber-500/30 animate-float-slow">
            <Trophy className="w-10 h-10 text-slate-950" />
          </div>
          <Crown className="w-7 h-7 text-amber-400 absolute -top-3 -right-3 rotate-12" />
        </div>

        <div className="space-y-1.5">
          <div className="text-xs font-extrabold uppercase tracking-widest text-amber-500">
            Match Complete
          </div>
          <h1 className="font-display text-3xl sm:text-4xl font-black text-slate-900 dark:text-white">
            {winner?.name} Wins!
          </h1>
          <p className="text-sm font-semibold" style={{ color: winnerMeta.hex }}>
            Champion in {winnerMeta.name} • {winner?.stats?.captures || 0} Captures • {winner?.stats?.sixes || 0} Sixes
          </p>
        </div>

        {/* Rankings Table */}
        <div className="space-y-2.5 text-left">
          {rankings.map((r) => {
            const meta = COLOR_META[r.color];
            return (
              <div
                key={r.id}
                className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border ${
                  r.rank === 1
                    ? 'bg-amber-500/10 border-amber-500/40'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center font-display font-black text-sm ${
                      r.rank === 1
                        ? 'bg-amber-400 text-slate-950'
                        : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    #{r.rank}
                  </span>
                  <AvatarBadge avatarId={r.avatar} size="sm" />
                  <div className="min-w-0">
                    <div className="font-display font-bold text-slate-900 dark:text-white truncate">
                      {r.name}
                    </div>
                    <div className="text-xs font-semibold" style={{ color: meta.hex }}>
                      {meta.name} • {r.tokensHome}/4 Home
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-3 text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">
                  <span>⚔️ {r.stats?.captures || 0}</span>
                  <span>🎲 {r.stats?.sixes || 0}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Actions */}
        <div className="flex flex-wrap gap-3 pt-2">
          {isOnline ? (
            <button
              onClick={() => {
                soundManager.playClick();
                onReturnLobby?.();
              }}
              className="flex-1 min-w-[160px] py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-sm shadow-lg hover:brightness-105 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Rematch in Lobby
            </button>
          ) : (
            <button
              onClick={() => {
                soundManager.playClick();
                onPlayAgain?.();
              }}
              className="flex-1 min-w-[160px] py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-sm shadow-lg hover:brightness-105 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" /> Play Again
            </button>
          )}

          <button
            onClick={() => {
              soundManager.playClick();
              navigate('history');
            }}
            className="px-5 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <History className="w-4 h-4" /> History
          </button>

          <button
            onClick={() => {
              soundManager.playClick();
              navigate('home');
            }}
            className="px-5 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" /> Home
          </button>
        </div>
      </div>
    </div>
  );
}
