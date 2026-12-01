import React, { useState } from 'react';
import { Save, LogOut, LogIn, CheckCircle2, AlertCircle } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AVATARS } from '../utils/avatars';
import AvatarBadge from '../components/AvatarBadge';
import { soundManager } from '../utils/soundManager';

export default function ProfileScreen({ navigate }) {
  const { activePlayer, authToken, isAuthenticated, updateProfile, logout } = useAuth();
  const [displayName, setDisplayName] = useState(activePlayer.displayName || '');
  const [avatar, setAvatar] = useState(activePlayer.avatar || 'crown');
  const [savedMsg, setSavedMsg] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSave = async (e) => {
    e.preventDefault();
    setError('');
    setSavedMsg('');
    setBusy(true);
    soundManager.playClick();
    try {
      await updateProfile({ displayName, avatar });
      setSavedMsg('Profile updated!');
      setTimeout(() => setSavedMsg(''), 2500);
    } catch (err) {
      setError(err.message || 'Could not update profile');
    } finally {
      setBusy(false);
    }
  };

  const winRate =
    activePlayer.gamesPlayed > 0
      ? Math.round((activePlayer.wins / activePlayer.gamesPlayed) * 100)
      : 0;

  return (
    <div className="max-w-3xl mx-auto px-4 py-8 space-y-6">
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4">
            {isAuthenticated && activePlayer.hasPhoto && authToken ? (
              <img
                src={`/api/users/${encodeURIComponent(activePlayer.id)}/photo?token=${encodeURIComponent(authToken)}`}
                alt={activePlayer.fullName || activePlayer.displayName}
                className="w-20 h-20 rounded-2xl object-cover shadow-lg ring-2 ring-amber-400/70"
              />
            ) : (
              <AvatarBadge avatarId={avatar} size="xl" />
            )}
            <div>
              <h1 className="font-display text-2xl sm:text-3xl font-black text-slate-900 dark:text-white">
                {activePlayer.fullName || activePlayer.displayName}
              </h1>
              <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
                {isAuthenticated
                  ? `@${activePlayer.username}${activePlayer.email ? ` • ${activePlayer.email}` : ''}`
                  : 'Guest Profile (Sign in to sync across sessions)'}
              </p>
              {isAuthenticated && activePlayer.mobile && (
                <p className="text-xs text-slate-400 mt-0.5">📱 {activePlayer.mobile}</p>
              )}
            </div>
          </div>

          {isAuthenticated ? (
            <button
              onClick={() => {
                soundManager.playClick();
                logout();
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-rose-500/10 text-rose-500 font-bold text-xs hover:bg-rose-500/20 transition cursor-pointer"
            >
              <LogOut className="w-4 h-4" /> Sign Out
            </button>
          ) : (
            <button
              onClick={() => {
                soundManager.playClick();
                navigate('auth');
              }}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-xs shadow cursor-pointer"
            >
              <LogIn className="w-4 h-4" /> Sign In / Register
            </button>
          )}
        </div>

        {/* Summary Stats */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {[
            { label: 'Games Played', value: activePlayer.gamesPlayed || 0 },
            { label: 'Total Wins', value: activePlayer.wins || 0 },
            { label: 'Win Rate', value: `${winRate}%` },
            { label: 'Captures', value: activePlayer.captures || 0 },
          ].map((s) => (
            <div
              key={s.label}
              className="rounded-2xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 p-4 text-center"
            >
              <div className="font-display text-2xl font-black text-amber-500">{s.value}</div>
              <div className="text-xs font-semibold text-slate-500 dark:text-slate-400 mt-0.5">{s.label}</div>
            </div>
          ))}
        </div>

        {/* Edit Profile Form */}
        <form onSubmit={handleSave} className="space-y-5 pt-2 border-t border-slate-200 dark:border-slate-800">
          {error && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 text-rose-500 text-xs font-bold">
              <AlertCircle className="w-4 h-4" /> {error}
            </div>
          )}
          {savedMsg && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 text-emerald-500 text-xs font-bold">
              <CheckCircle2 className="w-4 h-4" /> {savedMsg}
            </div>
          )}

          <div>
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-1.5">
              Display Name
            </label>
            <input
              type="text"
              required
              minLength={2}
              maxLength={24}
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-4 py-3 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-semibold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
            />
          </div>

          <div>
            <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-500 dark:text-slate-400 mb-2">
              Profile Avatar
            </label>
            <div className="grid grid-cols-6 sm:grid-cols-12 gap-2">
              {AVATARS.map((av) => (
                <button
                  key={av.id}
                  type="button"
                  onClick={() => {
                    soundManager.playClick();
                    setAvatar(av.id);
                  }}
                  className={`h-11 rounded-xl bg-gradient-to-br ${av.bg} flex items-center justify-center text-xl transition cursor-pointer ${
                    avatar === av.id ? 'ring-3 ring-amber-400 scale-110' : 'opacity-70 hover:opacity-100'
                  }`}
                  title={av.label}
                >
                  {av.emoji}
                </button>
              ))}
            </div>
          </div>

          <button
            type="submit"
            disabled={busy}
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-sm shadow-lg hover:brightness-105 disabled:opacity-60 transition cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{busy ? 'Saving...' : 'Save Profile Changes'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
