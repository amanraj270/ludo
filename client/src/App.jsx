import React, { useEffect, useState, useCallback } from 'react';
import { createGameState } from '@shared/ludoEngine';
import { SettingsProvider } from './context/SettingsContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider, useSocket } from './context/SocketContext';
import Navbar from './components/Navbar';
import WelcomeScreen from './screens/WelcomeScreen';
import AuthScreen from './screens/AuthScreen';
import ModeSelectScreen from './screens/ModeSelectScreen';
import CreateRoomScreen from './screens/CreateRoomScreen';
import JoinRoomScreen from './screens/JoinRoomScreen';
import LobbyScreen from './screens/LobbyScreen';
import GameBoardScreen from './screens/GameBoardScreen';
import ResultScreen from './screens/ResultScreen';
import ProfileScreen from './screens/ProfileScreen';
import HistoryScreen from './screens/HistoryScreen';
import SettingsScreen from './screens/SettingsScreen';
import AdminScreen from './screens/AdminScreen';
import { Megaphone, X } from 'lucide-react';

function AppShell() {
  const { activePlayer } = useAuth();
  const { room, connected, joinRoom, rematch, announcement, dismissAnnouncement } = useSocket();

  const [screen, setScreen] = useState('home');
  const [modeTab, setModeTab] = useState('single');
  const [authTab, setAuthTab] = useState('login');
  const [inviteCode, setInviteCode] = useState('');
  const [localGameState, setLocalGameState] = useState(null);
  const [localConfig, setLocalConfig] = useState(null);
  const [finishedState, setFinishedState] = useState(null);
  const [isOnlineMatch, setIsOnlineMatch] = useState(false);

  const navigate = useCallback((nextScreen, opts = {}) => {
    if (opts.tab) setModeTab(opts.tab);
    if (opts.authTab) setAuthTab(opts.authTab);
    else if (nextScreen === 'auth') setAuthTab('login');
    if (opts.code) setInviteCode(opts.code);
    setScreen(nextScreen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Support shareable invite links like /?room=ABCDEF
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get('room');
    if (code) {
      const clean = code.trim().toUpperCase();
      setInviteCode(clean);
      setScreen('join-room');
      if (connected) {
        joinRoom(clean)
          .then((res) => {
            window.history.replaceState({}, '', '/');
            setIsOnlineMatch(true);
            setScreen(res.room?.status === 'PLAYING' ? 'board' : 'lobby');
          })
          .catch(() => {
            // Stay on join-room screen with code prefilled
          });
      }
    }
  }, [connected, joinRoom]);

  // Keep online screen synced if room reconnects automatically
  useEffect(() => {
    if (room && (screen === 'lobby' || screen === 'board')) {
      setIsOnlineMatch(true);
      if (room.status === 'WAITING' && screen === 'board') {
        setScreen('lobby');
      } else if (room.status === 'PLAYING' && screen === 'lobby') {
        setScreen('board');
      }
    }
  }, [room, screen]);

  const startLocalGame = useCallback(({ mode, players }) => {
    setIsOnlineMatch(false);
    setLocalConfig({ mode, players });
    setLocalGameState(createGameState({ mode, players }));
    setFinishedState(null);
    setScreen('board');
  }, []);

  const handleQuickSingle = useCallback(() => {
    startLocalGame({
      mode: 'single',
      players: [
        {
          id: activePlayer.id,
          name: activePlayer.displayName,
          color: 'red',
          isAI: false,
          avatar: activePlayer.avatar,
        },
        { id: 'ai-1', name: 'Green Bot', color: 'green', isAI: true, aiDifficulty: 'medium', avatar: 'robot' },
        { id: 'ai-2', name: 'Yellow Bot', color: 'yellow', isAI: true, aiDifficulty: 'medium', avatar: 'robot' },
        { id: 'ai-3', name: 'Blue Bot', color: 'blue', isAI: true, aiDifficulty: 'medium', avatar: 'robot' },
      ],
    });
  }, [activePlayer, startLocalGame]);

  const handleMatchFinished = useCallback((finalState) => {
    setFinishedState(finalState);
    setScreen('result');
  }, []);

  const handlePlayAgainLocal = useCallback(() => {
    if (localConfig) {
      startLocalGame(localConfig);
    } else {
      setScreen('modes');
    }
  }, [localConfig, startLocalGame]);

  const handleReturnLobbyOnline = useCallback(async () => {
    try {
      await rematch();
      setScreen('lobby');
    } catch {
      setScreen('modes', { tab: 'online' });
    }
  }, [rematch]);

  const handleExitMatch = useCallback(() => {
    setLocalGameState(null);
    setIsOnlineMatch(false);
    setScreen('modes');
  }, []);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200 flex flex-col">
      <Navbar screen={screen} navigate={navigate} />

      {announcement && (
        <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-rose-500 text-slate-950 px-4 py-2.5 text-xs sm:text-sm font-extrabold flex items-center justify-center gap-3 shadow-md">
          <Megaphone className="w-4 h-4 shrink-0" />
          <span>
            Admin {announcement.adminName}: {announcement.text}
          </span>
          <button
            onClick={dismissAnnouncement}
            className="p-1 rounded-lg hover:bg-black/10 transition cursor-pointer"
            aria-label="Dismiss announcement"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      <main className="flex-1">
        {screen === 'home' && (
          <WelcomeScreen navigate={navigate} onQuickSingle={handleQuickSingle} />
        )}
        {screen === 'auth' && <AuthScreen initialTab={authTab} navigate={navigate} />}
        {screen === 'modes' && (
          <ModeSelectScreen
            initialTab={modeTab}
            navigate={navigate}
            onStartLocalGame={startLocalGame}
          />
        )}
        {screen === 'create-room' && <CreateRoomScreen navigate={navigate} />}
        {screen === 'join-room' && (
          <JoinRoomScreen initialCode={inviteCode} navigate={navigate} />
        )}
        {screen === 'lobby' && (
          <LobbyScreen
            navigate={(s, opts) => {
              if (s === 'board') setIsOnlineMatch(true);
              navigate(s, opts);
            }}
          />
        )}
        {screen === 'board' && (
          <GameBoardScreen
            isOnline={isOnlineMatch || Boolean(room && room.status === 'PLAYING')}
            localState={localGameState}
            setLocalState={setLocalGameState}
            onMatchFinished={handleMatchFinished}
            onExitMatch={handleExitMatch}
          />
        )}
        {screen === 'result' && (
          <ResultScreen
            finishedState={finishedState}
            isOnline={isOnlineMatch}
            onPlayAgain={handlePlayAgainLocal}
            onReturnLobby={handleReturnLobbyOnline}
            navigate={navigate}
          />
        )}
        {screen === 'profile' && <ProfileScreen navigate={navigate} />}
        {screen === 'history' && <HistoryScreen navigate={navigate} />}
        {screen === 'settings' && <SettingsScreen />}
        {screen === 'admin' && <AdminScreen />}
      </main>

      <footer className="border-t border-slate-200/70 dark:border-slate-800/70 py-4 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
        Ludo Royale • Admin:{' '}
        <button
          onClick={() => navigate('admin')}
          className="font-bold text-amber-500 hover:underline cursor-pointer"
        >
          AMAN
        </button>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <SettingsProvider>
      <AuthProvider>
        <SocketProvider>
          <AppShell />
        </SocketProvider>
      </AuthProvider>
    </SettingsProvider>
  );
}
