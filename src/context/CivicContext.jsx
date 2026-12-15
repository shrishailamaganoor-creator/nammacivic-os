import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import {
  createCivicPhotoUri,
  createSeedData,
  STREET_PRESETS,
} from '../data/bengaluruSeed';
import {
  computeSmartBinClusters,
  computeWardResourceForecast,
} from '../utils/spatial';

export const CIVIC_STORAGE_KEY = 'nammacivic_os_state_v1';

export const ROLES = [
  { id: 'CITIZEN', label: 'Citizen Portal' },
  { id: 'FLEET', label: 'BBMP Fleet & Workers' },
  { id: 'AUDIT', label: 'Public Audit (Open)' },
  { id: 'COMMAND', label: 'Govt Command' },
  { id: 'ANALYST', label: 'Data Analyst' },
];

export const BENGALURU_CENTER = [12.9716, 77.6412];
export const BENGALURU_DEFAULT_ZOOM = 12;

const CivicContext = createContext(null);

function getTodayLocalKey() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

function loadPersistedState() {
  const seed = createSeedData();
  try {
    const raw = window.localStorage.getItem(CIVIC_STORAGE_KEY);
    if (!raw) {
      return {
        ...seed,
        offlineQueue: [],
        extortionDailyLog: null,
        authSession: null,
      };
    }
    const parsed = JSON.parse(raw);
    if (
      !parsed ||
      !Array.isArray(parsed.reports) ||
      !Array.isArray(parsed.fleet) ||
      !Array.isArray(parsed.roadCuts) ||
      !Array.isArray(parsed.wards) ||
      !Array.isArray(parsed.bwgLogs)
    ) {
      return {
        ...seed,
        offlineQueue: [],
        extortionDailyLog: null,
        authSession: null,
      };
    }
    const hydratedWards = parsed.wards.map((w) => {
      const fallback = seed.wards.find(
        (sw) => sw.wardNumber === w.wardNumber || sw.wardName === w.wardName,
      );
      return fallback ? { ...fallback, ...w } : w;
    });

    return {
      reports: parsed.reports.map((r) => ({
        ...r,
        escalatedToCouncillorCount: r.escalatedToCouncillorCount ?? 0,
      })),
      fleet: parsed.fleet.map((t) => ({
        ...t,
        visitedIndices: Array.isArray(t.visitedIndices)
          ? t.visitedIndices
          : [t.currentIndex ?? 0],
      })),
      roadCuts: parsed.roadCuts,
      wards: hydratedWards,
      bwgLogs: parsed.bwgLogs,
      streetCheckIns: parsed.streetCheckIns ?? {},
      approvedClusterIds: Array.isArray(parsed.approvedClusterIds)
        ? parsed.approvedClusterIds
        : [],
      policySimulations: parsed.policySimulations ?? {
        seoulRfid: false,
        singaporeDuctBins: false,
        tokyoPrecision: false,
      },
      offlineQueue: Array.isArray(parsed.offlineQueue)
        ? parsed.offlineQueue
        : [],
      extortionDailyLog: parsed.extortionDailyLog ?? null,
      authSession: parsed.authSession ?? null,
    };
  } catch {
    return {
      ...seed,
      offlineQueue: [],
      extortionDailyLog: null,
      authSession: null,
    };
  }
}

function getLocalIsoTimestamp() {
  const now = new Date();
  const pad = (n) => String(n).padStart(2, '0');
  const offsetMinutes = -now.getTimezoneOffset();
  const sign = offsetMinutes >= 0 ? '+' : '-';
  const absOffset = Math.abs(offsetMinutes);
  const offHours = pad(Math.floor(absOffset / 60));
  const offMins = pad(absOffset % 60);

  return (
    `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}` +
    `T${pad(now.getHours())}:${pad(now.getMinutes())}:${pad(now.getSeconds())}` +
    `${sign}${offHours}:${offMins}`
  );
}

