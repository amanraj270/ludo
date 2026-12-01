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
import AdminLoginScreen from './screens/AdminLoginScreen';
import AdminScreen from './screens/AdminScreen';
import { Megaphone, X } from 'lucide-react';

const ADMIN_SESSION_KEY = 'ludo_royale_admin_session_token';
const ADMIN_LOGIN_PATH = '/admin-secure-login';
const ADMIN_DASHBOARD_PATH = '/admin-dashboard';

function isAdminRoutePath(pathname) {
  return (
    pathname === ADMIN_LOGIN_PATH ||
    pathname === ADMIN_DASHBOARD_PATH ||
    pathname === '/admin' ||
    pathname.startsWith('/admin/')
  );
}

function AdminPortalRouter({ pathname, onPathChange }) {
  const [adminToken, setAdminToken] = useState(() => {
    localStorage.removeItem('ludo_royale_admin_token');
    return sessionStorage.getItem(ADMIN_SESSION_KEY) || '';
  });
  const [adminInfo, setAdminInfo] = useState(null);
  const [idleTimeoutMs, setIdleTimeoutMs] = useState(15 * 60 * 1000);
  const [verifying, setVerifying] = useState(true);
  const [notice, setNotice] = useState('');

  const forceToLogin = useCallback(
    (msg = '') => {
      sessionStorage.removeItem(ADMIN_SESSION_KEY);
      setAdminToken('');
      setAdminInfo(null);
      if (msg) setNotice(msg);
      if (window.location.pathname !== ADMIN_LOGIN_PATH) {
        window.history.replaceState({}, '', ADMIN_LOGIN_PATH);
        onPathChange(ADMIN_LOGIN_PATH);
      }
    },
    [onPathChange]
  );

  const verifySession = useCallback(
    async (tokenToCheck) => {
      if (!tokenToCheck) {
        setVerifying(false);
        forceToLogin();
        return false;
      }
      setVerifying(true);
      try {
        const res = await fetch('/api/admin/session', {
          headers: { Authorization: `Bearer ${tokenToCheck}` },
        });
        if (!res.ok) {
          const errData = await res.json().catch(() => ({}));
          forceToLogin(errData.error || 'Please sign in to access the Admin Dashboard.');
          return false;
        }
        const data = await res.json();
        setAdminInfo(data.admin);
        if (data.idleTimeoutMs) setIdleTimeoutMs(data.idleTimeoutMs);
        if (window.location.pathname !== ADMIN_DASHBOARD_PATH) {
          window.history.replaceState({}, '', ADMIN_DASHBOARD_PATH);
          onPathChange(ADMIN_DASHBOARD_PATH);
        }
        return true;
      } catch {
        forceToLogin('Unable to verify administrator session.');
        return false;
      } finally {
        setVerifying(false);
      }
    },
    [forceToLogin, onPathChange]
  );

  // Verify on mount, URL change, popstate, and bfcache pageshow
  useEffect(() => {
    verifySession(sessionStorage.getItem(ADMIN_SESSION_KEY) || '');

    const onPageShow = () => {
      verifySession(sessionStorage.getItem(ADMIN_SESSION_KEY) || '');
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, [pathname, verifySession]);

  // Automatic client-side inactivity logout matching server idle timeout
  useEffect(() => {
    if (!adminToken || !adminInfo) return;
    let timerId = null;

    const resetIdleTimer = () => {
      if (timerId) clearTimeout(timerId);
      timerId = setTimeout(async () => {
        try {
          await fetch('/api/admin/logout', {
            method: 'POST',
            headers: { Authorization: `Bearer ${adminToken}` },
          });
        } catch {
          // ignore
        }
        forceToLogin('Session expired due to inactivity. Please log in again.');
      }, idleTimeoutMs);
    };

    const events = ['mousemove', 'keydown', 'click', 'scroll', 'touchstart'];
    events.forEach((ev) => window.addEventListener(ev, resetIdleTimer, { passive: true }));
    resetIdleTimer();

    return () => {
      if (timerId) clearTimeout(timerId);
      events.forEach((ev) => window.removeEventListener(ev, resetIdleTimer));
    };
  }, [adminToken, adminInfo, idleTimeoutMs, forceToLogin]);

  const handleLoginSuccess = (data) => {
    sessionStorage.setItem(ADMIN_SESSION_KEY, data.token);
    setAdminToken(data.token);
    setAdminInfo(data.admin);
    if (data.idleTimeoutMs) setIdleTimeoutMs(data.idleTimeoutMs);
    setNotice('');
    window.history.replaceState({}, '', ADMIN_DASHBOARD_PATH);
    onPathChange(ADMIN_DASHBOARD_PATH);
  };

  const handleLogout = async () => {
    const tk = sessionStorage.getItem(ADMIN_SESSION_KEY);
    if (tk) {
      try {
        await fetch('/api/admin/logout', {
          method: 'POST',
          headers: { Authorization: `Bearer ${tk}` },
        });
      } catch {
        // ignore
      }
    }
    forceToLogin('You have securely logged out of the Admin Dashboard.');
  };

  if (verifying && pathname !== ADMIN_LOGIN_PATH) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-300 flex items-center justify-center text-sm font-semibold">
        Verifying administrator session...
      </div>
    );
  }

  if (!adminToken || !adminInfo || pathname === ADMIN_LOGIN_PATH) {
    return <AdminLoginScreen onLoginSuccess={handleLoginSuccess} notice={notice} />;
  }

  return (
    <AdminScreen
      adminToken={adminToken}
      adminInfo={adminInfo}
      onLogout={handleLogout}
      onSessionExpired={(msg) => forceToLogin(msg)}
    />
  );
}

function AppShell({ onOpenAdmin }) {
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
    if (nextScreen === 'admin') {
      onOpenAdmin?.();
      return;
    }
    if (opts.tab) setModeTab(opts.tab);
    if (opts.authTab) setAuthTab(opts.authTab);
    else if (nextScreen === 'auth') setAuthTab('login');
    if (opts.code) setInviteCode(opts.code);
    setScreen(nextScreen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [onOpenAdmin]);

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
      </main>

      <footer className="border-t border-slate-200/70 dark:border-slate-800/70 py-4 px-4 text-center text-xs text-slate-500 dark:text-slate-400">
        Ludo Royale • Admin:{' '}
        <button
          onClick={onOpenAdmin}
          className="font-bold text-amber-500 hover:underline cursor-pointer"
        >
          AMAN
        </button>
      </footer>
    </div>
  );
}

export default function App() {
  const [pathname, setPathname] = useState(() => window.location.pathname);

  useEffect(() => {
    const handlePop = () => setPathname(window.location.pathname);
    window.addEventListener('popstate', handlePop);
    return () => window.removeEventListener('popstate', handlePop);
  }, []);

  const openAdminPortal = useCallback(() => {
    window.history.pushState({}, '', ADMIN_LOGIN_PATH);
    setPathname(ADMIN_LOGIN_PATH);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  if (isAdminRoutePath(pathname)) {
    return <AdminPortalRouter pathname={pathname} onPathChange={setPathname} />;
  }

  return (
    <SettingsProvider>
      <AuthProvider>
        <SocketProvider>
          <AppShell onOpenAdmin={openAdminPortal} />
        </SocketProvider>
      </AuthProvider>
    </SettingsProvider>
  );
}
