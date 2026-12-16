import { useEffect, useRef, useState } from 'react';
import {
  Bot,
  Building2,
  Check,
  ChevronDown,
  Languages,
  Trash2,
  Truck,
  User,
  UserCheck,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { useCivicStore } from '../context/CivicStoreContext';
import { LANG_MODES, tr, trPair } from '../utils/i18n';

const PERSONA_OPTIONS = [
  { id: 'CITIZEN', label: 'Citizen', shortLabel: 'Citizen', icon: User },
  { id: 'BBMP_FLEET', label: 'BBMP Fleet', shortLabel: 'Fleet', icon: Truck },
  { id: 'GOVT_COMMAND', label: 'Govt Command', shortLabel: 'Command', icon: Building2 },
];

function getTabLabel(tabId, langMode) {
  switch (tabId) {
    case 'CITIZEN':
      return trPair('Report Home', 'ವರದಿ', langMode);
    case 'AUDIT':
      return trPair('Public Audit', 'ತಪಾಸಣೆ', langMode);
    case 'COMMAND':
      return trPair('Govt Command', 'ಕಮಾಂಡ್', langMode);
    case 'FLEET':
      return trPair('BBMP Fleet', 'ಫ್ಲೀಟ್', langMode);
    case 'VEHICLE_CAM':
      return trPair('Vehicle AI', 'ವಾಹನ AI', langMode);
    case 'ANALYST':
      return trPair('Data Analyst', 'ವಿಶ್ಲೇಷಕ', langMode);
    default:
      return tabId;
  }
}

export default function Navbar() {
  const {
    userPersona,
    switchPersona,
    allowedTabs,
    activeRole,
    setActiveRole,
    clearAllData,
    authSession,
    setIsLoginModalOpen,
    mobileView,
    effectiveOnline,
    toggleSimulatedOffline,
    offlineQueue,
    cloudSyncState,
    cloudSyncError,
    langMode,
    setLangMode,
    setIsCopilotOpen,
  } = useCivicStore();

  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const desktopSwitcherRef = useRef(null);
  const mobileSwitcherRef = useRef(null);

  useEffect(() => {
    if (!roleMenuOpen) return undefined;
    const onPointerDown = (e) => {
      const inDesktop = desktopSwitcherRef.current?.contains(e.target);
      const inMobile = mobileSwitcherRef.current?.contains(e.target);
      if (!inDesktop && !inMobile) {
        setRoleMenuOpen(false);
      }
    };
    const onKeyDown = (e) => {
      if (e.key === 'Escape') setRoleMenuOpen(false);
    };
    window.addEventListener('pointerdown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('pointerdown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [roleMenuOpen]);

  const activePersonaMeta =
    PERSONA_OPTIONS.find((p) => p.id === userPersona) || PERSONA_OPTIONS[0];
  const PersonaIcon = activePersonaMeta.icon;
  const mobilePageTitle =
    mobileView === 'MAP'
      ? tr('nav_viewMap', langMode)
      : getTabLabel(activeRole, langMode);

  const pillToneClass =
    userPersona === 'GOVT_COMMAND'
      ? 'border-[#86EFAC] bg-[#E6F4EA] text-[#188038] hover:bg-[#CEEAD6]'
      : userPersona === 'BBMP_FLEET'
        ? 'border-[#FDE68A] bg-[#FFFBEB] text-[#92400E] hover:bg-[#FEF3C7]'
        : 'border-[#BFDBFE] bg-[#E8F0FE] text-[#1967D2] hover:bg-[#D2E3FC]';

  const renderRoleDropdown = () => (
    <div
      role="menu"
      aria-label="Switch active role"
      className="absolute top-full left-0 z-50 mt-1.5 w-52 rounded-2xl border border-[#DADCE0] bg-white p-1.5 text-[#202124] shadow-xl"
    >
      {PERSONA_OPTIONS.map((opt) => {
        const IconComp = opt.icon;
        const selected = userPersona === opt.id;
        return (
          <button
            key={opt.id}
            type="button"
            role="menuitemradio"
            aria-checked={selected}
            onClick={() => {
              switchPersona(opt.id);
              setRoleMenuOpen(false);
            }}
            className={`flex w-full items-center justify-between gap-2 rounded-xl px-3 py-2 text-left text-xs font-medium transition-colors ${
              selected
                ? 'bg-[#E8F0FE] text-[#1967D2]'
                : 'text-[#202124] hover:bg-[#F8F9FA]'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <IconComp className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
              <span>{opt.label}</span>
            </span>
            {selected && <Check className="h-3.5 w-3.5 text-[#1A73E8]" aria-hidden="true" />}
          </button>
        );
      })}
    </div>
  );

  return (
    <header className="pointer-events-none fixed top-0 right-0 left-0 z-30 lg:top-3 lg:right-3 lg:left-[424px]">
      {/* Desktop Top Floating Strip */}
      <div className="hidden lg:flex lg:flex-wrap lg:items-center lg:justify-between lg:gap-2">
        <nav
          aria-label="Civic governance views"
          className="pointer-events-auto flex flex-wrap items-center gap-1.5"
        >
          {/* Compact 3-Role Switcher Pill */}
          <div ref={desktopSwitcherRef} className="relative">
            <button
              type="button"
              onClick={() => setRoleMenuOpen((prev) => !prev)}
              aria-expanded={roleMenuOpen}
              aria-haspopup="menu"
              title="Switch Role (Citizen / BBMP Fleet / Govt Command)"
              className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-2 text-xs font-semibold shadow-[0_1px_3px_rgba(60,64,67,0.3)] transition-colors ${pillToneClass}`}
            >
              <PersonaIcon className="h-3.5 w-3.5" aria-hidden="true" />
              <span>{activePersonaMeta.label}</span>
              <ChevronDown className="h-3 w-3 opacity-80" aria-hidden="true" />
            </button>
            {roleMenuOpen && renderRoleDropdown()}
          </div>

          {allowedTabs.map((tab, idx) => {
            const isActive = activeRole === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveRole(tab.id)}
                aria-pressed={isActive}
                title={`${tab.label} (Shortcut: ${idx + 1})`}
                className={`inline-flex items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-medium shadow-[0_1px_3px_rgba(60,64,67,0.3)] transition-colors ${
                  isActive
                    ? 'bg-[#1A73E8] text-white'
                    : 'bg-white text-[#202124] hover:bg-[#F8F9FA]'
                }`}
              >
                <span className="whitespace-nowrap">
                  {getTabLabel(tab.id, langMode)}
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

        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          {userPersona === 'GOVT_COMMAND' && (
            <button
              type="button"
              onClick={() => setIsCopilotOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-full bg-[#0A0A0A] px-3 py-2 text-xs font-medium text-white shadow-[0_1px_3px_rgba(60,64,67,0.3)] transition-colors hover:bg-neutral-800"
            >
              <Bot className="h-3.5 w-3.5 text-[#60A5FA]" aria-hidden="true" />
              <span>AI</span>
            </button>
          )}

          <div
            className="inline-flex items-center gap-0.5 rounded-full bg-white p-0.5 shadow-[0_1px_3px_rgba(60,64,67,0.3)]"
            role="group"
            aria-label="Language switcher"
          >
            <Languages className="ml-1.5 h-3.5 w-3.5 text-[#1A73E8]" aria-hidden="true" />
            {LANG_MODES.map((m) => {
              const active = langMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setLangMode(m.id)}
                  aria-pressed={active}
                  className={`rounded-full px-2 py-1 text-[10px] font-semibold transition-colors ${
                    active
                      ? 'bg-[#1A73E8] text-white'
                      : 'text-[#3C4043] hover:bg-[#F1F3F4]'
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            role="switch"
            aria-checked={!effectiveOnline}
            onClick={toggleSimulatedOffline}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium shadow-[0_1px_3px_rgba(60,64,67,0.3)] transition-colors ${
              !effectiveOnline || cloudSyncError || cloudSyncState === 'AUTH_REQUIRED'
                ? 'bg-amber-50 text-[#92400E]'
                : cloudSyncState === 'CLOUD_LIVE'
                  ? 'bg-[#E6F4EA] text-[#188038]'
                  : 'bg-white text-[#202124] hover:bg-[#F8F9FA]'
            }`}
          >
            {effectiveOnline ? (
              <Wifi className="h-3.5 w-3.5 text-[#188038]" />
            ) : (
              <WifiOff className="h-3.5 w-3.5 text-[#92400E]" />
            )}
            <span>
              {effectiveOnline
                ? offlineQueue.length > 0
                  ? `Syncing (${offlineQueue.length})`
                  : cloudSyncState === 'CLOUD_LIVE'
                    ? 'Cloud Live'
                    : tr('nav_online', langMode)
                : `${tr('nav_offline', langMode)}${offlineQueue.length > 0 ? ` · ${offlineQueue.length}` : ''}`}
            </span>
          </button>

          <button
            type="button"
            onClick={clearAllData}
            title="Clear all stored reports"
            className="inline-flex items-center gap-1.5 rounded-full bg-white px-3 py-2 text-xs font-medium text-[#202124] shadow-[0_1px_3px_rgba(60,64,67,0.3)] transition-colors hover:bg-[#F8F9FA]"
          >
            <Trash2 className="h-3.5 w-3.5 text-[#5F6368]" />
            <span className="hidden xl:inline">Clear</span>
          </button>

          <button
            type="button"
            onClick={() => setIsLoginModalOpen(true)}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-2 text-xs font-medium shadow-[0_1px_3px_rgba(60,64,67,0.3)] transition-colors ${
              authSession
                ? 'bg-[#E6F4EA] text-[#188038]'
                : 'bg-white text-[#202124] hover:bg-[#F8F9FA]'
            }`}
          >
            <UserCheck className="h-3.5 w-3.5" />
            <span className="max-w-[96px] truncate">
              {authSession ? authSession.name : tr('nav_signIn', langMode)}
            </span>
          </button>
        </div>
      </div>

      {/* Mobile & Tablet (< lg) Compact Top Header */}
      <div className="pointer-events-auto flex h-14 items-center justify-between gap-1.5 border-b border-[#E5ECF6] bg-white/95 px-2.5 backdrop-blur-md lg:hidden">
        <div className="flex min-w-0 items-center gap-2">
          <div ref={mobileSwitcherRef} className="relative shrink-0">
            <button
              type="button"
              onClick={() => setRoleMenuOpen((prev) => !prev)}
              aria-expanded={roleMenuOpen}
              aria-haspopup="menu"
              aria-label="Switch workspace role"
              className={`inline-flex h-8 items-center gap-1 rounded-full border px-2.5 text-[11px] font-semibold ${pillToneClass}`}
            >
              <PersonaIcon className="h-3 w-3" aria-hidden="true" />
              <span>{activePersonaMeta.shortLabel}</span>
              <ChevronDown className="h-2.5 w-2.5 opacity-80" aria-hidden="true" />
            </button>
            {roleMenuOpen && renderRoleDropdown()}
          </div>
          <div className="min-w-0 truncate text-[14px] font-bold tracking-tight text-[#1E293B]">
            {mobilePageTitle}
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1">
          <div
            className="inline-flex items-center rounded-full border border-[#DCE6F5] bg-[#F4F7FB] p-0.5"
            role="group"
            aria-label="Mobile language switcher"
          >
            {LANG_MODES.map((m) => {
              const active = langMode === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setLangMode(m.id)}
                  aria-pressed={active}
                  className={`rounded-full px-1.5 py-0.5 text-[10px] font-semibold ${
                    active ? 'bg-[#1A73E8] text-white' : 'text-[#475569]'
                  }`}
                >
                  {m.id === 'KN' ? 'ಕನ್ನಡ' : 'EN'}
                </button>
              );
            })}
          </div>

          <button
            type="button"
            onClick={toggleSimulatedOffline}
            aria-label={effectiveOnline ? 'Online' : 'Offline'}
            className={`inline-flex h-8 items-center gap-1 rounded-full px-2 text-[11px] font-semibold ${
              !effectiveOnline
                ? 'bg-amber-100 text-[#92400E]'
                : 'bg-[#E6F4EA] text-[#188038]'
            }`}
          >
            {effectiveOnline ? (
              <Wifi className="h-3.5 w-3.5" aria-hidden="true" />
            ) : (
              <WifiOff className="h-3.5 w-3.5" aria-hidden="true" />
            )}
          </button>

          <button
            type="button"
            onClick={clearAllData}
            aria-label="Clear stored data"
            className="inline-flex h-8 w-8 items-center justify-center rounded-full bg-[#F1F5F9] text-[#475569]"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </div>
    </header>
  );
}
