import React, { useEffect, useState } from 'react';
import { LogIn, UserPlus, AlertCircle, Sparkles, Camera, KeyRound, CheckCircle2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { AVATARS } from '../utils/avatars';
import CameraCapture from '../components/CameraCapture';
import LocationConsentBanner, {
  clearStoredGpsSessionToken,
  getStoredGpsSessionToken,
} from '../components/LocationConsentBanner';
import { detectDeviceInfo } from '../utils/deviceDetector';
import { soundManager } from '../utils/soundManager';

const VERIF_SESSION_KEY = 'ludo_royale_verif_temp_session';

function getOrCreateTempVerifSessionId() {
  try {
    let existing = sessionStorage.getItem(VERIF_SESSION_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) return existing;
    const next = `vses-${crypto.randomUUID ? crypto.randomUUID() : Date.now()}`;
    sessionStorage.setItem(VERIF_SESSION_KEY, next);
    return next;
  } catch {
    return `vses-${Date.now()}`;
  }
}

export default function AuthScreen({ initialTab = 'login', resetToken = '', onClearResetToken, navigate }) {
  const { login, register } = useAuth();
  const [tab, setTab] = useState(resetToken ? 'reset' : initialTab); // 'login' | 'register' | 'reset'

  // Reset via Admin-generated link state
  const [resetInfo, setResetInfo] = useState(null);
  const [resetCheckError, setResetCheckError] = useState('');
  const [resetNewPw, setResetNewPw] = useState('');
  const [resetConfirmPw, setResetConfirmPw] = useState('');
  const [resetSuccessMsg, setResetSuccessMsg] = useState('');

  // Login fields
  const [identifier, setIdentifier] = useState('');
  const [loginPassword, setLoginPassword] = useState('');

  // Registration fields
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [avatar, setAvatar] = useState('crown');
  const [photoUploadToken, setPhotoUploadToken] = useState('');
  const [uploadedPreview, setUploadedPreview] = useState('');
  const [verificationSessionToken, setVerificationSessionToken] = useState('');
  const [gpsSessionToken, setGpsSessionToken] = useState(() => getStoredGpsSessionToken());
  const [cameraUploading, setCameraUploading] = useState(false);
  const [cameraTriggerKey, setCameraTriggerKey] = useState(0);

  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (resetToken) {
      setTab('reset');
      setResetCheckError('');
      setResetSuccessMsg('');
      fetch(`/api/auth/reset-password/verify?token=${encodeURIComponent(resetToken)}`)
        .then(async (res) => {
          const data = await res.json().catch(() => ({}));
          if (!res.ok || !data.valid) throw new Error(data.error || 'Invalid or expired reset link.');
          setResetInfo(data);
        })
        .catch((err) => {
          setResetInfo(null);
          setResetCheckError(err.message || 'Invalid or expired reset link.');
        });
      return;
    }
    setTab(initialTab);
    if (initialTab === 'register') {
      setPhotoUploadToken('');
      setUploadedPreview('');
      setCameraTriggerKey((k) => k + 1);
    }
  }, [initialTab, resetToken]);

  // Initialize pre-registration VisitorVerification session once when registration tab is active
  useEffect(() => {
    if (tab !== 'register') return undefined;
    let cancelled = false;
    const tempSessionId = getOrCreateTempVerifSessionId();

    detectDeviceInfo()
      .then((deviceInfo) =>
        fetch('/api/visitor-verification/session', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            visitorId: deviceInfo.visitorId,
            tempSessionId,
            deviceInfo,
          }),
        })
      )
      .then((res) => res.json())
      .then((data) => {
        if (!cancelled && data?.verificationSessionToken) {
          setVerificationSessionToken(data.verificationSessionToken);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [tab]);

  const switchTab = (nextTab) => {
    soundManager.playClick();
    setError('');
    setResetSuccessMsg('');
    onClearResetToken?.();
    setTab(nextTab);
    if (nextTab === 'register') {
      setPhotoUploadToken('');
      setUploadedPreview('');
      setCameraTriggerKey((k) => k + 1);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    if (tab === 'login') {
      setBusy(true);
      soundManager.playClick();
      try {
        await login(identifier, loginPassword);
        navigate('home');
      } catch (err) {
        setError(err.message || 'Sign in failed.');
      } finally {
        setBusy(false);
      }
      return;
    }

    // Registration validation
    const cleanFullName = fullName.trim();
    const cleanUser = username.trim().toLowerCase();
    const cleanEmail = email.trim().toLowerCase();
    const cleanMobile = mobile.trim();

    if (cleanFullName.length < 2) {
      setError('Full name must be at least 2 characters.');
      return;
    }
    if (!/^[a-z0-9_]{3,24}$/.test(cleanUser)) {
      setError('Username must be 3–24 characters using letters, numbers, or underscores.');
      return;
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setError('Please enter a valid email address.');
      return;
    }
    if (!/^\+?[0-9\s-]{7,18}$/.test(cleanMobile)) {
      setError('Please enter a valid mobile number (7–15 digits).');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (password !== confirmPassword) {
      setError('Password and Confirm Password do not match.');
      return;
    }

    setBusy(true);
    soundManager.playClick();
    try {
      await register({
        fullName: cleanFullName,
        username: cleanUser,
        email: cleanEmail,
        mobile: cleanMobile,
        displayName: cleanFullName.slice(0, 24),
        password,
        confirmPassword,
        avatar,
        photoUploadToken: photoUploadToken || undefined,
        verificationSessionToken: verificationSessionToken || undefined,
        gpsSessionToken: gpsSessionToken || getStoredGpsSessionToken() || undefined,
      });
      try {
        sessionStorage.removeItem(VERIF_SESSION_KEY);
      } catch {
        // ignore
      }
      clearStoredGpsSessionToken();
      navigate('home');
    } catch (err) {
      setError(err.message || 'Registration failed.');
    } finally {
      setBusy(false);
    }
  };

  const handleResetSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (resetNewPw.length < 6) {
      setError('New password must be at least 6 characters.');
      return;
    }
    if (resetNewPw !== resetConfirmPw) {
      setError('Passwords do not match.');
      return;
    }
    setBusy(true);
    soundManager.playClick();
    try {
      const res = await fetch('/api/auth/reset-password', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          token: resetToken,
          newPassword: resetNewPw,
          confirmPassword: resetConfirmPw,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Could not reset password.');
      setResetNewPw('');
      setResetConfirmPw('');
      onClearResetToken?.();
      window.history.replaceState({}, '', '/');
      setResetSuccessMsg(data.message || 'Password updated! Sign in with your new password.');
      setTab('login');
    } catch (err) {
      setError(err.message || 'Password reset failed.');
    } finally {
      setBusy(false);
    }
  };

  if (tab === 'reset') {
    return (
      <div className="max-w-md mx-auto px-4 py-10">
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8 space-y-5">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center shadow-lg">
              <KeyRound className="w-7 h-7 text-slate-950" />
            </div>
            <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
              Set New Password
            </h1>
            {resetInfo && (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Resetting password for <strong>{resetInfo.fullName}</strong> (@{resetInfo.username})
              </p>
            )}
          </div>

          {(resetCheckError || error) && (
            <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs font-semibold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{resetCheckError || error}</span>
            </div>
          )}

          {resetInfo ? (
            <form onSubmit={handleResetSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  New Password *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={resetNewPw}
                  onChange={(e) => setResetNewPw(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                  Confirm New Password *
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={resetConfirmPw}
                  onChange={(e) => setResetConfirmPw(e.target.value)}
                  placeholder="Re-enter new password"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
              <button
                type="submit"
                disabled={busy}
                className="w-full py-3 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-sm shadow-lg hover:brightness-105 disabled:opacity-60 cursor-pointer"
              >
                {busy ? 'Saving...' : 'Update Password'}
              </button>
            </form>
          ) : (
            <button
              type="button"
              onClick={() => switchTab('login')}
              className="w-full py-3 rounded-2xl bg-slate-100 dark:bg-slate-800 font-bold text-xs cursor-pointer"
            >
              Back to Sign In
            </button>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className={`${tab === 'register' ? 'max-w-3xl' : 'max-w-md'} mx-auto px-4 py-8 sm:py-10 transition-all`}>
      <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl p-6 sm:p-8 space-y-6">
        <div className="text-center space-y-2">
          <div className="w-14 h-14 mx-auto rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 flex items-center justify-center text-2xl shadow-lg">
            {tab === 'register' ? <Camera className="w-7 h-7 text-slate-950" /> : '👑'}
          </div>
          <h1 className="font-display text-2xl font-extrabold text-slate-900 dark:text-white">
            {tab === 'login' ? 'Welcome Back' : 'Verified Player Registration'}
          </h1>
          <p className="text-xs sm:text-sm text-slate-500 dark:text-slate-400">
            {tab === 'login'
              ? 'Sign in to access your profile, stats, and online matches.'
              : 'Capture a live camera photograph and fill in your details to create your account.'}
          </p>
        </div>

        {/* Tab Toggle */}
        <div className="grid grid-cols-2 gap-1.5 p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => switchTab('login')}
            className={`py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${tab === 'login'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
              }`}
          >
            <LogIn className="w-4 h-4" /> Sign In
          </button>
          <button
            type="button"
            onClick={() => switchTab('register')}
            className={`py-2.5 rounded-xl text-sm font-bold flex items-center justify-center gap-1.5 transition cursor-pointer ${tab === 'register'
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-500 dark:text-slate-400'
              }`}
          >
            <UserPlus className="w-4 h-4" /> Register
          </button>
        </div>

        {resetSuccessMsg && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-600 dark:text-emerald-400 text-xs font-semibold">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{resetSuccessMsg}</span>
          </div>
        )}

        {error && (
          <div className="flex items-center gap-2 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-600 dark:text-rose-400 text-xs font-semibold">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {tab === 'login' ? (
            <>
              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  Username or Email
                </label>
                <input
                  type="text"
                  required
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder="e.g. royal_player"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>

              <div>
                <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  required
                  minLength={6}
                  value={loginPassword}
                  onChange={(e) => setLoginPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="w-full px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
              </div>
            </>
          ) : (
            <div className="grid md:grid-cols-12 gap-6 items-start">
              {/* Live Camera & Optional GPS Column */}
              <div className="md:col-span-5 space-y-4">
                <CameraCapture
                  active={tab === 'register'}
                  verificationSessionToken={verificationSessionToken}
                  uploadedPreview={uploadedPreview}
                  onUploadSuccess={({ photoUploadToken: tok = '', previewUrl }) => {
                    if (tok) setPhotoUploadToken(tok);
                    setUploadedPreview(previewUrl);
                    setError('');
                  }}
                  onStatusChange={(_status, uploading) => {
                    setCameraUploading(Boolean(uploading));
                  }}
                  onResetUpload={() => {
                    setPhotoUploadToken('');
                    setUploadedPreview('');
                  }}
                  triggerRequestKey={cameraTriggerKey}
                />

                <LocationConsentBanner
                  variant="card"
                  onGpsToken={(tok) => setGpsSessionToken(tok)}
                />
              </div>

              {/* Registration Fields Column */}
              <div className="md:col-span-7 space-y-3.5">
                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Full Name *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={2}
                      maxLength={48}
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Full Name"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Unique Username *
                    </label>
                    <input
                      type="text"
                      required
                      minLength={3}
                      maxLength={24}
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      placeholder="aman_royale"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Email Address *
                    </label>
                    <input
                      type="email"
                      required
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="you@example.com"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Mobile Number *
                    </label>
                    <input
                      type="tel"
                      required
                      value={mobile}
                      onChange={(e) => setMobile(e.target.value)}
                      placeholder="+91 9876543210"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                <div className="grid sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="At least 6 characters"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1">
                      Confirm Password *
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="Re-enter password"
                      className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-sm text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-600 dark:text-slate-300 mb-1.5">
                    Game Board Icon
                  </label>
                  <div className="grid grid-cols-6 gap-2">
                    {AVATARS.map((av) => (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => setAvatar(av.id)}
                        className={`h-9 rounded-xl bg-gradient-to-br ${av.bg} flex items-center justify-center text-base transition cursor-pointer ${avatar === av.id ? 'ring-3 ring-amber-400 scale-105' : 'opacity-70 hover:opacity-100'
                          }`}
                        title={av.label}
                      >
                        {av.emoji}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          <button
            type="submit"
            disabled={busy || (tab === 'register' && cameraUploading)}
            className="w-full py-3.5 rounded-2xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-sm shadow-lg shadow-amber-500/25 hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
          >
            {busy
              ? 'Please wait...'
              : tab === 'login'
                ? 'Sign In'
                : cameraUploading
                  ? 'Uploading Verification Photo...'
                  : 'Complete Registration'}
          </button>
        </form>

        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 text-center">
          <button
            type="button"
            onClick={() => {
              soundManager.playClick();
              navigate('modes');
            }}
            className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 dark:text-slate-400 hover:text-amber-500 transition cursor-pointer"
          >
            <Sparkles className="w-3.5 h-3.5" /> Continue as Guest instead
          </button>
        </div>
      </div>
    </div>
  );
}
