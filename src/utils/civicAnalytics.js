import { computeContractorBilling, computeWardLeaderboard, formatCategoryLabel } from './spatial';

const REPORT_ESTIMATED_KG = {
  GARBAGE_BLACKSPOT: 450,
  CD_DEBRIS: 720,
  DUG_ROAD: 180,
  ILLEGAL_FEE: 0,
};

const BASELINE_SMART_BINS = [
  {
    id: 'BIN-BASE-153',
    ward: 'Jayanagar',
    wardNumber: 153,
    location: 'Jayanagar 4th Block Complex',
    lat: 12.9279,
    lng: 77.5838,
    capacity: '1,100L Dual-Stream Smart Compactor',
    overflowReductionLabel: '-68% street blackspots',
    installedKind: 'EXISTING_SMART_BIN',
    status: 'OPERATIONAL',
  },
  {
    id: 'BIN-BASE-80',
    ward: 'Indiranagar',
    wardNumber: 80,
    location: 'HAL 2nd Stage 12th Main Node',
    lat: 12.9708,
    lng: 77.6382,
    capacity: '660L Sensor-Monitored Bin',
    overflowReductionLabel: '-54% repeat dumping',
    installedKind: 'EXISTING_SMART_BIN',
    status: 'OPERATIONAL',
  },
];

function getReferenceNowMs(reports) {
  let maxMs = Date.now();
  for (const r of reports) {
    const c = r.createdAt ? new Date(r.createdAt).getTime() : NaN;
    const res = r.resolvedAt ? new Date(r.resolvedAt).getTime() : NaN;
    if (!Number.isNaN(c) && c > maxMs) maxMs = c;
    if (!Number.isNaN(res) && res > maxMs) maxMs = res;
  }
  return maxMs;
}

function getHoursOpen(createdAt, refMs) {
  if (!createdAt) return 0;
  const startMs = new Date(createdAt).getTime();
  if (Number.isNaN(startMs)) return 0;
  return Math.max(0, Math.round(((refMs - startMs) / 3600000) * 10) / 10);
}

function getSeriousnessTone(score) {
  if (score >= 85) {
    return {
      label: 'RESPONSIVE',
      color: '#059669',
      badgeClass: 'border-emerald-200 bg-emerald-50 text-emerald-800',
      barClass: 'bg-[#059669]',
    };
  }
  if (score >= 65) {
    return {
      label: 'MODERATE',
      color: '#D97706',
      badgeClass: 'border-amber-200 bg-amber-50 text-amber-800',
      barClass: 'bg-[#D97706]',
    };
  }
  return {
    label: 'LAGGING',
    color: '#DC2626',
    badgeClass: 'border-rose-200 bg-rose-50 text-rose-800',
    barClass: 'bg-[#DC2626]',
  };
}

/**
 * Computes citywide & ward-level live analytics directly from CivicContext slices.
 */
