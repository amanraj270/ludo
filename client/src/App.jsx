import React, { useEffect, useState, useCallback, useRef } from 'react';
import { createGameState } from '@shared/ludoEngine';
import { createSnakeLaddersGameState } from '@shared/snakeLaddersEngine';
import { SettingsProvider } from './context/SettingsContext';
import { AuthProvider, useAuth } from './context/AuthContext';
import { SocketProvider, useSocket } from './context/SocketContext';
import Navbar from './components/Navbar';
import GameHubScreen from './screens/GameHubScreen';
import WelcomeScreen from './screens/WelcomeScreen';
import AuthScreen from './screens/AuthScreen';
import ModeSelectScreen from './screens/ModeSelectScreen';
import CreateRoomScreen from './screens/CreateRoomScreen';
import JoinRoomScreen from './screens/JoinRoomScreen';
import LobbyScreen from './screens/LobbyScreen';
import GameBoardScreen from './screens/GameBoardScreen';
import ResultScreen from './screens/ResultScreen';
import SnakeLaddersModeScreen from './screens/SnakeLaddersModeScreen';
import SnakeLaddersBoardScreen from './screens/SnakeLaddersBoardScreen';
import SnakeLaddersResultScreen from './screens/SnakeLaddersResultScreen';
import ProfileScreen from './screens/ProfileScreen';
import HistoryScreen from './screens/HistoryScreen';
import SettingsScreen from './screens/SettingsScreen';
import AdminLoginScreen from './screens/AdminLoginScreen';
import AdminScreen from './screens/AdminScreen';
import LocationConsentBanner from './components/LocationConsentBanner';
import { Megaphone, X, KeyRound, AlertCircle } from 'lucide-react';
import { detectDeviceInfo } from './utils/deviceDetector';
import { activityTracker } from './utils/activityTracker';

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

