import { useMemo, useState } from 'react';
import {
  BarChart3,
  Check,
  Copy,
  Database,
  Download,
  Mail,
  MapPin,
  Send,
  Trash2,
} from 'lucide-react';
import { useCivicStore } from '../../context/CivicStoreContext';
import {
  buildExecutiveDossier,
  computeMunicipalAnalytics,
} from '../../utils/civicAnalytics';
import {
  DailyActivityChart,
  StarRatingBar,
  WardSeriousnessChart,
  WasteDiversionDonutChart,
} from '../CivicCharts';
import { copyTextToClipboard } from '../../utils/whatsappShare';

function downloadBlobFile(filename, content, mimeType = 'text/plain;charset=utf-8') {
  try {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    window.setTimeout(() => {
      try {
        URL.revokeObjectURL(url);
      } catch {
        // Ignore revoke errors
      }
    }, 1500);
  } catch {
    // Ignore restricted download errors on WebViews
  }
}

export default function DataAnalystView() {
  const {
    reports,
    bwgLogs,
    wards,
    infrastructurePins,
    setSelectedWard,
    focusMap,
    setSelectedEntity,
    setMobileView,
    loadSampleFieldData,
  } = useCivicStore();

  const [copiedKey, setCopiedKey] = useState(null);

  const analytics = useMemo(
    () =>
      computeMunicipalAnalytics({
        reports,
        bwgLogs,
        wards,
        infrastructurePins,
      }),
    [reports, bwgLogs, wards, infrastructurePins],
  );

  const dossier = useMemo(() => buildExecutiveDossier(analytics), [analytics]);

  const handleCopy = async (text, key) => {
    const copied = await copyTextToClipboard(text);
    if (copied) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 2000);
    }
  };

  const handleFocusWard = (wardName) => {
    const ward = wards.find((w) => w.wardName === wardName);
    setSelectedWard(wardName);
    if (ward) focusMap(ward.center, 14);
  };

  return (
    <div className="space-y-3.5">
      {/* Header + Live Metric Strip */}
      <div className="flex items-start justify-between gap-2 border-b border-[#E8EAED] pb-3">
        <div>
          <h1 className="text-base font-semibold text-[#202124]">
            Live Data Analyst
          </h1>
          <div className="font-mono-data text-[11px] text-[#5F6368]">
            COMPUTED FROM {analytics.missions.totalCount} REPORTS
          </div>
        </div>
        <span className="font-mono-data shrink-0 rounded-full bg-[#E8F0FE] px-2.5 py-1 text-[10px] font-semibold text-[#1967D2]">
          ZERO DUMMY DATA
        </span>
      </div>

      {/* Sharp Scannable Executive Strip */}
      <div className="grid grid-cols-3 divide-x divide-[#E8EAED] rounded-xl border border-[#E8EAED] bg-[#F8F9FA] py-2 text-center">
        <div className="px-2">
          <div className="font-mono-data text-[9px] text-[#70757A]">SCORE</div>
          <div className="font-mono-data text-sm font-bold text-[#202124]">
            {analytics.seriousness.cityScore}/100
          </div>
          <div
            className="text-[10px] font-semibold"
            style={{ color: analytics.seriousness.color }}
          >
            {reports.length === 0 ? 'IDLE' : analytics.seriousness.label}
          </div>
        </div>
        <div className="px-2">
          <div className="font-mono-data text-[9px] text-[#70757A]">DIVERTED</div>
          <div className="font-mono-data text-sm font-bold text-[#188038]">
            {analytics.ledger.collectionRatePct}%
          </div>
          <div className="font-mono-data text-[10px] text-[#70757A]">
            {analytics.ledger.collectedDivertedKg.toLocaleString('en-IN')} kg
          </div>
        </div>
        <div className="px-2">
          <div className="font-mono-data text-[9px] text-[#70757A]">RESOLVED</div>
          <div className="font-mono-data text-sm font-bold text-[#202124]">
            {analytics.missions.resolvedCount}/{analytics.missions.totalCount}
          </div>
          <div className="text-[10px] font-medium text-[#D93025]">
            {analytics.missions.highSeverityOpenCount} high open
          </div>
        </div>
      </div>

      {reports.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-[#DADCE0] bg-[#F8F9FA] p-5 text-center">
          <BarChart3 className="mx-auto h-7 w-7 text-[#5F6368]" aria-hidden="true" />
          <div className="text-sm font-semibold text-[#202124]">
            No Field Data to Analyze Yet
          </div>
          <div className="text-xs text-[#5F6368]">
            Submit a report or run Vehicle Live AI, or load sample Bengaluru field data.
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
        <div className="space-y-3.5">
          {/* Chart 1: Ward Score & Closure */}
          <section className="space-y-2 rounded-xl border border-[#E8EAED] bg-white p-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#202124]">
                Ward Accountability Comparison
              </h2>
              <span className="text-[10px] text-[#70757A]">Tap bar to zoom</span>
            </div>
            <WardSeriousnessChart
              wards={analytics.seriousness.wards}
              onSelectWard={handleFocusWard}
            />
            <div className="divide-y divide-[#E8EAED]">
              {analytics.seriousness.wards.map((w) => {
                const rating5 = Number((1 + (w.score / 100) * 4).toFixed(1));
                return (
                  <button
                    key={`${w.wardName}-${w.wardNumber}`}
                    type="button"
                    onClick={() => handleFocusWard(w.wardName)}
                    className="flex w-full items-center justify-between gap-2 py-2 text-left hover:bg-[#F8F9FA]"
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-semibold text-[#202124]">
                        {w.wardName} · W{w.wardNumber}
                      </div>
                      <StarRatingBar
                        score5={rating5}
                        countText={`${w.verifiedCount} clean / ${w.openCount} open`}
                      />
                    </div>
                    <div className="font-mono-data shrink-0 text-right text-xs font-bold" style={{ color: w.color }}>
                      {w.score}/100
                    </div>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Chart 2 & 3: Diversion Donut + Real 7-Day Activity */}
          <section className="space-y-3 rounded-xl border border-[#E8EAED] bg-white p-3">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold text-[#202124]">
                Waste Diversion &amp; 7-Day Resolution
              </h2>
              <span className="font-mono-data text-[10px] font-semibold text-[#188038]">
                {analytics.ledger.totalGeneratedKg.toLocaleString('en-IN')} kg
              </span>
            </div>
            <WasteDiversionDonutChart ledger={analytics.ledger} />
            <DailyActivityChart dailySeries={analytics.dailySeries} />
          </section>

          {/* Category Breakdown */}
          <section className="space-y-2 rounded-xl border border-[#E8EAED] bg-white p-3">
            <h2 className="text-xs font-semibold text-[#202124]">
              Live Issue Categories
            </h2>
            <div className="space-y-1.5">
              {analytics.categoryBreakdown.map((cat) => (
                <div key={cat.category} className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[#202124]">{cat.label}</span>
                  <span className="font-mono-data text-[11px]">
                    <span className="font-semibold text-[#D93025]">{cat.open} open</span>
                    <span className="text-[#70757A]"> · </span>
                    <span className="font-semibold text-[#188038]">{cat.resolved} clean</span>
                  </span>
                </div>
              ))}
            </div>
          </section>

          {/* Pinned Dustbins Summary */}
          {analytics.infrastructurePins.length > 0 && (
            <section className="space-y-2 rounded-xl border border-[#E8EAED] bg-white p-3">
              <div className="flex items-center justify-between">
                <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#202124]">
                  <Trash2 className="h-3.5 w-3.5 text-[#92400E]" aria-hidden="true" />
                  <span>Pinned Dustbin Zones ({analytics.infrastructurePins.length})</span>
                </h2>
              </div>
              <div className="divide-y divide-[#E8EAED]">
                {analytics.infrastructurePins.map((pin) => (
                  <button
                    key={pin.id}
                    type="button"
                    onClick={() => {
                      setSelectedEntity({ type: 'cluster', id: pin.id });
                      focusMap([pin.lat, pin.lng], 17);
                      setMobileView('MAP');
                    }}
                    className="flex w-full items-center justify-between gap-2 py-2 text-left text-xs hover:bg-[#F8F9FA]"
                  >
                    <div className="min-w-0">
                      <div className="truncate font-semibold text-[#202124]">{pin.address}</div>
                      <div className="font-mono-data text-[10px] text-[#5F6368]">
                        {pin.ward} · {pin.requiredCapacity} · {pin.status}
                      </div>
                    </div>
                    <MapPin className="h-3.5 w-3.5 shrink-0 text-[#1A73E8]" aria-hidden="true" />
                  </button>
                ))}
              </div>
            </section>
          )}

          {/* 1-Click Live Executive Dossier */}
          <section className="space-y-2 rounded-xl border border-[#E8EAED] bg-white p-3">
            <div className="flex items-center justify-between">
              <h2 className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#202124]">
                <Send className="h-3.5 w-3.5 text-[#188038]" aria-hidden="true" />
                <span>Live Executive Action Dossier</span>
              </h2>
            </div>

            <a
              href={dossier.mailtoHref}
              className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1557B0]"
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Email Commissioner (BSWML)</span>
            </a>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => handleCopy(dossier.textBody, 'DOSSIER')}
                className="inline-flex items-center justify-center gap-1 rounded-full bg-[#E8F0FE] px-3 py-1.5 text-xs font-medium text-[#1967D2]"
              >
                {copiedKey === 'DOSSIER' ? (
                  <Check className="h-3.5 w-3.5 text-[#188038]" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedKey === 'DOSSIER' ? 'Copied' : 'Copy TXT'}</span>
              </button>
              <button
                type="button"
                onClick={() =>
                  downloadBlobFile('nammacivic-live-dossier.txt', dossier.textBody)
                }
                className="inline-flex items-center justify-center gap-1 rounded-full border border-[#DADCE0] bg-white px-3 py-1.5 text-xs font-medium text-[#202124]"
              >
                <Download className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Download TXT</span>
              </button>
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
