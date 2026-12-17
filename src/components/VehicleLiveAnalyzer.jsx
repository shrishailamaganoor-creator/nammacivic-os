import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Camera,
  CheckCircle2,
  Cpu,
  Gauge,
  MapPin,
  Navigation,
  PauseCircle,
  Play,
  Radio,
  Square,
  Upload,
  Volume2,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useCivicStore } from '../context/CivicStoreContext';
import { STREET_PRESETS } from '../data/bengaluruSeed';
import {
  burnGeoWatermarkOnCanvas,
  computeCanvasAverageHash,
  formatIstDateTime,
  generateEvidenceId,
  loadImageFromFile,
  releaseLoadedImage,
} from '../utils/imageFingerprint';
import {
  formatCoordsDisplay,
  isSecureOriginForDeviceSensors,
  resolveLiveLocationMeta,
  reverseGeocodeCoords,
} from '../utils/liveLocation';
import { distanceMeters, formatCategoryLabel } from '../utils/spatial';
import { getSafeDpr, safeId } from '../utils/mobileSafe';

const SAMPLE_INTERVAL_MS = 2500;
const MIN_MOVE_METERS = 15;
const DEDUP_RADIUS_METERS = 40;
const CONFIDENCE_THRESHOLD = 0.75;
const MAX_FRAME_DIM = 480;
const JPEG_QUALITY = 0.55;

function playConfirmationBeep(isNewPin = true) {
  try {
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(isNewPin ? 880 : 660, ctx.currentTime);
    if (isNewPin) {
      osc.frequency.setValueAtTime(1174, ctx.currentTime + 0.09);
    }
    gain.gain.setValueAtTime(0.08, ctx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + 0.24);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start();
    osc.stop(ctx.currentTime + 0.25);
    osc.onended = () => {
      ctx.close().catch(() => {});
    };
  } catch {
    // Web Audio API blocked or unavailable
  }
}

/**
 * Deterministic offline canvas clutter / color-variance detector fallback.
 * Computes spatial edge density and warm/dark/plastic color variance on a 48x48 grid.
 */
