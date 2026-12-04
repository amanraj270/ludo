import React, { useEffect, useState } from 'react';
import confetti from 'canvas-confetti';
import { Trophy, RotateCcw, Home, Users, Crown, AlertCircle } from 'lucide-react';
import { COLOR_META } from '@shared/snakeLaddersEngine';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import AvatarBadge from '../components/AvatarBadge';
import { soundManager } from '../utils/soundManager';

export default function SnakeLaddersResultScreen({
  finishedState,
  isOnline,
  onPlayAgainLocal,
  onPlayAgainOnline,
  onReturnLobbyOnline,
  onGoHome,
}) {
  const { activePlayer } = useAuth();
  const { room } = useSocket();
  const [busy, setBusy] = useState(false);
  const [errMsg, setErrMsg] = useState('');

  useEffect(() => {
    confetti({
      particleCount: 120,
      spread: 80,
      origin: { y: 0.58 },
    });
  }, []);

  if (!finishedState) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <p className="text-slate-500">No match result available.</p>
        <button
          onClick={onGoHome}
          className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold cursor-pointer"
        >
          Go Home
        </button>
      </div>
    );
  }

  const rankings = finishedState.rankings || [];
  const winner = rankings[0];
  const winnerMeta = COLOR_META[winner?.color || 'red'];
  const isHost = isOnline && room?.hostId === activePlayer.id;

  const handleOnlinePlayAgain = async () => {
    setErrMsg('');
    setBusy(true);
    soundManager.playClick();
    try {
      await onPlayAgainOnline?.(isHost);
    } catch (err) {
      setErrMsg(err.message || 'Could not start next round');
    } finally {
      setBusy(false);
    }
  };

  const handleOnlineLobby = async () => {
    setErrMsg('');
    setBusy(true);
    soundManager.playClick();
    try {
      await onReturnLobbyOnline?.();
    } catch (err) {
      setErrMsg(err.message || 'Could not return to lobby');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-8 sm:py-12 space-y-6">
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-10 text-center space-y-6">
        {/* Winner Avatar + Crown Celebration */}
        <div className="flex flex-col items-center space-y-3">
          <div className="relative inline-flex">
            <div className="p-1.5 rounded-full bg-gradient-to-br from-amber-300 via-amber-500 to-orange-500 shadow-xl shadow-amber-500/30 animate-float-slow">
              <AvatarBadge avatarId={winner?.avatar || 'crown'} size="xl" />
            </div>
            <Crown className="w-8 h-8 text-amber-400 absolute -top-4 -right-2 rotate-12 drop-shadow" />
          </div>

          <div className="space-y-1">
            <div className="text-xs font-extrabold uppercase tracking-widest text-emerald-500">
              Square 100 Reached • Winner
            </div>
            <h1 className="font-display text-3xl sm:text-4xl font-black text-slate-900 dark:text-white">
              {winner?.name} Wins!
            </h1>
            <p className="text-sm font-semibold" style={{ color: winnerMeta.hex }}>
              {winnerMeta.name} • 🪜 {winner?.stats?.laddersClimbed || 0} Ladders • 🐍 {winner?.stats?.snakesBitten || 0} Snakes • 🎲 {winner?.stats?.rolls || 0} Rolls
            </p>
          </div>
        </div>

        {errMsg && (
          <div className="flex items-center justify-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-bold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{errMsg}</span>
          </div>
        )}

        {/* Final Rankings Table */}
        <div className="space-y-2.5 text-left">
          <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400 px-1">
            Final Player Rankings
          </div>
          {rankings.map((r) => {
            const meta = COLOR_META[r.color] || COLOR_META.red;
            return (
              <div
                key={r.id}
                className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border ${
                  r.rank === 1
                    ? 'bg-emerald-500/10 border-emerald-500/40'
                    : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <span
                    className={`w-8 h-8 rounded-xl flex items-center justify-center font-display font-black text-sm shrink-0 ${
                      r.rank === 1
                        ? 'bg-emerald-400 text-slate-950'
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
                      {meta.name} • Square {r.position}/100
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2.5 text-xs font-bold text-slate-500 dark:text-slate-400 shrink-0">
                  <span>🪜 {r.stats?.laddersClimbed || 0}</span>
                  <span>🐍 {r.stats?.snakesBitten || 0}</span>
                  <span>🎲 {r.stats?.sixes || 0}</span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Winning Screen Actions: Play Again, Return to Lobby, Home */}
        <div className="flex flex-wrap gap-3 pt-2">
          {isOnline ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={handleOnlinePlayAgain}
                data-testid="sl-result-play-again-btn"
                className="flex-1 min-w-[150px] py-3.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 font-extrabold text-sm shadow-lg hover:brightness-105 disabled:opacity-60 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>{isHost ? 'Play Again' : 'Rematch / Lobby'}</span>
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={handleOnlineLobby}
                data-testid="sl-result-lobby-btn"
                className="flex-1 min-w-[150px] py-3.5 px-4 rounded-2xl bg-amber-500/15 text-amber-600 dark:text-amber-300 border border-amber-500/30 font-extrabold text-sm hover:bg-amber-500/25 disabled:opacity-60 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Users className="w-4 h-4" />
                <span>Return to Lobby</span>
              </button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => {
                  soundManager.playClick();
                  onPlayAgainLocal?.();
                }}
                data-testid="sl-result-play-again-btn"
                className="flex-1 min-w-[150px] py-3.5 px-4 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 font-extrabold text-sm shadow-lg hover:brightness-105 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Play Again</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  soundManager.playClick();
                  onReturnLobbyOnline?.();
                }}
                data-testid="sl-result-lobby-btn"
                className="flex-1 min-w-[150px] py-3.5 px-4 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <Users className="w-4 h-4" />
                <span>Return to Lobby</span>
              </button>
            </>
          )}

          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              onGoHome?.();
            }}
            data-testid="sl-result-home-btn"
            className="px-5 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 font-bold text-sm hover:bg-slate-200 dark:hover:bg-slate-700 transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Home className="w-4 h-4" />
            <span>Home</span>
          </button>
        </div>
      </div>
    </div>
  );
}
