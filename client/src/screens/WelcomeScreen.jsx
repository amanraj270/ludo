import React from 'react';
import {
  Bot,
  Users,
  Globe,
  Trophy,
  Sparkles,
  ArrowRight,
  ShieldCheck,
  Zap,
  Volume2,
  ArrowLeft,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import AvatarBadge from '../components/AvatarBadge';
import { soundManager } from '../utils/soundManager';

export default function WelcomeScreen({ navigate, onQuickSingle }) {
  const { activePlayer, isAuthenticated } = useAuth();

  const features = [
    {
      icon: Bot,
      title: 'Smart AI Opponents',
      desc: 'Challenge 1 to 3 tactical bots across Easy, Medium, and Hard difficulty levels.',
      color: 'from-amber-400 to-orange-500',
      action: () => {
        soundManager.playClick();
        navigate('modes', { tab: 'single' });
      },
    },
    {
      icon: Users,
      title: 'Local Pass & Play',
      desc: 'Play with 2, 3, or 4 friends on one screen with custom names and colors.',
      color: 'from-emerald-400 to-teal-600',
      action: () => {
        soundManager.playClick();
        navigate('modes', { tab: 'local' });
      },
    },
    {
      icon: Globe,
      title: 'Real-Time Online Rooms',
      desc: 'Create private or public rooms, invite friends via code or link, and chat live.',
      color: 'from-sky-400 to-indigo-600',
      action: () => {
        soundManager.playClick();
        navigate('modes', { tab: 'online' });
      },
    },
  ];

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-10">
      <div className="flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => {
            soundManager.playClick();
            navigate('home');
          }}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-amber-500/40 text-xs sm:text-sm font-bold text-slate-700 dark:text-slate-200 transition cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to All Games</span>
        </button>
        <span className="text-xs font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
          🎲 Ludo Arena
        </span>
      </div>

      {/* Hero Section */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border border-white/10 p-6 sm:p-10 lg:p-14 text-white shadow-2xl">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-indigo-500/20 blur-3xl pointer-events-none" />

        <div className="relative grid lg:grid-cols-12 gap-8 items-center">
          <div className="lg:col-span-7 space-y-6">
            <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white/10 border border-white/15 text-amber-300 text-xs font-bold tracking-wide uppercase">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Real-Time Multiplayer & Tactical AI</span>
            </div>

            <h1 className="font-display text-4xl sm:text-5xl lg:text-6xl font-black tracking-tight leading-[1.08]">
              Roll the Dice.{' '}
              <span className="bg-gradient-to-r from-amber-300 via-orange-400 to-rose-400 bg-clip-text text-transparent">
                Rule the Board.
              </span>
            </h1>

            <p className="text-slate-300 text-base sm:text-lg max-w-xl leading-relaxed">
              Experience classic Ludo reimagined with a crisp 3D board, smooth token hops, smart AI challengers, and instant cross-device multiplayer rooms.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <button
                onClick={() => {
                  soundManager.playClick();
                  navigate('modes');
                }}
                className="flex items-center gap-2 px-6 py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-base shadow-xl shadow-orange-500/30 hover:brightness-105 active:scale-95 transition cursor-pointer"
              >
                <span>Play Now</span>
                <ArrowRight className="w-5 h-5" />
              </button>

              <button
                onClick={() => {
                  soundManager.playClick();
                  navigate('join-room');
                }}
                className="flex items-center gap-2 px-5 py-3.5 rounded-2xl bg-white/10 hover:bg-white/15 border border-white/20 text-white font-bold text-base transition cursor-pointer"
              >
                <Globe className="w-4 h-4 text-sky-300" />
                <span>Join with Code</span>
              </button>

              <button
                onClick={() => {
                  soundManager.playClick();
                  onQuickSingle?.();
                }}
                className="px-4 py-3.5 rounded-2xl text-amber-300 hover:bg-white/10 font-bold text-sm transition cursor-pointer"
              >
                Quick Match vs AI →
              </button>
            </div>
          </div>

          {/* Right Hero Visual Card */}
          <div className="lg:col-span-5">
            <div className="rounded-3xl bg-white/10 backdrop-blur-md border border-white/15 p-5 space-y-5 shadow-xl">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <AvatarBadge avatarId={activePlayer.avatar} size="md" />
                  <div>
                    <div className="font-display font-bold text-white text-base">
                      {activePlayer.displayName}
                    </div>
                    <div className="text-xs text-slate-300">
                      {isAuthenticated ? 'Registered Player' : 'Playing as Guest'}
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => {
                    soundManager.playClick();
                    navigate(isAuthenticated ? 'profile' : 'auth');
                  }}
                  className="px-3 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-amber-300 transition cursor-pointer"
                >
                  {isAuthenticated ? 'View Profile' : 'Sign In / Save Stats'}
                </button>
              </div>

              <div className="grid grid-cols-3 gap-2.5 text-center">
                <div className="rounded-2xl bg-slate-950/50 p-3 border border-white/10">
                  <div className="text-xl font-display font-extrabold text-amber-400">
                    {activePlayer.wins || 0}
                  </div>
                  <div className="text-[11px] text-slate-400 font-medium">Wins</div>
                </div>
                <div className="rounded-2xl bg-slate-950/50 p-3 border border-white/10">
                  <div className="text-xl font-display font-extrabold text-emerald-400">
                    {activePlayer.gamesPlayed || 0}
                  </div>
                  <div className="text-[11px] text-slate-400 font-medium">Matches</div>
                </div>
                <div className="rounded-2xl bg-slate-950/50 p-3 border border-white/10">
                  <div className="text-xl font-display font-extrabold text-sky-400">
                    {activePlayer.captures || 0}
                  </div>
                  <div className="text-[11px] text-slate-400 font-medium">Captures</div>
                </div>
              </div>

              <div className="flex items-center justify-between text-xs text-slate-300 pt-1 border-t border-white/10">
                <span className="flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-emerald-400" /> Server-verified rolls
                </span>
                <span className="flex items-center gap-1.5">
                  <Zap className="w-4 h-4 text-amber-400" /> Reconnect safe
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 3 Game Modes Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            Choose How You Play
          </h2>
          <button
            onClick={() => {
              soundManager.playClick();
              navigate('history');
            }}
            className="flex items-center gap-1.5 text-sm font-bold text-amber-600 dark:text-amber-400 hover:underline cursor-pointer"
          >
            <Trophy className="w-4 h-4" />
            <span>Match History</span>
          </button>
        </div>

        <div className="grid md:grid-cols-3 gap-5">
          {features.map((f) => {
            const Icon = f.icon;
            return (
              <button
                key={f.title}
                onClick={f.action}
                className="group text-left rounded-3xl p-6 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-sm hover:shadow-xl hover:-translate-y-1 transition-all cursor-pointer"
              >
                <div
                  className={`w-12 h-12 rounded-2xl bg-gradient-to-br ${f.color} flex items-center justify-center text-white shadow-lg mb-4 group-hover:scale-110 transition-transform`}
                >
                  <Icon className="w-6 h-6" />
                </div>
                <h3 className="font-display text-xl font-bold text-slate-900 dark:text-white mb-2">
                  {f.title}
                </h3>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed mb-4">
                  {f.desc}
                </p>
                <span className="inline-flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400">
                  Launch Mode <ArrowRight className="w-3.5 h-3.5 group-hover:translate-x-1 transition-transform" />
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Quick Rules Highlights */}
      <section className="rounded-3xl bg-slate-100 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-800 p-6 sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
          <h3 className="font-display text-lg font-bold text-slate-900 dark:text-white">
            Official Ludo Rules Included
          </h3>
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400">
            <Volume2 className="w-4 h-4 text-amber-500" /> Full audio & 3D dice effects
          </span>
        </div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs sm:text-sm text-slate-600 dark:text-slate-300">
          <div className="rounded-2xl bg-white dark:bg-slate-900 p-4 border border-slate-200/70 dark:border-slate-800">
            <div className="font-bold text-slate-900 dark:text-white mb-1">🎲 Roll a 6 to Enter</div>
            Roll a 6 to deploy a token from your home yard and earn a bonus roll.
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 p-4 border border-slate-200/70 dark:border-slate-800">
            <div className="font-bold text-slate-900 dark:text-white mb-1">⚔️ Capture Opponents</div>
            Land on a rival token outside safe zones to send it back and gain a bonus turn.
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 p-4 border border-slate-200/70 dark:border-slate-800">
            <div className="font-bold text-slate-900 dark:text-white mb-1">⭐ 8 Safe Zones</div>
            Colored start squares and star tiles protect all tokens from capture.
          </div>
          <div className="rounded-2xl bg-white dark:bg-slate-900 p-4 border border-slate-200/70 dark:border-slate-800">
            <div className="font-bold text-slate-900 dark:text-white mb-1">👑 Exact Home Roll</div>
            Reach the center triangle by exact dice count. First to bring all 4 home wins!
          </div>
        </div>
      </section>
    </div>
  );
}
