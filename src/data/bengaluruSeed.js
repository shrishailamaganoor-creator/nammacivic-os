// Self-contained SVG telemetry photos so Before/After civic evidence never fails offline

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

  let sceneMarkup = '';

  if (isClean) {
    sceneMarkup = `
      <rect x="24" y="138" width="432" height="72" rx="6" fill="#E5E7EB" stroke="#D1D5DB" />
      <line x1="24" y1="158" x2="456" y2="158" stroke="#059669" stroke-width="2" stroke-dasharray="12 8" opacity="0.8" />
      <rect x="64" y="96" width="54" height="44" rx="6" fill="#ECFDF5" stroke="#059669" stroke-width="1.5" />
      <rect x="128" y="96" width="54" height="44" rx="6" fill="#EFF6FF" stroke="#0052CC" stroke-width="1.5" />
      <text x="91" y="122" fill="#059669" font-size="10" font-weight="700" font-family="monospace" text-anchor="middle">WET</text>
      <text x="155" y="122" fill="#0052CC" font-size="10" font-weight="700" font-family="monospace" text-anchor="middle">DRY</text>
      <circle cx="385" cy="112" r="24" fill="#ECFDF5" stroke="#059669" stroke-width="2" />
      <path d="M374 112 L382 120 L398 104" fill="none" stroke="#059669" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" />
      <text x="240" y="186" fill="#065F46" font-size="11" font-weight="700" font-family="monospace" text-anchor="middle">CURBSIDE SWEPT · GEO-HASH VERIFIED</text>
    `;
  } else if (isRoad) {
    sceneMarkup = `
      <rect x="24" y="138" width="432" height="72" rx="6" fill="#E5E7EB" stroke="#D1D5DB" />
      <path d="M135 148 L185 138 L310 144 L348 168 L285 196 L150 190 Z" fill="#FEF2F2" stroke="#DC2626" stroke-width="2" stroke-dasharray="6 4" />
      <rect x="165" y="156" width="120" height="22" rx="4" fill="#FCA5A5" opacity="0.85" />
      <path d="M106 138 L116 112 L126 138 Z" fill="#D97706" />
      <path d="M356 138 L366 112 L376 138 Z" fill="#D97706" />
      <text x="240" y="102" fill="#DC2626" font-size="11" font-weight="700" font-family="monospace" text-anchor="middle">EXCAVATION TRENCH DETECTED · UTILITY CUT</text>
    `;
  } else if (isReceipt) {
    sceneMarkup = `
      <rect x="118" y="64" width="244" height="142" rx="8" fill="#FFFFFF" stroke="#D97706" stroke-width="1.5" />
      <line x1="138" y1="92" x2="342" y2="92" stroke="#E5E7EB" />
      <text x="140" y="84" fill="#D97706" font-size="11" font-weight="700" font-family="monospace">ILLEGAL DEMAND SLIP</text>
      <text x="140" y="114" fill="#0A0A0A" font-size="12" font-weight="700" font-family="monospace">CHARGED: INR 250 / MONTH</text>
      <text x="140" y="134" fill="#059669" font-size="11" font-weight="700" font-family="monospace">BYLAW CAP: INR 80 / MONTH</text>
      <text x="140" y="160" fill="#DC2626" font-size="11" font-weight="700" font-family="monospace">OVERCHARGE: +INR 170 FLAGGED</text>
      <rect x="140" y="172" width="142" height="20" rx="4" fill="#FEF2F2" stroke="#DC2626" />
      <text x="211" y="185" fill="#991B1B" font-size="10" font-weight="700" font-family="monospace" text-anchor="middle">RECEIPT HASH AUDIT</text>
    `;
  } else if (isDebris) {
    sceneMarkup = `
      <rect x="24" y="142" width="432" height="68" rx="6" fill="#E5E7EB" stroke="#D1D5DB" />
      <polygon points="95,168 148,116 205,124 252,158 292,130 345,172" fill="#FDE68A" stroke="#D97706" stroke-width="1.5" />
      <rect x="150" y="142" width="38" height="18" rx="3" fill="#D1D5DB" stroke="#71717A" />
      <rect x="208" y="148" width="44" height="16" rx="3" fill="#E5E7EB" stroke="#71717A" />
      <circle cx="132" cy="162" r="8" fill="#F3F4F6" stroke="#71717A" />
      <text x="240" y="192" fill="#B45309" font-size="11" font-weight="700" font-family="monospace" text-anchor="middle">C&amp;D CONCRETE RUBBLE DUMP · UNPERMITTED</text>
    `;
  } else {
    sceneMarkup = `
      <rect x="24" y="142" width="432" height="68" rx="6" fill="#E5E7EB" stroke="#D1D5DB" />
      <path d="M90 170 Q135 102 185 135 Q232 95 278 134 Q326 112 372 170 Z" fill="#FEE2E2" stroke="#DC2626" stroke-width="2" />
      <rect x="132" y="138" width="36" height="26" rx="6" fill="#FECACA" stroke="#DC2626" />
      <rect x="214" y="128" width="46" height="34" rx="7" fill="#FDE68A" stroke="#D97706" />
      <rect x="288" y="142" width="34" height="24" rx="5" fill="#FECACA" stroke="#DC2626" />
      <text x="240" y="192" fill="#991B1B" font-size="11" font-weight="700" font-family="monospace" text-anchor="middle">CURBSIDE BLACKSPOT · MIXED WASTE PILE</text>
    `;
  }

  const svg = `
    <svg xmlns="http://www.w3.org/2000/svg" width="480" height="240" viewBox="0 0 480 240">
      <defs>
        <pattern id="grid" width="24" height="24" patternUnits="userSpaceOnUse">
          <path d="M 24 0 L 0 0 0 24" fill="none" stroke="#E5E7EB" stroke-width="0.8" />
        </pattern>
      </defs>
      <rect width="480" height="240" fill="#F7F7F5" />
      <rect width="480" height="240" fill="url(#grid)" opacity="0.85" />
      <rect x="12" y="12" width="456" height="216" rx="10" fill="#FFFFFF" fill-opacity="0.92" stroke="#E4E4E7" />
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

export function createSeedData() {
  const reports = [
    // Cluster 1: 4 pins within 120m of ITPL Main Rd Junction, Mahadevapura (12.9856, 77.7289)
    {
      id: 'NC-2026-8201',
      category: 'GARBAGE_BLACKSPOT',
      ward: 'Mahadevapura',
      wardNumber: 82,
      streetName: 'ITPL Main Rd Junction',
      lat: 12.9856,
      lng: 77.7289,
      status: 'OPEN',
      upvotes: 19,
      imageHash: 'phash:9f4c2a81e70d3b14',
      beforePhoto: buildCivicSvgDataUri({
        mode: 'BLACKSPOT',
        title: 'ITPL Main Rd Junction',
        ward: 'WARD 82 · MAHADEVAPURA',
        subtitle: '12.9856° N, 77.7289° E · CLUSTER NODE A',
        stamp: 'CAM-CITIZEN · 2026-12-15 07:42 IST · HASH 9f4c2a81',
        accent: '#EF4444',
      }),
      afterPhoto: null,
      agency: 'BBMP',
      createdAt: '2026-12-15T07:42:00+05:30',
      resolvedAt: null,
      slaHoursRemaining: 4.5,
      officerEmail: 'si.mahadevapura82@bbmp.gov.in',
      rejectionReason: null,
    },
    {
      id: 'NC-2026-8202',
      category: 'GARBAGE_BLACKSPOT',
      ward: 'Mahadevapura',
      wardNumber: 82,
      streetName: 'ITPL Main Rd Bus Bay',
      lat: 12.9859,
      lng: 77.7292,
      status: 'OPEN',
      upvotes: 14,
      imageHash: 'phash:9f4c2b93a81e4c21',
      beforePhoto: buildCivicSvgDataUri({
        mode: 'BLACKSPOT',
        title: 'ITPL Main Rd Bus Bay',
        ward: 'WARD 82 · MAHADEVAPURA',
        subtitle: '12.9859° N, 77.7292° E · CLUSTER NODE B',
        stamp: 'CAM-CITIZEN · 2026-12-15 08:15 IST · HASH 9f4c2b93',
        accent: '#EF4444',
      }),
      afterPhoto: null,
      agency: 'BBMP',
      createdAt: '2026-12-15T08:15:00+05:30',
      resolvedAt: null,
      slaHoursRemaining: 5.2,
      officerEmail: 'si.mahadevapura82@bbmp.gov.in',
      rejectionReason: null,
    },
    {
      id: 'NC-2026-8203',
      category: 'CD_DEBRIS',
      ward: 'Mahadevapura',
      wardNumber: 82,
      streetName: 'AECS Layout Entry Corner',
      lat: 12.9853,
      lng: 77.7286,
      status: 'OPEN',
      upvotes: 11,
      imageHash: 'phash:7d2e1189c044f610',
      beforePhoto: buildCivicSvgDataUri({
        mode: 'DEBRIS',
        title: 'AECS Layout Entry Corner',
        ward: 'WARD 82 · MAHADEVAPURA',
        subtitle: '12.9853° N, 77.7286° E · C&D DUMPING',
        stamp: 'CAM-CITIZEN · 2026-12-15 09:05 IST · HASH 7d2e1189',
        accent: '#F59E0B',
      }),
      afterPhoto: null,
      agency: 'BBMP',
      createdAt: '2026-12-15T09:05:00+05:30',
      resolvedAt: null,
      slaHoursRemaining: 11.0,
      officerEmail: 'ae.mahadevapura82@bbmp.gov.in',
      rejectionReason: null,
    },
    {
      id: 'NC-2026-8204',
      category: 'GARBAGE_BLACKSPOT',
      ward: 'Mahadevapura',
      wardNumber: 82,
      streetName: 'Graphite India Service Edge',
      lat: 12.9859,
      lng: 77.7286,
      status: 'OPEN',
      upvotes: 9,
      imageHash: 'phash:8e14a502bd91f302',
      beforePhoto: buildCivicSvgDataUri({
        mode: 'BLACKSPOT',
        title: 'Graphite India Service Edge',
        ward: 'WARD 82 · MAHADEVAPURA',
        subtitle: '12.9859° N, 77.7286° E · CLUSTER NODE D',
        stamp: 'CAM-CITIZEN · 2026-12-15 10:20 IST · HASH 8e14a502',
        accent: '#EF4444',
      }),
      afterPhoto: null,
      agency: 'BBMP',
      createdAt: '2026-12-15T10:20:00+05:30',
      resolvedAt: null,
      slaHoursRemaining: 6.8,
      officerEmail: 'si.mahadevapura82@bbmp.gov.in',
      rejectionReason: null,
    },

    // Cluster 2: 3 pins near KR Pura Hanging Bridge Rd (13.0012, 77.6954)
    {
      id: 'NC-2026-5201',
      category: 'GARBAGE_BLACKSPOT',
      ward: 'KR Pura',
      wardNumber: 52,
      streetName: 'KR Pura Hanging Bridge Rd',
      lat: 13.0012,
      lng: 77.6954,
      status: 'OPEN',
      upvotes: 22,
      imageHash: 'phash:5a03c841de27b915',
      beforePhoto: buildCivicSvgDataUri({
        mode: 'BLACKSPOT',
        title: 'KR Pura Hanging Bridge Rd',
        ward: 'WARD 52 · KR PURA',
        subtitle: '13.0012° N, 77.6954° E · TRANSIT NODE',
        stamp: 'CAM-CITIZEN · 2026-12-15 06:50 IST · HASH 5a03c841',
        accent: '#EF4444',
      }),
      afterPhoto: null,
      agency: 'BBMP',
      createdAt: '2026-12-15T06:50:00+05:30',
      resolvedAt: null,
      slaHoursRemaining: 3.1,
      officerEmail: 'si.krpura52@bbmp.gov.in',
      rejectionReason: null,
    },
    {
      id: 'NC-2026-5202',
      category: 'CD_DEBRIS',
      ward: 'KR Pura',
      wardNumber: 52,
      streetName: 'Tin Factory Flyover Ramp',
      lat: 13.0015,
      lng: 77.6957,
      status: 'OPEN',
      upvotes: 16,
      imageHash: 'phash:6b12f920ea48c103',
      beforePhoto: buildCivicSvgDataUri({
        mode: 'DEBRIS',
        title: 'Tin Factory Flyover Ramp',
        ward: 'WARD 52 · KR PURA',
        subtitle: '13.0015° N, 77.6957° E · RUBBLE PILE',
        stamp: 'CAM-CITIZEN · 2026-12-15 08:30 IST · HASH 6b12f920',
        accent: '#F59E0B',
      }),
      afterPhoto: null,
      agency: 'BBMP',
      createdAt: '2026-12-15T08:30:00+05:30',
      resolvedAt: null,
      slaHoursRemaining: 9.4,
      officerEmail: 'si.krpura52@bbmp.gov.in',
      rejectionReason: null,
    },
    {
      id: 'NC-2026-5203',
      category: 'GARBAGE_BLACKSPOT',
      ward: 'KR Pura',
      wardNumber: 52,
      streetName: 'Old Madras Rd Underpass Curb',
      lat: 13.0009,
      lng: 77.6951,
      status: 'OPEN',
      upvotes: 13,
      imageHash: 'phash:4c89d112ab77e004',
      beforePhoto: buildCivicSvgDataUri({
        mode: 'BLACKSPOT',
        title: 'Old Madras Rd Underpass Curb',
        ward: 'WARD 52 · KR PURA',
        subtitle: '13.0009° N, 77.6951° E · COMMERCIAL EDGE',
        stamp: 'CAM-CITIZEN · 2026-12-15 09:45 IST · HASH 4c89d112',
        accent: '#EF4444',
      }),
      afterPhoto: null,
      agency: 'BBMP',
      createdAt: '2026-12-15T09:45:00+05:30',
      resolvedAt: null,
      slaHoursRemaining: 7.5,
      officerEmail: 'si.krpura52@bbmp.gov.in',
      rejectionReason: null,
    },

    // 2 VERIFIED_CLEAN tickets with both beforePhoto and afterPhoto for Public Audit slider
    {
      id: 'NC-2026-1531',
      category: 'GARBAGE_BLACKSPOT',
      ward: 'Jayanagar',
      wardNumber: 153,
      streetName: '11th Main Rd, 4th Block',
      lat: 12.9279,
      lng: 77.5838,
      status: 'VERIFIED_CLEAN',
      upvotes: 17,
      imageHash: 'phash:2f91b448cd09a772',
      beforePhoto: buildCivicSvgDataUri({
        mode: 'BLACKSPOT',
        title: 'BEFORE · 11th Main Rd, 4th Block',
        ward: 'WARD 153 · JAYANAGAR',
        subtitle: '12.9279° N, 77.5838° E · INITIAL CITIZEN REPORT',
        stamp: 'INGESTED · 2026-12-14 08:10 IST · HASH 2f91b448',
        accent: '#EF4444',
      }),
      afterPhoto: buildCivicSvgDataUri({
        mode: 'CLEAN',
        title: 'AFTER · 11th Main Rd, 4th Block',
        ward: 'WARD 153 · VERIFIED CLEAN',
        subtitle: '12.9279° N, 77.5838° E · TIPPER KA-05-BBMP-118',
        stamp: 'CLEARED · 2026-12-14 13:45 IST · SI VERIFIED',
        accent: '#10B981',
      }),
      agency: 'BBMP',
      createdAt: '2026-12-14T08:10:00+05:30',
      resolvedAt: '2026-12-14T13:45:00+05:30',
      slaHoursRemaining: 0,
      officerEmail: 'si.jayanagar153@bbmp.gov.in',
      rejectionReason: null,
    },
    {
      id: 'NC-2026-8001',
      category: 'CD_DEBRIS',
      ward: 'Indiranagar',
      wardNumber: 80,
      streetName: '12th Main Rd, HAL 2nd Stage',
      lat: 12.9708,
      lng: 77.6382,
      status: 'VERIFIED_CLEAN',
      upvotes: 12,
      imageHash: 'phash:1a63e804ff12c388',
      beforePhoto: buildCivicSvgDataUri({
        mode: 'DEBRIS',
        title: 'BEFORE · 12th Main Rd, HAL 2nd Stage',
        ward: 'WARD 80 · INDIRANAGAR',
        subtitle: '12.9708° N, 77.6382° E · RENOVATION DEBRIS',
        stamp: 'INGESTED · 2026-12-14 10:05 IST · HASH 1a63e804',
        accent: '#F59E0B',
      }),
      afterPhoto: buildCivicSvgDataUri({
        mode: 'CLEAN',
        title: 'AFTER · 12th Main Rd, HAL 2nd Stage',
        ward: 'WARD 80 · VERIFIED CLEAN',
        subtitle: '12.9708° N, 77.6382° E · C&D HAULER DISPATCH',
        stamp: 'CLEARED · 2026-12-14 17:20 IST · AE VERIFIED',
        accent: '#10B981',
      }),
      agency: 'BBMP',
      createdAt: '2026-12-14T10:05:00+05:30',
      resolvedAt: '2026-12-14T17:20:00+05:30',
      slaHoursRemaining: 0,
      officerEmail: 'ae.indiranagar80@bbmp.gov.in',
      rejectionReason: null,
    },

    // Additional realistic tickets across Indiranagar, Jayanagar, and Mahadevapura
    {
      id: 'NC-2026-8002',
      category: 'DUG_ROAD',
      ward: 'Indiranagar',
      wardNumber: 80,
      streetName: '100 Feet Rd, CMH Junction',
      lat: 12.9784,
      lng: 77.6408,
      status: 'OPEN',
      upvotes: 28,
      imageHash: 'phash:3c51f007ac94d211',
      beforePhoto: buildCivicSvgDataUri({
        mode: 'ROAD',
        title: '100 Feet Rd, CMH Junction',
        ward: 'WARD 80 · INDIRANAGAR',
        subtitle: '12.9784° N, 77.6408° E · REPEAT CUT ZONE',
        stamp: 'CAM-CITIZEN · 2026-12-15 11:12 IST · HASH 3c51f007',
        accent: '#F59E0B',
      }),
      afterPhoto: null,
      agency: 'BWSSB',
      createdAt: '2026-12-15T11:12:00+05:30',
      resolvedAt: null,
      slaHoursRemaining: 18.0,
      officerEmail: 'ee.east@bwssb.gov.in',
      rejectionReason: null,
    },
    {
      id: 'NC-2026-1532',
      category: 'ILLEGAL_FEE',
      ward: 'Jayanagar',
      wardNumber: 153,
      streetName: '32nd Cross Rd, 7th Block',
      lat: 12.9245,
      lng: 77.5794,
      status: 'OPEN',
      upvotes: 8,
      imageHash: 'phash:0b72d441e910a009',
      beforePhoto: buildCivicSvgDataUri({
        mode: 'FEE',
        title: '32nd Cross Rd, 7th Block',
        ward: 'WARD 153 · JAYANAGAR',
        subtitle: 'STATUTORY CAP: INR 80 · DEMANDED: INR 250',
        stamp: 'RECEIPT-AUDIT · 2026-12-15 09:55 IST · HASH 0b72d441',
        accent: '#F59E0B',
      }),
      afterPhoto: null,
      agency: 'BBMP',
      createdAt: '2026-12-15T09:55:00+05:30',
      resolvedAt: null,
      slaHoursRemaining: 22.0,
      officerEmail: 'aro.jayanagar@bbmp.gov.in',
      rejectionReason: null,
    },
    {
      id: 'NC-2026-8205',
      category: 'GARBAGE_BLACKSPOT',
      ward: 'Mahadevapura',
      wardNumber: 82,
      streetName: 'Hoodi Circle Service Lane 2',
      lat: 12.9918,
      lng: 77.7159,
      status: 'REJECTED_MIXED',
      upvotes: 6,
      imageHash: 'phash:6e88c219fa05d144',
      beforePhoto: buildCivicSvgDataUri({
        mode: 'BLACKSPOT',
        title: 'Hoodi Circle Service Lane 2',
        ward: 'WARD 82 · MAHADEVAPURA',
        subtitle: '12.9918° N, 77.7159° E · MIXED COMMERCIAL DUMP',
        stamp: 'CAM-CITIZEN · 2026-12-14 16:40 IST · HASH 6e88c219',
        accent: '#EF4444',
      }),
      afterPhoto: null,
      agency: 'BBMP',
      createdAt: '2026-12-14T16:40:00+05:30',
      resolvedAt: '2026-12-15T08:05:00+05:30',
      slaHoursRemaining: 0,
      officerEmail: 'si.mahadevapura82@bbmp.gov.in',
      rejectionReason:
        'Wet kitchen waste mixed with commercial plastic & C&D inert rubble; 4-stream segregation notice issued to frontage shops.',
    },
  ];

  const fleet = [
    {
      id: 'KA-01-BBMP-402',
      routeName: 'Mahadevapura ITPL Route',
      ward: 'Mahadevapura',
      wardNumber: 82,
      status: 'DELAYED_BY_35M',
      missedStreets: ['AECS Layout Cross 4'],
      routeCoords: [
        [12.9892, 77.7215],
        [12.9875, 77.7252],
        [12.9856, 77.7289],
        [12.9829, 77.7324],
        [12.9788, 77.7341],
        [12.9756, 77.7295],
        [12.9794, 77.7238],
        [12.9841, 77.7211],
      ],
      currentIndex: 2,
      visitedIndices: [0, 1, 2],
      driverName: 'Ramesh Gowda',
      contractorName: 'BSWML East Zone Fleet Partners',
      gpsVerifiedPings: 38,
      targetPings: 52,
      lastPingAt: '2026-12-15T15:54:10+05:30',
      dashcamSnapshots: [
        {
          id: 'DC-402-1',
          timestamp: '2026-12-15T15:18:00+05:30',
          lat: 12.9875,
          lng: 77.7252,
          flag: 'CLEAR',
          privacyBlurred: true,
        },
        {
          id: 'DC-402-2',
          timestamp: '2026-12-15T15:41:00+05:30',
          lat: 12.9856,
          lng: 77.7289,
          flag: 'OVERFLOW_DETECTED',
          privacyBlurred: true,
        },
        {
          id: 'DC-402-3',
          timestamp: '2026-12-15T15:52:00+05:30',
          lat: 12.9853,
          lng: 77.7286,
          flag: 'CD_DEBRIS',
          privacyBlurred: true,
        },
      ],
    },
    {
      id: 'KA-05-BBMP-118',
      routeName: 'Jayanagar 4th Block Route',
      ward: 'Jayanagar',
      wardNumber: 153,
      status: 'ON_SCHEDULE',
      missedStreets: [],
      routeCoords: [
        [12.9334, 77.5812],
        [12.9308, 77.5831],
        [12.9279, 77.5838],
        [12.9251, 77.5829],
        [12.9242, 77.5792],
        [12.9274, 77.5776],
        [12.9311, 77.5788],
      ],
      currentIndex: 3,
      visitedIndices: [0, 1, 2, 3],
      driverName: 'Manjunath K',
      contractorName: 'Dakshin CleanSweep Consortium',
      gpsVerifiedPings: 49,
      targetPings: 50,
      lastPingAt: '2026-12-15T15:55:40+05:30',
      dashcamSnapshots: [
        {
          id: 'DC-118-1',
          timestamp: '2026-12-15T15:24:00+05:30',
          lat: 12.9279,
          lng: 77.5838,
          flag: 'CLEAR',
          privacyBlurred: true,
        },
        {
          id: 'DC-118-2',
          timestamp: '2026-12-15T15:50:00+05:30',
          lat: 12.9251,
          lng: 77.5829,
          flag: 'CLEAR',
          privacyBlurred: true,
        },
      ],
    },
    {
      id: 'KA-53-BBMP-809',
      routeName: 'KR Pura Tin Factory Route',
      ward: 'KR Pura',
      wardNumber: 52,
      status: 'BREAKDOWN_REASSIGNED',
      missedStreets: ['Pai Layout 2nd Main'],
      routeCoords: [
        [12.9964, 77.6852],
        [12.9989, 77.6904],
        [13.0012, 77.6954],
        [13.0038, 77.6992],
        [13.0061, 77.6958],
        [13.0032, 77.6901],
        [12.9992, 77.6869],
      ],
      currentIndex: 1,
      visitedIndices: [0, 1],
      driverName: 'Syed Imran',
      contractorName: 'Purva Civic Fleet Services',
      gpsVerifiedPings: 24,
      targetPings: 48,
      lastPingAt: '2026-12-15T15:39:15+05:30',
      dashcamSnapshots: [
        {
          id: 'DC-809-1',
          timestamp: '2026-12-15T15:12:00+05:30',
          lat: 13.0012,
          lng: 77.6954,
          flag: 'OVERFLOW_DETECTED',
          privacyBlurred: true,
        },
        {
          id: 'DC-809-2',
          timestamp: '2026-12-15T15:34:00+05:30',
          lat: 13.0015,
          lng: 77.6957,
          flag: 'CD_DEBRIS',
          privacyBlurred: true,
        },
      ],
    },
    {
      id: 'KA-03-BBMP-214',
      routeName: 'Indiranagar 100ft Rd Route',
      ward: 'Indiranagar',
      wardNumber: 80,
      status: 'ON_SCHEDULE',
      missedStreets: [],
      routeCoords: [
        [12.9822, 77.6409],
        [12.9784, 77.6408],
        [12.9746, 77.6407],
        [12.9708, 77.6382],
        [12.9682, 77.6409],
        [12.9718, 77.6435],
        [12.9776, 77.6428],
      ],
      currentIndex: 2,
      visitedIndices: [0, 1, 2],
      driverName: 'Venkatesh Babu',
      contractorName: 'East Metro Tippers Pvt Ltd',
      gpsVerifiedPings: 46,
      targetPings: 48,
      lastPingAt: '2026-12-15T15:56:02+05:30',
      dashcamSnapshots: [
        {
          id: 'DC-214-1',
          timestamp: '2026-12-15T15:31:00+05:30',
          lat: 12.9784,
          lng: 77.6408,
          flag: 'CLEAR',
          privacyBlurred: true,
        },
        {
          id: 'DC-214-2',
          timestamp: '2026-12-15T15:48:00+05:30',
          lat: 12.9708,
          lng: 77.6382,
          flag: 'CLEAR',
          privacyBlurred: true,
        },
      ],
    },
  ];

  const roadCuts = [
    {
      id: 'RC-IND-100FT',
      corridorName: 'Indiranagar 100 Feet Rd (CMH Junction)',
      ward: 'Indiranagar',
      wardNumber: 80,
      digCount: 3,
      windowMonths: 10,
      moratoriumViolated: true,
      moratoriumLocked: false,
      estimatedWasteInr: 4200000,
      coords: [
        [12.9815, 77.6409],
        [12.9784, 77.6408],
        [12.9752, 77.6407],
        [12.9721, 77.6407],
      ],
      events: [
        {
          agency: 'BBMP White-Topping',
          date: '2026-02-14',
          permitId: 'BBMP-WT-2026-114',
          status: 'COMPLETED',
        },
        {
          agency: 'BWSSB Cauvery Pipeline',
          date: '2026-06-21',
          permitId: 'BWSSB-CW-2026-882',
          status: 'RE-CUT_IN_MORATORIUM',
        },
        {
          agency: 'BESCOM Underground Cabling',
          date: '2026-11-08',
          permitId: 'BESCOM-UG-2026-309',
          status: 'ACTIVE_TRENCH',
        },
      ],
    },
    {
      id: 'RC-BLR-ORR',
      corridorName: 'Bellandur Outer Ring Rd Service Lane',
      ward: 'Mahadevapura',
      wardNumber: 82,
      digCount: 4,
      windowMonths: 12,
      moratoriumViolated: true,
      moratoriumLocked: false,
      estimatedWasteInr: 6850000,
      coords: [
        [12.9276, 77.6758],
        [12.9301, 77.6795],
        [12.9324, 77.6836],
        [12.9349, 77.6874],
      ],
      events: [
        {
          agency: 'BBMP Stormwater Culvert',
          date: '2026-01-19',
          permitId: 'BBMP-SWD-2026-041',
          status: 'COMPLETED',
        },
        {
          agency: 'BWSSB Trunk Sewer Line',
          date: '2026-04-09',
          permitId: 'BWSSB-TS-2026-219',
          status: 'RE-CUT_IN_MORATORIUM',
        },
        {
          agency: 'BESCOM 11kV Duct Trenching',
          date: '2026-08-03',
          permitId: 'BESCOM-11K-2026-504',
          status: 'RE-CUT_IN_MORATORIUM',
        },
        {
          agency: 'OFC & Gas Utility Joint Cut',
          date: '2026-11-27',
          permitId: 'UNPERMITTED-URG-019',
          status: 'ACTIVE_PENALTY_NOTICE',
        },
      ],
    },
  ];

  const wards = [
    {
      wardNumber: 82,
      wardName: 'Mahadevapura',
      zone: 'Mahadevapura Zone',
      councillorName: 'K. Ramesh Gowda (Ward 82 Representative)',
      councillorTitle: 'Ward Corporator & Ward Committee Chair',
      councillorEmail: 'corporator.ward82@bbmp-demo.gov.in',
      bbmpNodalEmail: 'aee.mahadevapura@bbmp-demo.gov.in',
      wardOfficePhone: '+91 80 2851 0082',
      assignedTippers: 18,
      requiredTippers: 24,
      assignedWorkers: 142,
      requiredWorkers: 185,
      pickupConsistencyPct: 74,
      statutoryMonthlyFeeInr: 80,
      moratoriumActive: true,
      infraScore: 62,
      center: [12.9856, 77.7289],
    },
    {
      wardNumber: 153,
      wardName: 'Jayanagar',
      zone: 'South Zone',
      councillorName: 'S. Kavitha Murthy (Ward 153 Representative)',
      councillorTitle: 'Ward Corporator & Ward Committee Chair',
      councillorEmail: 'corporator.ward153@bbmp-demo.gov.in',
      bbmpNodalEmail: 'aee.jayanagar@bbmp-demo.gov.in',
      wardOfficePhone: '+91 80 2663 0153',
      assignedTippers: 16,
      requiredTippers: 16,
      assignedWorkers: 130,
      requiredWorkers: 132,
      pickupConsistencyPct: 96,
      statutoryMonthlyFeeInr: 60,
      moratoriumActive: true,
      infraScore: 94,
      center: [12.9279, 77.5838],
    },
    {
      wardNumber: 52,
      wardName: 'KR Pura',
      zone: 'Mahadevapura Zone',
      councillorName: 'M. Venkatesh Babu (Ward 52 Representative)',
      councillorTitle: 'Ward Corporator & Ward Committee Chair',
      councillorEmail: 'corporator.ward52@bbmp-demo.gov.in',
      bbmpNodalEmail: 'aee.krpura@bbmp-demo.gov.in',
      wardOfficePhone: '+91 80 2561 0052',
      assignedTippers: 14,
      requiredTippers: 21,
      assignedWorkers: 118,
      requiredWorkers: 164,
      pickupConsistencyPct: 68,
      statutoryMonthlyFeeInr: 75,
      moratoriumActive: false,
      infraScore: 54,
      center: [13.0012, 77.6954],
    },
    {
      wardNumber: 80,
      wardName: 'Indiranagar',
      zone: 'East Zone',
      councillorName: 'R. Ananya Nair (Ward 80 Representative)',
      councillorTitle: 'Ward Corporator & Ward Committee Chair',
      councillorEmail: 'corporator.ward80@bbmp-demo.gov.in',
      bbmpNodalEmail: 'aee.indiranagar@bbmp-demo.gov.in',
      wardOfficePhone: '+91 80 2525 0080',
      assignedTippers: 15,
      requiredTippers: 16,
      assignedWorkers: 124,
      requiredWorkers: 128,
      pickupConsistencyPct: 91,
      statutoryMonthlyFeeInr: 100,
      moratoriumActive: true,
      infraScore: 88,
      center: [12.9762, 77.6408],
    },
  ];

  const bwgLogs = [
    {
      id: 'BWG-2026-01',
      complexName: 'Prestige Shantiniketan',
      ward: 'Mahadevapura',
      wetKg: 1420,
      dryKg: 890,
      sanitaryKg: 115,
      specialKg: 42,
      status: 'COMPLIANT_4_STREAM',
      loggedAt: '2026-12-15T07:15:00+05:30',
    },
    {
      id: 'BWG-2026-02',
      complexName: 'Brigade Metropolis',
      ward: 'Mahadevapura',
      wetKg: 980,
      dryKg: 640,
      sanitaryKg: 88,
      specialKg: 29,
      status: 'COMPLIANT_4_STREAM',
      loggedAt: '2026-12-15T07:45:00+05:30',
    },
    {
      id: 'BWG-2026-03',
      complexName: 'Sobha Magnolia',
      ward: 'Jayanagar',
      wetKg: 410,
      dryKg: 280,
      sanitaryKg: 44,
      specialKg: 12,
      status: 'COMPLIANT_4_STREAM',
      loggedAt: '2026-12-15T08:05:00+05:30',
    },
    {
      id: 'BWG-2026-04',
      complexName: 'RMZ Millennia & Retail Block',
      ward: 'Indiranagar',
      wetKg: 620,
      dryKg: 495,
      sanitaryKg: 63,
      specialKg: 35,
      status: 'SPOT_CHECK_PENDING',
      loggedAt: '2026-12-15T08:40:00+05:30',
    },
    {
      id: 'BWG-2026-05',
      complexName: 'Purva Venezia Enclave',
      ward: 'KR Pura',
      wetKg: 760,
      dryKg: 410,
      sanitaryKg: 72,
      specialKg: 18,
      status: 'MIXED_LOAD_PENALTY',
      loggedAt: '2026-12-15T09:10:00+05:30',
    },
  ];

  return {
    reports,
    fleet,
    roadCuts,
    wards,
    bwgLogs,
    streetCheckIns: {},
    approvedClusterIds: [],
    policySimulations: {
      seoulRfid: false,
      singaporeDuctBins: false,
      tokyoPrecision: false,
    },
  };
}

export const STREET_PRESETS = [
  {
    id: 'mahadevapura-aecs-4',
    label: 'Mahadevapura — AECS Layout Cross 4',
    ward: 'Mahadevapura',
    wardNumber: 82,
    streetName: 'AECS Layout Cross 4',
    lat: 12.9675,
    lng: 77.7138,
    vehicleId: 'KA-01-BBMP-402',
    etaLabel: 'Delayed +35m (Est. 07:45 AM)',
    residentialFeeInr: 60,
    commercialFeeInr: 100,
    streak: [
      { day: 'Mon', ok: true },
      { day: 'Tue', ok: true },
      { day: 'Wed', ok: false },
      { day: 'Thu', ok: true },
      { day: 'Fri', ok: false },
      { day: 'Sat', ok: true },
      { day: 'Sun', ok: false },
    ],
  },
  {
    id: 'mahadevapura-itpl',
    label: 'Mahadevapura — ITPL Main Rd Junction',
    ward: 'Mahadevapura',
    wardNumber: 82,
    streetName: 'ITPL Main Rd Junction',
    lat: 12.9856,
    lng: 77.7289,
    vehicleId: 'KA-01-BBMP-402',
    etaLabel: 'Delayed +35m (Est. 07:30 AM)',
    residentialFeeInr: 60,
    commercialFeeInr: 100,
    streak: [
      { day: 'Mon', ok: true },
      { day: 'Tue', ok: true },
      { day: 'Wed', ok: true },
      { day: 'Thu', ok: false },
      { day: 'Fri', ok: true },
      { day: 'Sat', ok: true },
      { day: 'Sun', ok: false },
    ],
  },
  {
    id: 'krpura-pai-2',
    label: 'KR Pura — Pai Layout 2nd Main',
    ward: 'KR Pura',
    wardNumber: 52,
    streetName: 'Pai Layout 2nd Main',
    lat: 12.9978,
    lng: 77.6746,
    vehicleId: 'KA-53-BBMP-809',
    etaLabel: 'Reassigned Unit En Route (+22m)',
    residentialFeeInr: 60,
    commercialFeeInr: 100,
    streak: [
      { day: 'Mon', ok: true },
      { day: 'Tue', ok: false },
      { day: 'Wed', ok: true },
      { day: 'Thu', ok: false },
      { day: 'Fri', ok: false },
      { day: 'Sat', ok: true },
      { day: 'Sun', ok: false },
    ],
  },
  {
    id: 'krpura-hanging',
    label: 'KR Pura — Hanging Bridge Rd',
    ward: 'KR Pura',
    wardNumber: 52,
    streetName: 'KR Pura Hanging Bridge Rd',
    lat: 13.0012,
    lng: 77.6954,
    vehicleId: 'KA-53-BBMP-809',
    etaLabel: 'Reassigned Unit En Route (+18m)',
    residentialFeeInr: 60,
    commercialFeeInr: 100,
    streak: [
      { day: 'Mon', ok: true },
      { day: 'Tue', ok: true },
      { day: 'Wed', ok: false },
      { day: 'Thu', ok: true },
      { day: 'Fri', ok: true },
      { day: 'Sat', ok: false },
      { day: 'Sun', ok: true },
    ],
  },
  {
    id: 'jayanagar-4th',
    label: 'Jayanagar — 11th Main Rd, 4th Block',
    ward: 'Jayanagar',
    wardNumber: 153,
    streetName: '11th Main Rd, 4th Block',
    lat: 12.9279,
    lng: 77.5838,
    vehicleId: 'KA-05-BBMP-118',
    etaLabel: 'On Schedule · 06:45 AM Window',
    residentialFeeInr: 60,
    commercialFeeInr: 100,
    streak: [
      { day: 'Mon', ok: true },
      { day: 'Tue', ok: true },
      { day: 'Wed', ok: true },
      { day: 'Thu', ok: true },
      { day: 'Fri', ok: true },
      { day: 'Sat', ok: true },
      { day: 'Sun', ok: true },
    ],
  },
  {
    id: 'indiranagar-100ft',
    label: 'Indiranagar — 100 Feet Rd, CMH Junction',
    ward: 'Indiranagar',
    wardNumber: 80,
    streetName: '100 Feet Rd, CMH Junction',
    lat: 12.9784,
    lng: 77.6408,
    vehicleId: 'KA-03-BBMP-214',
    etaLabel: 'On Schedule · 07:05 AM Window',
    residentialFeeInr: 60,
    commercialFeeInr: 100,
    streak: [
      { day: 'Mon', ok: true },
      { day: 'Tue', ok: true },
      { day: 'Wed', ok: true },
      { day: 'Thu', ok: true },
      { day: 'Fri', ok: false },
      { day: 'Sat', ok: true },
      { day: 'Sun', ok: true },
    ],
  },
];

