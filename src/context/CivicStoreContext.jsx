import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react';
import {
  collection,
  doc,
  limit,
  onSnapshot,
  orderBy,
  query,
  setDoc,
} from 'firebase/firestore';
import {
  BENGALURU_WARDS_GEO,
  createCivicPhotoUri,
  createSampleFieldReports,
  STREET_PRESETS,
} from '../data/bengaluruSeed';
import {
  db,
  ensureFirebaseSession,
  getLastFirebaseAuthError,
  isFirebaseConfigured,
  stripUndefinedFields,
} from '../lib/firebase';
import {
  computeDynamicWardAllocations,
  computeInfrastructurePins,
  getLocalDateKey,
  getLocalIsoTimestamp,
  scoreToSeverity,
  severityToScore,
} from '../utils/spatial';
import {
  isValidCoordPair,
  safeCreateBroadcastChannel,
  safeId,
  safeRandomHex,
  safeStorageGet,
  safeStorageRemove,
  safeStorageSet,
} from '../utils/mobileSafe';

export const CIVIC_STORAGE_KEY = 'nammacivic_os_store_v2';
export const LEGACY_STORAGE_KEY = 'nammacivic_os_state_v1';
export const DEVICE_PROFILE_KEY = 'nammacivic_device_profile_v1';
export const USER_ROLE_STORAGE_KEY = 'nammacivic_user_role_v1';
const SYNC_CHANNEL_NAME = 'nammacivic_os_sync_v2';

export const BENGALURU_CENTER = [12.932, 77.592];
export const BENGALURU_DEFAULT_ZOOM = 12;

export const CITIZEN_TABS = [
  { id: 'CITIZEN', label: 'Report Home' },
  { id: 'AUDIT', label: 'Public Audit' },
];

export const BBMP_FLEET_TABS = [
  { id: 'FLEET', label: 'BBMP Fleet' },
  { id: 'VEHICLE_CAM', label: 'Vehicle Live AI' },
  { id: 'AUDIT', label: 'Public Audit' },
];

export const GOVT_COMMAND_TABS = [
  { id: 'COMMAND', label: 'Govt Command' },
  { id: 'ANALYST', label: 'Data Analyst' },
  { id: 'FLEET', label: 'BBMP Fleet' },
  { id: 'VEHICLE_CAM', label: 'Vehicle Live AI' },
  { id: 'AUDIT', label: 'Public Audit' },
];

export const OFFICIAL_TABS = GOVT_COMMAND_TABS;
export const ROLES = GOVT_COMMAND_TABS;

export function getTabsForPersona(persona) {
  if (persona === 'GOVT_COMMAND') return GOVT_COMMAND_TABS;
  if (persona === 'BBMP_FLEET') return BBMP_FLEET_TABS;
  return CITIZEN_TABS;
}

export function getDefaultTabForPersona(persona) {
  if (persona === 'GOVT_COMMAND') return 'COMMAND';
  if (persona === 'BBMP_FLEET') return 'FLEET';
  return 'CITIZEN';
}

const ALLOWED_REPORT_CLOUD_FIELDS = [
  'id',
  'authorUid',
  'lat',
  'lng',
  'address',
  'streetName',
  'ward',
  'wardNumber',
  'category',
  'severity',
  'severityScore',
  'severityReason',
  'description',
  'photoUrl',
  'beforePhoto',
  'corroborationPhotos',
  'afterPhoto',
  'rejectionPhoto',
  'rejectionReason',
  'status',
  'source',
  'timestamp',
  'createdAt',
  'resolvedAt',
  'confirmations',
  'upvotes',
  'confidence',
  'agency',
  'slaHoursRemaining',
  'officerEmail',
  'imageHash',
  'binId',
  'voiceTranscript',
  'voiceNoteTranscript',
  'voiceDurationSec',
  'escalatedToCouncillorCount',
  'sealedEvidence',
  'sealedStatus',
  'independentSignals',
  'feeTierSelected',
  'demandedAmountInr',
  'verificationMeta',
  'recurrenceCount',
  'chronicWatchlist',
  'lastRecurrenceCheck',
  'syncStatus',
  'syncedFromOfflineQueue',
  'syncedAt',
  'queuedAt',
  'updatedAt',
  'updatedByUid',
  'gpsSource',
  'accuracyMeters',
  'capturedAtIso',
  'aiNoticeDraft',
  'createdByDeviceId',
  'createdByName',
];

const MAX_REPORT_DOC_PHOTO_CHARS = 880000;

function toSafeString(val, fallback = '', maxLen = 240) {
  if (typeof val === 'string') return val.slice(0, maxLen);
  if (typeof val === 'number' && Number.isFinite(val)) return String(val).slice(0, maxLen);
  return fallback;
}

export function normalizeBwgLog(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  const wetKg = Math.max(0, Number(raw.wetKg) || 0);
  const dryKg = Math.max(0, Number(raw.dryKg) || 0);
  const sanitaryKg = Math.max(0, Number(raw.sanitaryKg) || 0);
  const specialKg = Math.max(0, Number(raw.specialKg) || 0);
  return {
    id: toSafeString(raw.id, safeId('bwg'), 80),
    complexName: toSafeString(raw.complexName, 'Apartment Complex BWG', 140),
    ward: toSafeString(raw.ward, 'Mahadevapura', 100),
    wetKg,
    dryKg,
    sanitaryKg,
    specialKg,
    status: toSafeString(raw.status, 'COMPLIANT_4_STREAM', 60),
    loggedAt: toSafeString(raw.loggedAt, getLocalIsoTimestamp(), 64),
    createdByDeviceId: toSafeString(raw.createdByDeviceId, '', 80) || undefined,
    authorUid: toSafeString(raw.authorUid, '', 80) || undefined,
  };
}

