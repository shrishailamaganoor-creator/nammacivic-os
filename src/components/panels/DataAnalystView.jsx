import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
  Droplets,
  FileText,
  Flame,
  Globe2,
  Mail,
  MapPin,
  Printer,
  Send,
  ShieldAlert,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { useCivic } from '../../context/CivicContext';
import {
  buildAdoptionBriefText,
  buildExecutiveDossier,
  buildNegligenceBlast,
  computeMunicipalAnalytics,
} from '../../utils/civicAnalytics';
import { matchesSearchAndBounds } from '../../utils/spatial';
import { tr } from '../../utils/i18n';
import {
  BottleneckImpactChart,
  ReliabilityTrendChart,
  StarRatingBar,
  WardSeriousnessChart,
  WasteDiversionDonutChart,
} from '../CivicCharts';

function downloadBlobFile(filename, content, mimeType = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export default function DataAnalystView() {
  const {
    reports,
    fleet,
    bwgLogs,
    roadCuts,
    wards,
    smartBinClusters,
    policySimulations,
    setActiveRole,
    setSelectedWard,
    focusMap,
    setSelectedEntity,
    approveBinCluster,
    togglePolicySimulation,
    searchQuery,
    filterByMapBounds,
    mapViewportBounds,
    openCouncillorMailer,
    langMode,
  } = useCivic();

  const [activeSubTab, setActiveSubTab] = useState('KPIS'); // 'KPIS' | 'BENCHMARKS' | 'DOSSIER'
  const [expandedBriefId, setExpandedBriefId] = useState(null);
  const [showDossierPreview, setShowDossierPreview] = useState(false);
  const [selectedNegligenceId, setSelectedNegligenceId] = useState('');
  const [copiedKey, setCopiedKey] = useState(null);

  const analytics = useMemo(
    () =>
      computeMunicipalAnalytics({
        reports,
        fleet,
        bwgLogs,
        roadCuts,
        wards,
        smartBinClusters,
        policySimulations,
      }),
    [
      reports,
      fleet,
      bwgLogs,
      roadCuts,
      wards,
      smartBinClusters,
      policySimulations,
    ],
  );

  const dossier = useMemo(() => buildExecutiveDossier(analytics), [analytics]);

  const effectiveNegligenceId = useMemo(() => {
    if (
      selectedNegligenceId &&
      analytics.negligenceTargets.some((t) => t.id === selectedNegligenceId)
    ) {
      return selectedNegligenceId;
    }
    return analytics.negligenceTargets[0]?.id || '';
  }, [selectedNegligenceId, analytics.negligenceTargets]);

  const selectedNegligenceTarget = useMemo(
    () =>
      analytics.negligenceTargets.find((t) => t.id === effectiveNegligenceId) ||
      null,
    [analytics.negligenceTargets, effectiveNegligenceId],
  );

  const negligenceBlast = useMemo(
    () => buildNegligenceBlast(selectedNegligenceTarget, analytics),
    [selectedNegligenceTarget, analytics],
  );

  const avgPickupPct = useMemo(() => {
    if (!analytics.seriousness.wards.length) return 82;
    return Math.round(
      analytics.seriousness.wards.reduce((s, w) => s + w.pickupScorePct, 0) /
        analytics.seriousness.wards.length,
    );
  }, [analytics.seriousness.wards]);

  const filteredWaterItems = useMemo(
    () =>
      analytics.waterDrainage.items.filter((item) =>
        matchesSearchAndBounds({
          textParts: [item.title, item.ward, item.detail, item.statusLabel],
          lat: item.coords?.[0],
          lng: item.coords?.[1],
          searchQuery,
          filterByMapBounds,
          mapViewportBounds,
        }),
      ),
    [analytics.waterDrainage.items, searchQuery, filterByMapBounds, mapViewportBounds],
  );

  const handleCopy = async (text, key) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    } catch {
      // Clipboard blocked
    }
  };

  const handleFocusWard = (wardName) => {
    const ward = wards.find((w) => w.wardName === wardName);
    setSelectedWard(wardName);
    if (ward) focusMap(ward.center, 14);
  };

  const handleFocusCoords = (coords, entityType, id) => {
    if (Array.isArray(coords) && coords.length === 2) {
      focusMap(coords, 15);
    }
    if (entityType && id) {
      setSelectedEntity({ type: entityType, id });
    }
  };

  const POLICY_BY_MATCH = {
    'MATCH-SEOUL-PAYT': 'seoulRfid',
    'MATCH-SINGAPORE-DUCT': 'singaporeDuctBins',
    'MATCH-INDORE-ROUTE': 'tokyoPrecision',
  };

  const activeUnsolvedCount = analytics.globalMatches.filter(
    (m) => !m.isSolved,
  ).length;

  return (
    <div className="divide-y divide-[#E8EAED]">
      {/* Header + 3 Crisp KPI Readouts */}
      <div className="pb-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-base font-medium leading-snug text-[#202124]">
              {tr('analyst_title', langMode)}
            </h1>
            <p className="text-xs leading-snug text-[#70757A]">
              {tr('analyst_subtitle', langMode)}
            </p>
          </div>
          <span className="font-mono-data shrink-0 rounded-full bg-[#E8F0FE] px-2.5 py-1 text-[10px] font-semibold text-[#1967D2]">
            LIVE ANALYTICS
          </span>
        </div>

        <div className="mt-3 grid grid-cols-3 divide-x divide-[#E8EAED] rounded-xl border border-[#E8EAED] bg-[#F8F9FA] py-2 text-center">
          <div className="px-2">
            <div className="text-[10px] text-[#70757A]">Seriousness</div>
            <div className="font-mono-data text-sm font-semibold text-[#202124]">
              {analytics.seriousness.cityScore}/100
            </div>
            <div
              className="text-[10px] font-medium"
              style={{ color: analytics.seriousness.color }}
            >
              {analytics.seriousness.label}
            </div>
          </div>
          <div className="px-2">
            <div className="text-[10px] text-[#70757A]">Waste Diverted</div>
            <div className="font-mono-data text-sm font-semibold text-[#188038]">
              {analytics.ledger.collectionRatePct}%
            </div>
            <div className="font-mono-data text-[10px] text-[#70757A]">
              {analytics.ledger.collectedDivertedKg.toLocaleString('en-IN')} kg
            </div>
          </div>
          <div className="px-2">
            <div className="text-[10px] text-[#70757A]">Verified SLA</div>
            <div className="font-mono-data text-sm font-semibold text-[#202124]">
              {analytics.missions.verifiedCount}/{analytics.missions.totalCount}
            </div>
            <div className="text-[10px] font-medium text-[#92400E]">
              {analytics.missions.criticalSlaCount} urgent open
            </div>
          </div>
        </div>

        {/* Google-Style Horizontal Filter / Sub-Tab Pills */}
        <div
          className="mt-3 flex items-center gap-1.5"
          role="tablist"
          aria-label="Civic Data Analyst tabs"
        >
          {[
            { id: 'KPIS', label: 'Charts & KPIs' },
            { id: 'BENCHMARKS', label: `Playbooks (${activeUnsolvedCount})` },
            { id: 'DOSSIER', label: '1-Click Report' },
          ].map((tab) => {
            const active = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveSubTab(tab.id)}
                className={`flex-1 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? 'bg-[#C2E7FF] text-[#001D35]'
                    : 'border border-[#DADCE0] bg-white text-[#3C4043] hover:bg-[#F8F9FA]'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: CHARTS + LIVE ANALYTICS LEDGER */}
      {activeSubTab === 'KPIS' && (
        <div className="divide-y divide-[#E8EAED]">
          {/* Graph 1: Ward Accountability & Seriousness Bar Chart */}
          <section className="py-3.5">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#202124]">
                <BarChart3 className="h-4 w-4 text-[#1A73E8]" aria-hidden="true" />
                Ward Performance Comparison
              </h2>
              <span className="text-[11px] text-[#70757A]">Click bar to zoom</span>
            </div>
            <div className="rounded-xl border border-[#E8EAED] bg-white p-2.5">
              <WardSeriousnessChart
                wards={analytics.seriousness.wards}
                clearance={analytics.ledger.wardClearance}
                onSelectWard={handleFocusWard}
              />
            </div>

            {/* Google Maps-Style Ward Rating Rows */}
            <div className="mt-2.5 divide-y divide-[#E8EAED]">
              {analytics.seriousness.wards.map((w) => {
                const rating5 = Number((1 + (w.score / 100) * 4).toFixed(1));
                return (
                  <button
                    key={w.wardNumber}
                    type="button"
                    onClick={() => handleFocusWard(w.wardName)}
                    className="flex w-full items-center justify-between gap-2 py-2 text-left hover:bg-[#F8F9FA]"
                  >
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[#202124]">
                        {w.wardName} · Ward {w.wardNumber}
                      </div>
                      <StarRatingBar
                        score5={rating5}
                        countText={`${w.verifiedCount} clean / ${w.openCount} open`}
                      />
                    </div>
                    <div className="shrink-0 text-right">
                      <span
                        className="font-mono-data text-xs font-semibold"
                        style={{ color: w.color }}
                      >
                        {w.score}/100
                      </span>
                      <div className="text-[10px] text-[#70757A]">
                        {w.label}
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Graph 2: Garbage Collection & Diversion Donut + Trend Line */}
          <section className="space-y-3 py-3.5">
            <div className="flex items-center justify-between">
              <h2 className="text-[13px] font-medium text-[#202124]">
                Garbage Collection &amp; Diversion Graph
              </h2>
              <span className="font-mono-data text-[11px] font-medium text-[#188038]">
                {analytics.ledger.totalGeneratedKg.toLocaleString('en-IN')} kg total
              </span>
            </div>
            <div className="rounded-xl border border-[#E8EAED] bg-white p-3">
              <WasteDiversionDonutChart ledger={analytics.ledger} />
            </div>
            <div className="rounded-xl border border-[#E8EAED] bg-white p-3">
              <ReliabilityTrendChart
                avgPickupPct={avgPickupPct}
                completionPct={analytics.missions.completionPct}
                verifiedCount={analytics.missions.verifiedCount}
              />
            </div>
          </section>

          {/* Graph 3 & Section: Water, Drainage & Dug-Road Bottlenecks */}
          <section className="space-y-2.5 py-3.5">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#202124]">
                <Droplets className="h-4 w-4 text-[#1A73E8]" aria-hidden="true" />
                Water, Drainage &amp; Road-Cut Graph
              </h2>
              <span className="font-mono-data text-[11px] text-[#D93025]">
                {analytics.waterDrainage.pendingCount} pending
              </span>
            </div>

            <div className="rounded-xl border border-[#E8EAED] bg-white p-3">
              <BottleneckImpactChart
                roadCuts={roadCuts}
                waterDrainage={analytics.waterDrainage}
              />
            </div>

            <div className="divide-y divide-[#E8EAED]">
              {filteredWaterItems.map((item) => (
                <div
                  key={item.id}
                  className="flex items-center justify-between gap-3 py-2.5"
                >
                  <div className="min-w-0">
                    <div className="truncate text-[13px] font-medium text-[#202124]">
                      {item.title}
                    </div>
                    <div className="truncate text-xs text-[#70757A]">
                      Ward {item.wardNumber} ({item.ward}) · {item.detail}
                    </div>
                    <div
                      className={`text-xs font-medium ${
                        item.resolved ? 'text-[#188038]' : 'text-[#D93025]'
                      }`}
                    >
                      {item.resolved ? 'Controlled' : 'Pending'} · {item.statusLabel}
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-1.5">
                    {!item.resolved && (
                      <button
                        type="button"
                        onClick={() => {
                          const isReportTicket = reports.some(
                            (r) => r.id === item.id,
                          );
                          openCouncillorMailer(
                            isReportTicket
                              ? { reportId: item.id }
                              : {
                                  id: item.id,
                                  wardName: item.ward,
                                  wardNumber: item.wardNumber,
                                  streetName: item.title,
                                  categoryLabel: 'Water, Drainage & Road-Cut Bottleneck',
                                  lat: item.coords?.[0],
                                  lng: item.coords?.[1],
                                  slaSummary: item.detail,
                                },
                          );
                        }}
                        className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-2.5 py-1 text-[11px] font-medium text-[#1967D2] hover:bg-[#D2E3FC]"
                      >
                        <Mail className="h-3 w-3" aria-hidden="true" />
                        <span>Mail Councillor</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        handleFocusCoords(
                          item.coords,
                          item.kind.includes('ROAD_CUT') ? 'roadCut' : 'report',
                          item.id,
                        )
                      }
                      className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#C2E7FF]/70 px-3 py-1 text-xs font-medium text-[#001D35] hover:bg-[#C2E7FF]"
                    >
                      <MapPin className="h-3 w-3" aria-hidden="true" />
                      Locate
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Top 3 Ranked Priorities */}
          <section className="space-y-2 py-3.5">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#202124]">
                <Sparkles className="h-4 w-4 text-[#1A73E8]" aria-hidden="true" />
                Top 3 Data-Driven Priorities
              </h2>
              <span className="text-[11px] text-[#70757A]">Auto-ranked</span>
            </div>

            <div className="divide-y divide-[#E8EAED]">
              {analytics.topPriorities.map((pri, index) => (
                <div key={pri.id} className="py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className={`font-semibold ${
                        pri.tone === 'crimson'
                          ? 'text-[#D93025]'
                          : 'text-[#92400E]'
                      }`}
                    >
                      Priority #{index + 1} · {pri.tag}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          openCouncillorMailer({
                            id: pri.id,
                            wardName: pri.ward,
                            wardNumber: pri.wardNumber,
                            streetName: pri.actionText,
                            categoryLabel: `Critical Ward Priority (${pri.tag})`,
                            slaSummary: pri.metricText,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-2.5 py-1 text-[10px] font-medium text-[#1967D2] hover:bg-[#D2E3FC]"
                      >
                        <Mail className="h-3 w-3" aria-hidden="true" />
                        Mail Councillor
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveRole(pri.targetRole)}
                        className="inline-flex items-center gap-0.5 rounded-full bg-[#C2E7FF]/70 px-2.5 py-1 text-[10px] font-medium text-[#001D35] hover:bg-[#C2E7FF]"
                      >
                        Fix now
                        <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-1 text-[13px] font-medium text-[#202124]">
                    {pri.actionText}
                  </div>
                  <div className="text-xs text-[#70757A]">{pri.metricText}</div>
                </div>
              ))}
            </div>
          </section>

          {/* Task Completion & New Dustbins Added */}
          <section className="space-y-2.5 py-3.5">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-[13px] font-medium text-[#202124]">
                <Trash2 className="h-4 w-4 text-[#188038]" aria-hidden="true" />
                Dustbins Added &amp; Mission SLA
              </h2>
              <span className="font-mono-data text-[11px] font-medium text-[#188038]">
                {analytics.dustbins.newlyApprovedCount} new ·{' '}
                {analytics.dustbins.totalOperational} active
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2 text-xs">
              <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5">
                <div className="text-[11px] text-[#70757A]">Verified Proofs</div>
                <div className="font-mono-data text-sm font-semibold text-[#188038]">
                  {analytics.missions.verifiedCount}/{analytics.missions.totalCount} ({analytics.missions.completionPct}%)
                </div>
              </div>
              <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5">
                <div className="text-[11px] text-[#70757A]">Cam / Mixed Rejects</div>
                <div className="font-mono-data text-sm font-semibold text-[#202124]">
                  {analytics.missions.cameraFlaggedTotal} cam · {analytics.missions.rejectedCount} mixed
                </div>
              </div>
            </div>

            <div className="divide-y divide-[#E8EAED]">
              {analytics.dustbins.log.map((bin) => (
                <div key={bin.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                  <div className="min-w-0">
                    <div className="truncate font-medium text-[#202124]">
                      {bin.location}
                    </div>
                    <div className="truncate text-[#70757A]">
                      Ward {bin.wardNumber} · {bin.capacity}
                    </div>
                    <div className="text-[#188038]">{bin.overflowReductionLabel}</div>
                  </div>
                  <span className="font-mono-data shrink-0 rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[10px] font-medium text-[#188038]">
                    {bin.status}
                  </span>
                </div>
              ))}

              {analytics.dustbins.pendingZones.map((zone) => (
                <div key={zone.id} className="space-y-2 py-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate font-medium text-[#202124]">
                        {zone.anchorStreet}
                      </div>
                      <div className="truncate text-[#70757A]">
                        {zone.ward} · {zone.recommendation}
                      </div>
                    </div>
                    <span className="shrink-0 text-[11px] font-medium text-[#92400E]">
                      Pending
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      approveBinCluster(zone.id, zone.ward, zone.anchorStreet)
                    }
                    className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#C2E7FF] px-4 py-1.5 text-xs font-medium text-[#001D35] hover:bg-[#A8D8FF] sm:min-h-[36px]"
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                    Approve Bin Installation ({zone.pinCount} pins)
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>
      )}

      {/* TAB 2: 3 CITED PLAYBOOKS FOR HUMAN OFFICER APPROVAL */}
      {activeSubTab === 'BENCHMARKS' && (
        <div className="divide-y divide-[#E8EAED]">
          <div className="py-3 text-xs text-[#5F6368]">
            <div className="inline-flex items-center gap-1.5 font-semibold text-[#1A73E8]">
              <Globe2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{tr('command_playbooks', langMode)}</span>
            </div>
            <div className="mt-0.5 text-[11px] text-[#70757A]">
              Evidence, Not Enforcement: maps active telemetry patterns to proven
              global SOPs for authorized BBMP/BSWML officer sign-off.
            </div>
          </div>

          {analytics.globalMatches.map((match) => {
            const isExpanded = expandedBriefId === match.id;
            const briefText = isExpanded
              ? buildAdoptionBriefText(match, analytics)
              : '';
            const simKey = POLICY_BY_MATCH[match.id];
            const simActive = simKey ? Boolean(policySimulations[simKey]) : false;

            return (
              <div key={match.id} className="space-y-2.5 py-3.5 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <span
                    className={`font-medium ${
                      match.isSolved ? 'text-[#188038]' : 'text-[#D93025]'
                    }`}
                  >
                    {match.detectedStatus}
                  </span>
                  {simKey && (
                    <button
                      type="button"
                      onClick={() => togglePolicySimulation(simKey)}
                      className={`rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                        simActive
                          ? 'bg-[#E6F4EA] text-[#188038]'
                          : 'bg-[#E8F0FE] text-[#1967D2] hover:bg-[#D2E3FC]'
                      }`}
                    >
                      {simActive ? 'Simulating ON' : 'Simulate Policy'}
                    </button>
                  )}
                </div>

                <h3 className="text-sm font-medium text-[#202124]">
                  {match.problemTitle}
                </h3>
                <div className="text-[#70757A]">{match.evidenceSummary}</div>

                <div className="rounded-xl border border-[#D2E3FC] bg-[#F8FAFF] p-3">
                  <div className="text-[11px] font-semibold text-[#1A73E8]">
                    {match.benchmarkCity}
                  </div>
                  <div className="mt-0.5 font-medium text-[#202124]">
                    {match.benchmarkModel}
                  </div>
                  <ul className="mt-1.5 space-y-1 text-[11px] text-[#5F6368]">
                    {match.sopSteps.map((step, idx) => (
                      <li key={step} className="flex gap-1.5">
                        <span className="font-mono-data font-semibold text-[#1A73E8]">
                          {idx + 1}.
                        </span>
                        <span>{step}</span>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-1.5 text-[11px] font-medium text-[#188038]">
                    {match.expectedOutcome}
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setExpandedBriefId(isExpanded ? null : match.id)
                  }
                  className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white hover:bg-[#1557B0]"
                >
                  <FileText className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>
                    {isExpanded
                      ? 'Hide Govt Adoption Brief'
                      : 'Generate Govt Adoption Brief'}
                  </span>
                </button>

                {isExpanded && (
                  <div className="space-y-2 rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5">
                    <pre className="font-mono-data max-h-44 overflow-auto whitespace-pre-wrap text-[10px] text-[#202124]">
                      {briefText}
                    </pre>
                    <div className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => handleCopy(briefText, match.id)}
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-full bg-[#C2E7FF]/70 px-3 py-1.5 text-xs font-medium text-[#001D35] hover:bg-[#C2E7FF]"
                      >
                        {copiedKey === match.id ? (
                          <Check className="h-3.5 w-3.5 text-[#188038]" />
                        ) : (
                          <Copy className="h-3.5 w-3.5" />
                        )}
                        {copiedKey === match.id ? 'Copied' : 'Copy Memo'}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          downloadBlobFile(
                            `bbmp-adoption-brief-${match.id.toLowerCase()}.txt`,
                            briefText,
                          )
                        }
                        className="inline-flex flex-1 items-center justify-center gap-1 rounded-full border border-[#DADCE0] bg-white px-3 py-1.5 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
                      >
                        <Download className="h-3.5 w-3.5" aria-hidden="true" />
                        Download
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* TAB 3: 1-CLICK EXECUTIVE REPORT & NEGLIGENCE BLAST */}
      {activeSubTab === 'DOSSIER' && (
        <div className="divide-y divide-[#E8EAED]">
          <section className="space-y-3 py-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="inline-flex items-center gap-1.5 text-sm font-medium text-[#202124]">
                  <Send className="h-4 w-4 text-[#188038]" aria-hidden="true" />
                  1-Click &ldquo;Send Govt Action Dossier&rdquo;
                </h2>
                <div className="font-mono-data mt-0.5 text-[11px] text-[#70757A]">
                  To: {dossier.toEmail}
                </div>
              </div>
              <span className="rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[10px] font-medium text-[#188038]">
                Live Synced
              </span>
            </div>

            <a
              href={dossier.mailtoHref}
              className="inline-flex min-h-[42px] w-full items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#1557B0]"
            >
              <Mail className="h-4 w-4" aria-hidden="true" />
              Send Govt Action Dossier (Email Commissioner)
            </a>

            <div className="grid grid-cols-3 gap-1.5">
              <button
                type="button"
                onClick={() => handleCopy(dossier.textBody, 'DOSSIER')}
                className="inline-flex items-center justify-center gap-1 rounded-full bg-[#C2E7FF]/70 px-2.5 py-2 text-xs font-medium text-[#001D35] hover:bg-[#C2E7FF]"
              >
                {copiedKey === 'DOSSIER' ? (
                  <Check className="h-3.5 w-3.5 text-[#188038]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                {copiedKey === 'DOSSIER' ? 'Copied' : 'Copy'}
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlobFile(
                    'nammacivic-govt-action-dossier.txt',
                    dossier.textBody,
                  )
                }
                className="inline-flex items-center justify-center gap-1 rounded-full border border-[#DADCE0] bg-white px-2.5 py-2 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                TXT
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlobFile(
                    'nammacivic-govt-action-dossier.html',
                    dossier.htmlReport,
                    'text/html;charset=utf-8',
                  )
                }
                className="inline-flex items-center justify-center gap-1 rounded-full border border-[#DADCE0] bg-white px-2.5 py-2 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
              >
                <Printer className="h-3.5 w-3.5" aria-hidden="true" />
                HTML
              </button>
            </div>

            <button
              type="button"
              onClick={() => setShowDossierPreview((prev) => !prev)}
              className="flex w-full items-center justify-between rounded-xl border border-[#E8EAED] bg-[#F8F9FA] px-3 py-2 text-xs font-medium text-[#202124] hover:bg-[#F1F3F4]"
            >
              <span>Preview Live Executive Dossier Text</span>
              {showDossierPreview ? (
                <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
              )}
            </button>

            {showDossierPreview && (
              <pre className="font-mono-data max-h-56 overflow-auto rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5 whitespace-pre-wrap text-[10px] leading-relaxed text-[#202124]">
                {dossier.textBody}
              </pre>
            )}
          </section>

          {/* 1-Click Evidence Accountability Notice */}
          <section className="space-y-3 py-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="inline-flex items-center gap-1.5 text-sm font-medium text-[#202124]">
                <Flame className="h-4 w-4 text-[#D93025]" aria-hidden="true" />
                Evidence Accountability Notice
              </h2>
              <span className="text-[11px] font-medium text-[#D93025]">
                Evidence Logged
              </span>
            </div>

            <div>
              <label
                htmlFor="negligence-target-select"
                className="mb-1 block text-xs text-[#70757A]"
              >
                Flagged ward, contractor, or unresolved issue
              </label>
              <select
                id="negligence-target-select"
                value={effectiveNegligenceId}
                onChange={(e) => setSelectedNegligenceId(e.target.value)}
                className="w-full rounded-xl border border-[#DADCE0] bg-white px-3 py-2 text-xs text-[#202124]"
              >
                {analytics.negligenceTargets.map((target) => (
                  <option key={target.id} value={target.id}>
                    [{target.kind}] W{target.wardNumber} · {target.title}
                  </option>
                ))}
              </select>
            </div>

            {selectedNegligenceTarget && negligenceBlast && (
              <div className="space-y-2.5 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1 font-medium text-[#202124]">
                    <ShieldAlert
                      className="h-3.5 w-3.5 text-[#D93025]"
                      aria-hidden="true"
                    />
                    Ward {selectedNegligenceTarget.wardNumber} (
                    {selectedNegligenceTarget.ward})
                  </span>
                  <span className="font-mono-data text-[10px] text-[#70757A]">
                    {selectedNegligenceTarget.coordsText}
                  </span>
                </div>
                <div className="rounded-lg bg-[#FCE8E6]/60 px-2.5 py-1.5 text-[11px] font-medium text-[#C5221F]">
                  {selectedNegligenceTarget.metric}
                </div>
                <pre className="font-mono-data max-h-32 overflow-auto rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5 whitespace-pre-wrap text-[10px] text-[#202124]">
                  {negligenceBlast.publicBlast}
                </pre>

                <div className="flex flex-wrap gap-2">
                  <a
                    href={negligenceBlast.mailtoHref}
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#D93025] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#B31412] sm:min-h-[38px]"
                  >
                    <Mail className="h-3.5 w-3.5" aria-hidden="true" />
                    Email Escalation
                  </a>
                  <button
                    type="button"
                    onClick={() =>
                      handleCopy(negligenceBlast.publicBlast, 'BLAST')
                    }
                    className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#C2E7FF] px-3 py-1.5 text-xs font-medium text-[#001D35] hover:bg-[#A8D8FF] sm:min-h-[38px]"
                  >
                    {copiedKey === 'BLAST' ? (
                      <Check className="h-3.5 w-3.5 text-[#188038]" />
                    ) : (
                      <Copy className="h-3.5 w-3.5" />
                    )}
                    {copiedKey === 'BLAST' ? 'Copied' : 'Copy Blast'}
                  </button>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    downloadBlobFile(
                      `nammacivic-negligence-${selectedNegligenceTarget.id.toLowerCase()}.txt`,
                      negligenceBlast.officialEmailBody,
                    )
                  }
                  className="inline-flex w-full items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] bg-white px-3 py-1.5 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
                >
                  <AlertTriangle
                    className="h-3.5 w-3.5 text-[#F9AB00]"
                    aria-hidden="true"
                  />
                  Download Timestamped Notice
                </button>
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
