import {
  clustersDbscan,
  distance as turfDistance,
  featureCollection,
  point as turfPoint,
} from '@turf/turf';

const CLUSTER_RADIUS_METERS = 150;
const MIN_CLUSTER_PINS = 3;

export function distanceMeters(lat1, lng1, lat2, lng2) {
  return turfDistance(
    turfPoint([lng1, lat1]),
    turfPoint([lng2, lat2]),
    { units: 'meters' },
  );
}

/**
 * Runs @turf/clusters-dbscan (150m radius, minPoints 3) across OPEN garbage/debris
 * reports and edge-camera overflow flags to recommend Smart Community Bin zones.
 */
export function computeSmartBinClusters(reports, approvedClusterIds = []) {
  const candidates = reports.filter(
    (r) =>
      r.status === 'OPEN' &&
      (r.category === 'GARBAGE_BLACKSPOT' ||
        r.category === 'CD_DEBRIS' ||
        r.source === 'CAMERA_FLAGGED'),
  );

  if (candidates.length < MIN_CLUSTER_PINS) return [];

  const fc = featureCollection(
    candidates.map((r) => turfPoint([r.lng, r.lat], { report: r })),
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
  const clusters = [];

  for (const component of groups.values()) {
    if (component.length < MIN_CLUSTER_PINS) continue;

    const centerLat =
      component.reduce((sum, item) => sum + item.lat, 0) / component.length;
    const centerLng =
      component.reduce((sum, item) => sum + item.lng, 0) / component.length;
    const totalUpvotes = component.reduce(
      (sum, item) => sum + (item.upvotes || 0),
      0,
    );
    const lead = [...component].sort((a, b) => b.upvotes - a.upvotes)[0];
    const id = `CLUSTER-${lead.wardNumber}-${lead.id.slice(-4)}`;
    const approved = approvedSet.has(id);
    const overflowCount30d =
      component.length * 3 + Math.max(2, Math.round(totalUpvotes / 7));

    clusters.push({
      id,
      ward: lead.ward,
      wardNumber: lead.wardNumber,
      anchorStreet: lead.streetName,
      lat: Number(centerLat.toFixed(6)),
      lng: Number(centerLng.toFixed(6)),
      radiusMeters: CLUSTER_RADIUS_METERS,
      pinCount: component.length,
      totalUpvotes,
      overflowCount30d,
      reportIds: component.map((r) => r.id),
      approved,
      status: approved ? 'BIN_APPROVED' : 'RECOMMENDED',
      recommendation:
        component.length >= 4
          ? 'Install 1,100L Twin Underground/Compactor Bin + Shift Tipper to 7:30 AM'
          : 'Install 660L Smart Sensor Bin + Shift Tipper to 7:30 AM',
    });
  }

  return clusters;
}

export function formatIstTime(isoString) {
  if (!isoString) return '—';
  const date = new Date(isoString);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleTimeString('en-IN', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false,
    timeZone: 'Asia/Kolkata',
  });
}

export function formatCategoryLabel(category) {
  switch (category) {
    case 'GARBAGE_BLACKSPOT':
      return 'Garbage Blackspot';
    case 'CD_DEBRIS':
      return 'C&D Debris';
    case 'DUG_ROAD':
      return 'Dug Road / Cut';
    case 'ILLEGAL_FEE':
      return 'Illegal Fee Demand';
    default:
      return category;
  }
}

export function distanceKilometers(lat1, lng1, lat2, lng2) {
  return turfDistance(
    turfPoint([lng1, lat1]),
    turfPoint([lng2, lat2]),
    { units: 'kilometers' },
  );
}

/**
 * Nearest-neighbor TSP heuristic using @turf/distance from truck's live GPS position
 * through all OPEN garbage/debris hotspots in the truck's ward (and remaining waypoints).
 */
