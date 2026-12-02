import React, { useEffect, useState } from 'react';
import {
  MapPin,
  Navigation,
  ShieldCheck,
  X,
  Loader2,
  CheckCircle2,
  AlertTriangle,
} from 'lucide-react';
import { getOrCreateVisitorId } from '../utils/deviceDetector';
import { soundManager } from '../utils/soundManager';

const GPS_CONSENT_KEY = 'ludo_royale_gps_consent_state';
const GPS_TOKEN_KEY = 'ludo_royale_gps_session_token';
const GPS_SUMMARY_KEY = 'ludo_royale_gps_summary';
const GPS_BANNER_DISMISSED_KEY = 'ludo_royale_gps_banner_dismissed';

export function getStoredGpsSessionToken() {
  try {
    return sessionStorage.getItem(GPS_TOKEN_KEY) || '';
  } catch {
    return '';
  }
}

export function clearStoredGpsSessionToken() {
  try {
    sessionStorage.removeItem(GPS_TOKEN_KEY);
  } catch {
    // ignore
  }
}

export default function LocationConsentBanner({
  variant = 'banner', // 'banner' | 'card'
  authToken = '',
  onGpsToken,
}) {
  const [status, setStatus] = useState('prompt'); // 'prompt' | 'requesting' | 'shared' | 'denied' | 'dismissed'
  const [summary, setSummary] = useState(null);

  useEffect(() => {
    try {
      const savedState = sessionStorage.getItem(GPS_CONSENT_KEY);
      const savedSummary = JSON.parse(sessionStorage.getItem(GPS_SUMMARY_KEY) || 'null');
      const bannerDismissed = sessionStorage.getItem(GPS_BANNER_DISMISSED_KEY) === '1';

      if (savedState === 'shared' && savedSummary) {
        setStatus('shared');
        setSummary(savedSummary);
        const tok = sessionStorage.getItem(GPS_TOKEN_KEY) || '';
        if (tok) onGpsToken?.(tok);
      } else if (savedState === 'denied') {
        setStatus('denied');
      } else if (variant === 'banner' && bannerDismissed) {
        setStatus('dismissed');
      }
    } catch {
      // ignore storage errors
    }
  }, [variant]); // eslint-disable-line react-hooks/exhaustive-deps

  const reportDeniedToServer = async (kind = 'denied') => {
    try {
      const visitorId = getOrCreateVisitorId();
      const headers = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      await fetch('/api/gps-location/status', {
        method: 'POST',
        headers,
        body: JSON.stringify({ visitorId, status: kind }),
      });
    } catch {
      // non-blocking
    }
  };

  const handleShareLocation = () => {
    soundManager.playClick();
    // Never repeatedly request after explicit browser denial in this session
    if (status === 'denied') return;

    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      try {
        sessionStorage.setItem(GPS_CONSENT_KEY, 'denied');
      } catch {
        // ignore
      }
      setStatus('denied');
      reportDeniedToServer('unavailable');
      return;
    }

    setStatus('requesting');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        try {
          const visitorId = getOrCreateVisitorId();
          const headers = { 'Content-Type': 'application/json' };
          if (authToken) headers.Authorization = `Bearer ${authToken}`;
          const res = await fetch('/api/gps-location/report', {
            method: 'POST',
            headers,
            body: JSON.stringify({
              visitorId,
              latitude: pos.coords.latitude,
              longitude: pos.coords.longitude,
              accuracy: pos.coords.accuracy,
              altitude: pos.coords.altitude,
              timestamp: pos.timestamp,
            }),
          });
          const data = await res.json().catch(() => ({}));
          if (!res.ok) throw new Error(data.error || 'Failed to record location.');

          const info = {
            accuracyMeters: data.accuracyMeters,
            accuracyQuality: data.accuracyQuality,
            area: data.exactAreaName || data.city || '',
            city: data.city,
            state: data.state,
            country: data.country,
            nearestLandmark: data.nearestLandmark,
          };
          setSummary(info);
          setStatus('shared');
          try {
            sessionStorage.setItem(GPS_CONSENT_KEY, 'shared');
            sessionStorage.setItem(GPS_SUMMARY_KEY, JSON.stringify(info));
            if (data.gpsSessionToken) {
              sessionStorage.setItem(GPS_TOKEN_KEY, data.gpsSessionToken);
            }
          } catch {
            // ignore
          }
          if (data.gpsSessionToken) onGpsToken?.(data.gpsSessionToken);
          soundManager.playSixSparkle();
        } catch {
          setStatus('prompt');
        }
      },
      () => {
        // Permission denied or unavailable -> record cleanly & never re-prompt automatically
        try {
          sessionStorage.setItem(GPS_CONSENT_KEY, 'denied');
        } catch {
          // ignore
        }
        setStatus('denied');
        reportDeniedToServer('denied');
      },
      {
        enableHighAccuracy: true,
        timeout: 15000,
        maximumAge: 0,
      }
    );
  };

  const handleDeclineOrContinue = () => {
    soundManager.playClick();
    try {
      sessionStorage.setItem(GPS_CONSENT_KEY, 'denied');
      if (variant === 'banner') {
        sessionStorage.setItem(GPS_BANNER_DISMISSED_KEY, '1');
      }
    } catch {
      // ignore
    }
    setStatus(variant === 'banner' ? 'dismissed' : 'denied');
    reportDeniedToServer('denied');
  };

  if (variant === 'banner') {
    if (status === 'dismissed' || status === 'denied' || status === 'shared') {
      return null;
    }
    return (
      <div className="bg-slate-900 border-b border-sky-500/30 text-slate-100 px-4 py-2.5 text-xs">
        <div className="max-w-7xl mx-auto flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-start sm:items-center gap-2.5">
            <Navigation className="w-4 h-4 text-sky-400 shrink-0 mt-0.5 sm:mt-0" />
            <span>
              <strong>Optional Location Verification:</strong> Share your device GPS location for website security and visitor verification, or continue playing normally without sharing.
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleShareLocation}
              disabled={status === 'requesting'}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-sky-500 hover:bg-sky-400 text-slate-950 font-extrabold text-xs cursor-pointer disabled:opacity-60 transition"
            >
              {status === 'requesting' ? (
                <>
                  <Loader2 className="w-3.5 h-3.5 animate-spin" /> Locating...
                </>
              ) : (
                <>
                  <MapPin className="w-3.5 h-3.5" /> Share My Location
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDeclineOrContinue}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs cursor-pointer"
            >
              <X className="w-3.5 h-3.5" /> Not Now
            </button>
          </div>
        </div>
      </div>
    );
  }

  // Card variant for Registration flow
  return (
    <div className="rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
          <Navigation className="w-4 h-4 text-sky-500 shrink-0" />
          <span>Optional GPS Security Check</span>
        </div>
        {status === 'shared' && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" /> Shared
          </span>
        )}
      </div>

      <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
        Location information may be collected with your explicit permission for website security and visitor identification. You can always register and play Ludo without sharing your location.
      </p>

      {status === 'prompt' && (
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={handleShareLocation}
            className="flex-1 min-w-[160px] py-2.5 px-4 rounded-xl bg-gradient-to-r from-sky-400 to-cyan-500 text-slate-950 font-extrabold text-xs shadow hover:brightness-105 transition flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <MapPin className="w-4 h-4" /> Share My Location
          </button>
          <button
            type="button"
            onClick={handleDeclineOrContinue}
            className="py-2.5 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer"
          >
            Continue Without Location
          </button>
        </div>
      )}

      {status === 'requesting' && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-900 text-slate-200 text-xs font-semibold">
          <Loader2 className="w-4 h-4 animate-spin text-sky-400 shrink-0" />
          <span>Requesting high-accuracy GPS position...</span>
        </div>
      )}

      {status === 'shared' && summary && (
        <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-xs space-y-1">
          <div className="flex items-center gap-1.5 font-bold text-emerald-700 dark:text-emerald-300">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              Location Shared: {[summary.area, summary.city, summary.state].filter((x) => x && x !== 'Unknown').join(', ') || 'Recorded'}
            </span>
          </div>
          {summary.accuracyMeters !== null && (
            <div className="text-[11px] text-slate-600 dark:text-slate-300">
              Accuracy: <strong>±{summary.accuracyMeters} m</strong> ({summary.accuracyQuality})
            </div>
          )}
          {summary.nearestLandmark?.name && (
            <div className="text-[11px] text-sky-600 dark:text-sky-300">
              Nearest Place: {summary.nearestLandmark.name} ({summary.nearestLandmark.category}, {summary.nearestLandmark.distanceMeters} m)
            </div>
          )}
        </div>
      )}

      {status === 'denied' && (
        <div className="flex items-center gap-2 p-3 rounded-xl bg-slate-200/80 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300">
          <AlertTriangle className="w-4 h-4 text-slate-400 shrink-0" />
          <span>
            <strong>Location Not Shared</strong> — Registration and Ludo gameplay continue normally.
          </span>
        </div>
      )}
    </div>
  );
}