function runOfflineClutterDetector(canvas) {
  const sampleSize = 48;
  const probe = document.createElement('canvas');
  probe.width = sampleSize;
  probe.height = sampleSize;
  const pCtx = probe.getContext('2d');
  if (!pCtx) {
    probe.width = 0;
    probe.height = 0;
    return {
      detected: false,
      category: 'NONE',
      severity: 'LOW',
      description: 'Frame sampler unavailable.',
      confidence: 0,
    };
  }

  try {
    pCtx.drawImage(canvas, 0, 0, sampleSize, sampleSize);
    const { data } = pCtx.getImageData(0, 0, sampleSize, sampleSize);

    let lumSum = 0;
    let lumSqSum = 0;
    let edgeAccum = 0;
    let warmOrganicCount = 0;
    let brightPlasticCount = 0;
    let grayConcreteCount = 0;
    const totalPixels = sampleSize * sampleSize;
    const lums = new Float32Array(totalPixels);

    for (let i = 0; i < totalPixels; i += 1) {
      const idx = i * 4;
      const r = data[idx];
      const g = data[idx + 1];
      const b = data[idx + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      lums[i] = lum;
      lumSum += lum;
      lumSqSum += lum * lum;

      if (r > b + 20 && g > 70 && r < 220) warmOrganicCount += 1;
      if (Math.max(r, g, b) - Math.min(r, g, b) > 55 && lum > 110) {
        brightPlasticCount += 1;
      }
      if (Math.abs(r - g) < 16 && Math.abs(g - b) < 16 && lum > 105 && lum < 200) {
        grayConcreteCount += 1;
      }
    }

    for (let y = 1; y < sampleSize - 1; y += 1) {
      for (let x = 1; x < sampleSize - 1; x += 1) {
        const pos = y * sampleSize + x;
        const gx = Math.abs(lums[pos + 1] - lums[pos - 1]);
        const gy = Math.abs(lums[pos + sampleSize] - lums[pos - sampleSize]);
        edgeAccum += gx + gy;
      }
    }

    const meanLum = lumSum / totalPixels;
    const lumStd = Math.sqrt(Math.max(0, lumSqSum / totalPixels - meanLum * meanLum));
    const avgEdge = edgeAccum / ((sampleSize - 2) * (sampleSize - 2));
    const warmRatio = warmOrganicCount / totalPixels;
    const plasticRatio = brightPlasticCount / totalPixels;
    const rubbleRatio = grayConcreteCount / totalPixels;

    // Clutter score combines texture edge density + luminance variance + waste color mix
    const clutterScore =
      Math.min(1, avgEdge / 58) * 0.45 +
      Math.min(1, lumStd / 62) * 0.3 +
      Math.min(1, (warmRatio + plasticRatio) * 2.2) * 0.25;

    const detected = clutterScore >= 0.48;
    if (!detected) {
      return {
        detected: false,
        category: 'NONE',
        severity: 'LOW',
        description: 'Clean corridor — low clutter variance.',
        confidence: Number((1 - clutterScore * 0.5).toFixed(2)),
      };
    }

    let category = 'BLACKSPOT';
    if (rubbleRatio > 0.45 && plasticRatio < 0.08) {
      category = 'CONSTRUCTION_DEBRIS';
    } else if (plasticRatio > 0.18 && avgEdge > 42) {
      category = 'OVERFLOWING_BIN';
    }

    const severity =
      clutterScore >= 0.72 ? 'HIGH' : clutterScore >= 0.56 ? 'MEDIUM' : 'LOW';
    const confidence = Number(
      Math.min(0.94, Math.max(0.76, 0.55 + clutterScore * 0.42)).toFixed(2),
    );

    return {
      detected: true,
      category,
      severity,
      description: `Offline edge-clutter detection (${Math.round(clutterScore * 100)}% visual variance).`,
      confidence,
    };
  } finally {
    probe.width = 0;
    probe.height = 0;
  }
}

async function analyzeFrameWithGemini({ jpegDataUrl, apiKey, online }) {
  if (!online || !apiKey) return null;
  const match = jpegDataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
  const base64Data = match?.[2];
  if (!base64Data) return null;

  const controller = new AbortController();
  const timeoutId = window.setTimeout(() => controller.abort(), 9000);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const prompt = [
      'You are an automated BBMP municipal dashcam waste inspector analyzing a Bengaluru street frame.',
      'Return ONLY strict JSON matching:',
      '{ "detected": boolean, "category": "BLACKSPOT" | "OVERFLOWING_BIN" | "CONSTRUCTION_DEBRIS" | "NONE", "severity": "LOW" | "MEDIUM" | "HIGH", "description": string, "confidence": number }',
      'Set detected=true ONLY if visible roadside garbage piles, overflowing bins, or unpermitted construction rubble exist.',
      'confidence must be between 0.0 and 1.0.',
    ].join(' ');

    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType: 'image/jpeg',
                  data: base64Data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.15,
        },
      }),
    });

    if (!res.ok) return null;
    const json = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) return null;

    const cleaned = String(rawText)
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    const parsed = JSON.parse(cleaned);
    const validCategories = [
      'BLACKSPOT',
      'OVERFLOWING_BIN',
      'CONSTRUCTION_DEBRIS',
      'NONE',
    ];
    const validSeverities = ['LOW', 'MEDIUM', 'HIGH'];
    const confidence = Number(parsed?.confidence);

    if (typeof parsed?.detected !== 'boolean' || !Number.isFinite(confidence)) {
      return null;
    }

    return {
      detected: parsed.detected,
      category: validCategories.includes(parsed.category)
        ? parsed.category
        : parsed.detected
          ? 'BLACKSPOT'
          : 'NONE',
      severity: validSeverities.includes(parsed.severity)
        ? parsed.severity
        : 'MEDIUM',
      description: String(parsed.description || 'Roadside waste detected').slice(0, 160),
      confidence: Math.max(0, Math.min(1, Number(confidence.toFixed(2)))),
      engine: 'GEMINI_2_5_FLASH',
    };
  } catch {
    return null;
  } finally {
    window.clearTimeout(timeoutId);
  }
}

