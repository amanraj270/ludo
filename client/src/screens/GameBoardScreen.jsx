import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  LogOut,
  Clock,
  Sparkles,
  Bot,
  MessageSquare,
  X,
  Trophy,
  AlertTriangle,
} from 'lucide-react';
import {
  COLOR_META,
  applyDiceRoll,
  applyTokenMove,
  chooseAIMove,
} from '@shared/ludoEngine';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import { useSettings } from '../context/SettingsContext';
import LudoBoard from '../components/LudoBoard';
import Dice3D from '../components/Dice3D';
import AvatarBadge from '../components/AvatarBadge';
import ChatPanel from '../components/ChatPanel';
import { soundManager } from '../utils/soundManager';
import { apiRequest } from '../utils/api';

const QUICK_LOCAL_EMOJIS = ['👏', '🔥', '😂', '😱', '🎲', '👑'];

export default function GameBoardScreen({
  isOnline,
  localState,
  setLocalState,
  onMatchFinished,
  onExitMatch,
}) {
  const { activePlayer, refreshUser } = useAuth();
  const { settings } = useSettings();
  const {
    room,
    chatMessages,
    lastGameEvent,
    emojiReactions,
    rollDice: socketRollDice,
    moveToken: socketMoveToken,
    sendChat,
    sendEmoji,
    leaveRoom,
  } = useSocket();

  const gameState = isOnline ? room?.gameState : localState;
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
  const matchStartRef = useRef(Date.now());
  const recordedFinishRef = useRef(false);
  const lastHandledEventTsRef = useRef(0);

  // Reset match timer when starting a new game
  useEffect(() => {
    matchStartRef.current = Date.now();
    recordedFinishRef.current = false;
  }, [gameState?.createdAt]);

  // Turn countdown timer for online matches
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

  // Step-by-step hop animation helper
  const runMoveAnimation = useCallback(
    async (event) => {
      if (!event || !Array.isArray(event.progressSteps) || event.progressSteps.length === 0) return;
      animLockRef.current = true;
      setIsAnimating(true);
      const stepDelay = settings.fastAnimations ? 65 : 125;

      for (let i = 0; i < event.progressSteps.length; i++) {
        const progress = event.progressSteps[i];
        setAnimOverride({
          playerIndex: event.playerIndex,
          tokenIndex: event.tokenIndex,
          progress,
        });
        soundManager.playStepHop(i);
        await new Promise((r) => setTimeout(r, stepDelay));
      }

      setAnimOverride(null);
      if (event.captured?.length > 0) {
        soundManager.playCapture();
      } else if (event.reachedHome) {
        soundManager.playHomeReach();
      }
      if (event.gameFinished) {
        soundManager.playWinFanfare();
      }
      animLockRef.current = false;
      setIsAnimating(false);
    },
    [settings.fastAnimations]
  );

  // Handle incoming online game events for animations & sounds
  useEffect(() => {
    if (!isOnline || !lastGameEvent) return;
    if (lastGameEvent._ts === lastHandledEventTsRef.current) return;
    lastHandledEventTsRef.current = lastGameEvent._ts;

    if (lastGameEvent.message) {
      setBannerText(lastGameEvent.message);
    }

    if (lastGameEvent.type === 'ROLLED' || lastGameEvent.type === 'NO_MOVES' || lastGameEvent.type === 'THREE_SIXES') {
      soundManager.playDiceRoll();
      setRolling(true);
      setTimeout(() => {
        setRolling(false);
        if (lastGameEvent.diceValue === 6) {
          soundManager.playSixSparkle();
        }
      }, settings.fastAnimations ? 180 : 340);
    } else if (lastGameEvent.type === 'MOVED') {
      runMoveAnimation(lastGameEvent);
    }
  }, [isOnline, lastGameEvent, runMoveAnimation, settings.fastAnimations]);

  // Handle match finish transition (Online + Local)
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
              mode: gameState.mode,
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
          // Offline play still works without backend persistence
        }
      }
      onMatchFinished?.(gameState);
    }, 900);

    return () => clearTimeout(timer);
  }, [gameState, isAnimating, isOnline, onMatchFinished, refreshUser]);

  // Local / AI roll handler
  const handleLocalRoll = useCallback(async () => {
    if (!localState || localState.phase !== 'ROLL' || rolling || animLockRef.current) return;
    setErrorMsg('');
    setRolling(true);
    soundManager.playDiceRoll();

    await new Promise((r) => setTimeout(r, settings.fastAnimations ? 180 : 360));
    const diceVal = Math.floor(Math.random() * 6) + 1;
    const res = applyDiceRoll(localState, localState.currentTurnIndex, diceVal);
    setRolling(false);
    if (res.error) return;

    if (diceVal === 6) soundManager.playSixSparkle();
    setBannerText(res.event.message);
    setLocalState(res.state);
  }, [localState, rolling, setLocalState, settings.fastAnimations]);

  // Local / AI move handler
  const handleLocalMove = useCallback(
    async (tokenIndex) => {
      if (!localState || localState.phase !== 'MOVE' || rolling || animLockRef.current) return;
      const res = applyTokenMove(localState, localState.currentTurnIndex, tokenIndex);
      if (res.error) return;

      setBannerText(res.event.message);
      setLocalState(res.state);
      await runMoveAnimation(res.event);
    },
    [localState, rolling, setLocalState, runMoveAnimation]
  );

  // Local AI automatic turn driver & autoMoveSingle helper
  useEffect(() => {
    if (isOnline || !localState || localState.phase === 'FINISHED') return;
    if (rolling || isAnimating) return;

    const currentPlayer = localState.players[localState.currentTurnIndex];
    if (!currentPlayer) return;

    if (currentPlayer.isAI) {
      const delay = localState.phase === 'ROLL' ? 600 : 520;
      const timer = setTimeout(() => {
        if (localState.phase === 'ROLL') {
          handleLocalRoll();
        } else if (localState.phase === 'MOVE') {
          const tokenIdx = chooseAIMove(localState, localState.currentTurnIndex);
          if (tokenIdx !== null) handleLocalMove(tokenIdx);
        }
      }, delay);
      return () => clearTimeout(timer);
    }

    // Optional auto-move when human only has 1 valid move
    if (
      !currentPlayer.isAI &&
      settings.autoMoveSingle &&
      localState.phase === 'MOVE' &&
      localState.validMoves.length === 1
    ) {
      const timer = setTimeout(() => {
        handleLocalMove(localState.validMoves[0]);
      }, 320);
      return () => clearTimeout(timer);
    }
  }, [
    isOnline,
    localState,
    rolling,
    isAnimating,
    settings.autoMoveSingle,
    handleLocalRoll,
    handleLocalMove,
  ]);

  // Online auto-move single option for the active human player
  useEffect(() => {
    if (!isOnline || !gameState || gameState.phase !== 'MOVE') return;
    if (rolling || isAnimating || !settings.autoMoveSingle) return;
    const current = gameState.players[gameState.currentTurnIndex];
    if (!current || current.id !== activePlayer.id) return;
    if (gameState.validMoves.length !== 1) return;

    const timer = setTimeout(() => {
      socketMoveToken(gameState.validMoves[0]).catch(() => {});
    }, 340);
    return () => clearTimeout(timer);
  }, [
    isOnline,
    gameState,
    rolling,
    isAnimating,
    settings.autoMoveSingle,
    activePlayer.id,
    socketMoveToken,
  ]);

  if (!gameState) {
    return (
      <div className="max-w-md mx-auto py-16 text-center space-y-4">
        <p className="text-slate-500 dark:text-slate-400">No active match found.</p>
        <button
          onClick={onExitMatch}
          className="px-5 py-2.5 rounded-xl bg-amber-500 text-slate-950 font-bold cursor-pointer"
        >
          Back to Modes
        </button>
      </div>
    );
  }

  const currentPlayer = gameState.players[gameState.currentTurnIndex];
  const isMyTurn = isOnline
    ? currentPlayer?.id === activePlayer.id
    : !currentPlayer?.isAI;
  const canRoll = isMyTurn && gameState.phase === 'ROLL' && !rolling && !isAnimating;
  const canMove = isMyTurn && gameState.phase === 'MOVE' && !rolling && !isAnimating;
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

  const handleTokenClick = async (tokenIndex) => {
    if (!canMove) return;
    setErrorMsg('');
    if (isOnline) {
      try {
        await socketMoveToken(tokenIndex);
      } catch (err) {
        setErrorMsg(err.message || 'Move failed');
      }
    } else {
      await handleLocalMove(tokenIndex);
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
        <div className="flex items-center gap-2.5">
          <span
            className="px-3 py-1 rounded-full text-xs font-extrabold uppercase tracking-wide text-white shadow"
            style={{ backgroundColor: currentMeta.hex }}
          >
            {isOnline ? `Room ${room.code}` : gameState.mode === 'single' ? 'Solo vs AI' : 'Pass & Play'}
          </span>
          <div className="text-xs sm:text-sm font-semibold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
            <Sparkles className="w-4 h-4 text-amber-500 shrink-0" />
            <span className="truncate max-w-[240px] sm:max-w-md">{bannerText}</span>
          </div>
        </div>

        <div className="flex items-center gap-2">
          {isOnline && (
            <button
              onClick={() => setMobileChatOpen(true)}
              className="lg:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-sky-500/15 text-sky-600 dark:text-sky-400 text-xs font-bold cursor-pointer"
            >
              <MessageSquare className="w-4 h-4" /> Chat
            </button>
          )}
          <button
            onClick={() => {
              soundManager.playClick();
              setConfirmExit(true);
            }}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-xs font-bold transition cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" /> Exit Match
          </button>
        </div>
      </div>

      {errorMsg && (
        <div className="mb-3 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-bold text-center">
          {errorMsg}
        </div>
      )}

      {/* Main Responsive Grid */}
      <div className="grid lg:grid-cols-12 gap-5 items-start">
        {/* Left Column: Players & Dice Control */}
        <div className="lg:col-span-3 space-y-4 order-2 lg:order-1">
          {/* Active Turn & Dice Control Card */}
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
                value={gameState.diceValue ?? gameState.lastDiceValue ?? 6}
                rolling={rolling}
                canRoll={canRoll}
                color={currentPlayer.color}
                onRoll={handleRollClick}
                size="lg"
              />
              <div className="text-center">
                {canRoll ? (
                  <button
                    onClick={handleRollClick}
                    className="px-5 py-2 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-xs shadow-md hover:brightness-105 cursor-pointer"
                  >
                    Tap Dice to Roll
                  </button>
                ) : canMove ? (
                  <span className="text-xs font-extrabold text-emerald-500 animate-pulse">
                    Select a glowing token to move {gameState.diceValue}!
                  </span>
                ) : currentPlayer.isAI ? (
                  <span className="text-xs font-semibold text-slate-400 flex items-center gap-1">
                    <Bot className="w-3.5 h-3.5" /> AI is thinking...
                  </span>
                ) : (
                  <span className="text-xs font-semibold text-slate-400">
                    Waiting for {currentPlayer.name}...
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Player Roster */}
          <div className="grid grid-cols-2 lg:grid-cols-1 gap-2.5">
            {gameState.players.map((p, idx) => {
              const meta = COLOR_META[p.color];
              const isTurn = idx === gameState.currentTurnIndex && gameState.phase !== 'FINISHED';
              const homeCount = p.tokens.filter((pos) => pos === 56).length;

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
                    <div className="flex items-center gap-2.5 min-w-0">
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
                          {p.stats.captures > 0 && (
                            <span className="text-slate-400">• ⚔️ {p.stats.captures}</span>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 4 mini home progress dots */}
                    <div className="flex items-center gap-1 shrink-0" title={`${homeCount}/4 tokens home`}>
                      {[0, 1, 2, 3].map((dot) => (
                        <span
                          key={dot}
                          className="w-2.5 h-2.5 rounded-full border"
                          style={{
                            backgroundColor: dot < homeCount ? meta.hex : 'transparent',
                            borderColor: meta.hex,
                          }}
                        />
                      ))}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Center Column: 3D Ludo Board */}
        <div className="lg:col-span-6 order-1 lg:order-2 flex flex-col items-center">
          <LudoBoard
            gameState={gameState}
            animOverride={animOverride}
            canInteract={canMove}
            onTokenClick={handleTokenClick}
            emojiReactions={isOnline ? emojiReactions : localEmojis}
          />
        </div>

        {/* Right Column: Online Chat OR Local Reactions & Stats */}
        <div className="lg:col-span-3 order-3">
          {isOnline ? (
            <div className="hidden lg:block h-[480px]">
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
                <Trophy className="w-4 h-4 text-amber-500" />
                <span>Quick Reactions</span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {QUICK_LOCAL_EMOJIS.map((em) => (
                  <button
                    key={em}
                    onClick={() => triggerLocalEmoji(em)}
                    className="py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 hover:bg-amber-500/20 text-xl transition hover:scale-105 cursor-pointer"
                  >
                    {em}
                  </button>
                ))}
              </div>
              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2 text-xs text-slate-500 dark:text-slate-400">
                <div className="flex justify-between">
                  <span>Turn Number</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">#{gameState.turnNumber}</span>
                </div>
                <div className="flex justify-between">
                  <span>Consecutive Sixes</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">{gameState.consecutiveSixes}/3</span>
                </div>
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
                Leave Current Match?
              </h3>
            </div>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              {isOnline
                ? 'You will disconnect from the online room.'
                : 'Your current local match progress will be lost.'}
            </p>
            <div className="flex gap-3 pt-1">
              <button
                onClick={() => setConfirmExit(false)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-sm cursor-pointer"
              >
                Stay
              </button>
              <button
                onClick={handleLeaveConfirmed}
                className="flex-1 py-2.5 rounded-xl bg-rose-500 text-white font-bold text-sm hover:bg-rose-600 cursor-pointer"
              >
                Leave Match
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