export function normalizeReport(raw) {
  if (!raw || typeof raw !== 'object' || !raw.id) return null;
  const hasCoords = isValidCoordPair(raw.lat, raw.lng);
  const lat = hasCoords ? Number(raw.lat) : 12.9716;
  const lng = hasCoords ? Number(raw.lng) : 77.6412;
  const address = toSafeString(
    raw.address || raw.streetName,
    'Bengaluru Pin',
    240,
  );
  const ward = toSafeString(raw.ward, 'Mahadevapura', 100);
  const wardMeta = BENGALURU_WARDS_GEO.find((w) => w.wardName === ward);
  const wardNumber =
    typeof raw.wardNumber === 'number' && Number.isFinite(raw.wardNumber)
      ? raw.wardNumber
      : typeof raw.wardNumber === 'string' && raw.wardNumber.trim()
        ? raw.wardNumber.trim().slice(0, 24)
        : wardMeta?.wardNumber ?? 'LIVE';

  let status = toSafeString(raw.status, 'OPEN', 32);
  if (status === 'VERIFIED_CLEAN') status = 'RESOLVED';
  if (!['OPEN', 'IN_PROGRESS', 'RESOLVED', 'REJECTED_MIXED'].includes(status)) {
    status = 'OPEN';
  }

  const photoUrl =
    typeof raw.photoUrl === 'string' && raw.photoUrl.length > 0
      ? raw.photoUrl
      : typeof raw.beforePhoto === 'string' && raw.beforePhoto.length > 0
        ? raw.beforePhoto
        : null;
  const afterPhoto =
    typeof raw.afterPhoto === 'string' && raw.afterPhoto.length > 0
      ? raw.afterPhoto
      : null;
  const rejectionPhoto =
    typeof raw.rejectionPhoto === 'string' && raw.rejectionPhoto.length > 0
      ? raw.rejectionPhoto
      : null;

  const timestamp = toSafeString(raw.timestamp || raw.createdAt, getLocalIsoTimestamp(), 64);
  const severity =
    raw.severity === 'LOW' || raw.severity === 'MEDIUM' || raw.severity === 'HIGH'
      ? raw.severity
      : scoreToSeverity(raw.severityScore);
  const parsedScore = Number(raw.severityScore);
  const severityScore = Number.isFinite(parsedScore)
    ? parsedScore
    : severityToScore(severity);

  const rawConf = Number(raw.confirmations ?? raw.upvotes ?? 1);
  const confirmations = Number.isFinite(rawConf) ? Math.max(1, Math.round(rawConf)) : 1;
  const source =
    raw.source === 'BBMP_VEHICLE_LIVE_AI' || raw.source === 'CAMERA_FLAGGED'
      ? 'BBMP_VEHICLE_LIVE_AI'
      : 'CITIZEN';

  const rawSla = Number(raw.slaHoursRemaining ?? 12);
  const slaHoursRemaining =
    status === 'RESOLVED' ? 0 : Number.isFinite(rawSla) ? Math.max(0, rawSla) : 12;

  const rawEsc = Number(raw.escalatedToCouncillorCount || 0);
  const escalatedToCouncillorCount = Number.isFinite(rawEsc) ? Math.max(0, rawEsc) : 0;

  const cleanCorroborations = Array.isArray(raw.corroborationPhotos)
    ? raw.corroborationPhotos
        .filter((c) => c && typeof c === 'object' && typeof c.photoUrl === 'string' && c.photoUrl.length > 0)
        .map((c, idx) => ({
          id: toSafeString(c.id, `cor-${idx}`, 80),
          photoUrl: c.photoUrl,
          imageHash: toSafeString(c.imageHash, '', 80) || null,
          addedAt: toSafeString(c.addedAt, timestamp, 64),
          addedByDeviceId: toSafeString(c.addedByDeviceId, '', 80) || null,
          addedByName: toSafeString(c.addedByName, 'Citizen', 80),
          gpsSource: toSafeString(c.gpsSource, '', 40) || null,
          lat: isValidCoordPair(c.lat, c.lng) ? Number(c.lat) : null,
          lng: isValidCoordPair(c.lat, c.lng) ? Number(c.lng) : null,
        }))
    : undefined;

  return {
    ...raw,
    id: toSafeString(raw.id, safeId('nc'), 80),
    lat,
    lng,
    address,
    streetName: address,
    ward,
    wardNumber,
    category: toSafeString(raw.category, 'BLACKSPOT', 60),
    severity,
    severityScore,
    severityReason: toSafeString(raw.severityReason, '', 500) || null,
    description: toSafeString(raw.description, '', 500) || undefined,
    rejectionReason: toSafeString(raw.rejectionReason, '', 400) || null,
    binId: toSafeString(raw.binId, '', 80) || null,
    voiceTranscript: toSafeString(raw.voiceTranscript, '', 400) || null,
    imageHash: toSafeString(raw.imageHash, '', 80) || undefined,
    gpsSource: toSafeString(raw.gpsSource, '', 40) || undefined,
    photoUrl,
    beforePhoto: photoUrl,
    afterPhoto,
    rejectionPhoto,
    corroborationPhotos: cleanCorroborations,
    status,
    source,
    timestamp,
    createdAt: timestamp,
    resolvedAt: toSafeString(raw.resolvedAt, '', 64) || null,
    confirmations,
    upvotes: confirmations,
    agency: toSafeString(raw.agency, 'BBMP', 40),
    slaHoursRemaining,
    escalatedToCouncillorCount,
    officerEmail:
      toSafeString(raw.officerEmail, '', 120) ||
      `si.${ward.toLowerCase().replace(/\s+/g, '')}${wardNumber}@bbmp.gov.in`,
  };
}

function trimCorroborationPhotosForBudget(corroborationPhotos, basePhotoChars = 0) {
  if (!Array.isArray(corroborationPhotos) || corroborationPhotos.length === 0) {
    return [];
  }
  const valid = corroborationPhotos.filter(
    (item) => item && typeof item.photoUrl === 'string' && item.photoUrl.length > 0,
  );
  let remaining = Math.max(0, MAX_REPORT_DOC_PHOTO_CHARS - basePhotoChars);
  const keptNewestFirst = [];
  for (let i = valid.length - 1; i >= 0 && keptNewestFirst.length < 4; i -= 1) {
    const entry = valid[i];
    if (entry.photoUrl.length <= remaining) {
      keptNewestFirst.push(entry);
      remaining -= entry.photoUrl.length;
    }
  }
  return keptNewestFirst.reverse();
}

function sanitizeReportPayload(record, userUid, { isCreate = false } = {}) {
  const safeAuthorUid =
    !isCreate &&
    record.authorUid &&
    record.authorUid !== 'local' &&
    record.authorUid !== 'anon'
      ? record.authorUid
      : userUid;

  const normalized = normalizeReport(record);
  const raw = {
    ...normalized,
    authorUid: safeAuthorUid,
  };

  const basePhotoChars =
    (typeof raw.photoUrl === 'string' ? raw.photoUrl.length : 0) +
    (typeof raw.afterPhoto === 'string' ? raw.afterPhoto.length : 0) +
    (typeof raw.rejectionPhoto === 'string' ? raw.rejectionPhoto.length : 0);

  const picked = {};
  for (const key of ALLOWED_REPORT_CLOUD_FIELDS) {
    if (key === 'beforePhoto' || key === 'photoUrl') {
      if (typeof raw.photoUrl === 'string' && raw.photoUrl.length > 0) {
        picked[key] = raw.photoUrl;
      }
      continue;
    }
    if (key === 'corroborationPhotos') {
      if (Array.isArray(raw.corroborationPhotos)) {
        const trimmed = trimCorroborationPhotosForBudget(
          raw.corroborationPhotos,
          basePhotoChars,
        );
        if (trimmed.length > 0) {
          picked.corroborationPhotos = trimmed;
        }
      }
      continue;
    }
    if (raw[key] !== undefined) {
      picked[key] = raw[key];
    }
  }
  return stripUndefinedFields(picked);
}

function loadOrCreateDeviceProfile() {
  try {
    const raw = safeStorageGet(DEVICE_PROFILE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed?.deviceId && parsed?.alias) return parsed;
    }
  } catch {
    // Ignore storage errors
  }
  const hex = safeRandomHex(4);
  const profile = {
    deviceId: `BLR-${hex}`,
    alias: `Citizen #${hex}`,
    createdAt: new Date().toISOString(),
  };
  safeStorageSet(DEVICE_PROFILE_KEY, JSON.stringify(profile));
  return profile;
}

function loadSavedPersona() {
  const saved = safeStorageGet(USER_ROLE_STORAGE_KEY);
  if (saved === 'CITIZEN' || saved === 'BBMP_FLEET' || saved === 'GOVT_COMMAND') {
    return saved;
  }
  if (saved === 'OFFICIAL') return 'GOVT_COMMAND';
  return null;
}

function getEmptyStoreState() {
  return {
    reports: [],
    bwgLogs: [],
    streetCheckIns: {},
    approvedClusterIds: [],
    offlineQueue: [],
    extortionDailyLog: null,
    authSession: null,
  };
}

