import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Check,
  Copy,
  ExternalLink,
  Mail,
  MessageCircle,
  Phone,
  ShieldCheck,
  UserCheck,
  X,
} from 'lucide-react';
import { useCivic } from '../context/CivicContext';
import { formatCategoryLabel } from '../utils/spatial';
import { tr } from '../utils/i18n';
import { buildCouncillorWhatsAppHref } from '../utils/whatsappShare';

function buildInitialDraft({ target, ward, report }) {
  const effectiveWardName =
    report?.ward || target?.wardName || ward?.wardName || 'Bengaluru';
  const effectiveWardNum =
    report?.wardNumber || target?.wardNumber || ward?.wardNumber || 82;
  const councillorName =
    ward?.councillorName || `Ward ${effectiveWardNum} Corporator`;
  const toEmail =
    ward?.councillorEmail || `corporator.ward${effectiveWardNum}@bbmp-demo.gov.in`;
  const nodalEmail =
    ward?.bbmpNodalEmail ||
    `aee.${effectiveWardName.toLowerCase().replace(/\s+/g, '')}@bbmp-demo.gov.in`;
  const ccEmail = `${nodalEmail}, commissioner@bswml.karnataka.gov.in`;

  const ticketId = report?.id || target?.id || `WARD-${effectiveWardNum}-NOTICE`;
  const categoryLabel =
    target?.categoryLabel ||
    (report?.category ? formatCategoryLabel(report.category) : 'Ward SWM & Civic Oversight');
  const streetName =
    report?.streetName || target?.streetName || `${effectiveWardName} Ward Corridor`;
  const lat = report?.lat ?? target?.lat ?? ward?.center?.[0] ?? 12.9716;
  const lng = report?.lng ?? target?.lng ?? ward?.center?.[1] ?? 77.6412;
  const coordsText = `${Number(lat).toFixed(5)}, ${Number(lng).toFixed(5)}`;
  const mapsUrl = `https://maps.google.com/?q=${Number(lat).toFixed(5)},${Number(lng).toFixed(5)}`;

  const createdMs = report?.createdAt ? new Date(report.createdAt).getTime() : NaN;
  const refMs = target?.openedAtMs || Date.now();
  const hasReportTimer = Boolean(report?.id) && !Number.isNaN(createdMs);
  const hoursElapsed = hasReportTimer
    ? Math.max(1, Math.round((refMs - createdMs) / 3600000))
    : null;
  const upvotes = report?.upvotes ?? target?.upvotes ?? 1;
  const slaText =
    typeof report?.slaHoursRemaining === 'number'
      ? `${report.slaHoursRemaining}h SLA remaining`
      : target?.slaSummary || 'Immediate Ward Committee action requested';

  const subject = `[WARD COMMITTEE NOTICE] Ward ${effectiveWardNum} (${effectiveWardName}) · ${categoryLabel} · ${ticketId}`;

  const letterBody = [
    `Respected ${councillorName},`,
    `(${ward?.councillorTitle || 'Ward Corporator & Ward Committee Chair'})`,
    '',
    `CC: BBMP Ward AEE (${nodalEmail}) & Commissioner, BSWML`,
    '',
    `I am writing as a resident/civic auditor of Ward ${effectiveWardNum} (${effectiveWardName}) to request urgent Ward Committee intervention on the verified civic issue logged on NammaCivic OS:`,
    '',
    `- Ticket / Reference ID: ${ticketId}`,
    `- Issue Category: ${categoryLabel}`,
    `- Street / Landmark: ${streetName}`,
    `- Exact GPS Coordinates: ${coordsText}`,
    `- Google Maps Pin: ${mapsUrl}`,
    hoursElapsed !== null
      ? `- Hours Overdue / Elapsed: ${hoursElapsed} hours (${slaText})`
      : `- Priority Scope: ${slaText}`,
    `- Citizen Corroboration: +${upvotes} verified residents`,
    '',
    `Kindly review this location in the upcoming Ward Committee session, direct BBMP / BSWML field officials to clear the site, and mandate geo-tagged AFTER verification proof before closing the SLA.`,
    '',
    `Submitted via NammaCivic OS Public Accountability Portal.`,
  ].join('\n');

  return {
    toEmail,
    ccEmail,
    subject,
    letterBody,
    ticketId,
    councillorName,
    wardNum: effectiveWardNum,
    wardName: effectiveWardName,
    councillorTitle:
      ward?.councillorTitle || 'Ward Corporator & Ward Committee Chair',
    wardOfficePhone: ward?.wardOfficePhone || '+91 80 2266 0000',
  };
}

