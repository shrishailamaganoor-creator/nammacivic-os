import { Fragment, useEffect, useMemo, useState } from 'react';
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
  Construction,
  Layers,
  MapPin,
  Radar,
  Truck,
  X,
} from 'lucide-react';
import {
  BENGALURU_CENTER,
  BENGALURU_DEFAULT_ZOOM,
  useCivic,
} from '../context/CivicContext';
import {
  formatCategoryLabel,
  formatFleetStatus,
  formatIstTime,
  formatResolutionDuration,
} from '../utils/spatial';
import { tr } from '../utils/i18n';

// Fix Leaflet default marker icon asset resolution in Vite production/dev builds
delete L.Icon.Default.prototype._getIconUrl;
L.Icon.Default.mergeOptions({
  iconRetinaUrl: markerIcon2x,
  iconUrl: markerIcon,
  shadowUrl: markerShadow,
});

function getReportColor(report) {
  if (report.status === 'VERIFIED_CLEAN') return '#059669';
  if (report.status === 'REJECTED_MIXED') return '#52525B';
  if (report.category === 'CD_DEBRIS') return '#D97706';
  return '#DC2626';
}

function getFleetColor(status) {
  if (status === 'ON_SCHEDULE') return '#059669';
  if (status === 'DELAYED_BY_35M') return '#D97706';
  return '#DC2626';
}

