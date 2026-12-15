import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Info, Search, Share2, ShieldCheck, X } from 'lucide-react';
import CivicMap from './components/CivicMap';
import CouncillorMailModal from './components/CouncillorMailModal';
import LoginModal from './components/LoginModal';
import Navbar from './components/Navbar';
import UndoToast from './components/UndoToast';
import BBMPFleetView from './components/panels/BBMPFleetView';
import CitizenPortal from './components/panels/CitizenPortal';
import DataAnalystView from './components/panels/DataAnalystView';
import GovtCommandView from './components/panels/GovtCommandView';
import PublicAuditView from './components/panels/PublicAuditView';
import { CivicProvider, useCivic } from './context/CivicContext';
import { tr } from './utils/i18n';

const ROLE_SHORTCUTS = {
  1: 'CITIZEN',
  2: 'FLEET',
  3: 'AUDIT',
  4: 'COMMAND',
  5: 'ANALYST',
};

function RoleDrawer() {
  const { activeRole } = useCivic();

  switch (activeRole) {
    case 'CITIZEN':
      return <CitizenPortal />;
    case 'FLEET':
      return <BBMPFleetView />;
    case 'AUDIT':
      return <PublicAuditView />;
    case 'COMMAND':
      return <GovtCommandView />;
    case 'ANALYST':
      return <DataAnalystView />;
    default:
      return <CitizenPortal />;
  }
}

