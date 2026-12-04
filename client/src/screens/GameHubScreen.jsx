import React from 'react';
import {
  Play,
  Trophy,
  Users,
  Globe,
  Sparkles,
  Crown,
  Gamepad2,
  Shuffle,
  Volume2,
  ShieldCheck,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { useSocket } from '../context/SocketContext';
import AvatarBadge from '../components/AvatarBadge';
import { soundManager } from '../utils/soundManager';

function LudoThumbnail() {
  return (
    <div className="relative h-52 sm:h-56 w-full overflow-hidden rounded-2xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border border-white/10 flex items-center justify-center p-4">
      <div className="absolute -top-12 -right-12 w-36 h-36 rounded-full bg-amber-500/25 blur-2xl pointer-events-none" />
      <div className="absolute -bottom-12 -left-12 w-36 h-36 rounded-full bg-rose-500/20 blur-2xl pointer-events-none" />

      <div className="relative w-36 h-36 sm:w-40 sm:h-40 rounded-2xl bg-slate-950/90 p-2 border border-white/15 shadow-2xl grid grid-cols-2 grid-rows-2 gap-1.5 group-hover:scale-105 transition-transform duration-300">
        <div className="rounded-lg bg-gradient-to-br from-rose-500 to-red-600 p-1.5 grid grid-cols-2 gap-1 shadow-inner">
          <span className="rounded-full bg-white/90 shadow-sm" />
          <span className="rounded-full bg-white/90 shadow-sm" />
          <span className="rounded-full bg-white/90 shadow-sm" />
          <span className="rounded-full bg-white/90 shadow-sm" />
        </div>
        <div className="rounded-lg bg-gradient-to-br from-emerald-400 to-green-600 p-1.5 grid grid-cols-2 gap-1 shadow-inner">
          <span className="rounded-full bg-white/90 shadow-sm" />
          <span className="rounded-full bg-white/90 shadow-sm" />
          <span className="rounded-full bg-white/90 shadow-sm" />
          <span className="rounded-full bg-white/90 shadow-sm" />
        </div>
        <div className="rounded-lg bg-gradient-to-br from-sky-400 to-blue-600 p-1.5 grid grid-cols-2 gap-1 shadow-inner">
          <span className="rounded-full bg-white/90 shadow-sm" />
          <span className="rounded-full bg-white/90 shadow-sm" />
          <span className="rounded-full bg-white/90 shadow-sm" />
          <span className="rounded-full bg-white/90 shadow-sm" />
        </div>
        <div className="rounded-lg bg-gradient-to-br from-amber-300 to-amber-500 p-1.5 grid grid-cols-2 gap-1 shadow-inner">
          <span className="rounded-full bg-white/90 shadow-sm" />
          <span className="rounded-full bg-white/90 shadow-sm" />
          <span className="rounded-full bg-white/90 shadow-sm" />
          <span className="rounded-full bg-white/90 shadow-sm" />
        </div>

        <div className="absolute inset-0 flex items-center justify-center pointer-events-none">
          <div className="w-12 h-12 rounded-xl bg-gradient-to-br from-amber-300 via-orange-400 to-rose-500 border-2 border-white shadow-xl flex items-center justify-center rotate-6 group-hover:rotate-12 transition-transform">
            <Crown className="w-6 h-6 text-slate-950" />
          </div>
        </div>
      </div>

      <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-amber-500/20 border border-amber-400/30 text-amber-300 text-[11px] font-bold">
        <span>🎲</span>
        <span>Classic Arena</span>
      </div>
      <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-sm border border-white/10 text-[11px] font-bold text-slate-200">
        1–4 Players
      </div>
    </div>
  );
}

function SnakeLaddersThumbnail() {
  return (
    <div className="relative h-52 sm:h-56 w-full overflow-hidden rounded-2xl bg-gradient-to-br from-emerald-950 via-slate-900 to-teal-950 border border-emerald-400/20 flex items-center justify-center p-4">
      <div className="absolute -top-12 -left-12 w-36 h-36 rounded-full bg-emerald-500/20 blur-2xl pointer-events-none" />
      <div className="absolute -bottom-12 -right-12 w-36 h-36 rounded-full bg-amber-500/20 blur-2xl pointer-events-none" />

      {/* Stylized 10x10 Miniature Board Artwork with Ladder & Wavy Snake */}
      <div className="relative w-44 h-40 sm:w-48 sm:h-44 rounded-2xl bg-slate-950/90 border-2 border-emerald-400/30 p-2 shadow-2xl overflow-hidden group-hover:scale-105 transition-transform duration-300">
        {/* Mini 5x5 colorful checkerboard preview */}
        <div className="grid grid-cols-5 grid-rows-5 w-full h-full gap-0.5 rounded-xl overflow-hidden">
          {Array.from({ length: 25 }).map((_, i) => {
            const colors = [
              'bg-amber-400/20',
              'bg-emerald-400/20',
              'bg-sky-400/20',
              'bg-rose-400/20',
            ];
            return (
              <div
                key={i}
                className={`${colors[(i + Math.floor(i / 5)) % colors.length]} flex items-center justify-center text-[8px] font-bold text-white/45`}
              >
                {i === 0 ? '100' : i === 20 ? '1' : ''}
              </div>
            );
          })}
        </div>

        {/* SVG Ladder + Colorful Snake Overlay */}
        <svg viewBox="0 0 200 170" className="absolute inset-0 w-full h-full pointer-events-none">
          {/* Wooden / Gold Ladder */}
          <g stroke="#fbbf24" strokeWidth="4" strokeLinecap="round">
            <line x1="42" y1="142" x2="88" y2="36" />
            <line x1="62" y1="148" x2="108" y2="42" />
            <line x1="47" y1="126" x2="67" y2="132" strokeWidth="3" />
            <line x1="56" y1="104" x2="76" y2="110" strokeWidth="3" />
            <line x1="66" y1="82" x2="86" y2="88" strokeWidth="3" />
            <line x1="76" y1="60" x2="96" y2="66" strokeWidth="3" />
          </g>

          {/* Coiled Colorful Snake */}
          <path
            d="M 156 26 C 190 58, 108 82, 152 114 C 174 130, 134 146, 118 148"
            fill="none"
            stroke="#fb7185"
            strokeWidth="12"
            strokeLinecap="round"
          />
          <path
            d="M 156 26 C 190 58, 108 82, 152 114 C 174 130, 134 146, 118 148"
            fill="none"
            stroke="#fde047"
            strokeWidth="4"
            strokeDasharray="6 10"
            strokeLinecap="round"
          />
          {/* Snake Head */}
          <circle cx="155" cy="25" r="9" fill="#f43f5e" stroke="#fff" strokeWidth="1.5" />
          <circle cx="152" cy="23" r="2.2" fill="#fff" />
          <circle cx="158" cy="23" r="2.2" fill="#fff" />

          {/* Two Colorful Tokens on the Board */}
          <circle cx="48" cy="144" r="8" fill="#ef4444" stroke="#ffffff" strokeWidth="2" />
          <circle cx="100" cy="40" r="8" fill="#3b82f6" stroke="#ffffff" strokeWidth="2" />
        </svg>
      </div>

      <div className="absolute top-3 left-3 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-500/20 border border-emerald-400/30 text-emerald-300 text-[11px] font-bold">
        <span>🐍🪜</span>
        <span>Live 10×10 Arena</span>
      </div>
      <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/50 backdrop-blur-sm border border-white/10 text-[11px] font-bold text-slate-200">
        2–4 Players Online
      </div>
    </div>
  );
}

export default function GameHubScreen({ navigate }) {
  const { activePlayer, isAuthenticated } = useAuth();
  const { publicRooms } = useSocket();

  const ludoPublicCount = publicRooms.filter((r) => (r.gameType || 'ludo') === 'ludo').length;
  const slPublicCount = publicRooms.filter((r) => r.gameType === 'snake_ladders').length;

  return (
    <div className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-10 space-y-8 sm:space-y-10">
      {/* Arcade Hub Banner */}
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border border-white/10 p-6 sm:p-9 lg:p-11 text-white shadow-2xl">
        <div className="absolute -top-24 -right-24 w-72 h-72 rounded-full bg-amber-500/20 blur-3xl pointer-events-none" />
        <div className="absolute -bottom-24 -left-24 w-72 h-72 rounded-full bg-emerald-500/20 blur-3xl pointer-events-none" />

        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-6">
          <div className="space-y-3 max-w-2xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-white/10 border border-white/15 text-amber-300 text-xs font-bold uppercase tracking-wider">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Real-Time Multiplayer Game Hub</span>
            </div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-black tracking-tight leading-tight">
              Choose Your Board.{' '}
              <span className="bg-gradient-to-r from-amber-300 via-orange-400 to-emerald-400 bg-clip-text text-transparent">
                Play Together Live.
              </span>
            </h1>
            <p className="text-slate-300 text-sm sm:text-base leading-relaxed">
              Play classic <strong className="text-white">Ludo</strong> or challenge friends and random opponents in{' '}
              <strong className="text-emerald-300">Snake and Ladders</strong> — with private room codes, invite links, live chat, and cross-device sync.
            </p>
          </div>

          {/* Player Snapshot */}
          <div className="shrink-0 rounded-2xl bg-white/10 backdrop-blur-md border border-white/15 p-4 sm:min-w-[290px] space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <AvatarBadge avatarId={activePlayer.avatar} size="sm" />
                <div className="min-w-0">
                  <div className="font-display font-bold text-white text-sm truncate">
                    {activePlayer.displayName}
                  </div>
                  <div className="text-[11px] text-slate-300">
                    {isAuthenticated ? 'Registered Player' : 'Playing as Guest'}
                  </div>
                </div>
              </div>
              <button
                onClick={() => {
                  soundManager.playClick();
                  navigate(isAuthenticated ? 'profile' : 'auth');
                }}
                className="px-2.5 py-1.5 rounded-xl bg-white/10 hover:bg-white/20 text-[11px] font-bold text-amber-300 transition cursor-pointer shrink-0"
              >
                {isAuthenticated ? 'View Profile' : 'Sign In'}
              </button>
            </div>
            <div className="grid grid-cols-3 gap-2 text-center pt-1 border-t border-white/10">
              <div className="rounded-xl bg-slate-950/50 p-2 border border-white/10">
                <div className="text-base font-display font-extrabold text-amber-400">
                  {activePlayer.wins || 0}
                </div>
                <div className="text-[10px] text-slate-400 font-medium">Wins</div>
              </div>
              <div className="rounded-xl bg-slate-950/50 p-2 border border-white/10">
                <div className="text-base font-display font-extrabold text-emerald-400">
                  {activePlayer.gamesPlayed || 0}
                </div>
                <div className="text-[10px] text-slate-400 font-medium">Matches</div>
              </div>
              <div className="rounded-xl bg-slate-950/50 p-2 border border-white/10">
                <div className="text-base font-display font-extrabold text-sky-400">
                  {activePlayer.sixesRolled || 0}
                </div>
                <div className="text-[10px] text-slate-400 font-medium">Sixes</div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Two Featured Multiplayer Game Cards */}
      <section className="space-y-4">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="font-display text-2xl sm:text-3xl font-black text-slate-900 dark:text-white flex items-center gap-2.5">
              <Gamepad2 className="w-6 h-6 text-amber-500" />
              <span>Select a Multiplayer Game</span>
            </h2>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
              Both games run independently with dedicated rooms, synchronized dice, and live chat
            </p>
          </div>
          <button
            onClick={() => {
              soundManager.playClick();
              navigate('history');
            }}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-xs sm:text-sm font-bold text-amber-600 dark:text-amber-400 hover:border-amber-500/40 transition cursor-pointer"
          >
            <Trophy className="w-4 h-4" />
            <span>Match History</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-6 lg:gap-8">
          {/* Option 1: Ludo */}
          <article className="group rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-lg hover:shadow-2xl hover:border-amber-500/40 transition-all flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <LudoThumbnail />

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                    Ludo
                  </h3>
                  <span className="px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-600 dark:text-amber-400 text-[11px] font-extrabold uppercase tracking-wide">
                    Classic Favorite
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Roll the dice, capture opponent tokens outside safe stars, and race all four tokens home against Smart AI, friends locally, or online rooms.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  <Users className="w-3.5 h-3.5 text-amber-500" /> AI &amp; Pass-Play
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  <Globe className="w-3.5 h-3.5 text-sky-500" />
                  {ludoPublicCount > 0 ? `${ludoPublicCount} Open Room(s)` : 'Private & Public Rooms'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                soundManager.playClick();
                navigate('ludo-home');
              }}
              data-testid="play-ludo-btn"
              className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-amber-400 via-orange-500 to-rose-500 text-slate-950 font-display font-black text-base shadow-lg shadow-orange-500/25 hover:brightness-105 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>Play Now</span>
            </button>
          </article>

          {/* Option 2: Snake and Ladders */}
          <article className="group rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-lg hover:shadow-2xl hover:border-emerald-500/40 transition-all flex flex-col justify-between gap-5">
            <div className="space-y-4">
              <SnakeLaddersThumbnail />

              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <h3 className="font-display text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                    Snake and Ladders
                  </h3>
                  <span className="px-2.5 py-1 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-extrabold uppercase tracking-wide">
                    New Multiplayer
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                  Climb giant ladders, dodge cheeky snakes, and race to exact square 100! Play online with friends, match with random players, or pass-and-play locally.
                </p>
              </div>

              <div className="flex flex-wrap gap-2 text-xs font-semibold">
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  <Users className="w-3.5 h-3.5 text-emerald-500" /> Friends &amp; Local 2–4P
                </span>
                <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                  <Shuffle className="w-3.5 h-3.5 text-teal-500" />
                  {slPublicCount > 0 ? `${slPublicCount} Waiting Match` : 'Random Matchmaking'}
                </span>
              </div>
            </div>

            <button
              type="button"
              onClick={() => {
                soundManager.playClick();
                navigate('sl-modes');
              }}
              data-testid="play-snake-ladders-btn"
              className="w-full py-3.5 px-6 rounded-2xl bg-gradient-to-r from-emerald-400 via-green-500 to-teal-500 text-slate-950 font-display font-black text-base shadow-lg shadow-emerald-500/25 hover:brightness-105 active:scale-[0.98] transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Play className="w-5 h-5 fill-current" />
              <span>Play Now</span>
            </button>
          </article>
        </div>
      </section>

      {/* Platform Guarantees Strip */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-4 text-xs sm:text-sm">
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-emerald-500/15 text-emerald-500 flex items-center justify-center shrink-0">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-slate-900 dark:text-white">Server-Synced Rolls</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Authoritative turn &amp; dice checks prevent cheating</div>
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-500 flex items-center justify-center shrink-0">
            <Globe className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-slate-900 dark:text-white">Cross-Device Rooms</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Play seamlessly across phones, tablets &amp; laptops</div>
          </div>
        </div>
        <div className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center shrink-0">
            <Volume2 className="w-5 h-5" />
          </div>
          <div>
            <div className="font-bold text-slate-900 dark:text-white">Sound &amp; Animations</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Smooth token hops, climbs, slides &amp; mute toggle</div>
          </div>
        </div>
      </section>
    </div>
  );
}