export function computeMunicipalAnalytics({
  reports = [],
  fleet = [],
  bwgLogs = [],
  roadCuts = [],
  wards = [],
  smartBinClusters = [],
  policySimulations = {},
}) {
  const refMs = getReferenceNowMs(reports);
  const leaderboard = computeWardLeaderboard(wards, reports, fleet);
  const billing = computeContractorBilling(fleet, reports);

  // 1. GARBAGE COLLECTION & DIVERSION LEDGER (BWG 4-stream + street blackspots)
  let bwgTotalKg = 0;
  let bwgCollectedKg = 0;
  let bwgRejectedKg = 0;

  const wardMap = new Map();
  for (const w of wards) {
    wardMap.set(w.wardName, {
      wardName: w.wardName,
      wardNumber: w.wardNumber,
      generatedKg: 0,
      collectedKg: 0,
      uncollectedKg: 0,
      rejectedKg: 0,
      openPins: 0,
      verifiedPins: 0,
    });
  }

  for (const log of bwgLogs) {
    const wetKg = policySimulations.seoulRfid
      ? Math.round(log.wetKg * 0.7)
      : log.wetKg;
    const totalLogKg =
      wetKg +
      (log.dryKg || 0) +
      (log.sanitaryKg || 0) +
      (log.specialKg || 0);
    bwgTotalKg += totalLogKg;

    const bucket = wardMap.get(log.ward);
    if (log.status === 'MIXED_LOAD_PENALTY') {
      bwgRejectedKg += totalLogKg;
      if (bucket) bucket.rejectedKg += totalLogKg;
    } else {
      bwgCollectedKg += totalLogKg;
      if (bucket) bucket.collectedKg += totalLogKg;
    }
    if (bucket) bucket.generatedKg += totalLogKg;
  }

  let streetGeneratedKg = 0;
  let streetCollectedKg = 0;
  let streetOpenKg = 0;
  let streetRejectedKg = 0;

  for (const r of reports) {
    const estKg = REPORT_ESTIMATED_KG[r.category] ?? 0;
    const bucket = wardMap.get(r.ward);

    if (r.status === 'VERIFIED_CLEAN') {
      streetGeneratedKg += estKg;
      streetCollectedKg += estKg;
      if (bucket) {
        bucket.generatedKg += estKg;
        bucket.collectedKg += estKg;
        bucket.verifiedPins += 1;
      }
    } else if (r.status === 'REJECTED_MIXED') {
      streetGeneratedKg += estKg;
      streetRejectedKg += estKg;
      if (bucket) {
        bucket.generatedKg += estKg;
        bucket.rejectedKg += estKg;
      }
    } else {
      streetGeneratedKg += estKg;
      streetOpenKg += estKg;
      if (bucket) {
        bucket.generatedKg += estKg;
        bucket.uncollectedKg += estKg;
        bucket.openPins += 1;
      }
    }
  }

  const totalGeneratedKg = bwgTotalKg + streetGeneratedKg;
  const collectedDivertedKg = bwgCollectedKg + streetCollectedKg;
  const openUncollectedKg = streetOpenKg;
  const rejectedUncollectedKg = bwgRejectedKg + streetRejectedKg;
  const diversionGapKg = openUncollectedKg + rejectedUncollectedKg;
  const collectionRatePct =
    totalGeneratedKg > 0
      ? Math.round((collectedDivertedKg / totalGeneratedKg) * 100)
      : 100;

  const wardClearance = Array.from(wardMap.values())
    .map((entry) => ({
      ...entry,
      clearancePct:
        entry.generatedKg > 0
          ? Math.round((entry.collectedKg / entry.generatedKg) * 100)
          : 100,
    }))
    .sort((a, b) => a.clearancePct - b.clearancePct);

  // 2. TASK & MISSION COMPLETION TRACKER
  const verifiedCleanMissions = reports.filter(
    (r) => r.status === 'VERIFIED_CLEAN' && Boolean(r.afterPhoto),
  );
  const openMissions = reports.filter((r) => r.status === 'OPEN');
  const overdueMissions = openMissions.filter(
    (r) => getHoursOpen(r.createdAt, refMs) > 24 || (r.slaHoursRemaining ?? 1) <= 0,
  );
  const criticalSlaMissions = openMissions.filter(
    (r) => (r.slaHoursRemaining ?? 24) <= 6,
  );
  const cameraFlaggedTotal = reports.filter(
    (r) => r.source === 'CAMERA_FLAGGED',
  ).length;
  const cameraResolvedCount = verifiedCleanMissions.filter(
    (r) => r.source === 'CAMERA_FLAGGED',
  ).length;
  const rejectedMixedCount = reports.filter(
    (r) => r.status === 'REJECTED_MIXED',
  ).length;
  const completionPct =
    reports.length > 0
      ? Math.round((verifiedCleanMissions.length / reports.length) * 100)
      : 0;

  // 3. "GOVT SERIOUSNESS INDEX" (0-100, ward-wise + citywide)
  const wardSeriousness = wards
    .map((ward) => {
      const wardReports = reports.filter((r) => r.ward === ward.wardName);
      const wardVerified = wardReports.filter(
        (r) => r.status === 'VERIFIED_CLEAN' && r.afterPhoto,
      ).length;
      const wardOpen = wardReports.filter((r) => r.status === 'OPEN');
      const wardOverdueOrUrgent = wardOpen.filter(
        (r) => getHoursOpen(r.createdAt, refMs) > 24 || (r.slaHoursRemaining ?? 24) <= 6,
      ).length;
      const closureDenom = wardVerified + wardOpen.length;
      const closureRate =
        closureDenom > 0 ? (wardVerified / closureDenom) * 100 : 85;
      const slaComplianceRate =
        wardOpen.length > 0
          ? Math.max(0, 100 - (wardOverdueOrUrgent / wardOpen.length) * 55)
          : 100;

      const boardRow = leaderboard.find((l) => l.wardName === ward.wardName);
      const pickupScore = boardRow?.dynamicPickupPct ?? ward.pickupConsistencyPct;

      const wardClusters = smartBinClusters.filter(
        (c) => c.ward === ward.wardName,
      );
      const approvedBins = wardClusters.filter((c) => c.approved).length;
      const wardCuts = roadCuts.filter((rc) => rc.ward === ward.wardName);
      const lockedCuts = wardCuts.filter((rc) => rc.moratoriumLocked).length;

      let infraActionScore = ward.moratoriumActive ? 72 : 45;
      if (wardClusters.length > 0) {
        infraActionScore =
          approvedBins === wardClusters.length ? 95 : 40 + approvedBins * 20;
      }
      if (wardCuts.length > 0 && lockedCuts < wardCuts.length) {
        infraActionScore = Math.min(infraActionScore, 42);
      } else if (wardCuts.length > 0 && lockedCuts === wardCuts.length) {
        infraActionScore = Math.max(infraActionScore, 88);
      }

      const rawScore = Math.round(
        closureRate * 0.32 +
          slaComplianceRate * 0.25 +
          pickupScore * 0.28 +
          infraActionScore * 0.15,
      );
      const score = Math.max(12, Math.min(99, rawScore));
      const tone = getSeriousnessTone(score);

      return {
        wardName: ward.wardName,
        wardNumber: ward.wardNumber,
        score,
        ...tone,
        closureRatePct: Math.round(closureRate),
        slaCompliancePct: Math.round(slaComplianceRate),
        pickupScorePct: pickupScore,
        openCount: wardOpen.length,
        verifiedCount: wardVerified,
      };
    })
    .sort((a, b) => b.score - a.score);

  const govtSeriousnessIndex =
    wardSeriousness.length > 0
      ? Math.round(
          wardSeriousness.reduce((sum, w) => sum + w.score, 0) /
            wardSeriousness.length,
        )
      : 0;
  const seriousnessTone = getSeriousnessTone(govtSeriousnessIndex);

  // 4. WATER & DRAINAGE / DUG-ROAD RESOLUTION TRACKER
  const roadCutItems = roadCuts.map((rc) => {
    const hasWaterAgency = rc.events.some(
      (ev) =>
        ev.agency.toLowerCase().includes('bwssb') ||
        ev.agency.toLowerCase().includes('stormwater') ||
        ev.agency.toLowerCase().includes('culvert') ||
        ev.agency.toLowerCase().includes('sewer') ||
        ev.agency.toLowerCase().includes('pipeline'),
    );
    const resolved = Boolean(rc.moratoriumLocked);
    return {
      id: rc.id,
      kind: hasWaterAgency ? 'WATER_ROAD_CUT' : 'ROAD_CUT',
      title: rc.corridorName,
      ward: rc.ward,
      wardNumber: rc.wardNumber,
      detail: `${rc.digCount}x digs / ${rc.windowMonths}m · ₹${(rc.estimatedWasteInr / 100000).toFixed(1)}L impact`,
      resolved,
      statusLabel: resolved ? 'MORATORIUM LOCKED' : 'ACTIVE BREACH',
      coords: rc.coords[Math.floor(rc.coords.length / 2)],
    };
  });

  const waterDrainReports = reports
    .filter(
      (r) =>
        r.category === 'DUG_ROAD' ||
        r.category === 'CD_DEBRIS' ||
        r.agency === 'BWSSB' ||
        /drain|culvert|sewer|water|ramp|pipeline|hospital|bridge/i.test(
          `${r.streetName} ${r.rejectionReason || ''}`,
        ),
    )
    .map((r) => {
      const resolved = r.status === 'VERIFIED_CLEAN';
      return {
        id: r.id,
        kind: r.category === 'CD_DEBRIS' ? 'SWD_DEBRIS' : 'UTILITY_CUT',
        title: r.streetName,
        ward: r.ward,
        wardNumber: r.wardNumber,
        detail: `${formatCategoryLabel(r.category)} · ${r.agency}`,
        resolved,
        statusLabel: resolved ? 'VERIFIED CLEAN' : `${r.status} · ${r.slaHoursRemaining}h`,
        coords: [r.lat, r.lng],
      };
    });

  const waterDrainItems = [...roadCutItems, ...waterDrainReports];
  const waterDrainResolvedCount = waterDrainItems.filter((i) => i.resolved).length;
  const waterDrainPendingCount = waterDrainItems.length - waterDrainResolvedCount;
  const waterDrainResolutionPct =
    waterDrainItems.length > 0
      ? Math.round((waterDrainResolvedCount / waterDrainItems.length) * 100)
      : 100;

  // 5. NEW DUSTBINS ADDED & INFRASTRUCTURE LOG
  const approvedClusterBins = smartBinClusters
    .filter((c) => c.approved)
    .map((c) => ({
      id: `BIN-${c.id}`,
      clusterId: c.id,
      ward: c.ward,
      wardNumber: c.wardNumber,
      location: c.anchorStreet,
      lat: c.lat,
      lng: c.lng,
      capacity: c.recommendation.replace(/\s*\+\s*Shift Tipper.*$/i, ''),
      overflowReductionLabel: `-${Math.min(82, 42 + c.pinCount * 8)}% overflow (${c.overflowCount30d}/30d baseline)`,
      installedKind: 'NEWLY_APPROVED_BIN',
      status: 'BIN_APPROVED',
    }));

  const pendingRecommendedBins = smartBinClusters.filter((c) => !c.approved);
  const dustbinLog = [...approvedClusterBins, ...BASELINE_SMART_BINS];

  // 6. TOP 3 DATA-DRIVEN IMPROVEMENT PRIORITIES (dynamically ranked)
  const priorityCandidates = [];

  for (const w of wards) {
    const tipperGap = Math.max(0, w.requiredTippers - w.assignedTippers);
    const truck = fleet.find((t) => t.ward === w.wardName);
    const missedCount = truck?.missedStreets?.length || 0;
    const isDelayed = truck && truck.status !== 'ON_SCHEDULE';
    if (tipperGap > 0 || missedCount > 0 || isDelayed) {
      const severity = tipperGap * 12 + missedCount * 20 + (100 - w.pickupConsistencyPct);
      priorityCandidates.push({
        id: `PRI-FLEET-${w.wardNumber}`,
        severity,
        ward: w.wardName,
        wardNumber: w.wardNumber,
        tag: 'FLEET DEFICIT',
        tone: 'crimson',
        targetRole: 'COMMAND',
        actionText: `Reallocate +${Math.max(2, tipperGap)} tippers to ${w.wardName} route${missedCount > 0 ? ` (${truck.missedStreets[0]} missed)` : ''}`,
        metricText: `${w.pickupConsistencyPct}% pickup · ${w.assignedTippers}/${w.requiredTippers} tippers`,
      });
    }
  }

  for (const cluster of pendingRecommendedBins) {
    const hasCd = reports.some(
      (r) => cluster.reportIds.includes(r.id) && r.category === 'CD_DEBRIS',
    );
    priorityCandidates.push({
      id: `PRI-CLUSTER-${cluster.id}`,
      severity: cluster.pinCount * 18 + cluster.overflowCount30d,
      ward: cluster.ward,
      wardNumber: cluster.wardNumber,
      tag: hasCd ? 'DRAIN & DEBRIS' : 'BLACKSPOT CLUSTER',
      tone: 'amber',
      targetRole: 'COMMAND',
      actionText: `Clear ${hasCd ? 'C&D debris & ' : ''}install Smart Bin at ${cluster.anchorStreet} (${cluster.ward})`,
      metricText: `${cluster.pinCount} open pins in 150m · ${cluster.overflowCount30d} overflows/30d`,
    });
  }

  for (const rc of roadCuts) {
    if (!rc.moratoriumLocked) {
      priorityCandidates.push({
        id: `PRI-ROADCUT-${rc.id}`,
        severity: rc.digCount * 24 + Math.round(rc.estimatedWasteInr / 500000),
        ward: rc.ward,
        wardNumber: rc.wardNumber,
        tag: 'UTILITY CUT FREEZE',
        tone: 'crimson',
        targetRole: 'COMMAND',
        actionText: `Enforce 6-month BWSSB/BBMP road-cut freeze on ${rc.corridorName}`,
        metricText: `${rc.digCount}x digs in ${rc.windowMonths}m · ₹${(rc.estimatedWasteInr / 100000).toFixed(1)}L wasted`,
      });
    }
  }

  const mixedBwg = bwgLogs.filter((l) => l.status === 'MIXED_LOAD_PENALTY');
  if (mixedBwg.length > 0 || rejectedMixedCount > 0) {
    const segWard = mixedBwg[0]?.ward || 'KR Pura';
    const segWardNumber = wardMap.get(segWard)?.wardNumber ?? 82;
    priorityCandidates.push({
      id: 'PRI-SEGREGATION',
      severity: mixedBwg.length * 32 + rejectedMixedCount * 16,
      ward: segWard,
      wardNumber: segWardNumber,
      tag: 'SOURCE SEGREGATION',
      tone: 'amber',
      targetRole: 'COMMAND',
      actionText: `Enforce Seoul-style RFID wet-waste audit at ${mixedBwg.map((m) => m.complexName).join(', ') || 'mixed commercial strips'}`,
      metricText: `${mixedBwg.length} BWG penalty · ${rejectedMixedCount} rejected street loads`,
    });
  }

  const topPriorities = priorityCandidates
    .sort((a, b) => b.severity - a.severity)
    .slice(0, 3);

  // 7. GLOBAL BENCHMARK MATCHER ("SOLVED ELSEWHERE" ENGINE)
  const mixedLoadLogs = bwgLogs.filter(
    (l) => l.status === 'MIXED_LOAD_PENALTY' || l.status === 'SPOT_CHECK_PENDING',
  );
  const openGarbagePins = reports.filter(
    (r) => r.status === 'OPEN' && r.category === 'GARBAGE_BLACKSPOT',
  );
  const unlockedCuts = roadCuts.filter((rc) => !rc.moratoriumLocked);
  const delayedFleet = fleet.filter(
    (t) => t.status !== 'ON_SCHEDULE' || (t.missedStreets?.length || 0) > 0,
  );
  const openCdDebris = reports.filter(
    (r) => r.status === 'OPEN' && r.category === 'CD_DEBRIS',
  );

  const globalMatches = [
    {
      id: 'MATCH-SEOUL-PAYT',
      problemTitle: 'Chronic Apartment/Commercial Wet-Waste Overflow & Mixed Dumping',
      detectedStatus:
        mixedLoadLogs.length > 0 || openGarbagePins.length > 0
          ? policySimulations.seoulRfid
            ? 'SIMULATING SEOUL MODEL'
            : 'UNSOLVED ACTIVE'
          : 'CONTAINED',
      isSolved:
        (mixedLoadLogs.length === 0 && openGarbagePins.length === 0) ||
        Boolean(policySimulations.seoulRfid),
      evidenceSummary: `${openGarbagePins.length} open garbage pins · ${mixedLoadLogs.length} non-compliant/pending BWG logs · ${rejectedMixedCount} rejected mixed loads`,
      benchmarkCity: 'Seoul, South Korea',
      benchmarkModel: 'RFID Volume-Based Pay-As-You-Throw & Smart Weighing Bins',
      sopSteps: [
        'Issue mandatory RFID resident/generator cards to all 100+ unit BWG apartments.',
        'Bill bulk wet waste strictly by weighed kilograms (~30% organic reduction documented).',
        'Lock secondary collection bins; reject mixed loads digitally via Worker Proof-of-Work.',
      ],
      expectedOutcome: '-30% mixed wet waste load & elimination of midnight curb dumping',
      memoAudience: 'BSWML Joint Commissioner (SWM Processing & BWG Enforcement)',
    },
    {
      id: 'MATCH-SINGAPORE-DUCT',
      problemTitle: 'Repeated BBMP / BWSSB / BESCOM Road Digging on Same Corridor',
      detectedStatus:
        unlockedCuts.length > 0
          ? policySimulations.singaporeDuctBins
            ? 'SIMULATING DUCT CORRIDOR'
            : 'UNSOLVED ACTIVE'
          : 'MORATORIUM LOCKED',
      isSolved: unlockedCuts.length === 0 || Boolean(policySimulations.singaporeDuctBins),
      evidenceSummary: `${unlockedCuts.length} unlocked repeat-cut corridors (${roadCuts.map((r) => `${r.ward}: ${r.digCount}x`).join(', ')})`,
      benchmarkCity: 'Singapore & Tokyo',
      benchmarkModel:
        'Mandatory Common Utility Ducts + Centralized Road-Opening Coordination Portal',
      sopSteps: [
        'Freeze solo digging permits across BBMP, BWSSB, and BESCOM for 6 months post-resurfacing.',
        'Install precast modular side-verge Common Utility Ducts prior to white-topping.',
        'Require a unified multi-agency GIS excavation sign-off before any trench clearance.',
      ],
      expectedOutcome: 'Stops ₹1.1 Cr+ annual repeat road cutting & traffic bottlenecking',
      memoAudience: 'BBMP Chief Engineer (Projects) & BWSSB/BESCOM Coordination Cell',
    },
    {
      id: 'MATCH-TAIPEI-GPS',
      problemTitle: 'Unpredictable 6–8 AM Auto-Tipper Windows & Skipped Outer Wards',
      detectedStatus:
        delayedFleet.length > 0
          ? policySimulations.tokyoPrecision
            ? 'SIMULATING 15M PRECISION'
            : 'UNSOLVED ACTIVE'
          : 'ON SCHEDULE',
      isSolved: delayedFleet.length === 0 || Boolean(policySimulations.tokyoPrecision),
      evidenceSummary: `${delayedFleet.length}/${fleet.length} tippers delayed/breakdown · Skipped: ${delayedFleet.flatMap((t) => t.missedStreets).join(', ') || 'None'}`,
      benchmarkCity: 'Taipei, Taiwan',
      benchmarkModel:
        'GPS-Tracked App-Notified Fixed-Window Collection & Ping-Locked Contractor Billing',
      sopSteps: [
        'Replace vague 2-hour windows with published 15-minute geofenced street slots.',
        'Stream live ETA alerts to Citizen Portal and trigger Penalty Shield on missed waypoints.',
        'Automatically withhold contractor escrow payouts when GPS pings drop below 85%.',
      ],
      expectedOutcome: 'Raises outer-ward pickup reliability above 95% within 30 days',
      memoAudience: 'BSWML Chief Operating Officer (Primary Collection & GPS Telemetry)',
    },
    {
      id: 'MATCH-COPENHAGEN-CD',
      problemTitle: 'C&D Construction Debris Blocking Stormwater Drains & Flyover Ramps',
      detectedStatus: openCdDebris.length > 0 ? 'UNSOLVED ACTIVE' : 'CLEARED',
      isSolved: openCdDebris.length === 0,
      evidenceSummary: `${openCdDebris.length} open C&D debris tickets (${openCdDebris.map((r) => r.streetName).slice(0, 2).join(', ') || 'All cleared'})`,
      benchmarkCity: 'Copenhagen & Rotterdam',
      benchmarkModel:
        'Geofenced C&D Skip Permits & Pre-Paid Blue-Green Drain Buffer Protection',
      sopSteps: [
        'Require refundable digital C&D debris manifests before sanctioning building permits.',
        'Deploy tipper edge-camera C&D detection along rajakaluve stormwater drain buffers.',
        'Dispatch dedicated crane-skip haulers with mandatory geotagged After-photo clearance.',
      ],
      expectedOutcome: 'Prevents monsoon drain choking and illegal flyover-ramp rubble piles',
      memoAudience: 'BBMP Stormwater Drain (SWD) Chief Engineer & Zonal Health Officers',
    },
  ];

  // 8. NEGLIGENCE / ACCOUNTABILITY TARGETS FOR 1-CLICK BLAST
  const negligenceTargets = [
    ...billing
      .filter((b) => !b.approved)
      .map((b) => ({
        id: `NEG-CONT-${b.vehicleId}`,
        kind: 'CONTRACTOR',
        title: `${b.contractorName} (${b.vehicleId})`,
        ward: b.ward,
        wardNumber: b.wardNumber,
        coordsText: (() => {
          const t = fleet.find((f) => f.id === b.vehicleId);
          const pos = t?.routeCoords?.[t.currentIndex] || [12.9716, 77.6412];
          return `${pos[0].toFixed(5)}, ${pos[1].toFixed(5)}`;
        })(),
        metric: `${b.payoutEligibilityPct}% payout eligible · ${b.completedMilestones}/${b.targetMilestones} GPS pings`,
        recipientEmail: `zonal.commissioner@bswml.karnataka.gov.in`,
      })),
    ...wardSeriousness
      .filter((w) => w.score < 75)
      .map((w) => {
        const wObj = wards.find((x) => x.wardNumber === w.wardNumber);
        return {
          id: `NEG-WARD-${w.wardNumber}`,
          kind: 'WARD',
          title: `Ward ${w.wardNumber} (${w.wardName}) Low Seriousness Index`,
          ward: w.wardName,
          wardNumber: w.wardNumber,
          coordsText: wObj
            ? `${wObj.center[0].toFixed(5)}, ${wObj.center[1].toFixed(5)}`
            : '12.97160, 77.64120',
          metric: `Seriousness ${w.score}/100 · ${w.openCount} open tickets · ${w.pickupScorePct}% pickup`,
          recipientEmail: `si.${w.wardName.toLowerCase().replace(/\s+/g, '')}${w.wardNumber}@bbmp.gov.in`,
        };
      }),
    ...openMissions.slice(0, 6).map((r) => ({
      id: `NEG-REP-${r.id}`,
      kind: 'TICKET',
      title: `#${r.id} · ${r.streetName}`,
      ward: r.ward,
      wardNumber: r.wardNumber,
      coordsText: `${r.lat.toFixed(5)}, ${r.lng.toFixed(5)}`,
      metric: `${formatCategoryLabel(r.category)} · ${r.upvotes} upvotes · SLA ${r.slaHoursRemaining}h rem`,
      recipientEmail:
        r.officerEmail ||
        `si.${r.ward.toLowerCase().replace(/\s+/g, '')}${r.wardNumber}@bbmp.gov.in`,
    })),
  ];

  return {
    generatedAtIso: new Date().toISOString(),
    ledger: {
      totalGeneratedKg,
      collectedDivertedKg,
      openUncollectedKg,
      rejectedUncollectedKg,
      diversionGapKg,
      collectionRatePct,
      bwgTotalKg,
      streetGeneratedKg,
      wardClearance,
    },
    missions: {
      totalCount: reports.length,
      verifiedCount: verifiedCleanMissions.length,
      openCount: openMissions.length,
      overdueCount: overdueMissions.length,
      criticalSlaCount: criticalSlaMissions.length,
      rejectedCount: rejectedMixedCount,
      cameraFlaggedTotal,
      cameraResolvedCount,
      completionPct,
    },
    seriousness: {
      cityScore: govtSeriousnessIndex,
      ...seriousnessTone,
      wards: wardSeriousness,
    },
    waterDrainage: {
      totalCount: waterDrainItems.length,
      resolvedCount: waterDrainResolvedCount,
      pendingCount: waterDrainPendingCount,
      resolutionPct: waterDrainResolutionPct,
      items: waterDrainItems,
    },
    dustbins: {
      totalOperational: dustbinLog.length,
      newlyApprovedCount: approvedClusterBins.length,
      pendingZonesCount: pendingRecommendedBins.length,
      log: dustbinLog,
      pendingZones: pendingRecommendedBins,
    },
    topPriorities,
    globalMatches,
    negligenceTargets,
  };
}

