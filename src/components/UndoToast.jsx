import { RotateCcw, X } from 'lucide-react';
import { useCivic } from '../context/CivicContext';

export default function UndoToast() {
  const { undoToast, executeUndo, dismissUndoToast } = useCivic();

  if (!undoToast) return null;

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed right-4 bottom-4 left-4 z-40 flex items-center justify-between gap-3 rounded-2xl border border-black/10 bg-white/95 px-4 py-3 text-xs text-[#0A0A0A] shadow-[0_12px_36px_rgba(0,0,0,0.14)] backdrop-blur-xl sm:right-6 sm:bottom-6 sm:left-auto sm:w-96"
    >
      <div className="min-w-0">
        <div className="truncate font-semibold text-[#0A0A0A]">
          {undoToast.message}
        </div>
        {undoToast.detail && (
          <div className="truncate text-[11px] text-[#52525B]">
            {undoToast.detail}
          </div>
        )}
      </div>

      <div className="flex shrink-0 items-center gap-1.5">
        <button
          type="button"
          onClick={executeUndo}
          className="inline-flex items-center gap-1 rounded-xl bg-[#0A0A0A] px-3 py-1.5 text-[11px] font-medium text-white shadow-sm transition-colors hover:bg-neutral-800"
        >
          <RotateCcw className="h-3 w-3" aria-hidden="true" />
          Undo
        </button>
        <button
          type="button"
          onClick={dismissUndoToast}
          aria-label="Dismiss notification"
          className="rounded-lg p-1.5 text-[#52525B] hover:bg-[#F5F5F3] hover:text-[#0A0A0A]"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}
