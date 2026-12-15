import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  Crosshair,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  SwitchCamera,
  Video,
  VideoOff,
  X,
} from 'lucide-react';
import { useCivic } from '../context/CivicContext';
import { tr } from '../utils/i18n';

function formatIstDateTime(date = new Date()) {
  const day = new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  }).format(date);
  const time = new Intl.DateTimeFormat('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  }).format(date);
  return `${day}, ${time} IST`;
}

function generateEvidenceId(wardNumber) {
  const bytes = new Uint8Array(2);
  if (typeof window !== 'undefined' && window.crypto?.getRandomValues) {
    window.crypto.getRandomValues(bytes);
  } else {
    bytes[0] = Math.floor(Math.random() * 256);
    bytes[1] = Math.floor(Math.random() * 256);
  }
  const hex = Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, '0').toUpperCase())
    .join('');
  return `EVD-${wardNumber || 82}-${hex}`;
}

function computeCanvasPerceptualHash(sourceCanvas) {
  const hashCanvas = document.createElement('canvas');
  hashCanvas.width = 8;
  hashCanvas.height = 8;
  const hashCtx = hashCanvas.getContext('2d');
  hashCtx.drawImage(sourceCanvas, 0, 0, 8, 8);
  const pixels = hashCtx.getImageData(0, 0, 8, 8).data;

  const luminances = [];
  let sum = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    const lum =
      0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
    luminances.push(lum);
    sum += lum;
  }
  const avg = sum / luminances.length;
  let hex = '';
  for (let i = 0; i < 64; i += 4) {
    let nibble = 0;
    for (let bit = 0; bit < 4; bit += 1) {
      if (luminances[i + bit] >= avg) {
        nibble |= 1 << (3 - bit);
      }
    }
    hex += nibble.toString(16);
  }
  return `phash:${hex}`;
}

