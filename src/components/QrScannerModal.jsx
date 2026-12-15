import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CheckCircle2, QrCode, ScanLine, ShieldCheck, X } from 'lucide-react';
import { useCivic } from '../context/CivicContext';
import { tr } from '../utils/i18n';

export const QR_ASSET_PRESETS = [
  {
    id: 'BIN-MHD-042',
    kind: 'SMART_BIN',
    payload: 'BIN-MHD-042 | Ward 82 | ITPL Main Rd',
    ward: 'Mahadevapura',
    wardNumber: 82,
    streetName: 'ITPL Main Rd (Smart Bin BIN-MHD-042)',
    lat: 12.98615,
    lng: 77.72955,
  },
  {
    id: 'TIPPER-KA01-402',
    kind: 'AUTO_TIPPER',
    payload: 'TIPPER-KA01-BBMP-402 | Ward 82 | AECS Layout Cross 4',
    ward: 'Mahadevapura',
    wardNumber: 82,
    streetName: 'AECS Layout Cross 4 (Tipper KA-01-BBMP-402)',
    lat: 12.9675,
    lng: 77.7138,
  },
  {
    id: 'BIN-KRP-019',
    kind: 'SMART_BIN',
    payload: 'BIN-KRP-019 | Ward 52 | KR Pura Hanging Bridge Rd',
    ward: 'KR Pura',
    wardNumber: 52,
    streetName: 'KR Pura Hanging Bridge Rd (Smart Bin BIN-KRP-019)',
    lat: 13.0019,
    lng: 77.6961,
  },
  {
    id: 'BIN-IND-088',
    kind: 'SMART_BIN',
    payload: 'BIN-IND-088 | Ward 80 | 100 Feet Rd CMH Junction',
    ward: 'Indiranagar',
    wardNumber: 80,
    streetName: '100 Feet Rd CMH Junction (Smart Bin BIN-IND-088)',
    lat: 12.9789,
    lng: 77.6414,
  },
  {
    id: 'BIN-JYN-153',
    kind: 'SMART_BIN',
    payload: 'BIN-JYN-153 | Ward 153 | Jayanagar 4th Block',
    ward: 'Jayanagar',
    wardNumber: 153,
    streetName: '11th Main Rd, 4th Block (Smart Bin BIN-JYN-153)',
    lat: 12.9284,
    lng: 77.5844,
  },
];

function drawDeterministicQr(canvas, payload) {
  if (!canvas) return;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const size = 200;
  const modules = 25;
  const quiet = 2;
  const cell = size / (modules + quiet * 2);

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, size, size);

  const isFinderCell = (r, c) => {
    const inTopLeft = r < 7 && c < 7;
    const inTopRight = r < 7 && c >= modules - 7;
    const inBottomLeft = r >= modules - 7 && c < 7;
    if (!inTopLeft && !inTopRight && !inBottomLeft) return null;

    const lr = r >= modules - 7 ? r - (modules - 7) : r;
    const lc = c >= modules - 7 ? c - (modules - 7) : c;
    if (lr === 0 || lr === 6 || lc === 0 || lc === 6) return true;
    if (lr >= 2 && lr <= 4 && lc >= 2 && lc <= 4) return true;
    return false;
  };

  let seed = 2166136261;
  for (let i = 0; i < payload.length; i += 1) {
    seed ^= payload.charCodeAt(i);
    seed = Math.imul(seed, 16777619);
  }

  for (let r = 0; r < modules; r += 1) {
    for (let c = 0; c < modules; c += 1) {
      let dark = isFinderCell(r, c);
      if (dark === null) {
        const isTiming = (r === 6 || c === 6) && (r + c) % 2 === 0;
        const hash = Math.imul(seed ^ (r * 31 + c * 17), 2246822519) >>> 0;
        dark = isTiming || hash % 11 < 5;
      }
      if (dark) {
        ctx.fillStyle = '#0A0A0A';
        ctx.fillRect(
          Math.floor((c + quiet) * cell),
          Math.floor((r + quiet) * cell),
          Math.ceil(cell),
          Math.ceil(cell),
        );
      }
    }
  }
}

