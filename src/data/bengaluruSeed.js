// Geographic reference metadata + on-demand sample field dataset loader (never auto-loaded)

function escapeSvgText(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;');
}

function buildCivicSvgDataUri({
  mode,
  title,
  ward,
  stamp,
  accent,
  subtitle,
}) {
  const safeTitle = escapeSvgText(title);
  const safeWard = escapeSvgText(ward);
  const safeSubtitle = escapeSvgText(subtitle);
  const safeStamp = escapeSvgText(stamp);
  const isClean = mode === 'CLEAN';
  const isRoad = mode === 'ROAD';
  const isReceipt = mode === 'FEE';
  const isDebris = mode === 'DEBRIS';
  const isPothole = mode === 'POTHOLE';
  const isDrain = mode === 'DRAIN';
  const isStreetlight = mode === 'STREETLIGHT';

  let sceneMarkup = '';

  if (isClean) {
    sceneMarkup = `
      <rect x="24" y="138" width="432" height="72" rx="6" fill="#E5E7EB" stroke="#D1D5DB" />
      <line x1="24" y1="158" x2="456" y2="158" stroke="#059669" stroke-width="2" stroke-dasharray="12 8" opacity="0.8" />
      <circle cx="385" cy="112" r="24" fill="#ECFDF5" stroke="#059669" stroke-width="2" />
      <path d="M374 112 L382 120 L398 104" fill="none" stroke="#059669" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
      <text x="240" y="186" fill="#065F46" font-size="11" font-weight="700" font-family="monospace" text-anchor="middle">CURBSIDE CLEARED · GEO-PROOF</text>
    `;
  } else if (isPothole) {
    sceneMarkup = `
      <rect x="24" y="128" width="432" height="82" rx="6" fill="#374151" stroke="#4B5563" />
      <ellipse cx="240" cy="166" rx="110" ry="26" fill="#1E3A8A" stroke="#60A5FA" stroke-width="2" stroke-dasharray="6 4" />
      <text x="240" y="102" fill="#DC2626" font-size="11" font-weight="700" font-family="monospace" text-anchor="middle">WATERLOGGED POTHOLE CRATER</text>
    `;
  } else if (isDrain) {
    sceneMarkup = `
      <rect x="24" y="138" width="432" height="72" rx="6" fill="#E5E7EB" stroke="#D1D5DB" />
      <rect x="135" y="116" width="210" height="44" rx="6" fill="#1E293B" stroke="#0284C7" stroke-width="2" />
      <text x="240" y="102" fill="#0369A1" font-size="11" font-weight="700" font-family="monospace" text-anchor="middle">BLOCKED STORM DRAIN</text>
    `;
  } else if (isStreetlight) {
    sceneMarkup = `
      <rect x="24" y="88" width="432" height="122" rx="6" fill="#0F172A" stroke="#1E293B" />
      <text x="240" y="155" fill="#FDE68A" font-size="11" font-weight="700" font-family="monospace" text-anchor="middle">DARK CORRIDOR · LED FAULT</text>
    `;
  } else if (isRoad) {
    sceneMarkup = `
      <rect x="24" y="138" width="432" height="72" rx="6" fill="#E5E7EB" stroke="#D1D5DB" />
      <rect x="165" y="156" width="120" height="22" rx="4" fill="#FCA5A5" opacity="0.85" />
      <text x="240" y="102" fill="#DC2626" font-size="11" font-weight="700" font-family="monospace" text-anchor="middle">UTILITY TRENCH CUT</text>
    `;
  } else if (isReceipt) {
    sceneMarkup = `
      <rect x="118" y="64" width="244" height="142" rx="8" fill="#FFFFFF" stroke="#D97706" stroke-width="1.5" />
      <text x="240" y="135" fill="#D97706" font-size="11" font-weight="700" font-family="monospace" text-anchor="middle">SEALED FEE EVIDENCE</text>
    `;
  } else if (isDebris) {
    sceneMarkup = `
      <rect x="24" y="142" width="432" height="68" rx="6" fill="#E5E7EB" stroke="#D1D5DB" />
      <polygon points="95,168 148,116 205,124 252,158 292,130 345,172" fill="#FDE68A" stroke="#D97706" stroke-width="1.5" />
      <text x="240" y="192" fill="#B45309" font-size="11" font-weight="700" font-family="monospace" text-anchor="middle">CONSTRUCTION DEBRIS DUMP</text>
    `;
  } else {
    sceneMarkup = `
      <rect x="24" y="142" width="432" height="68" rx="6" fill="#E5E7EB" stroke="#D1D5DB" />
      <path d="M90 170 Q135 102 185 135 Q232 95 278 134 Q326 112 372 170 Z" fill="#FEE2E2" stroke="#DC2626" stroke-width="2" />
      <text x="240" y="192" fill="#991B1B" font-size="11" font-weight="700" font-family="monospace" text-anchor="middle">CURBSIDE BLACKSPOT · MIXED WASTE</text>
    `;
  }

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="480" height="240" viewBox="0 0 480 240">
      <rect width="480" height="240" fill="#F7F7F5" />
      <rect x="12" y="12" width="456" height="216" rx="10" fill="#FFFFFF" stroke="#E4E4E7" />
      <rect x="24" y="24" width="12" height="12" rx="3" fill="${accent}" />
      <text x="44" y="34" fill="#0A0A0A" font-size="12" font-weight="700" font-family="sans-serif">${safeTitle}</text>
      <text x="456" y="34" fill="${accent}" font-size="10" font-weight="700" font-family="monospace" text-anchor="end">${safeWard}</text>
      <text x="24" y="52" fill="#52525B" font-size="10" font-family="monospace">${safeSubtitle}</text>
      ${sceneMarkup}
      <text x="24" y="220" fill="#52525B" font-size="9" font-family="monospace">${safeStamp}</text>
    </svg>
  `.trim();

  return `data:image/svg+xml;charset=UTF-8,${encodeURIComponent(svg)}`;
}

export function createCivicPhotoUri(config) {
  return buildCivicSvgDataUri(config);
}

/**
 * Static Bengaluru ward geography directory (coordinates, ward numbers, statutory fee caps, nodal emails).
 * Does NOT hold incident telemetry or fake metrics.
 */
export const BENGALURU_WARDS_GEO = [
  {
    wardNumber: 82,
    wardName: 'Mahadevapura',
    zone: 'Mahadevapura Zone',
    councillorName: 'Ward 82 Corporator Office',
    councillorEmail: 'corporator.ward82@bbmp.gov.in',
    bbmpNodalEmail: 'aee.mahadevapura@bbmp.gov.in',
    wardOfficePhone: '+91 80 2851 0082',
    statutoryMonthlyFeeInr: 80,
    center: [12.9856, 77.7289],
  },
  {
    wardNumber: 153,
    wardName: 'Jayanagar 4th Block',
    zone: 'South Zone',
    councillorName: 'Ward 153 Corporator Office',
    councillorEmail: 'corporator.ward153@bbmp.gov.in',
    bbmpNodalEmail: 'aee.jayanagar@bbmp.gov.in',
    wardOfficePhone: '+91 80 2663 0153',
    statutoryMonthlyFeeInr: 60,
    center: [12.9279, 77.5838],
  },
  {
    wardNumber: 162,
    wardName: 'Banashankari',
    zone: 'South Zone',
    councillorName: 'Ward 162 Corporator Office',
    councillorEmail: 'corporator.ward162@bbmp.gov.in',
    bbmpNodalEmail: 'aee.banashankari@bbmp.gov.in',
    wardOfficePhone: '+91 80 2671 0162',
    statutoryMonthlyFeeInr: 60,
    center: [12.9255, 77.5468],
  },
  {
    wardNumber: 176,
    wardName: 'BTM Layout',
    zone: 'Bommanahalli Zone',
    councillorName: 'Ward 176 Corporator Office',
    councillorEmail: 'corporator.ward176@bbmp.gov.in',
    bbmpNodalEmail: 'aee.btmlayout@bbmp.gov.in',
    wardOfficePhone: '+91 80 2668 0176',
    statutoryMonthlyFeeInr: 70,
    center: [12.9166, 77.6101],
  },
  {
    wardNumber: 151,
    wardName: 'Koramangala',
    zone: 'South Zone',
    councillorName: 'Ward 151 Corporator Office',
    councillorEmail: 'corporator.ward151@bbmp.gov.in',
    bbmpNodalEmail: 'aee.koramangala@bbmp.gov.in',
    wardOfficePhone: '+91 80 2553 0151',
    statutoryMonthlyFeeInr: 80,
    center: [12.9352, 77.6245],
  },
  {
    wardNumber: 197,
    wardName: 'Kanakapura Road',
    zone: 'South Zone',
    councillorName: 'Ward 197 Corporator Office',
    councillorEmail: 'corporator.ward197@bbmp.gov.in',
    bbmpNodalEmail: 'aee.kanakapurard@bbmp.gov.in',
    wardOfficePhone: '+91 80 2632 0197',
    statutoryMonthlyFeeInr: 60,
    center: [12.8897, 77.5512],
  },
  {
    wardNumber: 52,
    wardName: 'KR Pura',
    zone: 'Mahadevapura Zone',
    councillorName: 'Ward 52 Corporator Office',
    councillorEmail: 'corporator.ward52@bbmp.gov.in',
    bbmpNodalEmail: 'aee.krpura@bbmp.gov.in',
    wardOfficePhone: '+91 80 2561 0052',
    statutoryMonthlyFeeInr: 75,
    center: [13.0012, 77.6954],
  },
  {
    wardNumber: 80,
    wardName: 'Indiranagar',
    zone: 'East Zone',
    councillorName: 'Ward 80 Corporator Office',
    councillorEmail: 'corporator.ward80@bbmp.gov.in',
    bbmpNodalEmail: 'aee.indiranagar@bbmp.gov.in',
    wardOfficePhone: '+91 80 2525 0080',
    statutoryMonthlyFeeInr: 100,
    center: [12.9762, 77.6408],
  },
];

export const STREET_PRESETS = [
  {
    id: 'mahadevapura-itpl',
    label: 'Mahadevapura — ITPL Main Rd Junction',
    ward: 'Mahadevapura',
    wardNumber: 82,
    streetName: 'ITPL Main Rd Junction, Mahadevapura',
    lat: 12.9856,
    lng: 77.7289,
    residentialFeeInr: 60,
    commercialFeeInr: 100,
  },
  {
    id: 'jayanagar-4th',
    label: 'Jayanagar 4th Block — 11th Main Rd',
    ward: 'Jayanagar 4th Block',
    wardNumber: 153,
    streetName: '11th Main Rd, Jayanagar 4th Block',
    lat: 12.9279,
    lng: 77.5838,
    residentialFeeInr: 60,
    commercialFeeInr: 100,
  },
  {
    id: 'koramangala-80ft',
    label: 'Koramangala — 80 Feet Rd Sony World Junction',
    ward: 'Koramangala',
    wardNumber: 151,
    streetName: '80 Feet Rd Sony World Junction, Koramangala',
    lat: 12.9352,
    lng: 77.6245,
    residentialFeeInr: 80,
    commercialFeeInr: 120,
  },
  {
    id: 'btm-16th-main',
    label: 'BTM Layout — 16th Main Udupi Garden Corner',
    ward: 'BTM Layout',
    wardNumber: 176,
    streetName: '16th Main Udupi Garden Corner, BTM Layout',
    lat: 12.9166,
    lng: 77.6101,
    residentialFeeInr: 70,
    commercialFeeInr: 110,
  },
  {
    id: 'banashankari-80ft',
    label: 'Banashankari — 80 Feet Rd Bus Stand',
    ward: 'Banashankari',
    wardNumber: 162,
    streetName: '80 Feet Rd Bus Stand Junction, Banashankari',
    lat: 12.9255,
    lng: 77.5468,
    residentialFeeInr: 60,
    commercialFeeInr: 100,
  },
  {
    id: 'krpura-hanging',
    label: 'KR Pura — Hanging Bridge Rd',
    ward: 'KR Pura',
    wardNumber: 52,
    streetName: 'KR Pura Hanging Bridge Rd',
    lat: 13.0012,
    lng: 77.6954,
    residentialFeeInr: 60,
    commercialFeeInr: 100,
  },
  {
    id: 'indiranagar-100ft',
    label: 'Indiranagar — 100 Feet Rd, CMH Junction',
    ward: 'Indiranagar',
    wardNumber: 80,
    streetName: '100 Feet Rd, CMH Junction, Indiranagar',
    lat: 12.9784,
    lng: 77.6408,
    residentialFeeInr: 60,
    commercialFeeInr: 100,
  },
  {
    id: 'kanakapura-konanakunte',
    label: 'Kanakapura Road — Konanakunte Cross',
    ward: 'Kanakapura Road',
    wardNumber: 197,
    streetName: 'Konanakunte Cross Metro Pillar 88, Kanakapura Road',
    lat: 12.8897,
    lng: 77.5512,
    residentialFeeInr: 60,
    commercialFeeInr: 100,
  },
];

/**
 * Explicitly invoked ONLY when the user clicks "Load Sample Bengaluru Field Data".
 * Never called automatically on initial render.
 */
export function createSampleFieldReports() {
  const now = Date.now();
  const hoursAgoIso = (h) => new Date(now - h * 3600000).toISOString();

  return [
    // Cluster 1: Mahadevapura ITPL Main Rd (3 open reports within 100m -> triggers BIN_NEEDED)
    {
      id: 'NC-BLR-101',
      lat: 12.9856,
      lng: 77.7289,
      address: 'ITPL Main Rd Junction, Mahadevapura',
      ward: 'Mahadevapura',
      wardNumber: 82,
      category: 'BLACKSPOT',
      severity: 'HIGH',
      severityScore: 9.1,
      photoUrl: buildCivicSvgDataUri({
        mode: 'BLACKSPOT',
        title: 'ITPL Main Rd Blackspot',
        ward: 'WARD 82 · MAHADEVAPURA',
        subtitle: '12.9856° N, 77.7289° E · HIGH SEVERITY',
        stamp: 'SAMPLE FIELD PACKET · LIVE AI',
        accent: '#DC2626',
      }),
      status: 'OPEN',
      source: 'BBMP_VEHICLE_LIVE_AI',
      timestamp: hoursAgoIso(3),
      resolvedAt: null,
      confirmations: 4,
      description: 'Mixed commercial wet & plastic pile encroaching bus lane.',
    },
    {
      id: 'NC-BLR-102',
      lat: 12.98595,
      lng: 77.72925,
      address: 'Hoodi Metro Approach Lane, Mahadevapura',
      ward: 'Mahadevapura',
      wardNumber: 82,
      category: 'OVERFLOWING_BIN',
      severity: 'HIGH',
      severityScore: 8.6,
      photoUrl: buildCivicSvgDataUri({
        mode: 'BLACKSPOT',
        title: 'Hoodi Metro Approach Overflow',
        ward: 'WARD 82 · MAHADEVAPURA',
        subtitle: '12.9860° N, 77.7293° E · OVERFLOWING BIN',
        stamp: 'SAMPLE FIELD PACKET · CITIZEN',
        accent: '#DC2626',
      }),
      status: 'OPEN',
      source: 'CITIZEN',
      timestamp: hoursAgoIso(5),
      resolvedAt: null,
      confirmations: 6,
      description: 'Sidewalk bin overflowing 55m north of ITPL junction.',
    },
    {
      id: 'NC-BLR-103',
      lat: 12.9853,
      lng: 77.72855,
      address: 'ITPL Service Verge South, Mahadevapura',
      ward: 'Mahadevapura',
      wardNumber: 82,
      category: 'CONSTRUCTION_DEBRIS',
      severity: 'MEDIUM',
      severityScore: 7.2,
      photoUrl: buildCivicSvgDataUri({
        mode: 'DEBRIS',
        title: 'ITPL Verge C&D Rubble',
        ward: 'WARD 82 · MAHADEVAPURA',
        subtitle: '12.9853° N, 77.7286° E · CONSTRUCTION DEBRIS',
        stamp: 'SAMPLE FIELD PACKET · LIVE AI',
        accent: '#D97706',
      }),
      status: 'OPEN',
      source: 'BBMP_VEHICLE_LIVE_AI',
      timestamp: hoursAgoIso(7),
      resolvedAt: null,
      confirmations: 2,
      description: 'Unpermitted concrete rubble dumped beside footpath.',
    },
    // Cluster 2: Koramangala 80ft Rd (2 open reports within 110m -> triggers BIN_NEEDED)
    {
      id: 'NC-BLR-104',
      lat: 12.9352,
      lng: 77.6245,
      address: '80 Feet Rd Sony World Junction, Koramangala',
      ward: 'Koramangala',
      wardNumber: 151,
      category: 'OVERFLOWING_DRAIN',
      severity: 'HIGH',
      severityScore: 9.2,
      photoUrl: buildCivicSvgDataUri({
        mode: 'DRAIN',
        title: 'Sony World Storm Drain',
        ward: 'WARD 151 · KORAMANGALA',
        subtitle: '12.9352° N, 77.6245° E · OVERFLOWING DRAIN',
        stamp: 'SAMPLE FIELD PACKET · CITIZEN',
        accent: '#0284C7',
      }),
      status: 'OPEN',
      source: 'CITIZEN',
      timestamp: hoursAgoIso(2),
      resolvedAt: null,
      confirmations: 9,
      description: 'Plastic-clogged stormwater inlet backing up into lane.',
    },
    {
      id: 'NC-BLR-105',
      lat: 12.9347,
      lng: 77.6251,
      address: '4th Block Market Corner, Koramangala',
      ward: 'Koramangala',
      wardNumber: 151,
      category: 'BLACKSPOT',
      severity: 'MEDIUM',
      severityScore: 7.4,
      photoUrl: buildCivicSvgDataUri({
        mode: 'BLACKSPOT',
        title: '4th Block Market Corner',
        ward: 'WARD 151 · KORAMANGALA',
        subtitle: '12.9347° N, 77.6251° E · BLACKSPOT',
        stamp: 'SAMPLE FIELD PACKET · LIVE AI',
        accent: '#DC2626',
      }),
      status: 'OPEN',
      source: 'BBMP_VEHICLE_LIVE_AI',
      timestamp: hoursAgoIso(6),
      resolvedAt: null,
      confirmations: 3,
      description: 'Evening food-packaging pile along market curb.',
    },
    // Cluster 3: BTM Layout (2 open reports within 90m -> triggers BIN_NEEDED)
    {
      id: 'NC-BLR-106',
      lat: 12.9166,
      lng: 77.6101,
      address: '16th Main Udupi Garden Corner, BTM Layout',
      ward: 'BTM Layout',
      wardNumber: 176,
      category: 'BLACKSPOT',
      severity: 'HIGH',
      severityScore: 8.8,
      photoUrl: buildCivicSvgDataUri({
        mode: 'BLACKSPOT',
        title: '16th Main Udupi Garden',
        ward: 'WARD 176 · BTM LAYOUT',
        subtitle: '12.9166° N, 77.6101° E · BLACKSPOT',
        stamp: 'SAMPLE FIELD PACKET · CITIZEN',
        accent: '#DC2626',
      }),
      status: 'OPEN',
      source: 'CITIZEN',
      timestamp: hoursAgoIso(4),
      resolvedAt: null,
      confirmations: 5,
      description: 'High-volume PG mixed waste bags dumped overnight.',
    },
    {
      id: 'NC-BLR-107',
      lat: 12.9162,
      lng: 77.6106,
      address: '29th Main Feeder Lane, BTM Layout',
      ward: 'BTM Layout',
      wardNumber: 176,
      category: 'OVERFLOWING_BIN',
      severity: 'MEDIUM',
      severityScore: 6.8,
      photoUrl: buildCivicSvgDataUri({
        mode: 'BLACKSPOT',
        title: '29th Main Feeder Overflow',
        ward: 'WARD 176 · BTM LAYOUT',
        subtitle: '12.9162° N, 77.6106° E · OVERFLOWING BIN',
        stamp: 'SAMPLE FIELD PACKET · LIVE AI',
        accent: '#D97706',
      }),
      status: 'OPEN',
      source: 'BBMP_VEHICLE_LIVE_AI',
      timestamp: hoursAgoIso(9),
      resolvedAt: null,
      confirmations: 2,
      description: 'Spillage around corner community bin.',
    },
    // Additional Ward Issues + Resolved Before/After Proof
    {
      id: 'NC-BLR-108',
      lat: 12.9279,
      lng: 77.5838,
      address: '11th Main Rd, Jayanagar 4th Block',
      ward: 'Jayanagar 4th Block',
      wardNumber: 153,
      category: 'WATERLOGGED_POTHOLE',
      severity: 'HIGH',
      severityScore: 8.5,
      photoUrl: buildCivicSvgDataUri({
        mode: 'POTHOLE',
        title: '11th Main Rd Pothole',
        ward: 'WARD 153 · JAYANAGAR 4TH BLOCK',
        subtitle: '12.9279° N, 77.5838° E · WATERLOGGED POTHOLE',
        stamp: 'SAMPLE FIELD PACKET · CITIZEN',
        accent: '#DC2626',
      }),
      status: 'OPEN',
      source: 'CITIZEN',
      timestamp: hoursAgoIso(8),
      resolvedAt: null,
      confirmations: 7,
      description: 'Submerged asphalt crater near bus stop turn.',
    },
    {
      id: 'NC-BLR-109',
      lat: 12.9293,
      lng: 77.5824,
      address: '9th Main Park Perimeter, Jayanagar 4th Block',
      ward: 'Jayanagar 4th Block',
      wardNumber: 153,
      category: 'BLACKSPOT',
      severity: 'LOW',
      severityScore: 4.2,
      photoUrl: buildCivicSvgDataUri({
        mode: 'BLACKSPOT',
        title: 'BEFORE · 9th Main Park Perimeter',
        ward: 'WARD 153 · JAYANAGAR 4TH BLOCK',
        subtitle: '12.9293° N, 77.5824° E · BLACKSPOT',
        stamp: 'BEFORE PROOF',
        accent: '#DC2626',
      }),
      afterPhoto: buildCivicSvgDataUri({
        mode: 'CLEAN',
        title: 'AFTER · 9th Main Park Perimeter',
        ward: 'WARD 153 · RESOLVED CLEAN',
        subtitle: '12.9293° N, 77.5824° E · SWEPT & CLEARED',
        stamp: 'RESOLVED · VERIFIED AFTER PHOTO',
        accent: '#059669',
      }),
      status: 'RESOLVED',
      source: 'CITIZEN',
      timestamp: hoursAgoIso(26),
      resolvedAt: hoursAgoIso(18),
      confirmations: 4,
      description: 'Leaf & dry litter pile cleared by morning auto-tipper.',
    },
    {
      id: 'NC-BLR-110',
      lat: 12.9784,
      lng: 77.6408,
      address: '100 Feet Rd CMH Junction, Indiranagar',
      ward: 'Indiranagar',
      wardNumber: 80,
      category: 'CONSTRUCTION_DEBRIS',
      severity: 'MEDIUM',
      severityScore: 6.4,
      photoUrl: buildCivicSvgDataUri({
        mode: 'DEBRIS',
        title: 'BEFORE · CMH Junction Debris',
        ward: 'WARD 80 · INDIRANAGAR',
        subtitle: '12.9784° N, 77.6408° E · CONSTRUCTION DEBRIS',
        stamp: 'BEFORE PROOF',
        accent: '#D97706',
      }),
      afterPhoto: buildCivicSvgDataUri({
        mode: 'CLEAN',
        title: 'AFTER · CMH Junction Cleared',
        ward: 'WARD 80 · RESOLVED CLEAN',
        subtitle: '12.9784° N, 77.6408° E · C&D CLEARED',
        stamp: 'RESOLVED · VERIFIED AFTER PHOTO',
        accent: '#059669',
      }),
      status: 'RESOLVED',
      source: 'BBMP_VEHICLE_LIVE_AI',
      timestamp: hoursAgoIso(19),
      resolvedAt: hoursAgoIso(11),
      confirmations: 3,
      description: 'C&D rubble lifted by BBMP tipper unit.',
    },
  ];
}
