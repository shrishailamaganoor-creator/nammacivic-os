import { ArrowRight, Building2, ShieldCheck, Truck, User } from 'lucide-react';
import { useCivicStore } from '../context/CivicStoreContext';

export default function RoleGate() {
  const { selectPersona } = useCivicStore();

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="role-gate-title"
      className="fixed inset-0 z-[80] flex min-h-[100dvh] w-full items-start justify-center overflow-y-auto bg-gradient-to-b from-[#EAF2FE] via-[#F4F7FB] to-[#F8FAFC] p-3.5 py-5 text-[#0F172A] sm:items-center sm:p-6"
    >
      <div className="w-full max-w-4xl space-y-5 rounded-3xl border border-[#E2E8F0] bg-white p-4 shadow-[0_12px_36px_rgba(15,23,42,0.08)] sm:p-7">
        <div className="relative overflow-hidden rounded-2xl border border-[#BAE6FD] bg-gradient-to-r from-[#E0F2FE] via-[#DBEAFE] to-[#BFDBFE] p-4 shadow-2xs">
          <div className="relative z-10 flex flex-wrap items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-[#00529B] text-white shadow-sm">
                <ShieldCheck className="h-5 w-5 text-[#93C5FD]" aria-hidden="true" />
                <span className="font-mono-data text-[8px] font-bold tracking-wider">
                  BLR 2.0
                </span>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-semibold text-[#1E3A8A]">
                  NAMMACIVIC OS · BENGALURU
                </div>
                <div className="mt-0.5 flex flex-wrap items-center gap-2">
                  <h1
                    id="role-gate-title"
                    className="text-lg font-extrabold tracking-tight text-[#0F172A] sm:text-2xl"
                  >
                    Select Your Workspace Role
                  </h1>
                  <span className="rounded-md bg-[#0284C7] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    LIVE
                  </span>
                </div>
              </div>
            </div>
            <span className="font-mono-data shrink-0 rounded-full border border-[#86EFAC] bg-[#E6F4EA] px-2.5 py-1 text-[10px] font-semibold text-[#188038]">
              3 Workspaces
            </span>
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-4 -bottom-5 h-20 w-20 rounded-full bg-white/35"
          />
        </div>

        <div className="flex items-center gap-2.5 px-1">
          <span className="h-px flex-1 bg-[#DCE6F5]" />
          <span className="text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
            Choose Workspace
          </span>
          <span className="h-px flex-1 bg-[#DCE6F5]" />
        </div>

        <div className="grid grid-cols-1 gap-3.5 md:grid-cols-3">
          {/* 1. Citizen */}
          <button
            type="button"
            onClick={() => selectPersona('CITIZEN')}
            className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 text-left shadow-[0_2px_10px_rgba(15,23,42,0.06)] transition-all hover:border-[#1A73E8]/50 hover:shadow-md active:scale-[0.99]"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#1A73E8]">
                  <User className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-mono-data rounded-full border border-[#BFDBFE] bg-[#E8F0FE] px-2.5 py-0.5 text-[10px] font-semibold text-[#1967D2]">
                  PUBLIC
                </span>
              </div>
              <h2 className="mt-4 text-lg font-bold text-[#0F172A]">Citizen</h2>
              <ul className="mt-2 space-y-1 text-xs text-[#475569]">
                <li>• Report Home &amp; Geo-Camera</li>
                <li>• Public Audit Map</li>
              </ul>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 self-start rounded-full bg-[#1A73E8] px-3.5 py-2 text-xs font-semibold text-white shadow-2xs transition-colors group-hover:bg-[#1557B0]">
              <span>Open Citizen View</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </button>

          {/* 2. BBMP Field Worker / Fleet */}
          <button
            type="button"
            onClick={() => selectPersona('BBMP_FLEET')}
            className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 text-left shadow-[0_2px_10px_rgba(15,23,42,0.06)] transition-all hover:border-[#F59E0B]/60 hover:shadow-md active:scale-[0.99]"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FEF3C7] text-[#B45309]">
                  <Truck className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-mono-data rounded-full border border-[#FDE68A] bg-[#FFFBEB] px-2.5 py-0.5 text-[10px] font-semibold text-[#92400E]">
                  FIELD CREW
                </span>
              </div>
              <h2 className="mt-4 text-lg font-bold text-[#0F172A]">
                BBMP Field Worker / Fleet
              </h2>
              <ul className="mt-2 space-y-1 text-xs text-[#475569]">
                <li>• Turn-by-Turn Target Tracker</li>
                <li>• Gemini Live Vehicle AI</li>
                <li>• Public Audit Map</li>
              </ul>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 self-start rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors group-hover:border-[#F59E0B]/50 group-hover:bg-[#FFFBEB] group-hover:text-[#92400E]">
              <span>Open Fleet Ops</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </button>

          {/* 3. Government / BBMP Command */}
          <button
            type="button"
            onClick={() => selectPersona('GOVT_COMMAND')}
            className="group flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-5 text-left shadow-[0_2px_10px_rgba(15,23,42,0.06)] transition-all hover:border-[#188038]/50 hover:shadow-md active:scale-[0.99]"
          >
            <div>
              <div className="flex items-center justify-between gap-2">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#15803D]">
                  <Building2 className="h-5 w-5" aria-hidden="true" />
                </span>
                <span className="font-mono-data rounded-full border border-[#86EFAC] bg-[#E6F4EA] px-2.5 py-0.5 text-[10px] font-semibold text-[#188038]">
                  FULL COMMAND
                </span>
              </div>
              <h2 className="mt-4 text-lg font-bold text-[#0F172A]">
                Government / BBMP Command
              </h2>
              <ul className="mt-2 space-y-1 text-xs text-[#475569]">
                <li>• Govt Command &amp; AI Advisor</li>
                <li>• Live Data Analyst</li>
                <li>• BBMP Fleet &amp; Vehicle AI</li>
                <li>• Public Audit Map</li>
              </ul>
            </div>
            <div className="mt-5 inline-flex items-center gap-1.5 self-start rounded-full border border-[#CBD5E1] bg-[#F8FAFC] px-3.5 py-2 text-xs font-semibold text-[#0F172A] transition-colors group-hover:border-[#86EFAC] group-hover:bg-[#E6F4EA] group-hover:text-[#188038]">
              <span>Open Govt Command</span>
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
            </div>
          </button>
        </div>
      </div>
    </div>
  );
}