function loadPersistedState() {
  try {
    let raw = safeStorageGet(CIVIC_STORAGE_KEY);
    if (!raw) {
      const legacyRaw = safeStorageGet(LEGACY_STORAGE_KEY);
      if (legacyRaw) {
        try {
          const legacyParsed = JSON.parse(legacyRaw);
          if (legacyParsed && Array.isArray(legacyParsed.reports)) {
            raw = legacyRaw;
          }
        } catch {
          safeStorageRemove(LEGACY_STORAGE_KEY);
        }
      }
    }
    if (!raw) return getEmptyStoreState();
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.reports)) {
      return getEmptyStoreState();
    }
    return {
      reports: parsed.reports.map(normalizeReport).filter(Boolean),
      bwgLogs: Array.isArray(parsed.bwgLogs)
        ? parsed.bwgLogs.map(normalizeBwgLog).filter(Boolean)
        : [],
      streetCheckIns:
        parsed.streetCheckIns && typeof parsed.streetCheckIns === 'object'
          ? parsed.streetCheckIns
          : {},
      approvedClusterIds: Array.isArray(parsed.approvedClusterIds)
        ? parsed.approvedClusterIds.filter((id) => typeof id === 'string')
        : [],
      offlineQueue: [],
      extortionDailyLog:
        parsed.extortionDailyLog && typeof parsed.extortionDailyLog === 'object'
          ? parsed.extortionDailyLog
          : null,
      authSession:
        parsed.authSession && typeof parsed.authSession === 'object'
          ? parsed.authSession
          : null,
    };
  } catch {
    safeStorageRemove(CIVIC_STORAGE_KEY);
    return getEmptyStoreState();
  }
}

function mergeByIdDesc(incomingItems, existingItems, dateField = 'timestamp') {
  const byId = new Map();
  for (const item of existingItems) {
    if (item?.id) byId.set(item.id, item);
  }
  for (const item of incomingItems) {
    if (!item?.id) continue;
    const prev = byId.get(item.id);
    if (prev) {
      const merged = { ...item };
      if (!merged.photoUrl && prev.photoUrl) {
        merged.photoUrl = prev.photoUrl;
        merged.beforePhoto = prev.photoUrl;
      }
      if (
        (!Array.isArray(merged.corroborationPhotos) ||
          merged.corroborationPhotos.length === 0) &&
        Array.isArray(prev.corroborationPhotos) &&
        prev.corroborationPhotos.length > 0
      ) {
        merged.corroborationPhotos = prev.corroborationPhotos;
      }
      byId.set(item.id, merged);
    } else {
      byId.set(item.id, item);
    }
  }
  return Array.from(byId.values()).sort((a, b) => {
    const tA = new Date(a?.[dateField] || a?.createdAt || 0).getTime() || 0;
    const tB = new Date(b?.[dateField] || b?.createdAt || 0).getTime() || 0;
    return tB - tA;
  });
}

const CivicStoreContext = createContext(null);

