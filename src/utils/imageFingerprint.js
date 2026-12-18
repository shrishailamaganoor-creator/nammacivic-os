import { createCivicPhotoUri } from '../data/bengaluruSeed';
import { formatCoordsDisplay } from './liveLocation';
import { getSafeDpr, safeRandomHex } from './mobileSafe';

export function formatIstDateTime(date = new Date()) {
  const validDate = date instanceof Date && !Number.isNaN(date.getTime()) ? date : new Date();
  try {
    const day = new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }).format(validDate);
    const time = new Intl.DateTimeFormat('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
      timeZone: 'Asia/Kolkata',
    }).format(validDate);
    return `${day}, ${time} IST`;
  } catch {
    const ist = new Date(validDate.getTime() + 330 * 60000);
    const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(ist.getUTCDate())} ${months[ist.getUTCMonth()]} ${ist.getUTCFullYear()}, ${pad(ist.getUTCHours())}:${pad(ist.getUTCMinutes())}:${pad(ist.getUTCSeconds())} IST`;
  }
}

export function generateEvidenceId(wardNumber) {
  const hex = safeRandomHex(4);
  return `EVD-${wardNumber || 'LIVE'}-${hex}`;
}

/**
 * Parses JPEG APP1 EXIF GPS coordinates (if present on a phone camera photo)
 * as a zero-dependency fallback when live browser geolocation is unavailable.
 */
export async function extractExifGpsFromFile(file) {
  if (!file || typeof file.slice !== 'function') return null;
  try {
    const buffer = await file.slice(0, 131072).arrayBuffer();
    const view = new DataView(buffer);
    if (view.byteLength < 12 || view.getUint16(0, false) !== 0xffd8) {
      return null;
    }

    let offset = 2;
    while (offset + 4 <= view.byteLength) {
      const marker = view.getUint16(offset, false);
      offset += 2;
      if (marker === 0xffe1) {
        const segLen = view.getUint16(offset, false);
        if (offset + 8 > view.byteLength) return null;
        const isExif =
          view.getUint32(offset + 2, false) === 0x45786966 &&
          view.getUint16(offset + 6, false) === 0x0000;
        if (isExif) {
          return parseTiffGpsFromView(
            view,
            offset + 8,
            Math.min(view.byteLength, offset + segLen),
          );
        }
        offset += segLen;
      } else if ((marker & 0xff00) !== 0xff00) {
        break;
      } else if (marker === 0xffda || marker === 0xffd9) {
        break;
      } else {
        const segLen = view.getUint16(offset, false);
        if (segLen < 2) break;
        offset += segLen;
      }
    }
  } catch {
    return null;
  }
  return null;
}

function parseTiffGpsFromView(view, tiffStart, maxEnd) {
  if (tiffStart + 8 > maxEnd) return null;
  const endianTag = view.getUint16(tiffStart, false);
  const little = endianTag === 0x4949;
  if (!little && endianTag !== 0x4d4d) return null;
  if (view.getUint16(tiffStart + 2, little) !== 0x002a) return null;

  const ifd0Offset = view.getUint32(tiffStart + 4, little);
  const ifd0Pos = tiffStart + ifd0Offset;
  if (ifd0Pos + 2 > maxEnd) return null;

  const entries = view.getUint16(ifd0Pos, little);
  let gpsIfdRel = null;
  for (let i = 0; i < entries; i += 1) {
    const entryPos = ifd0Pos + 2 + i * 12;
    if (entryPos + 12 > maxEnd) break;
    const tag = view.getUint16(entryPos, little);
    if (tag === 0x8825) {
      gpsIfdRel = view.getUint32(entryPos + 8, little);
      break;
    }
  }
  if (gpsIfdRel === null) return null;

  const gpsPos = tiffStart + gpsIfdRel;
  if (gpsPos + 2 > maxEnd) return null;
  const gpsCount = view.getUint16(gpsPos, little);

  let latRef = 'N';
  let lngRef = 'E';
  let latDms = null;
  let lngDms = null;

  const readRational = (pos) => {
    if (pos + 8 > maxEnd) return 0;
    const num = view.getUint32(pos, little);
    const den = view.getUint32(pos + 4, little);
    return den ? num / den : 0;
  };

  for (let i = 0; i < gpsCount; i += 1) {
    const entryPos = gpsPos + 2 + i * 12;
    if (entryPos + 12 > maxEnd) break;
    const tag = view.getUint16(entryPos, little);
    const valOffset = view.getUint32(entryPos + 8, little);

    if (tag === 0x0001) {
      const ch = String.fromCharCode(view.getUint8(entryPos + 8));
      if (ch === 'S' || ch === 'N') latRef = ch;
    } else if (tag === 0x0003) {
      const ch = String.fromCharCode(view.getUint8(entryPos + 8));
      if (ch === 'W' || ch === 'E') lngRef = ch;
    } else if (tag === 0x0002 || tag === 0x0004) {
      const arrPos = tiffStart + valOffset;
      if (arrPos + 24 <= maxEnd) {
        const d = readRational(arrPos);
        const m = readRational(arrPos + 8);
        const s = readRational(arrPos + 16);
        const dec = d + m / 60 + s / 3600;
        if (Number.isFinite(dec)) {
          if (tag === 0x0002) latDms = dec;
          else lngDms = dec;
        }
      }
    }
  }

  if (latDms === null || lngDms === null) return null;
  const lat = Number((latRef === 'S' ? -latDms : latDms).toFixed(6));
  const lng = Number((lngRef === 'W' ? -lngDms : lngDms).toFixed(6));
  if (Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) {
    return null;
  }
  return {
    ok: true,
    lat,
    lng,
    accuracyMeters: 25,
    source: 'CAMERA_EXIF',
    updatedAtMs: Date.now(),
  };
}

export function burnGeoWatermarkOnCanvas(
  ctx,
  width,
  height,
  {
    lat,
    lng,
    accuracyMeters,
    gpsSource,
    wardName,
    wardNumber,
    streetName,
    timestampStr,
    roleTag,
    evidenceId,
  },
) {
  const stripHeight = Math.max(82, Math.round(height * 0.22));
  const y0 = height - stripHeight;

  ctx.fillStyle = 'rgba(10, 10, 10, 0.84)';
  ctx.fillRect(0, y0, width, stripHeight);

  ctx.fillStyle = String(roleTag || '').includes('BBMP') ? '#10B981' : '#3B82F6';
  ctx.fillRect(0, y0, width, 3);

  const padX = Math.max(14, Math.round(width * 0.028));
  const titleSize = Math.max(12, Math.round(width * 0.023));
  const metaSize = Math.max(11, Math.round(width * 0.019));

  ctx.fillStyle = String(roleTag || '').includes('BBMP') ? '#6EE7B7' : '#93C5FD';
  ctx.font = `700 ${titleSize}px "JetBrains Mono", monospace`;
  ctx.fillText(roleTag || 'CITIZEN EVIDENCE CAPTURE', padX, y0 + Math.round(stripHeight * 0.27));

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `700 ${metaSize}px "JetBrains Mono", monospace`;
  const gpsAccuracyText =
    gpsSource === 'LIVE_GPS'
      ? `±${Math.round(accuracyMeters || 12)}m LIVE GPS`
      : gpsSource === 'CAMERA_EXIF'
        ? 'CAMERA EXIF GPS'
        : 'PIN GPS';
  ctx.fillText(
    `${formatCoordsDisplay(lat, lng, 5)} (${gpsAccuracyText})`,
    padX,
    y0 + Math.round(stripHeight * 0.56),
  );

  const brandText = 'NAMMACIVIC OS · LIVE GEO-PROOF';
  const brandFontSize = Math.max(10, metaSize - 1);
  ctx.font = `500 ${brandFontSize}px "JetBrains Mono", monospace`;
  const brandWidth = ctx.measureText(brandText).width;

  ctx.fillStyle = '#CBD5E1';
  ctx.font = `500 ${metaSize}px "JetBrains Mono", monospace`;
  const wardBadge =
    wardNumber && wardNumber !== 'LIVE'
      ? `${wardName} — W${wardNumber}`
      : wardName || 'Live GPS Location';
  let locationText = `${wardBadge} · ${String(streetName || '').trim()}`;
  const maxLocationWidth = Math.max(80, width - padX * 2 - brandWidth - 12);
  if (ctx.measureText(locationText).width > maxLocationWidth) {
    while (locationText.length > 4 && ctx.measureText(`${locationText}…`).width > maxLocationWidth) {
      locationText = locationText.slice(0, -1);
    }
    locationText = `${locationText.trimEnd()}…`;
  }
  ctx.fillText(locationText, padX, y0 + Math.round(stripHeight * 0.83));

  ctx.textAlign = 'right';
  ctx.fillStyle = '#FDE68A';
  ctx.font = `700 ${titleSize}px "JetBrains Mono", monospace`;
  ctx.fillText(evidenceId, width - padX, y0 + Math.round(stripHeight * 0.27));

  ctx.fillStyle = '#FFFFFF';
  ctx.font = `600 ${metaSize}px "JetBrains Mono", monospace`;
  ctx.fillText(timestampStr, width - padX, y0 + Math.round(stripHeight * 0.56));

  ctx.fillStyle = '#94A3B8';
  ctx.font = `500 ${brandFontSize}px "JetBrains Mono", monospace`;
  ctx.fillText(brandText, width - padX, y0 + Math.round(stripHeight * 0.83));
  ctx.textAlign = 'left';
}

export function createWatermarkedCaptureFromSource(
  source,
  {
    sourceWidth,
    sourceHeight,
    gpsSnapshot,
    wardName,
    wardNumber,
    streetName,
    roleTag = 'CITIZEN EVIDENCE CAPTURE',
    labelPrefix = 'camera',
    mirrorHorizontal = false,
  },
) {
  const sw = Math.max(1, Number(sourceWidth || source?.videoWidth || source?.width || 800));
  const sh = Math.max(1, Number(sourceHeight || source?.videoHeight || source?.height || 520));
  const _dprCap = getSafeDpr(1.5);
  const maxDim = Math.round(480 * (_dprCap >= 1 ? 1 : 1));
  const scale = Math.min(1, maxDim / Math.max(sw, sh));
  const outW = Math.max(240, Math.round(sw * scale));
  const outH = Math.max(180, Math.round(sh * scale));

  const safeLat = Number.isFinite(Number(gpsSnapshot?.lat)) ? Number(gpsSnapshot.lat) : 12.9716;
  const safeLng = Number.isFinite(Number(gpsSnapshot?.lng)) ? Number(gpsSnapshot.lng) : 77.6412;
  const safeAccuracy = gpsSnapshot?.accuracyMeters ?? null;
  const safeGpsSource = gpsSnapshot?.source || 'MAP_LOCKED';
  const safeWardName = wardName || 'Bengaluru';
  const safeStreetName = streetName || 'Pinned Location';

  const offscreen = document.createElement('canvas');
  offscreen.width = outW;
  offscreen.height = outH;
  const ctx = offscreen.getContext('2d');
  if (!ctx) {
    throw new Error('Canvas 2D context unavailable for photo capture');
  }

  let photoUrl;
  let imageHash;
  const captureDate = new Date();
  const timestampStr = formatIstDateTime(captureDate);
  const evidenceId = generateEvidenceId(wardNumber);

  try {
    if (mirrorHorizontal) {
      ctx.save();
      ctx.translate(outW, 0);
      ctx.scale(-1, 1);
      ctx.drawImage(source, 0, 0, outW, outH);
      ctx.restore();
    } else {
      ctx.drawImage(source, 0, 0, outW, outH);
    }

    burnGeoWatermarkOnCanvas(ctx, outW, outH, {
      lat: safeLat,
      lng: safeLng,
      accuracyMeters: safeAccuracy,
      gpsSource: safeGpsSource,
      wardName: safeWardName,
      wardNumber,
      streetName: safeStreetName,
      timestampStr,
      roleTag,
      evidenceId,
    });

    photoUrl = encodeCanvasJpegWithLimit(offscreen);
    imageHash = computeCanvasAverageHash(offscreen);
  } finally {
    offscreen.width = 0;
    offscreen.height = 0;
  }

  return {
    photoUrl,
    imageHash,
    evidenceId,
    timestampStr,
    capturedAtIso: captureDate.toISOString(),
    capturedAtMs: captureDate.getTime(),
    lat: safeLat,
    lng: safeLng,
    accuracyMeters: safeAccuracy,
    gpsSource: safeGpsSource,
    wardName: safeWardName,
    wardNumber,
    streetName: safeStreetName,
    label: `${evidenceId.toLowerCase()}_${labelPrefix}.jpg`,
  };
}

/**
 * Releases native ImageBitmap or temporary offscreen canvas allocations promptly
 * so 12MP-50MP mobile camera uploads keep browser memory well under 50MB.
 */
export function releaseLoadedImage(img) {
  try {
    if (img && typeof img.close === 'function') {
      img.close();
    }
    if (
      typeof HTMLCanvasElement !== 'undefined' &&
      img instanceof HTMLCanvasElement
    ) {
      img.width = 0;
      img.height = 0;
    }
    if (
      typeof HTMLImageElement !== 'undefined' &&
      img instanceof HTMLImageElement
    ) {
      img.src = '';
    }
  } catch {
    // Ignore cleanup errors
  }
}

function stepDownImageToCanvas(image, maxDim = 640) {
  const sw = Math.max(1, Number(image.naturalWidth || image.width || 640));
  const sh = Math.max(1, Number(image.naturalHeight || image.height || 480));
  if (Math.max(sw, sh) <= maxDim) {
    return image;
  }

  let curSource = image;
  let curW = sw;
  let curH = sh;
  let tempCanvas = null;

  try {
    // Halve iteratively for high-res images so GPU textures stay tiny
    while (Math.max(curW, curH) > maxDim * 2) {
      const halfW = Math.max(1, Math.round(curW / 2));
      const halfH = Math.max(1, Math.round(curH / 2));
      const next = document.createElement('canvas');
      next.width = halfW;
      next.height = halfH;
      const nCtx = next.getContext('2d');
      if (!nCtx) {
        next.width = 0;
        next.height = 0;
        break;
      }
      nCtx.drawImage(curSource, 0, 0, halfW, halfH);
      if (tempCanvas) {
        tempCanvas.width = 0;
        tempCanvas.height = 0;
      }
      tempCanvas = next;
      curSource = next;
      curW = halfW;
      curH = halfH;
    }

    const scale = Math.min(1, maxDim / Math.max(curW, curH));
    const finalCanvas = document.createElement('canvas');
    finalCanvas.width = Math.max(1, Math.round(curW * scale));
    finalCanvas.height = Math.max(1, Math.round(curH * scale));
    const fCtx = finalCanvas.getContext('2d');
    if (fCtx) {
      fCtx.drawImage(curSource, 0, 0, finalCanvas.width, finalCanvas.height);
      return finalCanvas;
    }
    finalCanvas.width = 0;
    finalCanvas.height = 0;
    return curSource;
  } finally {
    if (tempCanvas && tempCanvas !== curSource) {
      tempCanvas.width = 0;
      tempCanvas.height = 0;
    }
  }
}

/**
 * Loads a File and immediately downscales to <= 640px via native createImageBitmap
 * (`resizeWidth: 640`) or step-down canvas resizing, revoking object URLs immediately
 * so 12MP-50MP mobile camera files do not trigger OOM crashes.
 */
export async function loadImageFromFile(file) {
  if (!file) throw new Error('No image file provided');

  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file, {
        resizeWidth: 640,
        resizeQuality: 'medium',
      });
      if (bitmap && bitmap.width > 0 && bitmap.height > 0) {
        return bitmap;
      }
      bitmap?.close?.();
    } catch {
      // Fallback for browsers without resizeWidth option or non-raster formats
    }
  }

  if (typeof URL !== 'undefined' && typeof URL.createObjectURL === 'function') {
    const objectUrl = URL.createObjectURL(file);
    try {
      const img = await new Promise((resolve, reject) => {
        const image = new Image();
        image.onload = () => {
          try { URL.revokeObjectURL(objectUrl); } catch {}
          resolve(image);
        };
        image.onerror = () => {
          try { URL.revokeObjectURL(objectUrl); } catch {}
          reject(new Error('Invalid image format'));
        };
        image.src = objectUrl;
      });
      const scaled = stepDownImageToCanvas(img, 640);
      if (scaled !== img) {
        try { img.src = ''; } catch {}
      }
      return scaled;
    } catch {
      try { URL.revokeObjectURL(objectUrl); } catch {}
    }
  }

  if (Number(file.size || 0) > 12 * 1024 * 1024) {
    throw new Error('Image exceeds 12MB mobile memory limit — use camera shutter or a smaller photo');
  }

  const dataUrl = await new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Invalid image format'));
    image.src = dataUrl;
  });
  const scaled = stepDownImageToCanvas(img, 640);
  if (scaled !== img) {
    try { img.src = ''; } catch {}
  }
  return scaled;
}

export function encodeCanvasJpegWithLimit(canvas, maxLength = 75000) {
  let workingCanvas = canvas;
  const maxDim = 480;
  if (Math.max(workingCanvas.width, workingCanvas.height) > maxDim) {
    const scale = maxDim / Math.max(workingCanvas.width, workingCanvas.height);
    const resized = document.createElement('canvas');
    resized.width = Math.max(1, Math.round(workingCanvas.width * scale));
    resized.height = Math.max(1, Math.round(workingCanvas.height * scale));
    const resizedCtx = resized.getContext('2d');
    if (resizedCtx) {
      resizedCtx.drawImage(
        workingCanvas,
        0,
        0,
        resized.width,
        resized.height,
      );
      workingCanvas = resized;
    } else {
      resized.width = 0;
      resized.height = 0;
    }
  }

  const encodeWithSteppedQuality = (targetCanvas) => {
    const qualities = [0.55, 0.45, 0.35];
    let url = '';
    for (const q of qualities) {
      url = targetCanvas.toDataURL('image/jpeg', q);
      if (url.length <= maxLength) return url;
    }
    return url;
  };

  let dataUrl = encodeWithSteppedQuality(workingCanvas);

  // If still above maxLength, downscale dimensions until safely under limit
  let shrinkPasses = 0;
  while (dataUrl.length > maxLength && shrinkPasses < 8) {
    shrinkPasses += 1;
    const nextW = Math.max(160, Math.round(workingCanvas.width * 0.75));
    const nextH = Math.max(120, Math.round(workingCanvas.height * 0.75));
    const scaled = document.createElement('canvas');
    scaled.width = nextW;
    scaled.height = nextH;
    const scaledCtx = scaled.getContext('2d');
    if (!scaledCtx) {
      scaled.width = 0;
      scaled.height = 0;
      break;
    }
    scaledCtx.drawImage(workingCanvas, 0, 0, nextW, nextH);
    if (workingCanvas !== canvas) {
      workingCanvas.width = 0;
      workingCanvas.height = 0;
    }
    workingCanvas = scaled;
    dataUrl = encodeWithSteppedQuality(workingCanvas);
  }

  if (workingCanvas !== canvas) {
    workingCanvas.width = 0;
    workingCanvas.height = 0;
  }

  return dataUrl;
}

export function computeCanvasAverageHash(source) {
  const hashCanvas = document.createElement('canvas');
  hashCanvas.width = 8;
  hashCanvas.height = 8;
  const hashCtx = hashCanvas.getContext('2d');
  if (!hashCtx) {
    hashCanvas.width = 0;
    hashCanvas.height = 0;
    return 'phash:0000000000000000';
  }
  try {
    hashCtx.drawImage(source, 0, 0, 8, 8);
    const pixels = hashCtx.getImageData(0, 0, 8, 8).data;

    const luminances = [];
    let sum = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      const lum = 0.299 * pixels[i] + 0.587 * pixels[i + 1] + 0.114 * pixels[i + 2];
      luminances.push(lum);
      sum += lum;
    }
    const avg = sum / luminances.length;

    let hex = '';
    for (let i = 0; i < 64; i += 4) {
      let nibble = 0;
      for (let bit = 0; bit < 4; bit++) {
        if (luminances[i + bit] >= avg) {
          nibble |= 1 << (3 - bit);
        }
      }
      hex += nibble.toString(16);
    }

    return `phash:${hex}`;
  } finally {
    hashCanvas.width = 0;
    hashCanvas.height = 0;
  }
}

export async function processFieldPhotoFile(file) {
  const img = await loadImageFromFile(file);

  const maxDim = 480;
  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const targetW = Math.max(1, Math.round((img.width || 480) * scale));
  const targetH = Math.max(1, Math.round((img.height || 360) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    canvas.width = 0;
    canvas.height = 0;
    releaseLoadedImage(img);
    throw new Error('Canvas 2D context unavailable');
  }
  try {
    ctx.drawImage(img, 0, 0, targetW, targetH);
    const compressedUrl = encodeCanvasJpegWithLimit(canvas);
    const imageHash = computeCanvasAverageHash(canvas);

    return {
      photoUrl: compressedUrl,
      imageHash,
      label: file.name || 'field_photo.jpg',
    };
  } finally {
    releaseLoadedImage(img);
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function createSampleFieldPhoto({
  mode,
  streetName,
  ward,
  wardNumber,
  category,
  existingHash,
}) {
  if (mode === 'RECYCLED') {
    return {
      photoUrl: createCivicPhotoUri({
        mode: 'BLACKSPOT',
        title: 'RECYCLED STOCK UPLOAD',
        ward: `WARD ${wardNumber} · ${ward.toUpperCase()}`,
        subtitle: 'DETECTED EXISTING PERCEPTUAL SIGNATURE',
        stamp: `HASH MATCH · ${existingHash}`,
        accent: '#EF4444',
      }),
      imageHash: existingHash,
      label: 'recycled_whatsapp_fwd.jpg',
    };
  }

  const nonce = `${Date.now().toString(16)}${safeRandomHex(4).toLowerCase()}`;
  const paddedHex = nonce.slice(-16).padStart(16, 'a');
  const svgMode =
    category === 'CD_DEBRIS'
      ? 'DEBRIS'
      : category === 'DUG_ROAD'
        ? 'ROAD'
        : category === 'ILLEGAL_FEE'
          ? 'FEE'
          : 'BLACKSPOT';
  const accent =
    category === 'GARBAGE_BLACKSPOT' ? '#EF4444' : '#F59E0B';

  return {
    photoUrl: createCivicPhotoUri({
      mode: svgMode,
      title: streetName || 'Live Field Capture',
      ward: `WARD ${wardNumber} · ${ward.toUpperCase()}`,
      subtitle: 'LIVE CAMERA CAPTURE · GEO-TAGGED',
      stamp: `CAM-LIVE · HASH ${paddedHex.slice(0, 8)}`,
      accent,
    }),
    imageHash: `phash:${paddedHex}`,
    label: `field_${category.toLowerCase()}_${paddedHex.slice(0, 4)}.jpg`,
  };
}

/**
 * Generates a low-bandwidth edge-blurred dashcam snapshot SVG with DPDP privacy boxes.
 */
export function createDashcamSnapshotUri({
  vehicleId,
  flag,
  lat,
  lng,
  timestampLabel,
}) {
  const isClear = flag === 'CLEAR';
  const isOverflow = flag === 'OVERFLOW_DETECTED';
  const accent = isClear ? '#10B981' : isOverflow ? '#EF4444' : '#F59E0B';
  const detectionLabel = isClear
    ? 'CLEAR CURBSIDE'
    : isOverflow
      ? 'OVERFLOW BLACKSPOT'
      : 'C&amp;D RUBBLE DETECTED';

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="360" height="160" viewBox="0 0 360 160">
      <rect width="360" height="160" fill="#090D16" />
      <rect x="8" y="8" width="344" height="144" rx="6" fill="#111827" stroke="#1F2937" />
      <polygon points="30,136 125,84 235,84 330,136" fill="#0B1120" stroke="#1F2937" />
      <line x1="180" y1="86" x2="180" y2="136" stroke="#374151" stroke-dasharray="6 5" />
      <!-- DPDP Edge Privacy Blur Boxes (Pedestrian Face + Parked Plate) -->
      <rect x="58" y="58" width="26" height="32" rx="3" fill="#334155" opacity="0.85" stroke="#10B981" stroke-dasharray="3 2" />
      <text x="71" y="77" fill="#A7F3D0" font-size="7" font-family="monospace" text-anchor="middle">BLUR</text>
      <rect x="266" y="96" width="36" height="14" rx="2" fill="#334155" opacity="0.9" stroke="#10B981" stroke-dasharray="3 2" />
      <text x="284" y="106" fill="#A7F3D0" font-size="7" font-family="monospace" text-anchor="middle">PLATE</text>
      ${
        isClear
          ? `<circle cx="180" cy="108" r="14" fill="#10B981" fill-opacity="0.16" stroke="#10B981" />
             <path d="M174 108 L178 112 L187 103" fill="none" stroke="#10B981" stroke-width="2" />`
          : `<rect x="138" y="90" width="84" height="36" rx="4" fill="${accent}" fill-opacity="0.16" stroke="${accent}" stroke-width="1.5" />
             <text x="180" y="111" fill="${accent}" font-size="8" font-weight="700" font-family="monospace" text-anchor="middle">${detectionLabel}</text>`
      }
      <text x="16" y="24" fill="#F3F4F6" font-size="9" font-weight="700" font-family="monospace">${vehicleId} · 360° EDGE CAM</text>
      <text x="344" y="24" fill="${accent}" font-size="8" font-weight="700" font-family="monospace" text-anchor="end">${flag}</text>
      <text x="16" y="146" fill="#9CA3AF" font-size="8" font-family="monospace">${Number(lat || 12.9716).toFixed(4)}, ${Number(lng || 77.6412).toFixed(4)} · ${timestampLabel || 'LIVE'}</text>
      <text x="344" y="146" fill="#10B981" font-size="8" font-family="monospace" text-anchor="end">DPDP BLURRED</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

