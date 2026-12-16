import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bot,
  ExternalLink,
  Globe2,
  Loader2,
  MapPin,
  RefreshCw,
  Search,
  Trash2,
  Truck,
  Users,
} from 'lucide-react';
import { useCivicStore } from '../context/CivicStoreContext';
import { formatCategoryLabel } from '../utils/spatial';

function extractGroundingCitations(candidate) {
  const chunks = candidate?.groundingMetadata?.groundingChunks;
  if (!Array.isArray(chunks)) return [];
  const seen = new Set();
  const citations = [];
  for (const chunk of chunks) {
    const uri = chunk?.web?.uri;
    if (!uri || seen.has(uri)) continue;
    seen.add(uri);
    citations.push({
      uri,
      title: chunk?.web?.title || uri,
    });
  }
  return citations;
}

export default function GovtAIAdvisor() {
  const {
    reports,
    infrastructurePins,
    wardAllocations,
    telemetrySummary,
    effectiveOnline,
    focusMap,
    setSelectedEntity,
    setMobileView,
  } = useCivicStore();

  const apiKey = import.meta.env.VITE_GEMINI_API_KEY || '';

  const [groundedReport, setGroundedReport] = useState('');
  const [citations, setCitations] = useState([]);
  const [searchQueries, setSearchQueries] = useState([]);
  const [isSearching, setIsSearching] = useState(false);
  const [apiError, setApiError] = useState(null);
  const lastFetchedSignatureRef = useRef('');

  const liveTelemetry = useMemo(() => {
    const active = reports.filter(
      (r) => r.status === 'OPEN' || r.status === 'IN_PROGRESS',
    );
    const catMap = new Map();
    const severityBreakdown = { HIGH: 0, MEDIUM: 0, LOW: 0 };

    for (const r of active) {
      const cat = r.category || 'BLACKSPOT';
      if (!catMap.has(cat)) {
        catMap.set(cat, {
          category: cat,
          label: formatCategoryLabel(cat),
          count: 0,
          wards: new Set(),
        });
      }
      const entry = catMap.get(cat);
      entry.count += 1;
      if (r.ward) entry.wards.add(r.ward);

      const sev = r.severity === 'HIGH' || r.severity === 'LOW' ? r.severity : 'MEDIUM';
      severityBreakdown[sev] += 1;
    }

    const categories = Array.from(catMap.values())
      .map((c) => ({
        category: c.category,
        label: c.label,
        count: c.count,
        wards: Array.from(c.wards),
      }))
      .sort((a, b) => b.count - a.count);

    const activeWards = wardAllocations.filter((w) => w.activeCount > 0);
    const signature = JSON.stringify({
      c: categories.map((c) => `${c.category}:${c.count}`),
      s: severityBreakdown,
      w: activeWards.map((w) => `${w.wardName}:${w.activeCount}`),
      b: infrastructurePins.length,
    });

    return {
      activeCount: active.length,
      categories,
      severityBreakdown,
      activeWards,
      signature,
    };
  }, [reports, wardAllocations, infrastructurePins]);

  const fetchGroundedPolicy = useCallback(
    async ({ signal, force = false } = {}) => {
      if (!apiKey || !effectiveOnline || liveTelemetry.activeCount === 0) {
        return;
      }
      if (!force && lastFetchedSignatureRef.current === liveTelemetry.signature) {
        return;
      }

      setIsSearching(true);
      setApiError(null);

      try {
        const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
        const contextPayload = {
          city: 'Bengaluru (BBMP)',
          activeOpenReports: liveTelemetry.activeCount,
          problemCategories: liveTelemetry.categories,
          severityBreakdown: liveTelemetry.severityBreakdown,
          topAffectedWards: liveTelemetry.activeWards.slice(0, 6).map((w) => ({
            ward: w.wardName,
            wardNumber: w.wardNumber,
            openReports: w.activeCount,
            highSeverity: w.highSeverityCount,
            vehiclesRequired: w.vehiclesRequired,
            workersRequired: w.workersRequired,
            binsPinned: w.binsPinned,
          })),
          pinnedDustbinZones: infrastructurePins.map((p) => ({
            ward: p.ward,
            address: p.address,
            capacity: p.requiredCapacity,
            reportCount: p.reportCount,
          })),
        };

        const prompt = [
          'You are the BBMP Municipal Strategy Advisor for Bengaluru.',
          'Use Google Search to find real, verified municipal and international case studies that solved the exact active civic waste/infrastructure issues below.',
          'Return a clear, scannable executive brief with two sections:',
          '1) REAL MUNICIPAL & GLOBAL CASE STUDIES: For each active problem category, cite a real city/municipality, what operational model they deployed, and their verified outcome.',
          '2) WARD-LEVEL BBMP EXECUTION PLAN: Concrete deployment steps referencing the exact affected Bengaluru wards, tipper/worker counts, and pinned dustbin locations from the live telemetry.',
          '',
          `LIVE_CIVIC_TELEMETRY=${JSON.stringify(contextPayload)}`,
        ].join('\n');

        const res = await fetch(endpoint, {
          method: 'POST',
          signal,
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            tools: [{ google_search: {} }],
            generationConfig: { temperature: 0.25 },
          }),
        });

        if (!res.ok) {
          throw new Error(`Gemini API HTTP ${res.status}`);
        }

        const json = await res.json();
        const candidate = json?.candidates?.[0];
        const text = (candidate?.content?.parts || [])
          .map((p) => p?.text)
          .filter(Boolean)
          .join('\n')
          .trim();

        if (!text) {
          throw new Error('Empty response from Gemini Search Grounding');
        }

        lastFetchedSignatureRef.current = liveTelemetry.signature;
        setGroundedReport(text);
        setCitations(extractGroundingCitations(candidate));
        setSearchQueries(
          Array.isArray(candidate?.groundingMetadata?.webSearchQueries)
            ? candidate.groundingMetadata.webSearchQueries
            : [],
        );
      } catch (err) {
        if (err?.name === 'AbortError') return;
        setApiError(
          err?.message || 'Unable to reach Gemini Search Grounding right now.',
        );
      } finally {
        setIsSearching(false);
      }
    },
    [apiKey, effectiveOnline, liveTelemetry, infrastructurePins],
  );

  useEffect(() => {
    if (!apiKey || !effectiveOnline || liveTelemetry.activeCount === 0) {
      return undefined;
    }
    const controller = new AbortController();
    fetchGroundedPolicy({ signal: controller.signal });
    return () => controller.abort();
  }, [apiKey, effectiveOnline, liveTelemetry.activeCount, liveTelemetry.signature, fetchGroundedPolicy]);

  const handleFlyToPin = (lat, lng, entityType, id) => {
    if (entityType && id) {
      setSelectedEntity({ type: entityType, id });
    }
    focusMap([lat, lng], 17);
    setMobileView('MAP');
  };

  if (reports.length === 0) return null;

  return (
    <section className="space-y-3 rounded-2xl border border-[#D2E3FC] bg-[#F8FAFF] p-3.5">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <Bot className="h-4 w-4 text-[#1A73E8]" aria-hidden="true" />
          <h2 className="text-xs font-bold uppercase tracking-wide text-[#0F172A]">
            Govt AI Resource &amp; Search-Grounded Advisor
          </h2>
        </div>
        {apiKey && liveTelemetry.activeCount > 0 && (
          <button
            type="button"
            disabled={isSearching || !effectiveOnline}
            onClick={() => fetchGroundedPolicy({ force: true })}
            className="inline-flex items-center gap-1 rounded-full bg-[#1A73E8] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#1557B0] disabled:opacity-50"
          >
            {isSearching ? (
              <Loader2 className="h-3 w-3 animate-spin" aria-hidden="true" />
            ) : (
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
            )}
            <span>{isSearching ? 'Searching...' : 'Refresh AI Search'}</span>
          </button>
        )}
      </div>

      {/* PART A: EXACT LOCAL RESOURCE PLAN (MAP-LINKED) */}
      <div className="space-y-2 rounded-xl border border-black/[0.06] bg-white p-3">
        <div className="font-mono-data text-[10px] font-bold text-[#1967D2]">
          PART A · EXACT LOCAL RESOURCE PLAN (MAP-LINKED)
        </div>

        <div className="grid grid-cols-3 gap-1.5 text-center text-xs">
          <div className="rounded-lg bg-[#F8F9FA] p-2">
            <Truck className="mx-auto h-3.5 w-3.5 text-[#1A73E8]" aria-hidden="true" />
            <div className="font-mono-data mt-0.5 text-sm font-bold text-[#202124]">
              {telemetrySummary.vehiclesRequired}
            </div>
            <div className="text-[10px] text-[#5F6368]">Auto-Tippers</div>
          </div>
          <div className="rounded-lg bg-[#F8F9FA] p-2">
            <Users className="mx-auto h-3.5 w-3.5 text-[#188038]" aria-hidden="true" />
            <div className="font-mono-data mt-0.5 text-sm font-bold text-[#202124]">
              {telemetrySummary.workersRequired}
            </div>
            <div className="text-[10px] text-[#5F6368]">Pourakarmikas</div>
          </div>
          <div className="rounded-lg bg-[#F8F9FA] p-2">
            <Trash2 className="mx-auto h-3.5 w-3.5 text-[#92400E]" aria-hidden="true" />
            <div className="font-mono-data mt-0.5 text-sm font-bold text-[#202124]">
              {infrastructurePins.length}
            </div>
            <div className="text-[10px] text-[#5F6368]">Dustbins Pinned</div>
          </div>
        </div>

        {infrastructurePins.length > 0 && (
          <div className="space-y-1.5 pt-1">
            <div className="text-[11px] font-semibold text-[#202124]">
              Pinned Dustbin Locations (Tap to Fly Map)
            </div>
            {infrastructurePins.map((pin) => (
              <button
                key={pin.id}
                type="button"
                onClick={() => handleFlyToPin(pin.lat, pin.lng, 'cluster', pin.id)}
                className="flex w-full items-center justify-between gap-2 rounded-lg border border-amber-200 bg-amber-50/60 px-2.5 py-2 text-left text-xs hover:bg-amber-100/70"
              >
                <div className="min-w-0">
                  <div className="truncate font-semibold text-[#202124]">
                    {pin.address}
                  </div>
                  <div className="font-mono-data text-[10px] text-[#5F6368]">
                    {pin.ward} · {pin.requiredCapacity} · {pin.reportCount} pins
                  </div>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-white px-2 py-1 text-[10px] font-semibold text-[#1A73E8] shadow-2xs">
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  Fly
                </span>
              </button>
            ))}
          </div>
        )}

        {liveTelemetry.activeWards.length > 0 && (
          <div className="space-y-1 pt-1">
            <div className="text-[11px] font-semibold text-[#202124]">
              Ward Dispatch Breakdown
            </div>
            {liveTelemetry.activeWards.map((w) => (
              <button
                key={w.wardName}
                type="button"
                onClick={() => handleFlyToPin(w.center[0], w.center[1])}
                className="flex w-full items-center justify-between gap-2 rounded-lg bg-[#F8F9FA] px-2.5 py-1.5 text-left text-[11px] hover:bg-[#E8F0FE]"
              >
                <span className="font-semibold text-[#202124]">
                  {w.wardName} (W{w.wardNumber})
                </span>
                <span className="font-mono-data text-[#1967D2]">
                  {w.vehiclesRequired} Tippers · {w.workersRequired} Staff ·{' '}
                  {w.binsPinned} Bins
                </span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* PART B: LIVE GEMINI AI + GOOGLE SEARCH GROUNDING */}
      <div className="space-y-2.5 rounded-xl border border-black/[0.06] bg-white p-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5 font-mono-data text-[10px] font-bold text-[#188038]">
            <Globe2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>PART B · GEMINI SEARCH-GROUNDED CASE STUDIES</span>
          </div>
          {searchQueries.length > 0 && (
            <span className="font-mono-data inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[9px] font-semibold text-[#1967D2]">
              <Search className="h-2.5 w-2.5" aria-hidden="true" />
              Google Search Grounded
            </span>
          )}
        </div>

        {/* Live Telemetry Snapshot Passed to Gemini */}
        {liveTelemetry.activeCount > 0 && (
          <div className="flex flex-wrap gap-1.5 text-[10px]">
            <span className="font-mono-data rounded-md bg-rose-50 px-2 py-0.5 font-semibold text-[#D93025]">
              HIGH: {liveTelemetry.severityBreakdown.HIGH}
            </span>
            <span className="font-mono-data rounded-md bg-amber-50 px-2 py-0.5 font-semibold text-[#92400E]">
              MED: {liveTelemetry.severityBreakdown.MEDIUM}
            </span>
            <span className="font-mono-data rounded-md bg-slate-100 px-2 py-0.5 font-semibold text-[#475569]">
              LOW: {liveTelemetry.severityBreakdown.LOW}
            </span>
            {liveTelemetry.categories.slice(0, 3).map((cat) => (
              <span
                key={cat.category}
                className="font-mono-data rounded-md bg-[#F1F3F4] px-2 py-0.5 font-medium text-[#202124]"
              >
                {cat.label}: {cat.count}
              </span>
            ))}
          </div>
        )}

        {liveTelemetry.activeCount === 0 ? (
          <div className="text-xs text-[#5F6368]">
            No active open issues — all wards currently clear.
          </div>
        ) : !apiKey ? (
          <div className="space-y-1.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-[#78350F]">
            <div className="flex items-center gap-1.5 font-semibold text-[#92400E]">
              <AlertCircle className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>VITE_GEMINI_API_KEY Required for Live Search Grounding</span>
            </div>
            <div className="text-[11px] leading-snug">
              Configure <code className="font-mono-data font-semibold">VITE_GEMINI_API_KEY</code> in{' '}
              <code className="font-mono-data font-semibold">.env.local</code> to fetch live Gemini 2.5 Flash + Google Search municipal case studies and clickable citations for{' '}
              {liveTelemetry.categories.map((c) => c.label).join(', ')}.
            </div>
          </div>
        ) : !effectiveOnline ? (
          <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-[#92400E]">
            Offline mode active — reconnect to run live Google Search grounding.
          </div>
        ) : isSearching && !groundedReport ? (
          <div className="flex items-center gap-2 rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-3 text-xs text-[#5F6368]">
            <Loader2 className="h-4 w-4 animate-spin text-[#1A73E8]" aria-hidden="true" />
            <span>
              Searching real municipal precedents via Gemini 2.5 Flash + Google Search...
            </span>
          </div>
        ) : apiError ? (
          <div className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-[#C5221F]">
            <div className="font-semibold">Gemini Grounding Error: {apiError}</div>
            <button
              type="button"
              onClick={() => fetchGroundedPolicy({ force: true })}
              className="inline-flex items-center gap-1 rounded-full bg-white px-3 py-1 text-[11px] font-semibold text-[#C5221F] shadow-2xs"
            >
              <RefreshCw className="h-3 w-3" aria-hidden="true" />
              <span>Retry Search</span>
            </button>
          </div>
        ) : groundedReport ? (
          <div className="space-y-2.5">
            <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-3 text-xs leading-relaxed whitespace-pre-wrap text-[#202124]">
              {groundedReport}
            </div>

            {citations.length > 0 && (
              <div className="space-y-1.5">
                <div className="font-mono-data text-[10px] font-semibold text-[#5F6368]">
                  GROUNDING CITATIONS ({citations.length})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {citations.map((src) => (
                    <a
                      key={src.uri}
                      href={src.uri}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex max-w-full items-center gap-1 rounded-full border border-[#D2E3FC] bg-[#F8FAFF] px-2.5 py-1 text-[11px] font-medium text-[#1967D2] hover:bg-[#E8F0FE]"
                    >
                      <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{src.title}</span>
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        ) : null}
      </div>
    </section>
  );
}
