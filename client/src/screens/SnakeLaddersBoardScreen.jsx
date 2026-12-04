import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  LogOut,
  Clock,
  Sparkles,
  Bot,
  MessageSquare,
  X,
  RotateCcw,
  Volume2,
  VolumeX,
  AlertTriangle,
  History,
  Crown,
} from 'lucide-react';
import {
  COLOR_META,
  applySnakeLaddersRoll,
  getSquareCenterXY,
  evalSnakeSlideXY,
} from '@shared/snakeLaddersEngine';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useSettings } from '../context/SettingsContext';
import SnakeLaddersBoard from '../components/SnakeLaddersBoard';
import Dice3D from '../components/Dice3D';
import AvatarBadge from '../components/AvatarBadge';
import ChatPanel from '../components/ChatPanel';
import { soundManager } from '../utils/soundManager';
import { apiRequest } from '../utils/api';

const QUICK_LOCAL_EMOJIS = ['👏', '🔥', '🐍', '🪜', '😂', '👑'];

export default function SnakeLaddersBoardScreen({
  isOnline,
  localState,
  setLocalState,
  onRestartLocal,
  onMatchFinished,
  onExitMatch,
}) {
  const { activePlayer, refreshUser } = useAuth();
  const { settings, updateSettings } = useSettings();
  const {
    room,
    chatMessages,
    lastGameEvent,
    emojiReactions,
    rollDice: socketRollDice,
    restartMatch: socketRestartMatch,
    sendChat,
    sendEmoji,
    leaveRoom,
  } = useSocket();

  const gameState = isOnline ? room?.gameState : localState;
  const isHostOnline = isOnline && room?.hostId === activePlayer.id;

  const [rolling, setRolling] = useState(false);
  const [animOverride, setAnimOverride] = useState(null);
  const [isAnimating, setIsAnimating] = useState(false);
  const [bannerText, setBannerText] = useState('Roll the dice to begin!');
  const [secondsLeft, setSecondsLeft] = useState(null);
  const [mobileChatOpen, setMobileChatOpen] = useState(false);
  const [localEmojis, setLocalEmojis] = useState([]);
  const [errorMsg, setErrorMsg] = useState('');
  const [confirmExit, setConfirmExit] = useState(false);

  const animLockRef = useRef(false);
  const animRunIdRef = useRef(0);
  const matchStartRef = useRef(Date.now());
  const recordedFinishRef = useRef(false);
  const lastHandledEventTsRef = useRef(0);

  // Reset local tracking when a new round/restart creates fresh createdAt
  useEffect(() => {
    matchStartRef.current = Date.now();
    recordedFinishRef.current = false;
    animRunIdRef.current += 1;
    animLockRef.current = false;
    setIsAnimating(false);
    setAnimOverride(null);
    setRolling(false);
    setBannerText('Roll the dice to climb or slide!');
  }, [gameState?.createdAt]);

  // Turn countdown timer for online multiplayer matches
  useEffect(() => {
    if (!isOnline || !room?.turnDeadline || gameState?.phase === 'FINISHED') {
      setSecondsLeft(null);
      return;
    }
    const tick = () => {
      const rem = Math.max(0, Math.ceil((room.turnDeadline - Date.now()) / 1000));
      setSecondsLeft(rem);
    };
    tick();
    const id = setInterval(tick, 300);
    return () => clearInterval(id);
  }, [isOnline, room?.turnDeadline, gameState?.phase]);

  // Clean up any running rAF/timers on unmount
  useEffect(() => {
    return () => {
      animRunIdRef.current += 1;
    };
  }, []);

  const animateCurve = useCallback((runId, playerIndex, special, durationMs) => {
    return new Promise((resolve) => {
      const startTs = performance.now();
      const fromXY = getSquareCenterXY(special.from);
      const toXY = getSquareCenterXY(special.to);

      const stepFrame = (now) => {
        if (animRunIdRef.current !== runId) {
          resolve();
          return;
        }
        const t = Math.min(1, Math.max(0, (now - startTs) / durationMs));
        const eased = 1 - Math.pow(1 - t, 2.2);
        const xy =
          special.type === 'SNAKE'
            ? evalSnakeSlideXY(special.from, special.to, eased)
            : {
                x: fromXY.x + (toXY.x - fromXY.x) * eased,
                y: fromXY.y + (toXY.y - fromXY.y) * eased,
              };

        setAnimOverride({
          playerIndex,
          square: special.to,
          xy,
          isCurve: true,
        });

        if (t < 1) {
          requestAnimationFrame(stepFrame);
        } else {
          resolve();
        }
      };

      requestAnimationFrame(stepFrame);
    });
  }, []);

  const runTurnSequence = useCallback(
    async (event) => {
      if (!event) return;
      const runId = ++animRunIdRef.current;
      animLockRef.current = true;
      setIsAnimating(true);

      if (event.message) {
        setBannerText(event.message);
      }

      if (event.type === 'MATCH_RESTARTED') {
        setAnimOverride(null);
        setRolling(false);
        animLockRef.current = false;
        setIsAnimating(false);
        return;
      }

      // 1. Dice roll phase
      setRolling(true);
      soundManager.playDiceRoll();
      await new Promise((r) => setTimeout(r, settings.fastAnimations ? 170 : 320));
      if (animRunIdRef.current !== runId) return;
      setRolling(false);

      if (event.diceValue === 6) {
        soundManager.playSixSparkle();
      }

      if (event.type === 'SL_OVERSHOT') {
        soundManager.playOvershoot();
        animLockRef.current = false;
        setIsAnimating(false);
        return;
      }

      // 2. Step-by-step square hops
      const hopDelay = settings.fastAnimations ? 65 : 115;
      const steps = Array.isArray(event.stepPath) ? event.stepPath : [];
      for (let i = 0; i < steps.length; i++) {
        if (animRunIdRef.current !== runId) return;
        setAnimOverride({
          playerIndex: event.playerIndex,
          square: steps[i],
          xy: getSquareCenterXY(steps[i]),
          isCurve: false,
        });
        soundManager.playStepHop(i);
        await new Promise((r) => setTimeout(r, hopDelay));
      }

      // 3. Smooth Ladder Climb or Wavy Snake Slide
      if (event.special && animRunIdRef.current === runId) {
        if (event.special.type === 'LADDER') {
          soundManager.playLadderClimb();
        } else {
          soundManager.playSnakeSlide();
        }
        await animateCurve(
          runId,
          event.playerIndex,
          event.special,
          settings.fastAnimations ? 320 : 580
        );
      }

      if (animRunIdRef.current !== runId) return;
      setAnimOverride(null);

      if (event.gameFinished) {
        soundManager.playWinFanfare();
      }

      animLockRef.current = false;
      setIsAnimating(false);
    },
    [animateCurve, settings.fastAnimations]
  );

  // Sync incoming authoritative online events across all devices
  useEffect(() => {
    if (!isOnline || !lastGameEvent) return;
    if (lastGameEvent._ts === lastHandledEventTsRef.current) return;
    lastHandledEventTsRef.current = lastGameEvent._ts;

    if (
      lastGameEvent.type === 'SL_MOVED' ||
      lastGameEvent.type === 'SL_OVERSHOT' ||
      lastGameEvent.type === 'MATCH_RESTARTED'
    ) {
      runTurnSequence(lastGameEvent);
    }
  }, [isOnline, lastGameEvent, runTurnSequence]);

  // Transition to Winning Screen when square 100 is reached
  useEffect(() => {
    if (!gameState || gameState.phase !== 'FINISHED') return;
    if (isAnimating) return;

    const timer = setTimeout(async () => {
      if (!isOnline && !recordedFinishRef.current) {
        recordedFinishRef.current = true;
        const winner = gameState.players.find((p) => p.id === gameState.winnerId);
        const durationSeconds = (Date.now() - matchStartRef.current) / 1000;
        try {
          await apiRequest('/api/history', {
            method: 'POST',
            body: JSON.stringify({
              gameType: 'snake_ladders',
              mode: gameState.mode || 'local',
              winnerId: winner?.id,
              winnerName: winner?.name,
              winnerColor: winner?.color,
              players: gameState.players.map((p) => ({
                id: p.id,
                name: p.name,
                color: p.color,
                avatar: p.avatar,
                isAI: p.isAI,
              })),
              rankings: gameState.rankings,
              durationSeconds,
            }),
          });
          refreshUser();
        } catch {
          // Local match continues seamlessly offline
        }
      }
      onMatchFinished?.(gameState);
    }, 800);

    return () => clearTimeout(timer);
  }, [gameState, isAnimating, isOnline, onMatchFinished, refreshUser]);

  // Local / AI roll handler
  const handleLocalRoll = useCallback(async () => {
    if (!localState || localState.phase !== 'ROLL' || animLockRef.current) return;
    setErrorMsg('');
    const diceVal = Math.floor(Math.random() * 6) + 1;
    const res = applySnakeLaddersRoll(localState, localState.currentTurnIndex, diceVal);
    if (res.error) return;
    setLocalState(res.state);
    await runTurnSequence(res.event);
  }, [localState, setLocalState, runTurnSequence]);

  // Local AI automatic turn driver (if bots ever added)
  useEffect(() => {
    if (isOnline || !localState || localState.phase === 'FINISHED') return;
    if (rolling || isAnimating) return;
    const current = localState.players[localState.currentTurnIndex];
    if (!current?.isAI) return;
    const timer = setTimeout(() => {
      handleLocalRoll();
    }, 650);
    return () => clearTimeout(timer);
  }, [isOnline, localState, rolling, isAnimating, handleLocalRoll]);

  if (!gameState) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <p className="text-slate-500 dark:text-slate-400">No active Snake and Ladders match found.</p>
        <button
          onClick={onExitMatch}
          className="px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-bold cursor-pointer"
        >
          Back to Modes
        </button>
      </div>
    );
  }

  const currentPlayer = gameState.players[gameState.currentTurnIndex];
  const isMyTurn = isOnline ? currentPlayer?.id === activePlayer.id : !currentPlayer?.isAI;
  const canRoll = isMyTurn && gameState.phase === 'ROLL' && !rolling && !isAnimating;
  const currentMeta = COLOR_META[currentPlayer?.color || 'red'];

  const handleRollClick = async () => {
    if (!canRoll) return;
    setErrorMsg('');
    if (isOnline) {
      try {
        await socketRollDice();
      } catch (err) {
        setErrorMsg(err.message || 'Roll failed');
      }
    } else {
      await handleLocalRoll();
    }
  };

  const handleRestartClick = async () => {
    soundManager.playClick();
    setErrorMsg('');
    if (isOnline) {
      try {
        await socketRestartMatch();
      } catch (err) {
        setErrorMsg(err.message || 'Unable to restart game');
      }
    } else {
      onRestartLocal?.();
    }
  };

  const triggerLocalEmoji = (emoji) => {
    soundManager.playEmoji();
    const reaction = {
      id: `${Date.now()}-${Math.random()}`,
      color: currentPlayer.color,
      emoji,
    };
    setLocalEmojis((prev) => [...prev, reaction]);
    setTimeout(() => {
      setLocalEmojis((prev) => prev.filter((r) => r.id !== reaction.id));
    }, 2400);
  };

  const handleLeaveConfirmed = async () => {
    soundManager.playClick();
    if (isOnline) {
      await leaveRoom();
    }
    onExitMatch();
  };

  return (
    <div className="max-w-7xl mx-auto px-3 sm:px-6 py-4 sm:py-6">
      {/* Top Match Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <span
            className="px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide text-white shadow shrink-0"
            style={{ backgroundColor: currentMeta.hex }}
          >
            {isOnline ? `🐍 S&L • ${room.code}` : '🐍 Snake & Ladders'}
          </span>
          <div className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5 min-w-0">
            <Sparkles className="w-4 h-4 text-emerald-500 shrink-0" />
            <span className="truncate max-w-[230px] sm:max-w-md">{bannerText}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              const nextSound = !settings.soundEnabled;
              updateSettings({ soundEnabled: nextSound });
              if (nextSound) setTimeout(() => soundManager.playClick(), 0);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-bold transition cursor-pointer"
            title={settings.soundEnabled ? 'Mute sound' : 'Unmute sound'}
          >
            {settings.soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-500" /> : <VolumeX className="w-3.5 h-3.5 text-rose-500" />}
            <span className="hidden sm:inline">{settings.soundEnabled ? 'Sound On' : 'Muted'}</span>
          </button>

          {(!isOnline || isHostOnline) && (
            <button
              type="button"
              onClick={handleRestartClick}
              data-testid="sl-restart-btn"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-500/15 text-amber-600 dark:text-amber-400 hover:bg-amber-500/25 text-xs font-bold transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Restart Game</span>
              <span className="sm:hidden">Restart</span>
            </button>
          )}

          {isOnline && (
            <button
              type="button"
              onClick={() => setMobileChatOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 text-xs font-bold cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" /> Chat
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              setConfirmExit(true);
            }}
            data-testid="sl-exit-btn"
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-xs font-bold transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Exit
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="mb-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-bold text-center">
          {errorMsg}
        </div>
      )}

      {/* Main Responsive 3-Column Arena */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Turn Control, Dice & Player Positions */}
        <div className="lg:col-span-3 space-y-4 order-2 lg:order-1">
          {/* Active Turn & Animated Dice Card */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 sm:p-5 shadow-xl space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5 min-w-0">
                <AvatarBadge avatarId={currentPlayer.avatar} size="sm" />
                <div className="min-w-0">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
                    Current Turn
                  </div>
                  <div
                    className="font-display font-extrabold text-base truncate"
                    style={{ color: currentMeta.hex }}
                  >
                    {currentPlayer.name}
                  </div>
                </div>
              </div>

              {secondsLeft !== null && (
                <div
                  className={`flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-black ${
                    secondsLeft <= 6
                      ? 'bg-rose-500/15 text-rose-500 animate-pulse'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <Clock className="w-3.5 h-3.5" />
                  <span>{secondsLeft}s</span>
                </div>
              )}
            </div>

            <div className="flex flex-col items-center justify-center py-2 gap-3">
              <Dice3D
                value={gameState.lastDiceValue ?? 6}
                rolling={rolling}
                canRoll={canRoll}
                color={currentPlayer.color}
                onRoll={handleRollClick}
                size="lg"
              />

              {gameState.lastDiceValue && (
                <div className="px-3 py-1 rounded-full bg-slate-100 dark:bg-slate-800 text-xs font-extrabold text-slate-700 dark:text-slate-200">
                  Last Dice Result: <span style={{ color: currentMeta.hex }}>{gameState.lastDiceValue}</span>
                </div>
              )}

              <div className="text-center">
                {canRoll ? (
                  <button
                    type="button"
                    onClick={handleRollClick}
                    data-testid="sl-roll-btn"
                    className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 font-extrabold text-xs sm:text-sm shadow-md hover:brightness-105 active:scale-95 transition cursor-pointer"
                  >
                    Roll Dice
                  </button>
                ) : isAnimating || rolling ? (
                  <span className="text-xs font-extrabold text-emerald-500 animate-pulse">
                    Moving token...
                  </span>
                ) : currentPlayer.isAI ? (
                  <span className="text-xs font-semibold text-slate-400 flex items-center gap-1">
                    <Bot className="w-3.5 h-3.5" /> Bot rolling...
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-slate-400">
                    Waiting for {currentPlayer.name}...
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Player Positions Card */}
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5">
            {gameState.players.map((p, idx) => {
              const meta = COLOR_META[p.color];
              const isTurn = idx === gameState.currentTurnIndex && gameState.phase !== 'FINISHED';
              return (
                <div
                  key={p.id}
                  className={`p-3 rounded-2xl border transition-all ${
                    isTurn
                      ? 'bg-white dark:bg-slate-900 shadow-lg scale-[1.01]'
                      : 'bg-white/70 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 opacity-85'
                  }`}
                  style={{
                    borderColor: isTurn ? meta.hex : undefined,
                    boxShadow: isTurn ? `0 8px 20px -6px ${meta.hex}44` : undefined,
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <AvatarBadge
                        avatarId={p.avatar}
                        size="sm"
                        connected={isOnline && !p.isAI ? p.connected : null}
                      />
                      <div className="min-w-0">
                        <div className="font-display font-bold text-xs sm:text-sm text-slate-900 dark:text-white truncate">
                          {p.name}
                        </div>
                        <div className="text-[11px] font-semibold flex items-center gap-1.5" style={{ color: meta.hex }}>
                          <span className="w-2 h-2 rounded-full" style={{ backgroundColor: meta.hex }} />
                          <span>{meta.name}</span>
                          {p.stats.laddersClimbed > 0 && (
                            <span className="text-slate-400">• 🪜{p.stats.laddersClimbed}</span>
                          )}
                          {p.stats.snakesBitten > 0 && (
                            <span className="text-slate-400">• 🐍{p.stats.snakesBitten}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="text-right shrink-0">
                      <div className="font-display font-black text-sm sm:text-base text-slate-900 dark:text-white">
                        {p.position}
                      </div>
                      <div className="text-[10px] text-slate-400 font-semibold">/ 100</div>
                    </div>
                  </div>

                  {/* Progress Bar */}
                  <div className="mt-2 h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.max(0, p.position))}%`,
                        backgroundColor: meta.hex,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Center Column: Interactive 10x10 Snake and Ladders Board */}
        <div className="lg:col-span-6 order-1 lg:order-2 flex flex-col items-center">
          <SnakeLaddersBoard
            gameState={gameState}
            animOverride={animOverride}
            emojiReactions={isOnline ? emojiReactions : localEmojis}
          />
        </div>

        {/* Right Column: Game History + Online Chat / Local Reactions */}
        <div className="lg:col-span-3 order-3 space-y-4">
          {/* Live Game History Feed */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-xl space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-display font-bold text-sm text-slate-900 dark:text-white">
                <History className="w-4 h-4 text-emerald-500" />
                <span>Game History</span>
              </div>
              <span className="text-[11px] font-bold text-slate-400">Turn #{gameState.turnNumber}</span>
            </div>

            <div className="max-h-48 lg:max-h-52 overflow-y-auto space-y-1.5 pr-1 text-xs">
              {(!gameState.history || gameState.history.length === 0) ? (
                <p className="text-slate-400 text-center py-4">Roll the dice to start the log!</p>
              ) : (
                gameState.history.map((entry) => {
                  const meta = COLOR_META[entry.color] || COLOR_META.red;
                  return (
                    <div
                      key={entry.id}
                      className="p-2 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200/70 dark:border-slate-700/70 text-slate-700 dark:text-slate-200 flex items-start gap-2"
                    >
                      <span
                        className="w-2 h-2 rounded-full mt-1.5 shrink-0"
                        style={{ backgroundColor: meta.hex }}
                      />
                      <span className="leading-snug">{entry.text}</span>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {isOnline ? (
            <div className="hidden lg:block h-[360px]">
              <ChatPanel
                messages={chatMessages}
                onSendChat={sendChat}
                onSendEmoji={sendEmoji}
                title="Match Chat"
              />
            </div>
          ) : (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-xl space-y-4">
              <div className="flex items-center gap-2 font-display font-bold text-sm text-slate-900 dark:text-white">
                <Crown className="w-4 h-4 text-amber-500" />
                <span>Quick Reactions</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {QUICK_LOCAL_EMOJIS.map((em) => (
                  <button
                    key={em}
                    type="button"
                    onClick={() => triggerLocalEmoji(em)}
                    className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-emerald-500/20 text-xl transition hover:scale-105 cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Online Chat Drawer */}
      {isOnline && mobileChatOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center p-3 lg:hidden">
          <div className="w-full max-w-md space-y-2">
            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setMobileChatOpen(false)}
                className="p-2 rounded-full bg-slate-900 text-white border border-white/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <ChatPanel
              messages={chatMessages}
              onSendChat={sendChat}
              onSendEmoji={sendEmoji}
              title="Match Chat"
            />
          </div>
        </div>
      )}

      {/* Exit Confirmation Modal */}
      {confirmExit && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <div className="flex items-center gap-3 text-amber-500">
              <AlertTriangle className="w-6 h-6" />
              <h3 className="font-display text-lg font-extrabold text-slate-900 dark:text-white">
                Leave Snake and Ladders?
              </h3>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {isOnline
                ? 'You will disconnect from this online match.'
                : 'Your current local game progress will be lost.'}
            </p>
            <div className="flex gap-3 pt-1">
              <button
                type="button"
                onClick={() => setConfirmExit(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm cursor-pointer"
              >
                Stay
              </button>
              <button
                type="button"
                onClick={handleLeaveConfirmed}
                className="flex-1 py-2.5 rounded-xl bg-rose-500 text-white font-bold text-sm hover:bg-rose-600 cursor-pointer"
              >
                Exit Game
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
