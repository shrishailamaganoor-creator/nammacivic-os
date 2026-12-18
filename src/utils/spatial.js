import {
  clustersDbscan,
  distance as turfDistance,
  featureCollection,
  point as turfPoint,
} from '@turf/turf';

import { isValidCoordPair } from './mobileSafe.js';

const CLUSTER_RADIUS_METERS = 150;
const MIN_CLUSTER_PINS = 2;

export function getLocalDateKey(dateInput = new Date()) {
  const date = dateInput instanceof Date ? dateInput : new Date(dateInput);
  if (Number.isNaN(date.getTime())) {
    const now = new Date();
    const pad = (n) => String(n).padStart(2, '0');
    return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  }
  const pad = (n) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

export function getLocalIsoTimestamp(date = new Date()) {
  const pad = (n) => String(n).padStart(2, '0');
  const offsetMinutes = -date.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absOffset = Math.abs(offsetMinutes);
  const offHours = pad(Math.floor(absOffset / 60));
  const offMins = pad(absOffset % 60);

  return (
    `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` +
    `T${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}` +
    `${sign}${offHours}:${offMins}`
  );
}

export function distanceMeters(lat1, lng1, lat2, lng2) {
  if (!isValidCoordPair(lat1, lng1) || !isValidCoordPair(lat2, lng2)) {
    return Infinity;
  }
  try {
    return turfDistance(
      turfPoint([Number(lng1), Number(lat1)]),
      turfPoint([Number(lng2), Number(lat2)]),
      { units: 'meters' },
    );
  } catch {
    return Infinity;
  }
}

export function distanceKilometers(lat1, lng1, lat2, lng2) {
  if (!isValidCoordPair(lat1, lng1) || !isValidCoordPair(lat2, lng2)) {
    return Infinity;
  }
  try {
    return turfDistance(
      turfPoint([Number(lng1), Number(lat1)]),
      turfPoint([Number(lng2), Number(lat2)]),
      { units: 'kilometers' },
    );
  } catch {
    return Infinity;
  }
}

export function formatDistanceCompact(meters) {
  if (!Number.isFinite(meters)) return '—';
  if (meters < 1000) return `${Math.round(meters)}m away`;
  return `${(meters / 1000).toFixed(1)} km away`;
}

export function estimateEtaMinutes(meters, speedKmh = 20) {
  if (!Number.isFinite(meters) || meters <= 0) return 1;
  const km = meters / 1000;
  return Math.max(1, Math.round((km / speedKmh) * 60));
}

export function severityToScore(severity, fallback = 6.5) {
  if (severity === 'HIGH') return 9.0;
  if (severity === 'MEDIUM') return 6.5;
  if (severity === 'LOW') return 3.5;
  const n = Number(fallback);
  return Number.isFinite(n) ? n : 6.5;
}

export function scoreToSeverity(score) {
  const n = Number(score);
  if (!Number.isFinite(n)) return 'MEDIUM';
  if (n >= 7.8) return 'HIGH';
  if (n >= 4.8) return 'MEDIUM';
  return 'LOW';
}

/**
 * Runs @turf/turf clustersDbscan (150m radius, minPoints 2) across active
 * OPEN / IN_PROGRESS reports to pin BIN_NEEDED infrastructure locations.
 */
export function computeInfrastructurePins(reports = [], approvedClusterIds = []) {
  const candidates = (reports || []).filter(
    (r) =>
      (r.status === 'OPEN' || r.status === 'IN_PROGRESS') &&
      r.category !== 'ILLEGAL_FEE' &&
      Number.isFinite(Number(r.lat)) &&
      Number.isFinite(Number(r.lng)),
  );

  if (candidates.length < MIN_CLUSTER_PINS) return [];

  const fc = featureCollection(
    candidates.map((r) =>
      turfPoint([Number(r.lng), Number(r.lat)], { report: r }),
    ),
  );

  const clustered = clustersDbscan(fc, CLUSTER_RADIUS_METERS / 1000, {
    units: 'kilometers',
    minPoints: MIN_CLUSTER_PINS,
  });

  const groups = new Map();
  for (const feature of clustered.features) {
    const clusterIdx = feature.properties?.cluster;
    if (clusterIdx === undefined || clusterIdx === null) continue;
    if (!groups.has(clusterIdx)) {
      groups.set(clusterIdx, []);
    }
    groups.get(clusterIdx).push(feature.properties.report);
  }

  const approvedSet = new Set(approvedClusterIds);
  const pins = [];

  for (const component of groups.values()) {
    if (component.length < MIN_CLUSTER_PINS) continue;

    const centerLat =
      component.reduce((sum, item) => sum + Number(item.lat), 0) / component.length;
    const centerLng =
      component.reduce((sum, item) => sum + Number(item.lng), 0) / component.length;
    const totalConfirmations = component.reduce(
      (sum, item) => sum + (item.confirmations || item.upvotes || 1),
      0,
    );
    const highSeverityCount = component.filter(
      (item) => item.severity === 'HIGH' || Number(item.severityScore) >= 7.8,
    ).length;

    const sorted = [...component].sort(
      (a, b) =>
        (b.confirmations || b.upvotes || 1) - (a.confirmations || a.upvotes || 1),
    );
    const lead = sorted[0];
    const stableKey = [...component]
      .map((r) => r.id)
      .sort()[0]
      .slice(-4);
    const id = `BIN-${lead.wardNumber || 'BLR'}-${stableKey}`;
    const approved = approvedSet.has(id);

    let requiredCapacity = '240L Twin-Bin Station';
    if (component.length >= 5 || highSeverityCount >= 2) {
      requiredCapacity = '1,100L Underground Compactor';
    } else if (component.length >= 3) {
      requiredCapacity = '660L Smart Sensor Bin';
    }

    pins.push({
      id,
      type: approved ? 'BIN_APPROVED' : 'BIN_NEEDED',
      status: approved ? 'BIN_APPROVED' : 'BIN_NEEDED',
      ward: lead.ward || 'Bengaluru',
      wardNumber: lead.wardNumber || 'LIVE',
      address: lead.address || lead.streetName || 'Cluster Centroid',
      anchorStreet: lead.address || lead.streetName || 'Cluster Centroid',
      lat: Number(centerLat.toFixed(6)),
      lng: Number(centerLng.toFixed(6)),
      radiusMeters: CLUSTER_RADIUS_METERS,
      pinCount: component.length,
      reportCount: component.length,
      highSeverityCount,
      totalUpvotes: totalConfirmations,
      reportIds: component.map((r) => r.id),
      approved,
      requiredCapacity,
      recommendation: `Install ${requiredCapacity}`,
    });
  }

  return pins.sort((a, b) => b.reportCount - a.reportCount);
}

/**
 * Alias kept for map/UI callers.
 */
export function computeSmartBinClusters(reports, approvedClusterIds = []) {
  return computeInfrastructurePins(reports, approvedClusterIds);
}

/**
 * Computes ward-by-ward vehicle & worker allocations dynamically from live OPEN reports
 * and computed infrastructure pins (zero hardcoded dummy numbers).
 */
export function computeDynamicWardAllocations(
  reports = [],
  infrastructurePins = [],
  wardsGeo = [],
) {
  const byWard = new Map();

  for (const w of wardsGeo) {
    byWard.set(w.wardName, {
      wardName: w.wardName,
      wardNumber: w.wardNumber,
      zone: w.zone || 'Bengaluru',
      center: w.center,
      councillorName: w.councillorName,
      councillorEmail: w.councillorEmail,
      bbmpNodalEmail: w.bbmpNodalEmail,
      wardOfficePhone: w.wardOfficePhone,
      statutoryMonthlyFeeInr: w.statutoryMonthlyFeeInr || 60,
      openCount: 0,
      inProgressCount: 0,
      resolvedCount: 0,
      highSeverityCount: 0,
      totalReports: 0,
      totalConfirmations: 0,
      resolutionMinutes: [],
      binsPinned: 0,
      binsNeeded: 0,
      binsApproved: 0,
    });
  }

  for (const r of reports) {
    const wardName = r.ward || 'Live GPS Zone';
    if (!byWard.has(wardName)) {
      byWard.set(wardName, {
        wardName,
        wardNumber: r.wardNumber || 'LIVE',
        zone: 'Live Field Zone',
        center: [Number(r.lat) || 12.9716, Number(r.lng) || 77.6412],
        councillorName: `${wardName} Ward Office`,
        councillorEmail: `ward.${wardName.toLowerCase().replace(/\s+/g, '')}@bbmp.gov.in`,
        bbmpNodalEmail: `aee.${wardName.toLowerCase().replace(/\s+/g, '')}@bbmp.gov.in`,
        wardOfficePhone: '+91 80 2266 0000',
        statutoryMonthlyFeeInr: 60,
        openCount: 0,
        inProgressCount: 0,
        resolvedCount: 0,
        highSeverityCount: 0,
        totalReports: 0,
        totalConfirmations: 0,
        resolutionMinutes: [],
        binsPinned: 0,
        binsNeeded: 0,
        binsApproved: 0,
      });
    }

    const row = byWard.get(wardName);
    row.totalReports += 1;
    row.totalConfirmations += Number(r.confirmations || r.upvotes || 1);

    if (r.status === 'RESOLVED' || r.status === 'VERIFIED_CLEAN') {
      row.resolvedCount += 1;
      const start = new Date(r.timestamp || r.createdAt).getTime();
      const end = new Date(r.resolvedAt).getTime();
      if (!Number.isNaN(start) && !Number.isNaN(end) && end >= start) {
        row.resolutionMinutes.push(Math.max(1, Math.round((end - start) / 60000)));
      }
    } else if (r.status === 'IN_PROGRESS') {
      row.inProgressCount += 1;
      if (r.severity === 'HIGH' || Number(r.severityScore) >= 7.8) {
        row.highSeverityCount += 1;
      }
    } else {
      row.openCount += 1;
      if (r.severity === 'HIGH' || Number(r.severityScore) >= 7.8) {
        row.highSeverityCount += 1;
      }
    }
  }

  for (const pin of infrastructurePins) {
    const row = byWard.get(pin.ward);
    if (!row) continue;
    row.binsPinned += 1;
    if (pin.approved) {
      row.binsApproved += 1;
    } else {
      row.binsNeeded += 1;
    }
  }

  const rows = [];
  for (const row of byWard.values()) {
    const activeCount = row.openCount + row.inProgressCount;
    const vehiclesRequired = activeCount === 0 ? 0 : Math.ceil(activeCount / 4);
    const nonHighActive = Math.max(0, activeCount - row.highSeverityCount);
    const workersRequired =
      activeCount === 0 ? 0 : row.highSeverityCount * 2 + nonHighActive;

    const closureRatePct =
      row.totalReports > 0
        ? Math.round((row.resolvedCount / row.totalReports) * 100)
        : 0;

    let avgResolutionLabel = '—';
    if (row.resolutionMinutes.length > 0) {
      const avgM = Math.round(
        row.resolutionMinutes.reduce((a, b) => a + b, 0) /
          row.resolutionMinutes.length,
      );
      const h = Math.floor(avgM / 60);
      const m = avgM % 60;
      avgResolutionLabel = h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
    } else if (activeCount > 0) {
      avgResolutionLabel = `${activeCount} open`;
    }

    rows.push({
      ...row,
      activeCount,
      vehiclesRequired,
      workersRequired,
      closureRatePct,
      avgResolutionLabel,
    });
  }

  return rows.sort((a, b) => {
    if (b.activeCount !== a.activeCount) return b.activeCount - a.activeCount;
    if (b.resolvedCount !== a.resolvedCount) return b.resolvedCount - a.resolvedCount;
    return String(a.wardName).localeCompare(String(b.wardName));
  });
}

/**
 * Finds the nearest unresolved (OPEN) report from the worker's GPS position.
 */
export function findNearestOpenReport(workerLat, workerLng, reports = []) {
  if (!Number.isFinite(Number(workerLat)) || !Number.isFinite(Number(workerLng))) {
    return null;
  }
  const openList = (reports || []).filter(
    (r) =>
      r.status === 'OPEN' &&
      Number.isFinite(Number(r.lat)) &&
      Number.isFinite(Number(r.lng)),
  );
  if (openList.length === 0) return null;

  let nearest = null;
  let minMeters = Infinity;

  for (const r of openList) {
    const d = distanceMeters(workerLat, workerLng, r.lat, r.lng);
    if (d < minMeters) {
      minMeters = d;
      nearest = r;
    }
  }

  if (!nearest) return null;
  return {
    report: nearest,
    distanceMeters: Math.round(minMeters),
    distanceLabel: formatDistanceCompact(minMeters),
    etaMinutes: estimateEtaMinutes(minMeters),
  };
}

export function computeIssueHotspotClusters(
  reports,
  { radiusMeters = 350, minPoints = 2 } = {},
) {
  const candidates = (reports || []).filter(
    (r) => r?.status === 'OPEN' && isValidCoordPair(r?.lat, r?.lng),
  );
  if (candidates.length < minPoints) return [];

  let clustered;
  try {
    const fc = featureCollection(
      candidates.map((r) => turfPoint([Number(r.lng), Number(r.lat)], { report: r })),
    );
    clustered = clustersDbscan(fc, radiusMeters / 1000, {
      units: 'kilometers',
      minPoints,
    });
  } catch {
    return [];
  }

  const groups = new Map();
  for (const feature of clustered.features) {
    const clusterIdx = feature.properties?.cluster;
    if (clusterIdx === undefined || clusterIdx === null) continue;
    if (!groups.has(clusterIdx)) groups.set(clusterIdx, []);
    groups.get(clusterIdx).push(feature.properties.report);
  }

  const result = [];
  for (const component of groups.values()) {
    if (component.length < minPoints) continue;
    const centerLat =
      component.reduce((s, r) => s + Number(r.lat), 0) / component.length;
    const centerLng =
      component.reduce((s, r) => s + Number(r.lng), 0) / component.length;
    const avgSeverity = Number(
      (
        component.reduce(
          (s, r) => s + severityToScore(r.severity, r.severityScore),
          0,
        ) / component.length
      ).toFixed(1),
    );
    const totalUpvotes = component.reduce(
      (s, r) => s + (r.confirmations || r.upvotes || 1),
      0,
    );
    const lead = [...component].sort(
      (a, b) =>
        severityToScore(b.severity, b.severityScore) * 10 +
        (b.confirmations || b.upvotes || 1) -
        (severityToScore(a.severity, a.severityScore) * 10 +
          (a.confirmations || a.upvotes || 1)),
    )[0];
    result.push({
      id: `HOTSPOT-${lead.wardNumber || 'BLR'}-${lead.id.slice(-4)}`,
      ward: lead.ward,
      wardNumber: lead.wardNumber || 'LIVE',
      anchorStreet: lead.address || lead.streetName,
      dominantCategory: lead.category,
      lat: Number(centerLat.toFixed(6)),
      lng: Number(centerLng.toFixed(6)),
      radiusMeters,
      pinCount: component.length,
      avgSeverity,
      totalUpvotes,
      reportIds: component.map((r) => r.id),
    });
  }

  return result.sort(
    (a, b) =>
      b.avgSeverity * b.pinCount +
      b.totalUpvotes -
      (a.avgSeverity * a.pinCount + a.totalUpvotes),
  );
}

export function formatIstTime(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  try {
    return date.toLocaleTimeString('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    const ist = new Date(date.getTime() + 330 * 60000);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}:${pad(ist.getUTCSeconds())}`;
  }
}

export function formatCategoryLabel(category) {
  switch (category) {
    case 'BLACKSPOT':
    case 'GARBAGE_BLACKSPOT':
      return 'Garbage Blackspot';
    case 'OVERFLOWING_BIN':
      return 'Overflowing Bin';
    case 'CONSTRUCTION_DEBRIS':
    case 'CD_DEBRIS':
      return 'Construction Debris';
    case 'WATERLOGGED_POTHOLE':
      return 'Waterlogged Pothole';
    case 'OVERFLOWING_DRAIN':
      return 'Overflowing Storm Drain';
    case 'BROKEN_STREETLIGHT':
      return 'Broken Streetlight';
    case 'DUG_ROAD':
      return 'Dug Road / Trench';
    case 'ILLEGAL_FEE':
      return 'Illegal Fee Demand';
    case 'NONE':
      return 'Clear';
    default:
      return String(category || 'Civic Issue');
  }
}

export function formatResolutionDuration(createdAt, resolvedAt) {
  if (!createdAt || !resolvedAt) return 'Pending';
  const start = new Date(createdAt).getTime();
  const end = new Date(resolvedAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 'Resolved';
  const totalMins = Math.max(1, Math.round((end - start) / 60000));
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours === 0) return `${mins}m`;
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

export function computeWardBounds(ward, reports = []) {
  const points = [];
  if (Array.isArray(ward?.center) && isValidCoordPair(ward.center[0], ward.center[1])) {
    points.push([Number(ward.center[0]), Number(ward.center[1])]);
  }

  for (const r of reports) {
    if (r?.ward === ward?.wardName && isValidCoordPair(r.lat, r.lng)) {
      points.push([Number(r.lat), Number(r.lng)]);
    }
  }

  if (points.length === 0) {
    return [
      [12.926, 77.586],
      [12.938, 77.598],
    ];
  }

  let minLat = Infinity;
  let maxLat = -Infinity;
  let minLng = Infinity;
  let maxLng = -Infinity;

  for (const [lat, lng] of points) {
    if (lat < minLat) minLat = lat;
    if (lat > maxLat) maxLat = lat;
    if (lng < minLng) minLng = lng;
    if (lng > maxLng) maxLng = lng;
  }

  const pad = 0.006;
  return [
    [minLat - pad, minLng - pad],
    [maxLat + pad, maxLng + pad],
  ];
}

export function computeWardLeaderboard(wardsGeo = [], reports = []) {
  const allocations = computeDynamicWardAllocations(reports, [], wardsGeo);
  return allocations
    .filter((w) => w.totalReports > 0)
    .map((w) => {
      const wardGeo = wardsGeo.find((wg) => wg.wardName === w.wardName);
      return {
        wardNumber: w.wardNumber,
        wardName: w.wardName,
        zone: w.zone,
        openCount: w.openCount + w.inProgressCount,
        verifiedCount: w.resolvedCount,
        totalCount: w.totalReports,
        cleanSharePct: w.closureRatePct,
        dynamicPickupPct: w.closureRatePct,
        avgResolutionLabel: w.avgResolutionLabel,
        bounds: computeWardBounds(wardGeo || { wardName: w.wardName, center: w.center }, reports),
      };
    })
    .sort((a, b) => {
      if (b.cleanSharePct !== a.cleanSharePct) return b.cleanSharePct - a.cleanSharePct;
      return b.verifiedCount - a.verifiedCount;
    });
}

export function matchesSearchAndBounds({
  textParts = [],
  lat,
  lng,
  searchQuery = '',
  filterByMapBounds = false,
  mapViewportBounds = null,
}) {
  const q = searchQuery.trim().toLowerCase();
  if (q) {
    const haystack = textParts.filter(Boolean).join(' ').toLowerCase();
    if (!haystack.includes(q)) return false;
  }

  if (
    filterByMapBounds &&
    mapViewportBounds &&
    typeof lat === 'number' &&
    typeof lng === 'number'
  ) {
    if (
      lat < mapViewportBounds.south ||
      lat > mapViewportBounds.north ||
      lng < mapViewportBounds.west ||
      lng > mapViewportBounds.east
    ) {
      return false;
    }
  }

  return true;
}

export function detectWardAndStreetFromCoords(
  lat,
  lng,
  wards = [],
  streetPresets = [],
) {
  let nearestWard = wards[0] || {
    wardName: 'Mahadevapura',
    wardNumber: 82,
    center: [12.9856, 77.7289],
  };
  let bestWardDist = Infinity;

  for (const w of wards) {
    if (!Array.isArray(w.center)) continue;
    const d = distanceMeters(lat, lng, w.center[0], w.center[1]);
    if (d < bestWardDist) {
      bestWardDist = d;
      nearestWard = w;
    }
  }

  let nearestStreet = null;
  let bestStreetDist = Infinity;
  for (const preset of streetPresets) {
    const d = distanceMeters(lat, lng, preset.lat, preset.lng);
    if (d < bestStreetDist) {
      bestStreetDist = d;
      nearestStreet = preset;
    }
  }

  const streetName =
    nearestStreet && bestStreetDist <= 900
      ? nearestStreet.streetName
      : `${nearestWard.wardName} (${Number(lat).toFixed(4)}, ${Number(lng).toFixed(4)})`;

  return {
    ward: nearestWard.wardName,
    wardNumber: nearestWard.wardNumber,
    streetName,
    matchedPresetId:
      nearestStreet && bestStreetDist <= 1200 ? nearestStreet.id : null,
  };
}

export function getSpreadMarkerPositions(reports = []) {
  const buckets = new Map();
  for (const r of reports) {
    if (!r?.id || !isValidCoordPair(r.lat, r.lng)) continue;
    const key = `${Math.round(Number(r.lat) * 3600)}:${Math.round(Number(r.lng) * 3600)}`;
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(r);
  }

  const positions = new Map();
  for (const group of buckets.values()) {
    if (group.length <= 1) {
      for (const r of group) {
        positions.set(r.id, [Number(r.lat), Number(r.lng)]);
      }
      continue;
    }
    const radiusLat = 0.00022;
    const radiusLng = 0.00024;
    group.forEach((r, idx) => {
      const angle = (2 * Math.PI * idx) / group.length - Math.PI / 2;
      positions.set(r.id, [
        Number(r.lat) + Math.sin(angle) * radiusLat,
        Number(r.lng) + Math.cos(angle) * radiusLng,
      ]);
    });
  }
  return positions;
}