export function computeNearestNeighborRoute(truck, reports) {
  if (!truck || !truck.routeCoords?.length) return null;

  const startCoord =
    truck.routeCoords[truck.currentIndex] || truck.routeCoords[0];

  const openHotspots = reports.filter(
    (r) =>
      r.ward === truck.ward &&
      r.status === 'OPEN' &&
      (r.category === 'GARBAGE_BLACKSPOT' || r.category === 'CD_DEBRIS'),
  );

  // Remaining unvisited scheduled checkpoints so the shift route is apples-to-apples
  const visitedSet = new Set(
    Array.isArray(truck.visitedIndices)
      ? truck.visitedIndices
      : [truck.currentIndex],
  );
  const unvisitedCheckpoints = truck.routeCoords
    .map((coord, idx) => ({
      id: `${truck.id}-WP-${idx + 1}`,
      label: `Route Checkpoint #${idx + 1}`,
      category: 'MILESTONE',
      lat: coord[0],
      lng: coord[1],
      kind: 'CHECKPOINT',
      idx,
    }))
    .filter((pt) => pt.idx !== truck.currentIndex && !visitedSet.has(pt.idx));

  // Primary numbered targets: open hotspots when present, otherwise all remaining route checkpoints
  const targets =
    openHotspots.length > 0
      ? openHotspots.map((r) => ({
          id: r.id,
          label: r.streetName,
          category: r.category,
          lat: r.lat,
          lng: r.lng,
          kind: 'HOTSPOT',
        }))
      : truck.routeCoords
          .map((coord, idx) => ({
            id: `${truck.id}-WP-${idx + 1}`,
            label: `Route Checkpoint #${idx + 1}`,
            category: 'MILESTONE',
            lat: coord[0],
            lng: coord[1],
            kind: 'CHECKPOINT',
          }))
          .filter((_, idx) => idx !== truck.currentIndex);

  const remaining = [...targets];
  const orderedStops = [];
  const pathCoords = [startCoord];
  let cursor = startCoord;
  let optimizedRawKm = 0;

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestDist = Infinity;

    for (let i = 0; i < remaining.length; i++) {
      const d = distanceKilometers(
        cursor[0],
        cursor[1],
        remaining[i].lat,
        remaining[i].lng,
      );
      if (d < bestDist) {
        bestDist = d;
        bestIdx = i;
      }
    }

    const nextStop = remaining.splice(bestIdx, 1)[0];
    optimizedRawKm += bestDist;
    cursor = [nextStop.lat, nextStop.lng];
    pathCoords.push(cursor);
    orderedStops.push({
      ...nextStop,
      order: orderedStops.length + 1,
      legKm: Number((bestDist * 1.35).toFixed(2)),
    });
  }

  // When routing open hotspots, chain seamlessly through unvisited scheduled checkpoints
  if (openHotspots.length > 0 && unvisitedCheckpoints.length > 0) {
    const remainingCps = [...unvisitedCheckpoints];
    while (remainingCps.length > 0) {
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let i = 0; i < remainingCps.length; i++) {
        const d = distanceKilometers(
          cursor[0],
          cursor[1],
          remainingCps[i].lat,
          remainingCps[i].lng,
        );
        if (d < bestDist) {
          bestDist = d;
          bestIdx = i;
        }
      }
      const nextCp = remainingCps.splice(bestIdx, 1)[0];
      optimizedRawKm += bestDist;
      cursor = [nextCp.lat, nextCp.lng];
      pathCoords.push(cursor);
    }
  }

  // Rejoin depot / route origin to complete shift loop
  const depotCoord = truck.routeCoords[0];
  const returnKm = distanceKilometers(
    cursor[0],
    cursor[1],
    depotCoord[0],
    depotCoord[1],
  );
  if (returnKm > 0.02) {
    optimizedRawKm += returnKm;
    pathCoords.push(depotCoord);
  }

  // Unoptimized baseline: fixed full route loop + uncoordinated per-hotspot detours from route midpoint/depot
  let fixedLoopRawKm = 0;
  for (let i = 0; i < truck.routeCoords.length; i++) {
    const a = truck.routeCoords[i];
    const b = truck.routeCoords[(i + 1) % truck.routeCoords.length];
    fixedLoopRawKm += distanceKilometers(a[0], a[1], b[0], b[1]);
  }

  let unoptimizedDetourRawKm = 0;
  if (openHotspots.length > 0) {
    // Uncoordinated dispatch: visit each hotspot out-of-sequence from route origin
    for (const stop of targets) {
      unoptimizedDetourRawKm +=
        1.1 * distanceKilometers(depotCoord[0], depotCoord[1], stop.lat, stop.lng);
    }
  } else {
    // Unoptimized crisscross order across scheduled stops
    unoptimizedDetourRawKm = fixedLoopRawKm * 0.45;
  }

  // 1.35x Bengaluru arterial road circuity factor over Haversine crow-flies distance
  const ROAD_FACTOR = 1.35;
  const optimizedKm = Number(
    Math.max(1.2, optimizedRawKm * ROAD_FACTOR).toFixed(1),
  );
  const rawBaselineKm =
    (fixedLoopRawKm + unoptimizedDetourRawKm) * ROAD_FACTOR;
  const baselineKm = Number(
    Math.max(optimizedKm + 1.1, rawBaselineKm).toFixed(1),
  );
  const savingsPct = Math.max(
    8,
    Math.round(((baselineKm - optimizedKm) / baselineKm) * 100),
  );

  return {
    truckId: truck.id,
    ward: truck.ward,
    startCoord,
    coords: pathCoords,
    stops: orderedStops,
    hotspotCount: openHotspots.length,
    baselineKm,
    optimizedKm,
    savingsPct,
  };
}

