import React, { useState } from 'react';
import { Lock, Globe, Timer, Users, ArrowLeft, Sparkles, AlertCircle } from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import { soundManager } from '../utils/soundManager';

export default function CreateRoomScreen({ gameType = 'ludo', navigate }) {
  const { createRoom, connected } = useSocket();
  const { activePlayer } = useAuth();
  const isSL = gameType === 'snake_ladders';
  const [roomName, setRoomName] = useState(
    `${activePlayer.displayName}'s ${isSL ? 'Snake & Ladders' : 'Arena'}`
  );
  const [isPrivate, setIsPrivate] = useState(true);
  const [maxPlayers, setMaxPlayers] = useState(4);
  const [turnTimerSeconds, setTurnTimerSeconds] = useState(25);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleCreate = async (e) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    soundManager.playClick();
    try {
      await createRoom({ gameType, roomName, isPrivate, maxPlayers, turnTimerSeconds });
      navigate(isSL ? 'sl-lobby' : 'lobby');
    } catch (err) {
      setError(err.message || 'Could not create room');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-xl mx-auto px-4 py-8 space-y-6">
      <button
        onClick={() => {
          soundManager.playClick();
          navigate(isSL ? 'sl-modes' : 'modes', { tab: 'online' });
        }}
        className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to {isSL ? 'Snake & Ladders' : 'Modes'}
      </button>

      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8 space-y-6">
        <div>
          <span
            className={`inline-block mb-2 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold uppercase tracking-wide ${
              isSL
                ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
            }`}
          >
            {isSL ? '🐍🪜 Snake and Ladders' : '🎲 Ludo Royale'}
          </span>
          <h1 className="font-display text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
            Create Online Room
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-1">
            Configure your match settings and get a shareable room code & invite link.
          </p>
        </div>

        {!connected && (
          <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-amber-600 dark:text-amber-400 text-xs font-semibold">
            Connecting to multiplayer server... Ensure the Node server is running.
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleCreate} className="space-y-5">
          <div>
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Room Name
            </label>
            <input
              type="text"
              maxLength={32}
              required
              value={roomName}
              onChange={(e) => setRoomName(e.target.value)}
              placeholder="Friday Night Ludo"
              className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-sky-500"
            />
          </div>

          <div className="space-y-2">
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              Room Visibility
            </label>
            <div className="grid grid-cols-2 gap-3">
              <button
                type="button"
                onClick={() => setIsPrivate(true)}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                  isPrivate
                    ? 'border-sky-500 bg-sky-500/10 text-sky-600 dark:text-sky-400'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Lock className="w-4 h-4" /> Private Room
                </div>
                <div className="text-[11px] opacity-80 mt-0.5">Join via room code or invite link only</div>
              </button>

              <button
                type="button"
                onClick={() => setIsPrivate(false)}
                className={`p-3.5 rounded-2xl border text-left transition cursor-pointer ${
                  !isPrivate
                    ? 'border-emerald-500 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                    : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                }`}
              >
                <div className="flex items-center gap-2 font-bold text-sm">
                  <Globe className="w-4 h-4" /> Public Room
                </div>
                <div className="text-[11px] opacity-80 mt-0.5">Listed in public lobby for anyone to join</div>
              </button>
            </div>
          </div>

          <div className="grid sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Users className="w-3.5 h-3.5" /> Max Players
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => setMaxPlayers(n)}
                    className={`py-2.5 rounded-xl border font-bold text-sm transition cursor-pointer ${
                      maxPlayers === n
                        ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-400'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {n}P
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-2">
              <label className="flex items-center gap-1.5 text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                <Timer className="w-3.5 h-3.5" /> Turn Timer
              </label>
              <div className="grid grid-cols-3 gap-2">
                {[15, 25, 40].map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => setTurnTimerSeconds(sec)}
                    className={`py-2.5 rounded-xl border font-bold text-sm transition cursor-pointer ${
                      turnTimerSeconds === sec
                        ? 'border-sky-500 bg-sky-500/15 text-sky-600 dark:text-sky-400'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400'
                    }`}
                  >
                    {sec}s
                  </button>
                ))}
              </div>
            </div>
          </div>

          <button
            type="submit"
            disabled={busy || !connected}
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-sky-400 to-indigo-600 text-white font-extrabold text-base shadow-xl shadow-indigo-500/25 hover:brightness-105 disabled:opacity-60 transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-5 h-5" />
            <span>{busy ? 'Creating Room...' : 'Create Room & Enter Lobby'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
