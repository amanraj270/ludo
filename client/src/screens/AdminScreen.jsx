import React, { useCallback, useEffect, useState } from 'react';
import {
  ShieldCheck,
  Users,
  Radio,
  Trophy,
  Server,
  Trash2,
  RotateCcw,
  RefreshCw,
  Megaphone,
  XCircle,
  Send,
  LogOut,
  Search,
  Lock,
  Globe,
  AlertCircle,
  CheckCircle2,
  KeyRound,
} from 'lucide-react';
import { COLOR_META } from '@shared/ludoEngine';
import AvatarBadge from '../components/AvatarBadge';
import { soundManager } from '../utils/soundManager';

const ADMIN_TOKEN_KEY = 'ludo_royale_admin_token';

async function adminFetch(path, token, options = {}) {
  const res = await fetch(path, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed (${res.status})`);
    err.status = res.status;
    throw err;
  }
  return data;
}

export default function AdminScreen() {
  const [adminToken, setAdminToken] = useState(() => localStorage.getItem(ADMIN_TOKEN_KEY) || '');
  const [adminName, setAdminName] = useState('AMAN');
  const [passcode, setPasscode] = useState('');
  const [authError, setAuthError] = useState('');
  const [authBusy, setAuthBusy] = useState(false);

  const [tab, setTab] = useState('rooms'); // 'rooms' | 'users' | 'matches' | 'system'
  const [overview, setOverview] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [users, setUsers] = useState([]);
  const [matches, setMatches] = useState([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [globalText, setGlobalText] = useState('');
  const [roomMsgMap, setRoomMsgMap] = useState({});
  const [toast, setToast] = useState(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3200);
  };

  const loadAll = useCallback(async (tokenOverride) => {
    const tk = tokenOverride ?? adminToken;
    if (!tk) return;
    setLoading(true);
    try {
      const [ov, rm, us, mt] = await Promise.all([
        adminFetch('/api/admin/overview', tk),
        adminFetch('/api/admin/rooms', tk),
        adminFetch('/api/admin/users', tk),
        adminFetch('/api/admin/matches', tk),
      ]);
      setOverview(ov);
      setRooms(rm.rooms || []);
      setUsers(us.users || []);
      setMatches(mt.matches || []);
    } catch (err) {
      if (err.status === 401 || err.status === 403) {
        localStorage.removeItem(ADMIN_TOKEN_KEY);
        setAdminToken('');
      } else {
        showToast('error', err.message || 'Failed to load admin data');
      }
    } finally {
      setLoading(false);
    }
  }, [adminToken]);

  useEffect(() => {
    if (adminToken) {
      loadAll();
    }
  }, [adminToken, loadAll]);

  const handleAdminLogin = async (e) => {
    e.preventDefault();
    setAuthError('');
    setAuthBusy(true);
    soundManager.playClick();
    try {
      const data = await adminFetch('/api/admin/login', null, {
        method: 'POST',
        body: JSON.stringify({ name: adminName, passcode }),
      });
      localStorage.setItem(ADMIN_TOKEN_KEY, data.token);
      setAdminToken(data.token);
      setPasscode('');
    } catch (err) {
      setAuthError(err.message || 'Invalid Admin credentials');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = () => {
    soundManager.playClick();
    localStorage.removeItem(ADMIN_TOKEN_KEY);
    setAdminToken('');
    setOverview(null);
  };

  const handleGlobalBroadcast = async (e) => {
    e.preventDefault();
    const clean = globalText.trim();
    if (!clean) return;
    soundManager.playClick();
    try {
      await adminFetch('/api/admin/announce', adminToken, {
        method: 'POST',
        body: JSON.stringify({ message: clean }),
      });
      setGlobalText('');
      showToast('success', 'Global announcement sent to all online players!');
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleCloseRoom = async (code) => {
    soundManager.playClick();
    try {
      await adminFetch(`/api/admin/rooms/${encodeURIComponent(code)}/close`, adminToken, {
        method: 'POST',
      });
      showToast('success', `Closed room ${code}`);
      loadAll();
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleRoomBroadcast = async (code) => {
    const msg = (roomMsgMap[code] || '').trim();
    if (!msg) return;
    soundManager.playClick();
    try {
      await adminFetch(`/api/admin/rooms/${encodeURIComponent(code)}/broadcast`, adminToken, {
        method: 'POST',
        body: JSON.stringify({ message: msg }),
      });
      setRoomMsgMap((prev) => ({ ...prev, [code]: '' }));
      showToast('success', `Message sent to room ${code}`);
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleResetUserStats = async (id, name) => {
    soundManager.playClick();
    try {
      await adminFetch(`/api/admin/users/${encodeURIComponent(id)}/reset-stats`, adminToken, {
        method: 'POST',
      });
      showToast('success', `Reset stats for ${name}`);
      loadAll();
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleDeleteUser = async (id, name) => {
    soundManager.playClick();
    try {
      await adminFetch(`/api/admin/users/${encodeURIComponent(id)}`, adminToken, {
        method: 'DELETE',
      });
      showToast('success', `Deleted player ${name}`);
      loadAll();
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleDeleteMatch = async (id) => {
    soundManager.playClick();
    try {
      await adminFetch(`/api/admin/matches/${encodeURIComponent(id)}`, adminToken, {
        method: 'DELETE',
      });
      showToast('success', 'Match log deleted');
      loadAll();
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleChangePassword = async (e) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      showToast('error', 'New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      showToast('error', 'New password and confirmation do not match.');
      return;
    }
    setPwBusy(true);
    soundManager.playClick();
    try {
      await adminFetch('/api/admin/password', adminToken, {
        method: 'PUT',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      showToast('success', 'Admin password updated successfully!');
    } catch (err) {
      showToast('error', err.message || 'Could not update password');
    } finally {
      setPwBusy(false);
    }
  };

  // --- Admin Login Gate ---
  if (!adminToken) {
    return (
      <div className="max-w-md mx-auto px-4 py-12">
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8 space-y-6">
          <div className="text-center space-y-2">
            <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 flex items-center justify-center shadow-lg shadow-orange-500/25">
              <ShieldCheck className="w-8 h-8 text-slate-950" />
            </div>
            <div className="text-xs font-extrabold uppercase tracking-widest text-amber-500">
              Restricted Access
            </div>
            <h1 className="font-display text-2xl font-black text-slate-900 dark:text-white">
              Admin Portal — AMAN
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Monitor live rooms, manage player accounts, inspect match logs, and send server broadcasts.
            </p>
          </div>

          {authError && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{authError}</span>
            </div>
          )}

          <form onSubmit={handleAdminLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                Admin Name
              </label>
              <input
                type="text"
                required
                value={adminName}
                onChange={(e) => setAdminName(e.target.value)}
                className="w-full px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm font-bold text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                Admin Passcode
              </label>
              <input
                type="password"
                required
                value={passcode}
                onChange={(e) => setPasscode(e.target.value)}
                placeholder="Enter admin passcode"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <button
              type="submit"
              disabled={authBusy}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-sm shadow-lg hover:brightness-105 disabled:opacity-60 transition cursor-pointer"
            >
              {authBusy ? 'Verifying...' : 'Unlock Admin Portal'}
            </button>
          </form>
        </div>
      </div>
    );
  }

  const filteredUsers = users.filter((u) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return (
      u.username.toLowerCase().includes(q) ||
      u.displayName.toLowerCase().includes(q) ||
      (u.email && u.email.toLowerCase().includes(q))
    );
  });

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Admin Header Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border border-white/10 p-6 text-white shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shadow-lg shrink-0">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <div className="text-xs font-extrabold uppercase tracking-widest text-amber-400">
              Ludo Royale Control Center
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black">
              Admin Portal — <span className="text-amber-300">AMAN</span>
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            onClick={() => {
              soundManager.playClick();
              setTab('system');
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 text-xs font-bold transition cursor-pointer"
          >
            <KeyRound className="w-4 h-4" /> Change Password
          </button>
          <button
            onClick={() => {
              soundManager.playClick();
              loadAll();
            }}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold transition cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh Data
          </button>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-bold transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Lock Portal
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`flex items-center gap-2 p-3.5 rounded-2xl border text-xs font-bold ${
            toast.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-500'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
          }`}
        >
          {toast.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* KPI Metrics */}
      {overview && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            { icon: Users, label: 'Registered Players', val: overview.totalUsers, sub: `${overview.connectedSockets} active socket(s)`, color: 'text-sky-500' },
            { icon: Radio, label: 'Live Online Rooms', val: overview.activeRoomsCount, sub: `${overview.playingRoomsCount} playing • ${overview.waitingRoomsCount} waiting`, color: 'text-emerald-500' },
            { icon: Trophy, label: 'Total Matches', val: overview.totalMatches, sub: `${overview.onlineMatches} online • ${overview.singleMatches} AI • ${overview.localMatches} local`, color: 'text-amber-500' },
            { icon: Server, label: 'Server Uptime', val: `${Math.floor(overview.uptimeSeconds / 60)}m ${overview.uptimeSeconds % 60}s`, sub: `Admin: ${overview.adminName}`, color: 'text-purple-500' },
          ].map((k) => {
            const Icon = k.icon;
            return (
              <div
                key={k.label}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-sm"
              >
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-bold text-slate-500 dark:text-slate-400">{k.label}</span>
                  <Icon className={`w-5 h-5 ${k.color}`} />
                </div>
                <div className="font-display text-2xl font-black text-slate-900 dark:text-white">
                  {k.val}
                </div>
                <div className="text-[11px] text-slate-400 mt-1">{k.sub}</div>
              </div>
            );
          })}
        </div>
      )}

      {/* Global Announcement Bar */}
      <form
        onSubmit={handleGlobalBroadcast}
        className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm flex flex-col sm:flex-row items-stretch sm:items-center gap-3"
      >
        <div className="flex items-center gap-2 text-amber-500 font-display font-bold text-sm shrink-0">
          <Megaphone className="w-5 h-5" />
          <span>Global Broadcast:</span>
        </div>
        <input
          type="text"
          maxLength={200}
          value={globalText}
          onChange={(e) => setGlobalText(e.target.value)}
          placeholder="Send a live announcement banner to every connected player..."
          className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
        />
        <button
          type="submit"
          className="px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-xs hover:brightness-105 transition flex items-center justify-center gap-1.5 cursor-pointer"
        >
          <Send className="w-3.5 h-3.5" /> Broadcast
        </button>
      </form>

      {/* Navigation Tabs */}
      <div className="flex flex-wrap gap-2 p-1.5 rounded-2xl bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800">
        {[
          { id: 'rooms', label: `Live Rooms (${rooms.length})` },
          { id: 'users', label: `Players (${users.length})` },
          { id: 'matches', label: `Match Logs (${matches.length})` },
          { id: 'system', label: 'System & Security' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => {
              soundManager.playClick();
              setTab(t.id);
            }}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${
              tab === t.id
                ? 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: LIVE ROOMS */}
      {tab === 'rooms' && (
        <div className="space-y-4">
          {rooms.length === 0 ? (
            <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-12 text-center text-sm text-slate-400">
              No active online rooms right now.
            </div>
          ) : (
            <div className="grid md:grid-cols-2 gap-4">
              {rooms.map((r) => (
                <div
                  key={r.code}
                  className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 shadow-md space-y-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-black text-amber-500 text-base">
                          {r.code}
                        </span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {r.isPrivate ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                          {r.isPrivate ? 'Private' : 'Public'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            r.status === 'PLAYING'
                              ? 'bg-emerald-500/15 text-emerald-500'
                              : r.status === 'WAITING'
                              ? 'bg-sky-500/15 text-sky-500'
                              : 'bg-slate-500/15 text-slate-400'
                          }`}
                        >
                          {r.status}
                        </span>
                      </div>
                      <h3 className="font-display font-bold text-lg text-slate-900 dark:text-white mt-1">
                        {r.name}
                      </h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400">
                        Host: {r.hostName} • {r.players.length}/{r.maxPlayers} Players • Turn #{r.turnNumber}
                      </p>
                    </div>

                    <button
                      onClick={() => handleCloseRoom(r.code)}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 text-xs font-bold cursor-pointer"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Close
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    {r.players.map((p) => (
                      <span
                        key={p.id}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-semibold"
                      >
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: COLOR_META[p.color]?.hex || '#94a3b8' }}
                        />
                        <span>{p.name}</span>
                        <span
                          className={`w-2 h-2 rounded-full ${
                            p.connected ? 'bg-emerald-500' : 'bg-rose-500'
                          }`}
                        />
                      </span>
                    ))}
                  </div>

                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={roomMsgMap[r.code] || ''}
                      onChange={(e) =>
                        setRoomMsgMap((prev) => ({ ...prev, [r.code]: e.target.value }))
                      }
                      placeholder="Send Admin notice to this room..."
                      className="flex-1 px-3 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                    <button
                      onClick={() => handleRoomBroadcast(r.code)}
                      className="px-3.5 py-2 rounded-xl bg-sky-500 text-white text-xs font-bold hover:bg-sky-400 cursor-pointer"
                    >
                      Send
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: REGISTERED PLAYERS */}
      {tab === 'users' && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-md space-y-4">
          <div className="flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800">
            <Search className="w-4 h-4 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search players by username, display name, or email..."
              className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
            />
          </div>

          {filteredUsers.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">No matching players found.</div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-xs uppercase text-slate-400">
                    <th className="py-3 pr-4">Player</th>
                    <th className="py-3 px-3">Matches</th>
                    <th className="py-3 px-3">Wins</th>
                    <th className="py-3 px-3">Captures</th>
                    <th className="py-3 px-3">Sixes</th>
                    <th className="py-3 pl-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800/70">
                  {filteredUsers.map((u) => (
                    <tr key={u.id}>
                      <td className="py-3 pr-4">
                        <div className="flex items-center gap-3">
                          <AvatarBadge avatarId={u.avatar} size="sm" />
                          <div>
                            <div className="font-bold text-slate-900 dark:text-white">{u.displayName}</div>
                            <div className="text-xs text-slate-400">@{u.username}</div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 font-semibold">{u.gamesPlayed}</td>
                      <td className="py-3 px-3 font-bold text-amber-500">{u.wins}</td>
                      <td className="py-3 px-3">{u.captures}</td>
                      <td className="py-3 px-3">{u.sixesRolled}</td>
                      <td className="py-3 pl-3 text-right">
                        <div className="inline-flex items-center gap-2">
                          <button
                            onClick={() => handleResetUserStats(u.id, u.displayName)}
                            className="p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-amber-500 transition cursor-pointer"
                            title="Reset player stats"
                          >
                            <RotateCcw className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => handleDeleteUser(u.id, u.displayName)}
                            className="p-2 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition cursor-pointer"
                            title="Delete user"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 3: MATCH LOGS */}
      {tab === 'matches' && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-md space-y-3">
          {matches.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">No match logs recorded yet.</div>
          ) : (
            matches.map((m) => (
              <div
                key={m.id}
                className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <span className="px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-[10px] font-extrabold uppercase">
                      {m.mode}
                    </span>
                    {m.roomCode && <span className="font-mono text-xs font-bold text-sky-500">#{m.roomCode}</span>}
                    <span className="text-xs text-slate-400">
                      {new Date(m.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <div className="font-display font-bold text-slate-900 dark:text-white mt-1">
                    Winner: <span style={{ color: COLOR_META[m.winnerColor]?.hex || '#f59e0b' }}>{m.winnerName}</span>
                  </div>
                </div>

                <button
                  onClick={() => handleDeleteMatch(m.id)}
                  className="p-2 rounded-xl bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition cursor-pointer"
                  title="Delete match log"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))
          )}
        </div>
      )}

      {/* TAB 4: SYSTEM & SECURITY */}
      {tab === 'system' && overview && (
        <div className="grid lg:grid-cols-12 gap-5">
          <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-md grid sm:grid-cols-2 gap-5 text-sm">
            <div className="space-y-2">
              <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                Server Configuration
              </h3>
              <div className="space-y-1.5 text-slate-600 dark:text-slate-300 text-xs">
                <div>• Lead Admin: <strong className="text-amber-500">{overview.adminName}</strong></div>
                <div>• Dice RNG: Authoritative <code className="font-mono">crypto.randomInt(1, 7)</code></div>
                <div>• Database Engine: Built-in <code className="font-mono">node:sqlite</code> (WAL enabled)</div>
                <div>• Transport: Socket.IO WebSocket + HTTP Polling fallback</div>
                <div>• Room Snapshot Recovery: Automatic on server restart</div>
              </div>
            </div>
            <div className="space-y-2">
              <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                Aggregate Gameplay Telemetry
              </h3>
              <div className="space-y-1.5 text-slate-600 dark:text-slate-300 text-xs">
                <div>• Total User Captures: <strong>{overview.totalUserCaptures}</strong></div>
                <div>• Total User Sixes Rolled: <strong>{overview.totalUserSixes}</strong></div>
                <div>• Active WebSocket Clients: <strong>{overview.connectedSockets}</strong></div>
                <div>• Security: HMAC-SHA256 JWT + Scrypt Password Hashing</div>
              </div>
            </div>
          </div>

          <form
            onSubmit={handleChangePassword}
            className="lg:col-span-5 rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-md space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-amber-500/15 text-amber-500 flex items-center justify-center">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                  Change Admin Password
                </h3>
                <p className="text-[11px] text-slate-400">
                  Update the passcode used to unlock the Admin Portal.
                </p>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                Current Password
              </label>
              <input
                type="password"
                required
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                placeholder="Enter current password"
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
                placeholder="At least 6 characters"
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
                placeholder="Re-enter new password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
              />
            </div>

            <button
              type="submit"
              disabled={pwBusy}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-xs hover:brightness-105 disabled:opacity-60 transition cursor-pointer"
            >
              {pwBusy ? 'Updating Password...' : 'Update Admin Password'}
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