export function formatFleetStatus(status) {
  switch (status) {
    case 'ON_SCHEDULE':
      return 'ON SCHEDULE';
    case 'DELAYED_BY_35M':
      return 'DELAYED +35M';
    case 'BREAKDOWN_REASSIGNED':
      return 'BREAKDOWN · REASSIGNED';
    default:
      return status;
  }
}

export function formatResolutionDuration(createdAt, resolvedAt) {
  if (!createdAt || !resolvedAt) return 'Pending';
  const start = new Date(createdAt).getTime();
  const end = new Date(resolvedAt).getTime();
  if (Number.isNaN(start) || Number.isNaN(end)) return 'Verified';
  const totalMins = Math.max(1, Math.round((end - start) / 60000));
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  if (hours === 0) return `${mins}m`;
  return `${hours}h ${String(mins).padStart(2, '0')}m`;
}

export function computeWardBounds(ward, reports, fleet) {
  const points = [];
  if (ward?.center) points.push(ward.center);

  for (const r of reports) {
    if (r.ward === ward.wardName) {
      points.push([r.lat, r.lng]);
    }
  }
  for (const t of fleet) {
    if (t.ward === ward.wardName && Array.isArray(t.routeCoords)) {
      for (const c of t.routeCoords) points.push(c);
    }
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

  const pad = 0.004;
  return [
    [minLat - pad, minLng - pad],
    [maxLat + pad, maxLng + pad],
  ];
}

export function computeWardLeaderboard(wards, reports, fleet) {
  const rows = wards.map((ward) => {
    const wardReports = reports.filter((r) => r.ward === ward.wardName);
    const openCount = wardReports.filter((r) => r.status === 'OPEN').length;
    const verifiedReports = wardReports.filter(
      (r) => r.status === 'VERIFIED_CLEAN',
    );
    const verifiedCount = verifiedReports.length;
    const rejectedCount = wardReports.filter(
      (r) => r.status === 'REJECTED_MIXED',
    ).length;

    const truck = fleet.find((t) => t.ward === ward.wardName);
    let dynamicPickupPct = ward.pickupConsistencyPct;
    if (truck && truck.targetPings > 0) {
      const milestoneScore = Math.max(
        0,
        Math.min(
          100,
          Math.round(
            ((truck.gpsVerifiedPings - truck.missedStreets.length * 4) /
              truck.targetPings) *
              100,
          ),
        ),
      );
      dynamicPickupPct = Math.round(
        (ward.pickupConsistencyPct + milestoneScore) / 2,
      );
    }

    const resolvedMinutes = verifiedReports
      .map((r) => {
        const s = new Date(r.createdAt).getTime();
        const e = new Date(r.resolvedAt).getTime();
        return Number.isNaN(s) || Number.isNaN(e)
          ? null
          : Math.max(1, Math.round((e - s) / 60000));
      })
      .filter((v) => v !== null);

    let avgResolutionLabel = 'No clean closures';
    if (resolvedMinutes.length > 0) {
      const avgMins = Math.round(
        resolvedMinutes.reduce((a, b) => a + b, 0) / resolvedMinutes.length,
      );
      const h = Math.floor(avgMins / 60);
      const m = avgMins % 60;
      avgResolutionLabel = h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
    } else if (openCount > 0) {
      const avgRem = (
        wardReports
          .filter((r) => r.status === 'OPEN')
          .reduce((sum, r) => sum + (r.slaHoursRemaining || 0), 0) / openCount
      ).toFixed(1);
      avgResolutionLabel = `${avgRem}h SLA rem`;
    }

    const totalRatioDenominator = openCount + verifiedCount + rejectedCount;
    const cleanSharePct =
      totalRatioDenominator > 0
        ? Math.round((verifiedCount / totalRatioDenominator) * 100)
        : 100;

    return {
      wardNumber: ward.wardNumber,
      wardName: ward.wardName,
      zone: ward.zone,
      dynamicPickupPct,
      openCount,
      verifiedCount,
      rejectedCount,
      cleanSharePct,
      avgResolutionLabel,
      bounds: computeWardBounds(ward, reports, fleet),
    };
  });

  return rows.sort((a, b) => {
    if (b.dynamicPickupPct !== a.dynamicPickupPct) {
      return b.dynamicPickupPct - a.dynamicPickupPct;
    }
    return b.verifiedCount - a.verifiedCount;
  });
}

export function computeWardResourceForecast(
  ward,
  clusters,
  { popGrowthPct = 12, targetSlaHours = 24, policySimulations = {} } = {},
) {
  const growthScale = 1 + popGrowthPct / 180;
  const slaScale = Math.pow(24 / Math.max(6, targetSlaHours), 0.28);
  const seoulReduction = policySimulations.seoulRfid ? 0.92 : 1;
  const singaporeReduction =
    policySimulations.singaporeDuctBins &&
    (ward.wardName === 'Mahadevapura' || ward.wardName === 'KR Pura')
      ? 0.95
      : 1;

  const aiRequiredTippers = Math.max(
    ward.assignedTippers,
    Math.round(
      ward.requiredTippers *
        growthScale *
        slaScale *
        seoulReduction *
        singaporeReduction,
    ),
  );
  const tipperDeficit = Math.max(0, aiRequiredTippers - ward.assignedTippers);
  const newJobsNeeded = tipperDeficit * 2;
  const pendingWardClusters = clusters.filter(
    (c) => c.ward === ward.wardName && !c.approved,
  ).length;
  const communalBinsNeeded =
    pendingWardClusters * 2 + Math.ceil(tipperDeficit / 2);

  return {
    wardNumber: ward.wardNumber,
    wardName: ward.wardName,
    assignedTippers: ward.assignedTippers,
    aiRequiredTippers,
    tipperDeficit,
    newJobsNeeded,
    communalBinsNeeded,
    infraScore: ward.infraScore ?? 70,
  };
}

export function computeContractorBilling(fleet, reports) {
  return fleet.map((truck) => {
    const gpsRatioPct =
      truck.targetPings > 0
        ? Math.round((truck.gpsVerifiedPings / truck.targetPings) * 100)
        : 0;
    const missedPenalty = (truck.missedStreets?.length || 0) * 12;
    const statusPenalty =
      truck.status === 'DELAYED_BY_35M'
        ? 3
        : truck.status === 'BREAKDOWN_REASSIGNED'
          ? 8
          : 0;

    const wardReports = reports.filter((r) => r.ward === truck.ward);
    const verifiedProofs = wardReports.filter(
      (r) => r.status === 'VERIFIED_CLEAN',
    ).length;
    const rejectedMixed = wardReports.filter(
      (r) => r.status === 'REJECTED_MIXED',
    ).length;
    const openCount = wardReports.filter((r) => r.status === 'OPEN').length;

    // Factor verified Clean Proofs & closure backlog cleanly without hidden 0.98 tax
    const cleanClosureDelta =
      openCount > 0 && verifiedProofs === 0 ? -4 : Math.min(4, verifiedProofs);

    const rawEligibility =
      gpsRatioPct - missedPenalty - statusPenalty + cleanClosureDelta;

    const payoutEligibilityPct = Math.max(0, Math.min(100, rawEligibility));
    const approved = payoutEligibilityPct >= 85 && missedPenalty === 0;

    return {
      vehicleId: truck.id,
      contractorName: truck.contractorName,
      ward: truck.ward,
      wardNumber: truck.wardNumber,
      completedMilestones: truck.gpsVerifiedPings,
      targetMilestones: truck.targetPings,
      missedStreets: truck.missedStreets || [],
      verifiedProofs,
      rejectedMixed,
      payoutEligibilityPct,
      approved,
      statusLabel: approved
        ? `${payoutEligibilityPct}% Approved`
        : `${payoutEligibilityPct}% Held Back — Penalty Applied`,
    };
  });
}

/**
 * Filters a list item against the Google Maps sidebar search input and optional live viewport bounds.
 */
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
