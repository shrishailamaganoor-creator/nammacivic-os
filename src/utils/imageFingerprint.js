import { createCivicPhotoUri } from '../data/bengaluruSeed';

/**
 * Compresses an uploaded image file to <= 960px JPEG on an offscreen canvas
 * and computes a deterministic 64-bit perceptual average hash (phash:...).
 */
export async function processFieldPhotoFile(file) {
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

  const maxDim = 960;
  const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
  const targetW = Math.max(1, Math.round((img.width || 640) * scale));
  const targetH = Math.max(1, Math.round((img.height || 480) * scale));

  const canvas = document.createElement('canvas');
  canvas.width = targetW;
  canvas.height = targetH;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(img, 0, 0, targetW, targetH);
  const compressedUrl = canvas.toDataURL('image/jpeg', 0.8);

  // Compute 8x8 grayscale average perceptual hash
  const hashCanvas = document.createElement('canvas');
  hashCanvas.width = 8;
  hashCanvas.height = 8;
  const hashCtx = hashCanvas.getContext('2d');
  hashCtx.drawImage(img, 0, 0, 8, 8);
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

  return {
    photoUrl: compressedUrl,
    imageHash: `phash:${hex}`,
    label: file.name,
  };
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

  const nonce = `${Date.now().toString(16)}${Math.floor(1000 + Math.random() * 8999).toString(16)}`;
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
      <text x="16" y="146" fill="#9CA3AF" font-size="8" font-family="monospace">${lat.toFixed(4)}, ${lng.toFixed(4)} · ${timestampLabel || 'LIVE'}</text>
      <text x="344" y="146" fill="#10B981" font-size="8" font-family="monospace" text-anchor="end">DPDP BLURRED</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

