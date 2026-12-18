import { Component, Fragment, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import markerIcon2x from 'leaflet/dist/images/marker-icon-2x.png';
import markerIcon from 'leaflet/dist/images/marker-icon.png';
import markerShadow from 'leaflet/dist/images/marker-shadow.png';
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Polyline,
  Popup,
  TileLayer,
  ZoomControl,
  useMap,
  useMapEvents,
} from 'react-leaflet';
import {
  AlertTriangle,
  ArrowLeft,
  Check,
  Layers,
  LocateFixed,
  MapPin,
  Radar,
  Route,
  Satellite,
  X,
} from 'lucide-react';
import {
  BENGALURU_CENTER,
  BENGALURU_DEFAULT_ZOOM,
  useCivicStore,
} from '../context/CivicStoreContext';
import { STREET_PRESETS } from '../data/bengaluruSeed';
import {
  formatCoordsDisplay,
  requestLiveGpsFix,
  resolveLiveLocationMeta,
  reverseGeocodeCoords,
} from '../utils/liveLocation';
import {
  detectWardAndStreetFromCoords,
  formatCategoryLabel,
  formatIstTime,
  formatResolutionDuration,
  getSpreadMarkerPositions,
} from '../utils/spatial';
import { tr } from '../utils/i18n';
import { escapeHtmlText, safeToFixed } from '../utils/mobileSafe';

delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

function getReportColor(report) {
  if (report.status === 'RESOLVED') return '#059669';
  if (report.status === 'IN_PROGRESS') return '#1A73E8';
  if (report.status === 'REJECTED_MIXED') return '#52525B';
  if (report.category === 'OVERFLOWING_DRAIN') return '#0284C7';
  if (report.category === 'BROKEN_STREETLIGHT') return '#CA8A04';
  if (
    report.category === 'CONSTRUCTION_DEBRIS' ||
    report.category === 'CD_DEBRIS' ||
    report.category === 'OVERFLOWING_BIN'
  ) {
    return '#D97706';
  }
  return '#DC2626';
}

function createReportDivIcon(report, isSelected) {
  const color = getReportColor(report);
  const shadow = isSelected
    ? 'box-shadow: 0 0 0 3px #0052CC, 0 6px 16px rgba(0,0,0,0.28);'
    : 'box-shadow: 0 3px 10px rgba(0,0,0,0.25);';

  let svgGlyph = '';
  if (report.status === 'RESOLVED') {
    svgGlyph = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`;
  } else if (report.source === 'BBMP_VEHICLE_LIVE_AI') {
    svgGlyph = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`;
  } else if (report.category === 'WATERLOGGED_POTHOLE') {
    svgGlyph = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 16c2-2 4-2 6 0s4 2 6 0 4-2 6 0"/><circle cx="12" cy="9" r="3"/></svg>`;
  } else if (report.category === 'OVERFLOWING_DRAIN') {
    svgGlyph = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3v10"/><path d="m7 9 5 5 5-5"/><path d="M4 19h16"/></svg>`;
  } else {
    svgGlyph = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><path d="M12 9v4"/><path d="M12 17h.01"/><path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z"/></svg>`;
  }

  return L.divIcon({
    className: 'civic-div-icon',
    iconSize: [30, 30],
    iconAnchor: [15, 15],
    popupAnchor: [0, -16],
    html: `<div style="width:30px;height:30px;border-radius:9999px;background:${color};border:2px solid #FFFFFF;display:flex;align-items:center;justify-content:center;${shadow}">${svgGlyph}</div>`,
  });
}

function createClusterDivIcon(cluster) {
  const isApproved = cluster.approved;
  const bg = isApproved ? '#059669' : '#D97706';
  const pulseClass = isApproved ? '' : 'civic-bin-pulse';
  const safeCount = escapeHtmlText(cluster?.reportCount ?? 0);
  const label = isApproved
    ? `BIN_APPROVED · ${safeCount}`
    : `BIN_NEEDED · ${safeCount} PINS`;

  return L.divIcon({
    className: 'civic-div-icon',
    iconSize: [134, 28],
    iconAnchor: [67, 14],
    popupAnchor: [0, -15],
    html: `<div class="${pulseClass}" style="height:28px;padding:0 9px;border-radius:9999px;background:${bg};border:2px solid #FFFFFF;color:#FFFFFF;display:inline-flex;align-items:center;gap:5px;font-size:10px;font-weight:700;font-family:monospace;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.24);"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>${label}</div>`,
  });
}

