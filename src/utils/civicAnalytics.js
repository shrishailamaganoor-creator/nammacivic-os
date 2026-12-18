import {
  computeDynamicWardAllocations,
  formatCategoryLabel,
  getLocalDateKey,
  severityToScore,
} from './spatial.js';

const REPORT_ESTIMATED_KG = {
  BLACKSPOT: 450,
  GARBAGE_BLACKSPOT: 450,
  OVERFLOWING_BIN: 320,
  CONSTRUCTION_DEBRIS: 720,
  CD_DEBRIS: 720,
  WATERLOGGED_POTHOLE: 220,
  OVERFLOWING_DRAIN: 380,
  BROKEN_STREETLIGHT: 25,
  DUG_ROAD: 180,
  ILLEGAL_FEE: 0,
};

function getSeriousnessTone(score) {
  if (score >= 80) {
    return {
      label: 'RESPONSIVE',
      color: '#059669',
    };
  }
  if (score >= 55) {
    return {
      label: 'MODERATE',
      color: '#D97706',
    };
  }
  return {
    label: 'CRITICAL',
    color: '#DC2626',
  };
}

/**
 * Computes citywide & ward-level live analytics 100% from real CivicStoreContext reports
 * and computed infrastructurePins (zero hardcoded dummy datasets).
 */
export function computeMunicipalAnalytics({
  reports = [],
  bwgLogs = [],
  wards = [],
  infrastructurePins = [],
}) {
  const allocations = computeDynamicWardAllocations(
    reports,
    infrastructurePins,
    wards,
  );
  const activeWards = allocations.filter((w) => w.totalReports > 0);

  let bwgTotalKg = 0;
  let bwgCollectedKg = 0;
  let bwgRejectedKg = 0;

  for (const log of bwgLogs) {
    if (!log || typeof log !== 'object') continue;
    const totalLogKg =
      (Number(log.wetKg) || 0) +
      (Number(log.dryKg) || 0) +
      (Number(log.sanitaryKg) || 0) +
      (Number(log.specialKg) || 0);
    bwgTotalKg += totalLogKg;
    if (log.status === 'MIXED_LOAD_PENALTY') {
      bwgRejectedKg += totalLogKg;
    } else {
      bwgCollectedKg += totalLogKg;
    }
  }

  let streetGeneratedKg = 0;
  let streetCollectedKg = 0;
  let streetOpenKg = 0;
  let streetRejectedKg = 0;

  for (const r of reports) {
    const estKg = REPORT_ESTIMATED_KG[r.category] ?? 300;
    streetGeneratedKg += estKg;
    if (r.status === 'RESOLVED') {
      streetCollectedKg += estKg;
    } else if (r.status === 'REJECTED_MIXED') {
      streetRejectedKg += estKg;
    } else {
      streetOpenKg += estKg;
    }
  }

  const totalGeneratedKg = bwgTotalKg + streetGeneratedKg;
  const collectedDivertedKg = bwgCollectedKg + streetCollectedKg;
  const openUncollectedKg = streetOpenKg;
  const rejectedUncollectedKg = bwgRejectedKg + streetRejectedKg;
  const collectionRatePct =
    totalGeneratedKg > 0
      ? Math.round((collectedDivertedKg / totalGeneratedKg) * 100)
      : 0;

  const openReports = reports.filter((r) => r.status === 'OPEN');
  const inProgressReports = reports.filter((r) => r.status === 'IN_PROGRESS');
  const resolvedReports = reports.filter((r) => r.status === 'RESOLVED');
  const vehicleAiReports = reports.filter(
    (r) => r.source === 'BBMP_VEHICLE_LIVE_AI',
  );
  const highSeverityOpen = openReports.filter(
    (r) => r.severity === 'HIGH' || severityToScore(r.severity, r.severityScore) >= 7.8,
  );
  const completionPct =
    reports.length > 0
      ? Math.round((resolvedReports.length / reports.length) * 100)
      : 0;

  // Ward Responsiveness Score (purely derived from live closure rate & bin approvals)
  const wardScores = activeWards
    .map((w) => {
      const binApprovalPct =
        w.binsPinned > 0 ? Math.round((w.binsApproved / w.binsPinned) * 100) : 100;
      const highPenalty = Math.min(30, w.highSeverityCount * 6);
      const rawScore = Math.round(
        w.closureRatePct * 0.65 + binApprovalPct * 0.35 - highPenalty * 0.4,
      );
      const score = Math.max(0, Math.min(100, rawScore));
      const tone = getSeriousnessTone(score);
      return {
        wardName: w.wardName,
        wardNumber: w.wardNumber,
        score,
        ...tone,
        closureRatePct: w.closureRatePct,
        openCount: w.activeCount,
        verifiedCount: w.resolvedCount,
        vehiclesRequired: w.vehiclesRequired,
        workersRequired: w.workersRequired,
        binsPinned: w.binsPinned,
      };
    })
    .sort((a, b) => b.score - a.score);

  const cityScore =
    wardScores.length > 0
      ? Math.round(
          wardScores.reduce((sum, w) => sum + w.score, 0) / wardScores.length,
        )
      : 0;
  const seriousnessTone = getSeriousnessTone(cityScore);

  // Category Breakdown computed live from reports
  const categoryMap = new Map();
  for (const r of reports) {
    const key = r.category || 'BLACKSPOT';
    if (!categoryMap.has(key)) {
      categoryMap.set(key, {
        category: key,
        label: formatCategoryLabel(key),
        open: 0,
        resolved: 0,
        total: 0,
      });
    }
    const bucket = categoryMap.get(key);
    bucket.total += 1;
    if (r.status === 'RESOLVED') bucket.resolved += 1;
    else bucket.open += 1;
  }
  const categoryBreakdown = Array.from(categoryMap.values()).sort(
    (a, b) => b.total - a.total,
  );

  // Real 7-day daily activity using shared local date helper
  const dailySeries = [];
  const WEEKDAYS_FALLBACK = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const today = new Date();
  for (let offset = 6; offset >= 0; offset -= 1) {
    const d = new Date(
      today.getFullYear(),
      today.getMonth(),
      today.getDate() - offset,
    );
    const key = getLocalDateKey(d);
    let dayLabel = WEEKDAYS_FALLBACK[d.getDay()] || 'Day';
    try {
      dayLabel = d.toLocaleDateString('en-IN', { weekday: 'short' });
    } catch {
      // Fallback on stripped OEM WebViews
    }
    const reported = reports.filter(
      (r) => getLocalDateKey(r.timestamp || r.createdAt) === key,
    ).length;
    const resolved = resolvedReports.filter(
      (r) => r.resolvedAt && getLocalDateKey(r.resolvedAt) === key,
    ).length;
    dailySeries.push({ key, day: dayLabel, reported, resolved });
  }

  const vehiclesRequired = activeWards.reduce(
    (s, w) => s + w.vehiclesRequired,
    0,
  );
  const workersRequired = activeWards.reduce(
    (s, w) => s + w.workersRequired,
    0,
  );

  const topPriorities = [...openReports]
    .sort(
      (a, b) =>
        severityToScore(b.severity, b.severityScore) * 10 +
        (b.confirmations || 1) -
        (severityToScore(a.severity, a.severityScore) * 10 +
          (a.confirmations || 1)),
    )
    .slice(0, 5);

  return {
    generatedAtIso: new Date().toISOString(),
    ledger: {
      totalGeneratedKg,
      collectedDivertedKg,
      openUncollectedKg,
      rejectedUncollectedKg,
      collectionRatePct,
    },
    missions: {
      totalCount: reports.length,
      openCount: openReports.length,
      inProgressCount: inProgressReports.length,
      resolvedCount: resolvedReports.length,
      highSeverityOpenCount: highSeverityOpen.length,
      vehicleAiCount: vehicleAiReports.length,
      completionPct,
    },
    resources: {
      vehiclesRequired,
      workersRequired,
      binsPinned: infrastructurePins.length,
      binsNeeded: infrastructurePins.filter((p) => !p.approved).length,
      binsApproved: infrastructurePins.filter((p) => p.approved).length,
    },
    seriousness: {
      cityScore,
      ...seriousnessTone,
      wards: wardScores,
    },
    categoryBreakdown,
    dailySeries,
    infrastructurePins,
    topPriorities,
  };
}

