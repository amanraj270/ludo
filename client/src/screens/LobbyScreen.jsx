import React, { useEffect, useState } from 'react';
import {
  Copy,
  Check,
  Share2,
  Crown,
  Bot,
  Play,
  LogOut,
  X,
  AlertCircle,
  Lock,
  Globe,
} from 'lucide-react';
import { COLORS, COLOR_META } from '@shared/ludoEngine';
import { useSocket } from '../context/SocketContext';
import { useAuth } from '../context/AuthContext';
import AvatarBadge from '../components/AvatarBadge';
import ChatPanel from '../components/ChatPanel';
import { soundManager } from '../utils/soundManager';

export default function LobbyScreen({ gameType = 'ludo', navigate }) {
  const {
    room,
    chatMessages,
    leaveRoom,
    switchColor,
    toggleReady,
    addBot,
    removePlayer,
    startMatch,
    sendChat,
    sendEmoji,
  } = useSocket();
  const { activePlayer } = useAuth();
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [error, setError] = useState('');
  const [botDiff, setBotDiff] = useState('medium');

  const resolvedGameType = room?.gameType || gameType;
  const isSL = resolvedGameType === 'snake_ladders';

  useEffect(() => {
    if (!room) {
      navigate(gameType === 'snake_ladders' ? 'sl-modes' : 'modes', { tab: 'online' });
      return;
    }
    if (room.status === 'PLAYING') {
      navigate(room.gameType === 'snake_ladders' ? 'sl-board' : 'board');
    }
  }, [room, gameType, navigate]);

  if (!room) return null;

  const isHost = room.hostId === activePlayer.id;
  const me = room.players.find((p) => p.id === activePlayer.id);
  const takenColors = new Set(room.players.map((p) => p.color));
  const inviteUrl = `${window.location.origin}/?room=${room.code}`;

  const copyCode = async () => {
    soundManager.playClick();
    await navigator.clipboard.writeText(room.code);
    setCopiedCode(true);
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const copyLink = async () => {
    soundManager.playClick();
    await navigator.clipboard.writeText(inviteUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 1800);
  };

  const shareInvite = async () => {
    soundManager.playClick();
    if (navigator.share) {
      try {
        await navigator.share({
          title: isSL ? 'Join my Snake and Ladders match!' : 'Join my Ludo Royale match!',
          text: `Use room code ${room.code} to join my ${isSL ? 'Snake and Ladders' : 'Ludo'} game.`,
          url: inviteUrl,
        });
        return;
      } catch {
        // fallback to clipboard
      }
    }
    copyLink();
  };

  const handleAction = async (fn) => {
    setError('');
    try {
      await fn();
    } catch (err) {
      setError(err.message || 'Action failed');
    }
  };

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Top Room Header */}
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-5 sm:p-6 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-extrabold ${
                isSL
                  ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                  : 'bg-amber-500/15 text-amber-600 dark:text-amber-400'
              }`}
            >
              {isSL ? '🐍🪜 Snake and Ladders' : '🎲 Ludo'}
            </span>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-sky-500/15 text-sky-600 dark:text-sky-400">
              {room.isPrivate ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
              {room.isPrivate ? 'Private' : 'Public'}
            </span>
            <span className="text-xs font-semibold text-slate-400">
              {room.players.length}/{room.maxPlayers} Players • {room.turnTimerSeconds}s Turn Timer
            </span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
            {room.name}
          </h1>
        </div>

        {/* Shareable Room Code & Invite Link */}
        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={copyCode}
            data-testid="lobby-copy-code-btn"
            className="flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-500 transition cursor-pointer"
          >
            <span className="text-xs font-bold text-slate-500 dark:text-slate-400">CODE:</span>
            <span className="font-mono font-black text-base tracking-widest text-amber-500">
              {room.code}
            </span>
            {copiedCode ? <Check className="w-4 h-4 text-emerald-500" /> : <Copy className="w-4 h-4 text-slate-400" />}
          </button>

          <button
            onClick={copyLink}
            data-testid="lobby-copy-link-btn"
            className="flex items-center gap-1.5 px-4 py-2.5 rounded-2xl bg-sky-500/15 text-sky-600 dark:text-sky-400 font-bold text-xs hover:bg-sky-500/25 transition cursor-pointer"
          >
            {copiedLink ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copiedLink ? 'Link Copied!' : 'Copy Invite Link'}</span>
          </button>

          <button
            onClick={shareInvite}
            data-testid="lobby-share-btn"
            className="p-2.5 rounded-2xl bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 transition cursor-pointer"
            title="Share invite"
          >
            <Share2 className="w-4 h-4" />
          </button>

          <button
            onClick={() => handleAction(async () => {
              await leaveRoom();
              navigate(isSL ? 'sl-modes' : 'modes', { tab: 'online' });
            })}
            data-testid="lobby-leave-btn"
            className="flex items-center gap-1.5 px-3.5 py-2.5 rounded-2xl bg-rose-500/10 text-rose-500 font-bold text-xs hover:bg-rose-500/20 transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Leave Room
          </button>
        </div>
      </div>

      {room.autoMatch && room.players.length < room.maxPlayers && (
        <div className="rounded-2xl bg-emerald-500/10 border border-emerald-500/30 p-4 flex flex-wrap items-center justify-between gap-3 text-xs sm:text-sm font-bold text-emerald-700 dark:text-emerald-300">
          <div className="flex items-center gap-2.5">
            <span className="w-3 h-3 rounded-full bg-emerald-500 animate-ping" />
            <span>
              Searching for opponents ({room.players.length}/{room.maxPlayers} joined) — match starts automatically when filled!
            </span>
          </div>
          {isHost && room.players.length >= 2 && (
            <span className="text-xs font-semibold text-emerald-600 dark:text-emerald-400">
              Or click Start below anytime
            </span>
          )}
        </div>
      )}

      {error && (
        <div className="flex items-center gap-2 p-3.5 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-bold">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Players List & Controls */}
        <div className="lg:col-span-7 space-y-5">
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-lg space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                Waiting Lobby ({room.players.length}/{room.maxPlayers})
              </h2>
              {isHost && room.players.length < room.maxPlayers && (
                <div className="flex items-center gap-2">
                  <select
                    value={botDiff}
                    onChange={(e) => setBotDiff(e.target.value)}
                    className="px-2.5 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="easy">Easy AI</option>
                    <option value="medium">Medium AI</option>
                    <option value="hard">Hard AI</option>
                  </select>
                  <button
                    onClick={() => handleAction(() => addBot(botDiff))}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 font-bold text-xs hover:bg-amber-500/25 transition cursor-pointer"
                  >
                    <Bot className="w-3.5 h-3.5" /> + Add AI
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-3">
              {room.players.map((p) => {
                const meta = COLOR_META[p.color];
                const isMe = p.id === activePlayer.id;
                const playerIsHost = p.id === room.hostId;
                return (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between gap-3 p-3.5 rounded-2xl border transition ${
                      isMe
                        ? 'bg-amber-500/5 border-amber-500/40'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-800'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <AvatarBadge avatarId={p.avatar} size="md" connected={p.connected} />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-display font-bold text-slate-900 dark:text-white truncate">
                            {p.name}
                          </span>
                          {isMe && (
                            <span className="text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300">
                              YOU
                            </span>
                          )}
                          {playerIsHost && (
                            <span className="inline-flex items-center gap-0.5 text-[10px] font-extrabold px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-600 dark:text-amber-400">
                              <Crown className="w-3 h-3" /> HOST
                            </span>
                          )}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 flex items-center gap-2 mt-0.5">
                          <span
                            className="inline-flex items-center gap-1 font-bold"
                            style={{ color: meta.hex }}
                          >
                            <span className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: meta.hex }} />
                            {meta.name}
                          </span>
                          <span>•</span>
                          <span>{p.connected ? 'Connected' : 'Disconnected'}</span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <span
                        className={`px-3 py-1 rounded-xl text-xs font-extrabold ${
                          p.ready || playerIsHost
                            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
                            : 'bg-slate-200 dark:bg-slate-700 text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {p.ready || playerIsHost ? 'Ready' : 'Waiting'}
                      </span>

                      {isHost && !playerIsHost && (
                        <button
                          onClick={() => handleAction(() => removePlayer(p.id))}
                          className="p-1.5 rounded-lg text-slate-400 hover:text-rose-500 hover:bg-rose-500/10 transition cursor-pointer"
                          title="Remove player"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Empty Slots */}
              {Array.from({ length: Math.max(0, room.maxPlayers - room.players.length) }).map((_, i) => (
                <div
                  key={`empty-${i}`}
                  className="flex items-center justify-center p-4 rounded-2xl border-2 border-dashed border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-400"
                >
                  Waiting for friend to join using code {room.code}...
                </div>
              ))}
            </div>

            {/* Color Switcher */}
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs font-bold text-slate-500 dark:text-slate-400">
                Choose Your Color:
              </span>
              <div className="flex items-center gap-2">
                {COLORS.map((c) => {
                  const isMine = me?.color === c;
                  const taken = takenColors.has(c) && !isMine;
                  return (
                    <button
                      key={c}
                      disabled={taken}
                      onClick={() => handleAction(() => switchColor(c))}
                      className={`w-9 h-9 rounded-xl flex items-center justify-center border-2 transition ${
                        isMine
                          ? 'border-slate-900 dark:border-white scale-110 shadow-md cursor-default'
                          : taken
                          ? 'opacity-25 cursor-not-allowed border-transparent'
                          : 'border-transparent hover:scale-105 cursor-pointer'
                      }`}
                      style={{ backgroundColor: COLOR_META[c].hex }}
                      title={taken ? `${COLOR_META[c].name} taken` : `Pick ${COLOR_META[c].name}`}
                    >
                      {isMine && <Check className="w-4 h-4 text-white" />}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Ready / Start Buttons */}
            <div className="pt-2">
              {isHost ? (
                <button
                  onClick={() => handleAction(startMatch)}
                  disabled={room.players.length < 2}
                  className="w-full py-4 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 font-extrabold text-base shadow-xl shadow-emerald-500/25 hover:brightness-105 disabled:opacity-50 transition flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Play className="w-5 h-5 fill-current" />
                  <span>
                    {room.players.length < 2
                      ? 'Need at least 2 players to start'
                      : 'Start Online Match'}
                  </span>
                </button>
              ) : (
                <button
                  onClick={() => handleAction(toggleReady)}
                  className={`w-full py-4 rounded-2xl font-extrabold text-base transition cursor-pointer ${
                    me?.ready
                      ? 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                      : 'bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 shadow-lg shadow-amber-500/25'
                  }`}
                >
                  {me?.ready ? 'Cancel Ready' : 'Mark as Ready'}
                </button>
              )}
            </div>
          </div>
        </div>

        {/* Lobby Chat */}
        <div className="lg:col-span-5">
          <ChatPanel
            messages={chatMessages}
            onSendChat={sendChat}
            onSendEmoji={sendEmoji}
            title="Lobby Chat"
          />
        </div>
      </div>
    </div>
  );
}
