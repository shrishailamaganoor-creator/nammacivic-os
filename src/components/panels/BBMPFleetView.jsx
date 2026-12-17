import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  Clock,
  Database,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  RefreshCw,
  Truck,
  Video,
} from 'lucide-react';
import { useCivicStore } from '../../context/CivicStoreContext';
import {
  createWatermarkedCaptureFromSource,
  extractExifGpsFromFile,
  loadImageFromFile,
  releaseLoadedImage,
} from '../../utils/imageFingerprint';
import {
  formatCoordsDisplay,
  isSecureOriginForDeviceSensors,
  requestLiveGpsFix,
} from '../../utils/liveLocation';
import {
  distanceMeters,
  estimateEtaMinutes,
  findNearestOpenReport,
  formatCategoryLabel,
  formatDistanceCompact,
  formatIstTime,
  matchesSearchAndBounds,
} from '../../utils/spatial';
import GeoCameraModal from '../GeoCameraModal';

const DEFAULT_FALLBACK_GPS = {
  lat: 12.9716,
  lng: 77.6412,
  accuracyMeters: 50,
  source: 'FALLBACK',
};

export default function BBMPFleetView() {
  const {
    reports,
    telemetrySummary,
    liveUserLocation,
    setLiveUserLocation,
    setWorkerTargetRoute,
    resolveReport,
    markReportInProgress,
    setActiveRole,
    setSelectedEntity,
    focusMap,
    setMobileView,
    searchQuery,
    filterByMapBounds,
    mapViewportBounds,
    loadSampleFieldData,
  } = useCivicStore();

  const [workerGps, setWorkerGps] = useState(
    liveUserLocation || DEFAULT_FALLBACK_GPS,
  );
  const canWatchGps =
    typeof navigator !== 'undefined' &&
    Boolean(navigator?.geolocation?.watchPosition) &&
    isSecureOriginForDeviceSensors();

  const [gpsStatus, setGpsStatus] = useState(() =>
    liveUserLocation?.source === 'LIVE_GPS'
      ? 'LOCKED'
      : canWatchGps
        ? 'LOCATING'
        : 'FALLBACK',
  );
  const [resolvingReportId, setResolvingReportId] = useState(null);
  const [cameraReport, setCameraReport] = useState(null);
  const [banner, setBanner] = useState(null);
  const fileInputRef = useRef(null);
  const uploadTargetIdRef = useRef(null);

  // Continuous worker GPS watchPosition with clean teardown on unmount
  useEffect(() => {
    if (!canWatchGps) {
      return undefined;
    }

    let watchId = null;
    try {
      watchId = navigator.geolocation.watchPosition(
        (pos) => {
          const fix = {
            lat: Number(pos.coords.latitude.toFixed(6)),
            lng: Number(pos.coords.longitude.toFixed(6)),
            accuracyMeters: Math.round(pos.coords.accuracy || 15),
            source: 'LIVE_GPS',
            updatedAtMs: Date.now(),
          };
          setWorkerGps(fix);
          setGpsStatus('LOCKED');
          setLiveUserLocation(fix);
        },
        () => {
          setGpsStatus((prev) => (prev === 'LOCKED' ? 'LOCKED' : 'FALLBACK'));
        },
        { enableHighAccuracy: true, maximumAge: 4000, timeout: 10000 },
      );
    } catch {
      return undefined;
    }

    return () => {
      try {
        if (watchId !== null && navigator.geolocation?.clearWatch) {
          navigator.geolocation.clearWatch(watchId);
        }
      } catch {
        // Ignore clearWatch errors
      }
    };
  }, [canWatchGps, setLiveUserLocation]);

  const handleRefreshGps = async () => {
    setGpsStatus('LOCATING');
    const fix = await requestLiveGpsFix();
    if (fix?.ok) {
      setWorkerGps(fix);
      setGpsStatus('LOCKED');
      setLiveUserLocation(fix);
      focusMap([fix.lat, fix.lng], 15);
    } else {
      setGpsStatus('FALLBACK');
    }
  };

  // Auto-lock nearest unresolved (OPEN) garbage report via @turf/turf
  const nearestTarget = useMemo(
    () => findNearestOpenReport(workerGps.lat, workerGps.lng, reports),
    [workerGps.lat, workerGps.lng, reports],
  );

  // Publish live polyline route from worker GPS to nearest target onto CivicMap
  useEffect(() => {
    if (!nearestTarget?.report) {
      setWorkerTargetRoute(null);
      return;
    }
    const target = nearestTarget.report;
    setWorkerTargetRoute({
      from: [workerGps.lat, workerGps.lng],
      to: [Number(target.lat), Number(target.lng)],
      reportId: target.id,
      distanceLabel: nearestTarget.distanceLabel,
      etaMinutes: nearestTarget.etaMinutes,
    });
  }, [nearestTarget, workerGps.lat, workerGps.lng, setWorkerTargetRoute]);

  useEffect(() => {
    return () => setWorkerTargetRoute(null);
  }, [setWorkerTargetRoute]);

  const sortedActiveQueue = useMemo(() => {
    return reports
      .filter(
        (r) =>
          (r.status === 'OPEN' || r.status === 'IN_PROGRESS') &&
          matchesSearchAndBounds({
            textParts: [r.id, r.address, r.ward, formatCategoryLabel(r.category)],
            lat: r.lat,
            lng: r.lng,
            searchQuery,
            filterByMapBounds,
            mapViewportBounds,
          }),
      )
      .map((r) => {
        const distM = distanceMeters(workerGps.lat, workerGps.lng, r.lat, r.lng);
        return {
          ...r,
          distM,
          distLabel: formatDistanceCompact(distM),
          etaMin: estimateEtaMinutes(distM),
        };
      })
      .sort((a, b) => a.distM - b.distM);
  }, [reports, workerGps.lat, workerGps.lng, searchQuery, filterByMapBounds, mapViewportBounds]);

  const triggerAfterUpload = (reportId) => {
    uploadTargetIdRef.current = reportId;
    fileInputRef.current?.click();
  };

  const handleAfterFileChange = async (event) => {
    const file = event.target?.files?.[0];
    if (event.target) event.target.value = '';
    const targetId = uploadTargetIdRef.current;
    if (!file || !targetId) return;

    const targetReport = reports.find((r) => r.id === targetId);
    if (!targetReport) return;

    setResolvingReportId(targetId);
    let img = null;
    try {
      const [loadedImg, exifGps] = await Promise.all([
        loadImageFromFile(file),
        extractExifGpsFromFile(file).catch(() => null),
      ]);
      img = loadedImg;
      const gpsSnap =
        workerGps.source === 'LIVE_GPS'
          ? workerGps
          : exifGps?.ok
            ? exifGps
            : {
                lat: targetReport.lat,
                lng: targetReport.lng,
                accuracyMeters: null,
                source: 'MAP_LOCKED',
              };

      const watermarked = createWatermarkedCaptureFromSource(img, {
        sourceWidth: img.width || 640,
        sourceHeight: img.height || 480,
        gpsSnapshot: gpsSnap,
        wardName: targetReport.ward,
        wardNumber: targetReport.wardNumber,
        streetName: targetReport.address,
        roleTag: 'BBMP VERIFIED CLEAN PROOF',
        labelPrefix: 'after',
      });

      resolveReport(targetId, {
        afterPhoto: watermarked.photoUrl,
        verificationMeta: {
          afterGpsLat: watermarked.lat,
          afterGpsLng: watermarked.lng,
          afterGpsMode: watermarked.gpsSource,
          integrityBadge: 'BBMP Field Clearance Verified (<=480px Geo-Proof)',
        },
      });
      setBanner(`Cleared #${targetId} — metrics & map updated live.`);
    } catch {
      setBanner(`Could not process After photo for #${targetId}.`);
    } finally {
      releaseLoadedImage(img);
      setResolvingReportId(null);
      uploadTargetIdRef.current = null;
    }
  };

  const googleMapsHref = nearestTarget?.report
    ? `https://www.google.com/maps/dir/?api=1&origin=${encodeURIComponent(
        `${workerGps.lat},${workerGps.lng}`,
      )}&destination=${encodeURIComponent(
        `${nearestTarget.report.lat},${nearestTarget.report.lng}`,
      )}&travelmode=driving`
    : '#';

  return (
    <div className="space-y-3">
      {/* Hidden <=1024px After Photo File Input */}
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        capture="environment"
        onChange={handleAfterFileChange}
        className="sr-only"
      />

      {/* Executive Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[#E8EAED] pb-3">
        <div>
          <h1 className="text-base font-semibold text-[#202124]">
            BBMP Fleet &amp; Field Navigation
          </h1>
          <div className="font-mono-data text-[11px] text-[#5F6368]">
            {gpsStatus === 'LOCKED'
              ? `GPS LOCKED · ±${workerGps.accuracyMeters}m`
              : gpsStatus === 'LOCATING'
                ? 'ACQUIRING GPS...'
                : 'GPS FALLBACK ACTIVE'}
          </div>
        </div>
        <button
          type="button"
          onClick={handleRefreshGps}
          className="inline-flex items-center gap-1 rounded-full border border-[#DADCE0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#1A73E8] hover:bg-[#F8F9FA]"
        >
          <LocateFixed className="h-3.5 w-3.5" aria-hidden="true" />
          <span>GPS</span>
        </button>
      </div>

      {/* Scannable Fleet Metric Strip */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2">
          <div className="font-mono-data text-[9px] font-semibold text-[#5F6368]">
            OPEN SPOTS
          </div>
          <div className="font-mono-data text-sm font-bold text-[#D93025]">
            {telemetrySummary.openReports}
          </div>
        </div>
        <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2">
          <div className="font-mono-data text-[9px] font-semibold text-[#5F6368]">
            VEHICLES REQ
          </div>
          <div className="font-mono-data text-sm font-bold text-[#1A73E8]">
            {telemetrySummary.vehiclesRequired}
          </div>
        </div>
        <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2">
          <div className="font-mono-data text-[9px] font-semibold text-[#5F6368]">
            CLEARED
          </div>
          <div className="font-mono-data text-sm font-bold text-[#188038]">
            {telemetrySummary.resolvedReports}
          </div>
        </div>
      </div>

      {/* Unified Vehicle Live AI Launcher */}
      <button
        type="button"
        onClick={() => setActiveRole('VEHICLE_CAM')}
        className="flex w-full items-center justify-between gap-2 rounded-xl bg-[#0F172A] px-3.5 py-2.5 text-left text-xs font-semibold text-white shadow-xs hover:bg-slate-800"
      >
        <span className="inline-flex items-center gap-2">
          <Video className="h-4 w-4 text-emerald-400" aria-hidden="true" />
          <span>Open Gemini Live Vehicle AI Dashcam</span>
        </span>
        <span className="font-mono-data rounded-full bg-emerald-500/20 px-2 py-0.5 text-[10px] text-emerald-300">
          LIVE CAM
        </span>
      </button>

      {banner && (
        <div className="rounded-xl border border-emerald-200 bg-[#E6F4EA] px-3 py-2 text-xs font-medium text-[#188038]">
          {banner}
        </div>
      )}

      {/* Empty State */}
      {reports.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-[#DADCE0] bg-[#F8F9FA] p-5 text-center">
          <Truck className="mx-auto h-7 w-7 text-[#5F6368]" aria-hidden="true" />
          <div className="text-sm font-semibold text-[#202124]">
            No Field Reports Logged
          </div>
          <div className="text-xs text-[#5F6368]">
            Start the Vehicle Live AI Dashcam or load sample field telemetry.
          </div>
          <button
            type="button"
            onClick={loadSampleFieldData}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1557B0]"
          >
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Load Sample Bengaluru Field Data</span>
          </button>
        </div>
      ) : (
        <>
          {/* Auto-Locked Nearest Unresolved Garbage Target */}
          {nearestTarget?.report ? (
            <section className="space-y-2.5 rounded-2xl border-2 border-[#1A73E8] bg-[#F8FAFF] p-3.5 shadow-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-data inline-flex items-center gap-1 rounded-full bg-[#1A73E8] px-2.5 py-0.5 text-[10px] font-bold text-white">
                  <Navigation className="h-3 w-3" aria-hidden="true" />
                  NEAREST LOCKED TARGET
                </span>
                <span className="font-mono-data text-xs font-bold text-[#D93025]">
                  {nearestTarget.distanceLabel} · {nearestTarget.etaMinutes} min ETA
                </span>
              </div>

              <div>
                <div className="text-sm font-bold text-[#202124]">
                  {nearestTarget.report.address}
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-[11px] text-[#5F6368]">
                  <span className="font-semibold text-[#202124]">
                    {formatCategoryLabel(nearestTarget.report.category)}
                  </span>
                  <span>·</span>
                  <span>Ward {nearestTarget.report.wardNumber} ({nearestTarget.report.ward})</span>
                  <span>·</span>
                  <span className="font-mono-data font-semibold text-[#D93025]">
                    {nearestTarget.report.severity}
                  </span>
                </div>
                <div className="font-mono-data mt-0.5 text-[10px] text-[#5F6368]">
                  Worker: {formatCoordsDisplay(workerGps.lat, workerGps.lng, 4)} → Target:{' '}
                  {formatCoordsDisplay(nearestTarget.report.lat, nearestTarget.report.lng, 4)}
                </div>
              </div>

              {nearestTarget.report.photoUrl && (
                <div className="overflow-hidden rounded-xl border border-[#DADCE0] bg-white">
                  <img
                    src={nearestTarget.report.photoUrl}
                    alt={`Target evidence at ${nearestTarget.report.address}`}
                    className="h-36 w-full object-cover"
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <a
                  href={googleMapsHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1557B0]"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Open Google Maps Navigation</span>
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEntity({ type: 'report', id: nearestTarget.report.id });
                    focusMap([nearestTarget.report.lat, nearestTarget.report.lng], 16);
                    setMobileView('MAP');
                  }}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] bg-white px-3 py-2 text-xs font-semibold text-[#202124] hover:bg-[#F8F9FA]"
                >
                  <MapPin className="h-3.5 w-3.5 text-[#1A73E8]" aria-hidden="true" />
                  <span>View Live Route on Map</span>
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  disabled={resolvingReportId === nearestTarget.report.id}
                  onClick={() => triggerAfterUpload(nearestTarget.report.id)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full bg-[#188038] px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {resolvingReportId === nearestTarget.report.id
                      ? 'Saving...'
                      : 'Mark Cleared (Upload After Photo)'}
                  </span>
                </button>
                <button
                  type="button"
                  onClick={() => setCameraReport(nearestTarget.report)}
                  className="inline-flex min-h-[42px] items-center justify-center gap-1.5 rounded-full border border-emerald-600 bg-emerald-50 px-3 py-2 text-xs font-semibold text-[#188038] hover:bg-emerald-100"
                >
                  <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Live Camera Clear</span>
                </button>
              </div>
            </section>
          ) : (
            <div className="rounded-xl border border-emerald-200 bg-[#E6F4EA] p-4 text-center text-xs font-semibold text-[#188038]">
              All open reports resolved. Zero active blackspots pending dispatch.
            </div>
          )}

          {/* Distance-Sorted Active Queue */}
          <section className="space-y-2 pt-1">
            <div className="flex items-center justify-between text-xs font-semibold text-[#202124]">
              <span>Active Dispatch Queue ({sortedActiveQueue.length})</span>
              <span className="font-mono-data text-[10px] text-[#5F6368]">
                NEAREST FIRST
              </span>
            </div>

            <div className="divide-y divide-[#E8EAED]">
              {sortedActiveQueue.map((item) => (
                <div key={item.id} className="space-y-2 py-2.5 text-xs">
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-semibold text-[#202124]">
                        {item.address}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#5F6368]">
                        {formatCategoryLabel(item.category)} · {item.ward} ·{' '}
                        <span className="font-mono-data font-semibold text-[#1A73E8]">
                          {item.distLabel} ({item.etaMin}m)
                        </span>
                      </div>
                      <div className="font-mono-data mt-0.5 flex items-center gap-1.5 text-[10px] text-[#70757A]">
                        <span>{item.id}</span>
                        <span>·</span>
                        <span>{item.status}</span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-0.5">
                          <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                          {formatIstTime(item.timestamp)}
                        </span>
                      </div>
                    </div>
                    {item.photoUrl && (
                      <img
                        src={item.photoUrl}
                        alt={item.address}
                        className="h-14 w-14 shrink-0 rounded-lg border border-[#E8EAED] object-cover"
                      />
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => triggerAfterUpload(item.id)}
                      className="inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] px-3 py-1 text-[11px] font-semibold text-[#188038] hover:bg-emerald-100"
                    >
                      <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                      <span>Mark Cleared</span>
                    </button>
                    {item.status === 'OPEN' && (
                      <button
                        type="button"
                        onClick={() => markReportInProgress(item.id)}
                        className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-2.5 py-1 text-[11px] font-medium text-[#1967D2] hover:bg-[#D2E3FC]"
                      >
                        <RefreshCw className="h-3 w-3" aria-hidden="true" />
                        <span>In Progress</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEntity({ type: 'report', id: item.id });
                        focusMap([item.lat, item.lng], 17);
                        setMobileView('MAP');
                      }}
                      className="inline-flex items-center gap-1 rounded-full border border-[#DADCE0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#3C4043] hover:bg-[#F8F9FA]"
                    >
                      <MapPin className="h-3 w-3 text-[#1A73E8]" aria-hidden="true" />
                      <span>Pin</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>
        </>
      )}

      {cameraReport && (
        <GeoCameraModal
          isOpen={Boolean(cameraReport)}
          mode="WORKER"
          wardName={cameraReport.ward}
          wardNumber={cameraReport.wardNumber}
          streetName={cameraReport.address}
          fallbackLat={cameraReport.lat}
          fallbackLng={cameraReport.lng}
          lockLocationProps
          onCaptureConfirm={(captured) => {
            resolveReport(cameraReport.id, {
              afterPhoto: captured.photoUrl,
              verificationMeta: {
                afterGpsLat: captured.lat,
                afterGpsLng: captured.lng,
                afterGpsMode: captured.gpsMode,
                integrityBadge: 'Live Camera Geo-Proof Verified',
              },
            });
            setBanner(`Cleared #${cameraReport.id} with live geo-proof.`);
            setCameraReport(null);
          }}
          onClose={() => setCameraReport(null)}
        />
      )}
    </div>
  );
}
