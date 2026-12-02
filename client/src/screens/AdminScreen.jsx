import React, { useCallback, useEffect, useMemo, useState } from 'react';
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
  Download,
  Ban,
  UserCheck,
  Eye,
  Maximize2,
  X,
  Calendar,
  FileText,
  ChevronLeft,
  ChevronRight,
  UserPlus,
  Link2,
  Copy,
  Check,
  ShieldAlert,
  History,
  EyeOff,
  Smartphone,
  Monitor,
  Tablet,
  Activity,
  Clock,
  MapPin,
  Compass,
  BarChart3,
  TrendingUp,
  Camera,
  CameraOff,
  Navigation,
} from 'lucide-react';
import { io } from 'socket.io-client';
import { COLOR_META } from '@shared/ludoEngine';
import AvatarBadge from '../components/AvatarBadge';
import IndiaLocationMap from '../components/IndiaLocationMap';
import GlobalWorldMap from '../components/GlobalWorldMap';
import GpsPrecisionMap from '../components/GpsPrecisionMap';
import { soundManager } from '../utils/soundManager';

const PAGE_SIZE = 8;

function formatDuration(ms) {
  const totalSec = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${mins}m ${secs}s`;
  if (mins > 0) return `${mins}m ${secs}s`;
  return `${secs}s`;
}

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

export default function AdminScreen({ adminToken, adminInfo, onLogout, onSessionExpired }) {
  const [tab, setTab] = useState('users'); // 'users' | 'rooms' | 'matches' | 'audit' | 'system'
  const [overview, setOverview] = useState(null);
  const [rooms, setRooms] = useState([]);
  const [users, setUsers] = useState([]);
  const [matches, setMatches] = useState([]);
  const [auditLogs, setAuditLogs] = useState([]);
  const [pwUsers, setPwUsers] = useState([]);
  const [pwHistory, setPwHistory] = useState([]);
  const [pwSearch, setPwSearch] = useState('');
  const [devices, setDevices] = useState([]);
  const [deviceStats, setDeviceStats] = useState(null);
  const [deviceSearch, setDeviceSearch] = useState('');
  const [deviceBrandFilter, setDeviceBrandFilter] = useState('all');
  const [deviceModelFilter, setDeviceModelFilter] = useState('all');
  const [deviceTypeFilter, setDeviceTypeFilter] = useState('all');
  const [deviceOsFilter, setDeviceOsFilter] = useState('all');
  const [deviceVisitorFilter, setDeviceVisitorFilter] = useState('all'); // 'all' | 'new' | 'returning'
  const [detailDevice, setDetailDevice] = useState(null);
  const [activityOverview, setActivityOverview] = useState(null);
  const [activitySearch, setActivitySearch] = useState('');
  const [visitorDetail, setVisitorDetail] = useState(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [locationAnalytics, setLocationAnalytics] = useState(null);
  const [locCountryFilter, setLocCountryFilter] = useState('all');
  const [locStateFilter, setLocStateFilter] = useState('all');
  const [locCityFilter, setLocCityFilter] = useState('all');
  const [locRangeFilter, setLocRangeFilter] = useState('all'); // 'all' | 'today' | '7d' | '30d' | 'custom'
  const [locStartDate, setLocStartDate] = useState('');
  const [locEndDate, setLocEndDate] = useState('');
  const [locSearch, setLocSearch] = useState('');
  const [locationDetail, setLocationDetail] = useState(null);
  const [locationDetailLoading, setLocationDetailLoading] = useState(false);
  const [globalAnalytics, setGlobalAnalytics] = useState(null);
  const [globalCountryFilter, setGlobalCountryFilter] = useState('all');
  const [globalCityFilter, setGlobalCityFilter] = useState('all');
  const [globalDeviceFilter, setGlobalDeviceFilter] = useState('all');
  const [globalContinentFilter, setGlobalContinentFilter] = useState('all');
  const [globalRangeFilter, setGlobalRangeFilter] = useState('all');
  const [globalStartDate, setGlobalStartDate] = useState('');
  const [globalEndDate, setGlobalEndDate] = useState('');
  const [globalSearch, setGlobalSearch] = useState('');
  const [globalArrival, setGlobalArrival] = useState(null);
  const [countryPopup, setCountryPopup] = useState(null);
  const [countryPopupLoading, setCountryPopupLoading] = useState(false);
  const [visitorVerifications, setVisitorVerifications] = useState(null);
  const [verifSearch, setVerifSearch] = useState('');
  const [lightboxVerif, setLightboxVerif] = useState(null);
  const [gpsAnalytics, setGpsAnalytics] = useState(null);
  const [gpsPermFilter, setGpsPermFilter] = useState('all');
  const [gpsCountryFilter, setGpsCountryFilter] = useState('all');
  const [gpsStateFilter, setGpsStateFilter] = useState('all');
  const [gpsSearch, setGpsSearch] = useState('');
  const [gpsDetail, setGpsDetail] = useState(null);
  const [gpsDetailLoading, setGpsDetailLoading] = useState(false);
  const [focusedLandmarkId, setFocusedLandmarkId] = useState(null);
  const [nowTick, setNowTick] = useState(Date.now());
  const [loading, setLoading] = useState(false);

  // User Gallery filters & pagination
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('all'); // 'all' | 'active' | 'blocked'
  const [dateFilter, setDateFilter] = useState('all'); // 'all' | 'today' | 'week' | 'month'
  const [page, setPage] = useState(1);

  // Modals
  const [lightboxUser, setLightboxUser] = useState(null);
  const [detailUser, setDetailUser] = useState(null);
  const [confirmDeleteUser, setConfirmDeleteUser] = useState(null);
  const [resetLinkModal, setResetLinkModal] = useState(null);
  const [copiedResetUrl, setCopiedResetUrl] = useState(false);
  const [directResetUser, setDirectResetUser] = useState(null);
  const [directNewPw, setDirectNewPw] = useState('');
  const [showDirectPw, setShowDirectPw] = useState(false);
  const [directForceChange, setDirectForceChange] = useState(true);

  // Announcements & Password Change
  const [globalText, setGlobalText] = useState('');
  const [roomMsgMap, setRoomMsgMap] = useState({});
  const [toast, setToast] = useState(null);
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwBusy, setPwBusy] = useState(false);

  const showToast = (type, text) => {
    setToast({ type, text });
    setTimeout(() => setToast(null), 3500);
  };

  const loadAll = useCallback(
    async (tokenOverride) => {
      const tk = tokenOverride ?? adminToken;
      if (!tk) return;
      setLoading(true);
      try {
        const [ov, rm, us, mt, al, pm, dv, act, loc, gbl, vv, gps] = await Promise.all([
          adminFetch('/api/admin/overview', tk),
          adminFetch('/api/admin/rooms', tk),
          adminFetch('/api/admin/users', tk),
          adminFetch('/api/admin/matches', tk),
          adminFetch('/api/admin/audit-logs', tk),
          adminFetch('/api/admin/password-management', tk),
          adminFetch('/api/admin/devices', tk),
          adminFetch('/api/admin/activity/overview', tk),
          adminFetch('/api/admin/locations/analytics', tk),
          adminFetch('/api/admin/global-map/analytics', tk),
          adminFetch('/api/admin/visitor-verifications', tk),
          adminFetch('/api/admin/gps-locations', tk),
        ]);
        setOverview(ov);
        setRooms(rm.rooms || []);
        setUsers(us.users || []);
        setMatches(mt.matches || []);
        setAuditLogs(al.logs || []);
        setPwUsers(pm.users || []);
        setPwHistory(pm.history || []);
        setDevices(dv.devices || []);
        setDeviceStats(dv.stats || null);
        setActivityOverview(act || null);
        setLocationAnalytics(loc || null);
        setGlobalAnalytics(gbl || null);
        setVisitorVerifications(vv || null);
        setGpsAnalytics(gps || null);
      } catch (err) {
        if (err.status === 401 || err.status === 403) {
          onSessionExpired?.(err.message || 'Admin session expired.');
        } else {
          showToast('error', err.message || 'Failed to load admin data');
        }
      } finally {
        setLoading(false);
      }
    },
    [adminToken, onSessionExpired]
  );

  useEffect(() => {
    if (adminToken) {
      loadAll();
    }
  }, [adminToken, loadAll]);

  const loadFilteredLocations = useCallback(async () => {
    if (!adminToken) return;
    try {
      const qs = new URLSearchParams({
        country: locCountryFilter,
        state: locStateFilter,
        city: locCityFilter,
        range: locRangeFilter,
        startDate: locStartDate,
        endDate: locEndDate,
        search: locSearch,
      }).toString();
      const loc = await adminFetch(`/api/admin/locations/analytics?${qs}`, adminToken);
      setLocationAnalytics(loc);
    } catch {
      // ignore transient filter fetch errors
    }
  }, [adminToken, locCountryFilter, locStateFilter, locCityFilter, locRangeFilter, locStartDate, locEndDate, locSearch]);

  useEffect(() => {
    if (adminToken) {
      loadFilteredLocations();
    }
  }, [adminToken, loadFilteredLocations]);

  const loadFilteredGlobalMap = useCallback(async () => {
    if (!adminToken) return;
    try {
      const qs = new URLSearchParams({
        country: globalCountryFilter,
        city: globalCityFilter,
        device: globalDeviceFilter,
        continent: globalContinentFilter,
        range: globalRangeFilter,
        startDate: globalStartDate,
        endDate: globalEndDate,
        search: globalSearch,
      }).toString();
      const gbl = await adminFetch(`/api/admin/global-map/analytics?${qs}`, adminToken);
      setGlobalAnalytics(gbl);
    } catch {
      // ignore transient filter fetch errors
    }
  }, [
    adminToken,
    globalCountryFilter,
    globalCityFilter,
    globalDeviceFilter,
    globalContinentFilter,
    globalRangeFilter,
    globalStartDate,
    globalEndDate,
    globalSearch,
  ]);

  useEffect(() => {
    if (adminToken) {
      loadFilteredGlobalMap();
    }
  }, [adminToken, loadFilteredGlobalMap]);

  const loadFilteredGps = useCallback(async () => {
    if (!adminToken) return;
    try {
      const qs = new URLSearchParams({
        permission: gpsPermFilter,
        country: gpsCountryFilter,
        state: gpsStateFilter,
        search: gpsSearch,
      }).toString();
      const gps = await adminFetch(`/api/admin/gps-locations?${qs}`, adminToken);
      setGpsAnalytics(gps);
    } catch {
      // ignore transient errors
    }
  }, [adminToken, gpsPermFilter, gpsCountryFilter, gpsStateFilter, gpsSearch]);

  useEffect(() => {
    if (adminToken) {
      loadFilteredGps();
    }
  }, [adminToken, loadFilteredGps]);

  // Real-time Socket.IO subscription for live visitor activity, India location, & 3D World Map
  useEffect(() => {
    if (!adminToken) return;
    const socket = io({
      transports: ['websocket', 'polling'],
      reconnection: true,
    });
    socket.on('connect', () => {
      socket.emit('admin:subscribe', adminToken, (res) => {
        if (res?.overview) setActivityOverview(res.overview);
      });
    });
    socket.on('admin:visitor_activity', (nextOverview) => {
      if (nextOverview) setActivityOverview(nextOverview);
    });
    socket.on('admin:visitor_location', () => {
      loadFilteredLocations();
    });
    socket.on('admin:global_map', (payload) => {
      if (payload?.arrival) {
        setGlobalArrival(payload.arrival);
      }
      loadFilteredGlobalMap();
    });
    socket.on('admin:visitor_verification', (nextVerifications) => {
      if (nextVerifications) setVisitorVerifications(nextVerifications);
      loadAll();
    });
    socket.on('admin:gps_location', () => {
      loadFilteredGps();
    });
    return () => {
      socket.emit('admin:unsubscribe');
      socket.disconnect();
    };
  }, [adminToken, loadFilteredLocations, loadFilteredGlobalMap, loadFilteredGps]);

  const handleOpenGpsDetail = async (visitorId) => {
    soundManager.playClick();
    setFocusedLandmarkId(null);
    setGpsDetailLoading(true);
    try {
      const data = await adminFetch(`/api/admin/gps-locations/${encodeURIComponent(visitorId)}`, adminToken);
      setGpsDetail(data);
    } catch (err) {
      showToast('error', err.message || 'Could not load visitor GPS details');
    } finally {
      setGpsDetailLoading(false);
    }
  };

  const handleDeleteGpsVisitor = async (visitorId) => {
    soundManager.playClick();
    try {
      await adminFetch(`/api/admin/gps-locations/${encodeURIComponent(visitorId)}`, adminToken, {
        method: 'DELETE',
      });
      if (gpsDetail?.profile?.visitorId === visitorId) setGpsDetail(null);
      showToast('success', `Deleted GPS location data & history for ${visitorId}.`);
      loadFilteredGps();
    } catch (err) {
      showToast('error', err.message || 'Could not delete GPS location record');
    }
  };

  const handleOpenCountryPopup = async (countryName) => {
    if (!countryName) return;
    soundManager.playClick();
    setCountryPopupLoading(true);
    try {
      const data = await adminFetch(
        `/api/admin/global-map/country/${encodeURIComponent(countryName)}`,
        adminToken
      );
      setCountryPopup(data);
    } catch (err) {
      showToast('error', err.message || 'Could not load country analytics');
    } finally {
      setCountryPopupLoading(false);
    }
  };

  // 1-second UI ticker for live elapsed time on active visitor cards
  useEffect(() => {
    if (tab !== 'activity') return;
    const id = setInterval(() => setNowTick(Date.now()), 1000);
    return () => clearInterval(id);
  }, [tab]);

  const handleOpenVisitorDetail = async (visitorId) => {
    soundManager.playClick();
    setDetailLoading(true);
    try {
      const data = await adminFetch(`/api/admin/activity/visitor/${encodeURIComponent(visitorId)}`, adminToken);
      setVisitorDetail(data);
    } catch (err) {
      showToast('error', err.message || 'Could not load visitor activity history');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleOpenLocationDetail = async (visitorId) => {
    soundManager.playClick();
    setLocationDetailLoading(true);
    try {
      const data = await adminFetch(`/api/admin/locations/visitor/${encodeURIComponent(visitorId)}`, adminToken);
      setLocationDetail(data);
    } catch (err) {
      showToast('error', err.message || 'Could not load visitor location details');
    } finally {
      setLocationDetailLoading(false);
    }
  };

  useEffect(() => {
    setPage(1);
  }, [searchQuery, statusFilter, dateFilter]);

  const handleLogout = () => {
    soundManager.playClick();
    onLogout?.();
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
      loadAll();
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

  const handleToggleUserStatus = async (userObj) => {
    soundManager.playClick();
    const nextStatus = userObj.status === 'blocked' ? 'active' : 'blocked';
    try {
      const res = await adminFetch(`/api/admin/users/${encodeURIComponent(userObj.id)}/status`, adminToken, {
        method: 'POST',
        body: JSON.stringify({ status: nextStatus }),
      });
      showToast('success', `${userObj.fullName || userObj.displayName} is now ${nextStatus}.`);
      if (detailUser?.id === userObj.id) setDetailUser(res.user);
      loadAll();
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleResetUserStats = async (id, name) => {
    soundManager.playClick();
    try {
      const res = await adminFetch(`/api/admin/users/${encodeURIComponent(id)}/reset-stats`, adminToken, {
        method: 'POST',
      });
      showToast('success', `Reset stats for ${name}`);
      if (detailUser?.id === id) setDetailUser(res.user);
      loadAll();
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleDeleteUserConfirmed = async () => {
    if (!confirmDeleteUser) return;
    soundManager.playClick();
    const target = confirmDeleteUser;
    try {
      await adminFetch(`/api/admin/users/${encodeURIComponent(target.id)}`, adminToken, {
        method: 'DELETE',
      });
      setConfirmDeleteUser(null);
      if (detailUser?.id === target.id) setDetailUser(null);
      if (lightboxUser?.id === target.id) setLightboxUser(null);
      showToast('success', `Deleted ${target.fullName || target.displayName} and their profile photo.`);
      loadAll();
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleExportCsv = async () => {
    soundManager.playClick();
    try {
      const res = await fetch('/api/admin/users/export.csv', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) throw new Error('Failed to export CSV');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ludo-royale-users-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('success', 'Exported registered users to CSV.');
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
      loadAll();
    } catch (err) {
      showToast('error', err.message || 'Could not update password');
    } finally {
      setPwBusy(false);
    }
  };

  const getUserPhotoSrc = (u) => {
    if (!u?.hasPhoto || !adminToken) return null;
    return `/api/users/${encodeURIComponent(u.id)}/photo?token=${encodeURIComponent(adminToken)}`;
  };

  const getVerificationPhotoSrc = (v) => {
    if (!v?.hasPhoto || !adminToken) return null;
    return `/api/admin/visitor-verifications/${encodeURIComponent(v.id)}/photo?token=${encodeURIComponent(adminToken)}`;
  };

  const handleDeleteVerificationPhoto = async (v) => {
    soundManager.playClick();
    try {
      await adminFetch(`/api/admin/visitor-verifications/${encodeURIComponent(v.id)}/photo`, adminToken, {
        method: 'DELETE',
      });
      if (lightboxVerif?.id === v.id) setLightboxVerif(null);
      showToast('success', `Removed visitor verification photo for ${v.visitorId}.`);
      loadAll();
    } catch (err) {
      showToast('error', err.message || 'Could not remove visitor photograph');
    }
  };

  const handleDeleteVerificationRecord = async (v) => {
    soundManager.playClick();
    try {
      await adminFetch(`/api/admin/visitor-verifications/${encodeURIComponent(v.id)}`, adminToken, {
        method: 'DELETE',
      });
      if (lightboxVerif?.id === v.id) setLightboxVerif(null);
      showToast('success', `Deleted visitor verification record ${v.visitorId}.`);
      loadAll();
    } catch (err) {
      showToast('error', err.message || 'Could not delete visitor verification record');
    }
  };

  const handleGenerateResetLink = async (u) => {
    soundManager.playClick();
    try {
      const res = await adminFetch(`/api/admin/users/${encodeURIComponent(u.id)}/reset-link`, adminToken, {
        method: 'POST',
        body: JSON.stringify({ revokeSessions: true }),
      });
      const fullUrl = `${window.location.origin}${res.resetPath}`;
      setCopiedResetUrl(false);
      setResetLinkModal({ user: u, url: fullUrl, expiresAt: res.expiresAt });
      showToast('success', `Generated 30-minute reset link for @${u.username} & revoked active sessions.`);
      loadAll();
    } catch (err) {
      showToast('error', err.message || 'Could not generate reset link');
    }
  };

  const handleDirectResetSubmit = async (e) => {
    e.preventDefault();
    if (!directResetUser) return;
    if (directNewPw.length < 6) {
      showToast('error', 'New password must be at least 6 characters.');
      return;
    }
    soundManager.playClick();
    try {
      await adminFetch(`/api/admin/users/${encodeURIComponent(directResetUser.id)}/reset-password`, adminToken, {
        method: 'POST',
        body: JSON.stringify({
          newPassword: directNewPw,
          forceChangeNextLogin: directForceChange,
        }),
      });
      showToast('success', `Reset password & revoked active sessions for @${directResetUser.username}.`);
      setDirectResetUser(null);
      setDirectNewPw('');
      loadAll();
    } catch (err) {
      showToast('error', err.message || 'Password reset failed');
    }
  };

  const handleToggleForceChange = async (u) => {
    soundManager.playClick();
    const nextVal = !u.mustChangePassword;
    try {
      await adminFetch(`/api/admin/users/${encodeURIComponent(u.id)}/force-password-change`, adminToken, {
        method: 'POST',
        body: JSON.stringify({ mustChange: nextVal }),
      });
      showToast(
        'success',
        nextVal
          ? `Forced password change enabled at next login for @${u.username}.`
          : `Cleared forced password change for @${u.username}.`
      );
      loadAll();
    } catch (err) {
      showToast('error', err.message || 'Action failed');
    }
  };

  const handleRevokeSessions = async (u) => {
    soundManager.playClick();
    try {
      await adminFetch(`/api/admin/users/${encodeURIComponent(u.id)}/revoke-sessions`, adminToken, {
        method: 'POST',
      });
      showToast('success', `Revoked all active sessions for @${u.username}.`);
      loadAll();
    } catch (err) {
      showToast('error', err.message || 'Failed to revoke sessions');
    }
  };

  const handleExportDevicesCsv = async () => {
    soundManager.playClick();
    try {
      const res = await fetch('/api/admin/devices/export.csv', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) throw new Error('Failed to export device records');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ludo-royale-devices-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('success', 'Exported device monitoring data to CSV.');
      loadAll();
    } catch (err) {
      showToast('error', err.message);
    }
  };

  const handleExportLocationsCsv = async () => {
    soundManager.playClick();
    try {
      const qs = new URLSearchParams({
        country: locCountryFilter,
        state: locStateFilter,
        city: locCityFilter,
        range: locRangeFilter,
        startDate: locStartDate,
        endDate: locEndDate,
        search: locSearch,
      }).toString();
      const res = await fetch(`/api/admin/locations/export.csv?${qs}`, {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (!res.ok) throw new Error('Failed to export location analytics');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `ludo-royale-locations-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('success', 'Exported visitor location analytics to CSV.');
      loadAll();
    } catch (err) {
      showToast('error', err.message);
    }
  };

  // Filtered & paginated users
  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const startOfWeek = startOfToday - 6 * 24 * 60 * 60 * 1000;
    const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1).getTime();

    return users.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (dateFilter === 'today' && u.createdAt < startOfToday) return false;
      if (dateFilter === 'week' && u.createdAt < startOfWeek) return false;
      if (dateFilter === 'month' && u.createdAt < startOfMonth) return false;

      if (!q) return true;
      return (
        u.username?.toLowerCase().includes(q) ||
        u.fullName?.toLowerCase().includes(q) ||
        u.displayName?.toLowerCase().includes(q) ||
        u.email?.toLowerCase().includes(q) ||
        u.mobile?.toLowerCase().includes(q) ||
        u.id?.toLowerCase().includes(q)
      );
    });
  }, [users, searchQuery, statusFilter, dateFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredUsers.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pagedUsers = filteredUsers.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  return (
    <div className="dark min-h-screen bg-slate-950 text-slate-100">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Admin Header Banner */}
      <div className="rounded-3xl bg-gradient-to-br from-slate-900 via-indigo-950 to-slate-900 border border-white/10 p-6 text-white shadow-xl flex flex-col lg:flex-row lg:items-center justify-between gap-5">
        <div className="flex items-center gap-4">
          <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-amber-400 to-orange-500 text-slate-950 flex items-center justify-center shadow-lg shrink-0">
            <ShieldCheck className="w-7 h-7" />
          </div>
          <div>
            <div className="text-xs font-extrabold uppercase tracking-widest text-amber-400">
              Ludo Royale Private Control Center
            </div>
            <h1 className="font-display text-2xl sm:text-3xl font-black">
              Admin Dashboard — <span className="text-amber-300">{adminInfo?.name || 'AMAN'}</span>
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
            <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </button>
          <button
            onClick={handleLogout}
            className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-rose-500/20 hover:bg-rose-500/30 text-rose-300 text-xs font-bold transition cursor-pointer"
          >
            <LogOut className="w-4 h-4" /> Logout
          </button>
        </div>
      </div>

      {toast && (
        <div
          className={`flex items-center gap-2 p-3.5 rounded-2xl border text-xs font-bold ${toast.type === 'error'
              ? 'bg-rose-500/10 border-rose-500/30 text-rose-500'
              : 'bg-emerald-500/10 border-emerald-500/30 text-emerald-500'
            }`}
        >
          {toast.type === 'error' ? <AlertCircle className="w-4 h-4" /> : <CheckCircle2 className="w-4 h-4" />}
          <span>{toast.text}</span>
        </div>
      )}

      {/* User Management & Live Telemetry Dashboard KPIs */}
      {overview && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3.5">
          {[
            { icon: Users, label: 'Total Users', val: overview.totalUsers, sub: `${overview.blockedUsers} blocked`, color: 'text-sky-500' },
            { icon: UserCheck, label: 'Active Users', val: overview.activeUsers, sub: 'Verified accounts', color: 'text-emerald-500' },
            { icon: Radio, label: 'Online Now', val: overview.onlineUsersCount, sub: `${overview.activeRoomsCount} active rooms`, color: 'text-indigo-500' },
            { icon: UserPlus, label: 'Registered Today', val: overview.registeredToday, sub: 'Last 24h', color: 'text-amber-500' },
            { icon: Calendar, label: 'This Month', val: overview.registeredThisMonth, sub: 'Monthly signups', color: 'text-orange-500' },
            { icon: Trophy, label: 'Total Matches', val: overview.totalMatches, sub: `${overview.onlineMatches} online`, color: 'text-purple-500' },
          ].map((k) => {
            const Icon = k.icon;
            return (
              <div
                key={k.label}
                className="rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-4 shadow-sm"
              >
                <div className="flex items-center justify-between mb-1.5">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">{k.label}</span>
                  <Icon className={`w-4 h-4 ${k.color}`} />
                </div>
                <div className="font-display text-2xl font-black text-slate-900 dark:text-white">
                  {k.val}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5 truncate">{k.sub}</div>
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
          { id: 'users', label: `User Photo Gallery (${users.length})` },
          {
            id: 'verifications',
            label: `Visitor Identification (${visitorVerifications?.unregistered?.length ?? 0} Unregistered)`,
          },
          { id: 'passwords', label: `Password Management (${pwUsers.length})` },
          { id: 'devices', label: `Device Monitoring (${devices.length})` },
          { id: 'activity', label: `Visitor Activity (${activityOverview?.stats?.currentlyActiveVisitors ?? 0} Live)` },
          { id: 'locations', label: `India & State Map (${locationAnalytics?.stats?.totalVisitors ?? 0})` },
          { id: 'world', label: `Global 3D Map (${globalAnalytics?.stats?.totalCountriesReached ?? 0} Countries)` },
          { id: 'gps', label: `GPS & Nearby Places (${gpsAnalytics?.stats?.consentedSharedCount ?? 0})` },
          { id: 'rooms', label: `Live Rooms (${rooms.length})` },
          { id: 'matches', label: `Match Logs (${matches.length})` },
          { id: 'audit', label: `Registration & Audit Logs (${auditLogs.length})` },
          { id: 'system', label: 'System & Security' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => {
              soundManager.playClick();
              setTab(t.id);
            }}
            className={`px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold transition cursor-pointer ${tab === t.id
                ? 'bg-white dark:bg-slate-800 text-amber-600 dark:text-amber-400 shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
              }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* TAB 1: REGISTERED USERS PHOTO GALLERY */}
      {tab === 'users' && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-md space-y-5">
          {/* Search, Filters & CSV Export */}
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex-1 flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by full name, username, email, mobile, or user ID..."
                className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Status</option>
                <option value="active">Active Only</option>
                <option value="blocked">Blocked Only</option>
              </select>

              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs font-bold text-slate-700 dark:text-slate-200"
              >
                <option value="all">All Dates</option>
                <option value="today">Registered Today</option>
                <option value="week">Last 7 Days</option>
                <option value="month">This Month</option>
              </select>

              <button
                type="button"
                onClick={handleExportCsv}
                className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 hover:bg-emerald-500/25 text-xs font-extrabold transition cursor-pointer"
              >
                <Download className="w-4 h-4" /> Export CSV
              </button>
            </div>
          </div>

          {/* Photo Grid */}
          {pagedUsers.length === 0 ? (
            <div className="py-12 text-center text-sm text-slate-400">
              No registered users match the current search or filters.
            </div>
          ) : (
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {pagedUsers.map((u) => {
                const photoSrc = getUserPhotoSrc(u);
                const isBlocked = u.status === 'blocked';
                return (
                  <div
                    key={u.id}
                    className={`rounded-2xl border overflow-hidden flex flex-col transition shadow-sm hover:shadow-lg ${isBlocked
                        ? 'bg-rose-500/5 border-rose-500/30'
                        : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700'
                      }`}
                  >
                    {/* User Photograph */}
                    <div className="relative aspect-[4/3] bg-slate-900 overflow-hidden group">
                      {photoSrc ? (
                        <img
                          src={photoSrc}
                          alt={u.fullName || u.displayName}
                          onClick={() => setLightboxUser(u)}
                          className="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform duration-300"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center gap-2 text-slate-400 px-3 text-center">
                          <AvatarBadge avatarId={u.avatar} size="lg" />
                          <span className="text-[10px] leading-tight">
                            {u.photoStatus || 'Not Provided'}
                          </span>
                        </div>
                      )}

                      {photoSrc && (
                        <button
                          type="button"
                          onClick={() => setLightboxUser(u)}
                          className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/60 text-white opacity-90 hover:bg-black/80 transition cursor-pointer"
                          title="View full-size photo"
                        >
                          <Maximize2 className="w-3.5 h-3.5" />
                        </button>
                      )}

                      <span
                        className={`absolute top-2 left-2 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase shadow ${isBlocked
                            ? 'bg-rose-500 text-white'
                            : 'bg-emerald-500 text-slate-950'
                          }`}
                      >
                        {isBlocked ? 'Blocked' : 'Active'}
                      </span>
                    </div>

                    {/* User Info */}
                    <div className="p-4 space-y-2 flex-1 flex flex-col justify-between">
                      <div className="space-y-1">
                        <div className="font-display font-bold text-base text-slate-900 dark:text-white truncate">
                          {u.fullName || u.displayName}
                        </div>
                        <div className="text-xs font-semibold text-amber-500 truncate">
                          @{u.username}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          ✉️ {u.email || 'No email'}
                        </div>
                        <div className="text-xs text-slate-500 dark:text-slate-400 truncate">
                          📱 {u.mobile || 'No mobile'}
                        </div>
                        <div className="text-[11px] text-slate-400 pt-1">
                          🕒 {new Date(u.createdAt).toLocaleString()}
                        </div>
                        <div className="text-[10px] font-mono text-slate-400 truncate" title={u.id}>
                          ID: {u.id}
                        </div>
                      </div>

                      {/* Card Controls */}
                      <div className="pt-3 border-t border-slate-200 dark:border-slate-700 flex items-center justify-between gap-1.5">
                        <button
                          type="button"
                          onClick={() => setDetailUser(u)}
                          className="flex-1 inline-flex items-center justify-center gap-1 py-1.5 rounded-lg bg-slate-200/80 dark:bg-slate-700 text-slate-800 dark:text-slate-100 text-[11px] font-bold hover:bg-slate-300 dark:hover:bg-slate-600 transition cursor-pointer"
                        >
                          <Eye className="w-3.5 h-3.5" /> Profile
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleUserStatus(u)}
                          className={`p-1.5 rounded-lg text-xs font-bold transition cursor-pointer ${isBlocked
                              ? 'bg-emerald-500/15 text-emerald-500 hover:bg-emerald-500/25'
                              : 'bg-amber-500/15 text-amber-500 hover:bg-amber-500/25'
                            }`}
                          title={isBlocked ? 'Unblock account' : 'Block account'}
                        >
                          {isBlocked ? <UserCheck className="w-4 h-4" /> : <Ban className="w-4 h-4" />}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteUser(u)}
                          className="p-1.5 rounded-lg bg-rose-500/10 text-rose-500 hover:bg-rose-500/20 transition cursor-pointer"
                          title="Delete account and photo"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* Pagination */}
          {filteredUsers.length > PAGE_SIZE && (
            <div className="pt-2 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-slate-500 dark:text-slate-400 font-semibold">
                Showing {(safePage - 1) * PAGE_SIZE + 1}–{Math.min(safePage * PAGE_SIZE, filteredUsers.length)} of{' '}
                {filteredUsers.length} users
              </span>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  disabled={safePage <= 1}
                  onClick={() => setPage((p) => Math.max(1, p - 1))}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <span className="px-3 font-bold">
                  Page {safePage} / {totalPages}
                </span>
                <button
                  type="button"
                  disabled={safePage >= totalPages}
                  onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                  className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 disabled:opacity-40 cursor-pointer"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* TAB: VISITOR IDENTIFICATION (A. UNREGISTERED VISITORS & B. REGISTERED USERS) */}
      {tab === 'verifications' && (
        <div className="space-y-6">
          {/* Summary Stats Strip & Search */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                label: 'Unregistered Visitors',
                val: visitorVerifications?.stats?.unregisteredCount ?? 0,
                color: 'text-amber-400',
              },
              {
                label: 'Pre-Reg Photos Captured',
                val: visitorVerifications?.stats?.unregisteredWithPhotoCount ?? 0,
                color: 'text-sky-400',
              },
              {
                label: 'Camera Permission Denied',
                val: visitorVerifications?.stats?.permissionDeniedCount ?? 0,
                color: 'text-slate-300',
              },
              {
                label: 'Linked Registered Users',
                val: visitorVerifications?.stats?.linkedRegisteredCount ?? 0,
                color: 'text-emerald-400',
              },
            ].map((card) => (
              <div key={card.label} className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="text-[11px] font-bold text-slate-400">{card.label}</div>
                <div className={`font-display text-2xl font-black mt-1 ${card.color}`}>{card.val}</div>
              </div>
            ))}
          </div>

          <div className="rounded-2xl bg-slate-900 border border-slate-800 p-3.5 flex items-center gap-2">
            <Search className="w-4 h-4 text-slate-400 shrink-0" />
            <input
              type="text"
              value={verifSearch}
              onChange={(e) => setVerifSearch(e.target.value)}
              placeholder="Search unregistered Visitor ID, session ID, device, or registered user..."
              className="flex-1 bg-transparent text-xs text-white focus:outline-none"
            />
          </div>

          {/* SECTION A: UNREGISTERED VISITORS */}
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 shadow-md space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-lg font-black text-white flex items-center gap-2">
                  <Camera className="w-5 h-5 text-amber-400" />
                  <span>A. Unregistered Visitors ({visitorVerifications?.unregistered?.length ?? 0})</span>
                </h2>
                <p className="text-xs text-slate-400">
                  Visitors who opened registration and either captured a live verification photo or declined/skipped camera verification without registering. Never linked to an identity unless they complete registration in the same verified session.
                </p>
              </div>
            </div>

            {(() => {
              const q = verifSearch.trim().toLowerCase();
              const unreg = (visitorVerifications?.unregistered || []).filter((v) => {
                if (!q) return true;
                return `${v.visitorId} ${v.tempSessionId} ${v.deviceBrand} ${v.deviceModel} ${v.photoStatus}`.toLowerCase().includes(q);
              });
              if (unreg.length === 0) {
                return (
                  <div className="py-10 text-center text-sm text-slate-400">
                    No unregistered visitor verification records right now.
                  </div>
                );
              }
              return (
                <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
                  {unreg.map((v) => {
                    const photoSrc = getVerificationPhotoSrc(v);
                    return (
                      <div
                        key={v.id}
                        className="rounded-2xl bg-slate-950/70 border border-slate-800 overflow-hidden flex flex-col"
                      >
                        <div className="relative aspect-[4/3] bg-slate-900 overflow-hidden group">
                          {photoSrc ? (
                            <img
                              src={photoSrc}
                              alt={v.visitorId}
                              onClick={() => setLightboxVerif(v)}
                              className="w-full h-full object-cover cursor-pointer group-hover:scale-105 transition-transform duration-300"
                            />
                          ) : (
                            <div className="w-full h-full flex flex-col items-center justify-center gap-2 px-4 text-center text-slate-400">
                              <CameraOff className="w-7 h-7 text-slate-500" />
                              <span className="text-[11px] font-semibold text-slate-300">
                                {v.photoStatus || 'Not Provided'}
                              </span>
                            </div>
                          )}

                          {photoSrc && (
                            <button
                              type="button"
                              onClick={() => setLightboxVerif(v)}
                              className="absolute bottom-2 right-2 p-1.5 rounded-lg bg-black/70 text-white hover:bg-black cursor-pointer"
                              title="View full-size photograph"
                            >
                              <Maximize2 className="w-3.5 h-3.5" />
                            </button>
                          )}

                          <span className="absolute top-2 left-2 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase bg-amber-500/20 border border-amber-400/40 text-amber-300">
                            {v.registrationStatus}
                          </span>
                        </div>

                        <div className="p-4 space-y-1.5 flex-1 flex flex-col justify-between text-xs">
                          <div className="space-y-1">
                            <div className="font-mono font-bold text-amber-400 truncate" title={v.visitorId}>
                              {v.visitorId}
                            </div>
                            <div className="text-[10px] font-mono text-slate-500 truncate" title={v.tempSessionId}>
                              Session: {v.tempSessionId}
                            </div>
                            <div className="text-[11px] text-slate-300 truncate">
                              {v.deviceBrand} {v.deviceModel} • {v.osName} / {v.browserName}
                            </div>
                            <div className="text-[11px] text-slate-400">
                              🕒 {new Date(v.visitAt).toLocaleString()}
                            </div>
                            <div className="text-[11px] font-semibold text-sky-400 truncate">
                              {v.photoStatus}
                            </div>
                          </div>

                          <div className="pt-2.5 mt-2 border-t border-slate-800 flex items-center gap-1.5">
                            {photoSrc && (
                              <button
                                type="button"
                                onClick={() => handleDeleteVerificationPhoto(v)}
                                className="flex-1 py-1.5 px-2 rounded-lg bg-amber-500/15 text-amber-300 hover:bg-amber-500/25 text-[11px] font-bold cursor-pointer"
                              >
                                Remove Photo
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleDeleteVerificationRecord(v)}
                              className="py-1.5 px-2.5 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 text-[11px] font-bold inline-flex items-center gap-1 cursor-pointer"
                              title="Delete visitor record and photograph"
                            >
                              <Trash2 className="w-3.5 h-3.5" /> Delete
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {/* SECTION B: REGISTERED USERS (WITH RELIABLY LINKED VISITOR VERIFICATION) */}
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 shadow-md space-y-4">
            <div>
              <h2 className="font-display text-lg font-black text-white flex items-center gap-2">
                <UserCheck className="w-5 h-5 text-emerald-400" />
                <span>B. Registered Users ({users.length})</span>
              </h2>
              <p className="text-xs text-slate-400">
                Verified accounts showing registration photographs (when captured) or camera denial status, alongside reliably linked pre-registration session records.
              </p>
            </div>

            {(() => {
              const q = verifSearch.trim().toLowerCase();
              const regList = users.filter((u) => {
                if (!q) return true;
                return `${u.id} ${u.fullName} ${u.username} ${u.email} ${u.photoStatus} ${u.linkedVerification?.visitorId || ''}`
                  .toLowerCase()
                  .includes(q);
              });

              if (regList.length === 0) {
                return <div className="py-8 text-center text-sm text-slate-400">No registered users match your filter.</div>;
              }

              return (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                        <th className="py-3 pr-3">Photo</th>
                        <th className="py-3 px-3">User</th>
                        <th className="py-3 px-3">Photo / Camera Status</th>
                        <th className="py-3 px-3">Linked Pre-Reg Verification</th>
                        <th className="py-3 px-3">Status</th>
                        <th className="py-3 pl-3 text-right">Registered</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {regList.map((u) => {
                        const photoSrc = getUserPhotoSrc(u);
                        return (
                          <tr key={u.id} className="hover:bg-slate-800/40 transition">
                            <td className="py-3 pr-3">
                              {photoSrc ? (
                                <img
                                  src={photoSrc}
                                  alt={u.fullName || u.displayName}
                                  onClick={() => setLightboxUser(u)}
                                  className="w-11 h-11 rounded-xl object-cover ring-1 ring-amber-400/50 cursor-pointer"
                                />
                              ) : (
                                <AvatarBadge avatarId={u.avatar} size="sm" />
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <div className="font-bold text-white">{u.fullName || u.displayName}</div>
                              <div className="text-[11px] text-amber-400 font-semibold">@{u.username}</div>
                              <div className="text-[10px] text-slate-400">{u.email}</div>
                              <div className="text-[10px] font-mono text-slate-500">{u.id}</div>
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`inline-block px-2.5 py-1 rounded-full text-[10px] font-bold ${
                                  photoSrc
                                    ? 'bg-emerald-500/15 text-emerald-400'
                                    : 'bg-slate-800 text-slate-300'
                                }`}
                              >
                                {u.photoStatus || (photoSrc ? 'Photo Captured' : 'Not Provided')}
                              </span>
                            </td>
                            <td className="py-3 px-3">
                              {u.linkedVerification ? (
                                <div className="space-y-0.5">
                                  <div className="font-mono text-[11px] text-sky-400 font-bold">
                                    {u.linkedVerification.visitorId}
                                  </div>
                                  <div className="text-[10px] text-slate-400">
                                    Pre-reg: {new Date(u.linkedVerification.visitAt).toLocaleString()}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-slate-500">Direct / No linked session</span>
                              )}
                            </td>
                            <td className="py-3 px-3">
                              <span
                                className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                  u.status === 'blocked'
                                    ? 'bg-rose-500/15 text-rose-400'
                                    : 'bg-emerald-500/15 text-emerald-400'
                                }`}
                              >
                                {u.status}
                              </span>
                            </td>
                            <td className="py-3 pl-3 text-right text-slate-400 whitespace-nowrap">
                              {new Date(u.createdAt).toLocaleString()}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* TAB: PASSWORD MANAGEMENT */}
      {tab === 'passwords' && (
        <div className="space-y-6">
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-md space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-black text-slate-900 dark:text-white flex items-center gap-2">
                  <KeyRound className="w-5 h-5 text-amber-500" />
                  <span>User Password Management</span>
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Passwords are bcrypt-hashed and masked. Original passwords and hashes are never exposed.
                </p>
              </div>
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 min-w-[240px]">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={pwSearch}
                  onChange={(e) => setPwSearch(e.target.value)}
                  placeholder="Search user ID, name, username, email..."
                  className="flex-1 bg-transparent text-xs text-slate-900 dark:text-white focus:outline-none"
                />
              </div>
            </div>

            {pwUsers.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                No registered users yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] uppercase text-slate-400">
                      <th className="py-3 pr-4">User & ID</th>
                      <th className="py-3 px-3">Email</th>
                      <th className="py-3 px-3">Password</th>
                      <th className="py-3 px-3">Password Status</th>
                      <th className="py-3 px-3">Last Updated</th>
                      <th className="py-3 px-3">Account</th>
                      <th className="py-3 pl-3 text-right">Admin Controls</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/60 dark:divide-slate-800/60">
                    {pwUsers
                      .filter((u) => {
                        const q = pwSearch.trim().toLowerCase();
                        if (!q) return true;
                        return (
                          u.id?.toLowerCase().includes(q) ||
                          u.fullName?.toLowerCase().includes(q) ||
                          u.username?.toLowerCase().includes(q) ||
                          u.email?.toLowerCase().includes(q)
                        );
                      })
                      .map((u) => (
                        <tr key={u.id} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                          <td className="py-3.5 pr-4">
                            <div className="font-bold text-slate-900 dark:text-white">{u.fullName}</div>
                            <div className="text-amber-500 font-semibold">@{u.username}</div>
                            <div className="text-[10px] font-mono text-slate-400 mt-0.5">{u.id}</div>
                          </td>
                          <td className="py-3.5 px-3 text-slate-600 dark:text-slate-300">
                            {u.email || '—'}
                          </td>
                          <td className="py-3.5 px-3">
                            <span className="font-mono tracking-widest px-2.5 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-300 select-none">
                              ••••••••
                            </span>
                          </td>
                          <td className="py-3.5 px-3">
                            <span
                              className={`inline-flex items-center px-2.5 py-1 rounded-full text-[10px] font-extrabold ${
                                u.mustChangePassword
                                  ? 'bg-rose-500/15 text-rose-400'
                                  : u.hasPendingReset
                                  ? 'bg-amber-500/15 text-amber-400'
                                  : 'bg-emerald-500/15 text-emerald-400'
                              }`}
                            >
                              {u.passwordStatus}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-slate-500 dark:text-slate-400 whitespace-nowrap">
                            {new Date(u.passwordUpdatedAt).toLocaleString()}
                          </td>
                          <td className="py-3.5 px-3">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${
                                u.status === 'blocked'
                                  ? 'bg-rose-500/15 text-rose-400'
                                  : 'bg-emerald-500/15 text-emerald-400'
                              }`}
                            >
                              {u.status}
                            </span>
                          </td>
                          <td className="py-3.5 pl-3 text-right">
                            <div className="inline-flex flex-wrap items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => handleGenerateResetLink(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-sky-500/15 text-sky-400 hover:bg-sky-500/25 font-bold cursor-pointer"
                                title="Generate time-limited reset link"
                              >
                                <Link2 className="w-3.5 h-3.5" /> Reset Link
                              </button>
                              <button
                                type="button"
                                onClick={() => {
                                  soundManager.playClick();
                                  setDirectResetUser(u);
                                  setDirectNewPw('');
                                  setDirectForceChange(true);
                                  setShowDirectPw(false);
                                }}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-500/15 text-amber-400 hover:bg-amber-500/25 font-bold cursor-pointer"
                                title="Reset user password directly"
                              >
                                <KeyRound className="w-3.5 h-3.5" /> Reset PW
                              </button>
                              <button
                                type="button"
                                onClick={() => handleToggleForceChange(u)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg font-bold cursor-pointer ${
                                  u.mustChangePassword
                                    ? 'bg-rose-500 text-white'
                                    : 'bg-slate-200 dark:bg-slate-800 text-slate-300 hover:bg-slate-700'
                                }`}
                                title="Toggle force password change at next login"
                              >
                                <ShieldAlert className="w-3.5 h-3.5" />
                                {u.mustChangePassword ? 'Forced' : 'Force Change'}
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRevokeSessions(u)}
                                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 font-bold cursor-pointer"
                                title="Revoke active user sessions"
                              >
                                <Ban className="w-3.5 h-3.5" /> Revoke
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

          {/* Password Update History */}
          <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-md space-y-3">
            <div className="flex items-center gap-2 font-display font-extrabold text-base text-slate-900 dark:text-white">
              <History className="w-5 h-5 text-amber-500" />
              <span>Password Update History</span>
            </div>
            {pwHistory.length === 0 ? (
              <div className="py-8 text-center text-sm text-slate-400">
                No password update events recorded yet.
              </div>
            ) : (
              <div className="space-y-2 max-h-[360px] overflow-y-auto pr-1">
                {pwHistory.map((item) => (
                  <div
                    key={item.id}
                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                  >
                    <div className="space-y-0.5">
                      <div className="flex items-center gap-2">
                        <span className="px-2 py-0.5 rounded-md font-mono font-extrabold text-[10px] bg-sky-500/15 text-sky-400">
                          {item.action}
                        </span>
                        <span className="font-bold text-amber-500">@{item.username}</span>
                        <span className="text-slate-400">• by {item.actor}</span>
                      </div>
                      <div className="text-slate-600 dark:text-slate-300">{item.details}</div>
                    </div>
                    <span className="text-[11px] text-slate-400">
                      {new Date(item.createdAt).toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: DEVICE MONITORING */}
      {tab === 'devices' && (
        <div className="space-y-6">
          {/* Device Usage Statistics */}
          {deviceStats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="text-[11px] font-bold text-slate-400">Total Visitors</div>
                <div className="font-display text-2xl font-black text-white mt-1">
                  {deviceStats.totalVisitors}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {deviceStats.newVisitors} new • {deviceStats.returningVisitors} returning
                </div>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="text-[11px] font-bold text-slate-400">Device Types</div>
                <div className="font-display text-2xl font-black text-amber-400 mt-1">
                  {deviceStats.mobileCount} Mobile
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {deviceStats.tabletCount} Tablet • {deviceStats.desktopCount} Desktop
                </div>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="text-[11px] font-bold text-slate-400">Android vs iOS</div>
                <div className="font-display text-2xl font-black text-emerald-400 mt-1">
                  {deviceStats.androidCount} / {deviceStats.iosCount}
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {deviceStats.otherOsCount} Desktop / Other OS
                </div>
              </div>
              <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="text-[11px] font-bold text-slate-400">Visitor Status</div>
                <div className="font-display text-2xl font-black text-sky-400 mt-1">
                  {deviceStats.registeredCount} Reg
                </div>
                <div className="text-[11px] text-slate-400 mt-0.5">
                  {deviceStats.guestCount} Guest visitors
                </div>
              </div>
            </div>
          )}

          {/* Most Frequently Used Phone Models */}
          {deviceStats?.topModels?.length > 0 && (
            <div className="rounded-2xl bg-slate-900 border border-slate-800 p-4 space-y-2.5">
              <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                Most Frequently Used Models
              </div>
              <div className="flex flex-wrap gap-2">
                {deviceStats.topModels.map((m) => (
                  <span
                    key={`${m.brand}-${m.phoneModel}`}
                    className="inline-flex items-center gap-2 px-3 py-1.5 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200"
                  >
                    <Smartphone className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      {m.brand} {m.phoneModel}
                    </span>
                    <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-400 text-[10px]">
                      {m.count}
                    </span>
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Search, Filters & Table */}
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 shadow-md space-y-5">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
              <div className="flex-1 flex items-center gap-2 px-3.5 py-2.5 rounded-xl bg-slate-800 border border-slate-700">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={deviceSearch}
                  onChange={(e) => setDeviceSearch(e.target.value)}
                  placeholder="Search by phone model, brand, visitor ID, OS, browser, or username..."
                  className="flex-1 bg-transparent text-xs sm:text-sm text-white focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={deviceBrandFilter}
                  onChange={(e) => setDeviceBrandFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200"
                >
                  <option value="all">All Brands</option>
                  {Array.from(new Set(devices.map((d) => d.brand).filter(Boolean))).map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>

                <select
                  value={deviceModelFilter}
                  onChange={(e) => setDeviceModelFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200 max-w-[180px]"
                >
                  <option value="all">All Models</option>
                  {Array.from(
                    new Set(
                      devices
                        .map((d) => d.exactModel || d.phoneModel)
                        .filter(Boolean)
                    )
                  ).map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>

                <select
                  value={deviceTypeFilter}
                  onChange={(e) => setDeviceTypeFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200"
                >
                  <option value="all">All Device Types</option>
                  {Array.from(new Set(devices.map((d) => d.deviceType).filter(Boolean))).map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>

                <select
                  value={deviceOsFilter}
                  onChange={(e) => setDeviceOsFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200"
                >
                  <option value="all">All OS</option>
                  {Array.from(new Set(devices.map((d) => d.osName).filter(Boolean))).map((os) => (
                    <option key={os} value={os}>
                      {os}
                    </option>
                  ))}
                </select>

                <select
                  value={deviceVisitorFilter}
                  onChange={(e) => setDeviceVisitorFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-200"
                >
                  <option value="all">All Visitors</option>
                  <option value="new">New Visitors (1 visit)</option>
                  <option value="returning">Returning Visitors (2+)</option>
                </select>

                <button
                  type="button"
                  onClick={handleExportDevicesCsv}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-emerald-500/15 text-emerald-400 hover:bg-emerald-500/25 text-xs font-extrabold transition cursor-pointer"
                >
                  <Download className="w-4 h-4" /> Export CSV
                </button>
              </div>
            </div>

            {(() => {
              const filteredDevices = devices.filter((d) => {
                const displayModel = d.exactModel || d.phoneModel;
                if (deviceBrandFilter !== 'all' && d.brand !== deviceBrandFilter) return false;
                if (deviceModelFilter !== 'all' && displayModel !== deviceModelFilter) return false;
                if (deviceTypeFilter !== 'all' && d.deviceType !== deviceTypeFilter) return false;
                if (deviceOsFilter !== 'all' && d.osName !== deviceOsFilter) return false;
                if (deviceVisitorFilter === 'new' && d.visitCount > 1) return false;
                if (deviceVisitorFilter === 'returning' && d.visitCount <= 1) return false;

                const q = deviceSearch.trim().toLowerCase();
                if (!q) return true;
                return (
                  d.visitorId?.toLowerCase().includes(q) ||
                  d.brand?.toLowerCase().includes(q) ||
                  d.phoneModel?.toLowerCase().includes(q) ||
                  d.exactModel?.toLowerCase().includes(q) ||
                  d.deviceType?.toLowerCase().includes(q) ||
                  d.osName?.toLowerCase().includes(q) ||
                  d.browserName?.toLowerCase().includes(q) ||
                  d.username?.toLowerCase().includes(q)
                );
              });

              if (filteredDevices.length === 0) {
                return (
                  <div className="py-10 text-center text-sm text-slate-400">
                    No visitor device records match your filters yet.
                  </div>
                );
              }

              return (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                        <th className="py-3 pr-4">Visitor ID</th>
                        <th className="py-3 px-3">Brand</th>
                        <th className="py-3 px-3">Exact Phone Model</th>
                        <th className="py-3 px-3">Type</th>
                        <th className="py-3 px-3">OS / Browser</th>
                        <th className="py-3 px-3">Screen</th>
                        <th className="py-3 pl-3 text-right">First / Last Visit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {filteredDevices.map((d) => (
                        <tr
                          key={d.visitorId}
                          onClick={() => {
                            soundManager.playClick();
                            setDetailDevice(d);
                          }}
                          className="hover:bg-slate-800/50 cursor-pointer transition"
                          title="Click to view full device & user-agent details"
                        >
                          <td className="py-3.5 pr-4">
                            <div className="font-mono font-bold text-amber-400">{d.visitorId}</div>
                            <div className="text-[10px] text-slate-400 mt-0.5 flex items-center gap-1.5">
                              <span>{d.visitCount} visit{d.visitCount === 1 ? '' : 's'}</span>
                              <span>•</span>
                              <span className={d.isRegistered ? 'text-emerald-400 font-bold' : 'text-slate-400'}>
                                {d.isRegistered ? `Registered (@${d.username})` : 'Guest'}
                              </span>
                            </div>
                          </td>
                          <td className="py-3.5 px-3 font-bold text-white">{d.brand || 'Unknown'}</td>
                          <td className="py-3.5 px-3 font-semibold text-slate-200">
                            <div>{d.exactModel || d.phoneModel}</div>
                            {d.exactModel && d.phoneModel && d.exactModel !== d.phoneModel && d.phoneModel !== 'Exact Model Not Available' && (
                              <div className="text-[10px] font-mono text-slate-400">Code: {d.phoneModel}</div>
                            )}
                          </td>
                          <td className="py-3.5 px-3">
                            <span className="px-2 py-0.5 rounded-full bg-slate-800 text-amber-300 text-[10px] font-bold">
                              {d.deviceType}
                            </span>
                          </td>
                          <td className="py-3.5 px-3 text-slate-300">
                            <div>{d.osName} {d.osVersion}</div>
                            <div className="text-[10px] text-slate-400">
                              {d.browserName} {d.browserVersion ? `v${d.browserVersion}` : ''}
                            </div>
                          </td>
                          <td className="py-3.5 px-3 font-mono text-[11px] text-slate-300">
                            {d.screenResolution || 'Unknown'}
                          </td>
                          <td className="py-3.5 pl-3 text-right text-slate-400 whitespace-nowrap">
                            <div>{new Date(d.lastVisitAt).toLocaleString()}</div>
                            <div className="text-[10px] text-slate-500">
                              1st: {new Date(d.firstVisitAt).toLocaleDateString()}
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* TAB: VISITOR TIME & ACTIVITY ANALYTICS */}
      {tab === 'activity' && activityOverview && (
        <div className="space-y-6">
          {/* 7 Analytics KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { label: 'Total Visitors', val: activityOverview.stats.totalVisitors, color: 'text-white' },
              { label: 'Currently Active', val: activityOverview.stats.currentlyActiveVisitors, color: 'text-emerald-400', pulse: true },
              { label: 'Total Visits', val: activityOverview.stats.totalVisits, color: 'text-sky-400' },
              { label: 'Avg Time Spent', val: formatDuration(activityOverview.stats.averageTimeSpentMs), color: 'text-amber-400' },
              { label: 'Total Engagement', val: formatDuration(activityOverview.stats.totalEngagementMs), color: 'text-purple-400' },
              { label: 'New Visitors', val: activityOverview.stats.newVisitors, color: 'text-cyan-400' },
              { label: 'Returning Visitors', val: activityOverview.stats.returningVisitors, color: 'text-orange-400' },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-4"
              >
                <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-400">
                  <span>{card.label}</span>
                  {card.pulse && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />}
                </div>
                <div className={`font-display text-xl font-black mt-1 ${card.color}`}>
                  {card.val}
                </div>
              </div>
            ))}
          </div>

          {/* Real-Time Currently Active Visitors */}
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 shadow-md space-y-4">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 font-display font-black text-base text-white">
                <Activity className="w-5 h-5 text-emerald-400" />
                <span>Real-Time Active Visitors ({activityOverview.activeSessions.length})</span>
              </div>
              <span className="text-[11px] font-semibold text-slate-400">
                Live via Socket.IO
              </span>
            </div>

            {activityOverview.activeSessions.length === 0 ? (
              <div className="py-6 text-center text-xs text-slate-400">
                No visitors are actively browsing right now.
              </div>
            ) : (
              <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {activityOverview.activeSessions.map((s) => {
                  const liveElapsed = Math.max(s.totalMs, nowTick - s.startedAt);
                  return (
                    <div
                      key={s.sessionId}
                      onClick={() => handleOpenVisitorDetail(s.visitorId)}
                      className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800 hover:border-emerald-500/50 cursor-pointer transition space-y-2"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs text-white truncate">
                          {s.username ? `@${s.username}` : 'Guest Visitor'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                            s.isPaused
                              ? 'bg-amber-500/15 text-amber-400'
                              : 'bg-emerald-500/15 text-emerald-400'
                          }`}
                        >
                          {s.isPaused ? 'Paused / Tab Hidden' : 'Active'}
                        </span>
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 truncate">{s.visitorId}</div>
                      <div className="flex items-center justify-between text-xs pt-1 border-t border-slate-800">
                        <span className="text-slate-400">
                          Page: <strong className="text-sky-400">{s.currentPage}</strong>
                        </span>
                        <span className="font-mono font-black text-emerald-400 flex items-center gap-1">
                          <Clock className="w-3 h-3" /> {formatDuration(liveElapsed)}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-400 truncate">
                        {s.brand} {s.deviceModel} • Active: {formatDuration(s.activeMs)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Individual User Activity Table */}
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 shadow-md space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-lg font-black text-white">
                  Visitor Time & Activity History
                </h2>
                <p className="text-xs text-slate-400">
                  Click any visitor row to inspect today/week/month/lifetime duration, page-wise breakdown, and visit logs.
                </p>
              </div>
              <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-800 border border-slate-700 min-w-[240px]">
                <Search className="w-4 h-4 text-slate-400 shrink-0" />
                <input
                  type="text"
                  value={activitySearch}
                  onChange={(e) => setActivitySearch(e.target.value)}
                  placeholder="Search User ID, Visitor ID, Username, Device..."
                  className="flex-1 bg-transparent text-xs text-white focus:outline-none"
                />
              </div>
            </div>

            {(() => {
              const q = activitySearch.trim().toLowerCase();
              const filteredVisitors = activityOverview.visitors.filter((v) => {
                if (!q) return true;
                return (
                  v.visitorId?.toLowerCase().includes(q) ||
                  v.userId?.toLowerCase().includes(q) ||
                  v.username?.toLowerCase().includes(q) ||
                  v.deviceModel?.toLowerCase().includes(q) ||
                  v.brand?.toLowerCase().includes(q)
                );
              });

              if (filteredVisitors.length === 0) {
                return (
                  <div className="py-10 text-center text-sm text-slate-400">
                    No visitor activity records recorded yet.
                  </div>
                );
              }

              return (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead>
                      <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                        <th className="py-3 pr-4">User ID</th>
                        <th className="py-3 px-3">Username</th>
                        <th className="py-3 px-3">Device</th>
                        <th className="py-3 px-3">Total Visits</th>
                        <th className="py-3 px-3">Total Time</th>
                        <th className="py-3 pl-3 text-right">Last Visit</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-800/70">
                      {filteredVisitors.map((v) => (
                        <tr
                          key={v.visitorId}
                          onClick={() => handleOpenVisitorDetail(v.visitorId)}
                          className="hover:bg-slate-800/50 cursor-pointer transition"
                          title="Click for complete visit history & time analytics"
                        >
                          <td className="py-3.5 pr-4">
                            <div className="flex items-center gap-2">
                              {v.isCurrentlyActive && (
                                <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                              )}
                              <span className="font-mono font-bold text-amber-400">
                                {v.userId || v.visitorId}
                              </span>
                            </div>
                            {v.userId && (
                              <div className="text-[10px] font-mono text-slate-500 mt-0.5">
                                {v.visitorId}
                              </div>
                            )}
                          </td>
                          <td className="py-3.5 px-3 font-bold">
                            {v.username ? (
                              <span className="text-emerald-400">@{v.username}</span>
                            ) : (
                              <span className="text-slate-400">Guest</span>
                            )}
                          </td>
                          <td className="py-3.5 px-3 text-slate-300">
                            {v.brand} {v.deviceModel}
                          </td>
                          <td className="py-3.5 px-3 font-bold text-sky-400">
                            {v.totalVisits}
                          </td>
                          <td className="py-3.5 px-3 font-mono font-bold text-white">
                            {formatDuration(v.totalTimeMs)}
                            <div className="text-[10px] text-slate-400 font-normal">
                              Avg: {formatDuration(v.avgSessionMs)}
                            </div>
                          </td>
                          <td className="py-3.5 pl-3 text-right text-slate-400 whitespace-nowrap">
                            {new Date(v.lastVisitAt).toLocaleString()}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              );
            })()}
          </div>
        </div>
      )}

      {/* TAB: VISITOR LOCATION ANALYTICS & INTERACTIVE INDIA MAP */}
      {tab === 'locations' && locationAnalytics && (
        <div className="space-y-6">
          {/* Privacy Notice */}
          <div className="rounded-2xl bg-sky-500/10 border border-sky-500/30 p-3.5 text-xs text-sky-200 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <div>
              <strong>IP-Based Approximate Geolocation Only:</strong> Visitor locations are resolved securely on the backend from IP addresses without requesting GPS permissions. Locations indicate approximate network/city regions rather than exact physical addresses, and IPs are stored in masked form.
            </div>
          </div>

          {/* 7 Geographic Overview KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { label: 'Total Visitors', val: locationAnalytics.stats.totalVisitors, color: 'text-white' },
              { label: 'Total Countries', val: locationAnalytics.stats.totalCountries, color: 'text-sky-400' },
              { label: 'Total States', val: locationAnalytics.stats.totalStates, color: 'text-amber-400' },
              { label: 'Total Cities', val: locationAnalytics.stats.totalCities, color: 'text-cyan-400' },
              {
                label: 'Top State',
                val: locationAnalytics.stats.mostVisitedState?.state || '—',
                sub: locationAnalytics.stats.mostVisitedState ? `${locationAnalytics.stats.mostVisitedState.count} visitors` : 'No data',
                color: 'text-orange-400',
              },
              {
                label: 'Top City',
                val: locationAnalytics.stats.mostVisitedCity?.city || '—',
                sub: locationAnalytics.stats.mostVisitedCity ? `${locationAnalytics.stats.mostVisitedCity.count} visitors` : 'No data',
                color: 'text-purple-400',
              },
              {
                label: 'Currently Active',
                val: locationAnalytics.stats.currentlyActiveVisitors,
                color: 'text-emerald-400',
                pulse: true,
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-4"
              >
                <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-400">
                  <span>{card.label}</span>
                  {card.pulse && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />}
                </div>
                <div className={`font-display text-lg sm:text-xl font-black mt-1 truncate ${card.color}`}>
                  {card.val}
                </div>
                {card.sub && <div className="text-[10px] text-slate-400 mt-0.5 truncate">{card.sub}</div>}
              </div>
            ))}
          </div>

          {/* Filters Bar */}
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2.5 flex-1">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 min-w-[200px] flex-1">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={locSearch}
                    onChange={(e) => setLocSearch(e.target.value)}
                    placeholder="Search Visitor ID, Country, State, City, IP, ISP..."
                    className="flex-1 bg-transparent text-xs text-white focus:outline-none"
                  />
                </div>

                <select
                  value={locCountryFilter}
                  onChange={(e) => {
                    setLocCountryFilter(e.target.value);
                    setLocStateFilter('all');
                    setLocCityFilter('all');
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
                >
                  <option value="all">All Countries</option>
                  {locationAnalytics.filterOptions.countries.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>

                <select
                  value={locStateFilter}
                  onChange={(e) => {
                    setLocStateFilter(e.target.value);
                    setLocCityFilter('all');
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
                >
                  <option value="all">All States</option>
                  {locationAnalytics.filterOptions.states.map((s) => (
                    <option key={s} value={s}>{s}</option>
                  ))}
                </select>

                <select
                  value={locCityFilter}
                  onChange={(e) => setLocCityFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
                >
                  <option value="all">All Cities</option>
                  {locationAnalytics.filterOptions.cities.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>

                <select
                  value={locRangeFilter}
                  onChange={(e) => setLocRangeFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
                >
                  <option value="all">All Dates</option>
                  <option value="today">Today</option>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                  <option value="custom">Custom Range</option>
                </select>
              </div>

              <div className="flex items-center gap-2">
                {(locCountryFilter !== 'all' || locStateFilter !== 'all' || locCityFilter !== 'all' || locRangeFilter !== 'all' || locSearch) && (
                  <button
                    type="button"
                    onClick={() => {
                      setLocCountryFilter('all');
                      setLocStateFilter('all');
                      setLocCityFilter('all');
                      setLocRangeFilter('all');
                      setLocStartDate('');
                      setLocEndDate('');
                      setLocSearch('');
                    }}
                    className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                <button
                  type="button"
                  onClick={handleExportLocationsCsv}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-500/20 hover:bg-emerald-500/30 text-emerald-300 border border-emerald-500/30 text-xs font-bold cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" /> Export CSV
                </button>
              </div>
            </div>

            {locRangeFilter === 'custom' && (
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                <label className="flex items-center gap-2 text-slate-400">
                  From:
                  <input
                    type="date"
                    value={locStartDate}
                    onChange={(e) => setLocStartDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white"
                  />
                </label>
                <label className="flex items-center gap-2 text-slate-400">
                  To:
                  <input
                    type="date"
                    value={locEndDate}
                    onChange={(e) => setLocEndDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Interactive India Map + State-Wise & City-Wise Breakdown */}
          <div className="grid lg:grid-cols-12 gap-5">
            <div className="lg:col-span-6">
              <IndiaLocationMap
                indiaStateStats={locationAnalytics.indiaStateStats}
                selectedState={locStateFilter}
                onSelectState={(st) => {
                  soundManager.playClick();
                  if (st === 'all') {
                    setLocStateFilter('all');
                  } else {
                    setLocCountryFilter('India');
                    setLocStateFilter(st);
                  }
                  setLocCityFilter('all');
                }}
              />
            </div>

            <div className="lg:col-span-6 space-y-5">
              {/* State-Wise Analytics */}
              <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-black text-base text-white">
                    State-Wise Visitor Statistics
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    {locationAnalytics.stateStats.length} state{locationAnalytics.stateStats.length === 1 ? '' : 's'}
                  </span>
                </div>
                {locationAnalytics.stateStats.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    No state-level geographic visitors recorded yet for the active filter.
                  </div>
                ) : (
                  <div className="space-y-2 max-h-60 overflow-y-auto pr-1">
                    {locationAnalytics.stateStats.map((st) => {
                      const topVal = locationAnalytics.stateStats[0]?.visitorCount || 1;
                      const pct = Math.max(6, Math.round((st.visitorCount / topVal) * 100));
                      const activeRow = locStateFilter === st.state;
                      return (
                        <button
                          key={`${st.country}-${st.state}`}
                          type="button"
                          onClick={() => {
                            soundManager.playClick();
                            setLocCountryFilter(st.country);
                            setLocStateFilter(activeRow ? 'all' : st.state);
                            setLocCityFilter('all');
                          }}
                          className={`w-full text-left p-2.5 rounded-2xl border transition cursor-pointer ${
                            activeRow
                              ? 'bg-amber-500/15 border-amber-500/50'
                              : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                          }`}
                        >
                          <div className="flex items-center justify-between text-xs mb-1">
                            <span className="font-bold text-white">
                              {st.state} <span className="text-[10px] text-slate-400">({st.country})</span>
                            </span>
                            <span className="font-mono font-bold text-amber-400">
                              {st.visitorCount} visitor{st.visitorCount === 1 ? '' : 's'} • {st.visitCount} visits
                            </span>
                          </div>
                          <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                            <div
                              className="h-full rounded-full bg-gradient-to-r from-amber-400 to-orange-500"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* City-Wise Visitor Distribution */}
              <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-black text-base text-white">
                    City-Wise Visitor Distribution
                  </h3>
                  <span className="text-[11px] text-slate-400">
                    {locationAnalytics.cityStats.length} cit{locationAnalytics.cityStats.length === 1 ? 'y' : 'ies'}
                  </span>
                </div>
                {locationAnalytics.cityStats.length === 0 ? (
                  <div className="py-6 text-center text-xs text-slate-400">
                    No city-level records for current selection.
                  </div>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                    {locationAnalytics.cityStats.map((ct) => (
                      <button
                        key={`${ct.country}-${ct.state}-${ct.city}`}
                        type="button"
                        onClick={() => {
                          soundManager.playClick();
                          setLocCityFilter(locCityFilter === ct.city ? 'all' : ct.city);
                        }}
                        className={`p-2.5 rounded-2xl border text-left transition cursor-pointer ${
                          locCityFilter === ct.city
                            ? 'bg-cyan-500/15 border-cyan-500/50'
                            : 'bg-slate-950/60 border-slate-800 hover:border-slate-700'
                        }`}
                      >
                        <div className="font-bold text-xs text-white truncate">{ct.city}</div>
                        <div className="text-[10px] text-slate-400 truncate">{ct.state}, {ct.country}</div>
                        <div className="text-[11px] font-mono font-bold text-cyan-400 mt-1">
                          {ct.visitorCount} visitor{ct.visitorCount === 1 ? '' : 's'}
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Country Breakdown */}
              {locationAnalytics.countryStats.length > 0 && (
                <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 flex flex-wrap items-center gap-2">
                  <span className="text-[11px] font-bold text-slate-400 mr-1">Countries:</span>
                  {locationAnalytics.countryStats.map((c) => (
                    <button
                      key={c.country}
                      type="button"
                      onClick={() => {
                        setLocCountryFilter(locCountryFilter === c.country ? 'all' : c.country);
                        setLocStateFilter('all');
                        setLocCityFilter('all');
                      }}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer transition ${
                        locCountryFilter === c.country
                          ? 'bg-sky-500/20 border-sky-400 text-sky-300'
                          : 'bg-slate-950 border-slate-800 text-slate-300 hover:border-slate-600'
                      }`}
                    >
                      {c.country} ({c.visitorCount})
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Visitor Location Table */}
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 shadow-md space-y-4">
            <div>
              <h2 className="font-display text-lg font-black text-white">
                Visitor Location Directory
              </h2>
              <p className="text-xs text-slate-400">
                Click any visitor row to view ISP, approximate coordinates, device details, and location visit history.
              </p>
            </div>

            {locationAnalytics.visitors.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                No visitor location records match your selected filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                      <th className="py-3 pr-4">Visitor ID</th>
                      <th className="py-3 px-3">Country</th>
                      <th className="py-3 px-3">State</th>
                      <th className="py-3 px-3">City</th>
                      <th className="py-3 px-3">IP Address</th>
                      <th className="py-3 pl-3 text-right">Visit Time</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {locationAnalytics.visitors.map((v) => (
                      <tr
                        key={v.visitorId}
                        onClick={() => handleOpenLocationDetail(v.visitorId)}
                        className="hover:bg-slate-800/50 cursor-pointer transition"
                        title="Click for detailed visitor geolocation & device report"
                      >
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-2">
                            {v.isCurrentlyActive && (
                              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                            )}
                            <span className="font-mono font-bold text-amber-400">{v.visitorId}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {v.username ? `@${v.username}` : 'Guest'} • {v.filteredVisits} visit{v.filteredVisits === 1 ? '' : 's'}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 font-semibold text-white">
                          {v.country}
                        </td>
                        <td className="py-3.5 px-3 font-bold text-sky-400">
                          {v.state}
                        </td>
                        <td className="py-3.5 px-3 text-slate-200">
                          {v.city}
                        </td>
                        <td className="py-3.5 px-3 font-mono text-slate-300">
                          {v.ipMasked}
                          {v.isProxy && (
                            <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold">
                              VPN/Proxy
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 pl-3 text-right text-slate-400 whitespace-nowrap">
                          {new Date(v.lastVisitAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: GLOBAL VISITOR TRACKING – INTERACTIVE 3D WORLD MAP */}
      {tab === 'world' && globalAnalytics && (
        <div className="space-y-6">
          {/* Privacy Compliance Notice */}
          <div className="rounded-2xl bg-sky-500/10 border border-sky-500/30 p-3.5 text-xs text-sky-200 flex items-start gap-2.5">
            <ShieldCheck className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <div>
              <strong>Global Approximate IP Geolocation Only:</strong> Visitor locations and coordinates on the 3D globe are derived strictly from backend IP geolocation without GPS permissions. IPs are stored masked, exact residential addresses are never exposed, and access is restricted to verified administrators.
            </div>
          </div>

          {/* Section 5: 7 Global Analytics Dashboard KPI Cards (Above Map) */}
          <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
            {[
              { label: 'Total Global Visitors', val: globalAnalytics.stats.totalGlobalVisitors, color: 'text-white' },
              { label: 'Countries Reached', val: globalAnalytics.stats.totalCountriesReached, color: 'text-sky-400' },
              {
                label: 'Currently Active',
                val: globalAnalytics.stats.currentlyActiveVisitors,
                color: 'text-emerald-400',
                pulse: true,
              },
              { label: 'Total Website Visits', val: globalAnalytics.stats.totalWebsiteVisits, color: 'text-amber-400' },
              {
                label: 'Most Visited Country',
                val: globalAnalytics.stats.mostVisitedCountry?.country || '—',
                sub: globalAnalytics.stats.mostVisitedCountry ? `${globalAnalytics.stats.mostVisitedCountry.count} visitors` : 'No data',
                color: 'text-orange-400',
              },
              {
                label: 'Most Visited City',
                val: globalAnalytics.stats.mostVisitedCity?.city || '—',
                sub: globalAnalytics.stats.mostVisitedCity ? `${globalAnalytics.stats.mostVisitedCity.country} (${globalAnalytics.stats.mostVisitedCity.count})` : 'No data',
                color: 'text-cyan-400',
              },
              {
                label: 'Avg Session Duration',
                val: formatDuration(globalAnalytics.stats.averageSessionDurationMs),
                color: 'text-purple-400',
              },
            ].map((card) => (
              <div
                key={card.label}
                className="rounded-2xl bg-slate-900 border border-slate-800 p-4"
              >
                <div className="flex items-center justify-between gap-1 text-[11px] font-bold text-slate-400">
                  <span>{card.label}</span>
                  {card.pulse && <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />}
                </div>
                <div className={`font-display text-lg sm:text-xl font-black mt-1 truncate ${card.color}`}>
                  {card.val}
                </div>
                {card.sub && <div className="text-[10px] text-slate-400 mt-0.5 truncate">{card.sub}</div>}
              </div>
            ))}
          </div>

          {/* Interactive 3D Globe World Map */}
          <GlobalWorldMap
            countries={globalAnalytics.countries}
            markers={globalAnalytics.markers}
            selectedCountry={globalCountryFilter}
            lastArrival={globalArrival}
            onSelectCountry={(countryName) => {
              handleOpenCountryPopup(countryName);
            }}
            onSelectMarker={(markerProps) => {
              if (markerProps?.country) {
                handleOpenCountryPopup(markerProps.country);
              }
            }}
          />

          {/* Section 7: Global Traffic Analytics Visualizations */}
          <div className="grid lg:grid-cols-12 gap-5">
            {/* Top 10 Countries by Visitors + Traffic % */}
            <div className="lg:col-span-6 rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2 font-display font-black text-base text-white">
                  <BarChart3 className="w-4 h-4 text-sky-400" />
                  <span>Top 10 Countries by Visitors</span>
                </div>
                <span className="text-[11px] text-slate-400">Click country for popup</span>
              </div>
              {globalAnalytics.top10Countries.length === 0 ? (
                <div className="py-6 text-center text-xs text-slate-400">
                  No country traffic recorded yet for the active filter.
                </div>
              ) : (
                <div className="space-y-2.5 max-h-72 overflow-y-auto pr-1">
                  {globalAnalytics.top10Countries.map((c, idx) => (
                    <button
                      key={c.country}
                      type="button"
                      onClick={() => handleOpenCountryPopup(c.country)}
                      className="w-full text-left p-2.5 rounded-2xl bg-slate-950/60 border border-slate-800 hover:border-sky-500/40 transition cursor-pointer"
                    >
                      <div className="flex items-center justify-between text-xs mb-1">
                        <span className="font-bold text-white flex items-center gap-1.5">
                          <span className="text-[10px] font-mono text-slate-500">#{idx + 1}</span>
                          <span>{c.country}</span>
                          {c.currentlyActiveVisitors > 0 && (
                            <span className="px-1.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-400 text-[9px] font-extrabold">
                              {c.currentlyActiveVisitors} live
                            </span>
                          )}
                        </span>
                        <span className="font-mono font-bold text-sky-400">
                          {c.totalVisitors} ({c.percentage}%)
                        </span>
                      </div>
                      <div className="h-1.5 rounded-full bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-gradient-to-r from-sky-400 to-emerald-400"
                          style={{ width: `${Math.max(4, c.percentage)}%` }}
                        />
                      </div>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Top 10 Cities + Continent Breakdown */}
            <div className="lg:col-span-6 space-y-5">
              <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="font-display font-black text-base text-white">
                    Top 10 Cities Worldwide
                  </h3>
                  <span className="text-[11px] text-slate-400">Actual IP geolocation</span>
                </div>
                {globalAnalytics.top10Cities.length === 0 ? (
                  <div className="py-5 text-center text-xs text-slate-400">No cities matched current filter.</div>
                ) : (
                  <div className="grid sm:grid-cols-2 gap-2 max-h-48 overflow-y-auto pr-1">
                    {globalAnalytics.top10Cities.map((ct) => (
                      <button
                        key={`${ct.country}-${ct.city}`}
                        type="button"
                        onClick={() => {
                          setGlobalCountryFilter(ct.country);
                          setGlobalCityFilter(ct.city);
                        }}
                        className="p-2.5 rounded-2xl bg-slate-950/60 border border-slate-800 hover:border-cyan-500/40 text-left transition cursor-pointer"
                      >
                        <div className="font-bold text-xs text-white truncate">{ct.city}</div>
                        <div className="text-[10px] text-slate-400 truncate">{ct.country}</div>
                        <div className="text-[11px] font-mono font-bold text-cyan-400 mt-1">
                          {ct.visitorCount} visitor{ct.visitorCount === 1 ? '' : 's'} • {ct.visitCount} visits
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {/* Visitors by Continent & New vs Returning */}
              <div className="grid sm:grid-cols-2 gap-4">
                <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-2.5">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                    Visitors by Continent
                  </div>
                  {globalAnalytics.continentStats.length === 0 ? (
                    <div className="text-xs text-slate-500 py-2">No continent data yet.</div>
                  ) : (
                    <div className="space-y-1.5 text-xs">
                      {globalAnalytics.continentStats.map((ct) => (
                        <button
                          key={ct.continent}
                          type="button"
                          onClick={() =>
                            setGlobalContinentFilter((prev) => (prev === ct.continent ? 'all' : ct.continent))
                          }
                          className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl border transition cursor-pointer ${
                            globalContinentFilter === ct.continent
                              ? 'bg-amber-500/15 border-amber-500/40 text-amber-300'
                              : 'bg-slate-950/60 border-slate-800 text-slate-200'
                          }`}
                        >
                          <span className="font-semibold">{ct.continent}</span>
                          <span className="font-mono font-bold text-sky-400">{ct.visitorCount}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 space-y-3">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                    New vs Returning & Periods
                  </div>
                  {(() => {
                    const nv = globalAnalytics.visitorBreakdown.newVisitors;
                    const rv = globalAnalytics.visitorBreakdown.returningVisitors;
                    const total = Math.max(1, nv + rv);
                    return (
                      <div className="space-y-2">
                        <div className="flex justify-between text-[11px] font-bold">
                          <span className="text-cyan-400">New: {nv}</span>
                          <span className="text-amber-400">Returning: {rv}</span>
                        </div>
                        <div className="h-2.5 rounded-full bg-slate-800 overflow-hidden flex">
                          <div className="bg-cyan-400 h-full" style={{ width: `${(nv / total) * 100}%` }} />
                          <div className="bg-amber-400 h-full" style={{ width: `${(rv / total) * 100}%` }} />
                        </div>
                      </div>
                    );
                  })()}
                  <div className="grid grid-cols-3 gap-2 pt-1 text-center text-[10px]">
                    {[
                      { label: 'Daily', data: globalAnalytics.trafficPeriods.daily },
                      { label: 'Weekly', data: globalAnalytics.trafficPeriods.weekly },
                      { label: 'Monthly', data: globalAnalytics.trafficPeriods.monthly },
                    ].map((p) => (
                      <div key={p.label} className="p-2 rounded-xl bg-slate-950/70 border border-slate-800">
                        <div className="text-slate-400 font-bold">{p.label}</div>
                        <div className="font-mono font-black text-white text-xs mt-0.5">{p.data.visits}</div>
                        <div className="text-[9px] text-emerald-400">{p.data.visitors} uniq</div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* 14-Day Global Traffic Trends Bar Chart */}
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 space-y-3">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2 font-display font-black text-sm sm:text-base text-white">
                <TrendingUp className="w-4 h-4 text-emerald-400" />
                <span>14-Day Global Traffic Trends</span>
              </div>
              <span className="text-[11px] text-slate-400">Daily visits & unique visitors</span>
            </div>
            {(() => {
              const maxVisits = Math.max(1, ...globalAnalytics.trafficTrends.map((t) => t.visits));
              return (
                <div className="grid grid-cols-7 sm:grid-cols-14 gap-1.5 items-end h-28 pt-3">
                  {globalAnalytics.trafficTrends.map((d) => {
                    const pct = d.visits > 0 ? Math.max(12, Math.round((d.visits / maxVisits) * 100)) : 4;
                    return (
                      <div
                        key={d.date}
                        className="flex flex-col items-center gap-1 h-full justify-end group"
                        title={`${d.date}: ${d.visits} visits (${d.visitors} visitors)`}
                      >
                        <span className="text-[9px] font-mono text-slate-400 opacity-0 group-hover:opacity-100 transition">
                          {d.visits}
                        </span>
                        <div
                          className={`w-full rounded-t-lg transition-all ${
                            d.visits > 0
                              ? 'bg-gradient-to-t from-sky-600 to-emerald-400'
                              : 'bg-slate-800'
                          }`}
                          style={{ height: `${pct}%` }}
                        />
                        <span className="text-[9px] font-mono text-slate-500">
                          {d.date.slice(5)}
                        </span>
                      </div>
                    );
                  })}
                </div>
              );
            })()}
          </div>

          {/* Global Filters Bar */}
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2 flex-1">
                <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 min-w-[200px] flex-1">
                  <Search className="w-4 h-4 text-slate-400 shrink-0" />
                  <input
                    type="text"
                    value={globalSearch}
                    onChange={(e) => setGlobalSearch(e.target.value)}
                    placeholder="Search Visitor ID, Country, City, Device, Username..."
                    className="flex-1 bg-transparent text-xs text-white focus:outline-none"
                  />
                </div>

                <select
                  value={globalCountryFilter}
                  onChange={(e) => {
                    setGlobalCountryFilter(e.target.value);
                    setGlobalCityFilter('all');
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
                >
                  <option value="all">All Countries</option>
                  {globalAnalytics.filterOptions.countries.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>

                <select
                  value={globalCityFilter}
                  onChange={(e) => setGlobalCityFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
                >
                  <option value="all">All Cities</option>
                  {globalAnalytics.filterOptions.cities.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>

                <select
                  value={globalDeviceFilter}
                  onChange={(e) => setGlobalDeviceFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
                >
                  <option value="all">All Devices</option>
                  {globalAnalytics.filterOptions.devices.map((d) => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>

                <select
                  value={globalRangeFilter}
                  onChange={(e) => setGlobalRangeFilter(e.target.value)}
                  className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
                >
                  <option value="all">All Dates</option>
                  <option value="today">Today</option>
                  <option value="7d">Last 7 Days</option>
                  <option value="30d">Last 30 Days</option>
                  <option value="custom">Custom Range</option>
                </select>
              </div>

              {(globalCountryFilter !== 'all' || globalCityFilter !== 'all' || globalDeviceFilter !== 'all' || globalContinentFilter !== 'all' || globalRangeFilter !== 'all' || globalSearch) && (
                <button
                  type="button"
                  onClick={() => {
                    setGlobalCountryFilter('all');
                    setGlobalCityFilter('all');
                    setGlobalDeviceFilter('all');
                    setGlobalContinentFilter('all');
                    setGlobalRangeFilter('all');
                    setGlobalStartDate('');
                    setGlobalEndDate('');
                    setGlobalSearch('');
                  }}
                  className="px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-bold cursor-pointer"
                >
                  Reset Filters
                </button>
              )}
            </div>

            {globalRangeFilter === 'custom' && (
              <div className="flex flex-wrap items-center gap-3 pt-1 text-xs">
                <label className="flex items-center gap-2 text-slate-400">
                  From:
                  <input
                    type="date"
                    value={globalStartDate}
                    onChange={(e) => setGlobalStartDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white"
                  />
                </label>
                <label className="flex items-center gap-2 text-slate-400">
                  To:
                  <input
                    type="date"
                    value={globalEndDate}
                    onChange={(e) => setGlobalEndDate(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-white"
                  />
                </label>
              </div>
            )}
          </div>

          {/* Section 6: Global Visitor Table */}
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 shadow-md space-y-4">
            <div>
              <h2 className="font-display text-lg font-black text-white">
                Global Visitor Directory
              </h2>
              <p className="text-xs text-slate-400">
                Click any visitor row to inspect complete location, masked IP, ISP, coordinates, and device profile.
              </p>
            </div>

            {globalAnalytics.visitors.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                No global visitor records match the active filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                      <th className="py-3 pr-4">Visitor ID</th>
                      <th className="py-3 px-3">Country</th>
                      <th className="py-3 px-3">City</th>
                      <th className="py-3 px-3">Device</th>
                      <th className="py-3 px-3">Visits</th>
                      <th className="py-3 pl-3 text-right">Last Seen</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {globalAnalytics.visitors.map((v) => (
                      <tr
                        key={v.visitorId}
                        onClick={() => handleOpenLocationDetail(v.visitorId)}
                        className="hover:bg-slate-800/50 cursor-pointer transition"
                      >
                        <td className="py-3.5 pr-4">
                          <div className="flex items-center gap-2">
                            {v.isCurrentlyActive && (
                              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse shrink-0" />
                            )}
                            <span className="font-mono font-bold text-amber-400">{v.visitorId}</span>
                          </div>
                          <div className="text-[10px] text-slate-400 mt-0.5">
                            {v.username ? `@${v.username}` : 'Guest'}
                            {v.isProxy && (
                              <span className="ml-1.5 px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[9px] font-bold">
                                VPN/Proxy
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="py-3.5 px-3 font-semibold text-white">
                          {v.country}
                          {v.continent && v.continent !== 'Unknown' && (
                            <div className="text-[10px] text-slate-400">{v.continent}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-sky-400 font-semibold">
                          {v.city}
                          {v.state && v.state !== 'Unknown' && (
                            <div className="text-[10px] text-slate-400">{v.state}</div>
                          )}
                        </td>
                        <td className="py-3.5 px-3 text-slate-200">
                          <div>{v.brand} {v.deviceModel}</div>
                          <div className="text-[10px] text-slate-400">{v.deviceType} • {v.browserName}</div>
                        </td>
                        <td className="py-3.5 px-3 font-mono font-bold text-emerald-400">
                          {v.filteredVisits}
                        </td>
                        <td className="py-3.5 pl-3 text-right text-slate-400 whitespace-nowrap">
                          {new Date(v.lastVisitAt).toLocaleString()}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB: GPS LOCATION & NEARBY PLACES MONITORING */}
      {tab === 'gps' && gpsAnalytics && (
        <div className="space-y-6">
          {/* Consent & Honesty Privacy Banner */}
          <div className="rounded-2xl bg-sky-500/10 border border-sky-500/30 p-3.5 text-xs text-sky-200 flex items-start gap-2.5">
            <Navigation className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
            <div>
              <strong>Consented Precision GPS & OpenStreetMap Verification:</strong> Coordinates and 500-metre landmarks are collected strictly when a visitor clicks <em>Share My Location</em>. Accuracy quality is reported transparently; coarse readings are never labeled exact.
            </div>
          </div>

          {/* 6 KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
            {[
              { label: 'Tracked Consent Checks', val: gpsAnalytics.stats.totalTrackedVisitors, color: 'text-white' },
              { label: 'GPS Shared', val: gpsAnalytics.stats.consentedSharedCount, color: 'text-emerald-400' },
              { label: 'Location Not Shared', val: gpsAnalytics.stats.deniedCount, color: 'text-slate-300' },
              { label: 'With <=500m Landmarks', val: gpsAnalytics.stats.nearbyLandmarkCount, color: 'text-amber-400' },
              { label: 'Countries (GPS)', val: gpsAnalytics.stats.countriesCount, color: 'text-sky-400' },
              { label: 'States (GPS)', val: gpsAnalytics.stats.statesCount, color: 'text-cyan-400' },
            ].map((card) => (
              <div key={card.label} className="rounded-2xl bg-slate-900 border border-slate-800 p-4">
                <div className="text-[11px] font-bold text-slate-400">{card.label}</div>
                <div className={`font-display text-2xl font-black mt-1 ${card.color}`}>{card.val}</div>
              </div>
            ))}
          </div>

          {/* Filter Strip */}
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-4 flex flex-wrap items-center gap-2.5">
            <div className="flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 min-w-[210px] flex-1">
              <Search className="w-4 h-4 text-slate-400 shrink-0" />
              <input
                type="text"
                value={gpsSearch}
                onChange={(e) => setGpsSearch(e.target.value)}
                placeholder="Search Visitor ID, Username, Area, District, Landmark..."
                className="flex-1 bg-transparent text-xs text-white focus:outline-none"
              />
            </div>

            <select
              value={gpsPermFilter}
              onChange={(e) => setGpsPermFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
            >
              <option value="all">All Permission States</option>
              <option value="Shared">Shared GPS Only</option>
              <option value="Location Not Shared">Location Not Shared</option>
            </select>

            <select
              value={gpsCountryFilter}
              onChange={(e) => {
                setGpsCountryFilter(e.target.value);
                setGpsStateFilter('all');
              }}
              className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
            >
              <option value="all">All Countries</option>
              {gpsAnalytics.filterOptions.countries.map((c) => (
                <option key={c} value={c}>{c}</option>
              ))}
            </select>

            <select
              value={gpsStateFilter}
              onChange={(e) => setGpsStateFilter(e.target.value)}
              className="px-3 py-2 rounded-xl bg-slate-800 border border-slate-700 text-xs font-semibold text-white"
            >
              <option value="all">All States</option>
              {gpsAnalytics.filterOptions.states.map((s) => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Main GPS Monitoring Table */}
          <div className="rounded-3xl bg-slate-900 border border-slate-800 p-5 sm:p-6 shadow-md space-y-4">
            <div>
              <h2 className="font-display text-lg font-black text-white">
                GPS Location & Nearby Places Monitoring
              </h2>
              <p className="text-xs text-slate-400">
                Click any row to open the interactive Leaflet 500-metre map, nearby landmarks list, and complete GPS update history.
              </p>
            </div>

            {gpsAnalytics.visitors.length === 0 ? (
              <div className="py-10 text-center text-sm text-slate-400">
                No consented or declined GPS records match the selected filters.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead>
                    <tr className="border-b border-slate-800 text-[11px] uppercase text-slate-400">
                      <th className="py-3 pr-3">Visitor / User</th>
                      <th className="py-3 px-3">Coordinates & Accuracy</th>
                      <th className="py-3 px-3">Country / State / District</th>
                      <th className="py-3 px-3">City & Exact Area</th>
                      <th className="py-3 px-3">Nearest Landmark (&lt;=500m)</th>
                      <th className="py-3 px-3">Permission & Time</th>
                      <th className="py-3 pl-3 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-800/70">
                    {gpsAnalytics.visitors.map((v) => {
                      const shared = v.permissionStatus === 'Shared';
                      return (
                        <tr
                          key={v.visitorId}
                          onClick={() => handleOpenGpsDetail(v.visitorId)}
                          className="hover:bg-slate-800/50 cursor-pointer transition"
                        >
                          <td className="py-3.5 pr-3">
                            <div className="font-mono font-bold text-amber-400">{v.visitorId}</div>
                            <div className="text-[11px] font-semibold mt-0.5">
                              {v.username ? (
                                <span className="text-emerald-400">@{v.username}</span>
                              ) : (
                                <span className="text-slate-400">Guest</span>
                              )}
                            </div>
                          </td>
                          <td className="py-3.5 px-3">
                            {shared && v.latitude !== null && v.longitude !== null ? (
                              <>
                                <div className="font-mono font-bold text-white">
                                  {v.latitude.toFixed(5)}, {v.longitude.toFixed(5)}
                                </div>
                                <div className="text-[10px] text-sky-300 mt-0.5">
                                  {v.accuracyMeters !== null ? `±${v.accuracyMeters} m` : 'Unreported'} • {v.accuracyQuality}
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-500">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-3">
                            {shared ? (
                              <>
                                <div className="font-semibold text-white">{v.country}</div>
                                <div className="text-[11px] text-sky-400">
                                  {v.state}{v.district ? ` • ${v.district}` : ''}
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-500">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-3">
                            {shared ? (
                              <>
                                <div className="font-semibold text-slate-200">{v.city}</div>
                                <div className="text-[11px] text-amber-300 truncate max-w-[180px]">
                                  {v.exactAreaName || 'Area unavailable'}
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-500">—</span>
                            )}
                          </td>
                          <td className="py-3.5 px-3">
                            {shared && v.nearestLandmarkName ? (
                              <>
                                <div className="font-bold text-emerald-300 truncate max-w-[200px]">
                                  {v.nearestLandmarkName}
                                </div>
                                <div className="text-[10px] text-slate-400">
                                  {v.nearestLandmarkCategory} • <strong className="text-white">{v.nearestLandmarkDistanceMeters} m</strong>
                                </div>
                              </>
                            ) : (
                              <span className="text-slate-500">{shared ? 'None within 500m' : '—'}</span>
                            )}
                          </td>
                          <td className="py-3.5 px-3 whitespace-nowrap">
                            <span
                              className={`inline-block px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                shared
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : 'bg-slate-800 text-slate-300'
                              }`}
                            >
                              {v.permissionStatus}
                            </span>
                            <div className="text-[10px] text-slate-400 mt-1">
                              {new Date(v.collectedAt).toLocaleString()}
                            </div>
                          </td>
                          <td className="py-3.5 pl-3 text-right">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteGpsVisitor(v.visitorId);
                              }}
                              className="p-2 rounded-lg bg-rose-500/15 text-rose-400 hover:bg-rose-500/25 cursor-pointer"
                              title="Delete GPS data & history"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: LIVE ROOMS */}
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
                        <span className="font-mono font-black text-amber-500 text-base">{r.code}</span>
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300">
                          {r.isPrivate ? <Lock className="w-3 h-3" /> : <Globe className="w-3 h-3" />}
                          {r.isPrivate ? 'Private' : 'Public'}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${r.status === 'PLAYING'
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
                          className={`w-2 h-2 rounded-full ${p.connected ? 'bg-emerald-500' : 'bg-rose-500'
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

      {/* TAB 4: REGISTRATION HISTORY & AUDIT LOGS */}
      {tab === 'audit' && (
        <div className="rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-md space-y-3">
          <div className="flex items-center gap-2 font-display font-extrabold text-base text-slate-900 dark:text-white mb-2">
            <FileText className="w-5 h-5 text-amber-500" />
            <span>Registration History & Security Audit Trail</span>
          </div>
          {auditLogs.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-400">No audit entries recorded yet.</div>
          ) : (
            <div className="space-y-2 max-h-[520px] overflow-y-auto pr-1">
              {auditLogs.map((log) => (
                <div
                  key={log.id}
                  className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="space-y-0.5">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded-md font-mono font-extrabold text-[10px] bg-amber-500/15 text-amber-600 dark:text-amber-400">
                        {log.action}
                      </span>
                      <span className="font-bold text-slate-700 dark:text-slate-200">
                        by {log.adminName}
                      </span>
                    </div>
                    <div className="text-slate-600 dark:text-slate-300">{log.details}</div>
                  </div>
                  <span className="text-[11px] text-slate-400">
                    {new Date(log.createdAt).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 5: SYSTEM & SECURITY */}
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
                <div>• Photo Storage: Private <code className="font-mono">data/uploads/users/</code></div>
                <div>• Transport: Socket.IO WebSocket + HTTP Polling</div>
              </div>
            </div>
            <div className="space-y-2">
              <h3 className="font-display font-extrabold text-base text-slate-900 dark:text-white">
                Security & Telemetry
              </h3>
              <div className="space-y-1.5 text-slate-600 dark:text-slate-300 text-xs">
                <div>• Total User Captures: <strong>{overview.totalUserCaptures}</strong></div>
                <div>• Total User Sixes Rolled: <strong>{overview.totalUserSixes}</strong></div>
                <div>• Active WebSocket Clients: <strong>{overview.connectedSockets}</strong></div>
                <div>• Photo Access: Role-gated (Owner or Admin only)</div>
                <div>• Password Hashing: Bcrypt (cost 12) + HMAC-SHA256 JWT</div>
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

      {/* FULL-SIZE PHOTO LIGHTBOX MODAL */}
      {lightboxUser && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxUser(null)}
        >
          <div
            className="max-w-lg w-full rounded-3xl bg-slate-900 border border-white/15 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 text-white">
              <div>
                <div className="font-display font-bold">{lightboxUser.fullName || lightboxUser.displayName}</div>
                <div className="text-xs text-slate-400">@{lightboxUser.username} • {lightboxUser.email}</div>
              </div>
              <button
                onClick={() => setLightboxUser(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[75vh]">
              <img
                src={getUserPhotoSrc(lightboxUser)}
                alt={lightboxUser.fullName || lightboxUser.displayName}
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* FULL-SIZE VISITOR VERIFICATION PHOTO LIGHTBOX */}
      {lightboxVerif && (
        <div
          className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setLightboxVerif(null)}
        >
          <div
            className="max-w-lg w-full rounded-3xl bg-slate-900 border border-white/15 overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10 text-white">
              <div>
                <div className="font-mono font-bold text-amber-400 text-sm">{lightboxVerif.visitorId}</div>
                <div className="text-xs text-slate-400">
                  {lightboxVerif.registrationStatus} • {new Date(lightboxVerif.visitAt).toLocaleString()}
                </div>
              </div>
              <button
                onClick={() => setLightboxVerif(null)}
                className="p-2 rounded-xl bg-white/10 hover:bg-white/20 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="bg-black flex items-center justify-center max-h-[75vh]">
              <img
                src={getVerificationPhotoSrc(lightboxVerif)}
                alt={lightboxVerif.visitorId}
                className="max-h-[70vh] w-auto object-contain"
              />
            </div>
          </div>
        </div>
      )}

      {/* INDIVIDUAL USER PROFILE DETAIL MODAL */}
      {detailUser && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setDetailUser(null)}
        >
          <div
            className="max-w-lg w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-5"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-4">
                {getUserPhotoSrc(detailUser) ? (
                  <img
                    src={getUserPhotoSrc(detailUser)}
                    alt={detailUser.fullName}
                    onClick={() => setLightboxUser(detailUser)}
                    className="w-20 h-20 rounded-2xl object-cover ring-2 ring-amber-400 cursor-pointer"
                  />
                ) : (
                  <AvatarBadge avatarId={detailUser.avatar} size="xl" />
                )}
                <div>
                  <h3 className="font-display text-xl font-black text-slate-900 dark:text-white">
                    {detailUser.fullName || detailUser.displayName}
                  </h3>
                  <div className="text-xs font-bold text-amber-500">@{detailUser.username}</div>
                  <span
                    className={`inline-block mt-1.5 px-2.5 py-0.5 rounded-full text-[10px] font-extrabold uppercase ${detailUser.status === 'blocked'
                        ? 'bg-rose-500/15 text-rose-500'
                        : 'bg-emerald-500/15 text-emerald-500'
                      }`}
                  >
                    {detailUser.status} • Role: {detailUser.role}
                  </span>
                </div>
              </div>
              <button
                onClick={() => setDetailUser(null)}
                className="p-2 rounded-xl bg-slate-100 dark:bg-slate-800 text-slate-500 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-50 dark:bg-slate-800/60 p-4 rounded-2xl border border-slate-200 dark:border-slate-800">
              <div>
                <div className="text-slate-400 font-semibold">Email</div>
                <div className="font-bold text-slate-800 dark:text-slate-100 break-all">{detailUser.email || '—'}</div>
              </div>
              <div>
                <div className="text-slate-400 font-semibold">Mobile</div>
                <div className="font-bold text-slate-800 dark:text-slate-100">{detailUser.mobile || '—'}</div>
              </div>
              <div>
                <div className="text-slate-400 font-semibold">Registered</div>
                <div className="font-bold text-slate-800 dark:text-slate-100">
                  {new Date(detailUser.createdAt).toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-400 font-semibold">User ID</div>
                <div className="font-mono text-[11px] text-slate-600 dark:text-slate-300 break-all">{detailUser.id}</div>
              </div>
            </div>

            <div className="grid grid-cols-4 gap-2 text-center">
              {[
                { label: 'Games', val: detailUser.gamesPlayed },
                { label: 'Wins', val: detailUser.wins },
                { label: 'Captures', val: detailUser.captures },
                { label: 'Sixes', val: detailUser.sixesRolled },
              ].map((s) => (
                <div key={s.label} className="p-2.5 rounded-xl bg-slate-100 dark:bg-slate-800">
                  <div className="font-display font-black text-base text-amber-500">{s.val}</div>
                  <div className="text-[11px] text-slate-500">{s.label}</div>
                </div>
              ))}
            </div>

            <div className="flex flex-wrap gap-2 pt-1">
              <button
                type="button"
                onClick={() => handleToggleUserStatus(detailUser)}
                className={`flex-1 py-2.5 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer ${detailUser.status === 'blocked'
                    ? 'bg-emerald-500 text-slate-950'
                    : 'bg-amber-500 text-slate-950'
                  }`}
              >
                {detailUser.status === 'blocked' ? <UserCheck className="w-4 h-4" /> : <Ban className="w-4 h-4" />}
                {detailUser.status === 'blocked' ? 'Unblock User' : 'Block User'}
              </button>
              <button
                type="button"
                onClick={() => handleResetUserStats(detailUser.id, detailUser.fullName)}
                className="px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-200 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" /> Reset Stats
              </button>
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(detailUser)}
                className="px-4 py-2.5 rounded-xl bg-rose-500 text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Trash2 className="w-3.5 h-3.5" /> Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* GENERATED PASSWORD RESET LINK MODAL */}
      {resetLinkModal && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setResetLinkModal(null)}
        >
          <div
            className="max-w-lg w-full rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center">
                  <Link2 className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="font-display font-black text-base">
                    Time-Limited Password Reset Link
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    For @{resetLinkModal.user.username} • Expires {new Date(resetLinkModal.expiresAt).toLocaleTimeString()}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResetLinkModal(null)}
                className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3 rounded-xl bg-slate-950 border border-slate-800 font-mono text-xs text-amber-300 break-all select-all">
              {resetLinkModal.url}
            </div>

            <p className="text-[11px] text-slate-400">
              Share this secure one-time link with the user. It expires in 30 minutes and automatically revokes active sessions upon use.
            </p>

            <div className="flex gap-2.5">
              <button
                type="button"
                onClick={async () => {
                  await navigator.clipboard.writeText(resetLinkModal.url);
                  setCopiedResetUrl(true);
                  setTimeout(() => setCopiedResetUrl(false), 1800);
                }}
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-sky-400 to-indigo-500 text-slate-950 font-extrabold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
              >
                {copiedResetUrl ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                {copiedResetUrl ? 'Copied Reset Link!' : 'Copy Reset Link'}
              </button>
              <button
                type="button"
                onClick={() => setResetLinkModal(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 font-bold text-xs cursor-pointer"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADMIN DIRECT RESET USER PASSWORD MODAL */}
      {directResetUser && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setDirectResetUser(null)}
        >
          <form
            onSubmit={handleDirectResetSubmit}
            className="max-w-md w-full rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-4 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <div>
                <h3 className="font-display font-black text-base">
                  Reset Password — @{directResetUser.username}
                </h3>
                <p className="text-[11px] text-slate-400">
                  Sets a new bcrypt-hashed password and revokes all active user sessions.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDirectResetUser(null)}
                className="p-2 rounded-xl bg-slate-800 text-slate-400 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1.5">
                New Temporary Password
              </label>
              <div className="relative">
                <input
                  type={showDirectPw ? 'text' : 'password'}
                  required
                  minLength={6}
                  value={directNewPw}
                  onChange={(e) => setDirectNewPw(e.target.value)}
                  placeholder="At least 6 characters"
                  className="w-full px-3.5 pr-10 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setShowDirectPw((v) => !v)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white cursor-pointer"
                >
                  {showDirectPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <label className="flex items-center gap-2.5 text-xs text-slate-300 cursor-pointer">
              <input
                type="checkbox"
                checked={directForceChange}
                onChange={(e) => setDirectForceChange(e.target.checked)}
                className="accent-amber-500 w-4 h-4"
              />
              <span>Force user to change password at next login</span>
            </label>

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => setDirectResetUser(null)}
                className="px-4 py-2.5 rounded-xl bg-slate-800 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-xs cursor-pointer"
              >
                Reset Password & Revoke Sessions
              </button>
            </div>
          </form>
        </div>
      )}

      {/* INDIVIDUAL DEVICE DETAILS MODAL */}
      {detailDevice && (
        <div
          className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setDetailDevice(null)}
        >
          <div
            className="max-w-lg w-full rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-5 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center">
                  {detailDevice.deviceType === 'Mobile' || detailDevice.deviceType === 'Android Phone' || detailDevice.deviceType === 'iPhone' ? (
                    <Smartphone className="w-6 h-6" />
                  ) : detailDevice.deviceType === 'Tablet' ? (
                    <Tablet className="w-6 h-6" />
                  ) : (
                    <Monitor className="w-6 h-6" />
                  )}
                </div>
                <div>
                  <h3 className="font-display text-lg font-black">
                    {detailDevice.brand} — {detailDevice.exactModel || detailDevice.phoneModel}
                  </h3>
                  <div className="font-mono text-xs text-amber-400">{detailDevice.visitorId}</div>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailDevice(null)}
                className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs bg-slate-950/70 p-4 rounded-2xl border border-slate-800">
              <div>
                <div className="text-slate-400">Device Manufacturer</div>
                <div className="font-bold text-white mt-0.5">{detailDevice.brand}</div>
              </div>
              <div>
                <div className="text-slate-400">Exact Phone Model</div>
                <div className="font-bold text-white mt-0.5">{detailDevice.exactModel || detailDevice.phoneModel}</div>
                {detailDevice.phoneModel && detailDevice.phoneModel !== (detailDevice.exactModel || '') && (
                  <div className="text-[10px] font-mono text-slate-400">SKU: {detailDevice.phoneModel}</div>
                )}
              </div>
              <div>
                <div className="text-slate-400">Operating System</div>
                <div className="font-bold text-white mt-0.5">
                  {detailDevice.osName} {detailDevice.osVersion || ''}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Browser</div>
                <div className="font-bold text-white mt-0.5">
                  {detailDevice.browserName} {detailDevice.browserVersion || ''}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Screen Resolution</div>
                <div className="font-bold text-white mt-0.5">{detailDevice.screenResolution || 'Unknown'}</div>
              </div>
              <div>
                <div className="text-slate-400">Device Type</div>
                <div className="font-bold text-amber-400 mt-0.5">{detailDevice.deviceType}</div>
              </div>
              <div>
                <div className="text-slate-400">First Visit</div>
                <div className="font-semibold text-slate-200 mt-0.5">
                  {new Date(detailDevice.firstVisitAt).toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Last Visit</div>
                <div className="font-semibold text-slate-200 mt-0.5">
                  {new Date(detailDevice.lastVisitAt).toLocaleString()}
                </div>
              </div>
              <div>
                <div className="text-slate-400">Total Website Visits</div>
                <div className="font-black text-emerald-400 text-sm mt-0.5">{detailDevice.visitCount}</div>
              </div>
              <div>
                <div className="text-slate-400">Visitor Account Status</div>
                <div className="font-bold mt-0.5">
                  {detailDevice.isRegistered ? (
                    <span className="text-emerald-400">Registered (@{detailDevice.username})</span>
                  ) : (
                    <span className="text-slate-300">Guest</span>
                  )}
                </div>
              </div>
              <div className="col-span-2">
                <div className="text-slate-400">User-Agent Information</div>
                <div className="font-mono text-[10px] text-slate-300 break-all mt-0.5">
                  {detailDevice.userAgent || 'Unknown'}
                </div>
              </div>
            </div>

            <button
              type="button"
              onClick={() => setDetailDevice(null)}
              className="w-full py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 font-bold text-xs cursor-pointer"
            >
              Close Details
            </button>
          </div>
        </div>
      )}

      {/* DETAILED VISITOR TIME & ACTIVITY MODAL */}
      {(visitorDetail || detailLoading) && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !detailLoading && setVisitorDetail(null)}
        >
          <div
            className="max-w-3xl w-full max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-5 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            {detailLoading && !visitorDetail ? (
              <div className="py-12 text-center text-sm text-slate-400">Loading visitor analytics...</div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                      Visitor Time & Activity Profile
                    </div>
                    <h3 className="font-display text-xl font-black mt-0.5">
                      {visitorDetail.visitor.username
                        ? `@${visitorDetail.visitor.username}`
                        : 'Guest Visitor'}{' '}
                      <span className="text-sm font-mono text-slate-400">
                        ({visitorDetail.visitor.visitorId})
                      </span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-1">
                      {visitorDetail.visitor.brand} {visitorDetail.visitor.deviceModel} •{' '}
                      {visitorDetail.visitor.osName} {visitorDetail.visitor.osVersion} •{' '}
                      {visitorDetail.visitor.browserName} • IP: {visitorDetail.visitor.ipMasked || 'Masked'}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setVisitorDetail(null)}
                    className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                {/* Detailed Time Breakdown KPIs */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  {[
                    { label: 'Today', val: formatDuration(visitorDetail.metrics.todayMs), color: 'text-emerald-400' },
                    { label: 'This Week', val: formatDuration(visitorDetail.metrics.weekMs), color: 'text-sky-400' },
                    { label: 'This Month', val: formatDuration(visitorDetail.metrics.monthMs), color: 'text-indigo-400' },
                    { label: 'Lifetime Total', val: formatDuration(visitorDetail.metrics.lifetimeMs), color: 'text-amber-400' },
                    { label: 'Active Time', val: formatDuration(visitorDetail.metrics.activeLifetimeMs), color: 'text-emerald-400' },
                    { label: 'Inactive / Paused', val: formatDuration(visitorDetail.metrics.inactiveLifetimeMs), color: 'text-slate-300' },
                    { label: 'Average / Visit', val: formatDuration(visitorDetail.metrics.avgVisitMs), color: 'text-white' },
                    { label: 'Longest / Shortest', val: `${formatDuration(visitorDetail.metrics.longestVisitMs)} / ${formatDuration(visitorDetail.metrics.shortestVisitMs)}`, color: 'text-orange-400' },
                  ].map((m) => (
                    <div key={m.label} className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
                      <div className="text-[11px] text-slate-400">{m.label}</div>
                      <div className={`font-mono font-black text-sm mt-1 ${m.color}`}>{m.val}</div>
                    </div>
                  ))}
                </div>

                {/* Page-Wise Time Spent & Visits Per Day */}
                <div className="grid sm:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2.5">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                      Page-Wise Time Spent
                    </div>
                    {visitorDetail.pageBreakdown.length === 0 ? (
                      <div className="text-xs text-slate-500">No page durations recorded yet.</div>
                    ) : (
                      <div className="space-y-1.5 text-xs">
                        {visitorDetail.pageBreakdown.map((p) => (
                          <div key={p.page} className="flex items-center justify-between">
                            <span className="font-semibold text-slate-200 capitalize">{p.page}</span>
                            <span className="font-mono font-bold text-amber-400">
                              {formatDuration(p.durationMs)}
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2.5">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                      Visits Per Day ({visitorDetail.visitor.totalVisits} total)
                    </div>
                    {visitorDetail.visitsPerDay.length === 0 ? (
                      <div className="text-xs text-slate-500">No daily visits recorded yet.</div>
                    ) : (
                      <div className="space-y-1.5 text-xs max-h-36 overflow-y-auto">
                        {visitorDetail.visitsPerDay.map((d) => (
                          <div key={d.date} className="flex items-center justify-between">
                            <span className="font-mono text-slate-300">{d.date}</span>
                            <span className="text-sky-400 font-bold">
                              {d.count} visit{d.count === 1 ? '' : 's'} ({formatDuration(d.totalMs)})
                            </span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                {/* Complete Session Visit History */}
                <div className="space-y-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                    Complete Visit History ({visitorDetail.sessions.length} sessions)
                  </div>
                  <div className="space-y-2 max-h-64 overflow-y-auto pr-1">
                    {visitorDetail.sessions.map((s) => (
                      <div
                        key={s.sessionId}
                        className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div className="space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span
                              className={`px-2 py-0.5 rounded-full text-[10px] font-extrabold ${
                                s.isActive
                                  ? 'bg-emerald-500/15 text-emerald-400'
                                  : 'bg-slate-800 text-slate-400'
                              }`}
                            >
                              {s.isActive ? (s.isPaused ? 'LIVE (PAUSED)' : 'LIVE') : 'ENDED'}
                            </span>
                            <span className="font-semibold text-slate-200">
                              {new Date(s.startedAt).toLocaleString()} → {new Date(s.endedAt).toLocaleTimeString()}
                            </span>
                          </div>
                          <div className="text-[11px] text-slate-400">
                            Active: <strong className="text-emerald-400">{formatDuration(s.activeMs)}</strong> •
                            Inactive: <strong>{formatDuration(s.inactiveMs)}</strong> •
                            Last Page: <strong className="text-sky-400">{s.currentPage}</strong>
                          </div>
                        </div>
                        <div className="font-mono font-black text-amber-400">
                          {formatDuration(s.totalMs)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* VISITOR LOCATION DETAIL MODAL */}
      {(locationDetail || locationDetailLoading) && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !locationDetailLoading && setLocationDetail(null)}
        >
          <div
            className="max-w-2xl w-full max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-5 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            {locationDetailLoading && !locationDetail ? (
              <div className="py-12 text-center text-sm text-slate-400">Loading visitor location profile...</div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-amber-500/15 text-amber-400 flex items-center justify-center shrink-0">
                      <Compass className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                        Approximate IP Geolocation Profile
                      </div>
                      <h3 className="font-display text-lg font-black mt-0.5">
                        {locationDetail.visitor.city}, {locationDetail.visitor.state}, {locationDetail.visitor.country}
                      </h3>
                      <div className="text-xs font-mono text-slate-400">{locationDetail.visitor.visitorId}</div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setLocationDetail(null)}
                    className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs bg-slate-950/70 p-4 rounded-2xl border border-slate-800">
                  <div>
                    <div className="text-slate-400">Username</div>
                    <div className="font-bold text-emerald-400 mt-0.5">
                      {locationDetail.visitor.username ? `@${locationDetail.visitor.username}` : 'Guest Visitor'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Country</div>
                    <div className="font-bold text-white mt-0.5">{locationDetail.visitor.country}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">State / Region</div>
                    <div className="font-bold text-sky-400 mt-0.5">{locationDetail.visitor.state}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">City</div>
                    <div className="font-bold text-white mt-0.5">{locationDetail.visitor.city}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">IP Address (Masked)</div>
                    <div className="font-mono font-bold text-amber-300 mt-0.5">
                      {locationDetail.visitor.ipMasked}
                      {locationDetail.visitor.isProxy ? ' (VPN/Proxy)' : ''}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">ISP</div>
                    <div className="font-bold text-slate-200 mt-0.5">{locationDetail.visitor.isp || 'Unknown'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Approx. Coordinates</div>
                    <div className="font-mono font-bold text-cyan-400 mt-0.5">
                      {locationDetail.visitor.latitude !== null && locationDetail.visitor.longitude !== null
                        ? `${Number(locationDetail.visitor.latitude).toFixed(4)}, ${Number(locationDetail.visitor.longitude).toFixed(4)}`
                        : 'Unavailable'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Timezone</div>
                    <div className="font-semibold text-slate-200 mt-0.5">{locationDetail.visitor.timezone || '—'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Device Model</div>
                    <div className="font-bold text-white mt-0.5">
                      {locationDetail.visitor.brand} {locationDetail.visitor.deviceModel}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Browser</div>
                    <div className="font-bold text-slate-200 mt-0.5">
                      {locationDetail.visitor.browserName} {locationDetail.visitor.browserVersion || ''}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Operating System</div>
                    <div className="font-bold text-slate-200 mt-0.5">
                      {locationDetail.visitor.osName} {locationDetail.visitor.osVersion || ''}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Total Visits</div>
                    <div className="font-black text-emerald-400 mt-0.5">{locationDetail.visitor.totalVisits}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">First Visit</div>
                    <div className="font-semibold text-slate-200 mt-0.5">
                      {new Date(locationDetail.visitor.firstVisitAt).toLocaleString()}
                    </div>
                  </div>
                  <div className="sm:col-span-2">
                    <div className="text-slate-400">Last Visit</div>
                    <div className="font-semibold text-slate-200 mt-0.5">
                      {new Date(locationDetail.visitor.lastVisitAt).toLocaleString()}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="text-xs font-extrabold uppercase tracking-wider text-slate-400">
                    Location Visit History ({locationDetail.visitHistory.length})
                  </div>
                  <div className="space-y-2 max-h-52 overflow-y-auto pr-1">
                    {locationDetail.visitHistory.map((h) => (
                      <div
                        key={h.id}
                        className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800 flex flex-wrap items-center justify-between gap-2 text-xs"
                      >
                        <div>
                          <div className="font-bold text-white">
                            {h.city}, {h.state}, {h.country}
                          </div>
                          <div className="text-[11px] text-slate-400 font-mono">
                            IP: {h.ipMasked} • ISP: {h.isp}
                          </div>
                        </div>
                        <div className="text-[11px] text-slate-400">
                          {new Date(h.visitedAt).toLocaleString()}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* COUNTRY INFORMATION POPUP MODAL */}
      {(countryPopup || countryPopupLoading) && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !countryPopupLoading && setCountryPopup(null)}
        >
          <div
            className="max-w-xl w-full max-h-[90vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-5 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            {countryPopupLoading && !countryPopup ? (
              <div className="py-12 text-center text-sm text-slate-400">Loading country statistics...</div>
            ) : (
              <>
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="w-11 h-11 rounded-2xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                      <Globe className="w-6 h-6" />
                    </div>
                    <div>
                      <div className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
                        {countryPopup.continent} {countryPopup.countryCode ? `• ${countryPopup.countryCode}` : ''}
                      </div>
                      <h3 className="font-display text-xl font-black mt-0.5">
                        {countryPopup.countryName}
                      </h3>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setCountryPopup(null)}
                    className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  {[
                    { label: 'Total Visitors', val: countryPopup.totalVisitors, color: 'text-white' },
                    { label: 'Currently Active', val: countryPopup.currentlyActiveVisitors, color: 'text-emerald-400' },
                    { label: 'Registered Users', val: countryPopup.registeredUsers, color: 'text-sky-400' },
                    { label: 'Guest Visitors', val: countryPopup.guestVisitors, color: 'text-amber-300' },
                    { label: 'Total Website Visits', val: countryPopup.totalVisits, color: 'text-orange-400' },
                    { label: 'Average Time Spent', val: formatDuration(countryPopup.averageTimeSpentMs), color: 'text-purple-400' },
                  ].map((item) => (
                    <div key={item.label} className="p-3 rounded-2xl bg-slate-950/70 border border-slate-800">
                      <div className="text-[11px] text-slate-400">{item.label}</div>
                      <div className={`font-display font-black text-base mt-0.5 ${item.color}`}>{item.val}</div>
                    </div>
                  ))}
                </div>

                <div className="grid sm:grid-cols-2 gap-3 text-xs">
                  <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2">
                    <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                      Most Popular Cities
                    </div>
                    {countryPopup.mostPopularCities.length === 0 ? (
                      <div className="text-slate-500">No city visits recorded from {countryPopup.countryName} yet.</div>
                    ) : (
                      <div className="space-y-1.5">
                        {countryPopup.mostPopularCities.map((ct) => (
                          <div key={ct.city} className="flex items-center justify-between">
                            <span className="font-semibold text-white">{ct.city}</span>
                            <span className="font-mono font-bold text-cyan-400">{ct.count} visitor{ct.count === 1 ? '' : 's'}</span>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 flex flex-col justify-between space-y-3">
                    <div>
                      <div className="text-[11px] font-extrabold uppercase tracking-wider text-slate-400">
                        Last Visitor Activity
                      </div>
                      <div className="font-semibold text-slate-200 mt-1.5">
                        {countryPopup.lastVisitorActivity
                          ? new Date(countryPopup.lastVisitorActivity).toLocaleString()
                          : 'No recorded activity yet'}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        setGlobalCountryFilter(countryPopup.countryName);
                        setGlobalCityFilter('all');
                        setCountryPopup(null);
                      }}
                      className="w-full py-2 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs cursor-pointer transition"
                    >
                      Filter Dashboard to {countryPopup.countryName}
                    </button>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* PRECISE GPS MAP, 500M LANDMARKS & HISTORY MODAL */}
      {(gpsDetail || gpsDetailLoading) && (
        <div
          className="fixed inset-0 z-[60] bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => !gpsDetailLoading && setGpsDetail(null)}
        >
          <div
            className="max-w-4xl w-full max-h-[92vh] overflow-y-auto rounded-3xl bg-slate-900 border border-slate-800 p-6 shadow-2xl space-y-5 text-white"
            onClick={(e) => e.stopPropagation()}
          >
            {gpsDetailLoading && !gpsDetail ? (
              <div className="py-12 text-center text-sm text-slate-400">Loading GPS & 500m landmark report...</div>
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-extrabold uppercase tracking-wider text-emerald-400">
                      {gpsDetail.profile.permissionStatus} • {gpsDetail.profile.totalShares} consented share{gpsDetail.profile.totalShares === 1 ? '' : 's'}
                    </div>
                    <h3 className="font-display text-xl font-black mt-0.5">
                      {gpsDetail.profile.username ? `@${gpsDetail.profile.username}` : 'Guest Visitor'}{' '}
                      <span className="font-mono text-sm text-amber-400">({gpsDetail.profile.visitorId})</span>
                    </h3>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleDeleteGpsVisitor(gpsDetail.profile.visitorId)}
                      className="inline-flex items-center gap-1 px-3 py-2 rounded-xl bg-rose-500/15 hover:bg-rose-500/25 text-rose-300 text-xs font-bold cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" /> Delete GPS History
                    </button>
                    <button
                      type="button"
                      onClick={() => setGpsDetail(null)}
                      className="p-2 rounded-xl bg-slate-800 text-slate-400 hover:text-white cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>

                {/* Interactive Leaflet Map (500m Radius + Landmarks) */}
                <GpsPrecisionMap
                  latitude={gpsDetail.profile.latitude}
                  longitude={gpsDetail.profile.longitude}
                  accuracyMeters={gpsDetail.profile.accuracyMeters}
                  accuracyQuality={gpsDetail.profile.accuracyQuality}
                  exactAreaName={gpsDetail.profile.exactAreaName}
                  city={gpsDetail.profile.city}
                  nearbyPlaces={gpsDetail.profile.nearbyPlaces}
                  focusedPlaceId={focusedLandmarkId}
                  onSelectPlace={(p) => setFocusedLandmarkId(p.id)}
                />

                {/* Full Address & GPS Metadata Grid */}
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs bg-slate-950/70 p-4 rounded-2xl border border-slate-800">
                  <div>
                    <div className="text-slate-400">Country</div>
                    <div className="font-bold text-white mt-0.5">{gpsDetail.profile.country}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">State</div>
                    <div className="font-bold text-sky-400 mt-0.5">{gpsDetail.profile.state}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">District</div>
                    <div className="font-bold text-white mt-0.5">{gpsDetail.profile.district || '—'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">City</div>
                    <div className="font-bold text-white mt-0.5">{gpsDetail.profile.city}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Locality / Sub-Locality</div>
                    <div className="font-bold text-slate-200 mt-0.5">
                      {[gpsDetail.profile.locality, gpsDetail.profile.subLocality].filter(Boolean).join(' / ') || '—'}
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400">Neighbourhood</div>
                    <div className="font-bold text-slate-200 mt-0.5">{gpsDetail.profile.neighbourhood || '—'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Road / Street</div>
                    <div className="font-bold text-slate-200 mt-0.5">{gpsDetail.profile.road || '—'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">PIN Code</div>
                    <div className="font-mono font-bold text-amber-300 mt-0.5">{gpsDetail.profile.pinCode || '—'}</div>
                  </div>
                  <div className="col-span-2">
                    <div className="text-slate-400">Exact Identifiable Area</div>
                    <div className="font-bold text-emerald-300 mt-0.5">{gpsDetail.profile.exactAreaName || 'Unavailable'}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">GPS Accuracy & Altitude</div>
                    <div className="font-bold text-cyan-300 mt-0.5">
                      {gpsDetail.profile.accuracyMeters !== null ? `±${gpsDetail.profile.accuracyMeters} m` : 'Unreported'}
                      {gpsDetail.profile.altitude !== null ? ` • Alt ${gpsDetail.profile.altitude} m` : ''}
                    </div>
                    <div className="text-[10px] text-slate-400">{gpsDetail.profile.accuracyQuality}</div>
                  </div>
                  <div>
                    <div className="text-slate-400">Device GPS Timestamp</div>
                    <div className="font-semibold text-slate-200 mt-0.5">
                      {gpsDetail.profile.deviceTimestamp
                        ? new Date(gpsDetail.profile.deviceTimestamp).toLocaleString()
                        : new Date(gpsDetail.profile.collectedAt).toLocaleString()}
                    </div>
                  </div>
                </div>

                {/* Nearby Landmarks Within 500m & First vs Latest History */}
                <div className="grid md:grid-cols-2 gap-4">
                  <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2.5">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-amber-400">
                      Nearby Landmarks Within 500m ({gpsDetail.profile.nearbyPlaces.length})
                    </div>
                    {gpsDetail.profile.nearbyPlaces.length === 0 ? (
                      <div className="text-xs text-slate-400 py-3">
                        No named public landmarks within 500m found in OpenStreetMap for these coordinates.
                      </div>
                    ) : (
                      <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1 text-xs">
                        {gpsDetail.profile.nearbyPlaces.map((p, idx) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() => setFocusedLandmarkId(p.id)}
                            className={`w-full text-left p-2.5 rounded-xl border transition cursor-pointer ${
                              focusedLandmarkId === p.id
                                ? 'bg-amber-500/15 border-amber-500/50'
                                : 'bg-slate-900 border-slate-800 hover:border-slate-700'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-bold text-white">
                                {idx === 0 ? '★ ' : ''}{p.name}
                              </span>
                              <span className="font-mono font-bold text-emerald-400 shrink-0">{p.distanceMeters} m</span>
                            </div>
                            <div className="text-[10px] text-sky-400 font-semibold">{p.category}</div>
                            {p.address && <div className="text-[10px] text-slate-400 truncate">{p.address}</div>}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="p-4 rounded-2xl bg-slate-950/60 border border-slate-800 space-y-2.5">
                    <div className="text-xs font-extrabold uppercase tracking-wider text-sky-400">
                      Location History & Comparison ({gpsDetail.history.length})
                    </div>
                    {gpsDetail.profile.firstSharedAt && gpsDetail.profile.firstLatitude !== null && (
                      <div className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 text-[11px] space-y-1">
                        <div className="flex justify-between">
                          <span className="text-slate-400">First Shared:</span>
                          <span className="font-mono text-slate-200">
                            {gpsDetail.profile.firstLatitude.toFixed(5)}, {gpsDetail.profile.firstLongitude.toFixed(5)}
                          </span>
                        </div>
                        <div className="flex justify-between">
                          <span className="text-slate-400">Latest Shared:</span>
                          <span className="font-mono text-emerald-400">
                            {gpsDetail.profile.latitude?.toFixed(5)}, {gpsDetail.profile.longitude?.toFixed(5)}
                          </span>
                        </div>
                      </div>
                    )}
                    <div className="space-y-1.5 max-h-44 overflow-y-auto pr-1 text-xs">
                      {gpsDetail.history.map((h) => (
                        <div key={h.id} className="p-2.5 rounded-xl bg-slate-900 border border-slate-800 space-y-0.5">
                          <div className="flex justify-between">
                            <span className="font-bold text-white">
                              {h.exactAreaName || h.city || 'Unknown Area'}
                            </span>
                            <span className="font-mono text-amber-400">
                              {h.accuracyMeters !== null ? `±${h.accuracyMeters}m` : ''}
                            </span>
                          </div>
                          <div className="text-[10px] font-mono text-slate-400">
                            {h.latitude?.toFixed(5)}, {h.longitude?.toFixed(5)}
                            {h.nearestLandmarkName ? ` • Near ${h.nearestLandmarkName} (${h.nearestLandmarkDistanceMeters}m)` : ''}
                          </div>
                          <div className="text-[10px] text-slate-500">
                            {new Date(h.collectedAt).toLocaleString()}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      )}

      {/* DELETE USER CONFIRMATION MODAL */}
      {confirmDeleteUser && (
        <div className="fixed inset-0 z-[60] bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="max-w-sm w-full rounded-3xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 p-6 shadow-2xl space-y-4">
            <h3 className="font-display text-lg font-black text-rose-500">
              Delete User & Profile Photo?
            </h3>
            <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
              This will permanently remove <strong>{confirmDeleteUser.fullName || confirmDeleteUser.displayName}</strong> (@{confirmDeleteUser.username}) and delete their stored camera photograph from the server.
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                onClick={() => setConfirmDeleteUser(null)}
                className="flex-1 py-2.5 rounded-xl bg-slate-100 dark:bg-slate-800 font-bold text-xs cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleDeleteUserConfirmed}
                className="flex-1 py-2.5 rounded-xl bg-rose-500 text-white font-bold text-xs hover:bg-rose-600 cursor-pointer"
              >
                Delete Permanently
              </button>
            </div>
          </div>
        </div>
      )}
      </div>
    </div>
  );
}
