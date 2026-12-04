import React, { useEffect, useState } from 'react';
import { KeyRound, RefreshCw, Globe, Users, ArrowLeft, AlertCircle } from 'lucide-react';
import { useSocket } from '../context/SocketContext';
import { soundManager } from '../utils/soundManager';

export default function JoinRoomScreen({ initialCode = '', gameType = 'ludo', navigate }) {
  const { joinRoom, publicRooms, refreshPublicRooms, connected } = useSocket();
  const isSL = gameType === 'snake_ladders';
  const [code, setCode] = useState(initialCode);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (initialCode) setCode(initialCode);
  }, [initialCode]);

  useEffect(() => {
    refreshPublicRooms(gameType);
  }, [refreshPublicRooms, gameType]);

  const filteredRooms = publicRooms.filter((r) => (r.gameType || 'ludo') === gameType);

  const handleJoin = async (targetCode) => {
    const clean = String(targetCode || code).trim().toUpperCase();
    if (!clean || clean.length < 4) {
      setError('Please enter a valid room code.');
      return;
    }
    setError('');
    setBusy(true);
    soundManager.playClick();
    try {
      const res = await joinRoom(clean, gameType);
      const roomIsSL = res.room?.gameType === 'snake_ladders' || isSL;
      if (res.room?.status === 'PLAYING') {
        navigate(roomIsSL ? 'sl-board' : 'board');
      } else {
        navigate(roomIsSL ? 'sl-lobby' : 'lobby');
      }
    } catch (err) {
      setError(err.message || 'Unable to join room');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      <button
        onClick={() => {
          soundManager.playClick();
          navigate(isSL ? 'sl-modes' : 'modes', { tab: 'online' });
        }}
        className="inline-flex items-center gap-1.5 text-sm font-bold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
      >
        <ArrowLeft className="w-4 h-4" /> Back to {isSL ? 'Snake & Ladders' : 'Modes'}
      </button>

      {/* Join by Code Card */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 sm:p-8 space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center">
            <KeyRound className="w-5 h-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-black text-slate-900 dark:text-white">
              Join Room Using Code
            </h1>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
              Enter your friend's private or public room code to join immediately.
            </p>
          </div>
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form
          onSubmit={(e) => {
            e.preventDefault();
            handleJoin(code);
          }}
          className="flex flex-col sm:flex-row gap-3"
        >
          <input
            type="text"
            maxLength={8}
            value={code}
            onChange={(e) => setCode(e.target.value.toUpperCase())}
            placeholder="ENTER CODE (E.G. K7M2P9)"
            className="flex-1 px-4 py-3.5 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 font-display font-extrabold tracking-widest text-center sm:text-left text-lg uppercase text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
          />
          <button
            type="submit"
            disabled={busy || !connected}
            className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-sm shadow-lg shadow-amber-500/20 hover:brightness-105 disabled:opacity-60 transition cursor-pointer"
          >
            {busy ? 'Joining...' : 'Join Match'}
          </button>
        </form>
      </div>

      {/* Live Public Rooms List */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-6 space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Globe className="w-5 h-5 text-emerald-500" />
            <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
              Open Public Rooms
            </h2>
          </div>
          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              refreshPublicRooms(gameType);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>

        {filteredRooms.length === 0 ? (
          <div className="text-center py-8 space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">
              No open public rooms right now. Create one and invite friends!
            </p>
            <button
              onClick={() => navigate('create-room', { gameType })}
              className="px-4 py-2 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 font-bold text-xs hover:bg-sky-500/25 transition cursor-pointer"
            >
              + Create Public Room
            </button>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredRooms.map((r) => (
              <div
                key={r.code}
                className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
              >
                <div className="min-w-0">
                  <div className="font-display font-bold text-slate-900 dark:text-white truncate">
                    {r.name}
                  </div>
                  <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-3 mt-0.5">
                    <span>Host: {r.hostName}</span>
                    <span>•</span>
                    <span className="font-mono font-bold text-amber-500">{r.code}</span>
                    <span>•</span>
                    <span>{r.turnTimerSeconds}s turn</span>
                  </div>
                </div>
                <div className="flex items-center gap-3 shrink-0">
                  <span className="inline-flex items-center gap-1 text-xs font-bold text-slate-600 dark:text-slate-300">
                    <Users className="w-3.5 h-3.5" /> {r.playerCount}/{r.maxPlayers}
                  </span>
                  <button
                    onClick={() => handleJoin(r.code)}
                    disabled={busy}
                    className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs transition cursor-pointer"
                  >
                    Join
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
