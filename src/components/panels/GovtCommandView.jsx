import {
  ArrowUpRight,
  BarChart3,
  CheckCircle2,
  Database,
  MapPin,
  Radar,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { useCivicStore } from '../../context/CivicStoreContext';
import GovtAIAdvisor from '../GovtAIAdvisor';

export default function GovtCommandView() {
  const {
    reports,
    infrastructurePins,
    wardAllocations,
    telemetrySummary,
    setActiveRole,
    approveBinPin,
    setSelectedEntity,
    focusMap,
    setMobileView,
    loadSampleFieldData,
  } = useCivicStore();

  const activeWardRows = wardAllocations.filter((w) => w.totalReports > 0);

  return (
    <div className="space-y-3">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 border-b border-[#E8EAED] pb-3">
        <div>
          <h1 className="text-base font-semibold text-[#202124]">
            Government Command
          </h1>
          <div className="font-mono-data text-[11px] text-[#5F6368]">
            LIVE TELEMETRY &amp; TURF.JS ALLOCATION
          </div>
        </div>
        <button
          type="button"
          onClick={() => setActiveRole('ANALYST')}
          className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-3 py-1 text-[11px] font-semibold text-[#1967D2] hover:bg-[#D2E3FC]"
        >
          <BarChart3 className="h-3.5 w-3.5" aria-hidden="true" />
          <span>Analyst</span>
          <ArrowUpRight className="h-3 w-3" aria-hidden="true" />
        </button>
      </div>

      {/* Sharp Scannable Executive Metric Strip */}
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5">
          <div className="font-mono-data text-[9px] font-semibold text-[#5F6368]">
            VEHICLES REQUIRED
          </div>
          <div className="font-mono-data mt-0.5 text-sm font-bold text-[#1A73E8]">
            {telemetrySummary.vehiclesRequired} Auto-Tippers
          </div>
        </div>
        <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5">
          <div className="font-mono-data text-[9px] font-semibold text-[#5F6368]">
            WORKERS REQUIRED
          </div>
          <div className="font-mono-data mt-0.5 text-sm font-bold text-[#188038]">
            {telemetrySummary.workersRequired}
          </div>
        </div>
        <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5">
          <div className="font-mono-data text-[9px] font-semibold text-[#5F6368]">
            NEW BINS PINNED
          </div>
          <div className="font-mono-data mt-0.5 text-sm font-bold text-[#92400E]">
            {telemetrySummary.binsPinned}
          </div>
        </div>
      </div>

      {reports.length === 0 ? (
        <div className="space-y-3 rounded-2xl border border-dashed border-[#DADCE0] bg-[#F8F9FA] p-5 text-center">
          <ShieldAlert className="mx-auto h-7 w-7 text-[#5F6368]" aria-hidden="true" />
          <div className="text-sm font-semibold text-[#202124]">
            Zero Active Reports in Store
          </div>
          <div className="text-xs text-[#5F6368]">
            Collect citizen/dashcam reports or load sample field data to compute clusters and allocations.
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
        <>
          {/* Live Govt AI Resource & Global Case-Study Advisor */}
          <GovtAIAdvisor />

          {/* @turf/turf BIN_NEEDED Infrastructure Pins (>=2 reports within 150m) */}
          <section className="space-y-2.5 rounded-xl border border-black/[0.06] bg-[#F7F7F5] p-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Radar className="h-4 w-4 text-[#92400E]" aria-hidden="true" />
                <h2 className="text-xs font-semibold text-[#0A0A0A]">
                  Dustbin Required Pins (150m ≥2 Reports)
                </h2>
              </div>
              <span className="font-mono-data text-[10px] font-semibold text-[#92400E]">
                {infrastructurePins.length} PINNED
              </span>
            </div>

            {infrastructurePins.length === 0 ? (
              <div className="rounded-xl border border-black/[0.06] bg-white p-3 text-xs text-[#52525B]">
                No 150m clusters with ≥2 active reports detected yet.
              </div>
            ) : (
              <div className="space-y-2">
                {infrastructurePins.map((pin) => (
                  <div
                    key={pin.id}
                    className={`rounded-xl border p-3 text-xs ${
                      pin.approved
                        ? 'border-emerald-200 bg-white'
                        : 'border-amber-200 bg-white'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-[#0A0A0A]">
                            {pin.address}
                          </span>
                          <span
                            className={`font-mono-data rounded-md border px-1.5 py-0.5 text-[9px] font-semibold ${
                              pin.approved
                                ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                                : 'border-amber-200 bg-amber-50 text-[#92400E]'
                            }`}
                          >
                            {pin.status}
                          </span>
                        </div>
                        <div className="font-mono-data mt-0.5 text-[10px] text-[#52525B]">
                          Ward {pin.wardNumber} ({pin.ward}) · {pin.reportCount} open reports
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedEntity({ type: 'cluster', id: pin.id });
                          focusMap([pin.lat, pin.lng], 17);
                          setMobileView('MAP');
                        }}
                        className="inline-flex shrink-0 items-center gap-1 rounded-full border border-black/15 bg-white px-2.5 py-1 text-[10px] font-medium text-[#0A0A0A] hover:bg-[#F5F5F3]"
                      >
                        <MapPin className="h-3 w-3 text-[#92400E]" aria-hidden="true" />
                        Fly
                      </button>
                    </div>

                    <div className="mt-2 rounded-lg bg-[#F7F7F5] px-2.5 py-1.5 text-[11px] font-medium text-[#0A0A0A]">
                      <Trash2 className="mr-1.5 inline h-3 w-3 text-[#059669]" aria-hidden="true" />
                      {pin.requiredCapacity}
                    </div>

                    <button
                      type="button"
                      disabled={pin.approved}
                      onClick={() => approveBinPin(pin.id, pin.ward, pin.address)}
                      className={`mt-2 inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-full px-4 py-1.5 text-xs font-medium ${
                        pin.approved
                          ? 'cursor-default bg-[#E6F4EA] text-[#188038]'
                          : 'bg-[#1A73E8] text-white hover:bg-[#1557B0]'
                      }`}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                      {pin.approved ? 'BIN_APPROVED' : 'Approve Bin Placement'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Dynamic Ward Resource Table */}
          <section className="space-y-2 rounded-xl border border-black/[0.06] bg-white p-3">
            <h2 className="text-xs font-semibold text-[#0A0A0A]">
              Live Ward Fleet &amp; Workforce Allocation
            </h2>
            <div className="max-w-full overflow-x-auto rounded-xl border border-black/[0.06]">
              <table className="w-full min-w-[320px] border-collapse text-left text-[11px]">
                <thead>
                  <tr className="border-b border-black/[0.06] bg-[#F7F7F5] text-[10px] font-semibold text-[#52525B]">
                    <th className="px-2 py-2">Ward</th>
                    <th className="px-2 py-2 text-right">Open</th>
                    <th className="px-2 py-2 text-right">Tippers</th>
                    <th className="px-2 py-2 text-right">Workers</th>
                    <th className="px-2 py-2 text-right">Bins</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-black/[0.06]">
                  {activeWardRows.map((w) => (
                    <tr key={w.wardName} className="bg-white">
                      <td className="px-2 py-2 font-semibold text-[#0A0A0A]">
                        {w.wardName}
                        <span className="font-mono-data ml-1 text-[10px] font-normal text-[#52525B]">
                          W{w.wardNumber}
                        </span>
                      </td>
                      <td className="font-mono-data px-2 py-2 text-right font-semibold text-[#D93025]">
                        {w.activeCount}
                      </td>
                      <td className="font-mono-data px-2 py-2 text-right font-semibold text-[#1A73E8]">
                        {w.vehiclesRequired}
                      </td>
                      <td className="font-mono-data px-2 py-2 text-right font-semibold text-[#188038]">
                        {w.workersRequired}
                      </td>
                      <td className="font-mono-data px-2 py-2 text-right text-[#92400E]">
                        {w.binsPinned}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
