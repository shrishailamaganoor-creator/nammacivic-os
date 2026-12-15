import { useMemo, useState } from 'react';
import {
  ArrowUpRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Construction,
  Globe2,
  Lock,
  MapPin,
  Radar,
  RefreshCw,
  ShieldCheck,
  Sliders,
  Trash2,
  Users,
} from 'lucide-react';
import { useCivic } from '../../context/CivicContext';
import { tr } from '../../utils/i18n';
import { computeWardResourceForecast } from '../../utils/spatial';
import { BottleneckImpactChart } from '../CivicCharts';

const GLOBAL_PLAYBOOK = [
  {
    key: 'seoulRfid',
    city: 'Seoul, South Korea',
    model: 'Volume-Based RFID & Pay-As-You-Throw',
    target: 'Bengaluru BWGs (100+ unit apartments & tech parks)',
    impact: 'Cuts mixed wet-waste haulage volume by ~30%',
  },
  {
    key: 'singaporeDuctBins',
    city: 'Singapore',
    model: 'Underground Compactor Bins & Multi-Agency Road-Cut Sync',
    target: 'High-density IT corridors (Mahadevapura / ORR)',
    impact: 'Eliminates roadside blackspots & repeat road digging',
  },
  {
    key: 'tokyoPrecision',
    city: 'Indore / Surat, India',
    model: 'GPS Route Discipline, Source Separation & Fixed 15-Min Pickups',
    target: 'Residential wards (Jayanagar / Indiranagar)',
    impact: 'Replaces erratic 6–8 AM windows with exact 15-min GPS slots',
  },
];

