import { Component, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  Check,
  ClipboardCheck,
  Home,
  Map as MapIcon,
  Search,
  Share2,
  ShieldAlert,
  ShieldCheck,
  Truck,
  Video,
  X,
} from 'lucide-react';
import CivicAICopilot from './components/CivicAICopilot';
import CivicMap from './components/CivicMap';
import CouncillorMailModal from './components/CouncillorMailModal';
import LoginModal from './components/LoginModal';
import Navbar from './components/Navbar';
import PhoneQrModal from './components/PhoneQrModal';
import RoleGate from './components/RoleGate';
import UndoToast from './components/UndoToast';
import VehicleLiveAnalyzer from './components/VehicleLiveAnalyzer';
import BBMPFleetView from './components/panels/BBMPFleetView';
import CitizenPortal from './components/panels/CitizenPortal';
import DataAnalystView from './components/panels/DataAnalystView';
import GovtCommandView from './components/panels/GovtCommandView';
import PublicAuditView from './components/panels/PublicAuditView';
import { CivicStoreProvider, useCivicStore } from './context/CivicStoreContext';
import { tr } from './utils/i18n';
import { clearAllMobileStorage } from './utils/mobileSafe';
import { copyTextToClipboard } from './utils/whatsappShare';

class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error) {
    return { hasError: true, error };
  }

  componentDidCatch(error, errorInfo) {
    console.error('NammaCivic render error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          role="alert"
          className="flex min-h-[320px] items-center justify-center rounded-2xl border border-rose-200 bg-white p-5 text-[#0F172A] shadow-lg"
        >
          <div className="w-full max-w-md space-y-3">
            <div className="flex items-center gap-2 text-sm font-semibold text-[#B91C1C]">
              <ShieldAlert className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span>View recovered from an error</span>
            </div>
            <p className="font-mono text-xs leading-relaxed break-words text-[#334155]">
              {this.state.error?.message || 'Unexpected error.'}
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => this.setState({ hasError: false, error: null })}
                className="inline-flex min-h-[40px] items-center justify-center rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1557B0]"
              >
                Reload View
              </button>
              <button
                type="button"
                onClick={() => {
                  clearAllMobileStorage();
                  window.location.reload();
                }}
                className="inline-flex min-h-[40px] items-center justify-center rounded-full border border-[#CBD5E1] bg-white px-4 py-2 text-xs font-semibold text-[#0F172A] hover:bg-[#F8FAFC]"
              >
                Reset Storage &amp; Reload
              </button>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

function RoleDrawer() {
  const { activeRole, userPersona } = useCivicStore();

  if (userPersona === 'CITIZEN') {
    if (activeRole === 'AUDIT') return <PublicAuditView />;
    return (
      <ErrorBoundary>
        <CitizenPortal />
      </ErrorBoundary>
    );
  }

  if (userPersona === 'BBMP_FLEET') {
    switch (activeRole) {
      case 'VEHICLE_CAM':
        return <VehicleLiveAnalyzer />;
      case 'AUDIT':
        return <PublicAuditView />;
      case 'FLEET':
      default:
        return <BBMPFleetView />;
    }
  }

  switch (activeRole) {
    case 'COMMAND':
      return <GovtCommandView />;
    case 'FLEET':
      return <BBMPFleetView />;
    case 'VEHICLE_CAM':
      return <VehicleLiveAnalyzer />;
    case 'ANALYST':
      return <DataAnalystView />;
    case 'AUDIT':
      return <PublicAuditView />;
    default:
      return <GovtCommandView />;
  }
}

function WorkspaceShell() {
  const {
    userPersona,
    allowedTabs,
    activeRole,
    mobileView,
    setMobileView,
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
    cloudSyncError,
    isCopilotOpen,
    setIsCopilotOpen,
    isPhoneQrOpen,
    setIsPhoneQrOpen,
  } = useCivicStore();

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
      if (!userPersona) return;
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

      const idx = Number(event.key) - 1;
      if (Number.isInteger(idx) && idx >= 0 && idx < allowedTabs.length) {
        event.preventDefault();
        setActiveRole(allowedTabs[idx].id);
      }
    };

    window.addEventListener('keydown', handleGlobalKeyDown);
    return () => window.removeEventListener('keydown', handleGlobalKeyDown);
  }, [
    userPersona,
    allowedTabs,
    setActiveRole,
    setIsLoginModalOpen,
    setIsReportDrawerOpen,
    closeCouncillorMailer,
    dismissUndoToast,
    setSelectedEntity,
  ]);

  const handleShareSnapshot = async () => {
    const summary = `NammaCivic OS · ${telemetrySummary.openReports} Open · ${telemetrySummary.resolvedReports} Resolved · ${telemetrySummary.vehiclesRequired} Vehicles · ${telemetrySummary.binsPinned} Bins`;
    const copied = await copyTextToClipboard(summary);
    if (copied) {
      setShareCopied(true);
      window.setTimeout(() => setShareCopied(false), 2000);
    }
  };

  if (!userPersona) {
    return <RoleGate />;
  }

  const mobileTabs =
    userPersona === 'GOVT_COMMAND'
      ? [
          { id: 'COMMAND', label: 'Command', icon: ShieldAlert, isMap: false },
          { id: 'ANALYST', label: 'Analyst', icon: BarChart3, isMap: false },
          { id: 'FLEET', label: 'Fleet', icon: Truck, isMap: false },
          { id: 'VEHICLE_CAM', label: 'Cam AI', icon: Video, isMap: false },
          { id: 'AUDIT', label: 'Audit', icon: ClipboardCheck, isMap: false },
          { id: 'MAP', label: 'Map', icon: MapIcon, isMap: true },
        ]
      : userPersona === 'BBMP_FLEET'
        ? [
            { id: 'FLEET', label: 'Fleet', icon: Truck, isMap: false },
            { id: 'VEHICLE_CAM', label: 'Cam AI', icon: Video, isMap: false },
            { id: 'AUDIT', label: 'Audit', icon: ClipboardCheck, isMap: false },
            { id: 'MAP', label: 'Map', icon: MapIcon, isMap: true },
          ]
        : [
            { id: 'CITIZEN', label: 'Report', icon: Home, isMap: false },
            { id: 'AUDIT', label: 'Audit', icon: ClipboardCheck, isMap: false },
            { id: 'MAP', label: 'Map', icon: MapIcon, isMap: true },
          ];

  return (
    <div className="civic-screen-h relative w-full overflow-hidden bg-[#F4F7FB] text-[#202124] lg:bg-[#F1F3F4]">
      <main
        className={`fixed top-[56px] right-0 bottom-[62px] left-0 min-h-[360px] lg:inset-0 lg:block lg:min-h-[100vh] lg:w-full ${
          mobileView === 'MAP'
            ? 'pointer-events-auto visible z-0 opacity-100'
            : 'pointer-events-none invisible z-0 opacity-0 lg:pointer-events-auto lg:visible lg:opacity-100'
        }`}
      >
        <ErrorBoundary>
          <CivicMap />
        </ErrorBoundary>
      </main>

      <Navbar />

      <aside
        aria-label="Civic governance workspace"
        className={`fixed top-[56px] right-0 bottom-[62px] left-0 z-20 flex min-h-[320px] flex-col overflow-hidden bg-[#F4F7FB] text-[#202124] lg:top-0 lg:right-auto lg:bottom-0 lg:left-0 lg:min-h-[100dvh] lg:w-[408px] lg:border-r lg:border-[#DADCE0] lg:bg-white lg:shadow-[2px_0_12px_rgba(60,64,67,0.16)] ${
          mobileView === 'PANEL' ? 'flex' : 'hidden lg:flex'
        }`}
      >
        {/* Desktop Search Header + Live Telemetry Strip */}
        <div className="hidden border-b border-[#E8EAED] px-4 pt-3.5 pb-2.5 lg:block">
          <div className="flex h-11 items-center gap-2.5 rounded-full border border-[#DADCE0] bg-white px-3.5 shadow-[0_1px_3px_rgba(60,64,67,0.14)] focus-within:border-[#1A73E8] focus-within:ring-1 focus-within:ring-[#1A73E8]">
            <div className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1A73E8] text-white">
              <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
            </div>
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr('nav_searchPlaceholder', langMode)}
              aria-label="Search wards, streets, or report IDs"
              className="min-w-0 flex-1 bg-transparent text-sm text-[#202124] placeholder:text-[#70757A] focus:outline-none"
            />
            {searchQuery ? (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search query"
                className="rounded-full p-1 text-[#5F6368] hover:bg-[#F1F3F4]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            ) : (
              <Search className="h-4 w-4 shrink-0 text-[#5F6368]" aria-hidden="true" />
            )}
          </div>

          <div className="mt-2 grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded-lg bg-[#F8F9FA] px-2 py-1">
              <div className="font-mono-data text-[9px] font-semibold text-[#5F6368]">
                OPEN / CLEAN
              </div>
              <div className="font-mono-data text-xs font-bold text-[#202124]">
                {telemetrySummary.openReports} / {telemetrySummary.resolvedReports}
              </div>
            </div>
            <div className="rounded-lg bg-[#F8F9FA] px-2 py-1">
              <div className="font-mono-data text-[9px] font-semibold text-[#5F6368]">
                VEHICLES REQ
              </div>
              <div className="font-mono-data text-xs font-bold text-[#1A73E8]">
                {telemetrySummary.vehiclesRequired} Tippers
              </div>
            </div>
            <div className="rounded-lg bg-[#F8F9FA] px-2 py-1">
              <div className="font-mono-data text-[9px] font-semibold text-[#5F6368]">
                BINS PINNED
              </div>
              <div className="font-mono-data text-xs font-bold text-[#92400E]">
                {telemetrySummary.binsPinned}
              </div>
            </div>
          </div>
        </div>

        {/* Results Count + Share Bar */}
        <div className="flex items-center justify-between border-b border-[#E8EAED] bg-white px-4 py-2">
          <div className="flex items-center gap-1.5 text-xs font-medium text-[#202124]">
            <span>{tr('app_results', langMode)}</span>
            <span className="font-mono-data text-[#70757A]">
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
              className="inline-flex items-center gap-1 text-xs font-medium text-[#1A73E8]"
            >
              {shareCopied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#188038]" />
                  <span className="text-[#188038]">{tr('app_copied', langMode)}</span>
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

        <div
          ref={drawerScrollRef}
          className={`flex-1 overflow-y-auto px-3.5 py-3 lg:px-4 ${
            undoToast ? 'pb-20' : 'pb-6 lg:pb-4'
          }`}
        >
          {cloudSyncError && (
            <div className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-3 py-2 text-[11px] font-medium text-[#C5221F]">
              Sync Notice: {cloudSyncError}
            </div>
          )}
          <ErrorBoundary key={activeRole}>
            <RoleDrawer />
          </ErrorBoundary>
        </div>

        <div className="hidden items-center justify-between border-t border-[#E8EAED] bg-white px-4 py-2.5 text-xs text-[#3C4043] lg:flex">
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

      {/* Mobile Bottom Navigation Bar */}
      <nav
        aria-label="Mobile page navigation"
        className={`fixed right-0 bottom-0 left-0 z-30 grid h-[62px] border-t border-[#E2E8F0] bg-white/95 shadow-[0_-2px_10px_rgba(15,23,42,0.06)] backdrop-blur-md lg:hidden ${
          mobileTabs.length === 3
            ? 'grid-cols-3'
            : mobileTabs.length === 4
              ? 'grid-cols-4'
              : 'grid-cols-6'
        }`}
      >
        {mobileTabs.map((tab) => {
          const IconComponent = tab.icon;
          const active = tab.isMap
            ? mobileView === 'MAP'
            : mobileView === 'PANEL' && activeRole === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                if (tab.isMap) {
                  setMobileView('MAP');
                } else {
                  setActiveRole(tab.id);
                  setMobileView('PANEL');
                }
              }}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center gap-0.5 px-1 transition-colors ${
                active ? 'text-[#0F172A]' : 'text-[#64748B]'
              }`}
            >
              {active && (
                <span className="absolute top-0 h-0.5 w-8 rounded-full bg-[#1A73E8]" />
              )}
              <span
                className={`flex h-7 w-10 items-center justify-center rounded-full ${
                  active ? 'bg-[#E8F0FE] text-[#1A73E8]' : ''
                }`}
              >
                <IconComponent className="h-[18px] w-[18px]" aria-hidden="true" />
              </span>
              <span
                className={`truncate text-[10px] leading-tight ${
                  active ? 'font-bold text-[#0F172A]' : 'font-medium text-[#64748B]'
                }`}
              >
                {tab.label}
              </span>
            </button>
          );
        })}
      </nav>

      <ErrorBoundary>
        <LoginModal />
      </ErrorBoundary>
      <ErrorBoundary>
        <CouncillorMailModal />
      </ErrorBoundary>
      <ErrorBoundary>
        <CivicAICopilot
          isOpen={isCopilotOpen}
          onClose={() => setIsCopilotOpen(false)}
        />
      </ErrorBoundary>
      <ErrorBoundary>
        <PhoneQrModal
          isOpen={isPhoneQrOpen}
          onClose={() => setIsPhoneQrOpen(false)}
        />
      </ErrorBoundary>
      <UndoToast />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <CivicStoreProvider>
        <WorkspaceShell />
      </CivicStoreProvider>
    </ErrorBoundary>
  );
}
