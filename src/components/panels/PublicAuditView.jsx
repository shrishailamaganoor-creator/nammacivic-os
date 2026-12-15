import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Filter,
  Mail,
  MapPin,
  MessageCircle,
  MoveHorizontal,
  ReceiptIndianRupee,
  RotateCcw,
  Search,
  ShieldAlert,
  SlidersHorizontal,
} from 'lucide-react';
import { BENGALURU_CENTER, BENGALURU_DEFAULT_ZOOM, useCivic } from '../../context/CivicContext';
import {
  computeContractorBilling,
  computeWardLeaderboard,
  formatCategoryLabel,
  formatIstTime,
  formatResolutionDuration,
  matchesSearchAndBounds,
} from '../../utils/spatial';
import {
  buildBilingualWhatsAppText,
  buildWhatsAppShareHref,
  copyTextToClipboard,
} from '../../utils/whatsappShare';
import { tr } from '../../utils/i18n';
import { StarRatingBar } from '../CivicCharts';

export default function PublicAuditView() {
  const {
    reports,
    wards,
    fleet,
    selectedWard,
    setSelectedWard,
    selectedEntity,
    setSelectedEntity,
    focusMap,
    focusBounds,
    setMobileView,
    searchQuery,
    filterByMapBounds,
    mapViewportBounds,
    openCouncillorMailer,
    confirmStillClean,
    relapseReport,
    langMode,
  } = useCivic();

  const [manualAuditId, setManualAuditId] = useState(null);
  const [sliderPos, setSliderPos] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
  const [ledgerQuery, setLedgerQuery] = useState('');
  const [copiedWhatsAppId, setCopiedWhatsAppId] = useState(null);
  const [relapseWindow, setRelapseWindow] = useState('30-Day');
  const compareBoxRef = useRef(null);

  const handleCopyWhatsAppText = async (item) => {
    if (!item) return;
    const copied = await copyTextToClipboard(buildBilingualWhatsAppText(item));
    if (copied) {
      setCopiedWhatsAppId(item.id);
      window.setTimeout(() => setCopiedWhatsAppId(null), 2200);
    }
  };

  const verifiedReports = useMemo(
    () =>
      reports.filter(
        (r) =>
          r.status === 'VERIFIED_CLEAN' &&
          r.beforePhoto &&
          r.afterPhoto &&
          (selectedWard === 'ALL' || r.ward === selectedWard) &&
          matchesSearchAndBounds({
            textParts: [
              r.id,
              r.streetName,
              r.ward,
              formatCategoryLabel(r.category),
            ],
            lat: r.lat,
            lng: r.lng,
            searchQuery,
            filterByMapBounds,
            mapViewportBounds,
          }),
      ),
    [reports, selectedWard, searchQuery, filterByMapBounds, mapViewportBounds],
  );

  const openAuditReports = useMemo(
    () =>
      reports.filter(
        (r) =>
          r.status === 'OPEN' &&
          (selectedWard === 'ALL' || r.ward === selectedWard) &&
          matchesSearchAndBounds({
            textParts: [
              r.id,
              r.streetName,
              r.ward,
              formatCategoryLabel(r.category),
            ],
            lat: r.lat,
            lng: r.lng,
            searchQuery,
            filterByMapBounds,
            mapViewportBounds,
          }),
      ),
    [reports, selectedWard, searchQuery, filterByMapBounds, mapViewportBounds],
  );

  const rejectedReports = useMemo(
    () =>
      reports.filter(
        (r) =>
          r.status === 'REJECTED_MIXED' &&
          (selectedWard === 'ALL' || r.ward === selectedWard),
      ),
    [reports, selectedWard],
  );

  const activeAudit = useMemo(() => {
    if (selectedEntity?.type === 'report') {
      const matched = verifiedReports.find((r) => r.id === selectedEntity.id);
      if (matched) return matched;
    }
    return (
      verifiedReports.find((r) => r.id === manualAuditId) ||
      verifiedReports[0] ||
      null
    );
  }, [verifiedReports, selectedEntity, manualAuditId]);

  const leaderboard = useMemo(
    () => computeWardLeaderboard(wards, reports, fleet),
    [wards, reports, fleet],
  );

  const billingRows = useMemo(() => {
    const all = computeContractorBilling(fleet, reports);
    const q = ledgerQuery.trim().toLowerCase();
    if (!q) return all;
    return all.filter(
      (row) =>
        row.contractorName.toLowerCase().includes(q) ||
        row.ward.toLowerCase().includes(q) ||
        row.vehicleId.toLowerCase().includes(q) ||
        row.statusLabel.toLowerCase().includes(q),
    );
  }, [fleet, reports, ledgerQuery]);

  const updateSliderFromPointer = (clientX) => {
    const box = compareBoxRef.current;
    if (!box) return;
    const rect = box.getBoundingClientRect();
    if (rect.width <= 0) return;
    const pct = ((clientX - rect.left) / rect.width) * 100;
    setSliderPos(Math.round(Math.max(2, Math.min(98, pct))));
  };

  const handleSelectVerifiedCard = (item) => {
    setManualAuditId(item.id);
    setSliderPos(50);
    setSelectedEntity({ type: 'report', id: item.id });
    focusMap([item.lat, item.lng], 16);
  };

  const handleWardDrilldown = (row) => {
    if (selectedWard === row.wardName) {
      setSelectedWard('ALL');
      focusMap(BENGALURU_CENTER, BENGALURU_DEFAULT_ZOOM);
      return;
    }
    setSelectedWard(row.wardName);
    focusBounds(row.bounds);
  };

  return (
    <div className="divide-y divide-[#E8EAED]">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 pb-3">
        <div>
          <h1 className="text-base font-medium leading-snug text-[#202124]">
            {tr('audit_title', langMode)}
          </h1>
          <p className="text-xs leading-snug text-[#70757A]">
            {tr('audit_subtitle', langMode)}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          {selectedWard !== 'ALL' && (
            <button
              type="button"
              onClick={() => {
                setSelectedWard('ALL');
                focusMap(BENGALURU_CENTER, BENGALURU_DEFAULT_ZOOM);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[#DADCE0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#3C4043] hover:bg-[#F8F9FA]"
            >
              <Filter className="h-3 w-3 text-[#188038]" aria-hidden="true" />
              {selectedWard} ×
            </button>
          )}
          <span className="font-mono-data rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[10px] font-medium text-[#188038]">
            {verifiedReports.length} clean
          </span>
        </div>
      </div>

      {/* 1. INTERACTIVE BEFORE / AFTER VISUAL PROOF SLIDER */}
      {activeAudit ? (
        <section className="space-y-3 rounded-xl border border-black/[0.06] bg-[#F7F7F5] p-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <CheckCircle2
                  className="h-3.5 w-3.5 shrink-0 text-[#059669]"
                  aria-hidden="true"
                />
                <span className="font-mono-data text-xs font-semibold text-[#0A0A0A]">
                  {activeAudit.id}
                </span>
                <span className="font-mono-data inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-800">
                  <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                  Resolved in{' '}
                  {formatResolutionDuration(
                    activeAudit.createdAt,
                    activeAudit.resolvedAt,
                  )}
                </span>
              </div>
              <div className="mt-0.5 text-xs font-medium text-[#0A0A0A]">
                {activeAudit.streetName} · Ward {activeAudit.wardNumber} (
                {activeAudit.ward})
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setSelectedEntity({ type: 'report', id: activeAudit.id });
                focusMap([activeAudit.lat, activeAudit.lng], 17);
                setMobileView('MAP');
              }}
              className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-black/15 bg-white px-2.5 py-1 text-[11px] font-medium text-[#0A0A0A] hover:bg-[#F5F5F3]"
            >
              <MapPin className="h-3 w-3 text-[#059669]" aria-hidden="true" />
              Pin
            </button>
          </div>

          {/* Draggable Pointer + Range Comparison Viewport (fixed h-44 w-full) */}
          <div
            ref={compareBoxRef}
            onPointerDown={(e) => {
              e.stopPropagation();
              setIsDragging(true);
              e.currentTarget.setPointerCapture?.(e.pointerId);
              updateSliderFromPointer(e.clientX);
            }}
            onPointerMove={(e) => {
              if (!isDragging) return;
              e.stopPropagation();
              updateSliderFromPointer(e.clientX);
            }}
            onPointerUp={(e) => {
              e.stopPropagation();
              setIsDragging(false);
            }}
            onPointerCancel={() => setIsDragging(false)}
            className="relative h-44 w-full cursor-ew-resize touch-none select-none overflow-hidden rounded-xl border border-black/[0.08] bg-white"
          >
            <img
              src={activeAudit.afterPhoto}
              alt={`After cleanup at ${activeAudit.streetName}`}
              draggable={false}
              className="h-full w-full object-cover"
            />
            <img
              src={activeAudit.beforePhoto}
              alt={`Before cleanup at ${activeAudit.streetName}`}
              draggable={false}
              className="absolute inset-0 h-full w-full object-cover"
              style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
            />

            {/* Vertical Divider & Drag Handle */}
            <div
              aria-hidden="true"
              className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-sm"
              style={{ left: `${sliderPos}%` }}
            >
              <div className="absolute top-1/2 left-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#0A0A0A] text-white shadow-md">
                <MoveHorizontal className="h-3.5 w-3.5" />
              </div>
            </div>

            <span className="font-mono-data pointer-events-none absolute bottom-2 left-2 rounded-md border border-rose-200 bg-rose-50/95 px-1.5 py-0.5 text-[9px] font-semibold text-rose-800 shadow-xs">
              BEFORE
            </span>
            <span className="font-mono-data pointer-events-none absolute right-2 bottom-2 rounded-md border border-emerald-200 bg-emerald-50/95 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-800 shadow-xs">
              AFTER
            </span>
          </div>

          <div className="flex items-center gap-2">
            <SlidersHorizontal
              className="h-3.5 w-3.5 shrink-0 text-[#52525B]"
              aria-hidden="true"
            />
            <label htmlFor="audit-compare-slider" className="sr-only">
              Drag to compare Before and After street evidence
            </label>
            <input
              id="audit-compare-slider"
              type="range"
              min={2}
              max={98}
              value={sliderPos}
              onChange={(e) => setSliderPos(Number(e.target.value))}
              className="w-full accent-[#0A0A0A]"
            />
            <span className="font-mono-data w-9 text-right text-[10px] font-medium text-[#52525B]">
              {sliderPos}%
            </span>
          </div>

          {/* Geotag, Hash & Officer Metadata */}
          <div className="grid grid-cols-2 gap-2 border-t border-black/[0.06] pt-2 text-[10px]">
            <div>
              <div className="text-[#52525B]">Geotag Coordinates</div>
              <div className="font-mono-data font-medium text-[#0A0A0A]">
                {activeAudit.lat.toFixed(5)}, {activeAudit.lng.toFixed(5)}
              </div>
            </div>
            <div>
              <div className="text-[#52525B]">Verification Hash</div>
              <div className="font-mono-data truncate font-semibold text-[#059669]">
                {activeAudit.imageHash}
              </div>
            </div>
            <div>
              <div className="text-[#52525B]">Sign-off Officer</div>
              <div className="font-mono-data truncate text-[#0A0A0A]">
                {activeAudit.officerEmail}
              </div>
            </div>
            <div>
              <div className="text-[#52525B]">Cleared Timestamp</div>
              <div className="font-mono-data font-medium text-[#0A0A0A]">
                {formatIstTime(activeAudit.resolvedAt)} IST
              </div>
            </div>
          </div>

          {activeAudit.verificationMeta?.integrityBadge && (
            <div className="flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[11px] font-semibold text-emerald-800">
              <CheckCircle2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{activeAudit.verificationMeta.integrityBadge}</span>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            <a
              href={buildWhatsAppShareHref(activeAudit)}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 sm:min-h-[34px]"
            >
              <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{tr('citizen_shareWa', langMode)}</span>
            </a>
            <button
              type="button"
              onClick={() => handleCopyWhatsAppText(activeAudit)}
              aria-label={`Copy WhatsApp Text for ${activeAudit.id}`}
              title="Copy WhatsApp Text"
              className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-black/15 bg-white text-[#202124] hover:bg-[#F5F5F3] sm:h-8 sm:w-8"
            >
              {copiedWhatsAppId === activeAudit.id ? (
                <Check className="h-3.5 w-3.5 text-[#059669]" />
              ) : (
                <Copy className="h-3.5 w-3.5" />
              )}
            </button>
          </div>

          {/* 7 / 30 / 90-Day Recurrence Relapse Check */}
          <div className="space-y-2 rounded-xl border border-black/[0.06] bg-white p-2.5 text-[11px]">
            <div className="flex flex-wrap items-center justify-between gap-1.5">
              <span className="font-semibold text-[#0A0A0A]">
                {tr('audit_relapsePrompt', langMode)}
              </span>
              <div className="flex items-center gap-1">
                {['7-Day', '30-Day', '90-Day'].map((win) => (
                  <button
                    key={win}
                    type="button"
                    onClick={() => setRelapseWindow(win)}
                    aria-pressed={relapseWindow === win}
                    className={`font-mono-data rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors ${
                      relapseWindow === win
                        ? 'bg-[#0A0A0A] text-white'
                        : 'bg-[#F5F5F3] text-[#52525B] hover:text-[#0A0A0A]'
                    }`}
                  >
                    {win}
                  </button>
                ))}
              </div>
            </div>

            {((activeAudit.recurrenceCount || 0) >= 2 || activeAudit.chronicWatchlist) && (
              <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-800">
                <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                <span>
                  Chronic Watchlist — Needs Permanent Bin ({activeAudit.recurrenceCount || 0} relapses)
                </span>
              </div>
            )}

            {activeAudit.lastRecurrenceCheck && (
              <div className="font-mono-data text-[10px] font-medium text-[#059669]">
                Last verified:{' '}
                {activeAudit.lastRecurrenceCheck.windowLabel ||
                  activeAudit.lastRecurrenceCheck.window}{' '}
                {activeAudit.lastRecurrenceCheck.status === 'RELAPSED'
                  ? 'Relapsed'
                  : 'Still Clean ✓'}
              </div>
            )}

            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => confirmStillClean(activeAudit.id, relapseWindow)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 hover:bg-emerald-100 sm:min-h-[34px]"
              >
                <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tr('audit_stillClean', langMode)}</span>
              </button>
              <button
                type="button"
                onClick={() => relapseReport(activeAudit.id, relapseWindow)}
                className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100 sm:min-h-[34px]"
              >
                <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tr('audit_relapsed', langMode)}</span>
              </button>
            </div>
          </div>

          {/* Verified Clean Google Maps List Gallery with Right Thumbnails */}
          <div className="pt-2">
            <div className="mb-1 text-xs font-medium text-[#202124]">
              {tr('audit_gallery', langMode)} ({verifiedReports.length})
            </div>
            <div className="divide-y divide-[#E8EAED]">
              {verifiedReports.map((item) => {
                const isSelected = activeAudit.id === item.id;
                const duration = formatResolutionDuration(
                  item.createdAt,
                  item.resolvedAt,
                );
                return (
                  <div
                    key={item.id}
                    className={`-mx-2 rounded-xl px-2 py-2.5 transition-colors ${
                      isSelected ? 'bg-[#F8FAFF]' : 'hover:bg-[#F8F9FA]'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => handleSelectVerifiedCard(item)}
                      className="flex w-full items-center justify-between gap-3 text-left"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[14px] font-medium text-[#202124]">
                          {item.streetName}
                        </div>
                        <div className="mt-0.5 text-xs text-[#70757A]">
                          {item.ward} · {formatCategoryLabel(item.category)}
                        </div>
                        <div className="mt-0.5 flex items-center gap-1.5 text-xs">
                          <span className="font-medium text-[#188038]">
                            Verified Clean · {duration}
                          </span>
                          <span className="font-mono-data text-[#70757A]">
                            · {item.id}
                          </span>
                        </div>
                      </div>
                      <img
                        src={item.afterPhoto}
                        alt={`After cleanup ${item.streetName}`}
                        className="h-[72px] w-[72px] shrink-0 rounded-xl border border-[#E8EAED] object-cover"
                      />
                    </button>

                    <div className="mt-2 flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEntity({ type: 'report', id: item.id });
                          focusMap([item.lat, item.lng], 16);
                          setMobileView('MAP');
                        }}
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#C2E7FF]/70 px-3 py-1 text-[11px] font-medium text-[#001D35] hover:bg-[#C2E7FF] sm:min-h-[30px]"
                      >
                        <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{tr('citizen_pin', langMode)}</span>
                      </button>
                      <a
                        href={buildWhatsAppShareHref(item)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/80 px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 sm:min-h-[30px]"
                      >
                        <MessageCircle className="h-3 w-3 shrink-0" aria-hidden="true" />
                        <span>{tr('citizen_shareWa', langMode)}</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => handleCopyWhatsAppText(item)}
                        aria-label={`Copy WhatsApp Text for ${item.id}`}
                        title="Copy WhatsApp Text"
                        className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-black/15 bg-white text-[#3C4043] hover:bg-[#F5F5F3] sm:h-7 sm:w-7"
                      >
                        {copiedWhatsAppId === item.id ? (
                          <Check className="h-3 w-3 text-[#059669]" />
                        ) : (
                          <Copy className="h-3 w-3" />
                        )}
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      ) : (
        <div className="space-y-2 py-5 text-xs text-[#70757A]">
          <p>
            No verified clean records in {selectedWard}.
          </p>
          <button
            type="button"
            onClick={() => {
              setSelectedWard('ALL');
              focusMap(BENGALURU_CENTER, BENGALURU_DEFAULT_ZOOM);
            }}
            className="inline-flex min-h-[44px] items-center rounded-full bg-[#1A73E8] px-3.5 py-1.5 text-xs font-medium text-white hover:bg-[#1557B0] sm:min-h-[32px]"
          >
            {tr('app_allWards', langMode)}
          </button>
        </div>
      )}

      {/* 2. WARD-BY-WARD PUBLIC SCORECARD & LEADERBOARD */}
      <section className="space-y-2 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Award className="h-4 w-4 text-[#188038]" aria-hidden="true" />
            <h2 className="text-[13px] font-medium text-[#202124]">
              {tr('audit_leaderboard', langMode)}
            </h2>
          </div>
          <span className="text-[11px] text-[#70757A]">
            Tap ward to inspect
          </span>
        </div>

        <div className="divide-y divide-[#E8EAED]">
          {leaderboard.map((row, idx) => {
            const isSelected = selectedWard === row.wardName;
            const rating5 = Number((1 + (row.dynamicPickupPct / 100) * 4).toFixed(1));
            const pctColor =
              row.dynamicPickupPct >= 88
                ? 'text-[#188038]'
                : row.dynamicPickupPct >= 68
                  ? 'text-[#92400E]'
                  : 'text-[#D93025]';
            const barColor =
              row.dynamicPickupPct >= 88
                ? 'bg-[#188038]'
                : row.dynamicPickupPct >= 68
                  ? 'bg-[#F9AB00]'
                  : 'bg-[#D93025]';

            return (
              <button
                key={row.wardNumber}
                type="button"
                onClick={() => handleWardDrilldown(row)}
                className={`-mx-2 w-[calc(100%+1rem)] rounded-xl px-2 py-2.5 text-left transition-colors ${
                  isSelected ? 'bg-[#F8FAFF]' : 'hover:bg-[#F8F9FA]'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-[14px] font-medium text-[#202124]">
                      #{idx + 1} {row.wardName}{' '}
                      <span className="font-mono-data text-xs font-normal text-[#70757A]">
                        (W{row.wardNumber})
                      </span>
                    </div>
                    <StarRatingBar
                      score5={rating5}
                      countText={`${row.verifiedCount} clean / ${row.openCount} open`}
                    />
                  </div>
                  <div className="shrink-0 text-right">
                    <span className={`font-mono-data text-xs font-semibold ${pctColor}`}>
                      {row.dynamicPickupPct}%
                    </span>
                    <div className="font-mono-data text-[10px] text-[#70757A]">
                      {row.avgResolutionLabel}
                    </div>
                  </div>
                </div>

                <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F1F3F4]">
                  <div
                    className={`h-full rounded-full ${barColor}`}
                    style={{ width: `${row.dynamicPickupPct}%` }}
                  />
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {/* 3. BSWML GPS-VERIFIED CONTRACTOR BILLING LEDGER */}
      <section className="space-y-2.5 rounded-xl border border-black/[0.06] bg-[#F7F7F5] p-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <ReceiptIndianRupee
              className="h-3.5 w-3.5 text-[#92400E]"
              aria-hidden="true"
            />
            <h2 className="text-xs font-semibold text-[#0A0A0A]">
              {tr('audit_ledger', langMode)}
            </h2>
          </div>
          <span className="font-mono-data text-[10px] text-[#52525B]">
            2026 PAYOUT REFORM
          </span>
        </div>

        {/* Search / Filter Input */}
        <div className="relative">
          <label htmlFor="contractor-ledger-search" className="sr-only">
            Filter contractor billing ledger
          </label>
          <Search
            className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[#52525B]"
            aria-hidden="true"
          />
          <input
            id="contractor-ledger-search"
            type="search"
            value={ledgerQuery}
            onChange={(e) => setLedgerQuery(e.target.value)}
            placeholder="Search contractor, ward, or status (e.g. Held Back)..."
            className="w-full rounded-xl border border-black/10 bg-white py-1.5 pr-3 pl-8 text-xs text-[#0A0A0A] placeholder-[#52525B]"
          />
        </div>

        <div className="flex items-center justify-end text-[10px] font-medium text-[#52525B]">
          <span>{tr('map_scrollCue', langMode)}</span>
        </div>

        <div className="max-w-full overflow-x-auto rounded-xl border border-black/[0.06] bg-white">
          <table className="w-full min-w-[540px] border-collapse text-left text-[11px]">
            <thead>
              <tr className="border-b border-black/[0.06] bg-[#F7F7F5] text-[10px] font-semibold text-[#52525B]">
                <th className="sticky left-0 z-10 bg-[#F7F7F5] px-2.5 py-2">
                  Contractor Name
                </th>
                <th className="px-2.5 py-2">Assigned Ward</th>
                <th className="px-2.5 py-2">GPS Milestones</th>
                <th className="px-2.5 py-2">Clean Proofs</th>
                <th className="px-2.5 py-2">Calculated Payout Eligibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-black/[0.06]">
              {billingRows.map((row) => (
                <tr
                  key={row.vehicleId}
                  onClick={() => {
                    const truck = fleet.find((f) => f.id === row.vehicleId);
                    if (truck) {
                      const pos =
                        truck.routeCoords[truck.currentIndex] ||
                        truck.routeCoords[0];
                      setSelectedEntity({ type: 'truck', id: truck.id });
                      focusMap(pos, 15);
                      setMobileView('MAP');
                    }
                  }}
                  className="group cursor-pointer bg-white transition-colors hover:bg-[#F7F7F5]"
                >
                  <td className="sticky left-0 z-10 bg-white px-2.5 py-2 group-hover:bg-[#F7F7F5]">
                    <div className="font-semibold text-[#0A0A0A]">
                      {row.contractorName}
                    </div>
                    <div className="font-mono-data text-[10px] text-[#52525B]">
                      {row.vehicleId}
                    </div>
                  </td>
                  <td className="px-2.5 py-2 text-[#0A0A0A]">
                    W{row.wardNumber} · {row.ward}
                  </td>
                  <td className="font-mono-data px-2.5 py-2 text-[#0A0A0A]">
                    {row.completedMilestones} / {row.targetMilestones}
                    {row.missedStreets.length > 0 && (
                      <div className="text-[9px] font-semibold text-[#DC2626]">
                        {row.missedStreets.length}{' '}
                        {row.missedStreets.length === 1
                          ? 'missed street'
                          : 'missed streets'}
                      </div>
                    )}
                  </td>
                  <td className="font-mono-data px-2.5 py-2 font-semibold text-[#0A0A0A]">
                    {row.verifiedProofs}
                  </td>
                  <td className="px-2.5 py-2">
                    <span
                      className={`font-mono-data inline-block rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                        row.approved
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-rose-200 bg-rose-50 text-rose-800'
                      }`}
                    >
                      {row.statusLabel}
                    </span>
                  </td>
                </tr>
              ))}
              {billingRows.length === 0 && (
                <tr>
                  <td
                    colSpan={5}
                    className="px-3 py-4 text-center text-xs text-[#52525B]"
                  >
                    No contractors match &ldquo;{ledgerQuery}&rdquo;.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* 4. OPEN UNRESOLVED AUDIT QUEUE (WITH 1-CLICK MAIL COUNCILLOR) */}
      <section className="space-y-2 py-3.5">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-medium text-[#202124]">
            {tr('audit_openQueue', langMode)} ({openAuditReports.length})
          </h2>
          <span className="font-mono-data text-[10px] font-semibold text-[#D93025]">
            AWAITING PROOF
          </span>
        </div>

        <div className="divide-y divide-[#E8EAED]">
          {openAuditReports.map((item) => (
            <div
              key={item.id}
              className="-mx-2 rounded-xl px-2 py-2.5 text-xs hover:bg-[#F8F9FA]"
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0 flex-1">
                  <div className="truncate text-[14px] font-medium text-[#202124]">
                    {item.streetName}
                  </div>
                  <div className="mt-0.5 text-[#70757A]">
                    Ward {item.wardNumber}, {item.ward} ·{' '}
                    {formatCategoryLabel(item.category)}
                  </div>
                  <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                    <span className="font-mono-data font-medium text-[#D93025]">
                      Open · SLA {item.slaHoursRemaining}h
                    </span>
                    <span className="font-mono-data text-[#70757A]">
                      · {item.id} · +{item.upvotes}
                    </span>
                  </div>
                  {(item.escalatedToCouncillorCount || 0) > 0 && (
                    <div className="mt-1">
                      <span className="font-mono-data inline-flex items-center rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[10px] font-medium text-[#1967D2]">
                        Escalated to Councillor ({item.escalatedToCouncillorCount})
                      </span>
                    </div>
                  )}
                  {item.sealedEvidence && (
                    <div className="mt-1">
                      <span
                        className={`font-mono-data inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          (item.upvotes || 1) >= 2
                            ? 'bg-[#E6F4EA] text-[#188038]'
                            : 'bg-amber-50 text-[#92400E]'
                        }`}
                      >
                        {(item.upvotes || 1) >= 2
                          ? 'UNSEALED WARD VIGILANCE PACKET (2+ Signals)'
                          : 'SEALED EVIDENCE PACKET (Opens after 2 independent ward signals)'}
                      </span>
                    </div>
                  )}
                </div>
                <img
                  src={item.beforePhoto}
                  alt={item.streetName}
                  className="h-[72px] w-[72px] shrink-0 rounded-xl border border-[#E8EAED] object-cover"
                />
              </div>

              <div className="mt-2 flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  onClick={() => openCouncillorMailer({ reportId: item.id })}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#1A73E8] px-3 py-1.5 text-[11px] font-medium text-white hover:bg-[#1557B0] sm:min-h-[32px]"
                >
                  <Mail className="h-3 w-3" aria-hidden="true" />
                  <span>{tr('citizen_mailCouncillor', langMode)}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEntity({ type: 'report', id: item.id });
                    focusMap([item.lat, item.lng], 16);
                    setMobileView('MAP');
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#C2E7FF]/70 px-3 py-1.5 text-[11px] font-medium text-[#001D35] hover:bg-[#C2E7FF] sm:min-h-[32px]"
                >
                  <MapPin className="h-3 w-3" aria-hidden="true" />
                  <span>{tr('citizen_pin', langMode)}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* Rejected Mixed Waste Public Transparency Log */}
      {rejectedReports.length > 0 && (
        <section className="space-y-1.5 pt-3.5">
          <h2 className="text-xs font-semibold tracking-tight text-[#0A0A0A]">
            Public Segregation Disputes ({rejectedReports.length})
          </h2>
          {rejectedReports.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-black/[0.06] bg-[#F7F7F5] p-3 text-xs"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono-data font-semibold text-[#0A0A0A]">
                  {item.id} · {item.ward}
                </span>
                <span className="inline-flex items-center gap-1 rounded-md border border-amber-200 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                  <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                  REJECTED_MIXED
                </span>
              </div>
              <div className="mt-1 text-[11px] text-[#52525B]">
                {item.rejectionReason}
              </div>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