export function buildExecutiveDossier(analytics) {
  const toEmail = 'commissioner@bswml.karnataka.gov.in';
  const ccEmail = 'ce.swm@bbmp.gov.in';
  const subject = `[LIVE FIELD REPORT] Bengaluru Civic OS · ${analytics.missions.openCount} Open · ${analytics.resources.vehiclesRequired} Vehicles Req`;

  const lines = [
    '====================================================================',
    'NAMMACIVIC OS — LIVE FIELD TELEMETRY DOSSIER (BENGALURU)',
    '====================================================================',
    `1. LIVE SUMMARY: ${analytics.missions.totalCount} Total | ${analytics.missions.openCount} Open | ${analytics.missions.resolvedCount} Resolved (${analytics.missions.completionPct}%)`,
    `2. RESOURCE PLAN: ${analytics.resources.vehiclesRequired} Auto-Tippers | ${analytics.resources.workersRequired} Workers | ${analytics.resources.binsPinned} Bins Pinned`,
    `3. WASTE DIVERSION: ${analytics.ledger.collectedDivertedKg.toLocaleString('en-IN')} / ${analytics.ledger.totalGeneratedKg.toLocaleString('en-IN')} kg (${analytics.ledger.collectionRatePct}%)`,
    '',
    '4. WARD BREAKDOWN:',
    ...(analytics.seriousness.wards.length > 0
      ? analytics.seriousness.wards.map(
          (w) =>
            `   - W${w.wardNumber} ${w.wardName}: Score ${w.score}/100 | Open ${w.openCount} | Clean ${w.verifiedCount} | Tippers ${w.vehiclesRequired} | Workers ${w.workersRequired}`,
        )
      : ['   - No ward reports logged yet.']),
    '',
    '5. PINNED DUSTBIN LOCATIONS (150m >=2 REPORTS):',
    ...(analytics.infrastructurePins.length > 0
      ? analytics.infrastructurePins.map(
          (p) =>
            `   - [${p.status}] ${p.ward}: ${p.address} (${p.requiredCapacity}, ${p.reportCount} pins)`,
        )
      : ['   - No 150m dustbin clusters active.']),
    '====================================================================',
  ];

  const textBody = lines.join('\n');
  const mailtoHref = `mailto:${encodeURIComponent(toEmail)}?cc=${encodeURIComponent(
    ccEmail,
  )}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
    textBody.slice(0, 1450),
  )}`;

  return {
    toEmail,
    ccEmail,
    subject,
    textBody,
    mailtoHref,
  };
}
