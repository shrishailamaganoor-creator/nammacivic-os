import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Camera,
  Check,
  Crosshair,
  Loader2,
  MapPin,
  RefreshCw,
  Share2,
  ShieldCheck,
  Smartphone,
  SwitchCamera,
  Upload,
  X,
} from 'lucide-react';
import { useCivic } from '../context/CivicContext';
import { STREET_PRESETS } from '../data/bengaluruSeed';
import { tr } from '../utils/i18n';
import {
  createWatermarkedCaptureFromSource,
  extractExifGpsFromFile,
  formatIstDateTime,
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

export default function GeoCameraModal(props) {
  if (!props.isOpen) return null;
  return (
    <GeoCameraModalInner
      key={props.mode || 'CITIZEN'}
      {...props}
    />
  );
}

function GeoCameraModalInner({
  isOpen,
  mode = 'CITIZEN',
  wardName = 'Mahadevapura',
  wardNumber = 82,
  streetName = 'ITPL Main Rd',
  fallbackLat = 12.9856,
  fallbackLng = 77.7289,
  lockLocationProps = false,
  onCaptureConfirm,
  onCaptureAndShare,
  onClose,
}) {
  const { langMode, wards, setLiveUserLocation } = useCivic();
  const dialogRef = useRef(null);
  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const isMountedRef = useRef(false);
  const facingModeRef = useRef('environment');
  const setLiveUserLocationRef = useRef(setLiveUserLocation);
  const liveGpsRef = useRef({
    lat: fallbackLat,
    lng: fallbackLng,
    accuracyMeters: null,
    source: 'MAP_LOCKED',
    updatedAtMs: 0,
  });

  useEffect(() => {
    setLiveUserLocationRef.current = setLiveUserLocation;
  }, [setLiveUserLocation]);

  const [cameraMode, setCameraMode] = useState('INITIALIZING'); // 'INITIALIZING' | 'LIVE_VIDEO' | 'UNAVAILABLE'
  const [facingMode, setFacingMode] = useState('environment');
  const [cameraError, setCameraError] = useState(null);
  const [isCapturing, setIsCapturing] = useState(false);
  const [gpsStatus, setGpsStatus] = useState('ACQUIRING'); // 'ACQUIRING' | 'LOCKED' | 'DENIED'
  const [gpsStatusHint, setGpsStatusHint] = useState(null);
  const [liveGps, setLiveGps] = useState({
    lat: fallbackLat,
    lng: fallbackLng,
    accuracyMeters: null,
    source: 'MAP_LOCKED',
    updatedAtMs: 0,
  });
  const [liveGeocode, setLiveGeocode] = useState(null);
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
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const applyLiveFix = useCallback((fix) => {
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
    setGpsStatusHint(null);
    return next;
  }, []);

  const requestGpsFix = useCallback(
    async (timeoutMs = 7000) => {
      try {
        const fix = await requestLiveGpsFix({
          highAccuracyTimeoutMs: timeoutMs,
          fallbackTimeoutMs: 5000,
        });
        if (fix?.ok) {
          return applyLiveFix(fix);
        }
        if (fix?.reason === 'DENIED' || fix?.reason === 'INSECURE_CONTEXT' || fix?.reason === 'UNSUPPORTED') {
          setGpsStatus('DENIED');
        }
        setGpsStatusHint(fix?.message || null);
      } catch (err) {
        console.error('GPS fix acquisition failed:', err);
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

  const attachMediaStream = useCallback(
    async (mediaStream) => {
      streamRef.current = mediaStream;
      mediaStream.getTracks().forEach((track) => {
        track.onended = () => {
          if (!isMountedRef.current || streamRef.current !== mediaStream) return;
          streamRef.current = null;
          setCameraMode('UNAVAILABLE');
          setCameraError(
            'Camera stream interrupted. Tap Open Phone Camera App below or Retry Camera.',
          );
        };
      });

      const videoEl = videoRef.current;
      if (videoEl) {
        try {
          videoEl.srcObject = mediaStream;
          await videoEl.play?.().catch(() => {});
        } catch (playErr) {
          console.error('Video play failed:', playErr);
        }
        markVideoLiveIfReady();
      }
    },
    [markVideoLiveIfReady],
  );

  const startCameraStream = useCallback(
    async (requestedFacing = facingModeRef.current) => {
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
        let mediaStream;
        try {
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: requestedFacing },
            audio: false,
          });
        } catch {
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        if (!isMountedRef.current) {
          mediaStream.getTracks().forEach((track) => track.stop());
          return;
        }

        await attachMediaStream(mediaStream);
      } catch (err) {
        if (!isMountedRef.current) return;
        const msg =
          err?.name === 'SecurityError'
            ? 'Camera requires HTTPS or localhost — use Upload Photo below.'
            : err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
              ? 'Camera permission blocked — use Upload Photo below.'
              : err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError'
                ? 'No camera device found — use Upload Photo below.'
                : 'No live camera stream found — use Upload Photo below.';
        setCameraMode('UNAVAILABLE');
        setCameraError(msg);
      }
    },
    [attachMediaStream, stopStream],
  );

  const retryLiveCamera = useCallback(() => {
    setCameraError(null);
    setCameraMode('INITIALIZING');
    startCameraStream(facingModeRef.current);
  }, [startCameraStream]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        if (capturedPreview) {
          setCapturedPreview(null);
          if (!streamRef.current) {
            retryLiveCamera();
          }
        } else {
          setCapturedPreview(null);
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
  }, [isOpen, capturedPreview, onClose, retryLiveCamera]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const timer = window.setInterval(() => {
      setNowTick(new Date());
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isOpen]);

  // Acquire live camera stream once per modal open; cleanup only on close/unmount
  useEffect(() => {
    if (!isOpen) return undefined;

    let isMounted = true;
    isMountedRef.current = true;
    let activeStream = null;

    const initCamera = async () => {
      if (!isSecureOriginForDeviceSensors()) {
        if (isMounted) {
          setCameraMode('UNAVAILABLE');
          setCameraError(
            'Camera requires HTTPS or localhost — use Upload Photo below.',
          );
        }
        return;
      }

      if (
        typeof navigator === 'undefined' ||
        !navigator?.mediaDevices?.getUserMedia
      ) {
        if (isMounted) {
          setCameraMode('UNAVAILABLE');
          setCameraError(
            'Camera requires HTTPS or localhost — use Upload Photo below.',
          );
        }
        return;
      }

      try {
        let mediaStream;
        try {
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: facingModeRef.current },
            audio: false,
          });
        } catch {
          mediaStream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        if (!isMounted) {
          mediaStream.getTracks().forEach((track) => track.stop());
          return;
        }

        activeStream = mediaStream;
        streamRef.current = mediaStream;

        mediaStream.getTracks().forEach((track) => {
          track.onended = () => {
            if (!isMounted || streamRef.current !== mediaStream) return;
            streamRef.current = null;
            setCameraMode('UNAVAILABLE');
            setCameraError(
              'Camera stream interrupted. Tap Open Phone Camera App below or Retry Camera.',
            );
          };
        });

        const videoEl = videoRef.current;
        if (videoEl) {
          try {
            videoEl.srcObject = mediaStream;
            await videoEl.play?.().catch(() => {});
          } catch {
            // Autoplay rejected gracefully; video still attaches when tapped or fallback takes over
          }
          if (isMounted && videoEl.videoWidth > 0 && videoEl.videoHeight > 0) {
            setCameraMode('LIVE_VIDEO');
            setCameraError(null);
          }
        }
      } catch (err) {
        if (!isMounted) return;
        const msg =
          err?.name === 'SecurityError'
            ? 'Camera requires HTTPS or localhost — use Upload Photo below.'
            : err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
              ? 'Camera permission blocked — use Upload Photo below.'
              : err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError'
                ? 'No camera device found — use Upload Photo below.'
                : 'No live camera stream found — use Upload Photo below.';
        setCameraMode('UNAVAILABLE');
        setCameraError(msg);
      }
    };

    initCamera();

    // Failsafe if getUserMedia hangs silently in an in-app mobile WebView
    const initTimeout = window.setTimeout(() => {
      if (!isMounted || streamRef.current) return;
      setCameraMode((prev) => {
        if (prev !== 'INITIALIZING') return prev;
        setCameraError(
          'Camera viewfinder timed out — tap Open Phone Camera App or Upload File below.',
        );
        return 'UNAVAILABLE';
      });
    }, 4500);

    const videoElForCleanup = videoRef.current;
    return () => {
      isMounted = false;
      isMountedRef.current = false;
      window.clearTimeout(initTimeout);
      if (activeStream) {
        activeStream.getTracks().forEach((track) => track.stop());
        activeStream = null;
      }
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
      if (videoElForCleanup) {
        videoElForCleanup.srcObject = null;
      }
    };
  }, [isOpen]);

  // Continuous live geolocation decoupled from camera stream lifecycle
  useEffect(() => {
    if (!isOpen) return undefined;

    let cancelled = false;
    const stopWatch = watchLiveGps(
      (fix) => {
        if (!cancelled) applyLiveFix(fix);
      },
      (err) => {
        if (!cancelled && err?.reason === 'DENIED') {
          setGpsStatus('DENIED');
          setGpsStatusHint(err.message);
        }
      },
    );

    requestLiveGpsFix({
      highAccuracyTimeoutMs: 7500,
      fallbackTimeoutMs: 5000,
    })
      .then((fix) => {
        if (cancelled) return;
        if (fix?.ok) {
          applyLiveFix(fix);
        } else {
          if (fix?.reason === 'DENIED' || fix?.reason === 'INSECURE_CONTEXT' || fix?.reason === 'UNSUPPORTED') {
            setGpsStatus('DENIED');
          }
          setGpsStatusHint(fix?.message || null);
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
      stopWatch();
    };
  }, [isOpen, applyLiveFix]);

  // Reverse-geocode live GPS coordinates for real street/city address display
  useEffect(() => {
    if (!isOpen || lockLocationProps || liveGps.source !== 'LIVE_GPS') {
      return undefined;
    }
    let cancelled = false;
    reverseGeocodeCoords(liveGps.lat, liveGps.lng, 2500)
      .then((res) => {
        if (!cancelled && res) {
          setLiveGeocode(res);
        }
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [isOpen, lockLocationProps, liveGps.source, liveGps.lat, liveGps.lng]);

  // Re-attach stream if user switches from capturedPreview back to live viewfinder
  useEffect(() => {
    if (!isOpen || capturedPreview) return;
    if (streamRef.current && videoRef.current && videoRef.current.srcObject !== streamRef.current) {
      videoRef.current.srcObject = streamRef.current;
      videoRef.current.play?.().catch(() => {});
    }
  }, [isOpen, capturedPreview]);

  const resolvedLocationMeta = useMemo(() => {
    if (lockLocationProps || liveGps.source === 'MAP_LOCKED') {
      return {
        wardName,
        wardNumber,
        streetName,
      };
    }
    const resolved = resolveLiveLocationMeta({
      lat: liveGps.lat,
      lng: liveGps.lng,
      wards,
      streetPresets: STREET_PRESETS,
      geocodeResult: liveGeocode,
    });
    return {
      wardName: resolved.ward || wardName,
      wardNumber: resolved.wardNumber || wardNumber,
      streetName: resolved.streetName || streetName,
    };
  }, [lockLocationProps, liveGps, liveGeocode, wards, wardName, wardNumber, streetName]);

  if (!isOpen) return null;

  const liveClockStr = formatIstDateTime(nowTick);

  const resolveFreshGpsAtCapture = async () => {
    try {
      const current = liveGpsRef.current;
      const isFreshLive =
        current?.source === 'LIVE_GPS' && Date.now() - (current?.updatedAtMs || 0) < 15000;
      if (isFreshLive) {
        return current;
      }
      const fix = await requestLiveGpsFix({
        highAccuracyTimeoutMs: 1400,
        fallbackTimeoutMs: 1000,
      });
      if (fix?.ok) {
        return isMountedRef.current ? applyLiveFix(fix) : fix;
      }
      return liveGpsRef.current;
    } catch {
      return liveGpsRef.current;
    }
  };

  const resolveLocationMetaForSnapshot = async (gpsSnapshot) => {
    const fallbackMeta = {
      wardName: wardName || 'Bengaluru',
      wardNumber: wardNumber ?? 'LIVE',
      streetName: streetName || 'Pinned Location',
    };
    if (lockLocationProps || gpsSnapshot?.source === 'MAP_LOCKED') {
      return fallbackMeta;
    }
    try {
      const geocodeResult =
        liveGeocode || (await reverseGeocodeCoords(gpsSnapshot?.lat, gpsSnapshot?.lng, 1800));
      const resolved = resolveLiveLocationMeta({
        lat: gpsSnapshot?.lat ?? fallbackLat,
        lng: gpsSnapshot?.lng ?? fallbackLng,
        wards,
        streetPresets: STREET_PRESETS,
        geocodeResult,
      });
      return {
        wardName: resolved?.ward || wardName || 'Bengaluru',
        wardNumber: resolved?.wardNumber ?? wardNumber ?? 'LIVE',
        streetName:
          resolved?.streetName ||
          geocodeResult?.streetLabel ||
          geocodeResult?.address?.road ||
          streetName ||
          'Pinned Location',
      };
    } catch (err) {
      console.error('Location metadata resolution failed:', err);
      return fallbackMeta;
    }
  };

  const handleShutterCapture = async () => {
    const videoEl = videoRef.current;
    if (
      cameraMode !== 'LIVE_VIDEO' ||
      !videoEl ||
      videoEl.videoWidth === 0 ||
      videoEl.videoHeight === 0 ||
      isCapturing
    ) {
      return;
    }

    setIsCapturing(true);
    setCameraError(null);
    let snapCanvas = null;
    try {
      // Snapshot & downscale frame immediately (<=480px) to avoid mobile canvas OOM
      const vw = videoEl.videoWidth || 480;
      const vh = videoEl.videoHeight || 360;
      const scale = Math.min(1, 480 / Math.max(vw, vh));
      snapCanvas = document.createElement('canvas');
      snapCanvas.width = Math.max(1, Math.round(vw * scale));
      snapCanvas.height = Math.max(1, Math.round(vh * scale));
      const snapCtx = snapCanvas.getContext('2d');
      if (!snapCtx) {
        throw new Error('Could not initialize capture canvas');
      }
      snapCtx.drawImage(videoEl, 0, 0, snapCanvas.width, snapCanvas.height);

      const gpsSnapshot = (await resolveFreshGpsAtCapture()) || liveGpsRef.current;
      if (!isMountedRef.current) return;
      const locMeta = await resolveLocationMetaForSnapshot(gpsSnapshot);
      if (!isMountedRef.current) return;
      const safeWard = locMeta?.wardName || wardName || 'Bengaluru';
      const safeStreet = locMeta?.streetName || streetName || 'Pinned Location';
      const preview = createWatermarkedCaptureFromSource(snapCanvas, {
        sourceWidth: snapCanvas.width,
        sourceHeight: snapCanvas.height,
        gpsSnapshot,
        wardName: safeWard,
        wardNumber: locMeta?.wardNumber ?? wardNumber,
        streetName: safeStreet,
        roleTag: roleTagCanvas,
        labelPrefix: String(safeWard).toLowerCase().replace(/\s+/g, ''),
        mirrorHorizontal: facingMode === 'user',
      });
      if (isMountedRef.current) {
        setCapturedPreview(preview);
      }
    } catch (err) {
      console.error('Shutter capture failed:', err);
      if (isMountedRef.current) {
        setCameraError(
          err?.message
            ? `Could not capture photo (${err.message}). Try Mobile Camera or Upload File below.`
            : 'Could not capture photo. Try Mobile Camera or Upload File below.',
        );
      }
    } finally {
      if (snapCanvas) {
        snapCanvas.width = 0;
        snapCanvas.height = 0;
      }
      if (isMountedRef.current) {
        setIsCapturing(false);
      }
    }
  };

  const handleNativeCameraFile = async (event) => {
    const file = event.target?.files?.[0];
    if (event.target) {
      event.target.value = '';
    }
    if (!file) return;

    setIsCapturing(true);
    setCameraError(null);
    let img = null;
    try {
      const [loadedImg, gpsFix, exifGps] = await Promise.all([
        loadImageFromFile(file),
        resolveFreshGpsAtCapture().catch(() => liveGpsRef.current),
        extractExifGpsFromFile(file).catch(() => null),
      ]);
      img = loadedImg;

      const chosenGps =
        gpsFix?.source === 'LIVE_GPS'
          ? gpsFix
          : exifGps?.ok
            ? exifGps
            : gpsFix || liveGpsRef.current;

      if (chosenGps?.source === 'CAMERA_EXIF') {
        liveGpsRef.current = chosenGps;
        setLiveGps(chosenGps);
        setGpsStatus('LOCKED');
      }

      const locMeta = await resolveLocationMetaForSnapshot(chosenGps);
      if (!isMountedRef.current) return;
      const preview = createWatermarkedCaptureFromSource(img, {
        sourceWidth: img?.width || 640,
        sourceHeight: img?.height || 480,
        gpsSnapshot: chosenGps,
        wardName: locMeta?.wardName || wardName || 'Bengaluru',
        wardNumber: locMeta?.wardNumber ?? wardNumber,
        streetName: locMeta?.streetName || streetName || 'Pinned Location',
        roleTag: roleTagCanvas,
        labelPrefix: 'mobilecam',
      });
      if (isMountedRef.current) {
        setCapturedPreview(preview);
      }
    } catch {
      if (isMountedRef.current) {
        setCameraError('Could not read photo from camera. Try taking a JPEG/PNG photo.');
      }
    } finally {
      releaseLoadedImage(img);
      if (isMountedRef.current) {
        setIsCapturing(false);
      }
    }
  };

  const buildCapturePayload = () => ({
    ...capturedPreview,
    gpsMode: capturedPreview?.gpsSource || 'MAP_LOCKED',
    exifAgeMinutes: 0,
    proximityMeters:
      capturedPreview?.gpsSource === 'LIVE_GPS' || capturedPreview?.gpsSource === 'CAMERA_EXIF'
        ? Math.min(25, capturedPreview?.accuracyMeters || 12)
        : 6,
  });

  const handleConfirmPhoto = () => {
    if (!capturedPreview) return;
    try {
      const payload = buildCapturePayload();
      if (
        payload.gpsSource === 'LIVE_GPS' ||
        payload.gpsSource === 'CAMERA_EXIF'
      ) {
        setLiveUserLocationRef.current?.({
          lat: payload.lat,
          lng: payload.lng,
          accuracyMeters: payload.accuracyMeters,
          streetName: payload.streetName,
          ward: payload.wardName,
          updatedAtMs: payload.capturedAtMs || Date.now(),
        });
      }
      onCaptureConfirm?.(payload);
      setCapturedPreview(null);
      onClose?.();
    } catch (err) {
      console.error('Confirm photo failed:', err);
      setCameraError('Could not attach captured photo. Please try again.');
    }
  };

  const handleConfirmAndShare = async () => {
    if (!capturedPreview) return;
    const payload = buildCapturePayload();
    if (
      payload.gpsSource === 'LIVE_GPS' ||
      payload.gpsSource === 'CAMERA_EXIF'
    ) {
      setLiveUserLocationRef.current?.({
        lat: payload.lat,
        lng: payload.lng,
        accuracyMeters: payload.accuracyMeters,
        streetName: payload.streetName,
        ward: payload.wardName,
        updatedAtMs: payload.capturedAtMs || Date.now(),
      });
    }
    setCapturedPreview(null);
    onClose?.();
    try {
      if (onCaptureAndShare) {
        await onCaptureAndShare(payload);
      } else {
        onCaptureConfirm?.(payload);
      }
    } catch (err) {
      console.error('Capture and share failed:', err);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/70 p-3"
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
            {cameraMode === 'LIVE_VIDEO' && !capturedPreview && (
              <button
                type="button"
                onClick={() => {
                  const nextFacing =
                    facingModeRef.current === 'environment' ? 'user' : 'environment';
                  facingModeRef.current = nextFacing;
                  setFacingMode(nextFacing);
                  setCameraError(null);
                  setCameraMode('INITIALIZING');
                  startCameraStream(nextFacing);
                }}
                title="Flip Front/Back Camera"
                aria-label="Flip Front or Back Camera"
                className="inline-flex items-center gap-1 rounded-full border border-[#DADCE0] bg-[#F8F9FA] px-2.5 py-1 text-[10px] font-medium text-[#3C4043] hover:bg-[#F1F3F4]"
              >
                <SwitchCamera className="h-3 w-3 text-[#1A73E8]" />
                <span>Flip</span>
              </button>
            )}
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

              <div className="space-y-1 rounded-xl border border-[#CEEAD6] bg-[#E6F4EA]/75 px-3 py-2 text-[11px] text-[#137333]">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold">
                    <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                    Live Geo-Watermark ({capturedPreview?.evidenceId || 'LIVE'})
                  </span>
                  <span className="font-mono-data text-[10px]">
                    {capturedPreview?.gpsSource === 'LIVE_GPS'
                      ? `LIVE GPS ±${capturedPreview?.accuracyMeters || 12}m`
                      : capturedPreview?.gpsSource === 'CAMERA_EXIF'
                        ? 'CAMERA EXIF GPS'
                        : 'PIN GPS'}
                  </span>
                </div>
                <div className="font-mono-data text-[10px] text-[#137333]">
                  {formatCoordsDisplay(capturedPreview?.lat, capturedPreview?.lng, 5)} ·{' '}
                  {capturedPreview?.streetName || 'Pinned Location'}
                </div>
              </div>

              <div className={`grid gap-2 ${onCaptureAndShare ? 'grid-cols-3' : 'grid-cols-2'}`}>
                <button
                  type="button"
                  onClick={() => {
                    setCapturedPreview(null);
                    if (!streamRef.current) {
                      retryLiveCamera();
                    }
                  }}
                  className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] bg-white px-3 py-2 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
                >
                  <RefreshCw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr('cam_retake', langMode)}</span>
                </button>
                <button
                  type="button"
                  onClick={handleConfirmPhoto}
                  className={`inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full px-3 py-2 text-xs font-semibold shadow-sm ${
                    onCaptureAndShare
                      ? 'border border-[#1A73E8] bg-[#E8F0FE] text-[#1967D2] hover:bg-[#D2E3FC]'
                      : 'bg-[#0A0A0A] text-white hover:bg-neutral-800'
                  }`}
                >
                  <Check className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{tr('cam_usePhoto', langMode)}</span>
                </button>
                {onCaptureAndShare && (
                  <button
                    type="button"
                    onClick={handleConfirmAndShare}
                    className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-3 py-2 text-xs font-semibold text-white shadow-sm hover:bg-[#1557B0]"
                  >
                    <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Submit &amp; Share</span>
                  </button>
                )}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="relative aspect-[16/11] w-full overflow-hidden rounded-xl border border-black/15 bg-[#0A0A0A]">
                {/* Always keep video mounted so videoRef.current is ready when getUserMedia resolves */}
                <video
                  ref={videoRef}
                  autoPlay
                  playsInline
                  muted
                  onLoadedMetadata={markVideoLiveIfReady}
                  onLoadedData={markVideoLiveIfReady}
                  onCanPlay={markVideoLiveIfReady}
                  onPlaying={markVideoLiveIfReady}
                  onResize={markVideoLiveIfReady}
                  className={`h-full w-full object-cover ${
                    facingMode === 'user' ? '-scale-x-100' : ''
                  } ${cameraMode === 'LIVE_VIDEO' ? 'opacity-100' : 'opacity-0'}`}
                />

                {cameraMode === 'INITIALIZING' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#0A0A0A] px-4 text-center text-xs text-white">
                    <Loader2 className="h-6 w-6 animate-spin text-[#60A5FA]" aria-hidden="true" />
                    <span className="font-medium">Opening live camera &amp; locking GPS...</span>
                  </div>
                )}

                {cameraMode === 'UNAVAILABLE' && (
                  <div className="absolute inset-0 flex flex-col items-center justify-center gap-2.5 bg-[#111827] px-4 text-center text-xs text-white">
                    <Camera className="h-7 w-7 text-[#93C5FD]" aria-hidden="true" />
                    <div className="max-w-xs text-[11px] leading-relaxed text-slate-200">
                      {cameraError || 'Use your mobile camera or choose a photo below.'}
                    </div>
                    <div className="flex flex-wrap items-center justify-center gap-2">
                      <label
                        htmlFor={`native-device-cam-${mode}`}
                        className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-1.5 text-xs font-semibold text-white hover:bg-[#1557B0]"
                      >
                        <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{tr('cam_nativeBtn', langMode)}</span>
                      </label>
                      <button
                        type="button"
                        onClick={retryLiveCamera}
                        className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-full border border-white/25 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/20"
                      >
                        <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Retry Camera</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Live GPS Status Pill */}
                <div className="absolute top-2.5 right-2.5 flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setGpsStatus('ACQUIRING');
                      requestGpsFix(7500);
                    }}
                    title="Refresh live GPS lock"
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
                        ? 'Locking Live GPS...'
                        : 'GPS Retry'}
                  </button>
                </div>

                {/* Live Telemetry HUD Pinned at Bottom */}
                <div className="font-mono-data absolute right-0 bottom-0 left-0 border-t border-white/15 bg-black/85 px-3 py-2 text-[10px] text-white">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="font-semibold text-[#93C5FD]">
                      {roleTagCanvas}
                    </span>
                    <span className="text-[#FDE68A]">{liveClockStr}</span>
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center justify-between gap-1">
                    <span className="inline-flex items-center gap-1 font-semibold text-white">
                      <MapPin className="h-3 w-3 shrink-0 text-[#10B981]" aria-hidden="true" />
                      {formatCoordsDisplay(liveGps.lat, liveGps.lng, 5)}{' '}
                      {liveGps.source === 'LIVE_GPS'
                        ? `(±${liveGps.accuracyMeters}m)`
                        : '(Pin GPS)'}
                    </span>
                    <span className="truncate text-slate-300">
                      {resolvedLocationMeta.wardNumber && resolvedLocationMeta.wardNumber !== 'LIVE'
                        ? `${resolvedLocationMeta.wardName} — W${resolvedLocationMeta.wardNumber}`
                        : resolvedLocationMeta.streetName}
                    </span>
                  </div>
                </div>
              </div>

              {cameraError && cameraMode !== 'UNAVAILABLE' && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-[#92400E]">
                  {cameraError}
                </div>
              )}

              {gpsStatusHint && liveGps.source !== 'LIVE_GPS' && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-[#92400E]">
                  {gpsStatusHint}
                </div>
              )}

              {/* Shutter + Native Device Camera & File Upload */}
              <div className="flex flex-col items-center gap-2 pt-1">
                {cameraMode === 'LIVE_VIDEO' && (
                  <>
                    <button
                      type="button"
                      disabled={isCapturing}
                      onClick={handleShutterCapture}
                      aria-label="Capture Geotagged Photo"
                      className="group flex h-16 w-16 items-center justify-center rounded-full border-4 border-[#0A0A0A] bg-white p-1 shadow-md transition-transform active:scale-95 disabled:opacity-60"
                    >
                      <span className="flex h-full w-full items-center justify-center rounded-full bg-[#DC2626] text-white transition-colors group-hover:bg-[#B91C1C]">
                        {isCapturing ? (
                          <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                        ) : (
                          <Camera className="h-5 w-5" aria-hidden="true" />
                        )}
                      </span>
                    </button>
                    <span className="text-center text-[11px] font-medium text-[#5F6368]">
                      {isCapturing
                        ? 'Locking live GPS & stamping photo...'
                        : tr('cam_shutterHint', langMode)}
                    </span>
                  </>
                )}

                <div className="grid w-full grid-cols-2 gap-2">
                  <label
                    htmlFor={`native-device-cam-${mode}`}
                    className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#1A73E8]/30 bg-[#E8F0FE] px-3 py-1.5 text-center text-xs font-semibold text-[#1967D2] hover:bg-[#D2E3FC]"
                  >
                    <Smartphone className="h-3.5 w-3.5 shrink-0 text-[#1A73E8]" aria-hidden="true" />
                    <span>{tr('cam_nativeBtn', langMode)}</span>
                  </label>
                  <label
                    htmlFor={`gallery-file-cam-${mode}`}
                    className="inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] bg-white px-3 py-1.5 text-center text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
                  >
                    <Upload className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
                    <span>{tr('drawer_uploadFile', langMode)}</span>
                  </label>
                </div>

                <input
                  id={`native-device-cam-${mode}`}
                  type="file"
                  accept="image/*"
                  capture="environment"
                  onChange={handleNativeCameraFile}
                  className="sr-only"
                />
                <input
                  id={`gallery-file-cam-${mode}`}
                  type="file"
                  accept="image/*"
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
