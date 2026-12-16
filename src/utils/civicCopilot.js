import {
  computeIssueHotspotClusters,
  formatCategoryLabel,
  severityToScore,
} from './spatial';

const GLOBAL_CIVIC_CASE_STUDIES = {
  BLACKSPOT: {
    cities: 'Indore, India & Curitiba, Brazil',
    playbook:
      'Indore achieved 100% door-to-door source segregation with GPS-geofenced auto-tipper verification and real-time SLA tracking.',
    bengaluruAction:
      'Lock 15-minute GPS-verified tipper slots and install twin smart bins at 150m DBSCAN clusters.',
  },
  GARBAGE_BLACKSPOT: {
    cities: 'Indore, India & Curitiba, Brazil',
    playbook:
      'Indore achieved 100% door-to-door source segregation with GPS-geofenced auto-tipper verification.',
    bengaluruAction:
      'Deploy twin smart bins at recurring clusters and enforce photographic After-proof closure.',
  },
  OVERFLOWING_BIN: {
    cities: 'Seoul, South Korea & Amsterdam, Netherlands',
    playbook:
      'Seoul RFID Pay-As-You-Throw smart weighing bins cut wet-waste volume ~30%; Amsterdam underground hydraulic containers eliminated curbside spills.',
    bengaluruAction:
      'Upgrade overflowing street bins to 660L/1,100L high-capacity or underground compactors.',
  },
  CONSTRUCTION_DEBRIS: {
    cities: 'Singapore',
    playbook:
      'Singapore mandates licensed C&D hauler manifests and dedicated drop-off bays.',
    bengaluruAction:
      'Dispatch dedicated C&D tippers and link contractor clearance to geotagged After-proof.',
  },
  CD_DEBRIS: {
    cities: 'Singapore',
    playbook:
      'Singapore mandates licensed C&D hauler manifests and dedicated drop-off bays.',
    bengaluruAction:
      'Dispatch dedicated C&D tippers to clear roadside rubble.',
  },
  WATERLOGGED_POTHOLE: {
    cities: 'Seoul, South Korea & Tokyo, Japan',
    playbook:
      'Tokyo enforces a 24-hour SLA using rapid cold-mix micro-trenching with shoulder drain checks.',
    bengaluruAction:
      'Desilt adjacent catch-pits and seal potholes within 24h SLA.',
  },
  OVERFLOWING_DRAIN: {
    cities: 'Copenhagen, Denmark',
    playbook:
      'Copenhagen Cloudburst Plan prioritizes pre-monsoon hotspot desilting and flood-junction telemetry.',
    bengaluruAction:
      'Dispatch jetting & silt-extraction units to choke points.',
  },
  BROKEN_STREETLIGHT: {
    cities: 'Barcelona, Spain',
    playbook:
      'Barcelona smart LED telemetry prioritizes transit and pedestrian crossings first.',
    bengaluruAction:
      'Batch dark pole stretches for single-shift electrical repair.',
  },
};

export function buildLiveMapContext({
  reports = [],
  infrastructurePins = [],
  wards = [],
}) {
  const openReports = reports.filter((r) => r.status === 'OPEN');
  const resolvedReports = reports.filter((r) => r.status === 'RESOLVED');

  const wardStatsMap = new Map();
  for (const r of reports) {
    const key = r.ward || 'Bengaluru';
    if (!wardStatsMap.has(key)) {
      wardStatsMap.set(key, {
        ward: key,
        wardNumber: r.wardNumber || 'LIVE',
        open: 0,
        resolved: 0,
        totalUpvotes: 0,
        maxSeverity: 0,
      });
    }
    const entry = wardStatsMap.get(key);
    if (r.status === 'OPEN' || r.status === 'IN_PROGRESS') entry.open += 1;
    if (r.status === 'RESOLVED') entry.resolved += 1;
    entry.totalUpvotes += Number(r.confirmations || r.upvotes || 1);
    entry.maxSeverity = Math.max(
      entry.maxSeverity,
      severityToScore(r.severity, r.severityScore),
    );
  }

  const wardBreakdown = Array.from(wardStatsMap.values()).sort(
    (a, b) => b.open * 10 + b.totalUpvotes - (a.open * 10 + a.totalUpvotes),
  );

  const categoryCounts = new Map();
  for (const r of openReports) {
    categoryCounts.set(r.category, (categoryCounts.get(r.category) || 0) + 1);
  }
  const topCategories = Array.from(categoryCounts.entries())
    .map(([category, count]) => ({
      category,
      label: formatCategoryLabel(category),
      count,
    }))
    .sort((a, b) => b.count - a.count);

  const topHotspots = [...openReports]
    .sort(
      (a, b) =>
        severityToScore(b.severity, b.severityScore) * 5 +
        (b.confirmations || 1) -
        (severityToScore(a.severity, a.severityScore) * 5 +
          (a.confirmations || 1)),
    )
    .slice(0, 5);

  const spatialClusters = computeIssueHotspotClusters(reports);

  return {
    totalCount: reports.length,
    openCount: openReports.length,
    resolvedCount: resolvedReports.length,
    wardBreakdown,
    topCategories,
    topHotspots,
    spatialClusters,
    infrastructurePins,
    wardCount: wards.length,
  };
}

