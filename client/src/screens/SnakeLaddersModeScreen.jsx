import React, { useState, useEffect } from 'react';
import {
  Users,
  Globe,
  Shuffle,
  Play,
  PlusCircle,
  KeyRound,
  Check,
  ArrowLeft,
  Home,
  RefreshCw,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import { COLORS, COLOR_META, getDefaultColorsForCount } from '@shared/snakeLaddersEngine';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { soundManager } from '../utils/soundManager';

export default function SnakeLaddersModeScreen({
  initialTab = 'online',
  navigate,
  onBack,
  onStartLocalGame,
}) {
  const { activePlayer } = useAuth();
  const { connected, publicRooms, refreshPublicRooms, findRandomRoom, joinRoom } = useSocket();
  const [tab, setTab] = useState(initialTab);

  // Random players matchmaking state
  const [randomCount, setRandomCount] = useState(2);
  const [searching, setSearching] = useState(false);
  const [randomErr, setRandomErr] = useState('');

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
    refreshPublicRooms('snake_ladders');
  }, [refreshPublicRooms]);

  useEffect(() => {
    const defaults = getDefaultColorsForCount(localCount);
    setLocalPlayers((prev) =>
      prev.map((p, i) => ({
        ...p,
        color: defaults[i] || COLORS[i],
      }))
    );
  }, [localCount]);

  const slPublicRooms = publicRooms.filter((r) => r.gameType === 'snake_ladders');

  const handleFindRandomMatch = async () => {
    setRandomErr('');
    setSearching(true);
    soundManager.playClick();
    try {
      const res = await findRandomRoom({
        gameType: 'snake_ladders',
        maxPlayers: randomCount,
        turnTimerSeconds: 25,
      });
      if (res.room?.status === 'PLAYING') {
        navigate('sl-board');
      } else {
        navigate('sl-lobby');
      }
    } catch (err) {
      setRandomErr(err.message || 'Could not start matchmaking.');
    } finally {
      setSearching(false);
    }
  };

  const handleJoinPublicRoom = async (code) => {
    setRandomErr('');
    setSearching(true);
    soundManager.playClick();
    try {
      const res = await joinRoom(code, 'snake_ladders');
      if (res.room?.status === 'PLAYING') {
        navigate('sl-board');
      } else {
        navigate('sl-lobby');
      }
    } catch (err) {
      setRandomErr(err.message || 'Unable to join room.');
    } finally {
      setSearching(false);
    }
  };

  const startLocalMultiplayer = () => {
    soundManager.playClick();
    const chosen = localPlayers.slice(0, localCount);
    const uniqueColors = new Set(chosen.map((p) => p.color));
    const fallbackPool = COLORS.filter((c) => !uniqueColors.has(c));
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
    <div className="max-w-4xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Top Navigation */}
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            soundManager.playClick();
            if (onBack) onBack();
            else navigate('home');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-emerald-500/40 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back</span>
        </button>

        <button
          type="button"
          onClick={() => {
            soundManager.playClick();
            navigate('home');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-500/10 hover:bg-emerald-500/20 border border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-xs sm:text-sm font-bold transition cursor-pointer"
        >
          <Home className="w-4 h-4" />
          <span>Home</span>
        </button>
      </div>

      {/* Header */}
      <div className="text-center space-y-2">
        <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-extrabold uppercase tracking-wide">
          <span>🐍🪜</span>
          <span>Snake and Ladders Lobby</span>
        </div>
        <h1 className="font-display text-3xl sm:text-4xl font-black text-slate-900 dark:text-white">
          Snake and Ladders
        </h1>
        <p className="text-sm text-slate-500 dark:text-slate-400">
          Play with friends using private codes, match with random players online, or pass-and-play locally.
        </p>
      </div>

      {/* 3 Mode Tabs */}
      <div className="grid grid-cols-3 gap-2 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'online', label: 'Play with Friends', icon: Globe },
          { id: 'random', label: 'Random Players', icon: Shuffle },
          { id: 'local', label: 'Local Multiplayer', icon: Users },
        ].map((item) => {
          const Icon = item.icon;
          const active = tab === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                soundManager.playClick();
                setTab(item.id);
              }}
              data-testid={`sl-tab-${item.id}`}
              className={`flex items-center justify-center gap-1.5 sm:gap-2 py-3 px-2 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
                active
                  ? 'bg-white dark:bg-slate-800 text-emerald-600 dark:text-emerald-400 shadow-md'
                  : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span className="truncate">{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* A. PLAY WITH FRIENDS (CREATE / JOIN ROOM) */}
      {tab === 'online' && (
        <div className="grid sm:grid-cols-2 gap-5">
          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              navigate('create-room', { gameType: 'snake_ladders' });
            }}
            data-testid="sl-create-room-btn"
            className="text-left rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 shadow-lg hover:shadow-2xl hover:border-emerald-500/50 transition-all group cursor-pointer"
          >
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-emerald-400 to-teal-600 text-white flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
              <PlusCircle className="w-6 h-6" />
            </div>
            <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white mb-2">
              Create Room
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Create a private or public Snake and Ladders room for 2–4 players, copy the room code, and share an invite link.
            </p>
          </button>

          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              navigate('join-room', { gameType: 'snake_ladders' });
            }}
            data-testid="sl-join-room-btn"
            className="text-left rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-7 shadow-lg hover:shadow-2xl hover:border-amber-500/50 transition-all group cursor-pointer"
          >
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center mb-4 group-hover:scale-110 transition-transform">
              <KeyRound className="w-6 h-6" />
            </div>
            <h3 className="font-display text-xl font-extrabold text-slate-900 dark:text-white mb-2">
              Join Room with Code
            </h3>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Enter your friend&apos;s room code from another phone or laptop, or browse public rooms ready to start.
            </p>
          </button>
        </div>
      )}

      {/* C. PLAY WITH RANDOM PLAYERS */}
      {tab === 'random' && (
        <div className="space-y-5">
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 sm:p-8 shadow-xl space-y-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-xl sm:text-2xl font-black text-slate-900 dark:text-white">
                  Quick Matchmaking
                </h2>
                <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-1">
                  Automatically join an open public room or open a waiting seat until enough players arrive.
                </p>
              </div>
              <span
                className={`px-2.5 py-1 rounded-full text-[11px] font-bold ${
                  connected ? 'bg-emerald-500/15 text-emerald-500' : 'bg-rose-500/15 text-rose-500'
                }`}
              >
                {connected ? 'Server Live' : 'Offline'}
              </span>
            </div>

            {randomErr && (
              <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
                <AlertCircle className="w-4 h-4 shrink-0" />
                <span>{randomErr}</span>
              </div>
            )}

            <div className="space-y-2">
              <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400">
                Match Size
              </label>
              <div className="grid grid-cols-3 gap-3">
                {[2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => {
                      soundManager.playClick();
                      setRandomCount(n);
                    }}
                    className={`py-3 rounded-2xl border font-bold text-sm transition cursor-pointer ${
                      randomCount === n
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                        : 'border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {n} Players
                  </button>
                ))}
              </div>
            </div>

            <button
              type="button"
              disabled={searching || !connected}
              onClick={handleFindRandomMatch}
              data-testid="sl-find-random-btn"
              className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-400 via-green-500 to-teal-500 text-slate-950 font-extrabold text-base shadow-xl shadow-emerald-500/25 hover:brightness-105 disabled:opacity-60 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              {searching ? (
                <>
                  <Loader2 className="w-5 h-5 animate-spin" />
                  <span>Finding Opponents...</span>
                </>
              ) : (
                <>
                  <Shuffle className="w-5 h-5" />
                  <span>Find Random Players ({randomCount}P Match)</span>
                </>
              )}
            </button>
          </div>

          {/* Open Public Snake & Ladders Rooms */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-lg p-6 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <Globe className="w-5 h-5 text-emerald-500" />
                <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                  Available Public Rooms ({slPublicRooms.length})
                </h3>
              </div>
              <button
                type="button"
                onClick={() => {
                  soundManager.playClick();
                  refreshPublicRooms('snake_ladders');
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" /> Refresh
              </button>
            </div>

            {slPublicRooms.length === 0 ? (
              <p className="text-center py-6 text-sm text-slate-500 dark:text-slate-400">
                No waiting rooms right now — click &ldquo;Find Random Players&rdquo; above to start matchmaking!
              </p>
            ) : (
              <div className="space-y-2.5">
                {slPublicRooms.map((r) => (
                  <div
                    key={r.code}
                    className="flex items-center justify-between gap-3 p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700"
                  >
                    <div className="min-w-0">
                      <div className="font-display font-bold text-slate-900 dark:text-white truncate">
                        {r.name}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2.5 mt-0.5">
                        <span>Host: {r.hostName}</span>
                        <span>•</span>
                        <span className="font-mono font-bold text-emerald-500">{r.code}</span>
                        <span>•</span>
                        <span>{r.playerCount}/{r.maxPlayers} joined</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleJoinPublicRoom(r.code)}
                      disabled={searching}
                      className="px-4 py-2 rounded-xl bg-emerald-500 hover:bg-emerald-400 text-slate-950 font-extrabold text-xs transition cursor-pointer shrink-0"
                    >
                      Join Now
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* B. LOCAL MULTIPLAYER (PASS & PLAY) */}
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
                    Player {idx + 1}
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
            type="button"
            onClick={startLocalMultiplayer}
            data-testid="sl-start-local-btn"
            className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 font-extrabold text-base shadow-xl shadow-emerald-500/25 hover:brightness-105 transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Play className="w-5 h-5 fill-current" />
            <span>Start Local Match ({localCount} Players)</span>
          </button>
        </div>
      )}
    </div>
  );
}