function createReportDivIcon(report, isSelected) {
  const color = getReportColor(report);
  const shadow = isSelected
    ? 'box-shadow: 0 0 0 3px #0052CC, 0 6px 16px rgba(0,0,0,0.28);'
    : 'box-shadow: 0 3px 10px rgba(0,0,0,0.25);';

  let svgGlyph = '';
  if (report.status === 'VERIFIED_CLEAN') {
    svgGlyph = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6 9 17l-5-5"/></svg>`;
  } else if (report.source === 'CAMERA_FLAGGED') {
    svgGlyph = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M14.5 4h-5L7 7H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-3l-2.5-3z"/><circle cx="12" cy="13" r="3"/></svg>`;
  } else if (report.category === 'DUG_ROAD') {
    svgGlyph = `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M2 18h20"/><path d="M6 18v-5l3-4h6l3 4v5"/></svg>`;
  } else if (report.category === 'ILLEGAL_FEE') {
    svgGlyph = `<span style="color:#FFFFFF;font-size:12px;font-weight:800;line-height:1;">₹</span>`;
  } else if (report.category === 'CD_DEBRIS') {
    svgGlyph = `<span style="color:#FFFFFF;font-size:11px;font-weight:800;line-height:1;">C</span>`;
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

function createTruckDivIcon(truck, isSelected, isLive) {
  const statusColor = getFleetColor(truck.status);
  const shortCode = truck.id.replace('KA-', '').replace('BBMP-', '');
  const ring = isSelected
    ? 'box-shadow: 0 0 0 3px #0052CC, 0 6px 16px rgba(0,0,0,0.28);'
    : 'box-shadow: 0 4px 14px rgba(0,0,0,0.28);';
  const pulseClass = isLive ? 'civic-cobalt-pulse' : '';

  return L.divIcon({
    className: 'civic-div-icon',
    iconSize: [88, 28],
    iconAnchor: [44, 14],
    popupAnchor: [0, -16],
    html: `<div style="height:28px;padding:0 9px;border-radius:9999px;background:#0A0A0A;border:2px solid #FFFFFF;color:#FFFFFF;display:inline-flex;align-items:center;gap:6px;font-size:10px;font-weight:700;font-family:monospace;white-space:nowrap;${ring}"><span class="${pulseClass}" style="width:8px;height:8px;border-radius:9999px;background:#0052CC;border:1.5px solid #FFFFFF;display:inline-block;"></span><span>${shortCode}</span><span style="width:6px;height:6px;border-radius:9999px;background:${statusColor};display:inline-block;"></span></div>`,
  });
}

function createClusterDivIcon(cluster) {
  const isApproved = cluster.approved;
  const bg = isApproved ? '#059669' : '#D97706';
  const pulseClass = isApproved ? '' : 'civic-bin-pulse';
  const label = isApproved
    ? `BIN_APPROVED · ${cluster.pinCount}`
    : `BIN ZONE · ${cluster.pinCount} PINS`;

  return L.divIcon({
    className: 'civic-div-icon',
    iconSize: [128, 28],
    iconAnchor: [64, 14],
    popupAnchor: [0, -15],
    html: `<div class="${pulseClass}" style="height:28px;padding:0 9px;border-radius:9999px;background:${bg};border:2px solid #FFFFFF;color:#FFFFFF;display:inline-flex;align-items:center;gap:5px;font-size:10px;font-weight:700;font-family:monospace;white-space:nowrap;box-shadow:0 4px 12px rgba(0,0,0,0.24);"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="#FFFFFF" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/><path d="M19 6l-1 14H6L5 6"/></svg>${label}</div>`,
  });
}

function createCorridorDivIcon(corridor) {
  const locked = Boolean(corridor.moratoriumLocked);
  const bg = locked ? '#059669' : '#DC2626';
  const label = locked
    ? '6M MORATORIUM LOCKED'
    : `${corridor.digCount}x DIG / ${corridor.windowMonths}M`;

  return L.divIcon({
    className: 'civic-div-icon',
    iconSize: [132, 24],
    iconAnchor: [66, 12],
    popupAnchor: [0, -13],
    html: `<div style="height:24px;padding:0 8px;border-radius:9999px;background:${bg};border:2px solid #FFFFFF;color:#FFFFFF;display:inline-flex;align-items:center;justify-content:center;font-size:10px;font-weight:700;font-family:monospace;white-space:nowrap;box-shadow:0 3px 10px rgba(0,0,0,0.24);">${label}</div>`,
  });
}

function createRouteStopDivIcon(stop) {
  return L.divIcon({
    className: 'civic-div-icon',
    iconSize: [26, 26],
    iconAnchor: [13, 13],
    popupAnchor: [0, -13],
    html: `<div style="width:26px;height:26px;border-radius:9999px;background:#0052CC;border:2px solid #FFFFFF;color:#FFFFFF;display:flex;align-items:center;justify-content:center;font-size:11px;font-weight:800;font-family:monospace;box-shadow:0 3px 10px rgba(0,82,204,0.35);">${stop.order}</div>`,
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

function MapController({
  mapFocus,
  mapBounds,
  mobileView,
  activeRole,
  onCitizenMapClick,
  onViewportChange,
}) {
  const map = useMap();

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
      const b = map.getBounds();
      onViewportChange({
        south: b.getSouth(),
        west: b.getWest(),
        north: b.getNorth(),
        east: b.getEast(),
      });
    },
    zoomend() {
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
    const b = map.getBounds();
    onViewportChange({
      south: b.getSouth(),
      west: b.getWest(),
      north: b.getNorth(),
      east: b.getEast(),
    });
  }, [map, onViewportChange]);

  useEffect(() => {
    if (!mapFocus || mapFocus.nonce === 0) return;
    map.flyTo(mapFocus.center, mapFocus.zoom, { duration: 0.7 });
  }, [map, mapFocus]);

  useEffect(() => {
    if (!mapBounds || mapBounds.nonce === 0) return;
    map.fitBounds(mapBounds.bounds, {
      padding: [48, 48],
      maxZoom: 15,
      animate: true,
    });
  }, [map, mapBounds]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      map.invalidateSize();
    }, 150);
    return () => window.clearTimeout(timer);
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
    fleet,
    roadCuts,
    wards,
    smartBinClusters,
    activeRole,
    setActiveRole,
    selectedWard,
    setSelectedWard,
    citizenDraftPin,
    setCitizenDraftPin,
    setIsReportDrawerOpen,
    optimizedRoute,
    selectedEntity,
    setSelectedEntity,
    mapLayers,
    toggleMapLayer,
    mapFocus,
    focusMap,
    mapBounds,
    liveStreamEnabled,
    mobileView,
    setMobileView,
    setMapViewportBounds,
    baseMapStyle,
    setBaseMapStyle,
    showSatLabels,
    setShowSatLabels,
    openCouncillorMailer,
    langMode,
  } = useCivic();

  const [showWardFilters, setShowWardFilters] = useState(false);
  const [showLayersMenu, setShowLayersMenu] = useState(false);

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

  // Google Maps pattern: preview Satellite tile when on street map, or Default street tile when in Satellite
  const layersButtonThumb =
    baseMapStyle === 'SATELLITE'
      ? MAP_STYLE_OPTIONS[0].thumbUrl
      : MAP_STYLE_OPTIONS[1].thumbUrl;

  const visibleReports = useMemo(
    () =>
      selectedWard === 'ALL'
        ? reports
        : reports.filter((r) => r.ward === selectedWard),
    [reports, selectedWard],
  );

  const visibleFleet = useMemo(
    () =>
      selectedWard === 'ALL'
        ? fleet
        : fleet.filter((f) => f.ward === selectedWard),
    [fleet, selectedWard],
  );

  const visibleClusters = useMemo(
    () =>
      selectedWard === 'ALL'
        ? smartBinClusters
        : smartBinClusters.filter((c) => c.ward === selectedWard),
    [smartBinClusters, selectedWard],
  );

  const handleWardSelect = (wardName) => {
    setSelectedWard(wardName);
    if (wardName === 'ALL') {
      focusMap(BENGALURU_CENTER, BENGALURU_DEFAULT_ZOOM);
      return;
    }
    const targetWard = wards.find((w) => w.wardName === wardName);
    if (targetWard) {
      focusMap(targetWard.center, 14);
    }
  };

  return (
    <div className="relative h-full w-full overflow-hidden bg-[#F5F5F3]">
      <div className="relative z-0 h-full min-h-dvh w-full isolate">
        <MapContainer
          center={BENGALURU_CENTER}
          zoom={BENGALURU_DEFAULT_ZOOM}
          zoomControl={false}
          scrollWheelZoom
          style={{ height: '100%', width: '100%' }}
          className="z-0 h-full w-full"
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
            setCitizenDraftPin(pin);
            setIsReportDrawerOpen(true);
            if (window.innerWidth < 1024) {
              setMobileView('PANEL');
            }
          }}
        />

        {/* Layer 4: Repeat Road-Digging Corridors */}
        {mapLayers.roadCuts &&
          roadCuts.map((corridor) => {
            const midpoint =
              corridor.coords[Math.floor(corridor.coords.length / 2)];
            const isRepeatOffender =
              corridor.digCount > 2 && corridor.windowMonths <= 12;
            const locked = Boolean(corridor.moratoriumLocked);

            return (
              <Fragment key={corridor.id}>
                <Polyline
                  positions={corridor.coords}
                  pathOptions={{
                    color: '#FFFFFF',
                    weight: 10,
                    opacity: 0.85,
                  }}
                />
                <Polyline
                  positions={corridor.coords}
                  pathOptions={{
                    color: locked
                      ? '#059669'
                      : isRepeatOffender
                        ? '#DC2626'
                        : '#D97706',
                    weight: 5,
                    dashArray: locked ? '6 6' : '10 8',
                    opacity: 0.95,
                  }}
                  eventHandlers={{
                    click: () =>
                      setSelectedEntity({ type: 'roadCut', id: corridor.id }),
                  }}
                />
                <Marker
                  position={midpoint}
                  icon={createCorridorDivIcon(corridor)}
                  eventHandlers={{
                    click: () =>
                      setSelectedEntity({ type: 'roadCut', id: corridor.id }),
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
                            locked
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : 'border-rose-200 bg-rose-50 text-rose-800'
                          }`}
                        >
                          {locked
                            ? '6M MORATORIUM ENFORCED'
                            : 'REPEAT DIG CORRIDOR'}
                        </span>
                        <span className="font-mono-data text-[10px] text-[#52525B]">
                          Ward {corridor.wardNumber}
                        </span>
                      </div>
                      <div className="font-semibold text-[#0A0A0A]">
                        {corridor.corridorName}
                      </div>
                      <div
                        className={`mt-1 text-[11px] font-medium ${
                          locked ? 'text-[#059669]' : 'text-[#DC2626]'
                        }`}
                      >
                        Dug {corridor.digCount} times in {corridor.windowMonths}{' '}
                        months ·{' '}
                        {locked
                          ? 'Permits frozen pending shared ducting'
                          : 'Moratorium Breach'}
                      </div>
                      <ul className="mt-2 space-y-1 border-t border-black/[0.06] pt-2">
                        {corridor.events.map((ev) => (
                          <li
                            key={ev.permitId}
                            className="flex items-center justify-between gap-2 text-[11px]"
                          >
                            <span className="text-[#0A0A0A]">{ev.agency}</span>
                            <span className="font-mono-data text-[#52525B]">
                              {ev.date}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </Popup>
                </Marker>
              </Fragment>
            );
          })}

        {/* Layer 3: Smart Bin Clusters (DBSCAN 150m) */}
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
                        {cluster.approved
                          ? 'BIN_APPROVED · 150M'
                          : 'RECOMMENDED BIN ZONE · 150M'}
                      </span>
                      <span className="font-mono-data text-[10px] text-[#52525B]">
                        {cluster.pinCount} Pins
                      </span>
                    </div>
                    <div className="font-semibold text-[#0A0A0A]">
                      {cluster.anchorStreet}
                    </div>
                    <div className="mt-1 text-[11px] text-[#52525B]">
                      Ward {cluster.wardNumber} · {cluster.ward} ·{' '}
                      <span className="font-mono-data font-semibold text-[#D97706]">
                        {cluster.overflowCount30d} overflows / 30d
                      </span>
                    </div>
                    <div className="mt-2 rounded-lg border border-black/[0.06] bg-[#F7F7F5] px-2.5 py-1.5 text-[11px] font-medium text-[#059669]">
                      {cluster.recommendation}
                    </div>
                  </div>
                </Popup>
              </Marker>
            </Fragment>
          ))}

        {/* Layer 2: Live Trucks & Milestones */}
        {mapLayers.fleet &&
          visibleFleet.map((truck) => {
            const color = getFleetColor(truck.status);
            const currentPos =
              truck.routeCoords[truck.currentIndex] || truck.routeCoords[0];
            const isSelected =
              selectedEntity?.type === 'truck' &&
              selectedEntity?.id === truck.id;

            return (
              <Fragment key={truck.id}>
                <Polyline
                  positions={truck.routeCoords}
                  pathOptions={{
                    color: '#0A0A0A',
                    weight: 2.5,
                    opacity: 0.25,
                  }}
                />
                {truck.routeCoords.map((coord, idx) => {
                  const isVisited =
                    Array.isArray(truck.visitedIndices) &&
                    truck.visitedIndices.includes(idx);
                  if (idx === truck.currentIndex) return null;
                  return (
                    <CircleMarker
                      key={`${truck.id}-wp-${idx}`}
                      center={coord}
                      radius={isVisited ? 5 : 3}
                      pathOptions={{
                        color: '#FFFFFF',
                        fillColor: isVisited ? '#059669' : color,
                        fillOpacity: isVisited ? 1 : 0.55,
                        weight: 1.5,
                      }}
                    >
                      {isVisited && (
                        <Popup
                  className="civic-popup"
                  autoPanPaddingTopLeft={[16, 110]}
                  autoPanPaddingBottomRight={[16, 140]}
                >
                          <div className="p-2.5 text-[11px] text-[#0A0A0A]">
                            <div className="font-mono-data font-semibold text-[#059669]">
                              DAILY PICKUP MILESTONE
                            </div>
                            <div className="text-[#52525B]">
                              {truck.id} · Waypoint #{idx + 1} verified
                            </div>
                          </div>
                        </Popup>
                      )}
                    </CircleMarker>
                  );
                })}
                <Marker
                  position={currentPos}
                  icon={createTruckDivIcon(
                    truck,
                    isSelected,
                    liveStreamEnabled,
                  )}
                  eventHandlers={{
                    click: () =>
                      setSelectedEntity({ type: 'truck', id: truck.id }),
                  }}
                >
                  <Popup
                  className="civic-popup"
                  autoPanPaddingTopLeft={[16, 110]}
                  autoPanPaddingBottomRight={[16, 140]}
                >
                    <div className="p-3 text-xs text-[#0A0A0A]">
                      <div className="mb-1 flex items-center justify-between gap-2">
                        <span className="font-mono-data font-semibold text-[#0A0A0A]">
                          {truck.id}
                        </span>
                        <span
                          className={`font-mono-data rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                            truck.status === 'ON_SCHEDULE'
                              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                              : truck.status === 'DELAYED_BY_35M'
                                ? 'border-amber-200 bg-amber-50 text-amber-800'
                                : 'border-rose-200 bg-rose-50 text-rose-800'
                          }`}
                        >
                          {formatFleetStatus(truck.status)}
                        </span>
                      </div>
                      <div className="text-[11px] text-[#52525B]">
                        {truck.routeName}
                      </div>
                      <div className="mt-1.5 grid grid-cols-2 gap-2 border-t border-black/[0.06] pt-2 text-[11px]">
                        <div>
                          <div className="text-[#52525B]">Driver</div>
                          <div className="font-medium text-[#0A0A0A]">
                            {truck.driverName}
                          </div>
                        </div>
                        <div>
                          <div className="text-[#52525B]">GPS Pings</div>
                          <div className="font-mono-data font-semibold text-[#0A0A0A]">
                            {truck.gpsVerifiedPings}/{truck.targetPings}
                          </div>
                        </div>
                      </div>
                      <div className="mt-1.5 text-[10px] text-[#52525B]">
                        Last ping:{' '}
                        <span className="font-mono-data text-[#0A0A0A]">
                          {formatIstTime(truck.lastPingAt)} IST
                        </span>
                      </div>
                      {truck.missedStreets.length > 0 && (
                        <div className="mt-2 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[11px] font-medium text-rose-800">
                          Missed: {truck.missedStreets.join(', ')}
                        </div>
                      )}
                    </div>
                  </Popup>
                </Marker>
              </Fragment>
            );
          })}

        {/* Layer 1: Citizen & Audit Reports */}
        {mapLayers.reports &&
          visibleReports.map((report) => {
            const isSelected =
              selectedEntity?.type === 'report' &&
              selectedEntity?.id === report.id;

            const badgeClass =
              report.status === 'VERIFIED_CLEAN'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                : report.status === 'REJECTED_MIXED'
                  ? 'border-black/10 bg-[#F7F7F5] text-[#52525B]'
                  : report.category === 'CD_DEBRIS'
                    ? 'border-amber-200 bg-amber-50 text-amber-800'
                    : 'border-rose-200 bg-rose-50 text-rose-800';

            return (
              <Marker
                key={report.id}
                position={[report.lat, report.lng]}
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
                      {report.streetName}
                    </div>
                    <div className="mt-0.5 text-[11px] text-[#52525B]">
                      Ward {report.wardNumber} · {report.ward} ·{' '}
                      {formatCategoryLabel(report.category)}
                    </div>
                    {report.source === 'CAMERA_FLAGGED' && (
                      <div className="font-mono-data mt-1 inline-block rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-800">
                        EDGE CAMERA FLAGGED · DPDP BLURRED
                      </div>
                    )}
                    {report.sealedEvidence && (
                      <div
                        className={`font-mono-data mt-1 inline-block rounded-md border px-1.5 py-0.5 text-[9px] font-semibold ${
                          (report.upvotes || 1) >= 2
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-amber-200 bg-amber-50 text-amber-800'
                        }`}
                      >
                        {(report.upvotes || 1) >= 2
                          ? 'UNSEALED WARD EVIDENCE (2+ SIGNALS)'
                          : 'SEALED EVIDENCE PACKET (OPENS AT 2 SIGNALS)'}
                      </div>
                    )}
                    <div className="mt-2 flex items-center justify-between border-t border-black/[0.06] pt-2 text-[11px]">
                      <span className="font-mono-data text-[#52525B]">
                        {report.upvotes} upvotes · {report.agency}
                      </span>
                      <span className="font-mono-data font-semibold text-[#D97706]">
                        {report.slaHoursRemaining > 0
                          ? `SLA ${report.slaHoursRemaining}h`
                          : 'CLOSED'}
                      </span>
                    </div>
                    {(report.escalatedToCouncillorCount || 0) > 0 && (
                      <div className="mt-1.5">
                        <span className="font-mono-data inline-block rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[10px] font-semibold text-[#1967D2]">
                          Escalated to Councillor ({report.escalatedToCouncillorCount})
                        </span>
                      </div>
                    )}
                    {report.status === 'OPEN' && (
                      <button
                        type="button"
                        onClick={() =>
                          openCouncillorMailer({ reportId: report.id })
                        }
                        className="mt-2 inline-flex w-full items-center justify-center gap-1 rounded-full bg-[#1A73E8] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#1557B0]"
                      >
                        Mail Councillor
                      </button>
                    )}
                    {report.status === 'VERIFIED_CLEAN' &&
                      report.beforePhoto &&
                      report.afterPhoto && (
                        <div className="mt-2 space-y-1.5 border-t border-black/[0.06] pt-2">
                          <div className="grid grid-cols-2 gap-1.5">
                            <div>
                              <div className="font-mono-data mb-0.5 text-[9px] font-semibold text-[#DC2626]">
                                BEFORE
                              </div>
                              <img
                                src={report.beforePhoto}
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
                                report.createdAt,
                                report.resolvedAt,
                              )}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                setActiveRole('AUDIT');
                                setSelectedWard('ALL');
                                setSelectedEntity({
                                  type: 'report',
                                  id: report.id,
                                });
                                setMobileView('PANEL');
                              }}
                              className="font-semibold text-[#0052CC] underline hover:text-[#0A0A0A]"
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

        {/* Optimized Shortest Fleet Route (#0052CC Civic Cobalt) */}
        {optimizedRoute && (
          <Fragment>
            <Polyline
              positions={optimizedRoute.coords}
              pathOptions={{
                color: '#FFFFFF',
                weight: 7,
                opacity: 0.8,
              }}
            />
            <Polyline
              positions={optimizedRoute.coords}
              pathOptions={{
                color: '#0052CC',
                weight: 4,
                dashArray: '8 6',
                opacity: 0.95,
              }}
            />
            {optimizedRoute.stops.map((stop) => (
              <Marker
                key={`opt-stop-${stop.id}-${stop.order}`}
                position={[stop.lat, stop.lng]}
                icon={createRouteStopDivIcon(stop)}
              >
                <Popup
                  className="civic-popup"
                  autoPanPaddingTopLeft={[16, 110]}
                  autoPanPaddingBottomRight={[16, 140]}
                >
                  <div className="p-3 text-xs text-[#0A0A0A]">
                    <div className="font-mono-data text-[10px] font-semibold text-[#0052CC]">
                      STOP #{stop.order} · {optimizedRoute.truckId}
                    </div>
                    <div className="mt-0.5 font-semibold text-[#0A0A0A]">
                      {stop.label}
                    </div>
                    <div className="font-mono-data mt-1 text-[11px] text-[#52525B]">
                      Leg: {stop.legKm} km · {stop.kind}
                    </div>
                  </div>
                </Popup>
              </Marker>
            ))}
          </Fragment>
        )}

        {/* Citizen Draft Report Pin (Click-to-Pin) */}
        {activeRole === 'CITIZEN' && citizenDraftPin && (
          <Marker
            position={[citizenDraftPin.lat, citizenDraftPin.lng]}
            icon={createDraftPinIcon()}
          >
            <Popup
                  className="civic-popup"
                  autoPanPaddingTopLeft={[16, 110]}
                  autoPanPaddingBottomRight={[16, 140]}
                >
              <div className="p-3 text-xs text-[#0A0A0A]">
                <div className="font-mono-data text-[10px] font-semibold text-[#059669]">
                  DRAFT CITIZEN PIN
                </div>
                <div className="font-mono-data mt-1 text-[#0A0A0A]">
                  {citizenDraftPin.lat.toFixed(5)},{' '}
                  {citizenDraftPin.lng.toFixed(5)}
                </div>
                <div className="mt-1 text-[11px] text-[#52525B]">
                  Source:{' '}
                  {citizenDraftPin.source === 'MAP_CLICK'
                    ? 'Map Click'
                    : citizenDraftPin.source === 'LIVE_CAMERA'
                      ? 'Live Camera GPS'
                      : citizenDraftPin.source === 'MAP_LOCKED'
                        ? 'Map-Locked GPS'
                        : 'Street Pin'}
                </div>
              </div>
            </Popup>
          </Marker>
        )}
      </MapContainer>
      </div>

      {/* Citizen Map Click Cue below floating map pills */}
      {activeRole === 'CITIZEN' && (
        <div className="pointer-events-none absolute top-[106px] left-[424px] z-20 hidden items-center gap-1.5 rounded-full bg-white px-3 py-1.5 text-[11px] font-medium text-[#202124] shadow-[0_1px_3px_rgba(60,64,67,0.3)] lg:inline-flex 2xl:top-[62px]">
          <MapPin className="h-3.5 w-3.5 text-[#188038]" aria-hidden="true" />
          <span>
            {citizenDraftPin
              ? `Pinned ${citizenDraftPin.lat.toFixed(4)}, ${citizenDraftPin.lng.toFixed(4)}`
              : tr('map_clickCue', langMode)}
          </span>
        </div>
      )}

      {/* Google Maps-Style Bottom-Left Layers Thumbnail + Civic Layer Pills */}
      <div
        className={`pointer-events-auto fixed bottom-10 left-3 z-20 max-w-[calc(100vw-68px)] flex-col gap-2 sm:bottom-6 sm:left-4 lg:bottom-4 lg:left-[424px] lg:flex lg:max-w-[calc(100vw-490px)] ${
          mobileView === 'PANEL' ? 'hidden' : 'flex'
        }`}
      >
        {/* Google Maps "Map Type & Civic Details" Popover */}
        {showLayersMenu && (
          <div
            role="dialog"
            aria-label="Map type and layers selector"
            className="w-[276px] max-w-[calc(100vw-72px)] rounded-2xl border border-[#DADCE0] bg-white p-3.5 text-[#202124] shadow-[0_6px_24px_rgba(60,64,67,0.28)] sm:w-[304px]"
          >
            <div className="mb-2.5 flex items-center justify-between">
              <span className="text-xs font-medium text-[#202124]">
                {tr('map_type', langMode)}
              </span>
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
                const styleLabel =
                  opt.id === 'DEFAULT'
                    ? tr('map_default', langMode)
                    : opt.id === 'SATELLITE'
                      ? tr('map_satellite', langMode)
                      : tr('map_streets', langMode);
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setBaseMapStyle(opt.id)}
                    aria-pressed={active}
                    className="flex flex-col items-center gap-1 text-center"
                  >
                    <div
                      className={`h-14 w-full overflow-hidden rounded-xl border-2 transition-all ${
                        active
                          ? 'border-[#1A73E8] ring-2 ring-[#1A73E8]/25'
                          : 'border-[#DADCE0] hover:border-[#80868B]'
                      }`}
                    >
                      <img
                        src={opt.thumbUrl}
                        alt=""
                        aria-hidden="true"
                        className="h-full w-full object-cover"
                      />
                    </div>
                    <span
                      className={`text-[11px] font-medium ${
                        active ? 'text-[#1A73E8]' : 'text-[#3C4043]'
                      }`}
                    >
                      {styleLabel}
                    </span>
                  </button>
                );
              })}
            </div>

            {baseMapStyle === 'SATELLITE' && (
              <label className="mt-2.5 flex cursor-pointer items-center gap-2 border-t border-[#E8EAED] pt-2.5 text-xs text-[#3C4043]">
                <input
                  type="checkbox"
                  checked={showSatLabels}
                  onChange={(e) => setShowSatLabels(e.target.checked)}
                  className="h-4 w-4 rounded border-[#DADCE0] accent-[#1A73E8]"
                />
                <span>{tr('map_satLabels', langMode)}</span>
              </label>
            )}

            <div className="mt-2.5 border-t border-[#E8EAED] pt-2.5">
              <div className="mb-1.5 text-[11px] font-medium text-[#70757A]">
                {tr('map_overlays', langMode)}
              </div>
              <div className="grid grid-cols-2 gap-1.5 text-[11px]">
                {[
                  { key: 'reports', label: tr('map_reports', langMode), color: '#D93025' },
                  { key: 'fleet', label: tr('map_trucks', langMode), color: '#188038' },
                  { key: 'clusters', label: tr('map_bins', langMode), color: '#92400E' },
                  { key: 'roadCuts', label: tr('map_roadCuts', langMode), color: '#D93025' },
                ].map((ov) => {
                  const enabled = Boolean(mapLayers[ov.key]);
                  return (
                    <button
                      key={ov.key}
                      type="button"
                      onClick={() => toggleMapLayer(ov.key)}
                      className={`inline-flex items-center gap-1.5 rounded-lg border px-2 py-1.5 text-left font-medium transition-colors ${
                        enabled
                          ? 'border-[#D2E3FC] bg-[#E8F0FE]/70 text-[#1967D2]'
                          : 'border-[#E8EAED] bg-[#F8F9FA] text-[#70757A]'
                      }`}
                    >
                      <span
                        className="h-2 w-2 shrink-0 rounded-full"
                        style={{
                          backgroundColor: enabled ? ov.color : '#9AA0A6',
                        }}
                      />
                      <span className="truncate">{ov.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Optional Ward Filter Popover Strip */}
        {showWardFilters && (
          <div className="flex flex-wrap items-center gap-1 rounded-2xl border border-[#DADCE0] bg-white p-1.5 shadow-[0_2px_10px_rgba(60,64,67,0.22)]">
            <button
              type="button"
              onClick={() => handleWardSelect('ALL')}
              className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                selectedWard === 'ALL'
                  ? 'bg-[#1A73E8] text-white'
                  : 'text-[#3C4043] hover:bg-[#F1F3F4]'
              }`}
            >
              {tr('map_allBengaluru', langMode)}
            </button>
            {wards.map((ward) => (
              <button
                key={ward.wardNumber}
                type="button"
                onClick={() => handleWardSelect(ward.wardName)}
                className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                  selectedWard === ward.wardName
                    ? 'bg-[#1A73E8] text-white'
                    : 'text-[#3C4043] hover:bg-[#F1F3F4]'
                }`}
              >
                W{ward.wardNumber} · {ward.wardName}
              </button>
            ))}
          </div>
        )}

        {/* Bottom Row: Iconic Google Maps Square Layers Button + Quick Filter Pills */}
        <div className="flex flex-wrap items-end gap-2">
          <button
            type="button"
            onClick={() => setShowLayersMenu((prev) => !prev)}
            aria-expanded={showLayersMenu}
            aria-label="Map layers and Satellite view"
            className={`group relative h-[72px] w-[72px] shrink-0 overflow-hidden rounded-xl border-2 bg-[#202124] shadow-[0_2px_8px_rgba(60,64,67,0.38)] transition-transform active:scale-95 ${
              showLayersMenu
                ? 'border-[#1A73E8] ring-2 ring-[#1A73E8]/35'
                : 'border-white hover:border-[#E8F0FE]'
            }`}
          >
            <img
              src={layersButtonThumb}
              alt="Toggle map layers and Satellite view"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-center gap-1 bg-gradient-to-t from-black/80 via-black/45 to-transparent px-1 pt-4 pb-1.5 text-white">
              <Layers className="h-3 w-3 shrink-0" aria-hidden="true" />
              <span className="truncate text-[10px] font-medium leading-tight tracking-tight drop-shadow">
                {tr('map_layers', langMode)}
              </span>
            </div>
          </button>

          <div className="flex flex-wrap items-center gap-1.5">
            <LayerPill
              active={mapLayers.reports}
              onClick={() => toggleMapLayer('reports')}
              icon={MapPin}
              accent="#D93025"
              label={tr('map_reports', langMode)}
            />
            <LayerPill
              active={mapLayers.fleet}
              onClick={() => toggleMapLayer('fleet')}
              icon={Truck}
              accent="#188038"
              label={tr('map_trucks', langMode)}
            />
            <LayerPill
              active={mapLayers.clusters}
              onClick={() => toggleMapLayer('clusters')}
              icon={Radar}
              accent="#92400E"
              label={tr('map_bins', langMode)}
            />
            <LayerPill
              active={mapLayers.roadCuts}
              onClick={() => toggleMapLayer('roadCuts')}
              icon={Construction}
              accent="#D93025"
              label={tr('map_roadCuts', langMode)}
            />
            <button
              type="button"
              onClick={() => setShowWardFilters((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium shadow-[0_1px_3px_rgba(60,64,67,0.28)] transition-colors ${
                selectedWard !== 'ALL' || showWardFilters
                  ? 'border-[#1A73E8] bg-[#1A73E8] text-white'
                  : 'border-[#DADCE0] bg-white text-[#202124] hover:bg-[#F8F9FA]'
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
                className="inline-flex items-center gap-1 rounded-full border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs font-medium text-[#202124] shadow-[0_1px_3px_rgba(60,64,67,0.28)] hover:bg-[#F8F9FA]"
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
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium shadow-md backdrop-blur-md transition-colors ${
        active
          ? 'border-black/10 bg-white/95 text-[#0A0A0A] hover:bg-[#F5F5F3]'
          : 'border-black/5 bg-white/60 text-[#52525B] line-through hover:bg-white/90'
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
