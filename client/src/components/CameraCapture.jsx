import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Camera,
  RefreshCw,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  Loader2,
} from 'lucide-react';
import { soundManager } from '../utils/soundManager';

export default function CameraCapture({
  active = true,
  uploadedPreview = '',
  onUploadSuccess,
  onResetUpload,
  triggerRequestKey = 0,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const capturedOnceRef = useRef(false);

  const [permissionState, setPermissionState] = useState('idle'); // 'idle' | 'requesting' | 'granted' | 'denied'
  const [consentConfirmed, setConsentConfirmed] = useState(false);
  const [videoReady, setVideoReady] = useState(false);
  const [countdown, setCountdown] = useState(null); // 3 | 2 | 1 | null
  const [phase, setPhase] = useState('consent'); // 'consent' | 'countdown' | 'capturing' | 'uploading' | 'uploaded' | 'error'
  const [statusText, setStatusText] = useState('Requesting camera permission...');
  const [errorMsg, setErrorMsg] = useState('');
  const [previewSrc, setPreviewSrc] = useState('');

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setVideoReady(false);
  }, []);

  const requestCameraPermission = useCallback(async () => {
    stopStream();
    capturedOnceRef.current = false;
    setErrorMsg('');
    setCountdown(null);
    setPreviewSrc('');
    onResetUpload?.();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setPermissionState('denied');
      setPhase('error');
      setStatusText('Camera unavailable.');
      setErrorMsg(
        'Camera access requires a supported browser over HTTPS or localhost.'
      );
      return;
    }

    setPermissionState('requesting');
    setStatusText('Waiting for camera permission...');

    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          video: {
            facingMode: { ideal: 'user' },
            width: { ideal: 720 },
            height: { ideal: 720 },
          },
          audio: false,
        });
      } catch (constraintErr) {
        if (
          constraintErr?.name === 'OverconstrainedError' ||
          constraintErr?.name === 'ConstraintNotSatisfiedError'
        ) {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw constraintErr;
        }
      }

      streamRef.current = stream;
      setPermissionState('granted');
      setStatusText('Camera permission granted.');
      setPhase((prev) => (prev === 'error' ? 'consent' : prev));
    } catch (err) {
      stopStream();
      setPermissionState('denied');
      setPhase('error');
      setStatusText('Camera permission denied.');
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setErrorMsg(
          'Camera permission was denied. Please allow camera access in your browser and click Try Again.'
        );
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        setErrorMsg('No camera device found on this device.');
      } else if (err?.name === 'NotReadableError' || err?.name === 'TrackStartError') {
        setErrorMsg('Camera is currently busy in another application. Close it and click Try Again.');
      } else {
        setErrorMsg(err?.message || 'Unable to access camera. Please try again.');
      }
    }
  }, [onResetUpload, stopStream]);

  // Request camera permission immediately when registration opens
  useEffect(() => {
    if (!active) {
      stopStream();
      setPermissionState('idle');
      setConsentConfirmed(false);
      setCountdown(null);
      setPhase('consent');
      setPreviewSrc('');
      return;
    }

    if (uploadedPreview) {
      setPreviewSrc(uploadedPreview);
      setPhase('uploaded');
      setStatusText('Photograph uploaded successfully.');
      return;
    }

    setConsentConfirmed(false);
    setPhase('consent');
    requestCameraPermission();

    return () => {
      stopStream();
    };
  }, [active, triggerRequestKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Attach live stream once permission AND user consent are both granted
  useEffect(() => {
    if (permissionState === 'granted' && consentConfirmed && phase === 'countdown') {
      if (videoRef.current && streamRef.current) {
        videoRef.current.srcObject = streamRef.current;
        videoRef.current.play().catch(() => {});
      }
    }
  }, [permissionState, consentConfirmed, phase]);

  // Guarantee camera stream cleanup on unmount
  useEffect(() => {
    return () => stopStream();
  }, [stopStream]);

  const performAutomaticCaptureAndUpload = useCallback(async () => {
    if (capturedOnceRef.current) return;
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      stopStream();
      setPhase('error');
      setErrorMsg('Camera failed to initialize video frames. Please retry.');
      return;
    }

    capturedOnceRef.current = true;
    setPhase('capturing');
    setStatusText('Capturing photograph...');
    soundManager.playClick();

    const maxSide = 720;
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    setPreviewSrc(dataUrl);

    // Immediately stop camera stream after capturing one photograph
    stopStream();

    // Immediately upload captured photograph to backend storage
    setPhase('uploading');
    setStatusText('Uploading photograph...');

    try {
      const res = await fetch('/api/auth/upload-photo', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ photo: dataUrl }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.photoUploadToken) {
        throw new Error(data.error || 'Failed to upload photograph.');
      }
      setPhase('uploaded');
      setStatusText('Photograph uploaded successfully.');
      soundManager.playSixSparkle();
      onUploadSuccess?.({
        photoUploadToken: data.photoUploadToken,
        previewUrl: dataUrl,
      });
    } catch (err) {
      setPhase('error');
      setStatusText('Upload failed.');
      setErrorMsg(err?.message || 'Photograph upload failed. Please retry.');
      onResetUpload?.();
    }
  }, [onResetUpload, onUploadSuccess, stopStream]);

  // Run 3-second automatic countdown once camera is initialized & consent confirmed
  useEffect(() => {
    if (phase !== 'countdown' || permissionState !== 'granted' || !consentConfirmed || !videoReady) {
      return;
    }

    setCountdown(3);
    const t1 = setTimeout(() => setCountdown(2), 1000);
    const t2 = setTimeout(() => setCountdown(1), 2000);
    const t3 = setTimeout(() => {
      setCountdown(null);
      performAutomaticCaptureAndUpload();
    }, 3000);

    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
      clearTimeout(t3);
    };
  }, [phase, permissionState, consentConfirmed, videoReady, performAutomaticCaptureAndUpload]);

  const handleConfirmConsent = () => {
    soundManager.playClick();
    setConsentConfirmed(true);
    setPhase('countdown');
    if (permissionState === 'granted') {
      setStatusText('Camera permission granted.');
    }
  };

  const handleRetry = () => {
    soundManager.playClick();
    setConsentConfirmed(true);
    setPhase('countdown');
    requestCameraPermission();
  };

  return (
    <div className="rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
      {/* Header & Live Status */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          <Camera className="w-4 h-4 text-amber-500 shrink-0" />
          <span>Automatic Photo Verification</span>
        </div>
        {phase === 'uploaded' && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" /> Verified
          </span>
        )}
      </div>

      {/* Clear Notice Banner */}
      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed">
        <strong>Notice:</strong> Your live photograph will be automatically captured after a 3-second countdown and uploaded to your profile for administrator viewing.
      </div>

      {/* Preview / Status Viewport */}
      <div className="relative w-full max-w-[280px] aspect-square mx-auto rounded-2xl overflow-hidden bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-inner flex items-center justify-center">
        {permissionState === 'requesting' && (
          <div className="text-center p-4 space-y-2 text-slate-300">
            <RefreshCw className="w-7 h-7 mx-auto animate-spin text-amber-400" />
            <p className="text-xs font-semibold">Waiting for browser camera permission...</p>
          </div>
        )}

        {permissionState === 'granted' && !consentConfirmed && phase === 'consent' && (
          <div className="text-center p-5 space-y-3 text-slate-200">
            <ShieldCheck className="w-9 h-9 mx-auto text-emerald-400" />
            <p className="text-xs font-semibold leading-relaxed">
              Camera permission granted. Confirm the notice below to start the 3-second automatic capture.
            </p>
          </div>
        )}

        {permissionState === 'granted' && consentConfirmed && phase === 'countdown' && (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onLoadedData={() => {
                if (videoRef.current && videoRef.current.videoWidth > 0) {
                  setVideoReady(true);
                }
              }}
              onCanPlay={() => {
                if (videoRef.current && videoRef.current.videoWidth > 0) {
                  setVideoReady(true);
                }
              }}
              className="w-full h-full object-cover -scale-x-100"
            />
            <div className="absolute inset-4 rounded-full border-2 border-dashed border-amber-400/70 pointer-events-none" />
            {countdown !== null && (
              <div className="absolute inset-0 bg-black/35 flex items-center justify-center pointer-events-none">
                <div className="w-20 h-20 rounded-full bg-amber-500/90 text-slate-950 font-display font-black text-4xl flex items-center justify-center shadow-2xl animate-pulse">
                  {countdown}
                </div>
              </div>
            )}
          </>
        )}

        {(phase === 'capturing' || phase === 'uploading' || phase === 'uploaded') && previewSrc && (
          <div className="relative w-full h-full">
            <img src={previewSrc} alt="Verified user" className="w-full h-full object-cover" />
            {(phase === 'capturing' || phase === 'uploading') && (
              <div className="absolute inset-0 bg-slate-950/65 flex flex-col items-center justify-center gap-2 text-white">
                <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
                <span className="text-xs font-bold">{statusText}</span>
              </div>
            )}
          </div>
        )}

        {phase === 'error' && (
          <div className="p-4 text-center space-y-3 text-rose-300">
            <AlertTriangle className="w-8 h-8 mx-auto text-rose-400" />
            <p className="text-xs leading-relaxed font-medium">{errorMsg}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-extrabold text-xs hover:bg-amber-400 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Try Again
            </button>
          </div>
        )}
      </div>

      {/* Consent Confirmation (only before countdown starts; NO Capture/Save/Upload buttons) */}
      {phase === 'consent' && !consentConfirmed && permissionState !== 'denied' && (
        <button
          type="button"
          onClick={handleConfirmConsent}
          disabled={permissionState !== 'granted'}
          className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-xs shadow-md hover:brightness-105 disabled:opacity-50 disabled:cursor-not-allowed transition cursor-pointer"
        >
          {permissionState === 'granted'
            ? 'I Understand & Consent — Start 3s Auto Capture'
            : 'Allow Camera Permission to Continue'}
        </button>
      )}

      {/* Upload Status Indicator */}
      <div
        className={`flex items-center justify-center gap-2 text-xs font-bold py-1.5 px-3 rounded-xl ${
          phase === 'uploaded'
            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
            : phase === 'error'
            ? 'bg-rose-500/15 text-rose-500'
            : 'bg-slate-200/70 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300'
        }`}
      >
        {phase === 'uploaded' ? (
          <CheckCircle2 className="w-4 h-4 shrink-0" />
        ) : phase === 'error' ? (
          <AlertTriangle className="w-4 h-4 shrink-0" />
        ) : (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-amber-500" />
        )}
        <span>{statusText}</span>
      </div>
    </div>
  );
}