function CouncillorMailForm({ target, ward, report, onClose, onEscalate, langMode, dialogRef }) {
  const initial = buildInitialDraft({ target, ward, report });

  const [toEmail, setToEmail] = useState(initial.toEmail);
  const [ccEmail, setCcEmail] = useState(initial.ccEmail);
  const [subject, setSubject] = useState(initial.subject);
  const [letterBody, setLetterBody] = useState(initial.letterBody);
  const [copiedToClipboard, setCopiedToClipboard] = useState(false);
  const [copyBlocked, setCopyBlocked] = useState(false);

  const reportId = report?.id || target?.reportId || null;
  const escalationCount = report?.escalatedToCouncillorCount || 0;

  const cleanCcList = ccEmail
    .split(',')
    .map((addr) => addr.trim())
    .filter(Boolean)
    .map((addr) => encodeURIComponent(addr))
    .join(',');

  const safeMailtoBody =
    letterBody.length > 1400
      ? `${letterBody.slice(0, 1400)}\n\n[Truncated for mailto URI — use Copy Full Letter for full notice]`
      : letterBody;

  const gmailWebHref = `https://mail.google.com/mail/?view=cm&fs=1&to=${encodeURIComponent(
    toEmail.trim(),
  )}&cc=${cleanCcList}&su=${encodeURIComponent(subject)}&body=${encodeURIComponent(
    letterBody,
  )}`;

  const mailtoHref = `mailto:${encodeURIComponent(
    toEmail.trim(),
  )}?cc=${cleanCcList}&subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(
    safeMailtoBody,
  )}`;

  const whatsappForwardHref = buildCouncillorWhatsAppHref({
    wardNum: initial.wardNum,
    wardName: initial.wardName,
    subject,
    letterBody,
  });

  const recordEscalation = () => {
    if (reportId) {
      onEscalate(reportId);
    }
  };

  const handleCopyLetter = async () => {
    const fullText = [
      `To: ${toEmail}`,
      `CC: ${ccEmail}`,
      `Subject: ${subject}`,
      '',
      letterBody,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(fullText);
      setCopyBlocked(false);
      setCopiedToClipboard(true);
      recordEscalation();
      window.setTimeout(() => setCopiedToClipboard(false), 2500);
    } catch {
      setCopyBlocked(true);
    }
  };

  return (
    <div
      ref={dialogRef}
      className="max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-[#DADCE0] bg-white text-[#202124] shadow-[0_20px_50px_rgba(60,64,67,0.28)]"
    >
      {/* Modal Header */}
      <div className="flex items-start justify-between gap-3 border-b border-[#E8EAED] px-5 py-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <Mail className="h-4 w-4 text-[#1A73E8]" aria-hidden="true" />
            <h2
              id="councillor-mail-modal-title"
              className="text-sm font-semibold text-[#202124]"
            >
              {tr('councillor_modalTitle', langMode)}
            </h2>
            <span className="font-mono-data rounded-full bg-[#E8F0FE] px-2.5 py-0.5 text-[10px] font-medium text-[#1967D2]">
              Ward {initial.wardNum} · {initial.wardName}
            </span>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-[#5F6368]">
            <span className="inline-flex items-center gap-1 font-medium text-[#202124]">
              <UserCheck className="h-3.5 w-3.5 text-[#188038]" aria-hidden="true" />
              {initial.councillorName}
            </span>
            <span>·</span>
            <span>{initial.councillorTitle}</span>
          </div>
          <div className="font-mono-data mt-0.5 inline-flex items-center gap-1 text-[11px] text-[#70757A]">
            <Phone className="h-3 w-3" aria-hidden="true" />
            <span>Ward Office: {initial.wardOfficePhone}</span>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close mail area councillor modal"
          className="rounded-full p-1.5 text-[#5F6368] hover:bg-[#F1F3F4] hover:text-[#202124]"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Form Body */}
      <div className="space-y-3 p-5 text-xs">
        {reportId && escalationCount > 0 && (
          <div className="flex items-center justify-between rounded-xl border border-[#CEEAD6] bg-[#E6F4EA] px-3 py-2 text-[11px] font-medium text-[#137333]">
            <span className="inline-flex items-center gap-1.5">
              <ShieldCheck className="h-4 w-4 text-[#188038]" aria-hidden="true" />
              Escalated to Councillor ({escalationCount})
            </span>
            <span className="font-mono-data text-[10px]">{reportId}</span>
          </div>
        )}

        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <div>
            <label
              htmlFor="councillor-to-input"
              className="mb-1 block text-[11px] font-medium text-[#5F6368]"
            >
              To: (Area Councillor)
            </label>
            <input
              id="councillor-to-input"
              type="email"
              value={toEmail}
              onChange={(e) => setToEmail(e.target.value)}
              className="font-mono-data w-full rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-3 py-2 text-[11px] text-[#202124]"
            />
          </div>
          <div>
            <label
              htmlFor="councillor-cc-input"
              className="mb-1 block text-[11px] font-medium text-[#5F6368]"
            >
              CC: (BBMP Ward AEE / BSWML)
            </label>
            <input
              id="councillor-cc-input"
              type="text"
              value={ccEmail}
              onChange={(e) => setCcEmail(e.target.value)}
              className="font-mono-data w-full rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-3 py-2 text-[11px] text-[#202124]"
            />
          </div>
        </div>

        <div>
          <label
            htmlFor="councillor-subject-input"
            className="mb-1 block text-[11px] font-medium text-[#5F6368]"
          >
            Notice Subject
          </label>
          <input
            id="councillor-subject-input"
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            className="w-full rounded-xl border border-[#DADCE0] bg-[#F8F9FA] px-3 py-2 text-xs font-medium text-[#202124]"
          />
        </div>

        <div>
          <label
            htmlFor="councillor-body-textarea"
            className="mb-1 block text-[11px] font-medium text-[#5F6368]"
          >
            Auto-Generated Formal Civic Notice (Editable)
          </label>
          <textarea
            id="councillor-body-textarea"
            rows={9}
            value={letterBody}
            onChange={(e) => setLetterBody(e.target.value)}
            className="font-mono-data w-full rounded-xl border border-[#DADCE0] bg-[#F8F9FA] p-3 text-[11px] leading-relaxed text-[#202124]"
          />
        </div>

        {/* Instant Copied / Fallback Badge */}
        {copiedToClipboard && (
          <div className="inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-[#E6F4EA] px-3 py-1.5 text-xs font-medium text-[#188038]">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            {tr('app_copied', langMode)}
          </div>
        )}
        {copyBlocked && (
          <div className="rounded-xl border border-amber-200 bg-amber-50 px-3 py-1.5 text-[11px] font-medium text-[#92400E]">
            Clipboard blocked by browser — select &amp; copy directly from the notice text box above.
          </div>
        )}

        {/* Guaranteed Action Buttons */}
        <div className="flex flex-col gap-2 pt-1">
          <div className="flex flex-col gap-2 sm:flex-row">
            <a
              href={gmailWebHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={recordEscalation}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#1557B0]"
            >
              <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              {tr('councillor_gmail', langMode)}
            </a>

            <a
              href={mailtoHref}
              onClick={recordEscalation}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#C2E7FF] px-4 py-2 text-xs font-medium text-[#001D35] transition-colors hover:bg-[#A8D8FF]"
            >
              <Mail className="h-3.5 w-3.5" aria-hidden="true" />
              {tr('councillor_mailto', langMode)}
            </a>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <a
              href={whatsappForwardHref}
              target="_blank"
              rel="noopener noreferrer"
              onClick={recordEscalation}
              className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/80 px-4 py-2 text-xs font-medium text-emerald-800 transition-colors hover:bg-emerald-100"
            >
              <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
              {tr('councillor_waForward', langMode)}
            </a>

            <button
              type="button"
              onClick={handleCopyLetter}
              className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] bg-white px-4 py-2 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
            >
              {copiedToClipboard ? (
                <Check className="h-3.5 w-3.5 text-[#188038]" aria-hidden="true" />
              ) : (
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
              )}
              <span>{tr('councillor_copyLetter', langMode)}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function CouncillorMailModal() {
  const {
    councillorModalTarget,
    closeCouncillorMailer,
    escalateToCouncillor,
    wards,
    reports,
    langMode,
  } = useCivic();
  const dialogRef = useRef(null);

  useEffect(() => {
    if (!councillorModalTarget) return undefined;
    const onKey = (e) => {
      if (e.key === 'Escape') {
        closeCouncillorMailer();
        return;
      }
      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = dialogRef.current.querySelectorAll(
          'button:not([disabled]), input:not([disabled]), textarea:not([disabled]), a[href]',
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
  }, [councillorModalTarget, closeCouncillorMailer]);

  if (!councillorModalTarget) return null;

  const liveReport = councillorModalTarget.reportId
    ? reports.find((r) => r.id === councillorModalTarget.reportId) || null
    : null;

  const matchedWard =
    wards.find(
      (w) =>
        w.wardNumber ===
          (liveReport?.wardNumber ?? councillorModalTarget.wardNumber) ||
        w.wardName === (liveReport?.ward ?? councillorModalTarget.wardName),
    ) || wards[0];

  const formKey = `${councillorModalTarget.openedAtMs}-${liveReport?.id || councillorModalTarget.id || matchedWard?.wardNumber}`;

  return createPortal(
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/35 p-4 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="councillor-mail-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeCouncillorMailer();
      }}
    >
      <CouncillorMailForm
        key={formKey}
        target={councillorModalTarget}
        ward={matchedWard}
        report={liveReport}
        onClose={closeCouncillorMailer}
        onEscalate={escalateToCouncillor}
        langMode={langMode}
        dialogRef={dialogRef}
      />
    </div>,
    document.body,
  );
}