export default function VehicleLiveAnalyzer() {
  const {
    reports,
    wards,
    effectiveOnline,
    addReport,
    confirmExistingReport,
    setLiveUserLocation,
    setSelectedEntity,
    focusMap,
    setMobileView,
  } = useCivicStore();

  const videoRef = useRef(null);
  const streamRef = useRef(null);
  const canvasRef = useRef(null);
  const gpsWatchIdRef = useRef(null);
  const lastSampleGpsRef = useRef(null);
  const prevGpsFixRef = useRef(null);
  const isAnalyzingRef = useRef(false);
  const reportsRef = useRef(reports);
  useEffect(() => {
    reportsRef.current = reports;
  }, [reports]);

  const [isRunning, setIsRunning] = useState(false);
  const [cameraReady, setCameraReady] = useState(false);
  const [cameraError, setCameraError] = useState(null);
  const [gpsFix, setGpsFix] = useState(null);
  const [gpsError, setGpsError] = useState(null);
  const [speedKmh, setSpeedKmh] = useState(0);
  const [scanState, setScanState] = useState('IDLE'); // 'IDLE' | 'SCANNING' | 'PAUSED — VEHICLE STOPPED' | 'ANALYZING'
  const [tripNewPins, setTripNewPins] = useState(0);
  const [tripConfirmations, setTripConfirmations] = useState(0);
  const [lastResult, setLastResult] = useState(null);
  const [eventLog, setEventLog] = useState([]);
  const [soundEnabled, setSoundEnabled] = useState(true);

  const recentVehiclePins = useMemo(
    () =>
      reports
        .filter((r) => r.source === 'BBMP_VEHICLE_LIVE_AI')
        .slice(0, 6),
    [reports],
  );

  const stopCameraAndGps = useCallback(() => {
    try {
      if (streamRef.current) {
        streamRef.current.getTracks().forEach((track) => track.stop());
        streamRef.current = null;
      }
    } catch {
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    try {
      if (
        gpsWatchIdRef.current !== null &&
        typeof navigator !== 'undefined' &&
        navigator.geolocation?.clearWatch
      ) {
        navigator.geolocation.clearWatch(gpsWatchIdRef.current);
        gpsWatchIdRef.current = null;
      }
    } catch {
      gpsWatchIdRef.current = null;
    }
    if (canvasRef.current) {
      canvasRef.current.width = 0;
      canvasRef.current.height = 0;
    }
    setCameraReady(false);
    setIsRunning(false);
    setScanState('IDLE');
  }, []);

  useEffect(() => {
    return () => {
      stopCameraAndGps();
    };
  }, [stopCameraAndGps]);

  const startAnalyzer = useCallback(async () => {
    setCameraError(null);
    setGpsError(null);

    if (!isSecureOriginForDeviceSensors()) {
      setCameraError('Camera requires HTTPS or localhost — use Upload Photo below.');
    } else if (typeof navigator !== 'undefined' && navigator?.mediaDevices?.getUserMedia) {
      try {
        let stream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: { facingMode: 'environment' },
            audio: false,
          });
        } catch {
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          await videoRef.current.play?.().catch(() => {});
        }
        setCameraReady(true);
      } catch (err) {
        setCameraError(
          err?.name === 'SecurityError'
            ? 'Camera requires HTTPS or localhost — use Upload Photo below.'
            : err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError'
              ? 'Camera permission denied — use Upload Photo below.'
              : err?.name === 'NotFoundError' || err?.name === 'DevicesNotFoundError'
                ? 'No camera device found — use Upload Photo below.'
                : 'No live camera detected — use Upload Photo below.',
        );
      }
    } else {
      setCameraError('Camera requires HTTPS or localhost — use Upload Photo below.');
    }

    if (
      typeof navigator !== 'undefined' &&
      navigator?.geolocation?.watchPosition &&
      isSecureOriginForDeviceSensors()
    ) {
      try {
        gpsWatchIdRef.current = navigator.geolocation.watchPosition(
          (pos) => {
            const lat = Number(pos.coords.latitude.toFixed(6));
            const lng = Number(pos.coords.longitude.toFixed(6));
            const accuracy = Math.round(pos.coords.accuracy || 12);
            const nowMs = Date.now();

            let computedKmh = 0;
            if (typeof pos.coords.speed === 'number' && Number.isFinite(pos.coords.speed)) {
              computedKmh = Math.max(0, Math.round(pos.coords.speed * 3.6));
            } else if (prevGpsFixRef.current) {
              const distM = distanceMeters(
                prevGpsFixRef.current.lat,
                prevGpsFixRef.current.lng,
                lat,
                lng,
              );
              const dtSec = Math.max(0.5, (nowMs - prevGpsFixRef.current.ts) / 1000);
              computedKmh = Math.round((distM / dtSec) * 3.6);
            }

            prevGpsFixRef.current = { lat, lng, ts: nowMs };
            setSpeedKmh(computedKmh);

            const fix = {
              lat,
              lng,
              accuracyMeters: accuracy,
              source: 'LIVE_GPS',
              updatedAtMs: nowMs,
            };
            setGpsFix(fix);
            setGpsError(null);
            setLiveUserLocation(fix);
          },
          (err) => {
            setGpsError(
              err?.code === 1
                ? 'GPS permission denied — using Bengaluru fallback on Force Scan.'
                : 'Waiting for GPS satellite lock...',
            );
          },
          { enableHighAccuracy: true, maximumAge: 3000, timeout: 10000 },
        );
      } catch {
        setGpsError('Geolocation unavailable on this device.');
      }
    } else {
      setGpsError('GPS requires HTTPS or localhost — using Bengaluru fallback.');
    }

    setIsRunning(true);
    setScanState('SCANNING');
  }, [setLiveUserLocation]);

  const executeFrameScan = useCallback(
    async (sourceElement, { forced = false } = {}) => {
      if (isAnalyzingRef.current || !sourceElement) return;

      const sw = sourceElement.videoWidth || sourceElement.width || 0;
      const sh = sourceElement.videoHeight || sourceElement.height || 0;
      if (sw === 0 || sh === 0) return;

      const activeGps = gpsFix || {
        lat: 12.9856,
        lng: 77.7289,
        accuracyMeters: 20,
        source: gpsFix ? 'LIVE_GPS' : 'MAP_FALLBACK',
      };

      // Motion-aware distance gate (>= 15 meters since last scan unless forced)
      if (!forced && lastSampleGpsRef.current) {
        const movedM = distanceMeters(
          lastSampleGpsRef.current.lat,
          lastSampleGpsRef.current.lng,
          activeGps.lat,
          activeGps.lng,
        );
        if (movedM < MIN_MOVE_METERS) {
          setScanState('PAUSED — VEHICLE STOPPED');
          return;
        }
      }

      isAnalyzingRef.current = true;
      setScanState('ANALYZING');

      try {
        const _dprCap = getSafeDpr(1.5);
        const targetCap = Math.round(MAX_FRAME_DIM * (_dprCap >= 1 ? 1 : 1));
        const scale = Math.min(1, targetCap / Math.max(sw, sh));
        const outW = Math.max(160, Math.round(sw * scale));
        const outH = Math.max(120, Math.round(sh * scale));

        if (!canvasRef.current) {
          canvasRef.current = document.createElement('canvas');
        }
        const canvas = canvasRef.current;
        canvas.width = outW;
        canvas.height = outH;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        ctx.drawImage(sourceElement, 0, 0, outW, outH);
        const compressedJpeg = canvas.toDataURL('image/jpeg', JPEG_QUALITY);

        const apiKey = import.meta.env.VITE_GEMINI_API_KEY || '';
        const geminiResult = await analyzeFrameWithGemini({
          jpegDataUrl: compressedJpeg,
          apiKey,
          online: effectiveOnline,
        });

        const detection = geminiResult || {
          ...runOfflineClutterDetector(canvas),
          engine: 'OFFLINE_EDGE_VISION',
        };

        lastSampleGpsRef.current = { lat: activeGps.lat, lng: activeGps.lng };
        setLastResult({
          ...detection,
          scannedAt: formatIstDateTime(new Date()),
        });

        if (detection.detected && detection.confidence >= CONFIDENCE_THRESHOLD) {
          // 40m spatial deduplication check against existing OPEN reports
          const openReports = reportsRef.current.filter((r) => r.status === 'OPEN');
          let nearestOpen = null;
          let nearestDist = Infinity;

          for (const rep of openReports) {
            const d = distanceMeters(activeGps.lat, activeGps.lng, rep.lat, rep.lng);
            if (d <= DEDUP_RADIUS_METERS && d < nearestDist) {
              nearestDist = d;
              nearestOpen = rep;
            }
          }

          if (nearestOpen) {
            const updated = confirmExistingReport(nearestOpen.id);
            setTripConfirmations((c) => c + 1);
            if (soundEnabled) playConfirmationBeep(false);
            setEventLog((prev) => [
              {
                id: safeId('conf'),
                kind: 'CONFIRMED',
                label: `Confirmed Existing Spot #${nearestOpen.id} (${Math.round(nearestDist)}m away · ${updated?.confirmations || 2}x)`,
                time: formatIstDateTime(new Date()),
              },
              ...prev.slice(0, 14),
            ]);
          } else {
            const geocodeResult = await reverseGeocodeCoords(
              activeGps.lat,
              activeGps.lng,
              1500,
            ).catch(() => null);
            const locMeta = resolveLiveLocationMeta({
              lat: activeGps.lat,
              lng: activeGps.lng,
              wards,
              streetPresets: STREET_PRESETS,
              geocodeResult,
            });

            // Burn GPS + IST timestamp watermark onto the <=640px canvas before saving
            burnGeoWatermarkOnCanvas(ctx, outW, outH, {
              lat: activeGps.lat,
              lng: activeGps.lng,
              accuracyMeters: activeGps.accuracyMeters,
              gpsSource: activeGps.source,
              wardName: locMeta.ward,
              wardNumber: locMeta.wardNumber,
              streetName: locMeta.streetName,
              timestampStr: formatIstDateTime(new Date()),
              roleTag: 'BBMP LIVE VEHICLE AI',
              evidenceId: generateEvidenceId(locMeta.wardNumber),
            });

            const watermarkedJpeg = canvas.toDataURL('image/jpeg', JPEG_QUALITY);
            const imageHash = computeCanvasAverageHash(canvas);

            const created = addReport({
              lat: activeGps.lat,
              lng: activeGps.lng,
              address: locMeta.streetName,
              ward: locMeta.ward,
              wardNumber: locMeta.wardNumber,
              category: detection.category,
              severity: detection.severity,
              description: detection.description,
              confidence: detection.confidence,
              photoUrl: watermarkedJpeg,
              imageHash,
              status: 'OPEN',
              source: 'BBMP_VEHICLE_LIVE_AI',
              gpsSource: activeGps.source,
              accuracyMeters: activeGps.accuracyMeters,
            });

            setTripNewPins((n) => n + 1);
            if (soundEnabled) playConfirmationBeep(true);
            setSelectedEntity({ type: 'report', id: created.id });
            focusMap([created.lat, created.lng], 16);
            setEventLog((prev) => [
              {
                id: created.id,
                kind: 'NEW_PIN',
                label: `Pinned #${created.id} · ${formatCategoryLabel(created.category)} (${created.severity}) at ${locMeta.streetName}`,
                time: formatIstDateTime(new Date()),
              },
              ...prev.slice(0, 14),
            ]);
          }
        }
      } finally {
        isAnalyzingRef.current = false;
        setScanState((prev) =>
          prev === 'ANALYZING' ? 'SCANNING' : prev,
        );
      }
    },
    [
      gpsFix,
      effectiveOnline,
      wards,
      soundEnabled,
      confirmExistingReport,
      addReport,
      setSelectedEntity,
      focusMap,
    ],
  );

  // Motion-aware 2500ms frame sampling interval
  useEffect(() => {
    if (!isRunning || !cameraReady) return undefined;

    const timer = window.setInterval(() => {
      if (videoRef.current) {
        executeFrameScan(videoRef.current, { forced: false });
      }
    }, SAMPLE_INTERVAL_MS);

    return () => window.clearInterval(timer);
  }, [isRunning, cameraReady, executeFrameScan]);

  const handleForceScan = () => {
    if (videoRef.current && videoRef.current.videoWidth > 0) {
      executeFrameScan(videoRef.current, { forced: true });
    }
  };

  const handleTestFrameUpload = async (event) => {
    const file = event.target?.files?.[0];
    if (event.target) event.target.value = '';
    if (!file) return;
    let img = null;
    try {
      img = await loadImageFromFile(file);
      await executeFrameScan(img, { forced: true });
    } catch {
      setCameraError('Could not load uploaded test frame.');
    } finally {
      releaseLoadedImage(img);
    }
  };

  return (
    <div className="min-h-[100dvh] space-y-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[#E8EAED] pb-3">
        <div>
          <h1 className="text-base font-semibold text-[#202124]">
            Vehicle Live AI Dashcam
          </h1>
          <div className="font-mono-data text-[11px] text-[#5F6368]">
            480px JPEG · 2.5s / ≥15m · 40m Dedup
          </div>
        </div>
        <button
          type="button"
          onClick={() => setSoundEnabled((s) => !s)}
          aria-pressed={soundEnabled}
          title="Toggle audio confirmation beep"
          className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-[11px] font-medium ${
            soundEnabled
              ? 'bg-[#E8F0FE] text-[#1967D2]'
              : 'bg-[#F1F3F4] text-[#5F6368]'
          }`}
        >
          <Volume2 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{soundEnabled ? 'Beep ON' : 'Muted'}</span>
        </button>
      </div>

      {/* High-Contrast Dashboard HUD */}
      <div className="rounded-2xl bg-[#0F172A] p-3 text-white shadow-md">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 pb-2.5">
          <div className="inline-flex items-center gap-1.5">
            {scanState === 'SCANNING' || scanState === 'ANALYZING' ? (
              <Radio className="h-3.5 w-3.5 animate-pulse text-emerald-400" aria-hidden="true" />
            ) : (
              <PauseCircle className="h-3.5 w-3.5 text-amber-400" aria-hidden="true" />
            )}
            <span className="font-mono-data text-[11px] font-bold tracking-wide text-emerald-300">
              {scanState}
            </span>
          </div>
          <span className="font-mono-data inline-flex items-center gap-1 rounded-full bg-white/10 px-2 py-0.5 text-[10px] text-slate-200">
            {effectiveOnline && import.meta.env.VITE_GEMINI_API_KEY ? (
              <>
                <Cpu className="h-3 w-3 text-[#60A5FA]" aria-hidden="true" />
                GEMINI 2.5 FLASH
              </>
            ) : (
              <>
                <WifiOff className="h-3 w-3 text-amber-300" aria-hidden="true" />
                EDGE FALLBACK
              </>
            )}
          </span>
        </div>

        {/* Live Video Feed */}
        <div className="relative mt-2.5 aspect-video w-full overflow-hidden rounded-xl bg-black">
          <video
            ref={videoRef}
            autoPlay
            playsInline
            muted
            className="h-full w-full object-cover"
          />
          {!cameraReady && (
            <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 p-4 text-center">
              <Camera className="h-7 w-7 text-slate-400" aria-hidden="true" />
              <div className="text-xs font-medium text-slate-300">
                {cameraError || 'Tap Start Vehicle Dashcam to open rear camera'}
              </div>
            </div>
          )}

          {/* HUD Overlay Badges */}
          <div className="font-mono-data pointer-events-none absolute top-2 left-2 rounded-lg bg-black/75 px-2 py-1 text-[10px] text-white backdrop-blur-xs">
            {gpsFix
              ? `${formatCoordsDisplay(gpsFix.lat, gpsFix.lng, 4)} (±${gpsFix.accuracyMeters}m)`
              : 'GPS: Waiting for fix'}
          </div>
          <div className="font-mono-data pointer-events-none absolute top-2 right-2 flex items-center gap-1 rounded-lg bg-black/75 px-2 py-1 text-[10px] font-bold text-emerald-300 backdrop-blur-xs">
            <Gauge className="h-3 w-3" aria-hidden="true" />
            <span>{speedKmh} km/h</span>
          </div>
        </div>

        {/* Scannable Trip Telemetry Counters */}
        <div className="mt-2.5 grid grid-cols-3 gap-2 text-center">
          <div className="rounded-xl bg-white/10 px-2 py-1.5">
            <div className="font-mono-data text-[9px] text-slate-300">NEW PINS</div>
            <div className="font-mono-data text-base font-bold text-emerald-400">
              {tripNewPins}
            </div>
          </div>
          <div className="rounded-xl bg-white/10 px-2 py-1.5">
            <div className="font-mono-data text-[9px] text-slate-300">CONFIRMED</div>
            <div className="font-mono-data text-base font-bold text-[#60A5FA]">
              {tripConfirmations}
            </div>
          </div>
          <div className="rounded-xl bg-white/10 px-2 py-1.5">
            <div className="font-mono-data text-[9px] text-slate-300">SPEED</div>
            <div className="font-mono-data text-base font-bold text-white">
              {speedKmh} <span className="text-[10px] font-normal">km/h</span>
            </div>
          </div>
        </div>

        {gpsError && (
          <div className="mt-2 rounded-lg bg-amber-500/20 px-2.5 py-1.5 text-[11px] text-amber-200">
            {gpsError}
          </div>
        )}

        {/* Controls */}
        <div className="mt-3 grid grid-cols-2 gap-2">
          {!isRunning ? (
            <button
              type="button"
              onClick={startAnalyzer}
              className="col-span-2 inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-[#188038] px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Start Vehicle Dashcam</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                onClick={handleForceScan}
                disabled={!cameraReady}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1557B0] disabled:opacity-50"
              >
                <Zap className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Force Scan Now</span>
              </button>
              <button
                type="button"
                onClick={stopCameraAndGps}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-rose-600 px-3 py-2 text-xs font-semibold text-white hover:bg-rose-700"
              >
                <Square className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Stop Stream</span>
              </button>
            </>
          )}

          <label
            htmlFor="vehicle-ai-test-frame"
            className="col-span-2 inline-flex min-h-[38px] cursor-pointer items-center justify-center gap-1.5 rounded-full border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-medium text-white hover:bg-white/15"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Upload Photo (Stationary / HTTP Test)</span>
          </label>
          <input
            id="vehicle-ai-test-frame"
            type="file"
            accept="image/*"
            onChange={handleTestFrameUpload}
            className="sr-only"
          />
        </div>
      </div>

      {/* Latest Detection Result */}
      {lastResult && (
        <div
          className={`rounded-xl border p-3 text-xs ${
            lastResult.detected
              ? 'border-rose-200 bg-rose-50 text-[#202124]'
              : 'border-emerald-200 bg-emerald-50 text-[#202124]'
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              {lastResult.detected ? (
                <AlertTriangle className="h-4 w-4 text-[#D93025]" aria-hidden="true" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-[#188038]" aria-hidden="true" />
              )}
              {lastResult.detected
                ? `${formatCategoryLabel(lastResult.category)} · ${lastResult.severity}`
                : 'Clear Street Frame'}
            </span>
            <span className="font-mono-data text-[10px] font-semibold">
              {Math.round(lastResult.confidence * 100)}% conf · {lastResult.engine}
            </span>
          </div>
          <div className="mt-1 text-[11px] text-[#3C4043]">{lastResult.description}</div>
        </div>
      )}

      {/* Live Trip Event Log */}
      {eventLog.length > 0 && (
        <section className="space-y-1.5 rounded-xl border border-[#E8EAED] bg-white p-3">
          <div className="flex items-center justify-between text-xs font-semibold text-[#202124]">
            <span className="inline-flex items-center gap-1.5">
              <Activity className="h-3.5 w-3.5 text-[#1A73E8]" aria-hidden="true" />
              Live Detection Feed
            </span>
            <span className="font-mono-data text-[10px] text-[#70757A]">
              {eventLog.length} events
            </span>
          </div>
          <div className="divide-y divide-[#E8EAED]">
            {eventLog.map((ev) => (
              <div key={ev.id} className="py-1.5 text-[11px]">
                <div className="font-medium text-[#202124]">{ev.label}</div>
                <div className="font-mono-data text-[10px] text-[#70757A]">{ev.time}</div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Pinned Vehicle AI Reports on Map */}
      {recentVehiclePins.length > 0 && (
        <section className="space-y-2 rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-3">
          <div className="flex items-center justify-between text-xs font-semibold text-[#202124]">
            <span className="inline-flex items-center gap-1.5">
              <Navigation className="h-3.5 w-3.5 text-[#188038]" aria-hidden="true" />
              Recent Vehicle AI Map Pins ({recentVehiclePins.length})
            </span>
          </div>
          <div className="space-y-1.5">
            {recentVehiclePins.map((rep) => (
              <button
                key={rep.id}
                type="button"
                onClick={() => {
                  setSelectedEntity({ type: 'report', id: rep.id });
                  focusMap([rep.lat, rep.lng], 17);
                  setMobileView('MAP');
                }}
                className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#E8EAED] bg-white p-2 text-left text-xs hover:bg-[#F1F3F4]"
              >
                <div className="min-w-0">
                  <div className="truncate font-medium text-[#202124]">
                    {rep.address}
                  </div>
                  <div className="font-mono-data text-[10px] text-[#5F6368]">
                    {formatCategoryLabel(rep.category)} · {rep.severity} · {rep.confirmations}x
                  </div>
                </div>
                <MapPin className="h-4 w-4 shrink-0 text-[#1A73E8]" aria-hidden="true" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
