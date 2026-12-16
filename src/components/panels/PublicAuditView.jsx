import { useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Check,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Copy,
  Database,
  Filter,
  Mail,
  MapPin,
  MessageCircle,
  MoveHorizontal,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import {
  BENGALURU_CENTER,
  BENGALURU_DEFAULT_ZOOM,
  useCivicStore,
} from '../../context/CivicStoreContext';
import {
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
    telemetrySummary,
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
    loadSampleFieldData,
    langMode,
  } = useCivicStore();

  const [manualAuditId, setManualAuditId] = useState(null);
  const [sliderPos, setSliderPos] = useState(50);
  const [isDragging, setIsDragging] = useState(false);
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
          r.status === 'RESOLVED' &&
          r.photoUrl &&
          r.afterPhoto &&
          (selectedWard === 'ALL' || r.ward === selectedWard) &&
          matchesSearchAndBounds({
            textParts: [
              r.id,
              r.address,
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
          (r.status === 'OPEN' || r.status === 'IN_PROGRESS') &&
          (selectedWard === 'ALL' || r.ward === selectedWard) &&
          matchesSearchAndBounds({
            textParts: [
              r.id,
              r.address,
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
    () => computeWardLeaderboard(wards, reports),
    [wards, reports],
  );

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
    <div className="space-y-3.5">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[#E8EAED] pb-3">
        <div>
          <h1 className="text-base font-semibold text-[#202124]">
            {tr('audit_title', langMode)}
          </h1>
          <div className="font-mono-data text-[11px] text-[#5F6368]">
            OPEN PUBLIC VERIFICATION LEDGER
          </div>
        </div>
        <div className="flex items-center gap-1.5">
          {selectedWard !== 'ALL' && (
            <button
              type="button"
              onClick={() => {
                setSelectedWard('ALL');
                focusMap(BENGALURU_CENTER, BENGALURU_DEFAULT_ZOOM);
              }}
              className="inline-flex items-center gap-1 rounded-full border border-[#DADCE0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#3C4043]"
            >
              <Filter className="h-3 w-3 text-[#188038]" aria-hidden="true" />
              {selectedWard} ×
            </button>
          )}
          <span className="font-mono-data rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[10px] font-semibold text-[#188038]">
            {verifiedReports.length} clean
          </span>
        </div>
      </div>

      {/* Scannable Audit Strip */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2">
          <div className="font-mono-data text-[9px] text-[#5F6368]">OPEN</div>
          <div className="font-mono-data text-sm font-bold text-[#D93025]">
            {telemetrySummary.openReports}
          </div>
        </div>
        <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2">
          <div className="font-mono-data text-[9px] text-[#5F6368]">RESOLVED</div>
          <div className="font-mono-data text-sm font-bold text-[#188038]">
            {telemetrySummary.resolvedReports}
          </div>
        </div>
        <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2">
          <div className="font-mono-data text-[9px] text-[#5F6368]">BINS PINNED</div>
          <div className="font-mono-data text-sm font-bold text-[#92400E]">
            {telemetrySummary.binsPinned}
          </div>
        </div>
      </div>

      {reports.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-[#DADCE0] bg-[#F8F9FA] p-5 text-center">
          <ClipboardCheck className="mx-auto h-7 w-7 text-[#5F6368]" aria-hidden="true" />
          <div className="text-sm font-semibold text-[#202124]">
            No Civic Reports Recorded Yet
          </div>
          <div className="text-xs text-[#5F6368]">
            Submitted reports and cleared Before/After proofs will appear here live.
          </div>
          <button
            type="button"
            onClick={loadSampleFieldData}
            className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1557B0]"
          >
            <Database className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Load Sample Bengaluru Field Data</span>
          </button>
        </div>
      ) : (
        <div className="divide-y divide-[#E8EAED]">
          {/* Before / After Slider */}
          {activeAudit ? (
            <section className="space-y-3 rounded-xl border border-black/[0.06] bg-[#F7F7F5] p-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
                    <span className="font-mono-data text-xs font-semibold text-[#0A0A0A]">
                      {activeAudit.id}
                    </span>
                    <span className="font-mono-data inline-flex items-center gap-1 rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-800">
                      <Clock className="h-2.5 w-2.5" aria-hidden="true" />
                      {formatResolutionDuration(activeAudit.timestamp, activeAudit.resolvedAt)}
                    </span>
                  </div>
                  <div className="mt-0.5 text-xs font-medium text-[#0A0A0A]">
                    {activeAudit.address} · Ward {activeAudit.wardNumber} ({activeAudit.ward})
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedEntity({ type: 'report', id: activeAudit.id });
                    focusMap([activeAudit.lat, activeAudit.lng], 17);
                    setMobileView('MAP');
                  }}
                  className="inline-flex shrink-0 items-center gap-1 rounded-xl border border-black/15 bg-white px-2.5 py-1 text-[11px] font-medium"
                >
                  <MapPin className="h-3 w-3 text-[#059669]" aria-hidden="true" />
                  Pin
                </button>
              </div>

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
                  alt={`After cleanup at ${activeAudit.address}`}
                  draggable={false}
                  className="h-full w-full object-cover"
                />
                <img
                  src={activeAudit.photoUrl}
                  alt={`Before cleanup at ${activeAudit.address}`}
                  draggable={false}
                  className="absolute inset-0 h-full w-full object-cover"
                  style={{ clipPath: `inset(0 ${100 - sliderPos}% 0 0)` }}
                />

                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-y-0 w-0.5 bg-white shadow-sm"
                  style={{ left: `${sliderPos}%` }}
                >
                  <div className="absolute top-1/2 left-1/2 flex h-7 w-7 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full border-2 border-white bg-[#0A0A0A] text-white shadow-md">
                    <MoveHorizontal className="h-3.5 w-3.5" />
                  </div>
                </div>

                <span className="font-mono-data pointer-events-none absolute bottom-2 left-2 rounded-md border border-rose-200 bg-rose-50/95 px-1.5 py-0.5 text-[9px] font-semibold text-rose-800">
                  BEFORE
                </span>
                <span className="font-mono-data pointer-events-none absolute right-2 bottom-2 rounded-md border border-emerald-200 bg-emerald-50/95 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-800">
                  AFTER
                </span>
              </div>

              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-3.5 w-3.5 shrink-0 text-[#52525B]" aria-hidden="true" />
                <input
                  type="range"
                  min={2}
                  max={98}
                  value={sliderPos}
                  onChange={(e) => setSliderPos(Number(e.target.value))}
                  aria-label="Before and after comparison slider"
                  className="w-full accent-[#0A0A0A]"
                />
                <span className="font-mono-data w-9 text-right text-[10px] font-medium text-[#52525B]">
                  {sliderPos}%
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-1.5">
                <a
                  href={buildWhatsAppShareHref(activeAudit)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[34px] flex-1 items-center justify-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800"
                >
                  <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr('citizen_shareWa', langMode)}</span>
                </a>
                <button
                  type="button"
                  onClick={() => handleCopyWhatsAppText(activeAudit)}
                  aria-label={`Copy WhatsApp Text for ${activeAudit.id}`}
                  className="inline-flex h-8 w-8 items-center justify-center rounded-full border border-black/15 bg-white text-[#202124]"
                >
                  {copiedWhatsAppId === activeAudit.id ? (
                    <Check className="h-3.5 w-3.5 text-[#059669]" />
                  ) : (
                    <Copy className="h-3.5 w-3.5" />
                  )}
                </button>
              </div>

              {/* Recurrence Relapse Check */}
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
                        className={`font-mono-data rounded-full px-2 py-0.5 text-[10px] font-medium ${
                          relapseWindow === win
                            ? 'bg-[#0A0A0A] text-white'
                            : 'bg-[#F5F5F3] text-[#52525B]'
                        }`}
                      >
                        {win}
                      </button>
                    ))}
                  </div>
                </div>

                {(activeAudit.recurrenceCount || 0) >= 2 && (
                  <div className="flex items-center gap-1.5 rounded-lg border border-rose-200 bg-rose-50 px-2 py-1 text-[10px] font-semibold text-rose-800">
                    <AlertTriangle className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Chronic Watchlist ({activeAudit.recurrenceCount} relapses)</span>
                  </div>
                )}

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => confirmStillClean(activeAudit.id, relapseWindow)}
                    className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-xs font-semibold text-emerald-800"
                  >
                    <Check className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{tr('audit_stillClean', langMode)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => relapseReport(activeAudit.id, relapseWindow)}
                    className="inline-flex min-h-[34px] items-center justify-center gap-1 rounded-xl border border-rose-200 bg-rose-50 px-2.5 py-1.5 text-xs font-semibold text-rose-800"
                  >
                    <RotateCcw className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{tr('audit_relapsed', langMode)}</span>
                  </button>
                </div>
              </div>

              {/* Verified Gallery */}
              <div className="pt-2">
                <div className="mb-1 text-xs font-medium text-[#202124]">
                  {tr('audit_gallery', langMode)} ({verifiedReports.length})
                </div>
                <div className="divide-y divide-[#E8EAED]">
                  {verifiedReports.map((item) => {
                    const isSelected = activeAudit.id === item.id;
                    return (
                      <button
                        key={item.id}
                        type="button"
                        onClick={() => handleSelectVerifiedCard(item)}
                        className={`flex w-full items-center justify-between gap-3 rounded-xl px-2 py-2 text-left ${
                          isSelected ? 'bg-[#F8FAFF]' : 'hover:bg-[#F8F9FA]'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <div className="truncate text-[13px] font-medium text-[#202124]">
                            {item.address}
                          </div>
                          <div className="text-[11px] text-[#70757A]">
                            {item.ward} · {formatCategoryLabel(item.category)}
                          </div>
                          <div className="font-mono-data text-[10px] font-semibold text-[#188038]">
                            RESOLVED · {formatResolutionDuration(item.timestamp, item.resolvedAt)}
                          </div>
                        </div>
                        <img
                          src={item.afterPhoto}
                          alt={`After ${item.address}`}
                          className="h-14 w-14 shrink-0 rounded-xl border border-[#E8EAED] object-cover"
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </section>
          ) : (
            <div className="py-4 text-center text-xs text-[#70757A]">
              No resolved Before/After proofs yet in {selectedWard === 'ALL' ? 'this view' : selectedWard}.
            </div>
          )}

          {/* Live Ward Accountability Leaderboard */}
          {leaderboard.length > 0 && (
            <section className="space-y-2 py-3.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <Award className="h-4 w-4 text-[#188038]" aria-hidden="true" />
                  <h2 className="text-[13px] font-medium text-[#202124]">
                    {tr('audit_leaderboard', langMode)}
                  </h2>
                </div>
                <span className="text-[11px] text-[#70757A]">Tap ward</span>
              </div>

              <div className="divide-y divide-[#E8EAED]">
                {leaderboard.map((row, idx) => {
                  const isSelected = selectedWard === row.wardName;
                  const rating5 = Number((1 + (row.cleanSharePct / 100) * 4).toFixed(1));
                  return (
                    <button
                      key={`${row.wardName}-${row.wardNumber}`}
                      type="button"
                      onClick={() => handleWardDrilldown(row)}
                      className={`w-full rounded-xl px-2 py-2.5 text-left ${
                        isSelected ? 'bg-[#F8FAFF]' : 'hover:bg-[#F8F9FA]'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="min-w-0">
                          <div className="truncate text-[13px] font-medium text-[#202124]">
                            #{idx + 1} {row.wardName} (W{row.wardNumber})
                          </div>
                          <StarRatingBar
                            score5={rating5}
                            countText={`${row.verifiedCount} clean / ${row.openCount} open`}
                          />
                        </div>
                        <div className="font-mono-data shrink-0 text-right text-xs font-semibold text-[#188038]">
                          {row.cleanSharePct}%
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </section>
          )}

          {/* Open Unresolved Audit Queue */}
          <section className="space-y-2 py-3.5">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-[13px] font-medium text-[#202124]">
                {tr('audit_openQueue', langMode)} ({openAuditReports.length})
              </h2>
              <span className="font-mono-data text-[10px] font-semibold text-[#D93025]">
                OPEN
              </span>
            </div>

            {openAuditReports.length === 0 ? (
              <div className="py-3 text-xs text-[#70757A]">
                Zero open issues pending.
              </div>
            ) : (
              <div className="divide-y divide-[#E8EAED]">
                {openAuditReports.map((item) => (
                  <div key={item.id} className="space-y-2 py-2.5 text-xs">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="truncate font-semibold text-[#202124]">
                          {item.address}
                        </div>
                        <div className="text-[11px] text-[#70757A]">
                          Ward {item.wardNumber}, {item.ward} · {formatCategoryLabel(item.category)}
                        </div>
                        <div className="font-mono-data text-[10px] text-[#5F6368]">
                          {item.id} · {item.severity} · {item.confirmations}x · {formatIstTime(item.timestamp)}
                        </div>
                      </div>
                      {item.photoUrl && (
                        <img
                          src={item.photoUrl}
                          alt={item.address}
                          className="h-14 w-14 shrink-0 rounded-lg border border-[#E8EAED] object-cover"
                        />
                      )}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openCouncillorMailer({ reportId: item.id })}
                        className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-2.5 py-1 text-[11px] font-medium text-[#1967D2]"
                      >
                        <Mail className="h-3 w-3" aria-hidden="true" />
                        <span>Mail Councillor</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEntity({ type: 'report', id: item.id });
                          focusMap([item.lat, item.lng], 17);
                          setMobileView('MAP');
                        }}
                        className="inline-flex items-center gap-1 rounded-full border border-[#DADCE0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#3C4043]"
                      >
                        <MapPin className="h-3 w-3 text-[#1A73E8]" aria-hidden="true" />
                        <span>Pin</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