function ForcePasswordChangeModal({ user, onChangePassword, onLogout }) {
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    try {
      await onChangePassword({ currentPassword, newPassword, confirmPassword });
    } catch (err) {
      setError(err.message || 'Could not update password.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-950/85 backdrop-blur-md flex items-center justify-center p-4">
      <div className="max-w-md w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8 space-y-5">
        <div className="text-center space-y-2">
          <div className="w-12 h-12 mx-auto rounded-2xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
            <KeyRound className="w-6 h-6" />
          </div>
          <h2 className="font-display text-xl font-black text-slate-900 dark:text-white">
            Password Update Required
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            An administrator requires you to set a new password for <strong>@{user.username}</strong> before continuing.
          </p>
        </div>

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              Current Password
            </label>
            <input
              type="password"
              required
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              New Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
              Confirm New Password
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>
          <div className="flex gap-2.5 pt-1">
            <button
              type="button"
              onClick={onLogout}
              className="px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs font-bold cursor-pointer"
            >
              Sign Out
            </button>
            <button
              type="submit"
              disabled={busy}
              className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-xs cursor-pointer"
            >
              {busy ? 'Updating...' : 'Save New Password'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function AppShell({ onOpenAdmin }) {
  const { user, authToken, activePlayer, changePassword, logout } = useAuth();
  const { room, connected, joinRoom, rematch, restartMatch, leaveRoom, announcement, dismissAnnouncement } = useSocket();

  const [screen, setScreen] = useState('home');
  const [modeTab, setModeTab] = useState('single');
  const [slModeTab, setSlModeTab] = useState('online');
  const [roomGameType, setRoomGameType] = useState('ludo');
  const [authTab, setAuthTab] = useState('login');
  const [resetToken, setResetToken] = useState('');
  const [inviteCode, setInviteCode] = useState('');

  // Independent Ludo game state
  const [localGameState, setLocalGameState] = useState(null);
  const [localConfig, setLocalConfig] = useState(null);
  const [finishedState, setFinishedState] = useState(null);
  const [isOnlineMatch, setIsOnlineMatch] = useState(false);

  // Independent Snake and Ladders game state
  const [localSLState, setLocalSLState] = useState(null);
  const [localSLConfig, setLocalSLConfig] = useState(null);
  const [finishedSLState, setFinishedSLState] = useState(null);
  const [isOnlineSLMatch, setIsOnlineSLMatch] = useState(false);

  const navHistoryRef = useRef([]);
  const currentViewRef = useRef({ screen: 'home', modeTab: 'single', authTab: 'login' });

  useEffect(() => {
    currentViewRef.current = { screen, modeTab, authTab };
  }, [screen, modeTab, authTab]);

  // Automatic non-invasive device detection on website load & user login sync
  useEffect(() => {
    let cancelled = false;
    const sessionKey = 'ludo_royale_visit_tracked';

    detectDeviceInfo()
      .then((info) => {
        if (cancelled) return;
        const alreadyTrackedThisSession = sessionStorage.getItem(sessionKey) === '1';
        if (!alreadyTrackedThisSession) {
          sessionStorage.setItem(sessionKey, '1');
        }
        const headers = { 'Content-Type': 'application/json' };
        if (authToken) headers.Authorization = `Bearer ${authToken}`;
        return fetch('/api/visitors/track', {
          method: 'POST',
          headers,
          body: JSON.stringify({
            ...info,
            syncOnly: alreadyTrackedThisSession,
          }),
        });
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [user?.id, authToken]);

  // Automatic visitor duration & page-wise activity tracking
  useEffect(() => {
    activityTracker.setAuthToken(authToken);
    activityTracker.start(screen, authToken);
  }, [authToken]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    activityTracker.setPage(screen);
  }, [screen]);

  const navigate = useCallback((nextScreen, opts = {}) => {
    if (nextScreen === 'admin') {
      onOpenAdmin?.();
      return;
    }
    const cur = currentViewRef.current;
    if (nextScreen === 'home') {
      navHistoryRef.current = [];
    } else if (cur.screen !== nextScreen && !opts.skipHistory) {
      navHistoryRef.current = [...navHistoryRef.current.slice(-19), { ...cur }];
    }
    if (opts.tab) {
      if (nextScreen === 'sl-modes') setSlModeTab(opts.tab);
      else setModeTab(opts.tab);
    }
    if (opts.gameType) setRoomGameType(opts.gameType);
    if (opts.authTab) setAuthTab(opts.authTab);
    else if (nextScreen === 'auth') setAuthTab('login');
    if (opts.code) setInviteCode(opts.code);
    setScreen(nextScreen);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [onOpenAdmin]);

  const goBack = useCallback(() => {
    const prev = navHistoryRef.current[navHistoryRef.current.length - 1];
    if (!prev) {
      navHistoryRef.current = [];
      setScreen('home');
      window.scrollTo({ top: 0, behavior: 'smooth' });
      return;
    }
    navHistoryRef.current = navHistoryRef.current.slice(0, -1);
    if (prev.modeTab) setModeTab(prev.modeTab);
    if (prev.authTab) setAuthTab(prev.authTab);
    setScreen(prev.screen || 'home');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  // Support shareable invite links (/?room=ABCDEF) & password reset links (/?resetToken=...)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const rToken = params.get('resetToken');
    if (rToken) {
      setResetToken(rToken.trim());
      setScreen('auth');
      return;
    }
    const code = params.get('room');
    if (code) {
      const clean = code.trim().toUpperCase();
      const guessedType = clean.startsWith('SL') ? 'snake_ladders' : 'ludo';
      setInviteCode(clean);
      setRoomGameType(guessedType);
      setScreen('join-room');
      if (connected) {
        joinRoom(clean)
          .then((res) => {
            window.history.replaceState({}, '', '/');
            const isSL = res.room?.gameType === 'snake_ladders';
            if (isSL) {
              setRoomGameType('snake_ladders');
              setIsOnlineSLMatch(true);
              setScreen(res.room?.status === 'PLAYING' ? 'sl-board' : 'sl-lobby');
            } else {
              setRoomGameType('ludo');
              setIsOnlineMatch(true);
              setScreen(res.room?.status === 'PLAYING' ? 'board' : 'lobby');
            }
          })
          .catch(() => {
            // Stay on join-room screen with code prefilled
          });
      }
    }
  }, [connected, joinRoom]);

  // Keep online screens synced automatically for both Ludo and Snake & Ladders
  useEffect(() => {
    if (!room) return;
    if (room.gameType === 'snake_ladders') {
      if (['sl-lobby', 'sl-board', 'sl-result'].includes(screen)) {
        setIsOnlineSLMatch(true);
        if (room.status === 'WAITING' && (screen === 'sl-board' || screen === 'sl-result')) {
          setScreen('sl-lobby');
        } else if (room.status === 'PLAYING' && (screen === 'sl-lobby' || screen === 'sl-result')) {
          setScreen('sl-board');
        }
      }
    } else if (['lobby', 'board', 'result'].includes(screen)) {
      setIsOnlineMatch(true);
      if (room.status === 'WAITING' && (screen === 'board' || screen === 'result')) {
        setScreen('lobby');
      } else if (room.status === 'PLAYING' && (screen === 'lobby' || screen === 'result')) {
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

  // Snake and Ladders isolated lifecycle handlers
  const startLocalSLGame = useCallback(({ mode, players }) => {
    setIsOnlineSLMatch(false);
    setLocalSLConfig({ mode, players });
    setLocalSLState(createSnakeLaddersGameState({ mode, players }));
    setFinishedSLState(null);
    setScreen('sl-board');
  }, []);

  const handleSLMatchFinished = useCallback((finalState) => {
    setFinishedSLState(finalState);
    setScreen('sl-result');
  }, []);

  const handleSLPlayAgainLocal = useCallback(() => {
    if (localSLConfig) {
      startLocalSLGame(localSLConfig);
    } else {
      setScreen('sl-modes');
    }
  }, [localSLConfig, startLocalSLGame]);

  const handleSLPlayAgainOnline = useCallback(
    async (isHost) => {
      if (isHost) {
        await restartMatch();
        setScreen('sl-board');
      } else {
        await rematch();
        setScreen('sl-lobby');
      }
    },
    [restartMatch, rematch]
  );

  const handleSLReturnLobbyOnline = useCallback(async () => {
    if (isOnlineSLMatch || room?.gameType === 'snake_ladders') {
      try {
        await rematch();
        setScreen('sl-lobby');
      } catch {
        setScreen('sl-modes', { tab: 'online' });
      }
    } else {
      setScreen('sl-modes', { tab: 'local' });
    }
  }, [isOnlineSLMatch, room?.gameType, rematch]);

  const handleSLExitMatch = useCallback(() => {
    setLocalSLState(null);
    setIsOnlineSLMatch(false);
    setScreen('sl-modes');
  }, []);

  const handleSLResultGoHome = useCallback(async () => {
    if (isOnlineSLMatch && room?.gameType === 'snake_ladders') {
      await leaveRoom();
    }
    setLocalSLState(null);
    setFinishedSLState(null);
    setIsOnlineSLMatch(false);
    setScreen('home');
  }, [isOnlineSLMatch, room?.gameType, leaveRoom]);

  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 transition-colors duration-200 flex flex-col">
      <Navbar screen={screen} navigate={navigate} />

      {!(screen === 'auth' && authTab === 'register') && (
        <LocationConsentBanner variant="banner" authToken={authToken || ''} />
      )}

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
        {screen === 'home' && <GameHubScreen navigate={navigate} />}
        {screen === 'ludo-home' && (
          <WelcomeScreen navigate={navigate} onQuickSingle={handleQuickSingle} />
        )}
        {screen === 'auth' && (
          <AuthScreen
            initialTab={authTab}
            resetToken={resetToken}
            onClearResetToken={() => setResetToken('')}
            navigate={navigate}
          />
        )}
        {screen === 'modes' && (
          <ModeSelectScreen
            initialTab={modeTab}
            navigate={navigate}
            onStartLocalGame={startLocalGame}
          />
        )}
        {screen === 'create-room' && (
          <CreateRoomScreen gameType={roomGameType} navigate={navigate} />
        )}
        {screen === 'join-room' && (
          <JoinRoomScreen initialCode={inviteCode} gameType={roomGameType} navigate={navigate} />
        )}
        {screen === 'lobby' && (
          <LobbyScreen
            gameType="ludo"
            navigate={(s, opts) => {
              if (s === 'board') setIsOnlineMatch(true);
              navigate(s, opts);
            }}
          />
        )}
        {screen === 'board' && (
          <GameBoardScreen
            isOnline={isOnlineMatch || Boolean(room && room.gameType !== 'snake_ladders' && room.status === 'PLAYING')}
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

        {/* Snake and Ladders Routes */}
        {screen === 'sl-modes' && (
          <SnakeLaddersModeScreen
            initialTab={slModeTab}
            navigate={navigate}
            onBack={goBack}
            onStartLocalGame={startLocalSLGame}
          />
        )}
        {screen === 'sl-lobby' && (
          <LobbyScreen
            gameType="snake_ladders"
            navigate={(s, opts) => {
              if (s === 'sl-board') setIsOnlineSLMatch(true);
              navigate(s, opts);
            }}
          />
        )}
        {screen === 'sl-board' && (
          <SnakeLaddersBoardScreen
            isOnline={isOnlineSLMatch || Boolean(room && room.gameType === 'snake_ladders' && room.status === 'PLAYING')}
            localState={localSLState}
            setLocalState={setLocalSLState}
            onRestartLocal={handleSLPlayAgainLocal}
            onMatchFinished={handleSLMatchFinished}
            onExitMatch={handleSLExitMatch}
          />
        )}
        {screen === 'sl-result' && (
          <SnakeLaddersResultScreen
            finishedState={finishedSLState}
            isOnline={isOnlineSLMatch}
            onPlayAgainLocal={handleSLPlayAgainLocal}
            onPlayAgainOnline={handleSLPlayAgainOnline}
            onReturnLobbyOnline={handleSLReturnLobbyOnline}
            onGoHome={handleSLResultGoHome}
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

      {user?.mustChangePassword && (
        <ForcePasswordChangeModal
          user={user}
          onChangePassword={changePassword}
          onLogout={logout}
        />
      )}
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
