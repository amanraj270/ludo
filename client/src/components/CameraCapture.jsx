import React, { useEffect, useRef, useState, useCallback } from 'react';
import { Camera, RefreshCw, Check, RotateCcw, AlertTriangle, ShieldCheck } from 'lucide-react';
import { soundManager } from '../utils/soundManager';

export default function CameraCapture({
  active = true,
  confirmedPhoto = '',
  onConfirmPhoto,
  onClearPhoto,
  triggerRequestKey = 0,
}) {
  const videoRef = useRef(null);
  const streamRef = useRef(null);

  const [status, setStatus] = useState('idle'); // 'idle' | 'requesting' | 'live' | 'captured' | 'confirmed' | 'error'
  const [errorMsg, setErrorMsg] = useState('');
  const [draftPhoto, setDraftPhoto] = useState('');

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async () => {
    stopStream();
    setErrorMsg('');
    setDraftPhoto('');
    onClearPhoto?.();

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      setStatus('error');
      setErrorMsg(
        'Camera API is unavailable in this browser context. Please use HTTPS or localhost on a supported browser.'
      );
      return;
    }

    setStatus('requesting');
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
        if (constraintErr?.name === 'OverconstrainedError' || constraintErr?.name === 'ConstraintNotSatisfiedError') {
          stream = await navigator.mediaDevices.getUserMedia({ video: true, audio: false });
        } else {
          throw constraintErr;
        }
      }

      streamRef.current = stream;
      setStatus('live');
    } catch (err) {
      stopStream();
      setStatus('error');
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setErrorMsg(
          'Camera permission was denied. Please allow camera access in your browser prompt/settings and click Try Again.'
        );
      } else if (err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError') {
        setErrorMsg('No camera device was detected on this device.');
      } else if (err?.name === 'NotReadableError' || err?.name === 'TrackStartError') {
        setErrorMsg('Your camera is currently in use by another app. Close it and try again.');
      } else {
        setErrorMsg(err?.message || 'Unable to start camera. Please check browser permissions.');
      }
    }
  }, [onClearPhoto, stopStream]);

  // Attach MediaStream to <video> whenever live stream is ready
  useEffect(() => {
    if (status === 'live' && videoRef.current && streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play().catch(() => {});
    }
  }, [status]);

  // Start camera immediately when active (registration started) and stop when inactive/unmounted
  useEffect(() => {
    if (!active) {
      stopStream();
      setStatus('idle');
      setDraftPhoto('');
      return;
    }
    if (confirmedPhoto) {
      setStatus('confirmed');
      return;
    }
    startCamera();
    return () => {
      stopStream();
    };
  }, [active, triggerRequestKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Guarantee cleanup on unmount
  useEffect(() => {
    return () => stopStream();
  }, [stopStream]);

  const handleCapture = () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setErrorMsg('Camera feed is still initializing. Please wait a moment.');
      return;
    }
    soundManager.playClick();

    const maxSide = 720;
    const scale = Math.min(1, maxSide / Math.max(video.videoWidth, video.videoHeight));
    const width = Math.round(video.videoWidth * scale);
    const height = Math.round(video.videoHeight * scale);

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    // Mirror horizontally to match front-camera preview
    ctx.translate(width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(video, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.88);
    setDraftPhoto(dataUrl);
    setStatus('captured');
  };

  const handleConfirm = () => {
    if (!draftPhoto) return;
    soundManager.playClick();
    stopStream();
    setStatus('confirmed');
    onConfirmPhoto?.(draftPhoto);
  };

  const handleRetake = () => {
    soundManager.playClick();
    startCamera();
  };

  const displayPhoto = confirmedPhoto || draftPhoto;

  return (
    <div className="rounded-2xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wider text-slate-600 dark:text-slate-300">
          <Camera className="w-4 h-4 text-amber-500" />
          <span>Live Verification Photo (Required)</span>
        </div>
        {status === 'confirmed' && (
          <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400 text-[11px] font-bold">
            <ShieldCheck className="w-3.5 h-3.5" /> Confirmed
          </span>
        )}
      </div>

      {/* Preview Frame */}
      <div className="relative w-full max-w-[280px] aspect-square mx-auto rounded-2xl overflow-hidden bg-slate-900 border-2 border-slate-300 dark:border-slate-700 shadow-inner flex items-center justify-center">
        {status === 'requesting' && (
          <div className="text-center p-4 space-y-2 text-slate-300">
            <RefreshCw className="w-7 h-7 mx-auto animate-spin text-amber-400" />
            <p className="text-xs font-semibold">Requesting camera permission...</p>
          </div>
        )}

        {status === 'live' && (
          <>
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              className="w-full h-full object-cover -scale-x-100"
            />
            <div className="absolute inset-4 rounded-full border-2 border-dashed border-amber-400/60 pointer-events-none" />
          </>
        )}

        {(status === 'captured' || status === 'confirmed') && displayPhoto && (
          <img
            src={displayPhoto}
            alt="Captured profile"
            className="w-full h-full object-cover"
          />
        )}

        {status === 'error' && (
          <div className="p-4 text-center space-y-3 text-rose-300">
            <AlertTriangle className="w-8 h-8 mx-auto text-rose-400" />
            <p className="text-xs leading-relaxed font-medium">{errorMsg}</p>
            <button
              type="button"
              onClick={startCamera}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-amber-500 text-slate-950 font-extrabold text-xs hover:bg-amber-400 transition cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" /> Try Again
            </button>
          </div>
        )}
      </div>

      {/* Controls */}
      <div className="flex flex-wrap items-center justify-center gap-2.5">
        {status === 'live' && (
          <button
            type="button"
            onClick={handleCapture}
            className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-gradient-to-r from-amber-400 to-orange-500 text-slate-950 font-extrabold text-xs shadow-md hover:brightness-105 transition cursor-pointer"
          >
            <Camera className="w-4 h-4" /> Capture Photo
          </button>
        )}

        {status === 'captured' && (
          <>
            <button
              type="button"
              onClick={handleRetake}
              className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-800 dark:text-slate-100 font-bold text-xs hover:bg-slate-300 dark:hover:bg-slate-600 transition cursor-pointer"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Retake Photo
            </button>
            <button
              type="button"
              onClick={handleConfirm}
              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-xl bg-emerald-500 text-slate-950 font-extrabold text-xs hover:bg-emerald-400 shadow-md transition cursor-pointer"
            >
              <Check className="w-4 h-4" /> Confirm Photo
            </button>
          </>
        )}

        {status === 'confirmed' && (
          <button
            type="button"
            onClick={handleRetake}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-200 font-bold text-xs hover:bg-slate-300 dark:hover:bg-slate-600 transition cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" /> Retake Photo
          </button>
        )}
      </div>
    </div>
  );
}
