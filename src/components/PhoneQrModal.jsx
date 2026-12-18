import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import QRCode from 'qrcode';
import { Check, Copy, ExternalLink, Smartphone, X } from 'lucide-react';
import { copyTextToClipboard } from '../utils/whatsappShare';

const LIVE_DEMO_URL =
  'https://shrishailamaganoor-creator.github.io/nammacivic-os/';

export default function PhoneQrModal({ isOpen, onClose }) {
  const [qrDataUrl, setQrDataUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!isOpen) return undefined;
    let active = true;
    QRCode.toDataURL(LIVE_DEMO_URL, {
      width: 240,
      margin: 2,
      color: { dark: '#0A0A0A', light: '#FFFFFF' },
    })
      .then((url) => {
        if (active) setQrDataUrl(url);
      })
      .catch(() => {
        if (active) setQrDataUrl('');
      });
    return () => {
      active = false;
    };
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const handleCopyUrl = async () => {
    const ok = await copyTextToClipboard(LIVE_DEMO_URL);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="phone-qr-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        ref={dialogRef}
        className="max-h-[92dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#DADCE0] bg-white p-5 text-[#202124] shadow-[0_20px_50px_rgba(0,0,0,0.22)]"
      >
        <div className="flex items-center justify-between gap-2 border-b border-[#E8EAED] pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#E8F0FE] text-[#1A73E8]">
              <Smartphone className="h-4 w-4" aria-hidden="true" />
            </div>
            <h2
              id="phone-qr-modal-title"
              className="text-sm font-semibold text-[#202124]"
            >
              Test Live on Phone (QR)
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close phone QR modal"
            className="rounded-full p-1.5 text-[#5F6368] hover:bg-[#F1F3F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 flex flex-col items-center gap-3 text-center">
          <div className="rounded-2xl border border-[#E8EAED] bg-white p-3 shadow-xs">
            {qrDataUrl ? (
              <img
                src={qrDataUrl}
                alt="QR code for NammaCivic OS live mobile app"
                className="h-52 w-52"
              />
            ) : (
              <div className="flex h-52 w-52 items-center justify-center text-xs text-[#70757A]">
                Generating QR...
              </div>
            )}
          </div>

          <div className="w-full rounded-xl border border-[#E8EAED] bg-[#F8F9FA] px-3 py-2 text-[11px] font-medium break-all text-[#1967D2]">
            {LIVE_DEMO_URL}
          </div>

          <div className="flex w-full gap-2">
            <button
              type="button"
              onClick={handleCopyUrl}
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] bg-white px-3 py-2 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5 text-[#188038]" />
                  <span className="text-[#188038]">Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
            <a
              href={LIVE_DEMO_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-3 py-2 text-xs font-medium text-white hover:bg-[#1557B0]"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              <span>Open URL</span>
            </a>
          </div>
        </div>
      </div>
    </div>,
    document.body,
  );
}