/**
 * Generates an official BBMP/BSWML Adoption Memo for a matched Global Solution.
 */
export function buildAdoptionBriefText(match, analytics) {
  return [
    '====================================================================',
    'NAMMACIVIC OS — BBMP / BSWML GLOBAL POLICY ADOPTION BRIEF',
    '====================================================================',
    `Benchmark Case:   ${match.benchmarkCity} — ${match.benchmarkModel}`,
    `Target Failure:   ${match.problemTitle}`,
    `Local Evidence:   ${match.evidenceSummary}`,
    `Status in BLR:    ${match.detectedStatus}`,
    `To:               ${match.memoAudience}`,
    `City Seriousness: ${analytics.seriousness.cityScore}/100 (${analytics.seriousness.label})`,
    '--------------------------------------------------------------------',
    'RECOMMENDED SOP ROLLOUT FOR BENGALURU:',
    ...match.sopSteps.map((step, i) => `  ${i + 1}. ${step}`),
    '',
    `Projected Outcome: ${match.expectedOutcome}`,
    '====================================================================',
  ].join('\n');
}

/**
 * Generates the complete live Executive Action Dossier (email/text + printable HTML).
 */
export function buildExecutiveDossier(analytics) {
  const toEmail = 'commissioner@bswml.karnataka.gov.in';
  const ccEmail = 'ce.swm@bbmp.gov.in';
  const subject = `[ACTION DOSSIER] Bengaluru Civic Governance Brief · Seriousness ${analytics.seriousness.cityScore}/100 · Collection ${analytics.ledger.collectionRatePct}%`;

  const lines = [
    '====================================================================',
    'NAMMACIVIC OS — LIVE EXECUTIVE CIVIC GOVERNANCE DOSSIER (BENGALURU)',
    '====================================================================',
    `1. GOVT SERIOUSNESS INDEX: ${analytics.seriousness.cityScore}/100 (${analytics.seriousness.label})`,
    ...analytics.seriousness.wards.map(
      (w) =>
        `   - W${w.wardNumber} ${w.wardName}: ${w.score}/100 [${w.label}] | Open: ${w.openCount} | Verified: ${w.verifiedCount} | Pickup: ${w.pickupScorePct}%`,
    ),
    '',
    '2. GARBAGE COLLECTION & DIVERSION LEDGER:',
    `   - Total Tracked Waste:  ${analytics.ledger.totalGeneratedKg.toLocaleString('en-IN')} kg`,
    `   - Collected / Diverted: ${analytics.ledger.collectedDivertedKg.toLocaleString('en-IN')} kg (${analytics.ledger.collectionRatePct}%)`,
    `   - Open Uncollected:     ${analytics.ledger.openUncollectedKg.toLocaleString('en-IN')} kg`,
    `   - Rejected Mixed Loads: ${analytics.ledger.rejectedUncollectedKg.toLocaleString('en-IN')} kg`,
    '',
    '3. MISSION & SLA COMPLETION:',
    `   - Verified Clean (After Photo): ${analytics.missions.verifiedCount}/${analytics.missions.totalCount} (${analytics.missions.completionPct}%)`,
    `   - Critical SLA (<=6h) / Overdue: ${analytics.missions.criticalSlaCount} critical | ${analytics.missions.overdueCount} >24h`,
    `   - Edge Dashcam Detections: ${analytics.missions.cameraFlaggedTotal} flagged`,
    '',
    '4. WATER, DRAINAGE & ROAD-DIGGING BOTTLENECKS:',
    `   - Resolved/Locked: ${analytics.waterDrainage.resolvedCount}/${analytics.waterDrainage.totalCount} (${analytics.waterDrainage.resolutionPct}%)`,
    ...analytics.waterDrainage.items
      .filter((i) => !i.resolved)
      .map((i) => `   - [PENDING] W${i.wardNumber} ${i.ward} — ${i.title} (${i.detail})`),
    '',
    '5. NEW DUSTBINS APPROVED & INFRASTRUCTURE LOG:',
    `   - Operational Smart Bins: ${analytics.dustbins.totalOperational} (${analytics.dustbins.newlyApprovedCount} newly approved, ${analytics.dustbins.pendingZonesCount} clusters awaiting approval)`,
    ...analytics.dustbins.log.map(
      (b) => `   - W${b.wardNumber} ${b.location}: ${b.capacity} (${b.overflowReductionLabel})`,
    ),
    '',
    '6. TOP 3 DATA-DRIVEN PRIORITIES:',
    ...analytics.topPriorities.map(
      (p, i) => `   ${i + 1}. ${p.actionText} [${p.metricText}]`,
    ),
    '',
    '7. 3 CITED PLAYBOOKS FOR HUMAN OFFICER APPROVAL (EVIDENCE, NOT ENFORCEMENT):',
    ...analytics.globalMatches.map(
      (m) => `   - ${m.benchmarkCity} (${m.benchmarkModel}) -> ${m.problemTitle} [${m.detectedStatus}]`,
    ),
    '====================================================================',
  ];

  const textBody = lines.join('\n');
  const mailtoHref = `mailto:${encodeURIComponent(toEmail)}?cc=${encodeURIComponent(
    ccEmail,
  )}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(textBody)}`;

  const escapeHtml = (s) =>
    String(s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;');

  const htmlReport = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<title>NammaCivic OS — Executive Governance Dossier</title>
<style>
  body { font-family: Inter, system-ui, sans-serif; color: #0A0A0A; background: #F5F5F3; margin: 0; padding: 32px; }
  .card { max-width: 860px; margin: 0 auto; background: #FFFFFF; border: 1px solid rgba(0,0,0,0.1); border-radius: 16px; padding: 28px; }
  h1 { margin: 0 0 4px; font-size: 20px; }
  .sub { color: #52525B; font-size: 13px; margin-bottom: 20px; }
  .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 12px; margin-bottom: 20px; }
  .kpi { background: #F7F7F5; border: 1px solid rgba(0,0,0,0.06); border-radius: 10px; padding: 12px; }
  .kpi-label { font-size: 11px; color: #52525B; }
  .kpi-val { font-size: 20px; font-weight: 700; margin-top: 4px; font-family: monospace; }
  h2 { font-size: 14px; margin: 20px 0 8px; border-bottom: 1px solid rgba(0,0,0,0.08); padding-bottom: 6px; }
  ul { margin: 0; padding-left: 18px; font-size: 13px; line-height: 1.6; }
  @media print { body { background: #FFFFFF; padding: 0; } .card { border: none; } }
</style>
</head>
<body>
  <div class="card">
    <h1>NammaCivic OS — Executive Civic Governance Dossier</h1>
    <div class="sub">Generated for ${escapeHtml(toEmail)} · City Seriousness Index: ${analytics.seriousness.cityScore}/100 (${escapeHtml(analytics.seriousness.label)})</div>
    <div class="grid">
      <div class="kpi"><div class="kpi-label">Seriousness Index</div><div class="kpi-val">${analytics.seriousness.cityScore}/100</div></div>
      <div class="kpi"><div class="kpi-label">Collection Rate</div><div class="kpi-val">${analytics.ledger.collectionRatePct}%</div></div>
      <div class="kpi"><div class="kpi-label">Missions Verified</div><div class="kpi-val">${analytics.missions.verifiedCount}/${analytics.missions.totalCount}</div></div>
      <div class="kpi"><div class="kpi-label">Smart Bins Active</div><div class="kpi-val">${analytics.dustbins.totalOperational}</div></div>
    </div>
    <h2>Top 3 Actionable Priorities</h2>
    <ul>${analytics.topPriorities.map((p) => `<li><strong>${escapeHtml(p.tag)}:</strong> ${escapeHtml(p.actionText)} (${escapeHtml(p.metricText)})</li>`).join('')}</ul>
    <h2>Ward Seriousness Breakdown</h2>
    <ul>${analytics.seriousness.wards.map((w) => `<li>W${w.wardNumber} ${escapeHtml(w.wardName)}: <strong>${w.score}/100 (${escapeHtml(w.label)})</strong> — Open ${w.openCount}, Verified ${w.verifiedCount}, Pickup ${w.pickupScorePct}%</li>`).join('')}</ul>
    <h2>Unresolved Water / Drainage &amp; Road-Cut Hotspots</h2>
    <ul>${analytics.waterDrainage.items.filter((i) => !i.resolved).map((i) => `<li>W${i.wardNumber} ${escapeHtml(i.ward)} — ${escapeHtml(i.title)} (${escapeHtml(i.detail)})</li>`).join('') || '<li>All tracked corridors resolved/locked.</li>'}</ul>
    <h2>3 Cited Playbooks for Human Officer Approval</h2>
    <ul>${analytics.globalMatches.map((m) => `<li><strong>${escapeHtml(m.benchmarkCity)}</strong> (${escapeHtml(m.benchmarkModel)}) for <em>${escapeHtml(m.problemTitle)}</em> — ${escapeHtml(m.detectedStatus)}</li>`).join('')}</ul>
  </div>
</body>
</html>`;

  return {
    toEmail,
    ccEmail,
    subject,
    textBody,
    mailtoHref,
    htmlReport,
  };
}

/**
 * Formats a 1-click Negligence / Public Accountability blast for a selected target.
 */
export function buildNegligenceBlast(target, analytics) {
  if (!target) return null;
  const istNow = new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' });
  const subject = `[EVIDENCE ACCOUNTABILITY NOTICE] Ward ${target.wardNumber} (${target.ward}) · ${target.title}`;

  const publicBlast = [
    `EVIDENCE ACCOUNTABILITY NOTICE | ${istNow} IST`,
    `Target: ${target.title}`,
    `Ward: Ward ${target.wardNumber} (${target.ward})`,
    `GPS Pin: ${target.coordsText} (https://maps.google.com/?q=${target.coordsText.replace(/\s+/g, '')})`,
    `Telemetry Finding: ${target.metric}`,
    `City Govt Seriousness Index: ${analytics.seriousness.cityScore}/100`,
    `Evidence logged for human officer review & geotagged After-photo remediation. @BBMPCOMM @BSWML_BLR #NammaCivicOS`,
  ].join('\n');

  const officialEmailBody = [
    `To: ${target.recipientEmail}`,
    `Cc: commissioner@bswml.karnataka.gov.in`,
    `Subject: ${subject}`,
    '',
    `Official Civic Telemetry Escalation logged on NammaCivic OS (${istNow} IST):`,
    `- Flagged Target: ${target.title}`,
    `- Ward: Ward ${target.wardNumber} (${target.ward})`,
    `- GPS Coordinates: ${target.coordsText}`,
    `- Empirical Evidence: ${target.metric}`,
    '',
    `Per Nov 2026 BSWML / BBMP GPS-verified SLA & contractor accountability rules, kindly log field inspection and upload geotagged completion proof.`,
  ].join('\n');

  const mailtoHref = `mailto:${encodeURIComponent(
    target.recipientEmail,
  )}?cc=${encodeURIComponent('commissioner@bswml.karnataka.gov.in')}&subject=${encodeURIComponent(
    subject,
  )}&body=${encodeURIComponent(officialEmailBody)}`;

  return {
    subject,
    publicBlast,
    officialEmailBody,
    mailtoHref,
  };
}
