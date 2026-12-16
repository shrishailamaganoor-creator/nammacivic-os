import { formatCoordsDisplay } from './liveLocation';

const KANNADA_WARD_MAP = {
  Mahadevapura: 'ಮಹದೇವಪುರ',
  'KR Pura': 'ಕೆ.ಆರ್. ಪುರ',
  Jayanagar: 'ಜಯನಗರ',
  Indiranagar: 'ಇಂದಿರಾನಗರ',
};

const KANNADA_CATEGORY_MAP = {
  BLACKSPOT: 'Garbage Blackspot / ಕಸದ ಬ್ಲ್ಯಾಕ್‌ಸ್ಪಾಟ್',
  GARBAGE_BLACKSPOT: 'Garbage Blackspot / ಕಸದ ಬ್ಲ್ಯಾಕ್‌ಸ್ಪಾಟ್',
  OVERFLOWING_BIN: 'Overflowing Bin / ತುಂಬಿ ಹರಿಯುವ ಕಸದ ತೊಟ್ಟಿ',
  CONSTRUCTION_DEBRIS: 'Construction Debris / ಕಟ್ಟಡ ತ್ಯಾಜ್ಯ',
  CD_DEBRIS: 'C&D / Drain Blockage / ಚರಂಡಿ ಮತ್ತು ಕಟ್ಟಡ ತ್ಯಾಜ್ಯ',
  DUG_ROAD: 'Repeat Road Digging / ರಸ್ತೆ ಅಗೆತ',
  ILLEGAL_FEE: 'Sealed Fee Evidence Packet / ಶುಲ್ಕ ದೂರು ಪ್ಯಾಕೆಟ್',
};

export function buildBilingualWhatsAppText(report, options = {}) {
  if (!report) return '';
  const wardKn = KANNADA_WARD_MAP[report.ward] || report.ward;
  const catBilingual =
    KANNADA_CATEGORY_MAP[report.category] || report.category;
  const latNum = Number(report.lat ?? 12.9716);
  const lngNum = Number(report.lng ?? 77.6412);
  const latStr = latNum.toFixed(5);
  const lngStr = lngNum.toFixed(5);
  const coordsLabel = formatCoordsDisplay(latNum, lngNum, 5);

  const statusLine =
    report.status === 'RESOLVED' || report.status === 'VERIFIED_CLEAN'
      ? 'RESOLVED CLEAN ✅ / ಸ್ವಚ್ಛತೆ ದೃಢೀಕರಿಸಲಾಗಿದೆ'
      : report.syncStatus === 'QUEUED_OFFLINE'
        ? 'Queued Offline — Will Auto-Sync / ಆಫ್‌ಲೈನ್‌ನಲ್ಲಿ ಉಳಿಸಲಾಗಿದೆ'
        : report.sealedEvidence && (report.upvotes || 1) < 2
          ? 'OPEN · Sealed Evidence Packet (Opens at 2 Ward Signals)'
          : `OPEN · SLA ${report.slaHoursRemaining ?? 24}h`;

  const shieldActive = Boolean(
    options.penaltyShieldActive ?? report.penaltyShieldActive,
  );
  const portalUrl = `https://shrishailamaganoor-creator.github.io/nammacivic-os/?ticket=${encodeURIComponent(
    report.id || 'LIVE',
  )}`;

  const lines = [
    '🚨 NAMMACIVIC OS | WARD CIVIC EVIDENCE LOG',
    'ನಮ್ಮ ಸಿವಿಕ್ ವಾರ್ಡ್ ಸಾಕ್ಷ್ಯ ವರದಿ',
    `Ticket / ಟಿಕೆಟ್: #${report.id}`,
    `Issue / ಸಮಸ್ಯೆ: ${catBilingual}`,
    `Street & Ward / ಸ್ಥಳ: ${report.streetName}${
      report.binId ? ` [QR: ${report.binId}]` : ''
    } · ${
      report.wardNumber && report.wardNumber !== 'LIVE'
        ? `Ward ${report.wardNumber} (${report.ward} / ${wardKn})`
        : `${report.ward} (${wardKn})`
    }`,
    `Status / ಸ್ಥಿತಿ: ${statusLine}`,
  ];

  if (shieldActive) {
    lines.push(
      'Penalty Shield / ದಂಡ ರಕ್ಷಣೆ: ACTIVE · Evidence Logged — Exempt Under Missed-Route Proof',
    );
  }

  const gpsLine =
    report.gpsSource === 'LIVE_GPS'
      ? `Live GPS / ಲೈವ್ ಸ್ಥಳ: ${coordsLabel} (±${Math.round(report.accuracyMeters || 12)}m)`
      : report.gpsSource === 'CAMERA_EXIF'
        ? `Camera GPS / ಕ್ಯಾಮೆರಾ ಸ್ಥಳ: ${coordsLabel}`
        : `Coordinates / ನಿರ್ದೇಶಾಂಕಗಳು: ${coordsLabel}`;

  lines.push(
    gpsLine,
    `Google Maps Pin / ನಕ್ಷೆ: https://maps.google.com/?q=${latStr},${lngStr}`,
    `👉 Neighbors / RWA: Corroborate (+1 Upvote) or audit the Ward Scorecard | ನೆರೆಹೊರೆಯವರು +1 ಬೆಂಬಲಿಸಿ ಅಥವಾ ವಾರ್ಡ್ ಸ್ಕೋರ್‌ಕಾರ್ಡ್ ಪರಿಶೀಲಿಸಿ: ${portalUrl}`,
  );

  return lines.join('\n');
}

