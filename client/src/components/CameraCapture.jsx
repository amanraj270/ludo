import React, { useEffect, useRef, useState, useCallback } from 'react';
import {
  Camera,
  RefreshCw,
  ShieldCheck,
  CheckCircle2,
  Loader2,
  CameraOff,
  Info,
} from 'lucide-react';
import { soundManager } from '../utils/soundManager';

export default function CameraCapture({
  active = true,
  verificationSessionToken = '',
  uploadedPreview = '',
  onUploadSuccess,
  onStatusChange,
  onResetUpload,
  triggerRequestKey = 0,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const capturedOnceRef = useRef(false);
  const deniedOnceRef = useRef(false);

  // 'notice' | 'requesting' | 'countdown' | 'capturing' | 'uploading' | 'uploaded' | 'denied' | 'skipped' | 'upload_error'
  const [phase, setPhase] = useState('notice');
  const [videoReady, setVideoReady] = useState(false);
  const [countdown, setCountdown] = useState(null); // 3 | 2 | 1 | null
  const [statusText, setStatusText] = useState('Camera verification is optional.');
  const [previewSrc, setPreviewSrc] = useState('');
  const [uploadErr, setUploadErr] = useState('');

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

  const reportVerificationStatus = useCallback(
    async (statusKey) => {
      if (!verificationSessionToken) return;
      try {
        await fetch('/api/visitor-verification/status', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ verificationSessionToken, status: statusKey }),
        });
      } catch {
        // Non-blocking status sync
      }
    },
    [verificationSessionToken]
  );

  // Reset component cleanly when registration screen opens/closes
  useEffect(() => {
    if (!active) {
      stopStream();
      setCountdown(null);
      setPhase('notice');
      setPreviewSrc('');
      setUploadErr('');
      deniedOnceRef.current = false;
      capturedOnceRef.current = false;
      onStatusChange?.('pending', false);
      return;
    }

    if (uploadedPreview) {
      setPreviewSrc(uploadedPreview);
      setPhase('uploaded');
      setStatusText('Photograph uploaded to your profile & Admin Portal.');
      return;
    }

    setPhase('notice');
    setStatusText('Choose to enable camera verification or continue without a photo.');
    deniedOnceRef.current = false;
    capturedOnceRef.current = false;
    setUploadErr('');

    return () => {
      stopStream();
    };
  }, [active, triggerRequestKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Attach live stream automatically when countdown phase is active
  useEffect(() => {
    if (phase === 'countdown' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [phase]);

  // Cleanup camera stream on unmount
  useEffect(() => {
    return () => stopStream();
  }, [stopStream]);

  const handleEnableCamera = async () => {
    soundManager.playClick();
    if (deniedOnceRef.current) return; // Never repeatedly prompt after browser denial

    stopStream();
    capturedOnceRef.current = false;
    setUploadErr('');
    setCountdown(null);
    setPreviewSrc('');
    onResetUpload?.();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      deniedOnceRef.current = true;
      setPhase('denied');
      setStatusText('Not Provided – Camera Permission Denied');
      onStatusChange?.('unavailable', false);
      reportVerificationStatus('unavailable');
      return;
    }

    setPhase('requesting');
    setStatusText('Requesting browser camera permission...');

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
      setPhase('countdown');
      setStatusText('Camera active — automatic capture in 3 seconds...');
    } catch {
      stopStream();
      deniedOnceRef.current = true;
      setPhase('denied');
      setStatusText('Not Provided – Camera Permission Denied');
      onStatusChange?.('permission_denied', false);
      reportVerificationStatus('permission_denied');
    }
  };

  const handleSkipCamera = () => {
    soundManager.playClick();
    stopStream();
    setPhase('skipped');
    setStatusText('Continuing without a photograph.');
    onStatusChange?.('skipped', false);
    reportVerificationStatus('skipped');
  };

  const performAutomaticCaptureAndUpload = useCallback(async () => {
    if (capturedOnceRef.current) return;
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      stopStream();
      setPhase('upload_error');
      setUploadErr('Camera frames could not initialize. You may still register normally without a photo.');
      onStatusChange?.('pending', false);
      return;
    }

    capturedOnceRef.current = true;
    setPhase('capturing');
    setStatusText('Capturing live photograph...');
    onStatusChange?.('capturing', true);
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

    // Stop camera tracks immediately after taking a single photograph (never record video)
    stopStream();

    setPhase('uploading');
    setStatusText('Uploading verification photo...');

    try {
      if (verificationSessionToken) {
        const res = await fetch('/api/visitor-verification/photo', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ verificationSessionToken, photo: dataUrl }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok || !data.ok) {
          throw new Error(data.error || 'Failed to upload verification photograph.');
        }
        setPhase('uploaded');
        setStatusText('Photograph uploaded successfully.');
        soundManager.playSixSparkle();
        onStatusChange?.('uploaded', false);
        onUploadSuccess?.({ previewUrl: dataUrl });
      } else {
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
        onStatusChange?.('uploaded', false);
        onUploadSuccess?.({ photoUploadToken: data.photoUploadToken, previewUrl: dataUrl });
      }
    } catch (err) {
      setPhase('upload_error');
      setStatusText('Upload skipped — you can still complete registration.');
      setUploadErr(err?.message || 'Upload failed.');
      onStatusChange?.('pending', false);
      onResetUpload?.();
    }
  }, [onResetUpload, onStatusChange, onUploadSuccess, stopStream, verificationSessionToken]);

  // Automatic 3-second countdown once permission is granted & video frames are ready
  useEffect(() => {
    if (phase !== 'countdown' || !videoReady) return;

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
  }, [phase, videoReady, performAutomaticCaptureAndUpload]);

  return (
    <div className="rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
      {/* Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-700 dark:text-slate-200">
          <Camera className="w-4 h-4 text-amber-500 shrink-0" />
          <span>Optional Camera Verification</span>
        </div>
        {phase === 'uploaded' && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" /> Captured
          </span>
        )}
      </div>

      {/* Clear Notice */}
      <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/30 text-[11px] text-slate-700 dark:text-slate-200 leading-relaxed flex items-start gap-2">
        <Info className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
        <div>
          <strong>Security Notice:</strong> Your camera can optionally capture one live photograph for website security and administrator identification. Enabling the camera is not required to register or play Ludo.
        </div>
      </div>

      {/* Main Viewport */}
      {phase === 'notice' && (
        <div className="space-y-2.5 pt-1">
          <button
            type="button"
            onClick={handleEnableCamera}
            className="w-full py-2.5 px-4 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-xs shadow-md hover:brightness-105 transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <Camera className="w-4 h-4" /> Enable Camera (3s Auto-Capture)
          </button>
          <button
            type="button"
            onClick={handleSkipCamera}
            className="w-full py-2.5 px-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs hover:bg-slate-50 dark:hover:bg-slate-800 transition flex items-center justify-center gap-2 cursor-pointer"
          >
            <CameraOff className="w-4 h-4 text-slate-400" /> Continue Without Photograph
          </button>
        </div>
      )}

      {phase === 'requesting' && (
        <div className="relative w-full max-w-[260px] aspect-square mx-auto rounded-2xl bg-slate-900 border-2 border-slate-700 flex flex-col items-center justify-center p-4 text-center space-y-2 text-slate-300">
          <RefreshCw className="w-7 h-7 animate-spin text-amber-400" />
          <p className="text-xs font-semibold">Allow or decline the browser camera popup to continue...</p>
        </div>
      )}

      {phase === 'countdown' && (
        <div className="relative w-full max-w-[260px] aspect-square mx-auto rounded-2xl overflow-hidden bg-slate-900 border-2 border-amber-400 shadow-inner">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            onLoadedData={() => {
              if (videoRef.current && videoRef.current.videoWidth > 0) setVideoReady(true);
            }}
            onCanPlay={() => {
              if (videoRef.current && videoRef.current.videoWidth > 0) setVideoReady(true);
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
        </div>
      )}

      {(phase === 'capturing' || phase === 'uploading' || phase === 'uploaded') && previewSrc && (
        <div className="relative w-full max-w-[260px] aspect-square mx-auto rounded-2xl overflow-hidden bg-slate-900 border-2 border-emerald-500/60 shadow-inner">
          <img src={previewSrc} alt="Verified visitor" className="w-full h-full object-cover" />
          {(phase === 'capturing' || phase === 'uploading') && (
            <div className="absolute inset-0 bg-slate-950/65 flex flex-col items-center justify-center gap-2 text-white">
              <Loader2 className="w-7 h-7 animate-spin text-amber-400" />
              <span className="text-xs font-bold">{statusText}</span>
            </div>
          )}
        </div>
      )}

      {phase === 'denied' && (
        <div className="p-3.5 rounded-xl bg-slate-200/80 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 space-y-1.5">
          <div className="flex items-center gap-2 font-bold text-slate-900 dark:text-white">
            <CameraOff className="w-4 h-4 text-slate-400 shrink-0" />
            <span>Not Provided – Camera Permission Denied</span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">
            No photograph was taken. Simply fill in the form and complete registration to play normally.
          </p>
        </div>
      )}

      {phase === 'skipped' && (
        <div className="p-3.5 rounded-xl bg-slate-200/80 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <CameraOff className="w-4 h-4 text-slate-400 shrink-0" />
            <span className="font-semibold">Proceeding without photograph</span>
          </div>
          <button
            type="button"
            onClick={() => setPhase('notice')}
            className="text-[11px] font-bold text-amber-500 hover:underline cursor-pointer"
          >
            Enable Instead
          </button>
        </div>
      )}

      {phase === 'upload_error' && (
        <div className="p-3.5 rounded-xl bg-slate-200/80 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 space-y-2">
          <p>{uploadErr}</p>
          <button
            type="button"
            onClick={handleSkipCamera}
            className="text-[11px] font-bold text-amber-500 hover:underline cursor-pointer"
          >
            Continue without photograph
          </button>
        </div>
      )}

      {/* Status Footer */}
      <div
        className={`flex items-center justify-center gap-2 text-[11px] font-bold py-1.5 px-3 rounded-xl ${
          phase === 'uploaded'
            ? 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400'
            : 'bg-slate-200/70 dark:bg-slate-900/60 text-slate-600 dark:text-slate-300'
        }`}
      >
        {phase === 'uploaded' ? (
          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
        ) : (phase === 'requesting' || phase === 'capturing' || phase === 'uploading') ? (
          <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0 text-amber-500" />
        ) : (
          <Info className="w-3.5 h-3.5 shrink-0 text-slate-400" />
        )}
        <span>{statusText}</span>
      </div>
    </div>
  );
}