export default function GovtCommandView() {
  const {
    wards,
    roadCuts,
    bwgLogs,
    smartBinClusters,
    policySimulations,
    setActiveRole,
    approveBinCluster,
    reallocateSurplusFleet,
    toggleRoadMoratorium,
    togglePolicySimulation,
    setSelectedEntity,
    focusMap,
    setMobileView,
    undoRevision,
    langMode,
  } = useCivic();

  const [popGrowthPct, setPopGrowthPct] = useState(12);
  const [targetSlaHours, setTargetSlaHours] = useState(24);
  const [commandBanner, setCommandBanner] = useState(null);

  const forecasts = useMemo(
    () =>
      wards.map((ward) =>
        computeWardResourceForecast(ward, smartBinClusters, {
          popGrowthPct,
          targetSlaHours,
          policySimulations,
        }),
      ),
    [wards, smartBinClusters, popGrowthPct, targetSlaHours, policySimulations],
  );

  const totals = useMemo(() => {
    return forecasts.reduce(
      (acc, f) => ({
        assignedTippers: acc.assignedTippers + f.assignedTippers,
        aiRequiredTippers: acc.aiRequiredTippers + f.aiRequiredTippers,
        tipperDeficit: acc.tipperDeficit + f.tipperDeficit,
        newJobsNeeded: acc.newJobsNeeded + f.newJobsNeeded,
        communalBinsNeeded: acc.communalBinsNeeded + f.communalBinsNeeded,
      }),
      {
        assignedTippers: 0,
        aiRequiredTippers: 0,
        tipperDeficit: 0,
        newJobsNeeded: 0,
        communalBinsNeeded: 0,
      },
    );
  }, [forecasts]);

  const handleApproveCluster = (cluster) => {
    approveBinCluster(cluster.id, cluster.ward, cluster.anchorStreet);
    setSelectedEntity({ type: 'cluster', id: cluster.id });
    focusMap([cluster.lat, cluster.lng], 17);
    setCommandBanner({
      rev: undoRevision,
      text: `BIN_APPROVED at ${cluster.anchorStreet} (${cluster.ward}). Ward infrastructure score updated.`,
    });
  };

  const handleReallocate = () => {
    reallocateSurplusFleet({ popGrowthPct, targetSlaHours });
    setCommandBanner({
      rev: undoRevision,
      text: 'Surplus tippers transferred & deficit wards balanced to 0 deficit.',
    });
  };

  const activeBanner =
    commandBanner && commandBanner.rev === undoRevision
      ? commandBanner.text
      : null;

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="space-y-2.5 border-b border-[#E8EAED] pb-3.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <h1 className="text-base font-medium leading-snug text-[#202124]">
              {tr('command_title', langMode)}
            </h1>
            <p className="text-xs leading-snug text-[#70757A]">
              {tr('command_subtitle', langMode)}
            </p>
          </div>
          <span className="font-mono-data rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-[10px] font-medium text-[#1967D2]">
            COMMAND OPS
          </span>
        </div>

        {activeBanner && (
          <div className="rounded-xl bg-[#E6F4EA] px-3 py-2 text-xs font-medium text-[#137333]">
            {activeBanner}
          </div>
        )}

        {/* Quick Link to Civic Data Analyst & 1-Click Executive Dossier */}
        <button
          type="button"
          onClick={() => setActiveRole('ANALYST')}
          className="flex w-full items-center justify-between gap-2 rounded-xl border border-[#D2E3FC] bg-[#F8FAFF] px-3 py-2.5 text-left text-xs transition-colors hover:bg-[#E8F0FE]"
        >
          <div className="flex items-center gap-2">
            <BarChart3 className="h-4 w-4 text-[#1A73E8]" aria-hidden="true" />
            <div>
              <div className="font-medium text-[#202124]">
                Open Data Analyst &amp; Visual Graphs
              </div>
              <div className="text-[11px] text-[#70757A]">
                Seriousness Index, Charts, 3 Cited Playbooks &amp; Dossier
              </div>
            </div>
          </div>
          <ArrowUpRight className="h-4 w-4 shrink-0 text-[#1A73E8]" aria-hidden="true" />
        </button>
      </div>

      {/* 1. AI SPATIAL HOTSPOT CLUSTERING & SMART DUSTBIN PLACEMENT */}
      <section className="space-y-2.5 rounded-xl border border-black/[0.06] bg-[#F7F7F5] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Radar className="h-3.5 w-3.5 text-[#92400E]" aria-hidden="true" />
            <h2 className="text-xs font-semibold text-[#0A0A0A]">
              {tr('command_clusters', langMode)}
            </h2>
          </div>
          <span className="font-mono-data text-[10px] font-semibold text-[#92400E]">
            {smartBinClusters.length} ZONES
          </span>
        </div>

        {smartBinClusters.length === 0 ? (
          <div className="rounded-xl border border-black/[0.06] bg-white p-3 text-xs text-[#52525B]">
            No 150m clusters with 3+ open blackspots currently active.
          </div>
        ) : (
          <div className="space-y-2">
            {smartBinClusters.map((cluster) => (
              <div
                key={cluster.id}
                className={`rounded-xl border p-3 text-xs ${
                  cluster.approved
                    ? 'border-emerald-200 bg-white'
                    : 'border-amber-200 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-[#0A0A0A]">
                        {cluster.anchorStreet}
                      </span>
                      <span
                        className={`font-mono-data rounded-md border px-1.5 py-0.5 text-[9px] font-semibold ${
                          cluster.approved
                            ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                            : 'border-amber-200 bg-amber-50 text-[#92400E]'
                        }`}
                      >
                        {cluster.status}
                      </span>
                    </div>
                    <div className="font-mono-data mt-0.5 text-[10px] text-[#52525B]">
                      {cluster.lat.toFixed(5)}, {cluster.lng.toFixed(5)} · Ward{' '}
                      {cluster.wardNumber} ({cluster.ward})
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedEntity({ type: 'cluster', id: cluster.id });
                      focusMap([cluster.lat, cluster.lng], 17);
                      setMobileView('MAP');
                    }}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-black/15 bg-white px-2.5 py-1 text-[10px] font-medium text-[#0A0A0A] hover:bg-[#F5F5F3] sm:min-h-[30px]"
                  >
                    <MapPin className="h-3 w-3 text-[#92400E]" aria-hidden="true" />
                    Zoom
                  </button>
                </div>

                <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-mono-data font-semibold text-[#92400E]">
                    {cluster.overflowCount30d} repeat overflows (last 30d)
                  </span>
                  <span className="font-mono-data text-[#52525B]">
                    {cluster.pinCount} clustered open pins
                  </span>
                </div>

                <div className="mt-1.5 rounded-xl border border-black/[0.06] bg-[#F7F7F5] px-2.5 py-1.5 text-[11px] font-medium text-[#0A0A0A]">
                  <Trash2
                    className="mr-1.5 inline h-3 w-3 text-[#059669]"
                    aria-hidden="true"
                  />
                  {cluster.recommendation}
                </div>

                <button
                  type="button"
                  disabled={cluster.approved}
                  onClick={() => handleApproveCluster(cluster)}
                  className={`mt-2.5 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium shadow-xs transition-colors sm:min-h-[40px] ${
                    cluster.approved
                      ? 'cursor-default bg-[#E6F4EA] text-[#188038] shadow-none'
                      : 'bg-[#1A73E8] text-white hover:bg-[#1557B0]'
                  }`}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                  {cluster.approved
                    ? 'BIN_APPROVED · Dispatch Scheduled'
                    : 'Approve & Dispatch Bin Installation'}
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* 2. FLEET, WORKFORCE & NEW JOBS DEFICIT CALCULATOR */}
      <section className="space-y-3 rounded-xl border border-black/[0.06] bg-[#F7F7F5] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Users className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
            <h2 className="text-xs font-semibold text-[#0A0A0A]">
              {tr('command_deficit', langMode)}
            </h2>
          </div>
          <span className="font-mono-data text-[10px] font-semibold text-[#92400E]">
            +{totals.tipperDeficit} TIPPERS · +{totals.newJobsNeeded} JOBS
          </span>
        </div>

        {/* Interactive Simulation Sliders */}
        <div className="grid grid-cols-1 gap-3 rounded-xl border border-black/[0.06] bg-white p-3 sm:grid-cols-2">
          <div>
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <label
                htmlFor="pop-growth-slider"
                className="inline-flex items-center gap-1 font-medium text-[#52525B]"
              >
                <Sliders className="h-3 w-3 text-[#059669]" aria-hidden="true" />
                Population Growth %
              </label>
              <span className="font-mono-data font-semibold text-[#059669]">
                +{popGrowthPct}%
              </span>
            </div>
            <input
              id="pop-growth-slider"
              type="range"
              min={0}
              max={30}
              step={2}
              value={popGrowthPct}
              onChange={(e) => setPopGrowthPct(Number(e.target.value))}
              className="w-full accent-[#0A0A0A]"
            />
          </div>

          <div>
            <div className="mb-1 flex items-center justify-between text-[11px]">
              <label
                htmlFor="target-sla-slider"
                className="font-medium text-[#52525B]"
              >
                Target SLA Hours
              </label>
              <span className="font-mono-data font-semibold text-[#92400E]">
                {targetSlaHours}h
              </span>
            </div>
            <input
              id="target-sla-slider"
              type="range"
              min={6}
              max={48}
              step={6}
              value={targetSlaHours}
              onChange={(e) => setTargetSlaHours(Number(e.target.value))}
              className="w-full accent-[#0A0A0A]"
            />
          </div>
        </div>

        {/* Ward Resource Table */}
        <div className="flex items-center justify-end text-[10px] font-medium text-[#52525B] sm:hidden">
          <span>{tr('map_scrollCue', langMode)}</span>
        </div>
        <div className="max-w-full overflow-x-auto rounded-xl border border-black/[0.06] bg-white">
          <table className="w-full min-w-[340px] border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-black/[0.06] bg-[#F7F7F5] text-[10px] font-semibold text-[#52525B]">
                <th className="sticky left-0 z-10 bg-[#F7F7F5] px-2 py-2">Ward</th>
                <th className="px-1.5 py-2 text-right">Now</th>
                <th className="px-1.5 py-2 text-right">Req</th>
                <th className="px-1.5 py-2 text-right">Gap</th>
                <th className="px-1.5 py-2 text-right">+Jobs</th>
                <th className="px-2 py-2 text-right">Bins</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06]">
              {forecasts.map((f) => (
                <tr key={f.wardNumber} className="bg-white">
                  <td className="sticky left-0 z-10 bg-white px-2 py-2">
                    <div className="font-semibold text-[#0A0A0A]">
                      {f.wardName}
                    </div>
                    <div className="font-mono-data text-[9px] text-[#52525B]">
                      W{f.wardNumber} · {f.infraScore}/100
                    </div>
                  </td>
                  <td className="font-mono-data px-1.5 py-2 text-right text-[#0A0A0A]">
                    {f.assignedTippers}
                  </td>
                  <td className="font-mono-data px-1.5 py-2 text-right font-semibold text-[#0A0A0A]">
                    {f.aiRequiredTippers}
                  </td>
                  <td className="font-mono-data px-1.5 py-2 text-right">
                    <span
                      className={`font-semibold ${
                        f.tipperDeficit > 0 ? 'text-[#DC2626]' : 'text-[#059669]'
                      }`}
                    >
                      {f.tipperDeficit > 0 ? `+${f.tipperDeficit}` : '0'}
                    </span>
                  </td>
                  <td className="font-mono-data px-1.5 py-2 text-right font-semibold text-[#92400E]">
                    {f.newJobsNeeded > 0 ? `+${f.newJobsNeeded}` : '0'}
                  </td>
                  <td className="font-mono-data px-2 py-2 text-right text-[#0A0A0A]">
                    {f.communalBinsNeeded}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <button
          type="button"
          onClick={handleReallocate}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#1557B0] sm:min-h-[40px]"
        >
          <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
          {tr('command_reallocate', langMode)}
        </button>
      </section>

      {/* 3. REPEAT ROAD-DIGGING COORDINATION & 6-MONTH MORATORIUM ENGINE */}
      <section className="space-y-3 rounded-xl border border-[#E8EAED] bg-white p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Construction
              className="h-4 w-4 text-[#D93025]"
              aria-hidden="true"
            />
            <h2 className="text-[13px] font-medium text-[#202124]">
              {tr('command_roadCuts', langMode)}
            </h2>
          </div>
          <span className="font-mono-data text-[10px] font-semibold text-[#D93025]">
            {roadCuts.filter((r) => !r.moratoriumLocked).length} UNLOCKED
          </span>
        </div>

        <div className="rounded-xl border border-[#E8EAED] bg-white p-2.5">
          <BottleneckImpactChart roadCuts={roadCuts} />
        </div>

        <div className="space-y-2">
          {roadCuts.map((corridor) => {
            const locked = Boolean(corridor.moratoriumLocked);
            const wasteLakhs = (corridor.estimatedWasteInr / 100000).toFixed(1);

            return (
              <div
                key={corridor.id}
                className={`rounded-xl border p-3 text-xs ${
                  locked
                    ? 'border-emerald-200 bg-white'
                    : 'border-rose-200 bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0A0A0A]">
                      {corridor.corridorName}
                    </div>
                    <div className="mt-0.5 flex flex-wrap items-center gap-2 text-[10px]">
                      <span className="font-mono-data font-semibold text-[#DC2626]">
                        Dug {corridor.digCount}x / {corridor.windowMonths}mo
                      </span>
                      <span className="text-[#52525B]">·</span>
                      <span className="font-mono-data font-semibold text-[#92400E]">
                        Est. ₹{wasteLakhs}L public funds wasted
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      const mid =
                        corridor.coords[Math.floor(corridor.coords.length / 2)];
                      setSelectedEntity({ type: 'roadCut', id: corridor.id });
                      focusMap(mid, 16);
                      setMobileView('MAP');
                    }}
                    className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl border border-black/15 bg-white px-2.5 py-1 text-[10px] font-medium text-[#0A0A0A] hover:bg-[#F5F5F3] sm:min-h-[30px]"
                  >
                    <MapPin className="h-3 w-3 text-[#DC2626]" aria-hidden="true" />
                    Locate
                  </button>
                </div>

                {/* Multi-Agency Conflict Table */}
                <div className="mt-2 flex items-center justify-end text-[10px] font-medium text-[#52525B]">
                  <span>{tr('map_scrollCue', langMode)}</span>
                </div>
                <div className="mt-1 max-w-full overflow-x-auto rounded-xl border border-black/[0.06]">
                  <table className="w-full min-w-[380px] border-collapse text-left text-[10px]">
                    <thead>
                      <tr className="border-b border-black/[0.06] bg-[#F7F7F5] text-[#52525B]">
                        <th className="sticky left-0 z-10 bg-[#F7F7F5] px-2 py-1.5">
                          Agency &amp; Work
                        </th>
                        <th className="px-2 py-1.5">Cut Date</th>
                        <th className="px-2 py-1.5">Permit / Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-black/[0.06] bg-white">
                      {corridor.events.map((ev) => (
                        <tr key={ev.permitId}>
                          <td className="sticky left-0 z-10 bg-white px-2 py-1.5 font-medium text-[#0A0A0A]">
                            {ev.agency}
                          </td>
                          <td className="font-mono-data px-2 py-1.5 text-[#52525B]">
                            {ev.date}
                          </td>
                          <td className="font-mono-data px-2 py-1.5 font-semibold text-[#92400E]">
                            {ev.status}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                <button
                  type="button"
                  onClick={() => toggleRoadMoratorium(corridor.id)}
                  aria-pressed={locked}
                  className={`mt-2.5 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full px-4 py-2 text-xs font-medium transition-colors sm:min-h-[40px] ${
                    locked
                      ? 'bg-[#E6F4EA] text-[#188038] hover:bg-[#CEEAD6]'
                      : 'bg-[#FCE8E6] text-[#C5221F] hover:bg-[#F9D0CC]'
                  }`}
                >
                  {locked ? (
                    <Lock className="h-3.5 w-3.5" aria-hidden="true" />
                  ) : (
                    <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                  )}
                  {locked
                    ? 'Evidence Logged — 6-Month Moratorium ACTIVE (Shared Duct)'
                    : 'Hold Digging Permit & Log 6-Month Moratorium'}
                </button>
              </div>
            );
          })}
        </div>
      </section>

      {/* 4. GLOBAL BEST-PRACTICE POLICY BENCHMARKS DRAWER */}
      <section className="space-y-2.5 rounded-xl border border-black/[0.06] bg-[#F7F7F5] p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Globe2 className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
            <h2 className="text-xs font-semibold text-[#0A0A0A]">
              {tr('command_playbooks', langMode)}
            </h2>
          </div>
          <span className="font-mono-data text-[10px] font-semibold text-[#059669]">
            {Object.values(policySimulations).filter(Boolean).length}/3 ACTIVE
          </span>
        </div>

        <div className="space-y-2">
          {GLOBAL_PLAYBOOK.map((item) => {
            const active = Boolean(policySimulations[item.key]);
            return (
              <div
                key={item.key}
                className={`rounded-xl border p-3 text-xs transition-colors ${
                  active
                    ? 'border-emerald-200 bg-emerald-50/40'
                    : 'border-black/[0.06] bg-white'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="font-semibold text-[#0A0A0A]">
                      {item.city}
                    </div>
                    <div className="text-[11px] font-semibold text-[#059669]">
                      {item.model}
                    </div>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={active}
                    onClick={() => togglePolicySimulation(item.key)}
                    className={`shrink-0 rounded-full px-3 py-1 text-[11px] font-medium transition-colors ${
                      active
                        ? 'bg-[#1A73E8] text-white'
                        : 'bg-[#C2E7FF]/70 text-[#001D35] hover:bg-[#C2E7FF]'
                    }`}
                  >
                    {active ? 'Simulating ON' : 'Simulate Policy'}
                  </button>
                </div>
                <div className="mt-1.5 text-[11px] text-[#52525B]">
                  Target:{' '}
                  <span className="font-medium text-[#0A0A0A]">
                    {item.target}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#52525B]">
                  Projected Impact: {item.impact}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Live BWG 4-Stream Logs */}
      <section className="space-y-2">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold tracking-tight text-[#0A0A0A]">
            BWG 4-Stream Segregation Logs ({bwgLogs.length})
          </h2>
          {policySimulations.seoulRfid && (
            <span className="font-mono-data text-[10px] font-semibold text-[#059669]">
              SEOUL RFID: -30% WET LOAD
            </span>
          )}
        </div>

        <div className="space-y-1.5">
          {bwgLogs.map((log) => {
            const effectiveWetKg = policySimulations.seoulRfid
              ? Math.round(log.wetKg * 0.7)
              : log.wetKg;
            return (
              <div
                key={log.id}
                className="rounded-xl border border-black/[0.06] bg-[#F7F7F5] p-3 text-xs"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#0A0A0A]">
                    <Building2
                      className="h-3.5 w-3.5 text-[#52525B]"
                      aria-hidden="true"
                    />
                    {log.complexName}
                  </span>
                  <span
                    className={`font-mono-data rounded-md border px-1.5 py-0.5 text-[9px] font-semibold ${
                      log.status === 'COMPLIANT_4_STREAM'
                        ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                        : log.status === 'SPOT_CHECK_PENDING'
                          ? 'border-amber-200 bg-amber-50 text-amber-800'
                          : 'border-rose-200 bg-rose-50 text-rose-800'
                    }`}
                  >
                    {log.status}
                  </span>
                </div>
                <div className="font-mono-data mt-2 grid grid-cols-4 gap-1 text-center text-[10px]">
                  <div className="rounded-lg border border-emerald-200 bg-emerald-50 py-1 font-semibold text-emerald-800">
                    W {effectiveWetKg}kg
                  </div>
                  <div className="rounded-lg border border-[#0052CC]/20 bg-[#0052CC]/10 py-1 font-semibold text-[#0052CC]">
                    D {log.dryKg}kg
                  </div>
                  <div className="rounded-lg border border-amber-200 bg-amber-50 py-1 font-semibold text-amber-800">
                    S {log.sanitaryKg}kg
                  </div>
                  <div className="rounded-lg border border-rose-200 bg-rose-50 py-1 font-semibold text-rose-800">
                    X {log.specialKg}kg
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
