import {
  Activity,
  Map as MapIcon,
  PanelLeft,
  Radio,
  RotateCcw,
  Search,
  ShieldCheck,
  UserCheck,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { ROLES, useCivic } from '../context/CivicContext';

const SHORT_ROLE_LABELS = {
  CITIZEN: 'Citizen',
  FLEET: 'BBMP Fleet',
  AUDIT: 'Public Audit',
  COMMAND: 'Govt Command',
  ANALYST: 'Data Analyst',
};

/**
 * Google Maps-style floating top pill strip (desktop right of sidebar; mobile floating search bar + horizontal chips).
 */
export default function Navbar() {
  const {
    activeRole,
    setActiveRole,
    liveStreamEnabled,
    toggleLiveStream,
    resetDemoData,
    authSession,
    setIsLoginModalOpen,
    mobileView,
    setMobileView,
    searchQuery,
    setSearchQuery,
    effectiveOnline,
    simulatedOffline,
    toggleSimulatedOffline,
    offlineQueue,
  } = useCivic();

  return (
    <header className="pointer-events-none fixed top-2.5 right-2.5 left-2.5 z-30 lg:top-3 lg:right-3 lg:left-[424px]">
      {/* Desktop: Single sleek row of Google Maps floating pill chips over the map canvas */}
      <div className="hidden lg:flex lg:flex-wrap lg:items-center lg:justify-between lg:gap-2">
        <nav
          aria-label="Civic governance role views"
          className="pointer-events-auto flex flex-wrap items-center gap-1.5"
        >
          {ROLES.map((role, idx) => {
            const isActive = activeRole === role.id;
            return (
              <button
                key={role.id}
                type="button"
                onClick={() => setActiveRole(role.id)}
                aria-pressed={isActive}
                title={`${role.label} (Shortcut: ${idx + 1})`}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium shadow-[0_1px_3px_rgba(60,64,67,0.3)] transition-colors ${
                  isActive
                    ? 'bg-[#1A73E8] text-white'
                    : 'bg-white text-[#202124] hover:bg-[#F8F9FA]'
                }`}
              >
                <span className="whitespace-nowrap">
                  {SHORT_ROLE_LABELS[role.id] || role.label}
                </span>
                <kbd
                  className={`font-mono-data hidden rounded px-1 text-[9px] 2xl:inline-block ${
                    isActive
                      ? 'bg-white/20 text-white'
                      : 'bg-[#F1F3F4] text-[#5F6368]'
                  }`}
                >
                  {idx + 1}
                </kbd>
              </button>
            );
          })}
        </nav>

        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            type="button"
            role="switch"
            aria-checked={!effectiveOnline}
            onClick={toggleSimulatedOffline}
            title="Toggle Offline Mode to test localStorage auto-sync queue"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium shadow-[0_1px_3px_rgba(60,64,67,0.3)] transition-colors ${
              !effectiveOnline
                ? 'bg-[#FEF7E0] text-[#B06000]'
                : 'bg-white text-[#202124] hover:bg-[#F8F9FA]'
            }`}
          >
            {effectiveOnline ? (
              <Wifi className="h-3.5 w-3.5 text-[#188038]" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-[#B06000]" />
            )}
            <span>
              {effectiveOnline
                ? offlineQueue.length > 0
                  ? `Syncing (${offlineQueue.length})`
                  : 'Online'
                : `Offline${offlineQueue.length > 0 ? ` · Q:${offlineQueue.length}` : ''}`}
            </span>
          </button>

          <button
            type="button"
            role="switch"
            aria-checked={liveStreamEnabled}
            onClick={toggleLiveStream}
            title="Advance live tipper GPS coordinates every 3 seconds"
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium shadow-[0_1px_3px_rgba(60,64,67,0.3)] transition-colors ${
              liveStreamEnabled
                ? 'bg-[#E6F4EA] text-[#188038]'
                : 'bg-white text-[#202124] hover:bg-[#F8F9FA]'
            }`}
          >
            {liveStreamEnabled ? (
              <Radio className="h-3.5 w-3.5 animate-pulse text-[#188038]" />
            ) : (
              <Activity className="h-3.5 w-3.5 text-[#5F6368]" />
            )}
            <span className="hidden xl:inline">Live Stream</span>
            <span className="xl:hidden">Live</span>
          </button>

          <button
            type="button"
            onClick={resetDemoData}
            title="Reset demo data back to Bengaluru seed"
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-2 text-xs font-medium text-[#202124] shadow-[0_1px_3px_rgba(60,64,67,0.3)] transition-colors hover:bg-[#F8F9FA]"
          >
            <RotateCcw className="h-3.5 w-3.5 text-[#5F6368]" />
            <span className="hidden xl:inline">Reset</span>
          </button>

          <button
            type="button"
            onClick={() => setIsLoginModalOpen(true)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium shadow-[0_1px_3px_rgba(60,64,67,0.3)] transition-colors ${
              authSession
                ? 'bg-[#E6F4EA] text-[#188038]'
                : 'bg-white text-[#202124] hover:bg-[#F8F9FA]'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span className="max-w-[116px] truncate">
              {authSession ? authSession.name : 'Sign in'}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile & Tablet (< lg): Floating Google Maps Search Bar + Horizontal Role Chips */}
      <div className="pointer-events-auto flex flex-col gap-2 lg:hidden">
        <div className="flex items-center gap-2 rounded-full border border-[#DADCE0] bg-white px-3 py-1.5 shadow-[0_2px_6px_rgba(60,64,67,0.22)]">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#1A73E8] text-white">
            <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
          </div>
          <div className="relative flex min-w-0 flex-1 items-center">
            <Search
              className="pointer-events-none mr-1.5 h-3.5 w-3.5 shrink-0 text-[#5F6368]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search wards, streets, #NC..."
              aria-label="Search Bengaluru wards, streets, or report IDs"
              className="w-full bg-transparent text-xs text-[#202124] placeholder:text-[#70757A] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="ml-1 rounded-full p-1 text-[#5F6368] hover:bg-[#F1F3F4]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={toggleSimulatedOffline}
            aria-label={
              effectiveOnline
                ? 'Simulate Offline Mode'
                : 'Go Online and Auto-Sync Queue'
            }
            title={
              simulatedOffline
                ? 'Simulated Offline ON — tap to reconnect'
                : 'Online — tap to test Offline Sync Queue'
            }
            className={`inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-1 text-[11px] font-medium ${
              !effectiveOnline
                ? 'bg-[#FEF7E0] text-[#B06000]'
                : 'bg-[#F1F3F4] text-[#5F6368]'
            }`}
          >
            {effectiveOnline ? (
              <Wifi className="h-3 w-3 text-[#188038]" />
            ) : (
              <WifiOff className="h-3 w-3 text-[#B06000]" />
            )}
            {offlineQueue.length > 0 && (
              <span className="font-mono-data text-[10px] font-semibold">
                {offlineQueue.length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={toggleLiveStream}
            aria-label="Toggle live stream"
            className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-medium ${
              liveStreamEnabled
                ? 'bg-[#E6F4EA] text-[#188038]'
                : 'bg-[#F1F3F4] text-[#5F6368]'
            }`}
          >
            {liveStreamEnabled ? 'Live ON' : 'Live'}
          </button>
          <button
            type="button"
            onClick={resetDemoData}
            aria-label="Reset demo data"
            className="shrink-0 rounded-full p-1.5 text-[#5F6368] hover:bg-[#F1F3F4]"
          >
            <RotateCcw className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setIsLoginModalOpen(true)}
            aria-label="Login"
            className={`shrink-0 rounded-full p-1.5 ${
              authSession
                ? 'bg-[#E6F4EA] text-[#188038]'
                : 'text-[#5F6368] hover:bg-[#F1F3F4]'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex items-center gap-1.5">
          <div className="no-scrollbar flex flex-1 items-center gap-1.5 overflow-x-auto py-0.5">
            {ROLES.map((role) => {
              const isActive = activeRole === role.id;
              return (
                <button
                  key={role.id}
                  type="button"
                  onClick={() => {
                    setActiveRole(role.id);
                    setMobileView('PANEL');
                  }}
                  className={`shrink-0 rounded-full px-3 py-1.5 text-[11px] font-medium shadow-[0_1px_3px_rgba(60,64,67,0.28)] ${
                    isActive
                      ? 'bg-[#1A73E8] text-white'
                      : 'bg-white text-[#202124]'
                  }`}
                >
                  {SHORT_ROLE_LABELS[role.id] || role.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={() =>
              setMobileView(mobileView === 'MAP' ? 'PANEL' : 'MAP')
            }
            className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#202124] px-3 py-1.5 text-[11px] font-medium text-white shadow-[0_1px_3px_rgba(60,64,67,0.3)]"
          >
            {mobileView === 'MAP' ? (
              <>
                <PanelLeft className="h-3.5 w-3.5" />
                <span>List</span>
              </>
            ) : (
              <>
                <MapIcon className="h-3.5 w-3.5" />
                <span>Map</span>
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