export function CivicProvider({ children }) {
  const [civicState, setCivicState] = useState(loadPersistedState);
  const [activeRole, setActiveRole] = useState('CITIZEN');
  const [selectedWard, setSelectedWard] = useState('ALL');
  const [selectedEntity, setSelectedEntity] = useState(null);
  const [mapFocus, setMapFocus] = useState({
    center: BENGALURU_CENTER,
    zoom: BENGALURU_DEFAULT_ZOOM,
    nonce: 0,
  });
  const [mapLayers, setMapLayers] = useState({
    reports: true,
    fleet: true,
    clusters: true,
    roadCuts: true,
  });
  const [liveStreamEnabled, setLiveStreamEnabled] = useState(false);
  const [lastStreamTick, setLastStreamTick] = useState('2026-12-15T15:56:02+05:30');
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [mobileView, setMobileView] = useState('PANEL');
  const [undoRevision, setUndoRevision] = useState(0);
  const [selectedStreetId, setSelectedStreetId] = useState(
    STREET_PRESETS[0].id,
  );
  const [citizenDraftPin, setCitizenDraftPin] = useState(null);
  const [optimizedRoute, setOptimizedRoute] = useState(null);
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
    try {
      const saved = window.localStorage.getItem('nammacivic_lang_mode');
      if (saved === 'EN' || saved === 'KN' || saved === 'BILINGUAL') {
        return saved;
      }
    } catch {
      // Ignore storage access errors
    }
    return 'BILINGUAL';
  });
  const [browserOnline, setBrowserOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const [simulatedOffline, setSimulatedOffline] = useState(false);

  const effectiveOnline = browserOnline && !simulatedOffline;

  // Persist language preference
  useEffect(() => {
    try {
      window.localStorage.setItem('nammacivic_lang_mode', langMode);
    } catch {
      // Ignore storage access errors
    }
  }, [langMode]);

  // Persist domain state + optional session to localStorage
  useEffect(() => {
    try {
      window.localStorage.setItem(CIVIC_STORAGE_KEY, JSON.stringify(civicState));
    } catch {
      // Ignore quota issues in constrained environments
    }
  }, [civicState]);

  const flushQueueNow = useCallback(() => {
    const queuedCount = civicState.offlineQueue?.length || 0;
    if (queuedCount === 0) return 0;
    const syncedAt = getLocalIsoTimestamp();
    setCivicState((prev) => {
      const pending = prev.offlineQueue || [];
      if (pending.length === 0) return prev;
      const syncedRecords = pending.map((item) => ({
        ...item,
        syncStatus: 'SYNCED',
        syncedFromOfflineQueue: true,
        syncedAt,
      }));
      return {
        ...prev,
        reports: [...syncedRecords, ...prev.reports],
        offlineQueue: [],
      };
    });
    setUndoToast({
      id: `offline-sync-${Date.now()}`,
      message: `Auto-Synced ${queuedCount} Offline Report${queuedCount > 1 ? 's' : ''}`,
      detail: 'Evidence packets uploaded cleanly to Bengaluru civic ledger',
    });
    return queuedCount;
  }, [civicState.offlineQueue?.length]);

  // Mount auto-flush if persisted offline queue exists while online (defer via timeout so effect stays clean)
  useEffect(() => {
    const queuedCount = civicState.offlineQueue?.length || 0;
    if (!effectiveOnline || queuedCount === 0) return undefined;
    const timer = window.setTimeout(() => {
      flushQueueNow();
    }, 60);
    return () => window.clearTimeout(timer);
    // Run intentionally once on mount to clear stale queued items when already online
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen to browser online/offline connectivity transitions
  useEffect(() => {
    const handleOnline = () => {
      setBrowserOnline(true);
      if (!simulatedOffline) {
        flushQueueNow();
      }
    };
    const handleOffline = () => setBrowserOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, [simulatedOffline, flushQueueNow]);

  // Simulate Live Stream: advances truck coordinates and timestamps every 3 seconds when ON
  useEffect(() => {
    if (!liveStreamEnabled) return undefined;

    const timer = window.setInterval(() => {
      const tickIso = getLocalIsoTimestamp();
      setLastStreamTick(tickIso);

      setCivicState((prev) => ({
        ...prev,
        fleet: prev.fleet.map((truck) => {
          const coordsCount = truck.routeCoords.length;
          if (coordsCount === 0) return truck;
          const nextIndex = (truck.currentIndex + 1) % coordsCount;
          const nextPingCount =
            truck.gpsVerifiedPings >= truck.targetPings
              ? Math.max(1, Math.floor(truck.targetPings * 0.65))
              : truck.gpsVerifiedPings + 1;

          const prevVisited = Array.isArray(truck.visitedIndices)
            ? truck.visitedIndices
            : [truck.currentIndex];
          const visitedIndices = prevVisited.includes(nextIndex)
            ? prevVisited
            : [...prevVisited, nextIndex];

          return {
            ...truck,
            currentIndex: nextIndex,
            visitedIndices,
            gpsVerifiedPings: nextPingCount,
            lastPingAt: tickIso,
          };
        }),
      }));
    }, 3000);

    return () => window.clearInterval(timer);
  }, [liveStreamEnabled]);

  // Auto-dismiss Undo Toast after 5 seconds
  useEffect(() => {
    if (!undoToast) return undefined;
    const timer = window.setTimeout(() => {
      setUndoToast(null);
    }, 5000);
    return () => window.clearTimeout(timer);
  }, [undoToast]);

  const dismissUndoToast = useCallback(() => {
    setUndoToast(null);
  }, []);

  const executeUndo = useCallback(() => {
    if (!undoToast?.onUndo) return;
    undoToast.onUndo();
    setUndoToast(null);
    setUndoRevision((prev) => prev + 1);
  }, [undoToast]);

  const smartBinClusters = useMemo(
    () =>
      computeSmartBinClusters(
        civicState.reports,
        civicState.approvedClusterIds || [],
      ),
    [civicState.reports, civicState.approvedClusterIds],
  );

  const telemetrySummary = useMemo(() => {
    const openReports = civicState.reports.filter((r) => r.status === 'OPEN').length;
    const verifiedClean = civicState.reports.filter(
      (r) => r.status === 'VERIFIED_CLEAN',
    ).length;
    const delayedTrucks = civicState.fleet.filter(
      (f) => f.status !== 'ON_SCHEDULE',
    ).length;

    return {
      openReports,
      verifiedClean,
      clusterCount: smartBinClusters.length,
      activeTrucks: civicState.fleet.length,
      delayedTrucks,
      repeatCorridors: civicState.roadCuts.length,
    };
  }, [civicState.reports, civicState.fleet, civicState.roadCuts, smartBinClusters]);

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
    setMapLayers((prev) => ({
      ...prev,
      [layerKey]: !prev[layerKey],
    }));
  }, []);

  const toggleLiveStream = useCallback(() => {
    setLiveStreamEnabled((prev) => !prev);
  }, []);

  const toggleSimulatedOffline = useCallback(() => {
    const nextOffline = !simulatedOffline;
    setSimulatedOffline(nextOffline);
    if (!nextOffline && browserOnline) {
      flushQueueNow();
    }
  }, [simulatedOffline, browserOnline, flushQueueNow]);

  const flushOfflineQueue = useCallback(() => {
    if (!effectiveOnline) return 0;
    return flushQueueNow();
  }, [effectiveOnline, flushQueueNow]);

  const resetDemoData = useCallback(() => {
    try {
      window.localStorage.removeItem(CIVIC_STORAGE_KEY);
    } catch {
      // Ignore storage removal errors
    }
    const freshSeed = createSeedData();
    setCivicState({
      ...freshSeed,
      offlineQueue: [],
      extortionDailyLog: null,
      authSession: null,
    });
    setSelectedWard('ALL');
    setSelectedEntity(null);
    setLiveStreamEnabled(false);
    setSimulatedOffline(false);
    setLangMode('BILINGUAL');
    setMobileView('PANEL');
    setSelectedStreetId(STREET_PRESETS[0].id);
    setCitizenDraftPin(null);
    setOptimizedRoute(null);
    setMapBounds(null);
    setIsReportDrawerOpen(false);
    setUndoToast(null);
    setSearchQuery('');
    setFilterByMapBounds(false);
    setBaseMapStyle('DEFAULT');
    setShowSatLabels(true);
    setCouncillorModalTarget(null);
    setMapLayers({
      reports: true,
      fleet: true,
      clusters: true,
      roadCuts: true,
    });
    setMapFocus((prev) => ({
      center: BENGALURU_CENTER,
      zoom: BENGALURU_DEFAULT_ZOOM,
      nonce: (prev?.nonce || 0) + 1,
    }));
  }, []);

  const upvoteReport = useCallback(
    (reportId, options = {}) => {
      const target = civicState.reports.find((r) => r.id === reportId);
      setCivicState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) => {
          if (r.id !== reportId) return r;
          const nextUpvotes = (r.upvotes || 0) + 1;
          return {
            ...r,
            upvotes: nextUpvotes,
            independentSignals: r.sealedEvidence ? nextUpvotes : r.independentSignals,
            sealedStatus: r.sealedEvidence
              ? nextUpvotes >= 2
                ? 'UNSEALED_FOR_VIGILANCE'
                : 'SEALED_1_OF_2'
              : r.sealedStatus,
          };
        }),
      }));

      if (options.enableUndo) {
        setUndoToast({
          id: `undo-upvote-${reportId}-${Date.now()}`,
          message:
            options.toastMessage || `Corroborated #${reportId} (+1 priority)`,
          detail: target?.streetName || 'Duplicate blackspot merged',
          onUndo: () => {
            setCivicState((curr) => ({
              ...curr,
              reports: curr.reports.map((r) => {
                if (r.id !== reportId) return r;
                const reverted = Math.max(0, (r.upvotes || 1) - 1);
                return {
                  ...r,
                  upvotes: reverted,
                  independentSignals: r.sealedEvidence ? reverted : r.independentSignals,
                  sealedStatus: r.sealedEvidence
                    ? reverted >= 2
                      ? 'UNSEALED_FOR_VIGILANCE'
                      : 'SEALED_1_OF_2'
                    : r.sealedStatus,
                };
              }),
            }));
          },
        });
      }
    },
    [civicState.reports],
  );

  const addReport = useCallback(
    (reportInput, options = {}) => {
      const createdAt = getLocalIsoTimestamp();
      const newId =
        reportInput.id ||
        `NC-2026-${Math.floor(1000 + Math.random() * 9000)}`;
      const shouldQueueOffline = Boolean(options.queueIfOffline && !effectiveOnline);

      const record = {
        status: 'OPEN',
        upvotes: 1,
        escalatedToCouncillorCount: 0,
        afterPhoto: null,
        resolvedAt: null,
        slaHoursRemaining: 12,
        rejectionReason: null,
        createdAt,
        syncStatus: shouldQueueOffline ? 'QUEUED_OFFLINE' : 'SYNCED',
        ...reportInput,
        id: newId,
      };

      if (shouldQueueOffline) {
        const queuedRecord = {
          ...record,
          queuedAt: createdAt,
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
      return { ...record, queuedOffline: false };
    },
    [effectiveOnline],
  );

  const todayLocalKey = getTodayLocalKey();
  const extortionDailyLimitReached =
    civicState.extortionDailyLog?.dateKey === todayLocalKey &&
    (civicState.extortionDailyLog?.count || 0) >= 1;

  const fileSealedExtortionPacket = useCallback(
    (packetInput) => {
      const todayKey = getTodayLocalKey();
      const alreadyFiledToday =
        civicState.extortionDailyLog?.dateKey === todayKey &&
        (civicState.extortionDailyLog?.count || 0) >= 1;

      if (alreadyFiledToday) {
        return {
          blocked: true,
          reason:
            'Daily device rate limit reached (1 sealed extortion packet/day per device) to prevent spam or coordinated harassment.',
        };
      }

      const hashHex = Date.now().toString(16).slice(-12).padStart(16, 'e');
      const createdAt = getLocalIsoTimestamp();
      const shouldQueueOffline = !effectiveOnline;
      const newId = `NC-EXP-${Math.floor(1000 + Math.random() * 9000)}`;

      const record = {
        id: newId,
        category: 'ILLEGAL_FEE',
        ward: packetInput.ward,
        wardNumber: packetInput.wardNumber,
        streetName: `${packetInput.streetName} · Sealed Evidence Packet`,
        lat: packetInput.lat,
        lng: packetInput.lng,
        status: 'OPEN',
        upvotes: 1,
        escalatedToCouncillorCount: 0,
        sealedEvidence: true,
        sealedStatus: 'SEALED_1_OF_2',
        independentSignals: 1,
        feeTierSelected: packetInput.feeTierSelected,
        demandedAmountInr: packetInput.demandedAmountInr || null,
        voiceNoteTranscript: packetInput.voiceNoteTranscript || null,
        voiceDurationSec: packetInput.voiceDurationSec || 0,
        imageHash: packetInput.imageHash || `phash:${hashHex}`,
        beforePhoto:
          packetInput.receiptPhotoUrl ||
          createCivicPhotoUri({
            mode: 'FEE',
            title: `SEALED PACKET · ${packetInput.feeTierSelected}`,
            ward: `WARD ${packetInput.wardNumber} · ${packetInput.ward.toUpperCase()}`,
            subtitle: 'OPENS AFTER 2 INDEPENDENT WARD SIGNALS · NO WORKER NAMED',
            stamp: `SEALED-1/2 · HASH ${hashHex.slice(0, 8)}`,
            accent: '#D97706',
          }),
        afterPhoto: null,
        agency: 'BBMP',
        createdAt,
        resolvedAt: null,
        slaHoursRemaining: 24,
        officerEmail: `vigilance.${packetInput.ward.toLowerCase().replace(/\s+/g, '')}@bbmp.gov.in`,
        rejectionReason: null,
        syncStatus: shouldQueueOffline ? 'QUEUED_OFFLINE' : 'SYNCED',
      };

      setCivicState((prev) => ({
        ...prev,
        extortionDailyLog: { dateKey: todayKey, count: 1 },
        offlineQueue: shouldQueueOffline
          ? [{ ...record, queuedAt: createdAt }, ...(prev.offlineQueue || [])]
          : prev.offlineQueue || [],
        reports: shouldQueueOffline
          ? prev.reports
          : [record, ...prev.reports],
      }));

      return {
        blocked: false,
        report: record,
        queuedOffline: shouldQueueOffline,
      };
    },
    [civicState.extortionDailyLog, effectiveOnline],
  );

  const resolveReport = useCallback(
    (reportId, { afterPhoto, officerEmail, verificationMeta } = {}) => {
      const resolvedAt = getLocalIsoTimestamp();
      setCivicState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) =>
          r.id === reportId
            ? {
                ...r,
                status: 'VERIFIED_CLEAN',
                afterPhoto: afterPhoto ?? r.afterPhoto,
                officerEmail: officerEmail ?? r.officerEmail,
                verificationMeta: verificationMeta ?? r.verificationMeta ?? null,
                resolvedAt,
                slaHoursRemaining: 0,
                rejectionReason: null,
              }
            : r,
        ),
      }));
    },
    [],
  );

  const rejectReport = useCallback(
    (reportId, rejectionReason, officerEmail, rejectionPhoto) => {
      const resolvedAt = getLocalIsoTimestamp();
      setCivicState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) =>
          r.id === reportId
            ? {
                ...r,
                status: 'REJECTED_MIXED',
                rejectionReason:
                  rejectionReason || 'Mixed waste stream detected; segregation required.',
                rejectionPhoto: rejectionPhoto ?? r.rejectionPhoto ?? null,
                officerEmail: officerEmail ?? r.officerEmail,
                resolvedAt,
                slaHoursRemaining: 0,
              }
            : r,
        ),
      }));
    },
    [],
  );

  const flagCameraDetection = useCallback(
    (truckId) => {
      const targetTruck = civicState.fleet.find((t) => t.id === truckId);
      if (!targetTruck) return null;

      const timestamp = getLocalIsoTimestamp();
      const baseCoord =
        targetTruck.routeCoords[targetTruck.currentIndex] ||
        targetTruck.routeCoords[0];
      const seq = targetTruck.dashcamSnapshots.length + 1;
      const isDebris = seq % 2 === 0;
      const flag = isDebris ? 'CD_DEBRIS' : 'OVERFLOW_DETECTED';
      const category = isDebris ? 'CD_DEBRIS' : 'GARBAGE_BLACKSPOT';
      const lat = Number((baseCoord[0] + 0.00005 * (seq % 3)).toFixed(6));
      const lng = Number((baseCoord[1] + 0.00005 * ((seq + 1) % 3)).toFixed(6));

      const createdSnapshot = {
        id: `DC-${truckId.slice(-3)}-${Date.now().toString(36).slice(-4)}`,
        timestamp,
        lat,
        lng,
        flag,
        privacyBlurred: true,
      };

      const hashHex = `${Date.now().toString(16)}${seq}`.slice(-12).padStart(16, 'c');
      const createdReport = {
        id: `CAM-${targetTruck.wardNumber}-${Math.floor(100 + Math.random() * 900)}`,
        category,
        ward: targetTruck.ward,
        wardNumber: targetTruck.wardNumber,
        streetName: `${targetTruck.routeName} (Edge Cam #${seq})`,
        lat,
        lng,
        status: 'OPEN',
        source: 'CAMERA_FLAGGED',
        upvotes: 1,
        imageHash: `phash:${hashHex}`,
        beforePhoto: createCivicPhotoUri({
          mode: isDebris ? 'DEBRIS' : 'BLACKSPOT',
          title: `${targetTruck.id} EDGE CAM FLAGGED`,
          ward: `WARD ${targetTruck.wardNumber} · ${targetTruck.ward.toUpperCase()}`,
          subtitle: `${lat.toFixed(4)}° N, ${lng.toFixed(4)}° E · DPDP PRIVACY BLURRED`,
          stamp: `AUTO-AUDIT · ${targetTruck.id} · ${flag}`,
          accent: isDebris ? '#F59E0B' : '#EF4444',
        }),
        afterPhoto: null,
        agency: 'BBMP',
        createdAt: timestamp,
        resolvedAt: null,
        slaHoursRemaining: isDebris ? 48 : 24,
        officerEmail: `si.${targetTruck.ward.toLowerCase().replace(/\s+/g, '')}${targetTruck.wardNumber}@bbmp.gov.in`,
        rejectionReason: null,
      };

      setCivicState((prev) => ({
        ...prev,
        fleet: prev.fleet.map((t) =>
          t.id === truckId
            ? {
                ...t,
                dashcamSnapshots: [createdSnapshot, ...t.dashcamSnapshots],
              }
            : t,
        ),
        reports: [createdReport, ...prev.reports],
      }));

      return { snapshot: createdSnapshot, report: createdReport };
    },
    [civicState.fleet],
  );

  const toggleWardMoratorium = useCallback((wardName) => {
    setCivicState((prev) => ({
      ...prev,
      wards: prev.wards.map((w) =>
        w.wardName === wardName
          ? { ...w, moratoriumActive: !w.moratoriumActive }
          : w,
      ),
    }));
  }, []);

  const approveBinCluster = useCallback(
    (clusterId, wardName, anchorStreet) => {
      const targetWard = civicState.wards.find((w) => w.wardName === wardName);
      const prevInfra = targetWard?.infraScore ?? 65;
      const prevConsistency = targetWard?.pickupConsistencyPct ?? 70;

      setCivicState((prev) => {
        const existing = prev.approvedClusterIds || [];
        if (existing.includes(clusterId)) return prev;
        return {
          ...prev,
          approvedClusterIds: [...existing, clusterId],
          wards: prev.wards.map((w) =>
            w.wardName === wardName
              ? {
                  ...w,
                  infraScore: Math.min(100, (w.infraScore ?? 65) + 9),
                  pickupConsistencyPct: Math.min(100, w.pickupConsistencyPct + 4),
                }
              : w,
          ),
        };
      });

      setUndoToast({
        id: `undo-bin-${clusterId}-${Date.now()}`,
        message: `Approved Smart Bin at ${anchorStreet || wardName}`,
        detail: `Ward ${wardName} infrastructure score boosted`,
        onUndo: () => {
          setCivicState((curr) => ({
            ...curr,
            approvedClusterIds: (curr.approvedClusterIds || []).filter(
              (id) => id !== clusterId,
            ),
            wards: curr.wards.map((w) =>
              w.wardName === wardName
                ? {
                    ...w,
                    infraScore: prevInfra,
                    pickupConsistencyPct: prevConsistency,
                  }
                : w,
            ),
          }));
        },
      });
    },
    [civicState.wards],
  );

  const relapseReport = useCallback(
    (reportId, windowLabel = '7d') => {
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

      setCivicState((prev) => ({
        ...prev,
        reports: prev.reports.map((r) =>
          r.id === reportId
            ? {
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
              }
            : r,
        ),
      }));

      setUndoToast({
        id: `undo-relapse-${reportId}-${Date.now()}`,
        message:
          nextRecurrence >= 2
            ? `Chronic Watchlist Flagged (#${reportId})`
            : `Relapse Logged (#${reportId} re-opened)`,
        detail: `${target.streetName} · ${nextRecurrence}x recurrence`,
        onUndo: () => {
          setCivicState((curr) => ({
            ...curr,
            reports: curr.reports.map((r) =>
              r.id === reportId ? { ...r, ...prevState } : r,
            ),
          }));
        },
      });
    },
    [civicState.reports],
  );

  const confirmStillClean = useCallback((reportId, windowLabel = '30d') => {
    const checkedAt = getLocalIsoTimestamp();
    setCivicState((prev) => ({
      ...prev,
      reports: prev.reports.map((r) =>
        r.id === reportId
          ? {
              ...r,
              lastRecurrenceCheck: {
                status: 'STILL_CLEAN',
                windowLabel,
                checkedAt,
              },
            }
          : r,
      ),
    }));
  }, []);

  const reallocateSurplusFleet = useCallback(
    (forecastOptions = {}) => {
      const prevWards = civicState.wards;
      let totalShifted = 0;

      setCivicState((prev) => {
        const computed = prev.wards.map((w) => {
          const forecast = computeWardResourceForecast(
            w,
            smartBinClusters,
            {
              ...forecastOptions,
              policySimulations: prev.policySimulations,
            },
          );
          return { ward: w, forecast };
        });

        // First collect any real surplus tippers above forecast need
        let surplusPool = computed.reduce(
          (sum, item) =>
            sum +
            Math.max(
              0,
              item.ward.assignedTippers - item.forecast.aiRequiredTippers,
            ),
          0,
        );

        return {
          ...prev,
          wards: computed.map(({ ward, forecast }) => {
            if (ward.assignedTippers > forecast.aiRequiredTippers) {
              const donated =
                ward.assignedTippers - forecast.aiRequiredTippers;
              return {
                ...ward,
                assignedTippers: ward.assignedTippers - donated,
                assignedWorkers: Math.max(
                  0,
                  ward.assignedWorkers - donated * 2,
                ),
              };
            }
            const deficit = Math.max(
              0,
              forecast.aiRequiredTippers - ward.assignedTippers,
            );
            if (deficit === 0) return ward;
            totalShifted += deficit;
            const fromSurplus = Math.min(deficit, surplusPool);
            surplusPool = Math.max(0, surplusPool - fromSurplus);
            return {
              ...ward,
              assignedTippers: ward.assignedTippers + deficit,
              assignedWorkers: ward.assignedWorkers + deficit * 2,
              pickupConsistencyPct: Math.min(
                100,
                ward.pickupConsistencyPct + 6,
              ),
              infraScore: Math.min(100, (ward.infraScore ?? 65) + 6),
            };
          }),
        };
      });

      setUndoToast({
        id: `undo-reallocate-${Date.now()}`,
        message: 'Balanced Fleet Deficits to 0',
        detail:
          totalShifted > 0
            ? `Shifted surplus + approved ${totalShifted} requisition units`
            : 'All ward fleets match projected SLA demand',
        onUndo: () => {
          setCivicState((curr) => ({
            ...curr,
            wards: prevWards,
          }));
        },
      });
    },
    [civicState.wards, smartBinClusters],
  );

  const toggleRoadMoratorium = useCallback(
    (corridorId) => {
      const targetCorridor = civicState.roadCuts.find(
        (rc) => rc.id === corridorId,
      );
      const prevLocked = Boolean(targetCorridor?.moratoriumLocked);
      const nextLocked = !prevLocked;

      setCivicState((prev) => ({
        ...prev,
        roadCuts: prev.roadCuts.map((rc) =>
          rc.id === corridorId
            ? {
                ...rc,
                moratoriumLocked: nextLocked,
              }
            : rc,
        ),
      }));

      setUndoToast({
        id: `undo-moratorium-${corridorId}-${Date.now()}`,
        message: nextLocked
          ? '6-Month Moratorium Enforced'
          : '6-Month Moratorium Released',
        detail: targetCorridor?.corridorName || corridorId,
        onUndo: () => {
          setCivicState((curr) => ({
            ...curr,
            roadCuts: curr.roadCuts.map((rc) =>
              rc.id === corridorId
                ? { ...rc, moratoriumLocked: prevLocked }
                : rc,
            ),
          }));
        },
      });
    },
    [civicState.roadCuts],
  );

  const togglePolicySimulation = useCallback((policyKey) => {
    setCivicState((prev) => {
      const current = prev.policySimulations || {
        seoulRfid: false,
        singaporeDuctBins: false,
        tokyoPrecision: false,
      };
      return {
        ...prev,
        policySimulations: {
          ...current,
          [policyKey]: !current[policyKey],
        },
      };
    });
  }, []);

  const addBwgLog = useCallback((logInput) => {
    const loggedAt = getLocalIsoTimestamp();
    const record = {
      id: `BWG-2026-${Math.floor(100 + Math.random() * 900)}`,
      loggedAt,
      ...logInput,
    };
    setCivicState((prev) => ({
      ...prev,
      bwgLogs: [record, ...prev.bwgLogs],
    }));
    return record;
  }, []);

  const recordTipperCheckIn = useCallback((wardName, streetName, arrived) => {
    const key = `${wardName}::${streetName}`;
    setCivicState((prev) => ({
      ...prev,
      streetCheckIns: {
        ...(prev.streetCheckIns || {}),
        [key]: arrived ? 'COLLECTED' : 'MISSED',
      },
      wards: prev.wards.map((w) => {
        if (w.wardName !== wardName) return w;
        const nextPct = arrived
          ? Math.min(100, w.pickupConsistencyPct + 2)
          : Math.max(40, w.pickupConsistencyPct - 3);
        return { ...w, pickupConsistencyPct: nextPct };
      }),
      fleet: prev.fleet.map((truck) => {
        if (truck.ward !== wardName) return truck;
        const exists = truck.missedStreets.includes(streetName);
        if (arrived && exists) {
          return {
            ...truck,
            missedStreets: truck.missedStreets.filter((s) => s !== streetName),
          };
        }
        if (!arrived && !exists) {
          return {
            ...truck,
            missedStreets: [...truck.missedStreets, streetName],
          };
        }
        return truck;
      }),
    }));
  }, []);

  const openCouncillorMailer = useCallback((target) => {
    if (!target) return;
    setCouncillorModalTarget({
      ...target,
      openedAtMs: Date.now(),
    });
  }, []);

  const closeCouncillorMailer = useCallback(() => {
    setCouncillorModalTarget(null);
  }, []);

  const escalateToCouncillor = useCallback((reportId) => {
    if (!reportId) return;
    setCivicState((prev) => ({
      ...prev,
      reports: prev.reports.map((r) =>
        r.id === reportId
          ? {
              ...r,
              escalatedToCouncillorCount:
                (r.escalatedToCouncillorCount || 0) + 1,
            }
          : r,
      ),
    }));
  }, []);

  const loginSession = useCallback((session) => {
    setCivicState((prev) => ({
      ...prev,
      authSession: session,
    }));
    setIsLoginModalOpen(false);
  }, []);

  const logoutSession = useCallback(() => {
    setCivicState((prev) => ({
      ...prev,
      authSession: null,
    }));
  }, []);

  const value = useMemo(
    () => ({
      reports: civicState.reports,
      fleet: civicState.fleet,
      roadCuts: civicState.roadCuts,
      wards: civicState.wards,
      bwgLogs: civicState.bwgLogs,
      streetCheckIns: civicState.streetCheckIns || {},
      approvedClusterIds: civicState.approvedClusterIds || [],
      policySimulations: civicState.policySimulations || {
        seoulRfid: false,
        singaporeDuctBins: false,
        tokyoPrecision: false,
      },
      authSession: civicState.authSession,
      smartBinClusters,
      telemetrySummary,
      activeRole,
      setActiveRole,
      selectedWard,
      setSelectedWard,
      selectedStreetId,
      setSelectedStreetId,
      citizenDraftPin,
      setCitizenDraftPin,
      optimizedRoute,
      setOptimizedRoute,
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
      liveStreamEnabled,
      toggleLiveStream,
      lastStreamTick,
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
      resetDemoData,
      upvoteReport,
      addReport,
      resolveReport,
      rejectReport,
      toggleWardMoratorium,
      approveBinCluster,
      reallocateSurplusFleet,
      toggleRoadMoratorium,
      togglePolicySimulation,
      addBwgLog,
      recordTipperCheckIn,
      flagCameraDetection,
      loginSession,
      logoutSession,
    }),
    [
      civicState,
      smartBinClusters,
      telemetrySummary,
      activeRole,
      selectedWard,
      selectedStreetId,
      citizenDraftPin,
      optimizedRoute,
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
      liveStreamEnabled,
      toggleLiveStream,
      lastStreamTick,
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
      resetDemoData,
      upvoteReport,
      addReport,
      resolveReport,
      rejectReport,
      toggleWardMoratorium,
      approveBinCluster,
      reallocateSurplusFleet,
      toggleRoadMoratorium,
      togglePolicySimulation,
      addBwgLog,
      recordTipperCheckIn,
      flagCameraDetection,
      loginSession,
      logoutSession,
    ],
  );

  return (
    <CivicContext.Provider value={value}>{children}</CivicContext.Provider>
  );
}

export function useCivic() {
  const ctx = useContext(CivicContext);
  if (!ctx) {
    throw new Error('useCivic must be used inside a CivicProvider');
  }
  return ctx;
}