function dataUrlToImageFile(dataUrl, filename) {
  if (!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image/')) {
    return null;
  }
  const match = dataUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
  if (!match) return null;
  try {
    const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1];
    const binStr = atob(match[2]);
    const bytes = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i += 1) {
      bytes[i] = binStr.charCodeAt(i);
    }
    return new File([bytes], filename, { type: mime });
  } catch {
    return null;
  }
}

export function buildWhatsAppShareHref(report, options = {}) {
  const text = buildBilingualWhatsAppText(report, options);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export function buildWhatsAppBotReportHref({
  ward,
  wardNumber,
  categoryLabel,
  lat,
  lng,
}) {
  const latStr = Number(lat || 12.9716).toFixed(4);
  const lngStr = Number(lng || 77.6412).toFixed(4);
  const payload = `REPORT | Ward: ${ward} (Ward ${wardNumber}) | Issue: ${categoryLabel} | GPS: ${latStr}, ${lngStr}`;
  return `https://wa.me/919999999999?text=${encodeURIComponent(payload)}`;
}

export function buildCouncillorWhatsAppHref({
  wardNum,
  wardName,
  subject,
  letterBody,
}) {
  const text = [
    `🚨 *NAMMACIVIC OS | WARD ${wardNum} (${wardName}) COMMITTEE NOTICE*`,
    `*${subject}*`,
    '',
    letterBody,
  ].join('\n');
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

export async function copyTextToClipboard(text) {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      return false;
    }
  }
  return false;
}

export async function shareBilingualWhatsAppCard(report, options = {}) {
  const text = buildBilingualWhatsAppText(report, options);
  const whatsappHref = buildWhatsAppShareHref(report, options);
  const url = `https://shrishailamaganoor-creator.github.io/nammacivic-os/?ticket=${encodeURIComponent(
    report?.id || 'LIVE',
  )}`;

  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const photoFile = dataUrlToImageFile(
      report?.beforePhoto,
      `nammacivic-${report?.id || 'evidence'}.jpg`,
    );

    if (photoFile && navigator.canShare?.({ files: [photoFile] })) {
      try {
        await navigator.share({
          files: [photoFile],
          title: `NammaCivic Evidence · #${report?.id || 'LIVE'}`,
          text,
          url,
        });
        return { method: 'WEB_SHARE_MEDIA', text, whatsappHref };
      } catch (err) {
        if (err?.name === 'AbortError') {
          return { method: 'CANCELLED', text, whatsappHref };
        }
      }
    }

    try {
      await navigator.share({
        title: `NammaCivic Evidence · #${report?.id || 'LIVE'}`,
        text,
        url,
      });
      return { method: 'WEB_SHARE', text, whatsappHref };
    } catch (err) {
      if (err?.name === 'AbortError') {
        return { method: 'CANCELLED', text, whatsappHref };
      }
      // Unsupported or blocked; fall back to clipboard / WhatsApp
    }
  }

  const copied = await copyTextToClipboard(text);
  if (copied) {
    return { method: 'CLIPBOARD', text, whatsappHref };
  }

  return { method: 'PREVIEW', text, whatsappHref };
}
