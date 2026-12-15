export const LANG_MODES = [
  { id: 'BILINGUAL', label: 'EN + ಕನ್ನಡ' },
  { id: 'EN', label: 'EN' },
  { id: 'KN', label: 'ಕನ್ನಡ' },
];

export const DICT = {
  // Roles & Navbar
  role_CITIZEN: { en: 'Citizen', kn: 'ನಾಗರಿಕ' },
  role_FLEET: { en: 'BBMP Fleet', kn: 'ಬಿಬಿಎಂಪಿ ಫ್ಲೀಟ್' },
  role_AUDIT: { en: 'Public Audit', kn: 'ಸಾರ್ವಜನಿಕ ಲೆಕ್ಕಪರಿಶೋಧನೆ' },
  role_COMMAND: { en: 'Govt Command', kn: 'ಸರ್ಕಾರಿ ಕಮಾಂಡ್' },
  role_ANALYST: { en: 'Data Analyst', kn: 'ಡೇಟಾ ವಿಶ್ಲೇಷಕ' },
  nav_online: { en: 'Online', kn: 'ಆನ್‌ಲೈನ್' },
  nav_offline: { en: 'Offline', kn: 'ಆಫ್‌ಲೈನ್' },
  nav_liveStream: { en: 'Live Stream', kn: 'ಲೈವ್ ಸ್ಟ್ರೀಮ್' },
  nav_liveShort: { en: 'Live', kn: 'ಲೈವ್' },
  nav_reset: { en: 'Reset', kn: 'ಮರುಹೊಂದಿಸಿ' },
  nav_signIn: { en: 'Sign in', kn: 'ಸೈನ್ ಇನ್' },
  nav_list: { en: 'List', kn: 'ಪಟ್ಟಿ' },
  nav_map: { en: 'Map', kn: 'ನಕ್ಷೆ' },
  nav_searchPlaceholder: {
    en: 'Search wards, streets, #NC...',
    kn: 'ವಾರ್ಡ್, ರಸ್ತೆ, #NC ಹುಡುಕಿ...',
  },

  // Categories
  cat_GARBAGE_BLACKSPOT: { en: 'Garbage Blackspot', kn: 'ಕಸದ ಬ್ಲ್ಯಾಕ್‌ಸ್ಪಾಟ್' },
  cat_CD_DEBRIS: { en: 'C&D Debris', kn: 'ಕಟ್ಟಡ ತ್ಯಾಜ್ಯ' },
  cat_DUG_ROAD: { en: 'Repeatedly Dug Road', kn: 'ಮತ್ತೆ ಅಗೆದ ರಸ್ತೆ' },
  cat_ILLEGAL_FEE: { en: 'Unofficial Cash Demand', kn: 'ಅಕ್ರಮ ನಗದು ಬೇಡಿಕೆ' },

  // Citizen Portal
  citizen_title: { en: 'Citizen Portal', kn: 'ನಾಗರಿಕ ಪೋರ್ಟಲ್' },
  citizen_subtitle: {
    en: 'Tipper reliability, Evidence Shield & active street issues',
    kn: 'ಟಿಪ್ಪರ್ ವಿಶ್ವಾಸಾರ್ಹತೆ, ಸಾಕ್ಷ್ಯ ರಕ್ಷಣೆ ಮತ್ತು ರಸ್ತೆ ಸಮಸ್ಯೆಗಳು',
  },
  citizen_wardLabel: {
    en: 'Active Ward & Street Corridor',
    kn: 'ಸಕ್ರಿಯ ವಾರ್ಡ್ ಮತ್ತು ರಸ್ತೆ',
  },
  citizen_yourCouncillor: {
    en: 'Your Ward Councillor',
    kn: 'ನಿಮ್ಮ ವಾರ್ಡ್ ಕೌನ್ಸಿಲರ್',
  },
  citizen_mailCouncillor: {
    en: 'Mail Councillor',
    kn: 'ಕೌನ್ಸಿಲರ್‌ಗೆ ಇಮೇಲ್',
  },
  citizen_mailAreaCouncillor: {
    en: 'Mail Area Councillor',
    kn: 'ವಾರ್ಡ್ ಕೌನ್ಸಿಲರ್‌ಗೆ ಇಮೇಲ್',
  },
  citizen_tabFeed: { en: 'Street Feed', kn: 'ರಸ್ತೆ ಫೀಡ್' },
  citizen_tabFee: { en: 'Fee & Apartment Log', kn: 'ಶುಲ್ಕ ಮತ್ತು ಅಪಾರ್ಟ್‌ಮೆಂಟ್ ಲಾಗ್' },
  citizen_tipperWindow: {
    en: '6:00–8:00 AM Auto-Tipper Window',
    kn: 'ಬೆಳಿಗ್ಗೆ 6:00–8:00 ಆಟೋ-ಟಿಪ್ಪರ್ ಸಮಯ',
  },
  citizen_streakTitle: {
    en: '7-Day Street Arrival Streak',
    kn: '7-ದಿನದ ಟಿಪ್ಪರ್ ಆಗಮನ ದಾಖಲೆ',
  },
  citizen_reliability: { en: 'Reliability', kn: 'ವಿಶ್ವಾಸಾರ್ಹತೆ' },
  citizen_shieldHeadline: {
    en: 'Evidence Logged — Exempt Under Missed-Route Proof',
    kn: 'ಸಾಕ್ಷ್ಯ ದಾಖಲಾಗಿದೆ — ತಪ್ಪಿದ ಮಾರ್ಗದ ಆಧಾರದ ಮೇಲೆ ದಂಡ ವಿನಾಯಿತಿ',
  },
  citizen_shieldDesc: {
    en: 'GPS telemetry verifies BBMP tipper missed your 6:00–8:00 AM window.',
    kn: 'ಬೆಳಿಗ್ಗೆ 6:00–8:00 ಟಿಪ್ಪರ್ ತಪ್ಪಿರುವುದನ್ನು GPS ದೃಢೀಕರಿಸಿದೆ.',
  },
  citizen_regularPickup: {
    en: 'Regular morning pickup verified',
    kn: 'ಬೆಳಗಿನ ತ್ಯಾಜ್ಯ ಸಂಗ್ರಹಣೆ ದೃಢೀಕರಿಸಲಾಗಿದೆ',
  },
  citizen_arrivedQuestion: {
    en: 'Did the Tipper Arrive Today?',
    kn: 'ಇಂದು ಟಿಪ್ಪರ್ ಬಂದಿದೆಯೇ?',
  },
  citizen_yesCollected: { en: 'Yes, Collected', kn: 'ಹೌದು, ಸಂಗ್ರಹಿಸಲಾಗಿದೆ' },
  citizen_skippedStreet: { en: 'Skipped Street', kn: 'ರಸ್ತೆ ತಪ್ಪಿಸಿದೆ' },
  citizen_activeReports: { en: 'Active Street Reports', kn: 'ಸಕ್ರಿಯ ರಸ್ತೆ ದೂರುಗಳು' },
  citizen_snapReport: { en: 'Snap & Report Issue', kn: 'ಫೋಟೋ ತೆಗೆದು ವರದಿ ಮಾಡಿ' },
  citizen_kannadaVoice: { en: 'Voice / ಧ್ವನಿ', kn: 'ಕನ್ನಡ ಧ್ವನಿ' },
  citizen_scanQr: { en: 'Scan QR', kn: 'QR ಸ್ಕ್ಯಾನ್' },
  citizen_shareWa: { en: 'Share on WhatsApp', kn: 'ವಾಟ್ಸಾಪ್‌ನಲ್ಲಿ ಹಂಚಿ' },
  citizen_pin: { en: 'Pin', kn: 'ನಕ್ಷೆ' },
  citizen_roast: { en: 'Roast', kn: 'ಎಚ್ಚರಿಸಿ' },

  // Snap & Report Drawer
  drawer_snapTitle: {
    en: 'Snap & Report Issue (<30s)',
    kn: 'ಸಮಸ್ಯೆ ವರದಿ ಮಾಡಿ (<30 ಸೆ)',
  },
  drawer_scanBinQr: {
    en: 'Scan Bin / Tipper QR',
    kn: 'ಬಿನ್ / ಟಿಪ್ಪರ್ QR ಸ್ಕ್ಯಾನ್',
  },
  drawer_useStreetPin: {
    en: 'Use Current Street Pin',
    kn: 'ಪ್ರಸ್ತುತ ರಸ್ತೆ ಪಿನ್ ಬಳಸಿ',
  },
  drawer_probe18m: {
    en: 'Pin 18m From ITPL Open Spot',
    kn: 'ITPL ಹತ್ತಿರ 18ಮೀ ಪರೀಕ್ಷಾ ಪಿನ್',
  },
  drawer_streetLabel: {
    en: 'Street / Landmark',
    kn: 'ರಸ್ತೆ / ಹೆಗ್ಗುರುತು',
  },
  drawer_photoLabel: {
    en: 'On-Site Evidence Photo',
    kn: 'ಸ್ಥಳದ ಸಾಕ್ಷ್ಯ ಫೋಟೋ',
  },
  drawer_useLiveCam: {
    en: 'Use Live Camera',
    kn: 'ಲೈವ್ ಕ್ಯಾಮೆರಾ ಬಳಸಿ',
  },
  drawer_uploadFile: {
    en: 'Upload File',
    kn: 'ಫೈಲ್ ಅಪ್‌ಲೋಡ್',
  },
  drawer_sampleFresh: {
    en: 'Load Sample Photo (Fresh)',
    kn: 'ಮಾದರಿ ಫೋಟೋ (ಹೊಸದು)',
  },
  drawer_sampleRecycled: {
    en: 'Load Sample Photo (Recycled)',
    kn: 'ಮಾದರಿ ಫೋಟೋ (ಹಳೆಯದು)',
  },
  drawer_submitReport: {
    en: 'Submit Geo-Tagged Report',
    kn: 'ಜಿಯೋ-ಟ್ಯಾಗ್ ವರದಿ ಸಲ್ಲಿಸಿ',
  },
  drawer_saveOffline: {
    en: 'Save Offline (Auto-Sync Queue)',
    kn: 'ಆಫ್‌ಲೈನ್ ಉಳಿಸಿ (ಸ್ವಯಂ-ಸಿಂಕ್)',
  },
  drawer_waBot: {
    en: 'No App? Report via WhatsApp Bot',
    kn: 'ಆ್ಯಪ್ ಇಲ್ಲವೇ? ವಾಟ್ಸಾಪ್ ಬಾಟ್ ಮೂಲಕ ವರದಿ ಮಾಡಿ',
  },

  // Voice Widget
  voice_header: {
    en: 'Voice-First · Zero Typing',
    kn: 'ಧ್ವನಿ ಆಧಾರಿತ · ಟೈಪಿಂಗ್ ರಹಿತ',
  },
  voice_speakBtn: {
    en: 'Speak in Kannada / English',
    kn: 'ಕನ್ನಡದಲ್ಲಿ ಮಾತನಾಡಿ',
  },
  voice_stopBtn: {
    en: 'Stop Listening',
    kn: 'ಆಲಿಸುವುದನ್ನು ನಿಲ್ಲಿಸಿ',
  },
  voice_simulateBtn: {
    en: 'Simulate Kannada Voice',
    kn: 'ಕನ್ನಡ ಧ್ವನಿ ಮಾದರಿ ಪರೀಕ್ಷಿಸಿ',
  },
  voice_liveTranscript: {
    en: 'Live Transcript',
    kn: 'ನೇರ ಲಿಪ್ಯಂತರ',
  },
  voice_placeholder: {
    en: 'Tap mic or select an icon chip below...',
    kn: 'ಮೈಕ್ ಒತ್ತಿ ಅಥವಾ ಕೆಳಗಿನ ಚಿಹ್ನೆಯನ್ನು ಆಯ್ಕೆಮಾಡಿ...',
  },

  // Fee & BWG Tab
  fee_title: {
    en: 'Nov 2026 Karnataka SWM Bylaw Fee',
    kn: 'ನವೆಂಬರ್ 2026 ಕರ್ನಾಟಕ SWM ಶುಲ್ಕ ನಿಯಮ',
  },
  fee_resCap: { en: 'Residential Cap', kn: 'ವಸತಿ ಗರಿಷ್ಠ ಶುಲ್ಕ' },
  fee_comCap: { en: 'Commercial Cap', kn: 'ವಾಣಿಜ್ಯ ಗರಿಷ್ಠ ಶುಲ್ಕ' },
  fee_sealedBanner: {
    en: 'SEALED EVIDENCE PACKET (Opens after 2 independent ward signals)',
    kn: 'ಮುಚ್ಚಿದ ಸಾಕ್ಷ್ಯ ಪ್ಯಾಕೆಟ್ (2 ಸ್ವತಂತ್ರ ವಾರ್ಡ್ ಸೂಚನೆಗಳ ನಂತರ ತೆರೆಯುತ್ತದೆ)',
  },
  fee_reportIllegal: {
    en: 'Report Illegal Cash Demand (Sealed Packet)',
    kn: 'ಅಕ್ರಮ ನಗದು ಬೇಡಿಕೆ ವರದಿ ಮಾಡಿ',
  },
  bwg_title: {
    en: '4-Stream Apartment / BWG Logger',
    kn: '4-ವಿಭಾಗ ಅಪಾರ್ಟ್‌ಮೆಂಟ್ / BWG ಲಾಗರ್',
  },
  bwg_submit: {
    en: 'Log 4-Stream Handover',
    kn: '4-ವಿಭಾಗ ತ್ಯಾಜ್ಯ ದಾಖಲಿಸಿ',
  },

  // Camera & QR Modals
  cam_title: {
    en: 'Live Geotagged & Timestamped Camera',
    kn: 'ಲೈವ್ ಜಿಯೋ-ಟ್ಯಾಗ್ ಮತ್ತು ಸಮಯದ ಕ್ಯಾಮೆರಾ',
  },
  cam_citizenTag: {
    en: 'CITIZEN EVIDENCE CAPTURE',
    kn: 'ನಾಗರಿಕ ಸಾಕ್ಷ್ಯ ಚಿತ್ರೀಕರಣ',
  },
  cam_workerTag: {
    en: 'BBMP VERIFIED CLEAN PROOF',
    kn: 'ಬಿಬಿಎಂಪಿ ಸ್ವಚ್ಛತಾ ದೃಢೀಕರಣ',
  },
  cam_nativeBtn: {
    en: 'Open Phone Camera App',
    kn: 'ಫೋನ್ ಕ್ಯಾಮೆರಾ ತೆರೆಯಿರಿ',
  },
  cam_shutterHint: {
    en: 'Tap shutter to burn GPS + IST timestamp onto photo',
    kn: 'GPS + ಸಮಯ ಮುದ್ರಿಸಲು ಶಟರ್ ಒತ್ತಿರಿ',
  },
  cam_retake: { en: 'Retake', kn: 'ಮತ್ತೆ ತೆಗೆಯಿರಿ' },
  cam_usePhoto: { en: 'Use Geotagged Photo', kn: 'ಈ ಫೋಟೋ ಬಳಸಿ' },
  qr_titleCitizen: {
    en: 'Scan Bin / Tipper QR Code',
    kn: 'ಬಿನ್ / ಟಿಪ್ಪರ್ QR ಕೋಡ್ ಸ್ಕ್ಯಾನ್',
  },
  qr_titleWorker: {
    en: 'Verify Physical Bin QR Presence',
    kn: 'ಬಿನ್ QR ಹಾಜರಾತಿ ದೃಢೀಕರಿಸಿ',
  },
  qr_simCitizen: {
    en: 'Simulate Physical QR Scan',
    kn: 'ಭೌತಿಕ QR ಸ್ಕ್ಯಾನ್ ಅನುಕರಿಸಿ',
  },
  qr_simWorker: {
    en: 'Simulate Physical QR Scan & Verify Presence',
    kn: 'QR ಸ್ಕ್ಯಾನ್ ಮಾಡಿ ಹಾಜರಾತಿ ದೃಢೀಕರಿಸಿ',
  },

  // Other 4 Roles Headers
  fleet_title: { en: 'BBMP Fleet & Workers', kn: 'ಬಿಬಿಎಂಪಿ ಫ್ಲೀಟ್ ಮತ್ತು ಕಾರ್ಮಿಕರು' },
  fleet_subtitle: {
    en: '360° edge dashcam, route TSP & Before → After proof-of-work',
    kn: '360° ಡ್ಯಾಶ್‌ಕ್ಯಾಮ್, ಮಾರ್ಗ ಮತ್ತು ಕೆಲಸದ ಮೊದಲು → ನಂತರದ ಸಾಕ್ಷ್ಯ',
  },
  fleet_optimizeBtn: {
    en: 'Optimize Shortest Collection Route',
    kn: 'ಕಡಿಮೆ ದೂರದ ಸಂಗ್ರಹ ಮಾರ್ಗ ಹುಡುಕಿ',
  },
  fleet_verifyCleaned: {
    en: 'Verify & Mark Cleaned',
    kn: 'ಪರಿಶೀಲಿಸಿ ಸ್ವಚ್ಛವೆಂದು ಗುರುತಿಸಿ',
  },
  audit_title: { en: 'Public Audit (Open)', kn: 'ಸಾರ್ವಜನಿಕ ಲೆಕ್ಕಪರಿಶೋಧನೆ' },
  audit_subtitle: {
    en: 'Zero-login visual proof ledger, ward ratings & GPS payout audit',
    kn: 'ದೃಶ್ಯ ಸಾಕ್ಷ್ಯ ದಾಖಲೆ, ವಾರ್ಡ್ ರೇಟಿಂಗ್ ಮತ್ತು GPS ಪಾವತಿ ಲೆಕ್ಕಪರಿಶೋಧನೆ',
  },
  command_title: { en: 'Govt Command', kn: 'ಸರ್ಕಾರಿ ಕಮಾಂಡ್' },
  command_subtitle: {
    en: 'DBSCAN bins, workforce deficit simulator & road-cut moratorium',
    kn: 'ಸ್ಮಾರ್ಟ್ ಬಿನ್ ಕ್ಲಸ್ಟರ್, ಸಿಬ್ಬಂದಿ ಕೊರತೆ ಮತ್ತು ರಸ್ತೆ ಅಗೆತ ನಿಷೇಧ',
  },
  command_playbooks: {
    en: '3 Cited Playbooks for Human Officer Approval',
    kn: 'ಅಧಿಕಾರಿ ಅನುಮೋದನೆಗಾಗಿ 3 ಉಲ್ಲೇಖಿತ ಜಾಗತಿಕ ಕಾರ್ಯತಂತ್ರಗಳು',
  },
  analyst_title: { en: 'Civic Data Analyst', kn: 'ನಾಗರಿಕ ಡೇಟಾ ವಿಶ್ಲೇಷಕ' },
  analyst_subtitle: {
    en: 'Live Bengaluru telemetry, global playbooks & action dossier',
    kn: 'ಬೆಂಗಳೂರು ನೇರ ಅಂಕಿಅಂಶಗಳು, ಕಾರ್ಯತಂತ್ರಗಳು ಮತ್ತು ವರದಿ',
  },
};

/**
 * Translates a dictionary key according to langMode: 'EN' | 'KN' | 'BILINGUAL'.
 */
export function tr(key, langMode = 'BILINGUAL', fallbackEn = '') {
  const entry = DICT[key];
  if (!entry) return fallbackEn || key;
  if (langMode === 'EN') return entry.en;
  if (langMode === 'KN') return entry.kn;
  if (entry.en === entry.kn) return entry.en;
  return `${entry.en} · ${entry.kn}`;
}

export function trPair(enText, knText, langMode = 'BILINGUAL') {
  if (langMode === 'EN') return enText;
  if (langMode === 'KN') return knText;
  return `${enText} · ${knText}`;
}