function synthesizeLocalCopilotReply(question, liveContext, langMode) {
  if (liveContext.totalCount === 0) {
    return 'No live reports are currently stored. Submit a field report, run Vehicle Live AI, or load sample Bengaluru field data first.';
  }

  const q = String(question || '').toLowerCase();
  const topHotspot = liveContext.topHotspots[0];
  const worstWard = liveContext.wardBreakdown[0];
  const topCat = liveContext.topCategories[0];

  if (q.includes('work order') || q.includes('draft') || q.includes('bbmp')) {
    if (!topHotspot) {
      return 'No open hotspots currently require a BBMP work order.';
    }
    const study =
      GLOBAL_CIVIC_CASE_STUDIES[topHotspot.category] ||
      GLOBAL_CIVIC_CASE_STUDIES.BLACKSPOT;
    return [
      `BBMP PRIORITY WORK ORDER — #${topHotspot.id}`,
      `Ward: Ward ${topHotspot.wardNumber} (${topHotspot.ward})`,
      `Location: ${topHotspot.address} (${Number(topHotspot.lat).toFixed(4)}, ${Number(topHotspot.lng).toFixed(4)})`,
      `Issue: ${formatCategoryLabel(topHotspot.category)} · Severity ${topHotspot.severity} · ${topHotspot.confirmations}x confirmed`,
      `Action: ${study.bengaluruAction}`,
      `Precedent (${study.cities}): ${study.playbook}`,
    ].join('\n');
  }

  if (
    q.includes('other cities') ||
    q.includes('global') ||
    q.includes('solve') ||
    q.includes('case')
  ) {
    const primaryCat = topCat?.category || topHotspot?.category || 'BLACKSPOT';
    const primaryStudy =
      GLOBAL_CIVIC_CASE_STUDIES[primaryCat] || GLOBAL_CIVIC_CASE_STUDIES.BLACKSPOT;
    return [
      `Top Active Issue: ${formatCategoryLabel(primaryCat)} (${topCat?.count || 0} open pins).`,
      `Global Precedent — ${primaryStudy.cities}: ${primaryStudy.playbook}`,
      `BBMP Action: ${primaryStudy.bengaluruAction}`,
    ].join('\n\n');
  }

  const wardLines = liveContext.wardBreakdown
    .slice(0, 4)
    .map(
      (w) =>
        `• ${w.ward} (W${w.wardNumber}): ${w.open} open, ${w.resolved} resolved (${w.totalUpvotes} confirmations)`,
    );

  return [
    langMode === 'KN'
      ? `ಲೈವ್ ನಕ್ಷೆ: ${liveContext.openCount} ತೆರೆದ, ${liveContext.resolvedCount} ಪರಿಹರಿಸಲಾಗಿದೆ.`
      : `LIVE TELEMETRY: ${liveContext.openCount} open / ${liveContext.resolvedCount} resolved (${liveContext.infrastructurePins.length} BIN_NEEDED pins).`,
    ...wardLines,
    worstWard
      ? `Priority Ward: ${worstWard.ward} (${worstWard.open} open).`
      : '',
  ]
    .filter(Boolean)
    .join('\n');
}

export async function askCivicCopilot({ question, liveContext, langMode = 'EN' }) {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY || '';
  if (apiKey && liveContext.totalCount > 0) {
    const controller = new AbortController();
    const timeoutId = window.setTimeout(() => controller.abort(), 7000);
    try {
      const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
      const res = await fetch(endpoint, {
        method: 'POST',
        signal: controller.signal,
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                {
                  text: `You are NammaCivic OS Civic AI Analyst for Bengaluru (BBMP). Answer concisely using ONLY this live telemetry (${langMode === 'KN' ? 'Kannada' : 'English'}):\n${JSON.stringify(liveContext)}\nQuestion: ${question}`,
                },
              ],
            },
          ],
          generationConfig: { temperature: 0.25 },
        }),
      });
      if (res.ok) {
        const json = await res.json();
        const text = json?.candidates?.[0]?.content?.parts?.[0]?.text;
        if (text && text.trim()) {
          return { text: text.trim(), source: 'GEMINI_2_5_FLASH' };
        }
      }
    } catch {
      // Fall back to deterministic local engine
    } finally {
      window.clearTimeout(timeoutId);
    }
  }

  return {
    text: synthesizeLocalCopilotReply(question, liveContext, langMode),
    source: 'LOCAL_CIVIC_ENGINE',
  };
}