export function CivicStoreProvider({ children }) {
  const [civicState, setCivicState] = useState(loadPersistedState);
  const [userPersona, setUserPersona] = useState(loadSavedPersona); // 'CITIZEN' | 'BBMP_FLEET' | 'GOVT_COMMAND' | null
  const [activeRole, setActiveRoleState] = useState(() =>
    getDefaultTabForPersona(loadSavedPersona()),
  );

  const [deviceProfile] = useState(loadOrCreateDeviceProfile);
  const tabIdRef = useRef(safeRandomHex(6));
  const [firebaseUid, setFirebaseUid] = useState(null);
  const [cloudSyncState, setCloudSyncState] = useState(
    isFirebaseConfigured ? 'CONNECTING' : 'LOCAL_TAB_SYNC',
  );
  const [cloudSyncError, setCloudSyncError] = useState(null);
  const reportsRef = useRef(civicState.reports);
  useEffect(() => {
    reportsRef.current = civicState.reports;
  }, [civicState.reports]);

  const wards = useMemo(() => BENGALURU_WARDS_GEO, []);
  const [selectedWard, setSelectedWard] = useState('ALL');
  const [selectedEntity, setSelectedEntity] = useState(null);
  const [mapFocus, setMapFocus] = useState({
    center: BENGALURU_CENTER,
    zoom: BENGALURU_DEFAULT_ZOOM,
    nonce: 0,
  });
  const [mapLayers, setMapLayers] = useState({
    reports: true,
    clusters: true,
    workerRoute: true,
  });
  const [isCopilotOpen, setIsCopilotOpen] = useState(false);
  const [isPhoneQrOpen, setIsPhoneQrOpen] = useState(false);
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [mobileView, setMobileView] = useState('PANEL');
  const [undoRevision, setUndoRevision] = useState(0);
  const [selectedStreetId, setSelectedStreetId] = useState(
    STREET_PRESETS[0].id,
  );
  const [citizenDraftPin, setCitizenDraftPin] = useState(null);
  const [liveUserLocation, setLiveUserLocation] = useState(null);
  const [workerTargetRoute, setWorkerTargetRoute] = useState(null);
  const [mapBounds, setMapBounds] = useState(null);
  const [isReportDrawerOpen, setIsReportDrawerOpen] = useState(false);
  const [undoToast, setUndoToast] = useState(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [mapViewportBounds, setMapViewportBounds] = useState(null);
  const [filterByMapBounds, setFilterByMapBounds] = useState(false);
  const [baseMapStyle, setBaseMapStyle] = useState('DEFAULT');
  const [showSatLabels, setShowSatLabels] = useState(true);
  const [councillorModalTarget, setCouncillorModalTarget] = useState(null);
  const [langMode, setLangMode] = useState(() => {
    const saved = safeStorageGet('nammacivic_lang_mode');
    if (saved === 'EN' || saved === 'KN') return saved;
    return 'EN';
  });
  const [browserOnline, setBrowserOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [simulatedOffline, setSimulatedOffline] = useState(false);
  const effectiveOnline = browserOnline && !simulatedOffline;

  const allowedTabs = useMemo(
    () => getTabsForPersona(userPersona),
    [userPersona],
  );

  const setActiveRole = useCallback(
    (nextTab) => {
      const allowedIds = getTabsForPersona(userPersona).map((t) => t.id);
      if (allowedIds.includes(nextTab)) {
        setActiveRoleState(nextTab);
      } else {
        setActiveRoleState(allowedIds[0]);
      }
    },
    [userPersona],
  );

  const selectPersona = useCallback((persona) => {
    if (
      persona !== 'CITIZEN' &&
      persona !== 'BBMP_FLEET' &&
      persona !== 'GOVT_COMMAND'
    ) {
      return;
    }
    safeStorageSet(USER_ROLE_STORAGE_KEY, persona);
    setUserPersona(persona);
    setActiveRoleState(getDefaultTabForPersona(persona));
    setMobileView('PANEL');
  }, []);

  const switchPersona = useCallback(
    (targetPersona) => {
      if (targetPersona) {
        selectPersona(targetPersona);
        return;
      }
      const order = ['CITIZEN', 'BBMP_FLEET', 'GOVT_COMMAND'];
      const next = order[(order.indexOf(userPersona) + 1) % order.length];
      selectPersona(next);
    },
    [userPersona, selectPersona],
  );

  const reportFirestoreError = useCallback(({ operation, path, error }) => {
    const errCode = error?.code || 'firestore-error';
    const errMsg = error?.message || 'Firestore operation failed';
    const detail = `${errCode}: ${errMsg} | op=${operation} | path=${path}`;
    console.error('[NammaCivic Cloud Sync Failed]', detail, error);
    setCloudSyncError(detail);
    return detail;
  }, []);

  const syncReportToCloud = useCallback(
    async (record, { isCreate = false } = {}) => {
      if (!isFirebaseConfigured || !db || !effectiveOnline || !record?.id) {
        return false;
      }
      try {
        const user = await ensureFirebaseSession();
        if (!user?.uid) {
          setCloudSyncState('AUTH_REQUIRED');
          setCloudSyncError(
            getLastFirebaseAuthError() ||
              'Enable Anonymous Sign-In in Firebase Console to sync across devices.',
          );
          return false;
        }
        if (!firebaseUid) setFirebaseUid(user.uid);
        const enriched = {
          ...record,
          createdByDeviceId: record.createdByDeviceId || deviceProfile.deviceId,
          createdByName:
            record.createdByName ||
            civicState.authSession?.name ||
            deviceProfile.alias,
          syncedAt: record.syncedAt || getLocalIsoTimestamp(),
        };
        const payload = sanitizeReportPayload(enriched, user.uid, { isCreate });
        const docRef = doc(db, 'civic_reports', record.id);
        await setDoc(docRef, payload, isCreate ? undefined : { merge: true });
        setCloudSyncState('CLOUD_LIVE');
        setCloudSyncError(null);
        return true;
      } catch (err) {
        setCloudSyncState('WRITE_ERROR');
        reportFirestoreError({
          operation: isCreate ? 'setDoc (create)' : 'setDoc (merge)',
          path: `civic_reports/${record.id}`,
          error: err,
        });
        return false;
      }
    },
    [
      effectiveOnline,
      firebaseUid,
      deviceProfile,
      civicState.authSession,
      reportFirestoreError,
    ],
  );

  const syncBwgToCloud = useCallback(
    async (record) => {
      if (!isFirebaseConfigured || !db || !effectiveOnline || !record?.id) {
        return false;
      }
      try {
        const user = await ensureFirebaseSession();
        if (!user?.uid) return false;
        const payload = stripUndefinedFields({
          ...record,
          authorUid: user.uid,
          createdByDeviceId: deviceProfile.deviceId,
        });
        await setDoc(doc(db, 'civic_bwg_logs', record.id), payload, {
          merge: true,
        });
        return true;
      } catch (err) {
        reportFirestoreError({
          operation: 'setDoc (merge)',
          path: `civic_bwg_logs/${record.id}`,
          error: err,
        });
        return false;
      }
    },
    [effectiveOnline, deviceProfile.deviceId, reportFirestoreError],
  );

  const syncSharedDocToCloud = useCallback(
    async (docId, payload) => {
      if (!isFirebaseConfigured || !db || !effectiveOnline) return false;
      try {
        const user = await ensureFirebaseSession();
        if (!user?.uid) return false;
        const fullPayload = stripUndefinedFields({
          ...payload,
          updatedAt: getLocalIsoTimestamp(),
          updatedByUid: user.uid,
        });
        await setDoc(doc(db, 'civic_shared_state', docId), fullPayload, {
          merge: true,
        });
        return true;
      } catch (err) {
        reportFirestoreError({
          operation: 'setDoc (merge)',
          path: `civic_shared_state/${docId}`,
          error: err,
        });
        return false;
      }
    },
    [effectiveOnline, reportFirestoreError],
  );

  const broadcastStateSync = useCallback((patch) => {
    const ch = safeCreateBroadcastChannel(SYNC_CHANNEL_NAME);
    if (!ch) return;
    try {
      ch.postMessage({ tabId: tabIdRef.current, patch });
    } catch {
      // Ignore BroadcastChannel postMessage errors
    } finally {
      try {
        ch.close();
      } catch {
        // Ignore close errors
      }
    }
  }, []);

  useEffect(() => {
    safeStorageSet('nammacivic_lang_mode', langMode);
  }, [langMode]);

  useEffect(() => {
    try {
      const serialized = JSON.stringify(civicState);
      if (!safeStorageSet(CIVIC_STORAGE_KEY, serialized)) {
        // Quota exceeded on mobile (tier 1): trim corroborationPhotos & older binary photos
        const compactState = {
          ...civicState,
          reports: civicState.reports.slice(0, 60).map((r, idx) => ({
            ...r,
            corroborationPhotos: undefined,
            afterPhoto: idx < 10 ? r.afterPhoto : null,
            photoUrl: idx < 15 ? r.photoUrl : null,
            beforePhoto: idx < 15 ? r.beforePhoto : null,
          })),
        };
        if (!safeStorageSet(CIVIC_STORAGE_KEY, JSON.stringify(compactState))) {
          // Tier 2: save essential metadata without inline binary photos so reports never vanish
          const metaOnlyState = {
            ...civicState,
            reports: civicState.reports.slice(0, 80).map((r) => ({
              ...r,
              corroborationPhotos: undefined,
              afterPhoto: null,
              photoUrl: null,
              beforePhoto: null,
              rejectionPhoto: null,
            })),
          };
          safeStorageSet(CIVIC_STORAGE_KEY, JSON.stringify(metaOnlyState));
        }
      }
    } catch {
      // Ignore serialization / quota errors
    }
  }, [civicState]);

  useEffect(() => {
    if (typeof window === 'undefined') return undefined;
    let channel = null;

    const applyPatch = (patch) => {
      if (!patch || typeof patch !== 'object') return;
      setCivicState((prev) => ({
        ...prev,
        reports: Array.isArray(patch.reports)
          ? mergeByIdDesc(
              patch.reports.map(normalizeReport).filter(Boolean),
              prev.reports,
              'timestamp',
            )
          : prev.reports,
        bwgLogs: Array.isArray(patch.bwgLogs)
          ? mergeByIdDesc(
              patch.bwgLogs.map(normalizeBwgLog).filter(Boolean),
              prev.bwgLogs,
              'loggedAt',
            )
          : prev.bwgLogs,
        approvedClusterIds: Array.isArray(patch.approvedClusterIds)
          ? Array.from(
              new Set([
                ...(prev.approvedClusterIds || []),
                ...patch.approvedClusterIds,
              ]),
            )
          : prev.approvedClusterIds,
        streetCheckIns: patch.streetCheckIns
          ? { ...(prev.streetCheckIns || {}), ...patch.streetCheckIns }
          : prev.streetCheckIns,
      }));
    };

    channel = safeCreateBroadcastChannel(SYNC_CHANNEL_NAME);
    if (channel) {
      try {
        channel.onmessage = (event) => {
          if (event.data?.tabId === tabIdRef.current) return;
          applyPatch(event.data?.patch);
        };
      } catch {
        // Ignore restricted BroadcastChannel listener
      }
    }

    const onStorage = (event) => {
      if (event.key !== CIVIC_STORAGE_KEY || !event.newValue) return;
      try {
        applyPatch(JSON.parse(event.newValue));
      } catch {
        // Ignore malformed payload
      }
    };
    window.addEventListener('storage', onStorage);

    return () => {
      try {
        if (channel) channel.close();
      } catch {
        // Ignore BroadcastChannel close error
      }
      window.removeEventListener('storage', onStorage);
    };
  }, []);

  // Firestore real-time subscription (NO dummy auto-seeding, safe local fallback on mobile errors)
  useEffect(() => {
    if (!isFirebaseConfigured || !db || !effectiveOnline) {
      return undefined;
    }

    let unsubReports = () => {};
    let unsubBwg = () => {};
    let unsubShared = () => {};
    let cancelled = false;

    ensureFirebaseSession()
      .then((user) => {
        if (cancelled) return;
        if (user?.uid) {
          setFirebaseUid(user.uid);
          setCloudSyncState('CLOUD_LIVE');
          setCloudSyncError(null);
        } else {
          setCloudSyncState('LOCAL_TAB_SYNC');
          setCloudSyncError(
            getLastFirebaseAuthError() ||
              'Cloud sync unavailable — saved locally on device.',
          );
          return;
        }

        try {
          const reportsQ = query(
            collection(db, 'civic_reports'),
            orderBy('createdAt', 'desc'),
            limit(200),
          );
          unsubReports = onSnapshot(
            reportsQ,
            (snapshot) => {
              const remoteReports = snapshot.docs
                .map((d) => normalizeReport({ ...d.data(), id: d.id }))
                .filter(Boolean);
              if (remoteReports.length > 0) {
                setCivicState((prev) => ({
                  ...prev,
                  reports: mergeByIdDesc(remoteReports, prev.reports, 'timestamp'),
                }));
              }
              setCloudSyncState('CLOUD_LIVE');
            },
            (err) => {
              setCloudSyncState('LOCAL_TAB_SYNC');
              reportFirestoreError({
                operation: 'onSnapshot (query)',
                path: 'civic_reports',
                error: err,
              });
            },
          );

          const bwgQ = query(
            collection(db, 'civic_bwg_logs'),
            orderBy('loggedAt', 'desc'),
            limit(100),
          );
          unsubBwg = onSnapshot(
            bwgQ,
            (snapshot) => {
              const remoteBwg = snapshot.docs
                .map((d) => normalizeBwgLog({ ...d.data(), id: d.id }))
                .filter(Boolean);
              if (remoteBwg.length > 0) {
                setCivicState((prev) => ({
                  ...prev,
                  bwgLogs: mergeByIdDesc(remoteBwg, prev.bwgLogs, 'loggedAt'),
                }));
              }
            },
            () => {
              setCloudSyncState('LOCAL_TAB_SYNC');
            },
          );

          unsubShared = onSnapshot(
            collection(db, 'civic_shared_state'),
            (snapshot) => {
              snapshot.docs.forEach((docSnap) => {
                const data = docSnap.data();
                if (docSnap.id === 'clusters' && Array.isArray(data?.approvedClusterIds)) {
                  setCivicState((prev) => ({
                    ...prev,
                    approvedClusterIds: Array.from(
                      new Set([
                        ...(prev.approvedClusterIds || []),
                        ...data.approvedClusterIds,
                      ]),
                    ),
                  }));
                }
                if (docSnap.id === 'wardCheckIns' && data?.streetCheckIns) {
                  setCivicState((prev) => ({
                    ...prev,
                    streetCheckIns: {
                      ...(prev.streetCheckIns || {}),
                      ...data.streetCheckIns,
                    },
                  }));
                }
              });
            },
            () => {
              setCloudSyncState('LOCAL_TAB_SYNC');
            },
          );
        } catch (err) {
          setCloudSyncState('LOCAL_TAB_SYNC');
          reportFirestoreError({
            operation: 'subscribe (firestore)',
            path: 'civic_reports',
            error: err,
          });
        }
      })
      .catch(() => {
        if (!cancelled) {
          setCloudSyncState('LOCAL_TAB_SYNC');
        }
      });

    return () => {
      cancelled = true;
      try { unsubReports(); } catch {}
      try { unsubBwg(); } catch {}
      try { unsubShared(); } catch {}
    };
  }, [effectiveOnline, reportFirestoreError]);

  const flushQueueNow = useCallback(() => {
    const pending = civicState.offlineQueue || [];
    const queuedCount = pending.length;
    if (queuedCount === 0) return 0;
    const syncedAt = getLocalIsoTimestamp();
    const syncedRecords = pending
      .map((item) =>
        normalizeReport({
          ...item,
          syncStatus: 'SYNCED',
          syncedFromOfflineQueue: true,
          syncedAt,
        }),
      )
      .filter(Boolean);

    setCivicState((prev) => {
      if ((prev.offlineQueue || []).length === 0) return prev;
      return {
        ...prev,
        reports: [...syncedRecords, ...prev.reports],
        offlineQueue: [],
      };
    });
    syncedRecords.forEach((rec) => syncReportToCloud(rec, { isCreate: true }));
    broadcastStateSync({ reports: syncedRecords });
    setUndoToast({
      id: safeId('offline-sync'),
      message: `Synced ${queuedCount} Offline Report${queuedCount > 1 ? 's' : ''}`,
      detail: 'Evidence packets committed to civic store',
    });
    return queuedCount;
  }, [civicState.offlineQueue, syncReportToCloud, broadcastStateSync]);

  useEffect(() => {
    const handleOnline = () => {
      setBrowserOnline(true);
      if (!simulatedOffline) flushQueueNow();
    };
    const handleOffline = () => setBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [simulatedOffline, flushQueueNow]);

  useEffect(() => {
    if (!undoToast) return undefined;
    const timer = window.setTimeout(() => setUndoToast(null), undoToast.durationMs || 5000);
    return () => window.clearTimeout(timer);
  }, [undoToast]);

  const dismissUndoToast = useCallback(() => setUndoToast(null), []);

  const executeUndo = useCallback(() => {
    if (!undoToast?.onUndo) return;
    undoToast.onUndo();
    setUndoToast(null);
    setUndoRevision((prev) => prev + 1);
  }, [undoToast]);

  // Dynamic @turf/turf infrastructure clustering (BIN_NEEDED >= 2 reports within 150m)
  const infrastructurePins = useMemo(
    () =>
      computeInfrastructurePins(
        civicState.reports,
        civicState.approvedClusterIds || [],
      ),
    [civicState.reports, civicState.approvedClusterIds],
  );

  // Dynamic ward-level vehicle & worker allocation computed from OPEN reports
  const wardAllocations = useMemo(
    () =>
      computeDynamicWardAllocations(
        civicState.reports,
        infrastructurePins,
        wards,
      ),
    [civicState.reports, infrastructurePins, wards],
  );

  const telemetrySummary = useMemo(() => {
    const openReports = civicState.reports.filter((r) => r.status === 'OPEN').length;
    const inProgressReports = civicState.reports.filter(
      (r) => r.status === 'IN_PROGRESS',
    ).length;
    const resolvedReports = civicState.reports.filter(
      (r) => r.status === 'RESOLVED',
    ).length;
    const vehiclesRequired = wardAllocations.reduce(
      (s, w) => s + w.vehiclesRequired,
      0,
    );
    const workersRequired = wardAllocations.reduce(
      (s, w) => s + w.workersRequired,
      0,
    );
    const binsNeeded = infrastructurePins.filter((p) => !p.approved).length;
    const binsApproved = infrastructurePins.filter((p) => p.approved).length;

    return {
      totalReports: civicState.reports.length,
      openReports,
      inProgressReports,
      resolvedReports,
      verifiedClean: resolvedReports,
      vehiclesRequired,
      workersRequired,
      binsPinned: infrastructurePins.length,
      binsNeeded,
      binsApproved,
      clusterCount: infrastructurePins.length,
    };
  }, [civicState.reports, wardAllocations, infrastructurePins]);

  const focusMap = useCallback((center, zoom = 15) => {
    setMapFocus((prev) => ({
      center,
      zoom,
      nonce: (prev?.nonce || 0) + 1,
    }));
  }, []);

  const focusBounds = useCallback((bounds) => {
    if (!bounds) return;
    setMapBounds((prev) => ({
      bounds,
      nonce: (prev?.nonce || 0) + 1,
    }));
  }, []);

  const toggleMapLayer = useCallback((layerKey) => {
    setMapLayers((prev) => ({ ...prev, [layerKey]: !prev[layerKey] }));
  }, []);

  const toggleSimulatedOffline = useCallback(() => {
    const nextOffline = !simulatedOffline;
    setSimulatedOffline(nextOffline);
    if (!nextOffline && browserOnline) flushQueueNow();
  }, [simulatedOffline, browserOnline, flushQueueNow]);

  const flushOfflineQueue = useCallback(() => {
    if (!effectiveOnline) return 0;
    return flushQueueNow();
  }, [effectiveOnline, flushQueueNow]);

  const loadSampleFieldData = useCallback(() => {
    const sampleReports = createSampleFieldReports()
      .map(normalizeReport)
      .filter(Boolean);
    setCivicState((prev) => ({
      ...prev,
      reports: mergeByIdDesc(sampleReports, prev.reports, 'timestamp'),
    }));
    broadcastStateSync({ reports: sampleReports });
    sampleReports.forEach((rep) => syncReportToCloud(rep, { isCreate: true }));
    setUndoToast({
      id: safeId('sample-load'),
      message: `Loaded ${sampleReports.length} Bengaluru Field Reports`,
      detail: 'All maps, clusters, allocations & AI policies computed live',
    });
  }, [broadcastStateSync, syncReportToCloud]);

  const clearAllData = useCallback(() => {
    safeStorageRemove(CIVIC_STORAGE_KEY);
    safeStorageRemove(LEGACY_STORAGE_KEY);
    setCivicState(getEmptyStoreState());
    setSelectedWard('ALL');
    setSelectedEntity(null);
    setCitizenDraftPin(null);
    setWorkerTargetRoute(null);
    setMapBounds(null);
    setIsReportDrawerOpen(false);
    setUndoToast(null);
    setSearchQuery('');
    setFilterByMapBounds(false);
    setCouncillorModalTarget(null);
    setMapFocus((prev) => ({
      center: BENGALURU_CENTER,
      zoom: BENGALURU_DEFAULT_ZOOM,
      nonce: (prev?.nonce || 0) + 1,
    }));
  }, []);

  const confirmExistingReport = useCallback(
    (reportId, options = {}) => {
      const target =
        reportsRef.current?.find((r) => r.id === reportId) ||
        civicState.reports.find((r) => r.id === reportId);
      if (!target) return null;

      const prevConfirmations = target.confirmations || target.upvotes || 1;
      const prevPhoto = target.photoUrl || null;
      const prevCorroborations = Array.isArray(target.corroborationPhotos)
        ? target.corroborationPhotos
        : [];

      const incomingPhoto = options.corroborationPhoto;
      let nextPhoto = target.photoUrl;
      let nextImageHash = target.imageHash;
      let nextCorroborations = prevCorroborations;

      if (
        incomingPhoto &&
        typeof incomingPhoto.photoUrl === 'string' &&
        incomingPhoto.photoUrl.length > 0
      ) {
        if (!target.photoUrl) {
          nextPhoto = incomingPhoto.photoUrl;
          nextImageHash = target.imageHash || incomingPhoto.imageHash || null;
        } else {
          const alreadyAttached =
            target.photoUrl === incomingPhoto.photoUrl ||
            prevCorroborations.some((c) => c?.photoUrl === incomingPhoto.photoUrl);
          if (!alreadyAttached) {
            const addedEntry = {
              id: safeId('cor'),
              photoUrl: incomingPhoto.photoUrl,
              imageHash: incomingPhoto.imageHash || null,
              addedAt: incomingPhoto.capturedAtIso || getLocalIsoTimestamp(),
              addedByDeviceId: deviceProfile.deviceId,
              addedByName: civicState.authSession?.name || deviceProfile.alias,
              gpsSource: incomingPhoto.gpsSource || null,
              lat: incomingPhoto.lat ?? null,
              lng: incomingPhoto.lng ?? null,
            };
            const baseChars =
              (typeof nextPhoto === 'string' ? nextPhoto.length : 0) +
              (typeof target.afterPhoto === 'string' ? target.afterPhoto.length : 0);
            nextCorroborations = trimCorroborationPhotosForBudget(
              [...prevCorroborations, addedEntry],
              baseChars,
            );
          }
        }
      }

      const nextConfirmations = prevConfirmations + 1;
      const updatedRecord = normalizeReport({
        ...target,
        confirmations: nextConfirmations,
        upvotes: nextConfirmations,
        photoUrl: nextPhoto,
        beforePhoto: nextPhoto,
        imageHash: nextImageHash,
        corroborationPhotos: nextCorroborations,
        independentSignals: target.sealedEvidence
          ? nextConfirmations
          : target.independentSignals,
        sealedStatus: target.sealedEvidence
          ? nextConfirmations >= 2
            ? 'UNSEALED_FOR_VIGILANCE'
            : 'SEALED_1_OF_2'
          : target.sealedStatus,
      });

      setCivicState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => (r.id === reportId ? updatedRecord : r)),
      }));

      syncReportToCloud(updatedRecord);
      broadcastStateSync({ reports: [updatedRecord] });

      if (options.enableUndo) {
        setUndoToast({
          id: safeId(`undo-upvote-${reportId}`),
          message:
            options.toastMessage || `Confirmed #${reportId} (+1 priority)`,
          detail: target.address || 'Corroborated existing spot',
          onUndo: () => {
            const reverted = Math.max(1, nextConfirmations - 1);
            const revertedRecord = normalizeReport({
              ...updatedRecord,
              confirmations: reverted,
              upvotes: reverted,
              photoUrl: prevPhoto,
              beforePhoto: prevPhoto,
              corroborationPhotos: prevCorroborations,
            });
            setCivicState((curr) => ({
              ...curr,
              reports: curr.reports.map((r) =>
                r.id === reportId ? revertedRecord : r,
              ),
            }));
            syncReportToCloud(revertedRecord);
            broadcastStateSync({ reports: [revertedRecord] });
          },
        });
      }
      return updatedRecord;
    },
    [
      civicState.reports,
      civicState.authSession,
      deviceProfile,
      syncReportToCloud,
      broadcastStateSync,
    ],
  );

  const addReport = useCallback(
    (reportInput, options = {}) => {
      const timestamp = getLocalIsoTimestamp();
      const newId =
        reportInput.id ||
        `NC-${new Date().getFullYear()}-${safeId('nc').slice(-6).toUpperCase()}`;
      const shouldQueueOffline = Boolean(options.queueIfOffline && !effectiveOnline);

      const record = normalizeReport({
        status: 'OPEN',
        confirmations: 1,
        escalatedToCouncillorCount: 0,
        afterPhoto: null,
        resolvedAt: null,
        slaHoursRemaining: 12,
        rejectionReason: null,
        timestamp,
        createdAt: timestamp,
        createdByDeviceId: deviceProfile.deviceId,
        createdByName: civicState.authSession?.name || deviceProfile.alias,
        authorUid: firebaseUid || 'local',
        syncStatus: shouldQueueOffline ? 'QUEUED_OFFLINE' : 'SYNCED',
        source: reportInput.source || 'CITIZEN',
        ...reportInput,
        id: newId,
      });

      if (shouldQueueOffline) {
        const queuedRecord = {
          ...record,
          queuedAt: timestamp,
          syncStatus: 'QUEUED_OFFLINE',
        };
        setCivicState((prev) => ({
          ...prev,
          offlineQueue: [queuedRecord, ...(prev.offlineQueue || [])],
        }));
        return { ...queuedRecord, queuedOffline: true };
      }

      setCivicState((prev) => ({
        ...prev,
        reports: [record, ...prev.reports],
      }));
      syncReportToCloud(record, { isCreate: true });
      broadcastStateSync({ reports: [record] });
      return { ...record, queuedOffline: false };
    },
    [
      effectiveOnline,
      deviceProfile,
      civicState.authSession,
      firebaseUid,
      syncReportToCloud,
      broadcastStateSync,
    ],
  );

  const todayLocalKey = getLocalDateKey();
  const extortionDailyLimitReached =
    civicState.extortionDailyLog?.dateKey === todayLocalKey &&
    (civicState.extortionDailyLog?.count || 0) >= 1;

  const fileSealedExtortionPacket = useCallback(
    (packetInput) => {
      const todayKey = getLocalDateKey();
      const alreadyFiledToday =
        civicState.extortionDailyLog?.dateKey === todayKey &&
        (civicState.extortionDailyLog?.count || 0) >= 1;

      if (alreadyFiledToday) {
        return {
          blocked: true,
          reason:
            'Daily device rate limit reached (1 sealed packet/day per device).',
        };
      }

      const hashHex = Date.now().toString(16).slice(-12).padStart(16, 'e');
      const timestamp = getLocalIsoTimestamp();
      const shouldQueueOffline = !effectiveOnline;
      const newId = `NC-EXP-${safeId('exp').slice(-6).toUpperCase()}`;

      const record = normalizeReport({
        id: newId,
        category: 'ILLEGAL_FEE',
        ward: packetInput.ward,
        wardNumber: packetInput.wardNumber,
        address: `${packetInput.streetName} · Sealed Evidence Packet`,
        lat: packetInput.lat,
        lng: packetInput.lng,
        status: 'OPEN',
        severity: 'HIGH',
        confirmations: 1,
        sealedEvidence: true,
        sealedStatus: 'SEALED_1_OF_2',
        independentSignals: 1,
        feeTierSelected: packetInput.feeTierSelected,
        demandedAmountInr: packetInput.demandedAmountInr || null,
        voiceNoteTranscript: packetInput.voiceNoteTranscript || null,
        voiceDurationSec: packetInput.voiceDurationSec || 0,
        imageHash: packetInput.imageHash || `phash:${hashHex}`,
        photoUrl:
          packetInput.receiptPhotoUrl ||
          createCivicPhotoUri({
            mode: 'FEE',
            title: `SEALED PACKET · ${packetInput.feeTierSelected}`,
            ward: `WARD ${packetInput.wardNumber} · ${String(packetInput.ward).toUpperCase()}`,
            subtitle: 'OPENS AFTER 2 INDEPENDENT WARD SIGNALS',
            stamp: `SEALED-1/2 · HASH ${hashHex.slice(0, 8)}`,
            accent: '#D97706',
          }),
        agency: 'BBMP',
        timestamp,
        createdByDeviceId: deviceProfile.deviceId,
        createdByName: civicState.authSession?.name || deviceProfile.alias,
        authorUid: firebaseUid || 'local',
        slaHoursRemaining: 24,
        syncStatus: shouldQueueOffline ? 'QUEUED_OFFLINE' : 'SYNCED',
      });

      setCivicState((prev) => ({
        ...prev,
        extortionDailyLog: { dateKey: todayKey, count: 1 },
        offlineQueue: shouldQueueOffline
          ? [{ ...record, queuedAt: timestamp }, ...(prev.offlineQueue || [])]
          : prev.offlineQueue || [],
        reports: shouldQueueOffline ? prev.reports : [record, ...prev.reports],
      }));

      if (!shouldQueueOffline) {
        syncReportToCloud(record, { isCreate: true });
        broadcastStateSync({ reports: [record] });
      }

      return {
        blocked: false,
        report: record,
        queuedOffline: shouldQueueOffline,
      };
    },
    [
      civicState.extortionDailyLog,
      civicState.authSession,
      effectiveOnline,
      deviceProfile,
      firebaseUid,
      syncReportToCloud,
      broadcastStateSync,
    ],
  );

  const resolveReport = useCallback(
    (reportId, { afterPhoto, officerEmail, verificationMeta } = {}) => {
      const resolvedAt = getLocalIsoTimestamp();
      let updatedRecord = null;
      setCivicState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => {
          if (r.id !== reportId) return r;
          updatedRecord = normalizeReport({
            ...r,
            status: 'RESOLVED',
            afterPhoto: afterPhoto ?? r.afterPhoto,
            officerEmail: officerEmail ?? r.officerEmail,
            verificationMeta: verificationMeta ?? r.verificationMeta ?? null,
            resolvedAt,
            slaHoursRemaining: 0,
            rejectionReason: null,
          });
          return updatedRecord;
        }),
      }));
      if (updatedRecord) {
        syncReportToCloud(updatedRecord);
        broadcastStateSync({ reports: [updatedRecord] });
      }
      return updatedRecord;
    },
    [syncReportToCloud, broadcastStateSync],
  );

  const markReportInProgress = useCallback(
    (reportId) => {
      let updatedRecord = null;
      setCivicState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => {
          if (r.id !== reportId || r.status !== 'OPEN') return r;
          updatedRecord = normalizeReport({ ...r, status: 'IN_PROGRESS' });
          return updatedRecord;
        }),
      }));
      if (updatedRecord) {
        syncReportToCloud(updatedRecord);
        broadcastStateSync({ reports: [updatedRecord] });
      }
    },
    [syncReportToCloud, broadcastStateSync],
  );

  const rejectReport = useCallback(
    (reportId, rejectionReason, officerEmail, rejectionPhoto) => {
      const resolvedAt = getLocalIsoTimestamp();
      let updatedRecord = null;
      setCivicState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => {
          if (r.id !== reportId) return r;
          updatedRecord = normalizeReport({
            ...r,
            status: 'REJECTED_MIXED',
            rejectionReason:
              rejectionReason || 'Mixed waste stream requires segregation.',
            rejectionPhoto: rejectionPhoto ?? r.rejectionPhoto ?? null,
            officerEmail: officerEmail ?? r.officerEmail,
            resolvedAt,
            slaHoursRemaining: 0,
          });
          return updatedRecord;
        }),
      }));
      if (updatedRecord) {
        syncReportToCloud(updatedRecord);
        broadcastStateSync({ reports: [updatedRecord] });
      }
    },
    [syncReportToCloud, broadcastStateSync],
  );

  const approveBinCluster = useCallback(
    (clusterId, wardName, anchorStreet) => {
      setCivicState((prev) => {
        const existing = prev.approvedClusterIds || [];
        if (existing.includes(clusterId)) return prev;
        const nextClusters = [...existing, clusterId];
        syncSharedDocToCloud('clusters', { approvedClusterIds: nextClusters });
        broadcastStateSync({ approvedClusterIds: nextClusters });
        return { ...prev, approvedClusterIds: nextClusters };
      });

      setUndoToast({
        id: safeId(`undo-bin-${clusterId}`),
        message: `Approved Smart Bin at ${anchorStreet || wardName}`,
        detail: `${wardName} dustbin pin marked BIN_APPROVED`,
        onUndo: () => {
          setCivicState((curr) => ({
            ...curr,
            approvedClusterIds: (curr.approvedClusterIds || []).filter(
              (id) => id !== clusterId,
            ),
          }));
        },
      });
    },
    [syncSharedDocToCloud, broadcastStateSync],
  );

  const relapseReport = useCallback(
    (reportId, windowLabel = '30-Day') => {
      const target = civicState.reports.find((r) => r.id === reportId);
      if (!target) return;
      const prevState = {
        status: target.status,
        afterPhoto: target.afterPhoto,
        resolvedAt: target.resolvedAt,
        slaHoursRemaining: target.slaHoursRemaining,
        recurrenceCount: target.recurrenceCount || 0,
        chronicWatchlist: Boolean(target.chronicWatchlist),
        lastRecurrenceCheck: target.lastRecurrenceCheck || null,
      };
      const nextRecurrence = (target.recurrenceCount || 0) + 1;
      const checkedAt = getLocalIsoTimestamp();

      let updatedRelapsed = null;
      setCivicState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => {
          if (r.id !== reportId) return r;
          updatedRelapsed = normalizeReport({
            ...r,
            status: 'OPEN',
            afterPhoto: null,
            resolvedAt: null,
            slaHoursRemaining: 12,
            recurrenceCount: nextRecurrence,
            chronicWatchlist: nextRecurrence >= 2,
            lastRecurrenceCheck: {
              status: 'RELAPSED',
              windowLabel,
              checkedAt,
            },
          });
          return updatedRelapsed;
        }),
      }));
      if (updatedRelapsed) {
        syncReportToCloud(updatedRelapsed);
        broadcastStateSync({ reports: [updatedRelapsed] });
      }

      setUndoToast({
        id: safeId(`undo-relapse-${reportId}`),
        message:
          nextRecurrence >= 2
            ? `Chronic Watchlist (#${reportId})`
            : `Relapse Logged (#${reportId} re-opened)`,
        detail: `${target.address} · ${nextRecurrence}x relapse`,
        onUndo: () => {
          let revertedRecord = null;
          setCivicState((curr) => ({
            ...curr,
            reports: curr.reports.map((r) => {
              if (r.id !== reportId) return r;
              revertedRecord = normalizeReport({ ...r, ...prevState });
              return revertedRecord;
            }),
          }));
          if (revertedRecord) {
            syncReportToCloud(revertedRecord);
            broadcastStateSync({ reports: [revertedRecord] });
          }
        },
      });
    },
    [civicState.reports, syncReportToCloud, broadcastStateSync],
  );

  const confirmStillClean = useCallback(
    (reportId, windowLabel = '30-Day') => {
      const checkedAt = getLocalIsoTimestamp();
      let updatedClean = null;
      setCivicState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => {
          if (r.id !== reportId) return r;
          updatedClean = normalizeReport({
            ...r,
            lastRecurrenceCheck: {
              status: 'STILL_CLEAN',
              windowLabel,
              checkedAt,
            },
          });
          return updatedClean;
        }),
      }));
      if (updatedClean) {
        syncReportToCloud(updatedClean);
        broadcastStateSync({ reports: [updatedClean] });
      }
    },
    [syncReportToCloud, broadcastStateSync],
  );

  const addBwgLog = useCallback(
    (logInput) => {
      const loggedAt = getLocalIsoTimestamp();
      const record = {
        id: `BWG-${new Date().getFullYear()}-${safeId('bwg').slice(-5).toUpperCase()}`,
        loggedAt,
        createdByDeviceId: deviceProfile.deviceId,
        authorUid: firebaseUid || 'local',
        ...logInput,
      };
      setCivicState((prev) => ({
        ...prev,
        bwgLogs: [record, ...prev.bwgLogs],
      }));
      syncBwgToCloud(record);
      broadcastStateSync({ bwgLogs: [record] });
      return record;
    },
    [deviceProfile.deviceId, firebaseUid, syncBwgToCloud, broadcastStateSync],
  );

  const recordTipperCheckIn = useCallback(
    (wardName, streetName, arrived) => {
      const key = `${wardName}::${streetName}`;
      const status = arrived ? 'COLLECTED' : 'MISSED';
      syncSharedDocToCloud('wardCheckIns', {
        streetCheckIns: { ...(civicState.streetCheckIns || {}), [key]: status },
      });
      broadcastStateSync({ streetCheckIns: { [key]: status } });
      setCivicState((prev) => ({
        ...prev,
        streetCheckIns: { ...(prev.streetCheckIns || {}), [key]: status },
      }));
    },
    [civicState.streetCheckIns, syncSharedDocToCloud, broadcastStateSync],
  );

  const openCouncillorMailer = useCallback((target) => {
    if (!target) return;
    setCouncillorModalTarget({ ...target, openedAtMs: Date.now() });
  }, []);

  const closeCouncillorMailer = useCallback(() => {
    setCouncillorModalTarget(null);
  }, []);

  const escalateToCouncillor = useCallback(
    (reportId) => {
      if (!reportId) return;
      let updatedReport = null;
      setCivicState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => {
          if (r.id !== reportId) return r;
          updatedReport = normalizeReport({
            ...r,
            escalatedToCouncillorCount: (r.escalatedToCouncillorCount || 0) + 1,
          });
          return updatedReport;
        }),
      }));
      if (updatedReport) {
        syncReportToCloud(updatedReport);
        broadcastStateSync({ reports: [updatedReport] });
      }
    },
    [syncReportToCloud, broadcastStateSync],
  );

  const loginSession = useCallback((session) => {
    setCivicState((prev) => ({ ...prev, authSession: session }));
    setIsLoginModalOpen(false);
  }, []);

  const logoutSession = useCallback(() => {
    setCivicState((prev) => ({ ...prev, authSession: null }));
  }, []);

  const value = useMemo(
    () => ({
      reports: civicState.reports,
      bwgLogs: civicState.bwgLogs,
      wards,
      streetCheckIns: civicState.streetCheckIns || {},
      approvedClusterIds: civicState.approvedClusterIds || [],
      authSession: civicState.authSession,
      deviceProfile,
      cloudSyncState,
      cloudSyncError,
      isFirebaseConfigured,
      infrastructurePins,
      smartBinClusters: infrastructurePins,
      wardAllocations,
      telemetrySummary,
      userPersona,
      selectPersona,
      switchPersona,
      allowedTabs,
      activeRole,
      setActiveRole,
      selectedWard,
      setSelectedWard,
      selectedStreetId,
      setSelectedStreetId,
      citizenDraftPin,
      setCitizenDraftPin,
      liveUserLocation,
      setLiveUserLocation,
      workerTargetRoute,
      setWorkerTargetRoute,
      selectedEntity,
      setSelectedEntity,
      mapFocus,
      focusMap,
      mapBounds,
      focusBounds,
      isReportDrawerOpen,
      setIsReportDrawerOpen,
      searchQuery,
      setSearchQuery,
      mapViewportBounds,
      setMapViewportBounds,
      filterByMapBounds,
      setFilterByMapBounds,
      baseMapStyle,
      setBaseMapStyle,
      showSatLabels,
      setShowSatLabels,
      councillorModalTarget,
      openCouncillorMailer,
      closeCouncillorMailer,
      escalateToCouncillor,
      undoToast,
      undoRevision,
      dismissUndoToast,
      executeUndo,
      mapLayers,
      toggleMapLayer,
      isCopilotOpen,
      setIsCopilotOpen,
      isPhoneQrOpen,
      setIsPhoneQrOpen,
      effectiveOnline,
      simulatedOffline,
      toggleSimulatedOffline,
      offlineQueue: civicState.offlineQueue || [],
      flushOfflineQueue,
      extortionDailyLimitReached,
      fileSealedExtortionPacket,
      relapseReport,
      confirmStillClean,
      langMode,
      setLangMode,
      isLoginModalOpen,
      setIsLoginModalOpen,
      mobileView,
      setMobileView,
      loadSampleFieldData,
      clearAllData,
      resetDemoData: clearAllData,
      upvoteReport: confirmExistingReport,
      confirmExistingReport,
      addReport,
      resolveReport,
      markReportInProgress,
      rejectReport,
      approveBinCluster,
      approveBinPin: approveBinCluster,
      addBwgLog,
      recordTipperCheckIn,
      loginSession,
      logoutSession,
    }),
    [
      civicState,
      wards,
      deviceProfile,
      cloudSyncState,
      cloudSyncError,
      infrastructurePins,
      wardAllocations,
      telemetrySummary,
      userPersona,
      selectPersona,
      switchPersona,
      allowedTabs,
      activeRole,
      setActiveRole,
      selectedWard,
      selectedStreetId,
      citizenDraftPin,
      liveUserLocation,
      workerTargetRoute,
      selectedEntity,
      mapFocus,
      focusMap,
      mapBounds,
      focusBounds,
      isReportDrawerOpen,
      searchQuery,
      mapViewportBounds,
      filterByMapBounds,
      baseMapStyle,
      showSatLabels,
      councillorModalTarget,
      openCouncillorMailer,
      closeCouncillorMailer,
      escalateToCouncillor,
      undoToast,
      undoRevision,
      dismissUndoToast,
      executeUndo,
      mapLayers,
      toggleMapLayer,
      isCopilotOpen,
      isPhoneQrOpen,
      effectiveOnline,
      simulatedOffline,
      toggleSimulatedOffline,
      flushOfflineQueue,
      extortionDailyLimitReached,
      fileSealedExtortionPacket,
      relapseReport,
      confirmStillClean,
      langMode,
      isLoginModalOpen,
      mobileView,
      loadSampleFieldData,
      clearAllData,
      confirmExistingReport,
      addReport,
      resolveReport,
      markReportInProgress,
      rejectReport,
      approveBinCluster,
      addBwgLog,
      recordTipperCheckIn,
      loginSession,
      logoutSession,
    ],
  );

  return (
    <CivicStoreContext.Provider value={value}>
      {children}
    </CivicStoreContext.Provider>
  );
}

export function useCivicStore() {
  const ctx = useContext(CivicStoreContext);
  if (!ctx) {
    throw new Error('useCivicStore must be used inside a CivicStoreProvider');
  }
  return ctx;
}