function createDraftPinIcon() {
  return L.divIcon({
    className: 'civic-div-icon',
    iconSize: [96, 30],
    iconAnchor: [14, 15],
    popupAnchor: [0, -15],
    html: `<div style="display:inline-flex;align-items:center;gap:5px;white-space:nowrap;"><div style="width:26px;height:26px;border-radius:9999px;background:#059669;border:2px solid #FFFFFF;color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-size:14px;font-weight:800;box-shadow:0 4px 12px rgba(5,150,105,0.4);">+</div><span style="padding:2px 7px;border-radius:9999px;background:#FFFFFF;border:1px solid rgba(0,0,0,0.12);color:#0A0A0A;font-size:10px;font-weight:700;font-family:monospace;box-shadow:0 3px 8px rgba(0,0,0,0.12);">NEW PIN</span></div>`,
  });
}

function isValidLatLngPair(center) {
  if (!Array.isArray(center) || center.length < 2) return false;
  const lat = Number(center[0]);
  const lng = Number(center[1]);
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    Math.abs(lat) <= 90 &&
    Math.abs(lng) <= 180
  );
}

function isValidBoundsArray(bounds) {
  return (
    Array.isArray(bounds) &&
    bounds.length >= 2 &&
    bounds.every((point) => isValidLatLngPair(point))
  );
}

class MapErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error) {
    return {
      hasError: true,
      errorMessage: error?.message || 'Map failed to initialize.',
    };
  }

  componentDidCatch(error, info) {
    console.error('[CivicMap MapErrorBoundary]', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="civic-map-box flex min-h-[360px] w-full flex-col items-center justify-center bg-[#F4F7FB] p-6 text-center text-[#0F172A]"
        >
          <div className="max-w-sm space-y-3 rounded-2xl border border-[#E2E8F0] bg-white p-5 shadow-md">
            <AlertTriangle className="mx-auto h-7 w-7 text-[#D97706]" aria-hidden="true" />
            <div className="text-sm font-bold">Interactive Map Recovery</div>
            <p className="text-xs text-[#475569]">
              {this.state.errorMessage || 'Map container encountered a touch/rendering issue on this device.'}
            </p>
            <button
              type="button"
              onClick={() => this.setState({ hasError: false, errorMessage: '' })}
              className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-semibold text-white"
            >
              Reload Map Layer
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function isMapContainerVisible(map) {
  const container = map?.getContainer?.();
  if (!container) return false;
  const rect = container.getBoundingClientRect();
  if (!rect || rect.width <= 0 || rect.height <= 0) return false;
  map.invalidateSize({ pan: false });
  const size = map.getSize();
  return Boolean(size && size.x > 0 && size.y > 0);
}

function MapController({
  mapFocus,
  mapBounds,
  mobileView,
  activeRole,
  onCitizenMapClick,
  onViewportChange,
}) {
  const map = useMap();
  const pendingFocusRef = useRef(null);
  const pendingBoundsRef = useRef(null);
  const lastFocusNonceRef = useRef(0);
  const lastBoundsNonceRef = useRef(0);

  useMapEvents({
    click(event) {
      if (activeRole !== 'CITIZEN') return;
      onCitizenMapClick({
        lat: Number(event.latlng.lat.toFixed(6)),
        lng: Number(event.latlng.lng.toFixed(6)),
        source: 'MAP_CLICK',
      });
    },
    moveend() {
      if (!isMapContainerVisible(map)) return;
      const b = map.getBounds();
      onViewportChange({
        south: b.getSouth(),
        west: b.getWest(),
        north: b.getNorth(),
        east: b.getEast(),
      });
    },
    zoomend() {
      if (!isMapContainerVisible(map)) return;
      const b = map.getBounds();
      onViewportChange({
        south: b.getSouth(),
        west: b.getWest(),
        north: b.getNorth(),
        east: b.getEast(),
      });
    },
  });

  useEffect(() => {
    try {
      const b = map.getBounds();
      onViewportChange({
        south: b.getSouth(),
        west: b.getWest(),
        north: b.getNorth(),
        east: b.getEast(),
      });
    } catch {
      // Ignore initial hidden bounds read
    }
  }, [map, onViewportChange]);

  useEffect(() => {
    if (!mapFocus || mapFocus.nonce === 0) return;
    if (mapFocus.nonce === lastFocusNonceRef.current) return;
    if (!isValidLatLngPair(mapFocus.center)) return;

    const safeCenter = [Number(mapFocus.center[0]), Number(mapFocus.center[1])];
    const safeZoom = Number.isFinite(Number(mapFocus.zoom)) ? Number(mapFocus.zoom) : 15;

    if (!isMapContainerVisible(map)) {
      pendingFocusRef.current = { center: safeCenter, zoom: safeZoom, nonce: mapFocus.nonce };
      pendingBoundsRef.current = null;
      return;
    }

    lastFocusNonceRef.current = mapFocus.nonce;
    pendingFocusRef.current = null;
    try {
      map.flyTo(safeCenter, safeZoom, { duration: 0.7 });
    } catch {
      try {
        map.setView(safeCenter, safeZoom, { animate: false });
      } catch {
        // Ignore viewport errors
      }
    }
  }, [map, mapFocus]);

  useEffect(() => {
    if (!mapBounds || mapBounds.nonce === 0) return;
    if (mapBounds.nonce === lastBoundsNonceRef.current) return;
    if (!isValidBoundsArray(mapBounds.bounds)) return;

    if (!isMapContainerVisible(map)) {
      pendingBoundsRef.current = mapBounds;
      pendingFocusRef.current = null;
      return;
    }

    lastBoundsNonceRef.current = mapBounds.nonce;
    pendingBoundsRef.current = null;
    try {
      map.fitBounds(mapBounds.bounds, {
        padding: [48, 48],
        maxZoom: 15,
        animate: true,
      });
    } catch {
      // Ignore bounds error
    }
  }, [map, mapBounds]);

  useEffect(() => {
    const syncSize = () => {
      try {
        map.invalidateSize({ pan: false });
      } catch {
        // Ignore invalidate errors
      }
      if (!isMapContainerVisible(map)) return;
      if (pendingFocusRef.current) {
        const queued = pendingFocusRef.current;
        pendingFocusRef.current = null;
        lastFocusNonceRef.current = queued.nonce;
        try {
          map.setView(queued.center, queued.zoom, { animate: false });
        } catch {
          // Ignore
        }
      } else if (pendingBoundsRef.current) {
        const queued = pendingBoundsRef.current;
        pendingBoundsRef.current = null;
        lastBoundsNonceRef.current = queued.nonce;
        try {
          map.fitBounds(queued.bounds, {
            padding: [48, 48],
            maxZoom: 15,
            animate: false,
          });
        } catch {
          // Ignore
        }
      }
    };

    const timer = window.setTimeout(syncSize, 150);
    window.addEventListener('resize', syncSize);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('resize', syncSize);
    };
  }, [map, mobileView]);

  return null;
}

const MAP_STYLE_OPTIONS = [
  {
    id: 'DEFAULT',
    label: 'Default',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
    thumbUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/12/1899/2931',
    attribution:
      'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &middot; &copy; OpenStreetMap',
  },
  {
    id: 'SATELLITE',
    label: 'Satellite',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
    thumbUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/15/15193/23451',
    attribution:
      'Imagery &copy; <a href="https://www.esri.com/">Esri</a>, Maxar, Earthstar Geographics',
  },
  {
    id: 'STREET',
    label: 'Streets',
    url: 'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
    thumbUrl:
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/12/1899/2931',
    attribution:
      'Tiles &copy; <a href="https://www.esri.com/">Esri</a> &middot; GIS User Community',
  },
];

export default function CivicMap() {
  const {
    reports,
    wards,
    infrastructurePins,
    workerTargetRoute,
    activeRole,
    setActiveRole,
    selectedWard,
    setSelectedWard,
    citizenDraftPin,
    setCitizenDraftPin,
    liveUserLocation,
    setLiveUserLocation,
    isReportDrawerOpen,
    setIsReportDrawerOpen,
    selectedEntity,
    setSelectedEntity,
    mapLayers,
    toggleMapLayer,
    mapFocus,
    focusMap,
    mapBounds,
    mobileView,
    setMobileView,
    setMapViewportBounds,
    baseMapStyle,
    setBaseMapStyle,
    showSatLabels,
    setShowSatLabels,
    openCouncillorMailer,
    langMode,
  } = useCivicStore();

  const [showWardFilters, setShowWardFilters] = useState(false);
  const [showLayersMenu, setShowLayersMenu] = useState(false);
  const [gpsStatusMsg, setGpsStatusMsg] = useState(null);

  const applyCitizenPin = (lat, lng, source) => {
    const detected = detectWardAndStreetFromCoords(
      lat,
      lng,
      wards,
      STREET_PRESETS,
    );
    setCitizenDraftPin({
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      source,
      ward: detected.ward,
      wardNumber: detected.wardNumber,
      streetName: detected.streetName,
      matchedPresetId: detected.matchedPresetId,
    });
    setGpsStatusMsg(null);
  };

  const handleLocateMe = async () => {
    setGpsStatusMsg('Locating your live GPS position...');
    const fix = await requestLiveGpsFix();
    if (!fix.ok) {
      setGpsStatusMsg(
        fix.reason === 'INSECURE_CONTEXT'
          ? 'Live GPS needs HTTPS (or localhost) — tap map to place pin.'
          : 'GPS unavailable — tap map to place pin.',
      );
      window.setTimeout(() => setGpsStatusMsg(null), 4000);
      return;
    }

    const geocodeResult = await reverseGeocodeCoords(fix.lat, fix.lng, 2200);
    const meta = resolveLiveLocationMeta({
      lat: fix.lat,
      lng: fix.lng,
      wards,
      streetPresets: STREET_PRESETS,
      geocodeResult,
    });

    setLiveUserLocation({
      lat: fix.lat,
      lng: fix.lng,
      accuracyMeters: fix.accuracyMeters,
      streetName: meta.streetName,
      ward: meta.ward,
      updatedAtMs: fix.updatedAtMs,
    });

    if (activeRole === 'CITIZEN') {
      setCitizenDraftPin({
        lat: fix.lat,
        lng: fix.lng,
        source: 'LIVE_GPS',
        accuracyMeters: fix.accuracyMeters,
        ward: meta.ward,
        wardNumber: meta.wardNumber,
        streetName: meta.streetName,
        matchedPresetId: meta.matchedPresetId,
      });
    }
    setGpsStatusMsg(`Live GPS locked: ${meta.streetName} (±${fix.accuracyMeters}m)`);
    window.setTimeout(() => setGpsStatusMsg(null), 3500);
    focusMap([fix.lat, fix.lng], 16);
  };

  useEffect(() => {
    if (!showLayersMenu && !showWardFilters) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setShowLayersMenu(false);
        setShowWardFilters(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [showLayersMenu, showWardFilters]);

  const activeMapStyle = useMemo(
    () =>
      MAP_STYLE_OPTIONS.find((opt) => opt.id === baseMapStyle) ||
      MAP_STYLE_OPTIONS[0],
    [baseMapStyle],
  );

  const layersButtonThumb =
    baseMapStyle === 'SATELLITE'
      ? MAP_STYLE_OPTIONS[0].thumbUrl
      : MAP_STYLE_OPTIONS[1].thumbUrl;

  const visibleReports = useMemo(() => {
    const scoped =
      selectedWard === 'ALL'
        ? reports
        : reports.filter((r) => r.ward === selectedWard);
    return scoped.filter((r) => isValidLatLngPair([r?.lat, r?.lng]));
  }, [reports, selectedWard]);

  const spreadReportPositions = useMemo(
    () => getSpreadMarkerPositions(visibleReports),
    [visibleReports],
  );

  const visibleClusters = useMemo(() => {
    const scoped =
      selectedWard === 'ALL'
        ? infrastructurePins
        : infrastructurePins.filter((c) => c.ward === selectedWard);
    return scoped.filter(
      (c) =>
        isValidLatLngPair([c?.lat, c?.lng]) &&
        Number.isFinite(Number(c?.radiusMeters)) &&
        Number(c.radiusMeters) > 0,
    );
  }, [infrastructurePins, selectedWard]);

  const hasValidWorkerRoute =
    Boolean(mapLayers.workerRoute) &&
    Boolean(workerTargetRoute) &&
    isValidLatLngPair(workerTargetRoute.from) &&
    isValidLatLngPair(workerTargetRoute.to);

  const hasValidLiveUserLocation =
    Boolean(liveUserLocation) &&
    isValidLatLngPair([liveUserLocation.lat, liveUserLocation.lng]);

  const hasValidDraftPin =
    activeRole === 'CITIZEN' &&
    Boolean(citizenDraftPin) &&
    isValidLatLngPair([citizenDraftPin.lat, citizenDraftPin.lng]);

  const handleWardSelect = (wardName) => {
    setSelectedWard(wardName);
    if (wardName === 'ALL') {
      focusMap(BENGALURU_CENTER, BENGALURU_DEFAULT_ZOOM);
      return;
    }
    const targetWard = wards.find((w) => w.wardName === wardName);
    if (targetWard && isValidLatLngPair(targetWard.center)) {
      focusMap(targetWard.center, 14);
    }
  };

  return (
    <div className="civic-map-box relative min-h-[360px] w-full overflow-hidden bg-[#F5F5F3]">
      <div className="civic-map-box relative z-0 isolate min-h-[360px] w-full">
        <MapErrorBoundary>
          <MapContainer
            center={BENGALURU_CENTER}
            zoom={BENGALURU_DEFAULT_ZOOM}
            zoomControl={false}
            scrollWheelZoom
            tap={false}
            style={{ height: '100%', minHeight: '360px', width: '100%' }}
            className="z-0 h-full min-h-[360px] w-full"
          >
          <ZoomControl position="bottomright" />
          <TileLayer
            key={activeMapStyle.id}
            url={activeMapStyle.url}
            maxNativeZoom={17}
            maxZoom={19}
            attribution={activeMapStyle.attribution}
          />
          {baseMapStyle === 'SATELLITE' && showSatLabels && (
            <>
              <TileLayer
                url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Transportation/MapServer/tile/{z}/{y}/{x}"
                maxNativeZoom={17}
                maxZoom={19}
                zIndex={250}
              />
              <TileLayer
                url="https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}"
                maxNativeZoom={17}
                maxZoom={19}
                zIndex={251}
              />
            </>
          )}

          <MapController
            mapFocus={mapFocus}
            mapBounds={mapBounds}
            mobileView={mobileView}
            activeRole={activeRole}
            onViewportChange={setMapViewportBounds}
            onCitizenMapClick={(pin) => {
              applyCitizenPin(pin.lat, pin.lng, 'MAP_CLICK');
            }}
          />

          {/* Infrastructure BIN_NEEDED / BIN_APPROVED Clusters (150m >=2 reports) */}
          {mapLayers.clusters &&
            visibleClusters.map((cluster) => (
              <Fragment key={cluster.id}>
                <Circle
                  center={[cluster.lat, cluster.lng]}
                  radius={cluster.radiusMeters}
                  pathOptions={{
                    color: cluster.approved ? '#059669' : '#D97706',
                    weight: 2,
                    dashArray: cluster.approved ? undefined : '6 5',
                    fillColor: cluster.approved ? '#059669' : '#D97706',
                    fillOpacity: 0.12,
                  }}
                />
                <Marker
                  position={[cluster.lat, cluster.lng]}
                  icon={createClusterDivIcon(cluster)}
                  eventHandlers={{
                    click: () =>
                      setSelectedEntity({ type: 'cluster', id: cluster.id }),
                  }}
                >
                  <Popup
                    className="civic-popup"
                    autoPanPaddingTopLeft={[16, 110]}
                    autoPanPaddingBottomRight={[16, 140]}
                  >
                    <div className="p-3 text-xs text-[#0A0A0A]">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span
                          className={`font-mono-data rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                            cluster.approved
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-amber-200 bg-amber-50 text-amber-800'
                          }`}
                        >
                          {cluster.status} · 150M
                        </span>
                        <span className="font-mono-data text-[10px] text-[#52525B]">
                          {cluster.reportCount} Reports
                        </span>
                      </div>
                      <div className="font-semibold text-[#0A0A0A]">
                        {cluster.address}
                      </div>
                      <div className="mt-1 text-[11px] text-[#52525B]">
                        Ward {cluster.wardNumber} · {cluster.ward}
                      </div>
                      <div className="mt-2 rounded-lg border border-black/[0.06] bg-[#F7F7F5] px-2.5 py-1.5 text-[11px] font-medium text-[#059669]">
                        Required: {cluster.requiredCapacity}
                      </div>
                    </div>
                  </Popup>
                </Marker>
              </Fragment>
            ))}

          {/* Live Worker GPS -> Nearest Unresolved Report Polyline */}
          {hasValidWorkerRoute && (
            <Fragment>
              <Polyline
                positions={[workerTargetRoute.from, workerTargetRoute.to]}
                pathOptions={{ color: '#FFFFFF', weight: 7, opacity: 0.85 }}
              />
              <Polyline
                positions={[workerTargetRoute.from, workerTargetRoute.to]}
                pathOptions={{
                  color: '#1A73E8',
                  weight: 4,
                  dashArray: '8 6',
                  opacity: 0.95,
                }}
              />
              <CircleMarker
                center={workerTargetRoute.to}
                radius={16}
                pathOptions={{
                  color: '#1A73E8',
                  weight: 2.5,
                  fillColor: '#1A73E8',
                  fillOpacity: 0.14,
                }}
              />
            </Fragment>
          )}

          {/* Citizen & Vehicle AI Reports */}
          {mapLayers.reports &&
            visibleReports.map((report) => {
              const isSelected =
                selectedEntity?.type === 'report' &&
                selectedEntity?.id === report.id;

              const badgeClass =
                report.status === 'RESOLVED'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                  : report.status === 'IN_PROGRESS'
                    ? 'border-blue-200 bg-blue-50 text-blue-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800';

              const rawDisplayCoords =
                spreadReportPositions.get(report.id) || [report.lat, report.lng];
              const displayCoords = isValidLatLngPair(rawDisplayCoords)
                ? [Number(rawDisplayCoords[0]), Number(rawDisplayCoords[1])]
                : [Number(report.lat), Number(report.lng)];

              return (
                <Marker
                  key={report.id}
                  position={displayCoords}
                  icon={createReportDivIcon(report, isSelected)}
                  eventHandlers={{
                    click: () =>
                      setSelectedEntity({ type: 'report', id: report.id }),
                  }}
                >
                  <Popup
                    className="civic-popup"
                    autoPanPaddingTopLeft={[16, 110]}
                    autoPanPaddingBottomRight={[16, 140]}
                  >
                    <div className="p-3 text-xs text-[#0A0A0A]">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="font-mono-data text-[11px] font-semibold text-[#0A0A0A]">
                          {report.id}
                        </span>
                        <span
                          className={`font-mono-data rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${badgeClass}`}
                        >
                          {report.status}
                        </span>
                      </div>
                      <div className="font-semibold text-[#0A0A0A]">
                        {report.address}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[#52525B]">
                        Ward {report.wardNumber} · {report.ward} ·{' '}
                        {formatCategoryLabel(report.category)}
                      </div>
                      <div className="mt-1 flex flex-wrap items-center gap-1.5">
                        <span className="font-mono-data rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[9px] font-semibold text-amber-800">
                          {report.severity}
                        </span>
                        {report.source === 'BBMP_VEHICLE_LIVE_AI' && (
                          <span className="font-mono-data rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-800">
                            VEHICLE LIVE AI
                          </span>
                        )}
                      </div>
                      <div className="mt-2 flex items-center justify-between border-t border-black/[0.06] pt-2 text-[11px]">
                        <span className="font-mono-data text-[#52525B]">
                          {report.confirmations}x confirmed
                        </span>
                        <span className="font-mono-data text-[#52525B]">
                          {formatIstTime(report.timestamp)}
                        </span>
                      </div>
                      {report.status === 'OPEN' && (
                        <button
                          type="button"
                          onClick={() => openCouncillorMailer({ reportId: report.id })}
                          className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-full bg-[#1A73E8] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#1557B0]"
                        >
                          Mail Councillor
                        </button>
                      )}
                      {report.photoUrl && report.status !== 'RESOLVED' && (
                        <div className="mt-2 border-t border-black/[0.06] pt-2">
                          <img
                            src={report.photoUrl}
                            alt={`Evidence at ${report.address}`}
                            className="h-28 w-full rounded-lg border border-black/10 object-cover"
                          />
                        </div>
                      )}
                      {report.status === 'RESOLVED' &&
                        report.photoUrl &&
                        report.afterPhoto && (
                          <div className="mt-2 space-y-1.5 border-t border-black/[0.06] pt-2">
                            <div className="grid grid-cols-2 gap-1.5">
                              <div>
                                <div className="font-mono-data mb-0.5 text-[9px] font-semibold text-[#DC2626]">
                                  BEFORE
                                </div>
                                <img
                                  src={report.photoUrl}
                                  alt="Before cleanup"
                                  className="h-14 w-full rounded-md border border-black/10 object-cover"
                                />
                              </div>
                              <div>
                                <div className="font-mono-data mb-0.5 text-[9px] font-semibold text-[#059669]">
                                  AFTER
                                </div>
                                <img
                                  src={report.afterPhoto}
                                  alt="After cleanup"
                                  className="h-14 w-full rounded-md border border-black/10 object-cover"
                                />
                              </div>
                            </div>
                            <div className="flex items-center justify-between text-[10px]">
                              <span className="font-mono-data font-semibold text-[#059669]">
                                Resolved in{' '}
                                {formatResolutionDuration(
                                  report.timestamp,
                                  report.resolvedAt,
                                )}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  setActiveRole('AUDIT');
                                  setSelectedWard('ALL');
                                  setSelectedEntity({ type: 'report', id: report.id });
                                  setMobileView('PANEL');
                                }}
                                className="font-semibold text-[#0052CC] underline"
                              >
                                Audit Slider
                              </button>
                            </div>
                          </div>
                        )}
                    </div>
                  </Popup>
                </Marker>
              );
            })}

          {/* Live User / Worker GPS Blue Dot */}
          {hasValidLiveUserLocation && (
            <Fragment>
              <Circle
                center={[Number(liveUserLocation.lat), Number(liveUserLocation.lng)]}
                radius={Math.min(180, Math.max(15, liveUserLocation.accuracyMeters || 20))}
                pathOptions={{
                  color: '#1A73E8',
                  weight: 1.5,
                  fillColor: '#1A73E8',
                  fillOpacity: 0.14,
                }}
              />
              <CircleMarker
                center={[liveUserLocation.lat, liveUserLocation.lng]}
                radius={7}
                pathOptions={{
                  color: '#FFFFFF',
                  weight: 2.5,
                  fillColor: '#1A73E8',
                  fillOpacity: 1,
                }}
              >
                <Popup className="civic-popup">
                  <div className="p-2.5 text-xs text-[#0A0A0A]">
                    <div className="font-mono-data text-[10px] font-semibold text-[#1A73E8]">
                      LIVE GPS (±{liveUserLocation.accuracyMeters || 12}m)
                    </div>
                    <div className="font-mono-data mt-0.5 text-[10px] text-[#52525B]">
                      {formatCoordsDisplay(liveUserLocation.lat, liveUserLocation.lng, 5)}
                    </div>
                  </div>
                </Popup>
              </CircleMarker>
            </Fragment>
          )}

          {/* Citizen Draft Report Pin */}
          {hasValidDraftPin && (
            <Marker
              position={[Number(citizenDraftPin.lat), Number(citizenDraftPin.lng)]}
              icon={createDraftPinIcon()}
              draggable
              eventHandlers={{
                dragend: (event) => {
                  const ll = event.target.getLatLng();
                  applyCitizenPin(ll.lat, ll.lng, 'PIN_DRAG');
                },
              }}
            >
              <Popup className="civic-popup">
                <div className="p-3 text-xs text-[#0A0A0A]">
                  <div className="font-mono-data text-[10px] font-semibold text-[#059669]">
                    DRAFT PIN · W{citizenDraftPin.wardNumber || 'LIVE'}
                  </div>
                  <div className="mt-0.5 font-semibold">
                    {citizenDraftPin.streetName || 'Selected Map Spot'}
                  </div>
                  <div className="font-mono-data mt-1 text-[#52525B]">
                    {safeToFixed(citizenDraftPin.lat, 5)}, {safeToFixed(citizenDraftPin.lng, 5)}
                  </div>
                </div>
              </Popup>
            </Marker>
          )}
          </MapContainer>
        </MapErrorBoundary>
      </div>

      {mobileView === 'MAP' && (
        <button
          type="button"
          onClick={() => setMobileView('PANEL')}
          className="pointer-events-auto fixed top-[68px] right-3 z-20 inline-flex items-center gap-1.5 rounded-full bg-[#0F172A] px-3.5 py-2 text-xs font-semibold text-white shadow-md lg:hidden"
        >
          <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
          <span>{tr('nav_backToFeed', langMode)}</span>
        </button>
      )}

      {/* Citizen Map Click Cue & Draft Confirmation */}
      {activeRole === 'CITIZEN' && !isReportDrawerOpen && (
        <div
          className={`pointer-events-none fixed top-[68px] right-[140px] left-3 z-20 flex flex-col items-start gap-2 lg:top-[106px] lg:right-auto lg:left-[424px] 2xl:top-[62px] ${
            mobileView === 'PANEL' ? 'hidden lg:flex' : 'flex'
          }`}
        >
          {citizenDraftPin ? (
            <div className="pointer-events-auto flex max-w-full flex-wrap items-center gap-2 rounded-2xl border border-emerald-200 bg-white/95 px-3 py-2 text-xs text-[#0A0A0A] shadow-lg backdrop-blur-md">
              <div className="flex min-w-0 items-center gap-1.5">
                <MapPin className="h-4 w-4 shrink-0 text-[#059669]" aria-hidden="true" />
                <div className="min-w-0">
                  <div className="truncate font-semibold">
                    {citizenDraftPin.streetName} · W{citizenDraftPin.wardNumber}
                  </div>
                  <div className="font-mono-data text-[10px] text-[#52525B]">
                    {safeToFixed(citizenDraftPin.lat, 4)}, {safeToFixed(citizenDraftPin.lng, 4)}
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setIsReportDrawerOpen(true);
                    if (window.innerWidth < 1024) setMobileView('PANEL');
                  }}
                  className="inline-flex min-h-[36px] items-center gap-1 rounded-full bg-[#1A73E8] px-3 py-1.5 text-xs font-semibold text-white"
                >
                  <Check className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Report Here</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCitizenDraftPin(null)}
                  aria-label="Clear dropped map pin"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-black/15 bg-white text-[#52525B]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ) : (
            <div className="inline-flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1.5 text-[11px] font-medium text-[#202124] shadow-sm backdrop-blur-md">
              <MapPin className="h-3.5 w-3.5 text-[#188038]" aria-hidden="true" />
              <span>{tr('map_clickCue', langMode)}</span>
            </div>
          )}

          {gpsStatusMsg && (
            <div className="pointer-events-auto rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-[11px] font-medium text-[#92400E]">
              {gpsStatusMsg}
            </div>
          )}
        </div>
      )}

      {/* GPS Locate Me Button */}
      <button
        type="button"
        onClick={handleLocateMe}
        title="Pin my current GPS location"
        aria-label="Pin my current GPS location"
        className={`pointer-events-auto fixed right-2.5 bottom-[152px] z-20 flex h-9 w-9 items-center justify-center rounded-xl border border-black/15 bg-white text-[#1A73E8] shadow-md hover:bg-[#F8F9FA] lg:bottom-24 ${
          mobileView === 'PANEL' ? 'hidden lg:flex' : 'flex'
        }`}
      >
        <LocateFixed className="h-4 w-4" aria-hidden="true" />
      </button>

      {/* Layers & Overlay Controls */}
      <div
        className={`pointer-events-auto fixed bottom-[74px] left-3 z-20 max-w-[calc(100vw-68px)] flex-col gap-2 lg:bottom-4 lg:left-[424px] lg:flex lg:max-w-[calc(100vw-490px)] ${
          mobileView === 'PANEL' ? 'hidden' : 'flex'
        }`}
      >
        {showLayersMenu && (
          <div
            role="dialog"
            aria-label="Map type and layers selector"
            className="w-[276px] max-w-[calc(100vw-72px)] rounded-2xl border border-[#DADCE0] bg-white p-3.5 text-[#202124] shadow-xl sm:w-[304px]"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-medium">{tr('map_type', langMode)}</span>
              <button
                type="button"
                onClick={() => setShowLayersMenu(false)}
                aria-label="Close layers menu"
                className="rounded-full p-1 text-[#5F6368] hover:bg-[#F1F3F4]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {MAP_STYLE_OPTIONS.map((opt) => {
                const active = baseMapStyle === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBaseMapStyle(opt.id)}
                    aria-pressed={active}
                    className="flex flex-col items-center gap-1 text-center"
                  >
                    <div
                      className={`h-14 w-full overflow-hidden rounded-xl border-2 ${
                        active ? 'border-[#1A73E8] ring-2 ring-[#1A73E8]/25' : 'border-[#DADCE0]'
                      }`}
                    >
                      <img src={opt.thumbUrl} alt="" className="h-full w-full object-cover" />
                    </div>
                    <span className={`text-[11px] font-medium ${active ? 'text-[#1A73E8]' : 'text-[#3C4043]'}`}>
                      {opt.label}
                    </span>
                  </button>
                );
              })}
            </div>

            {baseMapStyle === 'SATELLITE' && (
              <label className="mt-2.5 flex cursor-pointer items-center gap-2 border-t border-[#E8EAED] pt-2.5 text-xs">
                <input
                  type="checkbox"
                  checked={showSatLabels}
                  onChange={(e) => setShowSatLabels(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#1A73E8]"
                />
                <span>{tr('map_satLabels', langMode)}</span>
              </label>
            )}
          </div>
        )}

        {showWardFilters && (
          <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-[#DADCE0] bg-white p-1.5 shadow-md">
            <button
              type="button"
              onClick={() => handleWardSelect('ALL')}
              className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                selectedWard === 'ALL' ? 'bg-[#1A73E8] text-white' : 'text-[#3C4043]'
              }`}
            >
              {tr('map_allBengaluru', langMode)}
            </button>
            {wards.map((ward) => (
              <button
                key={ward.wardNumber}
                type="button"
                onClick={() => handleWardSelect(ward.wardName)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium ${
                  selectedWard === ward.wardName ? 'bg-[#1A73E8] text-white' : 'text-[#3C4043]'
                }`}
              >
                W{ward.wardNumber} · {ward.wardName}
              </button>
            ))}
          </div>
        )}

        <div className="flex flex-wrap items-end gap-2">
          <button
            type="button"
            onClick={() => setShowLayersMenu((prev) => !prev)}
            aria-expanded={showLayersMenu}
            aria-label="Map layers and Satellite view"
            className="group relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl border-2 border-white bg-[#202124] shadow-md"
          >
            <img
              src={layersButtonThumb}
              alt="Toggle map layers"
              className="h-full w-full object-cover"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-1 pt-4 pb-1.5 text-white">
              <Layers className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate text-[10px] font-medium">
                {tr('map_layers', langMode)}
              </span>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() =>
                setBaseMapStyle(baseMapStyle === 'SATELLITE' ? 'DEFAULT' : 'SATELLITE')
              }
              aria-pressed={baseMapStyle === 'SATELLITE'}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium shadow-md ${
                baseMapStyle === 'SATELLITE'
                  ? 'border-[#1A73E8] bg-[#1A73E8] text-white'
                  : 'border-black/10 bg-white/95 text-[#0A0A0A]'
              }`}
            >
              <Satellite className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tr('map_satellite', langMode)}</span>
            </button>
            <LayerPill
              active={mapLayers.reports}
              onClick={() => toggleMapLayer('reports')}
              icon={MapPin}
              accent="#D93025"
              label={tr('map_reports', langMode)}
            />
            <LayerPill
              active={mapLayers.clusters}
              onClick={() => toggleMapLayer('clusters')}
              icon={Radar}
              accent="#92400E"
              label="Bin Pins"
            />
            <LayerPill
              active={mapLayers.workerRoute}
              onClick={() => toggleMapLayer('workerRoute')}
              icon={Route}
              accent="#1A73E8"
              label="Target Route"
            />
            <button
              type="button"
              onClick={() => setShowWardFilters((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium shadow-sm ${
                selectedWard !== 'ALL' || showWardFilters
                  ? 'border-[#1A73E8] bg-[#1A73E8] text-white'
                  : 'border-[#DADCE0] bg-white text-[#202124]'
              }`}
            >
              <span>
                {selectedWard === 'ALL' ? tr('map_wardFilter', langMode) : selectedWard}
              </span>
            </button>
            {selectedEntity && (
              <button
                type="button"
                onClick={() => setSelectedEntity(null)}
                className="inline-flex items-center gap-1 rounded-full border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#202124] shadow-sm"
              >
                <AlertTriangle className="h-3 w-3 text-[#92400E]" />
                {tr('map_clearPin', langMode)}
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function LayerPill({ active, onClick, icon: Icon, accent, label }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium shadow-md ${
        active
          ? 'border-black/10 bg-white/95 text-[#0A0A0A]'
          : 'border-black/5 bg-white/60 text-[#52525B] line-through'
      }`}
    >
      <Icon
        className="h-3.5 w-3.5 shrink-0"
        style={{ color: active ? accent : '#52525B' }}
        aria-hidden="true"
      />
      <span>{label}</span>
    </button>
  );
}
