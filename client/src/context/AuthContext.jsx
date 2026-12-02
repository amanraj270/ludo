import React, { createContext, useContext, useEffect, useState, useCallback } from 'react';
import { apiRequest, getStoredToken, setStoredToken } from '../utils/api';
import { getOrCreateVisitorId } from '../utils/deviceDetector';

const GUEST_KEY = 'ludo_royale_guest';

function getOrCreateGuest() {
  try {
    const saved = JSON.parse(localStorage.getItem(GUEST_KEY) || 'null');
    if (saved && saved.id) return saved;
  } catch {
    // ignore
  }
  const suffix = Math.random().toString(36).slice(2, 7).toUpperCase();
  const guest = {
    id: `guest-${crypto.randomUUID ? crypto.randomUUID() : Date.now() + suffix}`,
    username: `guest_${suffix.toLowerCase()}`,
    displayName: `Guest_${suffix}`,
    avatar: 'crown',
    isGuest: true,
    gamesPlayed: 0,
    wins: 0,
    captures: 0,
    sixesRolled: 0,
    winStreak: 0,
    bestStreak: 0,
  };
  localStorage.setItem(GUEST_KEY, JSON.stringify(guest));
  return guest;
}

const AuthContext = createContext(null);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [guest, setGuest] = useState(getOrCreateGuest);
  const [loading, setLoading] = useState(Boolean(getStoredToken()));

  const refreshUser = useCallback(async () => {
    const token = getStoredToken();
    if (!token) {
      setLoading(false);
      return;
    }
    try {
      const data = await apiRequest('/api/auth/me');
      setUser({ ...data.user, isGuest: false });
    } catch {
      setStoredToken(null);
      setUser(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshUser();
  }, [refreshUser]);

  const login = async (identifier, password) => {
    const visitorId = getOrCreateVisitorId();
    const data = await apiRequest('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ identifier, password, visitorId }),
    });
    setStoredToken(data.token);
    setUser({ ...data.user, isGuest: false });
    return data.user;
  };

  const register = async ({
    fullName,
    username,
    email,
    mobile,
    displayName,
    password,
    confirmPassword,
    avatar,
    photo,
    photoUploadToken,
    verificationSessionToken,
    gpsSessionToken,
  }) => {
    const visitorId = getOrCreateVisitorId();
    const data = await apiRequest('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({
        fullName,
        username,
        email,
        mobile,
        displayName,
        password,
        confirmPassword,
        avatar,
        photo,
        photoUploadToken,
        verificationSessionToken,
        gpsSessionToken,
        visitorId,
      }),
    });
    setStoredToken(data.token);
    setUser({ ...data.user, isGuest: false });
    return data.user;
  };

  const logout = () => {
    setStoredToken(null);
    setUser(null);
  };

  const changePassword = async ({ currentPassword, newPassword, confirmPassword }) => {
    const data = await apiRequest('/api/auth/change-password', {
      method: 'POST',
      body: JSON.stringify({ currentPassword, newPassword, confirmPassword }),
    });
    if (data.token) setStoredToken(data.token);
    if (data.user) setUser({ ...data.user, isGuest: false });
    return data.user;
  };

  const updateProfile = async ({ displayName, avatar }) => {
    if (user) {
      const data = await apiRequest('/api/profile', {
        method: 'PUT',
        body: JSON.stringify({ displayName, avatar }),
      });
      setUser({ ...data.user, isGuest: false });
      return data.user;
    }
    const updatedGuest = {
      ...guest,
      displayName: displayName || guest.displayName,
      avatar: avatar || guest.avatar,
    };
    localStorage.setItem(GUEST_KEY, JSON.stringify(updatedGuest));
    setGuest(updatedGuest);
    return updatedGuest;
  };

  const activePlayer = user || guest;

  return (
    <AuthContext.Provider
      value={{
        user,
        guest,
        activePlayer,
        authToken: getStoredToken(),
        isAuthenticated: Boolean(user),
        loading,
        login,
        register,
        logout,
        changePassword,
        updateProfile,
        refreshUser,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
