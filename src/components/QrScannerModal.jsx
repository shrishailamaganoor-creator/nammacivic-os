import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import jsQR from 'jsqr';
import {
  CheckCircle2,
  Crosshair,
  Loader2,
  MapPin,
  QrCode,
  RefreshCw,
  Smartphone,
  SwitchCamera,
  Upload,
  X,
} from 'lucide-react';
import { useCivic } from '../context/CivicContext';
import { STREET_PRESETS } from '../data/bengaluruSeed';
import { tr } from '../utils/i18n';
import {
  extractExifGpsFromFile,
  loadImageFromFile,
  releaseLoadedImage,
} from '../utils/imageFingerprint';
import {
  formatCoordsDisplay,
  isSecureOriginForDeviceSensors,
  requestLiveGpsFix,
  resolveLiveLocationMeta,
  reverseGeocodeCoords,
  watchLiveGps,
} from '../utils/liveLocation';

export const QR_ASSET_PRESETS = [
  {
    id: 'BIN-MHD-042',
    kind: 'SMART_BIN',
    payload: 'BIN-MHD-042 | Ward 82 | ITPL Main Rd',
    ward: 'Mahadevapura',
    wardNumber: 82,
    streetName: 'ITPL Main Rd (Smart Bin BIN-MHD-042)',
    lat: 12.98615,
    lng: 77.72955,
  },
  {
    id: 'TIPPER-KA01-402',
    kind: 'AUTO_TIPPER',
    payload: 'TIPPER-KA01-BBMP-402 | Ward 82 | AECS Layout Cross 4',
    ward: 'Mahadevapura',
    wardNumber: 82,
    streetName: 'AECS Layout Cross 4 (Tipper KA-01-BBMP-402)',
    lat: 12.9675,
    lng: 77.7138,
  },
  {
    id: 'BIN-KRP-019',
    kind: 'SMART_BIN',
    payload: 'BIN-KRP-019 | Ward 52 | KR Pura Hanging Bridge Rd',
    ward: 'KR Pura',
    wardNumber: 52,
    streetName: 'KR Pura Hanging Bridge Rd (Smart Bin BIN-KRP-019)',
    lat: 13.0019,
    lng: 77.6961,
  },
  {
    id: 'BIN-IND-088',
    kind: 'SMART_BIN',
    payload: 'BIN-IND-088 | Ward 80 | 100 Feet Rd CMH Junction',
    ward: 'Indiranagar',
    wardNumber: 80,
    streetName: '100 Feet Rd CMH Junction (Smart Bin BIN-IND-088)',
    lat: 12.9789,
    lng: 77.6414,
  },
  {
    id: 'BIN-JYN-153',
    kind: 'SMART_BIN',
    payload: 'BIN-JYN-153 | Ward 153 | Jayanagar 4th Block',
    ward: 'Jayanagar',
    wardNumber: 153,
    streetName: '11th Main Rd, 4th Block (Smart Bin BIN-JYN-153)',
    lat: 12.9284,
    lng: 77.5844,
  },
];

