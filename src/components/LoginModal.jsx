import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { LogOut, Shield, User, X } from 'lucide-react';
import { useCivic } from '../context/CivicContext';
import { tr } from '../utils/i18n';

export default function LoginModal() {
  const {
    isLoginModalOpen,
    setIsLoginModalOpen,
    authSession,
    loginSession,
    logoutSession,
    wards,
    deviceProfile,
    langMode,
  } = useCivic();

  const [mode, setMode] = useState('CITIZEN');
  const [name, setName] = useState('');
  const [identifier, setIdentifier] = useState('');
  const [ward, setWard] = useState('Mahadevapura');
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!isLoginModalOpen) return undefined;
    const onKeyDown = (event) => {
      if (event.key === 'Escape') {
        setIsLoginModalOpen(false);
        return;
      }
      if (event.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), select:not([disabled]), a[href]',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (event.shiftKey && document.activeElement === first) {
          event.preventDefault();
          last.focus();
        } else if (!event.shiftKey && document.activeElement === last) {
          event.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isLoginModalOpen, setIsLoginModalOpen]);

  if (!isLoginModalOpen) return null;

  const handleModeSwitch = (nextMode) => {
    setMode(nextMode);
  };

  const handleFillSample = () => {
    const suffix = deviceProfile?.deviceId?.slice(-4) || '1042';
    if (mode === 'OFFICER') {
      setName(`Ward Inspector #${suffix}`);
      setIdentifier(`inspector.${ward.toLowerCase().replace(/\s+/g, '')}@bbmp.gov.in`);
    } else {
      setName(`Bengaluru Resident #${suffix}`);
      setIdentifier(`resident-${suffix}@blr-civic`);
    }
  };

  const handleSubmit = (event) => {
    event.preventDefault();
    if (!name.trim() || !identifier.trim()) return;
    loginSession({
      mode,
      name: name.trim(),
      identifier: identifier.trim(),
      ward,
    });
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/35 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) setIsLoginModalOpen(false);
      }}
    >
      <div
        ref={dialogRef}
        className="max-h-[90vh] w-full max-w-md overflow-y-auto rounded-2xl border border-black/10 bg-white text-[#0A0A0A] shadow-[0_20px_50px_rgba(0,0,0,0.18)]"
      >
        <div className="flex items-center justify-between border-b border-black/[0.06] px-5 py-4">
          <div className="flex items-center gap-2">
            <Shield className="h-4 w-4 text-[#059669]" aria-hidden="true" />
            <h2
              id="login-modal-title"
              className="text-sm font-semibold text-[#0A0A0A]"
            >
              {tr('login_title', langMode)}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setIsLoginModalOpen(false)}
            aria-label="Close login modal"
            className="rounded-lg p-1.5 text-[#52525B] hover:bg-[#F5F5F3] hover:text-[#0A0A0A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5">
          {authSession && (
            <div className="flex items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs">
              <div className="min-w-0">
                <div className="font-semibold text-emerald-800">
                  Signed in as {authSession.name}
                </div>
                <div className="font-mono-data truncate text-emerald-700">
                  {authSession.identifier} · {authSession.ward}
                </div>
              </div>
              <button
                type="button"
                onClick={logoutSession}
                className="inline-flex items-center gap-1 rounded-xl border border-black/15 bg-white px-2.5 py-1 text-xs font-medium text-[#0A0A0A] hover:bg-[#F5F5F3]"
              >
                <LogOut className="h-3 w-3" aria-hidden="true" />
                Sign out
              </button>
            </div>
          )}

          <div className="grid grid-cols-2 gap-1 rounded-xl bg-[#F5F5F3] p-1">
            <button
              type="button"
              onClick={() => handleModeSwitch('OFFICER')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                mode === 'OFFICER'
                  ? 'bg-[#0A0A0A] text-white shadow-xs'
                  : 'text-[#52525B] hover:text-[#0A0A0A]'
              }`}
            >
              <Shield className="h-3.5 w-3.5" aria-hidden="true" />
              {tr('login_officer', langMode)}
            </button>
            <button
              type="button"
              onClick={() => handleModeSwitch('CITIZEN')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition-colors ${
                mode === 'CITIZEN'
                  ? 'bg-[#0A0A0A] text-white shadow-xs'
                  : 'text-[#52525B] hover:text-[#0A0A0A]'
              }`}
            >
              <User className="h-3.5 w-3.5" aria-hidden="true" />
              {tr('login_citizen', langMode)}
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-3.5">
            {deviceProfile?.deviceId && (
              <div className="flex items-center justify-between gap-2 rounded-xl border border-black/[0.06] bg-[#F7F7F5] px-3 py-2 text-[11px]">
                <span className="text-[#52525B]">
                  Device ID:{' '}
                  <strong className="font-mono-data text-[#0A0A0A]">
                    {deviceProfile.deviceId}
                  </strong>
                </span>
                <button
                  type="button"
                  onClick={handleFillSample}
                  className="font-medium text-[#1A73E8] hover:underline"
                >
                  Auto-fill alias
                </button>
              </div>
            )}

            <div>
              <label
                htmlFor="auth-display-name"
                className="mb-1 block text-xs font-medium text-[#52525B]"
              >
                Your Name
              </label>
              <input
                id="auth-display-name"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder={
                  mode === 'OFFICER'
                    ? 'Enter your officer name'
                    : 'Enter your name or RWA handle'
                }
                required
                className="w-full rounded-xl border border-black/10 bg-[#F7F7F5] px-3 py-2 text-xs text-[#0A0A0A] placeholder-[#52525B]"
              />
            </div>

            <div>
              <label
                htmlFor="auth-identifier"
                className="mb-1 block text-xs font-medium text-[#52525B]"
              >
                {mode === 'OFFICER' ? 'Official Gov Email' : 'Mobile or Email'}
              </label>
              <input
                id="auth-identifier"
                type="text"
                value={identifier}
                onChange={(e) => setIdentifier(e.target.value)}
                placeholder={
                  mode === 'OFFICER'
                    ? 'name@bbmp.gov.in'
                    : '+91 98XXXXXXXX or email'
                }
                required
                className="font-mono-data w-full rounded-xl border border-black/10 bg-[#F7F7F5] px-3 py-2 text-xs text-[#0A0A0A] placeholder-[#52525B]"
              />
            </div>

            <div>
              <label
                htmlFor="auth-ward"
                className="mb-1 block text-xs font-medium text-[#52525B]"
              >
                Primary Ward Jurisdiction
              </label>
              <select
                id="auth-ward"
                value={ward}
                onChange={(e) => setWard(e.target.value)}
                className="w-full rounded-xl border border-black/10 bg-[#F7F7F5] px-3 py-2 text-xs text-[#0A0A0A]"
              >
                {wards.map((w) => (
                  <option key={w.wardNumber} value={w.wardName}>
                    Ward {w.wardNumber} · {w.wardName}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex items-center justify-between gap-2 pt-2">
              <span className="text-[11px] text-[#52525B]">
                1-click role tabs stay unlocked without login.
              </span>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-[#0A0A0A] px-4 py-2 text-xs font-medium text-white shadow-sm transition-colors hover:bg-neutral-800"
              >
                {tr('login_activate', langMode)}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>,
    document.body,
  );
}
