import { detectDeviceInfo, getOrCreateVisitorId } from './deviceDetector';

const SESSION_ID_KEY = 'ludo_royale_activity_session_id';

function getOrCreateSessionId() {
  try {
    const existing = sessionStorage.getItem(SESSION_ID_KEY);
    if (existing && /^[a-zA-Z0-9_-]{8,64}$/.test(existing)) {
      return existing;
    }
  } catch {
    // ignore
  }
  const randomPart =
    typeof crypto !== 'undefined' && crypto.randomUUID
      ? crypto.randomUUID().replace(/-/g, '').slice(0, 16)
      : `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`;
  const id = `ses-${randomPart}`;
  try {
    sessionStorage.setItem(SESSION_ID_KEY, id);
  } catch {
    // ignore
  }
  return id;
}

class ActivityTracker {
  constructor() {
    this.started = false;
    this.sessionId = null;
    this.visitorId = null;
    this.authToken = null;
    this.currentPage = 'home';
    this.activeMs = 0;
    this.inactiveMs = 0;
    this.pageDurations = {};
    this.lastTickAt = Date.now();
    this.heartbeatTimer = null;
    this.handleVisibility = this.handleVisibility.bind(this);
    this.handleUnload = this.handleUnload.bind(this);
  }

  setAuthToken(token) {
    this.authToken = token || null;
  }

  flushElapsed() {
    const now = Date.now();
    const delta = Math.max(0, now - this.lastTickAt);
    this.lastTickAt = now;
    const isVisible = typeof document !== 'undefined' ? document.visibilityState === 'visible' : true;

    if (isVisible) {
      this.activeMs += delta;
      this.pageDurations[this.currentPage] = (this.pageDurations[this.currentPage] || 0) + delta;
    } else {
      this.inactiveMs += delta;
    }
    return { isPaused: !isVisible };
  }

  async start(initialPage = 'home', authToken = null) {
    if (authToken) this.authToken = authToken;
    this.currentPage = initialPage || 'home';
    if (this.started) {
      this.sendHeartbeat();
      return;
    }
    this.started = true;
    this.sessionId = getOrCreateSessionId();
    this.visitorId = getOrCreateVisitorId();
    this.lastTickAt = Date.now();

    document.addEventListener('visibilitychange', this.handleVisibility);
    window.addEventListener('pagehide', this.handleUnload);
    window.addEventListener('beforeunload', this.handleUnload);

    let deviceModel = 'Unknown Model';
    let brand = 'Unknown Brand';
    try {
      const info = await detectDeviceInfo();
      deviceModel = info.phoneModel;
      brand = info.brand;
    } catch {
      // ignore
    }

    try {
      const headers = { 'Content-Type': 'application/json' };
      if (this.authToken) headers.Authorization = `Bearer ${this.authToken}`;
      await fetch('/api/visitors/activity/start', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sessionId: this.sessionId,
          visitorId: this.visitorId,
          deviceModel,
          brand,
          currentPage: this.currentPage,
        }),
      });
    } catch {
      // Offline resilient: will sync on heartbeat
    }

    if (this.heartbeatTimer) clearInterval(this.heartbeatTimer);
    this.heartbeatTimer = setInterval(() => {
      this.sendHeartbeat();
    }, 10000);
  }

  setPage(nextPage) {
    if (!nextPage || nextPage === this.currentPage) return;
    if (!this.started) {
      this.currentPage = nextPage;
      return;
    }
    this.flushElapsed();
    this.currentPage = nextPage;
    this.sendHeartbeat();
  }

  handleVisibility() {
    if (!this.started) return;
    this.flushElapsed();
    this.sendHeartbeat();
  }

  async sendHeartbeat() {
    if (!this.started || !this.sessionId || !this.visitorId) return;
    const { isPaused } = this.flushElapsed();
    try {
      const headers = { 'Content-Type': 'application/json' };
      if (this.authToken) headers.Authorization = `Bearer ${this.authToken}`;
      await fetch('/api/visitors/activity/heartbeat', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          sessionId: this.sessionId,
          visitorId: this.visitorId,
          activeMs: this.activeMs,
          inactiveMs: this.inactiveMs,
          isPaused,
          currentPage: this.currentPage,
          pageDurations: this.pageDurations,
        }),
      });
    } catch {
      // Keep accumulating locally during transient network loss
    }
  }

  handleUnload() {
    if (!this.started || !this.sessionId || !this.visitorId) return;
    this.flushElapsed();
    const payload = JSON.stringify({
      sessionId: this.sessionId,
      visitorId: this.visitorId,
      authToken: this.authToken,
      activeMs: this.activeMs,
      inactiveMs: this.inactiveMs,
      currentPage: this.currentPage,
      pageDurations: this.pageDurations,
    });

    let sent = false;
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function') {
      try {
        const blob = new Blob([payload], { type: 'text/plain;charset=UTF-8' });
        sent = navigator.sendBeacon('/api/visitors/activity/end', blob);
      } catch {
        sent = false;
      }
    }
    if (!sent) {
      try {
        fetch('/api/visitors/activity/end', {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: payload,
          keepalive: true,
        }).catch(() => {});
      } catch {
        // ignore
      }
    }
  }

  stop() {
    if (!this.started) return;
    if (this.heartbeatTimer) {
      clearInterval(this.heartbeatTimer);
      this.heartbeatTimer = null;
    }
    document.removeEventListener('visibilitychange', this.handleVisibility);
    window.removeEventListener('pagehide', this.handleUnload);
    window.removeEventListener('beforeunload', this.handleUnload);
    this.started = false;
  }
}

export const activityTracker = new ActivityTracker();