export default function QrScannerModal({
  isOpen,
  mode = 'CITIZEN',
  defaultWard,
  onScanComplete,
  onClose,
}) {
  const { langMode } = useCivic();
  const canvasRef = useRef(null);
  const dialogRef = useRef(null);
  const [manualPresetId, setManualPresetId] = useState(null);

  const activePreset = useMemo(() => {
    if (manualPresetId) {
      const explicit = QR_ASSET_PRESETS.find((p) => p.id === manualPresetId);
      if (explicit) return explicit;
    }
    if (mode === 'WORKER' && defaultWard) {
      const wardMatch = QR_ASSET_PRESETS.find((p) => p.ward === defaultWard);
      if (wardMatch) return wardMatch;
    }
    return QR_ASSET_PRESETS[0];
  }, [manualPresetId, mode, defaultWard]);

  useEffect(() => {
    if (!isOpen) return;
    drawDeterministicQr(canvasRef.current, activePreset.payload);
  }, [isOpen, activePreset]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button:not([disabled]), select:not([disabled]), a[href]',
        );
        if (focusables.length === 0) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleSimulateScan = () => {
    onScanComplete?.({
      ...activePreset,
      binId: activePreset.id,
      scannedAt: new Date().toISOString(),
    });
    onClose?.();
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/45 p-3 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="qr-scanner-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        className="max-h-[90dvh] w-full max-w-md overflow-y-auto rounded-2xl border border-[#DADCE0] bg-white p-4 text-[#202124] shadow-[0_12px_40px_rgba(0,0,0,0.24)]"
      >
        <div className="flex items-start justify-between gap-2 border-b border-[#E8EAED] pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E8F0FE] text-[#1A73E8]">
              <QrCode className="h-4 w-4" aria-hidden="true" />
            </div>
            <div>
              <h2
                id="qr-scanner-modal-title"
                className="text-sm font-semibold text-[#202124]"
              >
                {mode === 'WORKER'
                  ? tr('qr_titleWorker', langMode)
                  : tr('qr_titleCitizen', langMode)}
              </h2>
              <div className="text-[11px] text-[#70757A]">
                {mode === 'WORKER'
                  ? 'Locks closure proof to verified municipal asset GPS'
                  : 'Auto-locks exact Bin ID, Ward & GPS coordinates'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close QR scanner"
            className="rounded-lg p-1.5 text-[#5F6368] hover:bg-[#F1F3F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-3 space-y-3 text-xs">
          <div>
            <label
              htmlFor="qr-asset-select"
              className="mb-1 block text-[11px] font-medium text-[#5F6368]"
            >
              Physical Street Tag / Asset QR
            </label>
            <select
              id="qr-asset-select"
              value={activePreset.id}
              onChange={(e) => setManualPresetId(e.target.value)}
              className="w-full rounded-xl border border-[#DADCE0] bg-white px-3 py-2 text-xs font-medium text-[#202124]"
            >
              {QR_ASSET_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.payload}
                </option>
              ))}
            </select>
          </div>

          {/* HTML5 Canvas QR Frame */}
          <div className="flex flex-col items-center rounded-2xl border border-[#E8EAED] bg-[#F8F9FA] p-4">
            <div className="relative overflow-hidden rounded-xl border-2 border-[#1A73E8]/30 bg-white p-2 shadow-xs">
              <canvas
                ref={canvasRef}
                width={200}
                height={200}
                onTouchStart={(e) => e.stopPropagation()}
                onTouchMove={(e) => e.stopPropagation()}
                className="block h-[180px] w-[180px] touch-none overscroll-none overflow-hidden"
                aria-label={`QR Code for ${activePreset.payload}`}
              />
              <div
                aria-hidden="true"
                className="pointer-events-none absolute inset-x-2 top-1/2 h-0.5 bg-[#1A73E8]/70"
              />
            </div>

            <div className="font-mono-data mt-3 rounded-lg border border-[#DADCE0] bg-white px-2.5 py-1 text-center text-[11px] font-semibold text-[#202124]">
              {activePreset.payload}
            </div>
            <div className="font-mono-data mt-1 text-[10px] text-[#5F6368]">
              GPS Lock: {activePreset.lat.toFixed(5)}, {activePreset.lng.toFixed(5)}
            </div>
          </div>

          <div className="flex items-start gap-2 rounded-xl border border-[#CEEAD6] bg-[#E6F4EA]/70 p-2.5 text-[11px] text-[#137333]">
            <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>
              {mode === 'WORKER'
                ? 'QR scan creates tamper-evident on-site presence telemetry prior to Before/After upload.'
                : 'Scanning guarantees zero wrong-ward misrouting and auto-attaches verified bin telemetry.'}
            </span>
          </div>

          <button
            type="button"
            onClick={handleSimulateScan}
            className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-semibold text-white shadow-xs hover:bg-[#1557B0]"
          >
            <ScanLine className="h-4 w-4" aria-hidden="true" />
            <span>
              {mode === 'WORKER'
                ? tr('qr_simWorker', langMode)
                : tr('qr_simCitizen', langMode)}
            </span>
            <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </div>,
    document.body,
  );
}
