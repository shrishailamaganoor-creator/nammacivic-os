const KANNADA_WARD_MAP = {
  Mahadevapura: 'ಮಹದೇವಪುರ',
  'KR Pura': 'ಕೆ.ಆರ್. ಪುರ',
  Jayanagar: 'ಜಯನಗರ',
  Indiranagar: 'ಇಂದಿರಾನಗರ',
};

const KANNADA_CATEGORY_MAP = {
  GARBAGE_BLACKSPOT: 'Garbage Blackspot / ಕಸದ ಬ್ಲ್ಯಾಕ್‌ಸ್ಪಾಟ್',
  CD_DEBRIS: 'C&D / Drain Blockage / ಚರಂಡಿ ಮತ್ತು ಕಟ್ಟಡ ತ್ಯಾಜ್ಯ',
  DUG_ROAD: 'Repeat Road Digging / ರಸ್ತೆ ಅಗೆತ',
  ILLEGAL_FEE: 'Sealed Fee Evidence Packet / ಶುಲ್ಕ ದೂರು ಪ್ಯಾಕೆಟ್',
};

export function buildBilingualWhatsAppText(report) {
  if (!report) return '';
  const wardKn = KANNADA_WARD_MAP[report.ward] || report.ward;
  const catBilingual =
    KANNADA_CATEGORY_MAP[report.category] || report.category;
  const latStr = Number(report.lat || 12.9716).toFixed(5);
  const lngStr = Number(report.lng || 77.6412).toFixed(5);
  const statusLine =
    report.syncStatus === 'QUEUED_OFFLINE'
      ? 'Queued Offline — Will Auto-Sync / ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ'
      : report.sealedEvidence && (report.upvotes || 1) < 2
        ? 'Sealed Evidence Packet (Opens at 2 Ward Signals)'
        : `${report.status || 'OPEN'} · SLA ${report.slaHoursRemaining ?? 24}h`;

  const portalUrl = `https://shrishailamaganoor-creator.github.io/nammacivic-os/?ticket=${encodeURIComponent(
    report.id || 'LIVE',
  )}`;

  return [
    '*NammaCivic OS · ನಮ್ಮ ಸಿವಿಕ್ ವರದಿ (Civic Evidence Card)*',
    `Ticket / ಟಿಕೆಟ್: #${report.id}`,
    `Ward / ವಾರ್ಡ್: Ward ${report.wardNumber} · ${report.ward} (${wardKn})`,
    `Issue / ಸಮಸ್ಯೆ: ${catBilingual}`,
    `Location / ಸ್ಥಳ: ${report.streetName}${
      report.binId ? ` [QR: ${report.binId}]` : ''
    }`,
    `GPS: ${latStr}, ${lngStr}`,
    `Maps Pin: https://maps.google.com/?q=${latStr},${lngStr}`,
    `Status / ಸ್ಥಿತಿ: ${statusLine}`,
    `Audit / ತಪಾಸಣೆ: ${portalUrl}`,
  ].join('\n');
}

export async function shareBilingualWhatsAppCard(report) {
  const text = buildBilingualWhatsAppText(report);
  const url = `https://shrishailamaganoor-creator.github.io/nammacivic-os/?ticket=${encodeURIComponent(
    report?.id || 'LIVE',
  )}`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      await navigator.share({
        title: `NammaCivic Evidence · #${report.id}`,
        text,
        url,
      });
      return { method: 'WEB_SHARE', text };
    } catch {
      // User dismissed native share or unsupported; fall back to clipboard
    }
  }

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return { method: 'CLIPBOARD', text };
    } catch {
      // Clipboard blocked
    }
  }

  return { method: 'PREVIEW', text };
}
