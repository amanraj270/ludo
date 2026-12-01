import React, { useState } from 'react';
import {
  ShieldCheck,
  Eye,
  EyeOff,
  Lock,
  Mail,
  AlertCircle,
  CheckCircle2,
  ArrowLeft,
  KeyRound,
} from 'lucide-react';
import { soundManager } from '../utils/soundManager';

export default function AdminLoginScreen({ onLoginSuccess, notice = '' }) {
  const [mode, setMode] = useState('login'); // 'login' | 'forgot-request' | 'forgot-reset'
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // Recovery state
  const [recoveryCode, setRecoveryCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showNewPw, setShowNewPw] = useState(false);

  const [error, setError] = useState('');
  const [infoMsg, setInfoMsg] = useState(notice);
  const [busy, setBusy] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setBusy(true);
    soundManager.playClick();

    try {
      const res = await fetch('/api/admin/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, password }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Authentication failed.');
      }
      setPassword('');
      onLoginSuccess(data);
    } catch (err) {
      setError(err.message || 'Invalid Administrator credentials.');
    } finally {
      setBusy(false);
    }
  };

  const handleRequestRecovery = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    setBusy(true);
    soundManager.playClick();

    try {
      const res = await fetch('/api/admin/forgot-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not process recovery request.');
      setInfoMsg(data.message);
      setMode('forgot-reset');
    } catch (err) {
      setError(err.message || 'Recovery request failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetPassword = async (e) => {
    e.preventDefault();
    setError('');
    setInfoMsg('');
    if (newPassword.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setError('New password and confirmation do not match.');
      return;
    }

    setBusy(true);
    soundManager.playClick();
    try {
      const res = await fetch('/api/admin/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier, recoveryCode, newPassword, confirmPassword }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Password reset failed.');
      setRecoveryCode('');
      setNewPassword('');
      setConfirmPassword('');
      setPassword('');
      setMode('login');
      setInfoMsg(data.message || 'Password updated. Please log in.');
    } catch (err) {
      setError(err.message || 'Reset failed.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center p-4 relative overflow-hidden">
      {/* Subtle gaming-inspired ambient glow */}
      <div className="absolute -top-32 -left-32 w-96 h-96 rounded-full bg-amber-500/10 blur-3xl pointer-events-none" />
      <div className="absolute -bottom-32 -right-32 w-96 h-96 rounded-full bg-indigo-500/15 blur-3xl pointer-events-none" />

      <div className="relative w-full max-w-md rounded-3xl bg-slate-900/95 border border-slate-800 shadow-[0_25px_70px_-15px_rgba(0,0,0,0.85)] p-7 sm:p-9 space-y-6">
        {/* Header */}
        <div className="text-center space-y-2.5">
          <div className="w-16 h-16 mx-auto rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 flex items-center justify-center shadow-xl shadow-orange-500/20">
            {mode === 'login' ? (
              <ShieldCheck className="w-8 h-8 text-slate-950" />
            ) : (
              <KeyRound className="w-8 h-8 text-slate-950" />
            )}
          </div>
          <div className="text-[11px] font-extrabold uppercase tracking-[0.22em] text-amber-400">
            Ludo Royale • Private Console
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-black tracking-tight text-white">
            {mode === 'login' ? 'Administrator Login' : 'Admin Password Recovery'}
          </h1>
          <p className="text-xs text-slate-400 leading-relaxed">
            {mode === 'login'
              ? 'Restricted portal for authorized website administrators only.'
              : mode === 'forgot-request'
              ? 'Request a server-side one-time recovery code to reset your administrator password.'
              : 'Enter the recovery code generated on the server host and set your new password.'}
          </p>
        </div>

        {error && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-rose-500/15 border border-rose-500/35 text-rose-300 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {infoMsg && (
          <div className="flex items-start gap-2.5 p-3.5 rounded-xl bg-emerald-500/15 border border-emerald-500/35 text-emerald-300 text-xs font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{infoMsg}</span>
          </div>
        )}

        {/* LOGIN FORM */}
        {mode === 'login' && (
          <form onSubmit={handleLogin} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Admin Username or Email
              </label>
              <div className="relative">
                <Mail className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  required
                  autoComplete="username"
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="Enter admin username or email"
                  className="w-full pl-10 pr-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500/70"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="block text-xs font-bold text-slate-300">
                  Admin Password
                </label>
                <button
                  type="button"
                  onClick={() => {
                    soundManager.playClick();
                    setError('');
                    setInfoMsg('');
                    setMode('forgot-request');
                  }}
                  className="text-xs font-bold text-amber-400 hover:text-amber-300 transition cursor-pointer"
                >
                  Forgot Password?
                </button>
              </div>
              <div className="relative">
                <Lock className="w-4 h-4 text-slate-500 absolute left-3.5 top-1/2 -translate-y-1/2" />
                <input
                  type={showPassword ? 'text' : 'password'}
                  required
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Enter admin password"
                  className="w-full pl-10 pr-11 py-3 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500/70"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white transition cursor-pointer"
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-sm shadow-xl shadow-orange-500/20 hover:brightness-105 disabled:opacity-60 transition cursor-pointer"
            >
              {busy ? 'Authenticating...' : 'Login to Admin Dashboard'}
            </button>
          </form>
        )}

        {/* FORGOT PASSWORD: STEP 1 (REQUEST CODE) */}
        {mode === 'forgot-request' && (
          <form onSubmit={handleRequestRecovery} className="space-y-4">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                Admin Username or Email
              </label>
              <input
                type="text"
                required
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder="Enter admin username or email"
                className="w-full px-4 py-3 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white placeholder:text-slate-600 focus:outline-none focus:ring-2 focus:ring-amber-500/70"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-sm shadow-lg hover:brightness-105 disabled:opacity-60 transition cursor-pointer"
            >
              {busy ? 'Generating...' : 'Generate Server Recovery Code'}
            </button>

            <button
              type="button"
              onClick={() => {
                setError('');
                setInfoMsg('');
                setMode('login');
              }}
              className="w-full py-2 text-xs font-bold text-slate-400 hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Admin Login
            </button>
          </form>
        )}

        {/* FORGOT PASSWORD: STEP 2 (VERIFY CODE & RESET) */}
        {mode === 'forgot-reset' && (
          <form onSubmit={handleResetPassword} className="space-y-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                One-Time Recovery Code
              </label>
              <input
                type="text"
                required
                value={recoveryCode}
                onChange={(e) => setRecoveryCode(e.target.value.toUpperCase())}
                placeholder="Enter recovery code from server"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 font-mono text-sm tracking-widest text-amber-300 focus:outline-none focus:ring-2 focus:ring-amber-500/70"
              />
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                New Password
              </label>
              <div className="relative">
                <input
                  type={showNewPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full px-4 pr-11 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500/70"
                />
                <button
                  type="button"
                  onClick={() => setShowNewPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 text-slate-400 hover:text-white cursor-pointer"
                >
                  {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Confirm New Password
              </label>
              <input
                type={showNewPw ? 'text' : 'password'}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter new password"
                className="w-full px-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500/70"
              />
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-emerald-400 to-teal-500 text-slate-950 font-extrabold text-sm shadow-lg hover:brightness-105 disabled:opacity-60 transition cursor-pointer"
            >
              {busy ? 'Resetting Password...' : 'Reset Password'}
            </button>

            <button
              type="button"
              onClick={() => {
                setError('');
                setInfoMsg('');
                setMode('login');
              }}
              className="w-full py-2 text-xs font-bold text-slate-400 hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" /> Back to Admin Login
            </button>
          </form>
        )}

        <div className="pt-3 border-t border-slate-800/80 text-center text-[11px] text-slate-500">
          Protected by role-based access control & inactivity session timeout.
        </div>
      </div>
    </div>
  );
}
