import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Flame,
  Mail,
  Share2,
  X,
} from 'lucide-react';
import { formatCategoryLabel } from '../utils/spatial';
import { copyTextToClipboard } from '../utils/whatsappShare';

export default function EscalationModal({ report, openedAtMs, onClose }) {
  const [copiedType, setCopiedType] = useState(null);
  const [copyBlocked, setCopyBlocked] = useState(false);
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!report) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        onClose();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button:not([disabled]), a[href]',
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
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [report, onClose]);

  const escalation = useMemo(() => {
    if (!report) return null;

    const createdMs = new Date(report.createdAt).getTime();
    const referenceMs = openedAtMs || createdMs;
    const hoursUnresolved = Number.isNaN(createdMs)
      ? 12
      : Math.max(1, Math.round((referenceMs - createdMs) / 3600000));
    const coordsText = `${Number(report.lat || 12.9716).toFixed(5)}, ${Number(report.lng || 77.6412).toFixed(5)}`;
    const categoryLabel = formatCategoryLabel(report.category);
    const toEmail =
      report.officerEmail ||
      `si.${report.ward.toLowerCase().replace(/\s+/g, '')}${report.wardNumber}@bbmp.gov.in`;
    const ccEmail = 'commissioner@bswml.karnataka.gov.in';
    const subject = `[ESCALATION] Ward ${report.wardNumber} (${report.ward}) · ${categoryLabel} Unresolved ${hoursUnresolved}h · #${report.id}`;

    const body = [
      `To: Ward Health Inspector (${toEmail})`,
      `Cc: BSWML Zonal Commissioner (${ccEmail})`,
      '',
      `Subject: Urgent Civic Remediation Required — Ticket #${report.id}`,
      '',
      `Dear Sir/Madam,`,
      '',
      `We are escalating an unresolved ${categoryLabel} grievance logged on NammaCivic OS under Ward ${report.wardNumber} (${report.ward}):`,
      '',
      `- Ticket ID: ${report.id}`,
      `- Location: ${report.streetName}`,
      `- Exact GPS Coordinates: ${coordsText} (https://maps.google.com/?q=${coordsText.replace(/\s+/g, '')})`,
      `- Responsible Agency: ${report.agency}`,
      `- Hours Unresolved: ${hoursUnresolved} hours (SLA remaining: ${report.slaHoursRemaining}h)`,
      `- Citizen Corroborations: ${report.upvotes} verified residents`,
      `- Evidence Perceptual Hash: ${report.imageHash}`,
      '',
      `Per BBMP / BSWML Solid Waste Management Bylaws & Citizen Charter SLAs, please dispatch remediation crew and upload geo-tagged AFTER verification within the SLA window.`,
      '',
      `Logged publicly on NammaCivic Open Audit.`,
    ].join('\n');

    const safeBody =
      body.length > 1400
        ? `${body.slice(0, 1400)}\n\n[Use Copy Email for full dossier]`
        : body;

    const mailtoHref = `mailto:${encodeURIComponent(toEmail)}?cc=${encodeURIComponent(
      ccEmail,
    )}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(safeBody)}`;

    const socialPost = [
      `NAMMACIVIC PUBLIC SCORECARD | #${report.id}`,
      `Ward ${report.wardNumber} (${report.ward}) — ${report.streetName}`,
      `Issue: ${categoryLabel} (${report.agency})`,
      `GPS: ${coordsText}`,
      `Unresolved: ${hoursUnresolved}h | Corroborations: ${report.upvotes} citizens`,
      `Status: ${report.status} | @BBMPCOMM @BSWML_BLR please verify & clear.`,
      `#NammaBengaluru #BBMP #SWMAudit`,
    ].join('\n');

    return {
      hoursUnresolved,
      coordsText,
      categoryLabel,
      toEmail,
      ccEmail,
      subject,
      body,
      mailtoHref,
      socialPost,
    };
  }, [report, openedAtMs]);

  if (!report || !escalation) return null;

  const handleCopy = async (text, kind) => {
    const copied = await copyTextToClipboard(text);
    if (copied) {
      setCopyBlocked(false);
      setCopiedType(kind);
      window.setTimeout(() => setCopiedType(null), 2000);
    } else {
      setCopyBlocked(true);
    }
  };

  const handleDownloadScorecard = () => {
    const content = [
      '====================================================',
      'NAMMACIVIC OS — PUBLIC CIVIC SHAME SCORECARD',
      '====================================================',
      `Ticket ID:        ${report.id}`,
      `Ward:             Ward ${report.wardNumber} (${report.ward})`,
      `Street:           ${report.streetName}`,
      `Category:         ${escalation.categoryLabel}`,
      `Assigned Agency:  ${report.agency}`,
      `GPS Coordinates:  ${escalation.coordsText}`,
      `Hours Unresolved: ${escalation.hoursUnresolved} hours`,
      `Corroborations:   ${report.upvotes} citizens`,
      `Evidence Hash:    ${report.imageHash}`,
      `Inspector Email:  ${escalation.toEmail}`,
      '----------------------------------------------------',
      'SOCIAL SHARE SNIPPET:',
      escalation.socialPost,
      '====================================================',
    ].join('\n');

    try {
      const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = `nammacivic-scorecard-${report.id}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => {
        try {
          URL.revokeObjectURL(url);
        } catch {
          // Ignore revoke errors
        }
      }, 1500);
    } catch {
      // Ignore mobile download errors
    }
  };

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/35 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="escalation-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={dialogRef}
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-black/10 bg-white text-[#0A0A0A] shadow-[0_20px_50px_rgba(0,0,0,0.18)]"
      >
        <div className="flex items-center justify-between border-b border-black/[0.06] px-5 py-4">
          <div className="flex items-center gap-2">
            <Flame className="h-4 w-4 text-[#DC2626]" aria-hidden="true" />
            <h2
              id="escalation-modal-title"
              className="text-sm font-semibold text-[#0A0A0A]"
            >
              Roast &amp; Escalate to BBMP / BSWML
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close escalation modal"
            className="rounded-lg p-1.5 text-[#52525B] hover:bg-[#F5F5F3] hover:text-[#0A0A0A]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="space-y-4 p-5 text-xs">
          {/* Summary Strip */}
          <div className="grid grid-cols-2 gap-2 rounded-xl border border-black/[0.06] bg-[#F7F7F5] p-3 sm:grid-cols-4">
            <div>
              <div className="text-[10px] text-[#52525B]">Ticket</div>
              <div className="font-mono-data font-semibold text-[#0A0A0A]">
                {report.id}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#52525B]">Ward</div>
              <div className="font-mono-data font-semibold text-[#0A0A0A]">
                W{report.wardNumber} · {report.ward}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#52525B]">Unresolved</div>
              <div className="font-mono-data font-semibold text-[#DC2626]">
                {escalation.hoursUnresolved}h
              </div>
            </div>
            <div>
              <div className="text-[10px] text-[#52525B]">Corroborations</div>
              <div className="font-mono-data font-semibold text-[#92400E]">
                {report.upvotes} citizens
              </div>
            </div>
          </div>

          {copyBlocked && (
            <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-[#92400E]">
              Clipboard blocked by browser — select &amp; copy manually from preview below.
            </div>
          )}

          {/* Pre-written Escalation Email */}
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0A0A0A]">
                <Mail className="h-3.5 w-3.5 text-[#059669]" aria-hidden="true" />
                Official Escalation Email
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(escalation.body, 'email')}
                  className="inline-flex items-center gap-1 rounded-xl border border-black/15 bg-white px-2.5 py-1 text-[11px] font-medium text-[#0A0A0A] hover:bg-[#F5F5F3]"
                >
                  {copiedType === 'email' ? (
                    <Check className="h-3 w-3 text-[#059669]" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3 text-[#52525B]" aria-hidden="true" />
                  )}
                  <span>{copiedType === 'email' ? 'Copied Email' : 'Copy Email'}</span>
                </button>
                <a
                  href={escalation.mailtoHref}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#0A0A0A] px-3 py-1 text-[11px] font-medium text-white shadow-sm hover:bg-neutral-800"
                >
                  <span>Open Mailto</span>
                  <ExternalLink className="h-3 w-3" aria-hidden="true" />
                </a>
              </div>
            </div>

            <div className="rounded-xl border border-black/[0.06] bg-[#F7F7F5] p-3">
              <div className="font-mono-data mb-2 border-b border-black/[0.06] pb-2 text-[11px] text-[#52525B]">
                <div>To: {escalation.toEmail}</div>
                <div>Cc: {escalation.ccEmail}</div>
                <div className="mt-1 font-semibold text-[#0A0A0A]">
                  {escalation.subject}
                </div>
              </div>
              <pre className="max-h-40 overflow-y-auto whitespace-pre-wrap font-sans text-[11px] leading-relaxed text-[#0A0A0A]">
                {escalation.body}
              </pre>
            </div>
          </section>

          {/* Public Shame Scorecard */}
          <section className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="inline-flex items-center gap-1.5 font-semibold text-[#0A0A0A]">
                <Share2 className="h-3.5 w-3.5 text-[#92400E]" aria-hidden="true" />
                Public Shame Scorecard (X / Social)
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleCopy(escalation.socialPost, 'social')}
                  className="inline-flex items-center gap-1 rounded-xl border border-black/15 bg-white px-2.5 py-1 text-[11px] font-medium text-[#0A0A0A] hover:bg-[#F5F5F3]"
                >
                  {copiedType === 'social' ? (
                    <Check className="h-3 w-3 text-[#059669]" aria-hidden="true" />
                  ) : (
                    <Copy className="h-3 w-3 text-[#52525B]" aria-hidden="true" />
                  )}
                  <span>{copiedType === 'social' ? 'Copied Snippet' : 'Copy Snippet'}</span>
                </button>
                <button
                  type="button"
                  onClick={handleDownloadScorecard}
                  className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1 text-[11px] font-semibold text-amber-800 hover:bg-amber-100"
                >
                  <Download className="h-3 w-3" aria-hidden="true" />
                  <span>Download Scorecard</span>
                </button>
              </div>
            </div>

            <div className="rounded-xl border border-rose-200 bg-rose-50/70 p-3">
              <pre className="font-mono-data whitespace-pre-wrap text-[11px] leading-relaxed text-[#0A0A0A]">
                {escalation.socialPost}
              </pre>
            </div>
          </section>
        </div>
      </div>
    </div>,
    document.body,
  );
}