function parseScannedQrAsset({
  rawText,
  gpsSnapshot,
  wards,
  mode,
  defaultWard,
  geocodeResult,
}) {
  const cleaned = String(rawText || '').trim();
  const matchedPreset = QR_ASSET_PRESETS.find(
    (p) =>
      cleaned.toUpperCase().includes(p.id.toUpperCase()) ||
      cleaned === p.payload,
  );

  const hasLiveGps =
    gpsSnapshot?.source === 'LIVE_GPS' || gpsSnapshot?.source === 'CAMERA_EXIF';
  const lat = hasLiveGps ? gpsSnapshot.lat : matchedPreset?.lat ?? 12.9856;
  const lng = hasLiveGps ? gpsSnapshot.lng : matchedPreset?.lng ?? 77.7289;

  let ward = matchedPreset?.ward || defaultWard || 'Mahadevapura';
  let wardNumber = matchedPreset?.wardNumber || 82;
  let streetName =
    matchedPreset?.streetName || `QR Pin (${lat.toFixed(4)}, ${lng.toFixed(4)})`;

  if (hasLiveGps) {
    const resolved = resolveLiveLocationMeta({
      lat,
      lng,
      wards,
      streetPresets: STREET_PRESETS,
      geocodeResult,
    });
    if (resolved.nearBengaluru) {
      if (mode !== 'WORKER' || !defaultWard) {
        ward = resolved.ward;
        wardNumber = resolved.wardNumber;
      }
      streetName = matchedPreset ? matchedPreset.streetName : resolved.streetName;
    } else if (!matchedPreset) {
      ward = resolved.ward;
      wardNumber = resolved.wardNumber;
      streetName = resolved.streetName;
    }
  }

  let binId = matchedPreset?.id;
  if (!binId) {
    const tokenMatch = cleaned.match(/[A-Z0-9-]{4,24}/i);
    binId = tokenMatch ? `QR-${tokenMatch[0].slice(0, 12).toUpperCase()}` : 'QR-SCAN';
  }

  return {
    id: binId,
    binId,
    kind: matchedPreset?.kind || 'SCANNED_QR',
    payload: cleaned,
    ward,
    wardNumber,
    streetName,
    lat,
    lng,
    gpsSource: hasLiveGps ? gpsSnapshot.source : 'MAP_LOCKED',
    accuracyMeters: gpsSnapshot?.accuracyMeters ?? null,
    scannedAt: new Date().toISOString(),
  };
}

export default function QrScannerModal(props) {
  if (!props.isOpen) return null;
  return (
    <QrScannerModalInner
      key={`${props.mode || 'CITIZEN'}-${props.defaultWard || ''}`}
      {...props}
    />
  );
}

