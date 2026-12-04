import React from 'react';
import {
  Home,
  Gamepad2,
  History,
  User,
  Settings,
  Sun,
  Moon,
  Volume2,
  VolumeX,
  Wifi,
  WifiOff,
  LogIn,
  ShieldCheck,
  GitFork,
} from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import AvatarBadge from './AvatarBadge';
import { soundManager } from '../utils/soundManager';

export default function Navbar({ screen, navigate }) {
  const { settings, toggleTheme, updateSettings } = useSettings();
  const { activePlayer, isAuthenticated } = useAuth();
  const { connected, room } = useSocket();

  const navItems = [
    { id: 'home', label: 'Home', icon: Home },
    {
      id: 'ludo-home',
      label: 'Ludo',
      icon: Gamepad2,
      match: ['ludo-home', 'modes', 'create-room', 'join-room', 'lobby', 'board', 'result'],
    },
    {
      id: 'sl-modes',
      label: 'S&L',
      fullLabel: 'Snake & Ladders',
      icon: GitFork,
      match: ['sl-modes', 'sl-lobby', 'sl-board', 'sl-result'],
    },
    { id: 'history', label: 'History', icon: History },
    { id: 'profile', label: 'Profile', icon: User },
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'admin', label: 'Admin', icon: ShieldCheck },
  ];

  const handleNav = (id, opts) => {
    soundManager.playClick();
    navigate(id, opts);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-slate-200/80 dark:border-slate-800/80 bg-white/85 dark:bg-slate-950/85 backdrop-blur-xl">
      <div className="max-w-7xl mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-3">
        {/* Brand */}
        <button
          onClick={() => handleNav('home')}
          className="flex items-center gap-2.5 group cursor-pointer"
        >
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 flex items-center justify-center shadow-lg shadow-orange-500/25 group-hover:scale-105 transition-transform">
            <span className="text-xl">🎲</span>
          </div>
          <div className="text-left">
            <div className="font-display font-extrabold text-lg leading-none tracking-tight text-slate-900 dark:text-white">
              LUDO <span className="text-amber-500">ROYALE</span>
            </div>
            <div className="text-[11px] font-medium text-slate-500 dark:text-slate-400 hidden sm:block">
              Classic & Online Arena • Admin: <span className="font-bold text-amber-500">AMAN</span>
            </div>
          </div>
        </button>

        {/* Desktop Nav */}
        <nav className="hidden md:flex items-center gap-1 bg-slate-100 dark:bg-slate-900/90 p-1 rounded-2xl border border-slate-200/70 dark:border-slate-800">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = item.match ? item.match.includes(screen) : screen === item.id;
            return (
              <button
                key={item.id}
                onClick={() => handleNav(item.id)}
                className={`flex items-center gap-2 px-3 py-2 rounded-xl text-sm font-semibold transition-all cursor-pointer ${
                  active
                    ? 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-sm'
                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.fullLabel || item.label}</span>
              </button>
            );
          })}
        </nav>

        {/* Right Controls */}
        <div className="flex items-center gap-2">
          {room &&
            !['board', 'lobby', 'sl-board', 'sl-lobby'].includes(screen) && (
              <button
                onClick={() => {
                  const isSLRoom = room.gameType === 'snake_ladders';
                  const target =
                    room.status === 'PLAYING'
                      ? isSLRoom
                        ? 'sl-board'
                        : 'board'
                      : isSLRoom
                      ? 'sl-lobby'
                      : 'lobby';
                  handleNav(target);
                }}
                className="hidden sm:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 border border-emerald-500/30 text-xs font-bold animate-pulse cursor-pointer"
              >
                <span className="w-2 h-2 rounded-full bg-emerald-500" />
                Rejoin {room.code}
              </button>
            )}

          <div
            className={`hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl text-xs font-semibold border ${
              connected
                ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20'
                : 'bg-rose-500/10 text-rose-500 border-rose-500/20'
            }`}
            title={connected ? 'Online server connected' : 'Offline / reconnecting'}
          >
            {connected ? <Wifi className="w-3.5 h-3.5" /> : <WifiOff className="w-3.5 h-3.5" />}
            <span className="hidden lg:inline">{connected ? 'Online' : 'Offline'}</span>
          </div>

          <button
            onClick={() => {
              soundManager.playClick();
              updateSettings({ soundEnabled: !settings.soundEnabled });
            }}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
            title={settings.soundEnabled ? 'Mute sound' : 'Enable sound'}
          >
            {settings.soundEnabled ? <Volume2 className="w-4 h-4" /> : <VolumeX className="w-4 h-4" />}
          </button>

          <button
            onClick={() => {
              soundManager.playClick();
              toggleTheme();
            }}
            className="p-2 rounded-xl bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
            title="Toggle theme"
          >
            {settings.theme === 'dark' ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4" />}
          </button>

          {!isAuthenticated ? (
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => handleNav('auth', { authTab: 'login' })}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 text-slate-800 dark:text-slate-200 font-bold text-xs sm:text-sm hover:bg-slate-200 dark:hover:bg-slate-800 transition cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span className="hidden sm:inline">Sign In</span>
              </button>
              <button
                onClick={() => handleNav('auth', { authTab: 'register' })}
                className="flex items-center gap-1.5 px-3 py-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-500 text-slate-950 font-bold text-xs sm:text-sm shadow-md shadow-amber-500/20 hover:brightness-105 transition cursor-pointer"
              >
                <span>Register</span>
              </button>
            </div>
          ) : (
            <button
              onClick={() => handleNav('profile')}
              className="flex items-center gap-2 pl-1.5 pr-3 py-1 rounded-2xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500/50 transition cursor-pointer"
            >
              <AvatarBadge avatarId={activePlayer.avatar} size="xs" />
              <span className="text-xs font-bold text-slate-800 dark:text-slate-200 hidden sm:inline max-w-[90px] truncate">
                {activePlayer.displayName}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Mobile Bottom-Friendly Sub-Nav */}
      <div className="flex md:hidden items-center justify-between sm:justify-around border-t border-slate-200/70 dark:border-slate-800/70 px-1.5 sm:px-2 py-1.5 bg-white/95 dark:bg-slate-950/95">
        {navItems.map((item) => {
          const Icon = item.icon;
          const active = item.match ? item.match.includes(screen) : screen === item.id;
          return (
            <button
              key={item.id}
              onClick={() => handleNav(item.id)}
              className={`flex flex-col items-center gap-0.5 px-1.5 sm:px-2.5 py-1 rounded-xl text-[10px] sm:text-[11px] font-semibold transition cursor-pointer ${
                active
                  ? 'text-amber-500'
                  : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-4 h-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>
    </header>
  );
}