function drawSimulatedStreetScene(
  ctx,
  w,
  h,
  { mode, wardName, streetName, frameTick },
) {
  const isWorkerClean = mode === 'WORKER';

  const skyGrad = ctx.createLinearGradient(0, 0, 0, h * 0.58);
  skyGrad.addColorStop(0, '#CBD5E1');
  skyGrad.addColorStop(1, '#E2E8F0');
  ctx.fillStyle = skyGrad;
  ctx.fillRect(0, 0, w, h);

  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(w * 0.04, h * 0.16, w * 0.22, h * 0.36);
  ctx.fillRect(w * 0.72, h * 0.12, w * 0.24, h * 0.4);
  ctx.fillStyle = '#64748B';
  ctx.fillRect(w * 0.3, h * 0.22, w * 0.18, h * 0.3);

  ctx.fillStyle = '#15803D';
  ctx.beginPath();
  ctx.arc(w * 0.56, h * 0.28, w * 0.11, 0, Math.PI * 2);
  ctx.arc(w * 0.65, h * 0.31, w * 0.08, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#475569';
  ctx.fillRect(0, h * 0.52, w, h * 0.48);
  ctx.fillStyle = '#94A3B8';
  ctx.fillRect(0, h * 0.5, w, h * 0.05);

  ctx.strokeStyle = '#F8FAFC';
  ctx.lineWidth = Math.max(2, w * 0.004);
  ctx.setLineDash([18, 14]);
  ctx.beginPath();
  ctx.moveTo(w * 0.05, h * 0.72);
  ctx.lineTo(w * 0.95, h * 0.72);
  ctx.stroke();
  ctx.setLineDash([]);

  if (isWorkerClean) {
    ctx.fillStyle = '#059669';
    ctx.fillRect(w * 0.14, h * 0.38, w * 0.09, h * 0.16);
    ctx.fillStyle = '#1A73E8';
    ctx.fillRect(w * 0.25, h * 0.38, w * 0.09, h * 0.16);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(w * 0.018)}px monospace`;
    ctx.fillText('WET', w * 0.162, h * 0.47);
    ctx.fillText('DRY', w * 0.272, h * 0.47);

    ctx.strokeStyle = 'rgba(16, 185, 129, 0.85)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(w * 0.44, h * 0.53, w * 0.42, h * 0.17);
    ctx.fillStyle = 'rgba(5, 150, 105, 0.88)';
    ctx.fillRect(w * 0.44, h * 0.485, w * 0.28, h * 0.045);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(w * 0.017)}px monospace`;
    ctx.fillText('CURBSIDE SWEPT & VERIFIED', w * 0.455, h * 0.514);
  } else {
    ctx.fillStyle = '#B45309';
    ctx.fillRect(w * 0.18, h * 0.39, w * 0.12, h * 0.15);
    ctx.fillStyle = '#DC2626';
    ctx.beginPath();
    ctx.ellipse(w * 0.46, h * 0.58, w * 0.09, h * 0.05, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#334155';
    ctx.beginPath();
    ctx.ellipse(w * 0.56, h * 0.59, w * 0.07, h * 0.045, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#F59E0B';
    ctx.beginPath();
    ctx.ellipse(w * 0.38, h * 0.6, w * 0.06, h * 0.035, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = 'rgba(239, 68, 68, 0.9)';
    ctx.lineWidth = 2.5;
    ctx.strokeRect(w * 0.3, h * 0.5, w * 0.36, h * 0.15);
    ctx.fillStyle = 'rgba(220, 38, 38, 0.9)';
    ctx.fillRect(w * 0.3, h * 0.455, w * 0.24, h * 0.045);
    ctx.fillStyle = '#FFFFFF';
    ctx.font = `700 ${Math.round(w * 0.017)}px monospace`;
    ctx.fillText('BLACKSPOT TARGET LOCKED', w * 0.312, h * 0.484);
  }

  const pulseAlpha = 0.45 + 0.35 * Math.sin(frameTick * 0.25);
  ctx.strokeStyle = `rgba(255, 255, 255, ${pulseAlpha.toFixed(2)})`;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(w * 0.5 - 14, h * 0.45);
  ctx.lineTo(w * 0.5 + 14, h * 0.45);
  ctx.moveTo(w * 0.5, h * 0.45 - 14);
  ctx.lineTo(w * 0.5, h * 0.45 + 14);
  ctx.stroke();

  ctx.fillStyle = 'rgba(10, 10, 10, 0.72)';
  ctx.fillRect(w * 0.025, h * 0.035, w * 0.56, h * 0.065);
  ctx.fillStyle = '#E2E8F0';
  ctx.font = `600 ${Math.round(w * 0.015)}px monospace`;
  ctx.fillText(
    `SIM CAM · W${wardName ? wardName.slice(0, 10).toUpperCase() : 'BLR'} · ${String(streetName || 'STREET').slice(0, 16)}`,
    w * 0.038,
    h * 0.077,
  );
}

function burnWatermarkOntoCanvas(
  ctx,
  width,
  height,
  {
    lat,
    lng,
    accuracyMeters,
    gpsSource,
    wardName,
    wardNumber,
    streetName,
    timestampStr,
    roleTag,
    evidenceId,
  },
) {
  const stripHeight = Math.max(82, Math.round(height * 0.22));
  const y0 = height - stripHeight;

  ctx.fillStyle = 'rgba(10, 10, 10, 0.82)';
  ctx.fillRect(0, y0, width, stripHeight);

  ctx.fillStyle = roleTag.includes('BBMP') ? '#10B981' : '#3B82F6';
  ctx.fillRect(0, y0, width, 3);

  const padX = Math.max(14, Math.round(width * 0.028));
  const titleSize = Math.max(12, Math.round(width * 0.023));
  const metaSize = Math.max(11, Math.round(width * 0.019));

  ctx.fillStyle = roleTag.includes('BBMP') ? '#6EE7B7' : '#93C5FD';
  ctx.font = `700 ${titleSize}px "JetBrains Mono", monospace`;
  ctx.fillText(roleTag, padX, y0 + Math.round(stripHeight * 0.27));

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${metaSize}px "JetBrains Mono", monospace`;
  const gpsAccuracyText =
    gpsSource === 'LIVE_GPS'
      ? `±${Math.round(accuracyMeters || 12)}m LIVE GPS`
      : 'Map-Locked GPS';
  ctx.fillText(
    `${Number(lat).toFixed(4)}° N, ${Number(lng).toFixed(4)}° E (${gpsAccuracyText})`,
    padX,
    y0 + Math.round(stripHeight * 0.56),
  );

  ctx.fillStyle = '#CBD5E1';
  ctx.font = `500 ${metaSize}px "JetBrains Mono", monospace`;
  ctx.fillText(
    `${wardName} — Ward ${wardNumber} · ${String(streetName || '').slice(0, 34)}`,
    padX,
    y0 + Math.round(stripHeight * 0.83),
  );

  ctx.textAlign = 'right';
  ctx.fillStyle = '#FDE68A';
  ctx.font = `700 ${titleSize}px "JetBrains Mono", monospace`;
  ctx.fillText(evidenceId, width - padX, y0 + Math.round(stripHeight * 0.27));

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `600 ${metaSize}px "JetBrains Mono", monospace`;
  ctx.fillText(timestampStr, width - padX, y0 + Math.round(stripHeight * 0.56));

  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 ${Math.max(10, metaSize - 1)}px "JetBrains Mono", monospace`;
  ctx.fillText(
    'NAMMACIVIC OS · TAMPER-EVIDENT PROOF',
    width - padX,
    y0 + Math.round(stripHeight * 0.83),
  );
  ctx.textAlign = 'left';
}

export default function GeoCameraModal({
  isOpen,
  mode = 'CITIZEN',
  wardName = 'Mahadevapura',
  wardNumber = 82,
  streetName = 'ITPL Main Rd',
  fallbackLat = 12.9856,
  fallbackLng = 77.7289,
  onCaptureConfirm,
  onClose,
}) {
  const { langMode } = useCivic();
  const dialogRef = useRef(null);
  const videoRef = useRef(null);
  const simCanvasRef = useRef(null);
  const streamRef = useRef(null);

  const [cameraMode, setCameraMode] = useState('INITIALIZING'); // 'LIVE_VIDEO' | 'SIMULATED' | 'INITIALIZING'
  const [facingMode, setFacingMode] = useState('environment');
  const [cameraNotice, setCameraNotice] = useState(null);
  const [liveGps, setLiveGps] = useState({
    lat: fallbackLat,
    lng: fallbackLng,
    accuracyMeters: null,
    source: 'MAP_LOCKED',
  });
  const [nowTick, setNowTick] = useState(() => new Date());
  const [capturedPreview, setCapturedPreview] = useState(null);

  const roleTagCanvas =
    mode === 'WORKER'
      ? 'BBMP VERIFIED CLEAN PROOF'
      : 'CITIZEN EVIDENCE CAPTURE';

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
  }, []);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (capturedPreview) {
          setCapturedPreview(null);
        } else {
          onClose?.();
        }
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), label[for]',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [isOpen, capturedPreview, onClose]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const timer = window.setInterval(() => {
      setNowTick(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  // Acquire live camera stream + geolocation on open or facing change
  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;
    let frameTimeout = null;

    if (typeof navigator !== 'undefined' && navigator.geolocation?.getCurrentPosition) {
      navigator.geolocation.getCurrentPosition(
        (pos) => {
          if (cancelled) return;
          setLiveGps({
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            accuracyMeters: Math.round(pos.coords.accuracy || 12),
            source: 'LIVE_GPS',
          });
        },
        () => {
          if (cancelled) return;
          setLiveGps({
            lat: fallbackLat,
            lng: fallbackLng,
            accuracyMeters: null,
            source: 'MAP_LOCKED',
          });
        },
        { enableHighAccuracy: true, timeout: 4500, maximumAge: 15000 },
      );
    }

    const startCamera = async () => {
      stopStream();
      if (
        typeof navigator === 'undefined' ||
        !navigator.mediaDevices?.getUserMedia
      ) {
        if (!cancelled) {
          setCameraMode('SIMULATED');
          setCameraNotice(
            'Browser camera unavailable — use Simulated Viewfinder or Open Phone Camera App.',
          );
        }
        return;
      }

      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facingMode } },
          audio: false,
        });
        if (cancelled) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play?.().catch(() => {});
        }
        setCameraMode('LIVE_VIDEO');
        setCameraNotice(null);

        // Guard against streams that resolve with 0x0 / blank frames
        frameTimeout = window.setTimeout(() => {
          if (cancelled) return;
          const v = videoRef.current;
          if (!v || v.videoWidth === 0 || v.readyState < 2) {
            stopStream();
            setCameraMode('SIMULATED');
            setCameraNotice(
              'Live stream returned blank frames — switched to Simulated Viewfinder (or use Phone Camera App).',
            );
          }
        }, 2200);
      } catch {
        if (!cancelled) {
          setCameraMode('SIMULATED');
          setCameraNotice(
            'Camera permission unavailable — use Simulated Viewfinder or Open Phone Camera App.',
          );
        }
      }
    };

    startCamera();

    return () => {
      cancelled = true;
      if (frameTimeout) window.clearTimeout(frameTimeout);
      stopStream();
    };
  }, [isOpen, facingMode, fallbackLat, fallbackLng, stopStream]);

  // Animate Simulated Field Camera Viewfinder while initializing or in SIMULATED mode
  useEffect(() => {
    if (!isOpen || cameraMode === 'LIVE_VIDEO' || capturedPreview) {
      return undefined;
    }
    let tick = 0;
    const renderFrame = () => {
      const canvas = simCanvasRef.current;
      if (!canvas) return;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      tick += 1;
      drawSimulatedStreetScene(ctx, canvas.width, canvas.height, {
        mode,
        wardName,
        streetName,
        frameTick: tick,
      });
    };
    renderFrame();
    const timer = window.setInterval(renderFrame, 120);
    return () => window.clearInterval(timer);
  }, [isOpen, cameraMode, capturedPreview, mode, wardName, streetName]);

  if (!isOpen) return null;

  const liveClockStr = formatIstDateTime(nowTick);

  const exportWatermarkedFromCanvas = (offscreen, labelPrefix = 'live') => {
    const captureDate = new Date();
    const timestampStr = formatIstDateTime(captureDate);
    const evidenceId = generateEvidenceId(wardNumber);
    const ctx = offscreen.getContext('2d');

    burnWatermarkOntoCanvas(ctx, offscreen.width, offscreen.height, {
      lat: liveGps.lat,
      lng: liveGps.lng,
      accuracyMeters: liveGps.accuracyMeters,
      gpsSource: liveGps.source,
      wardName,
      wardNumber,
      streetName,
      timestampStr,
      roleTag: roleTagCanvas,
      evidenceId,
    });

    const photoUrl = offscreen.toDataURL('image/jpeg', 0.85);
    const imageHash = computeCanvasPerceptualHash(offscreen);

    setCapturedPreview({
      photoUrl,
      imageHash,
      evidenceId,
      timestampStr,
      capturedAtIso: captureDate.toISOString(),
      capturedAtMs: captureDate.getTime(),
      lat: liveGps.lat,
      lng: liveGps.lng,
      accuracyMeters: liveGps.accuracyMeters,
      gpsSource: liveGps.source,
      label: `${evidenceId.toLowerCase()}_${labelPrefix}.jpg`,
    });
  };

  const handleToggleSimulatedViewfinder = () => {
    if (cameraMode === 'SIMULATED') {
      setFacingMode((prev) => prev);
      setCameraMode('INITIALIZING');
      navigator.mediaDevices
        ?.getUserMedia({ video: { facingMode: { ideal: facingMode } }, audio: false })
        .then((stream) => {
          streamRef.current = stream;
          setCameraMode('LIVE_VIDEO');
          setCameraNotice(null);
          if (videoRef.current) {
            videoRef.current.srcObject = stream;
            videoRef.current.play?.().catch(() => {});
          }
        })
        .catch(() => {
          setCameraMode('SIMULATED');
          setCameraNotice(
            'Camera permission unavailable — Simulated Viewfinder active.',
          );
        });
    } else {
      stopStream();
      setCameraMode('SIMULATED');
      setCameraNotice('Switched to Simulated Field Camera Viewfinder.');
    }
  };

  const handleShutterCapture = () => {
    const offscreen = document.createElement('canvas');
    let outW = 800;
    let outH = 520;

    if (
      cameraMode === 'LIVE_VIDEO' &&
      videoRef.current &&
      videoRef.current.videoWidth > 0 &&
      videoRef.current.videoHeight > 0
    ) {
      const vw = videoRef.current.videoWidth;
      const vh = videoRef.current.videoHeight;
      const scale = Math.min(1, 960 / Math.max(vw, vh));
      outW = Math.max(320, Math.round(vw * scale));
      outH = Math.max(240, Math.round(vh * scale));
      offscreen.width = outW;
      offscreen.height = outH;
      const ctx = offscreen.getContext('2d');
      ctx.drawImage(videoRef.current, 0, 0, outW, outH);
    } else {
      offscreen.width = outW;
      offscreen.height = outH;
      const ctx = offscreen.getContext('2d');
      drawSimulatedStreetScene(ctx, outW, outH, {
        mode,
        wardName,
        streetName,
        frameTick: 12,
      });
    }

    exportWatermarkedFromCanvas(
      offscreen,
      wardName.toLowerCase().replace(/\s+/g, ''),
    );
  };

  const handleNativeCameraFile = (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const scale = Math.min(1, 960 / Math.max(img.width || 1, img.height || 1));
        const outW = Math.max(320, Math.round((img.width || 800) * scale));
        const outH = Math.max(240, Math.round((img.height || 520) * scale));
        const offscreen = document.createElement('canvas');
        offscreen.width = outW;
        offscreen.height = outH;
        const ctx = offscreen.getContext('2d');
        ctx.drawImage(img, 0, 0, outW, outH);
        exportWatermarkedFromCanvas(offscreen, 'devicecam');
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
    event.target.value = '';
  };

  const handleConfirmPhoto = () => {
    if (!capturedPreview) return;
    onCaptureConfirm?.({
      ...capturedPreview,
      gpsMode: capturedPreview.gpsSource,
      exifAgeMinutes: 0,
      proximityMeters:
        liveGps.source === 'LIVE_GPS'
          ? Math.min(22, liveGps.accuracyMeters || 12)
          : 6,
    });
    setCapturedPreview(null);
    onClose?.();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/65 p-3 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="geo-camera-modal-title"
    >
      <div
        ref={dialogRef}
        className="max-h-[94dvh] w-full max-w-lg overflow-x-hidden overflow-y-auto rounded-2xl border border-[#DADCE0] bg-white p-4 text-[#202124] shadow-[0_16px_48px_rgba(0,0,0,0.32)]"
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-2 border-b border-[#E8EAED] pb-3">
          <div className="flex min-w-0 items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E8F0FE] text-[#1A73E8]">
              <Camera className="h-4 w-4" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="geo-camera-modal-title"
                className="text-sm font-semibold leading-snug text-[#202124]"
              >
                {tr('cam_title', langMode)}
              </h2>
              <div className="font-mono-data text-[10px] font-semibold text-[#1967D2]">
                {mode === 'WORKER'
                  ? tr('cam_workerTag', langMode)
                  : tr('cam_citizenTag', langMode)}
              </div>
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-1">
            {cameraMode === 'LIVE_VIDEO' && (
              <button
                type="button"
                onClick={() =>
                  setFacingMode((prev) =>
                    prev === 'environment' ? 'user' : 'environment',
                  )
                }
                title="Flip Front/Back Camera"
                aria-label="Flip Front or Back Camera"
                className="inline-flex items-center gap-1 rounded-full border border-[#DADCE0] bg-[#F8F9FA] px-2 py-1 text-[10px] font-medium text-[#3C4043] hover:bg-[#F1F3F4]"
              >
                <SwitchCamera className="h-3 w-3 text-[#1A73E8]" />
                <span>Flip</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleToggleSimulatedViewfinder}
              title="Toggle Simulated Stage Viewfinder"
              className="inline-flex items-center gap-1 rounded-full border border-[#DADCE0] bg-[#F8F9FA] px-2 py-1 text-[10px] font-medium text-[#3C4043] hover:bg-[#F1F3F4]"
            >
              {cameraMode === 'SIMULATED' ? (
                <>
                  <Video className="h-3 w-3 text-[#1A73E8]" />
                  <span>Live Cam</span>
                </>
              ) : (
                <>
                  <VideoOff className="h-3 w-3 text-[#5F6368]" />
                  <span>Sim Cam</span>
                </>
              )}
            </button>
            <button
              type="button"
              onClick={() => {
                setCapturedPreview(null);
                onClose?.();
              }}
              aria-label="Close live camera"
              className="rounded-full p-1.5 text-[#5F6368] hover:bg-[#F1F3F4]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        {/* Viewfinder OR Watermarked Preview */}
        <div className="mt-3 space-y-3">
          {capturedPreview ? (
            <div className="space-y-3">
              <div className="overflow-hidden rounded-xl border border-[#DADCE0] bg-[#0A0A0A]">
                <img
                  src={capturedPreview.photoUrl}
                  alt="Watermarked geotagged capture preview"
                  className="block max-h-[340px] w-full object-contain"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-[#CEEAD6] bg-[#E6F4EA]/75 px-3 py-2 text-[11px] text-[#137333]">
                <span className="inline-flex items-center gap-1.5 font-semibold">
                  <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                  Watermark Burned In ({capturedPreview.evidenceId})
                </span>
                <span className="font-mono-data text-[10px]">
                  {capturedPreview.imageHash}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setCapturedPreview(null)}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] bg-white px-3 py-2 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
                >
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr('cam_retake', langMode)}</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPhoto}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#0A0A0A] px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-neutral-800"
                >
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tr('cam_usePhoto', langMode)}</span>
                </button>
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative aspect-[16/11] w-full overflow-hidden rounded-xl border border-black/15 bg-[#0A0A0A]">
                {cameraMode === 'LIVE_VIDEO' ? (
                  <video
                    ref={videoRef}
                    autoPlay
                    playsInline
                    muted
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <canvas
                    ref={simCanvasRef}
                    width={800}
                    height={550}
                    onTouchStart={(e) => e.stopPropagation()}
                    onTouchMove={(e) => e.stopPropagation()}
                    className="block h-full w-full touch-none overscroll-none overflow-hidden object-cover"
                    aria-label="Simulated Field Camera Viewfinder"
                  />
                )}

                <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                  <span
                    className={`font-mono-data inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold shadow-sm ${
                      liveGps.source === 'LIVE_GPS'
                        ? 'bg-[#059669] text-white'
                        : 'bg-black/80 text-[#FDE68A]'
                    }`}
                  >
                    <Crosshair className="h-3 w-3" aria-hidden="true" />
                    {liveGps.source === 'LIVE_GPS'
                      ? `Live GPS (±${liveGps.accuracyMeters}m)`
                      : 'Map-Locked GPS'}
                  </span>
                </div>

                {/* Live Semi-Transparent Dark Telemetry HUD Pinned at Bottom */}
                <div className="font-mono-data absolute right-0 bottom-0 left-0 border-t border-white/15 bg-black/80 px-3 py-2 text-[10px] text-white backdrop-blur-xs">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-semibold text-[#93C5FD]">
                      {roleTagCanvas}
                    </span>
                    <span className="text-[#FDE68A]">{liveClockStr}</span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 font-semibold text-white">
                      <MapPin className="h-3 w-3 text-[#10B981]" aria-hidden="true" />
                      {liveGps.lat.toFixed(4)}° N, {liveGps.lng.toFixed(4)}° E{' '}
                      {liveGps.source === 'LIVE_GPS'
                        ? `(±${liveGps.accuracyMeters}m)`
                        : '(Map-Locked)'}
                    </span>
                    <span className="text-slate-300">
                      {wardName} — Ward {wardNumber}
                    </span>
                  </div>
                </div>
              </div>

              {cameraNotice && (
                <div className="rounded-xl border border-[#D2E3FC] bg-[#F8FAFF] px-3 py-1.5 text-[11px] font-medium text-[#1967D2]">
                  {cameraNotice}
                </div>
              )}

              {/* Circular Shutter + Direct Native Device Camera App Bridge */}
              <div className="flex flex-col items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleShutterCapture}
                  aria-label="Capture Geotagged Photo"
                  className="group flex h-16 w-16 items-center justify-center rounded-full border-4 border-[#0A0A0A] bg-white p-1 shadow-md transition-transform active:scale-95"
                >
                  <span className="flex h-full w-full items-center justify-center rounded-full bg-[#DC2626] text-white transition-colors group-hover:bg-[#B91C1C]">
                    <Camera className="h-5 w-5" aria-hidden="true" />
                  </span>
                </button>
                <span className="text-center text-[11px] font-medium text-[#5F6368]">
                  {tr('cam_shutterHint', langMode)}
                </span>

                <label
                  htmlFor={`native-device-cam-${mode}`}
                  className="inline-flex min-h-[38px] w-full cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] bg-[#F8F9FA] px-4 py-1.5 text-center text-xs font-medium text-[#202124] hover:bg-[#F1F3F4]"
                >
                  <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#1A73E8]" aria-hidden="true" />
                  <span>{tr('cam_nativeBtn', langMode)}</span>
                </label>
                <input
                  id={`native-device-cam-${mode}`}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleNativeCameraFile}
                  className="sr-only"
                />
              </div>
            </div>
          )}
        </div>
      </div>
    </div>,
    document.body,
  );
}
