import { RotateCcw, X } from 'lucide-react';
import { useCivic } from '../context/CivicContext';
import { tr } from '../utils/i18n';

export default function UndoToast() {
  const { undoToast, executeUndo, dismissUndoToast, langMode } = useCivic();

  if (!undoToast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed top-28 left-1/2 z-[60] flex w-[calc(100vw-24px)] max-w-md -translate-x-1/2 items-center justify-between gap-3 rounded-2xl border border-black/15 bg-white/95 px-4 py-3 text-xs text-[#0A0A0A] shadow-[0_12px_36px_rgba(0,0,0,0.18)] backdrop-blur-xl lg:top-[112px] lg:left-[calc(50%+204px)] lg:max-w-[calc(100vw-448px)] 2xl:top-[72px]"
    >
      <div className="min-w-0 flex-1">
        <div className="font-semibold leading-snug text-[#0A0A0A]">
          {undoToast.message}
        </div>
        {undoToast.detail && (
          <div className="mt-0.5 max-h-36 overflow-y-auto break-words text-[11px] leading-snug text-[#52525B]">
            {undoToast.detail}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        {typeof undoToast.onUndo === 'function' && (
          <button
            type="button"
            onClick={executeUndo}
            className="inline-flex min-h-[38px] items-center gap-1 rounded-xl bg-[#0A0A0A] px-3 py-1.5 text-[11px] font-medium text-white shadow-sm transition-colors hover:bg-neutral-800"
          >
            <RotateCcw className="h-3 w-3" aria-hidden="true" />
            <span>{tr('app_undo', langMode)}</span>
          </button>
        )}
        <button
          type="button"
          onClick={dismissUndoToast}
          aria-label="Dismiss notification"
          className="inline-flex min-h-[38px] min-w-[38px] items-center justify-center rounded-lg p-1.5 text-[#52525B] hover:bg-[#F5F5F3] hover:text-[#0A0A0A]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  );
}