function QrScannerModalInner({
  isOpen,
  mode = 'CITIZEN',
  defaultWard,
  onScanComplete,
  onClose,
}) {
  const { langMode, wards, setLiveUserLocation } = useCivic();
  const videoRef = useRef(null);
  const scanCanvasRef = useRef(null);
  const dialogRef = useRef(null);
  const streamRef = useRef(null);
  const barcodeDetectorRef = useRef(null);
  const scanHandledRef = useRef(false);
  const liveGpsRef = useRef({
    lat: 12.9856,
    lng: 77.7289,
    accuracyMeters: null,
    source: 'MAP_LOCKED',
    updatedAtMs: 0,
  });

  const [cameraMode, setCameraMode] = useState('INITIALIZING'); // 'INITIALIZING' | 'LIVE_VIDEO' | 'UNAVAILABLE'
  const [facingMode, setFacingMode] = useState('environment');
  const [cameraError, setCameraError] = useState(null);
  const [gpsStatus, setGpsStatus] = useState('ACQUIRING'); // 'ACQUIRING' | 'LOCKED' | 'DENIED'
  const [liveGps, setLiveGps] = useState({
    lat: 12.9856,
    lng: 77.7289,
    accuracyMeters: null,
    source: 'MAP_LOCKED',
    updatedAtMs: 0,
  });
  const [detectedQrText, setDetectedQrText] = useState(null);

  const stopStream = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const applyLiveFix = useCallback(
    (fix) => {
      if (!fix?.ok) return null;
      const next = {
        lat: fix.lat,
        lng: fix.lng,
        accuracyMeters: fix.accuracyMeters,
        source: fix.source || 'LIVE_GPS',
        updatedAtMs: fix.updatedAtMs || Date.now(),
      };
      liveGpsRef.current = next;
      setLiveGps(next);
      setGpsStatus('LOCKED');
      setLiveUserLocation?.({
        lat: next.lat,
        lng: next.lng,
        accuracyMeters: next.accuracyMeters,
        updatedAtMs: next.updatedAtMs,
      });
      return next;
    },
    [setLiveUserLocation],
  );

  const requestGpsFix = useCallback(
    async (timeoutMs = 7000) => {
      const fix = await requestLiveGpsFix({
        highAccuracyTimeoutMs: timeoutMs,
        fallbackTimeoutMs: 5000,
      });
      if (fix.ok) {
        return applyLiveFix(fix);
      }
      if (fix.reason === 'DENIED' || fix.reason === 'INSECURE_CONTEXT' || fix.reason === 'UNSUPPORTED') {
        setGpsStatus('DENIED');
      }
      return liveGpsRef.current;
    },
    [applyLiveFix],
  );

  const markVideoLiveIfReady = useCallback(() => {
    const v = videoRef.current;
    if (v && v.videoWidth > 0 && v.videoHeight > 0) {
      setCameraMode('LIVE_VIDEO');
      setCameraError(null);
      return true;
    }
    return false;
  }, []);

  const startQrCamera = useCallback(
    async (requestedFacing = facingMode) => {
      stopStream();
      if (!isSecureOriginForDeviceSensors()) {
        setCameraMode('UNAVAILABLE');
        setCameraError(
          'Camera requires HTTPS or localhost — use Upload Photo below.',
        );
        return;
      }
      if (
        typeof navigator === 'undefined' ||
        !navigator?.mediaDevices?.getUserMedia
      ) {
        setCameraMode('UNAVAILABLE');
        setCameraError(
          'Camera requires HTTPS or localhost — use Upload Photo below.',
        );
        return;
      }

      try {
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: requestedFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        streamRef.current = stream;
        const videoEl = videoRef.current;
        if (videoEl) {
          videoEl.srcObject = stream;
          await videoEl.play?.().catch(() => {});
          markVideoLiveIfReady();
        }
      } catch (err) {
        const msg =
          err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
            ? 'Camera permission blocked. Allow camera access or scan a QR photo below.'
            : 'No live camera detected. Use Phone Camera or Upload QR Image below.';
        setCameraMode('UNAVAILABLE');
        setCameraError(msg);
      }
    },
    [facingMode, markVideoLiveIfReady, stopStream],
  );

  const retryCamera = useCallback(() => {
    setCameraError(null);
    setCameraMode('INITIALIZING');
    startQrCamera(facingMode);
  }, [facingMode, startQrCamera]);

  const handleDecodedQr = useCallback(
    async (rawText, exifGps = null) => {
      if (!rawText || scanHandledRef.current) return;
      scanHandledRef.current = true;
      setDetectedQrText(rawText);

      const current = liveGpsRef.current;
      const isFreshLive =
        current.source === 'LIVE_GPS' && Date.now() - current.updatedAtMs < 6000;
      const liveFix = isFreshLive ? current : await requestGpsFix(4500);
      const gpsSnapshot =
        liveFix?.source === 'LIVE_GPS'
          ? liveFix
          : exifGps?.ok
            ? exifGps
            : liveFix;
      const geocodeResult =
        gpsSnapshot?.source === 'LIVE_GPS' || gpsSnapshot?.source === 'CAMERA_EXIF'
          ? await reverseGeocodeCoords(gpsSnapshot.lat, gpsSnapshot.lng, 1800)
          : null;

      const asset = parseScannedQrAsset({
        rawText,
        gpsSnapshot,
        wards,
        mode,
        defaultWard,
        geocodeResult,
      });

      window.setTimeout(() => {
        stopStream();
        onScanComplete?.(asset);
        onClose?.();
      }, 450);
    },
    [defaultWard, mode, onClose, onScanComplete, requestGpsFix, stopStream, wards],
  );

  // Start camera + live geolocation when modal opens
  useEffect(() => {
    if (!isOpen) return undefined;
    let cancelled = false;

    if (
      typeof window !== 'undefined' &&
      'BarcodeDetector' in window &&
      !barcodeDetectorRef.current
    ) {
      try {
        barcodeDetectorRef.current = new window.BarcodeDetector({
          formats: ['qr_code'],
        });
      } catch {
        barcodeDetectorRef.current = null;
      }
    }

    const stopWatch = watchLiveGps(
      (fix) => {
        if (!cancelled) applyLiveFix(fix);
      },
      (err) => {
        if (!cancelled && err?.reason === 'DENIED') setGpsStatus('DENIED');
      },
    );

    queueMicrotask(() => {
      if (!cancelled) {
        requestGpsFix(7500);
        startQrCamera(facingMode);
      }
    });

    return () => {
      cancelled = true;
      stopWatch();
      stopStream();
    };
  }, [isOpen, facingMode, applyLiveFix, requestGpsFix, startQrCamera, stopStream]);

  // Guard if camera stays 0x0
  useEffect(() => {
    if (!isOpen || cameraMode !== 'INITIALIZING') return undefined;
    const timer = window.setTimeout(() => {
      if (!markVideoLiveIfReady()) {
        stopStream();
        setCameraMode('UNAVAILABLE');
        setCameraError(
          'Camera feed did not start. Tap Open Phone Camera or Retry Camera.',
        );
      }
    }, 3500);
    return () => window.clearTimeout(timer);
  }, [isOpen, cameraMode, markVideoLiveIfReady, stopStream]);

  // Real-time QR scanning loop on live video frames
  useEffect(() => {
    if (!isOpen || cameraMode !== 'LIVE_VIDEO' || detectedQrText) {
      return undefined;
    }

    let cancelled = false;
    let busy = false;

    const scanFrame = async () => {
      if (cancelled || busy || scanHandledRef.current) return;
      const video = videoRef.current;
      if (!video || video.readyState < 2 || video.videoWidth === 0) return;

      busy = true;
      try {
        if (barcodeDetectorRef.current) {
          const codes = await barcodeDetectorRef.current.detect(video);
          if (codes?.length && codes[0]?.rawValue) {
            await handleDecodedQr(codes[0].rawValue);
            return;
          }
        }

        const canvas =
          scanCanvasRef.current || document.createElement('canvas');
        scanCanvasRef.current = canvas;
        const vw = video.videoWidth;
        const vh = video.videoHeight;
        const scale = Math.min(1, 480 / Math.max(vw, vh));
        const w = Math.max(160, Math.round(vw * scale));
        const h = Math.max(160, Math.round(vh * scale));
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        if (ctx) {
          ctx.drawImage(video, 0, 0, w, h);
          const imageData = ctx.getImageData(0, 0, w, h);
          const code = jsQR(imageData.data, w, h, {
            inversionAttempts: 'attemptBoth',
          });
          if (code?.data) {
            await handleDecodedQr(code.data);
          }
        }
      } catch {
        // Ignore single-frame decode errors
      } finally {
        busy = false;
      }
    };

    const interval = window.setInterval(scanFrame, 180);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
    };
  }, [isOpen, cameraMode, detectedQrText, handleDecodedQr]);

  // Keyboard Escape + focus trap
  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), label[for]',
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
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const handleQrImageFile = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setCameraError(null);
    let img = null;
    try {
      const [loadedImg, , exifGps] = await Promise.all([
        loadImageFromFile(file),
        requestGpsFix(5000),
        extractExifGpsFromFile(file),
      ]);
      img = loadedImg;
      const scale = Math.min(1, 480 / Math.max(img.width || 1, img.height || 1));
      const w = Math.max(160, Math.round((img.width || 480) * scale));
      const h = Math.max(160, Math.round((img.height || 360) * scale));
      const canvas = document.createElement('canvas');
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d', { willReadFrequently: true });
      ctx.drawImage(img, 0, 0, w, h);
      const imageData = ctx.getImageData(0, 0, w, h);
      canvas.width = 0;
      canvas.height = 0;
      const code = jsQR(imageData.data, w, h, {
        inversionAttempts: 'attemptBoth',
      });
      if (code?.data) {
        await handleDecodedQr(code.data, exifGps);
      } else {
        setCameraError('No QR code detected in that photo. Point directly at a QR code and try again.');
      }
    } catch {
      setCameraError('Could not read QR image file. Try a clear photo of the QR code.');
    } finally {
      releaseLoadedImage(img);
    }
  };

  if (!isOpen) return null;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        className="max-h-[94dvh] w-full max-w-md overflow-x-hidden overflow-y-auto rounded-2xl border border-[#DADCE0] bg-white p-4 text-[#202124] shadow-[0_16px_48px_rgba(0,0,0,0.32)]"
      >
        <div className="flex items-start justify-between gap-2 border-b border-[#E8EAED] pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E8F0FE] text-[#1A73E8]">
              <QrCode className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="qr-scanner-modal-title"
                className="text-sm font-semibold text-[#202124]"
              >
                {mode === 'WORKER'
                  ? tr('qr_titleWorker', langMode)
                  : tr('qr_titleCitizen', langMode)}
              </h2>
              <div className="text-[11px] text-[#70757A]">
                Point camera at any QR code · Live GPS locks automatically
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
                aria-label="Flip Camera"
                className="inline-flex items-center gap-1 rounded-full border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1 text-[10px] font-medium text-[#3C4043] hover:bg-[#F1F3F4]"
              >
                <SwitchCamera className="h-3 w-3 text-[#1A73E8]" />
                <span>Flip</span>
              </button>
            )}
            <button
              type="button"
              onClick={onClose}
              aria-label="Close QR scanner"
              className="rounded-lg p-1.5 text-[#5F6368] hover:bg-[#F1F3F4]"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="mt-3 space-y-3 text-xs">
          {/* Real Camera QR Viewfinder */}
          <div className="relative aspect-[4/4] w-full overflow-hidden rounded-2xl border border-black/15 bg-[#0A0A0A]">
            <video
              ref={videoRef}
              autoPlay
              playsInline
              muted
              onLoadedMetadata={markVideoLiveIfReady}
              onLoadedData={markVideoLiveIfReady}
              onCanPlay={markVideoLiveIfReady}
              onPlaying={markVideoLiveIfReady}
              className={`h-full w-full object-cover ${
                cameraMode === 'LIVE_VIDEO' ? 'opacity-100' : 'opacity-0'
              }`}
            />

            {/* Green QR Corner Brackets Overlay */}
            {cameraMode === 'LIVE_VIDEO' && (
              <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
                <div className="relative h-52 w-52">
                  <span className="absolute top-0 left-0 h-8 w-8 rounded-tl-xl border-t-4 border-l-4 border-[#34D399]" />
                  <span className="absolute top-0 right-0 h-8 w-8 rounded-tr-xl border-t-4 border-r-4 border-[#34D399]" />
                  <span className="absolute bottom-0 left-0 h-8 w-8 rounded-bl-xl border-b-4 border-l-4 border-[#34D399]" />
                  <span className="absolute right-0 bottom-0 h-8 w-8 rounded-br-xl border-r-4 border-b-4 border-[#34D399]" />
                  {!detectedQrText && (
                    <span className="absolute inset-x-3 top-1/2 h-0.5 animate-pulse bg-[#34D399]/80 shadow-[0_0_8px_#34D399]" />
                  )}
                </div>
              </div>
            )}

            {cameraMode === 'INITIALIZING' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0A0A0A] px-4 text-center text-white">
                <Loader2 className="h-6 w-6 animate-spin text-[#34D399]" aria-hidden="true" />
                <span className="text-xs font-medium">
                  Opening live QR camera &amp; locking GPS...
                </span>
              </div>
            )}

            {cameraMode === 'UNAVAILABLE' && (
              <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#111827] px-4 text-center text-white">
                <QrCode className="h-8 w-8 text-[#34D399]" aria-hidden="true" />
                <div className="max-w-xs text-[11px] leading-relaxed text-slate-200">
                  {cameraError || 'Camera unavailable. Scan a QR photo below.'}
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2">
                  <label
                    htmlFor={`qr-native-cam-${mode}`}
                    className="inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1557B0]"
                  >
                    <Smartphone className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Open Phone Camera</span>
                  </label>
                  <button
                    type="button"
                    onClick={retryCamera}
                    className="inline-flex min-h-[38px] items-center justify-center gap-1 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
                  >
                    <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Retry</span>
                  </button>
                </div>
              </div>
            )}

            {/* Live GPS Pill */}
            <div className="absolute top-2.5 right-2.5">
              <button
                type="button"
                onClick={() => requestGpsFix(6000)}
                className={`font-mono-data inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold shadow-sm ${
                  liveGps.source === 'LIVE_GPS'
                    ? 'bg-[#059669] text-white'
                    : gpsStatus === 'ACQUIRING'
                      ? 'bg-amber-500 text-black'
                      : 'bg-black/80 text-[#FDE68A]'
                }`}
              >
                <Crosshair className="h-3 w-3" aria-hidden="true" />
                {liveGps.source === 'LIVE_GPS'
                  ? `Live GPS (±${liveGps.accuracyMeters}m)`
                  : gpsStatus === 'ACQUIRING'
                    ? 'Locking GPS...'
                    : 'GPS Retry'}
              </button>
            </div>

            {/* Detected QR Link/Payload Pill + Live Coords */}
            <div className="absolute right-0 bottom-0 left-0 flex flex-col items-center gap-1.5 bg-gradient-to-t from-black/85 via-black/50 to-transparent px-3 pt-6 pb-2.5 text-white">
              {detectedQrText && (
                <div className="inline-flex max-w-full items-center gap-1.5 rounded-full bg-[#059669] px-3 py-1 text-[11px] font-semibold text-white shadow-md">
                  <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span className="truncate">{detectedQrText}</span>
                </div>
              )}
              <div className="font-mono-data inline-flex items-center gap-1 text-[10px] text-slate-200">
                <MapPin className="h-3 w-3 text-[#34D399]" aria-hidden="true" />
                <span>
                  {formatCoordsDisplay(liveGps.lat, liveGps.lng, 5)}{' '}
                  {liveGps.source === 'LIVE_GPS'
                    ? `(±${liveGps.accuracyMeters}m)`
                    : '(Acquiring GPS)'}
                </span>
              </div>
            </div>
          </div>

          {cameraError && cameraMode !== 'UNAVAILABLE' && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-[#92400E]">
              {cameraError}
            </div>
          )}

          {/* Direct Phone Camera / QR Image Upload Fallback */}
          <div className="grid grid-cols-2 gap-2">
            <label
              htmlFor={`qr-native-cam-${mode}`}
              className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] bg-[#F8F9FA] px-3 py-1.5 text-center text-xs font-medium text-[#202124] hover:bg-[#F1F3F4]"
            >
              <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#1A73E8]" aria-hidden="true" />
              <span>Phone Camera</span>
            </label>
            <label
              htmlFor={`qr-upload-img-${mode}`}
              className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] bg-white px-3 py-1.5 text-center text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
            >
              <Upload className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
              <span>Upload QR Image</span>
            </label>
          </div>

          <input
            id={`qr-native-cam-${mode}`}
            type="file"
            accept="image/*"
            capture="environment"
            onChange={handleQrImageFile}
            className="sr-only"
          />
          <input
            id={`qr-upload-img-${mode}`}
            type="file"
            accept="image/*"
            onChange={handleQrImageFile}
            className="sr-only"
          />
        </div>
      </div>
    </div>,
    document.body,
  );
}