function WorkspaceShell() {
  const {
    activeRole,
    mobileView,
    setActiveRole,
    setIsLoginModalOpen,
    setIsReportDrawerOpen,
    closeCouncillorMailer,
    dismissUndoToast,
    setSelectedEntity,
    undoToast,
    searchQuery,
    setSearchQuery,
    filterByMapBounds,
    setFilterByMapBounds,
    reports,
    selectedWard,
    setSelectedWard,
    telemetrySummary,
    langMode,
  } = useCivic();

  const [shareCopied, setShareCopied] = useState(false);
  const drawerScrollRef = useRef(null);

  const visiblePinsCount = useMemo(
    () =>
      selectedWard === 'ALL'
        ? reports.length
        : reports.filter((r) => r.ward === selectedWard).length,
    [reports, selectedWard],
  );

  useEffect(() => {
    if (drawerScrollRef.current) {
      drawerScrollRef.current.scrollTop = 0;
    }
  }, [activeRole]);

  useEffect(() => {
    const handleGlobalKeyDown = (event) => {
      const target = event.target;
      const tag = target?.tagName?.toUpperCase();
      const isEditingField =
        target?.isContentEditable ||
        tag === 'INPUT' ||
        tag === 'TEXTAREA' ||
        tag === 'SELECT';

      if (event.key === 'Escape') {
        setIsLoginModalOpen(false);
        setIsReportDrawerOpen(false);
        closeCouncillorMailer();
        dismissUndoToast();
        setSelectedEntity(null);
        return;
      }

      if (
        isEditingField ||
        event.ctrlKey ||
        event.metaKey ||
        event.altKey ||
        document.querySelector('[role="dialog"][aria-modal="true"]')
      ) {
        return;
      }

      const mappedRole = ROLE_SHORTCUTS[event.key];
      if (mappedRole) {
        event.preventDefault();
        setActiveRole(mappedRole);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    setActiveRole,
    setIsLoginModalOpen,
    setIsReportDrawerOpen,
    closeCouncillorMailer,
    dismissUndoToast,
    setSelectedEntity,
  ]);

  const handleShareSnapshot = async () => {
    const summary = `NammaCivic OS · Bengaluru (${selectedWard === 'ALL' ? 'All Wards' : selectedWard}) · ${telemetrySummary.openReports} Open Issues · ${telemetrySummary.verifiedClean} Verified Clean · ${telemetrySummary.activeTrucks} Live Tippers (${window.location.href})`;
    try {
      await navigator.clipboard.writeText(summary);
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
    } catch {
      setActiveRole('ANALYST');
    }
  };

  return (
    <div className="relative h-dvh w-full overflow-hidden bg-[#F1F3F4] text-[#202124]">
      {/* Full-bleed Google Maps Daylight Canvas */}
      <main className="fixed inset-0 z-0 h-dvh w-full">
        <CivicMap />
      </main>

      {/* Top Floating Role / Control Chips (Desktop right of sidebar; Mobile compact search + scroll pills) */}
      <Navbar />

      {/* Google Maps-Style Left Sidebar (Desktop) / Split Bottom Sheet (Mobile so map stays visible above) */}
      <aside
        aria-label="Civic governance sidebar and action list"
        className={`fixed top-[34dvh] right-0 bottom-0 left-0 z-20 flex flex-col overflow-hidden rounded-t-2xl border-t border-[#DADCE0] bg-white text-[#202124] shadow-[0_-6px_24px_rgba(60,64,67,0.22)] lg:top-0 lg:right-auto lg:bottom-0 lg:left-0 lg:w-[408px] lg:rounded-none lg:border-t-0 lg:border-r lg:shadow-[2px_0_12px_rgba(60,64,67,0.16)] ${
          mobileView === 'PANEL' ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {/* Mobile Sheet Grabber Handle */}
        <div className="flex justify-center pt-2 pb-0.5 lg:hidden" aria-hidden="true">
          <span className="h-1 w-9 rounded-full bg-[#DADCE0]" />
        </div>
        {/* Desktop Search Pill Header (Mobile already has floating top search pill) */}
        <div className="hidden border-b border-[#E8EAED] px-4 pt-3.5 pb-2.5 lg:block">
          <div className="flex h-11 items-center gap-2.5 rounded-full border border-[#DADCE0] bg-white px-3.5 shadow-[0_1px_3px_rgba(60,64,67,0.14)] focus-within:border-[#1A73E8] focus-within:ring-1 focus-within:ring-[#1A73E8]">
            <div
              className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1A73E8] text-white"
              title="NammaCivic OS"
            >
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr('nav_searchPlaceholder', langMode)}
              aria-label="Search Bengaluru wards, streets, trucks, or ticket IDs"
              className="min-w-0 flex-1 bg-transparent text-sm text-[#202124] placeholder:text-[#70757A] focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="rounded-full p-1 text-[#5F6368] hover:bg-[#F1F3F4] hover:text-[#202124]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <Search
                className="h-4 w-4 shrink-0 text-[#5F6368]"
                aria-hidden="true"
              />
            )}
          </div>
          <div className="mt-2 flex items-center justify-between px-1 text-[11px] text-[#70757A]">
            <span className="font-semibold text-[#202124]">NammaCivic OS</span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-1.5 w-1.5 rounded-full bg-[#188038]" />
              <span className="font-mono-data">BSWML 4,881 Sync: ACTIVE</span>
            </span>
          </div>
        </div>

        {/* Google Maps "Results ⓘ  Share" Bar */}
        <div className="flex items-center justify-between border-b border-[#E8EAED] px-4 py-2.5">
          <div className="flex items-center gap-1.5 text-sm font-medium text-[#202124]">
            <span>{tr('app_results', langMode)}</span>
            <Info
              className="h-3.5 w-3.5 text-[#70757A]"
              aria-hidden="true"
            />
            <span className="font-mono-data ml-1 text-xs font-normal text-[#70757A]">
              ({visiblePinsCount} {tr('app_pins', langMode)})
            </span>
          </div>
          <div className="flex items-center gap-3">
            {selectedWard !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedWard('ALL')}
                className="text-xs font-medium text-[#1A73E8] hover:underline"
              >
                {tr('app_allWards', langMode)}
              </button>
            )}
            <button
              type="button"
              onClick={handleShareSnapshot}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-[#1A73E8] hover:text-[#1557B0]"
            >
              {shareCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#188038]" />
                  <span className="text-[#188038]">
                    {tr('app_copied', langMode)}
                  </span>
                </>
              ) : (
                <>
                  <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>{tr('app_share', langMode)}</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Scrollable Google Maps List & Analysis Body */}
        <div
          ref={drawerScrollRef}
          className={`flex-1 overflow-y-auto px-4 py-3 ${
            undoToast ? 'pb-20' : ''
          }`}
        >
          <RoleDrawer />
        </div>

        {/* Sticky Bottom Google Maps Checkbox Footer */}
        <div className="flex items-center justify-between border-t border-[#E8EAED] bg-white px-4 py-2.5 text-xs text-[#3C4043]">
          <label className="flex cursor-pointer items-center gap-2 select-none">
            <input
              type="checkbox"
              checked={filterByMapBounds}
              onChange={(e) => setFilterByMapBounds(e.target.checked)}
              className="h-4 w-4 rounded border-[#DADCE0] accent-[#1A73E8]"
            />
            <span>{tr('app_updateMapMove', langMode)}</span>
          </label>
          {filterByMapBounds && (
            <span className="font-mono-data text-[10px] font-semibold text-[#1A73E8]">
              VIEWPORT ON
            </span>
          )}
        </div>
      </aside>

      <LoginModal />
      <CouncillorMailModal />
      <UndoToast />
    </div>
  );
}

export default function App() {
  return (
    <CivicProvider>
      <WorkspaceShell />
    </CivicProvider>
  );
}
