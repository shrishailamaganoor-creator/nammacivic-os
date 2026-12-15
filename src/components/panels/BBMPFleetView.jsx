import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  Ban,
  Camera,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  EyeOff,
  Lock,
  MapPin,
  Mic,
  Navigation,
  QrCode,
  Route,
  ShieldCheck,
  Sparkles,
  Truck,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { useCivic } from '../../context/CivicContext';
import { createCivicPhotoUri } from '../../data/bengaluruSeed';
import {
  createDashcamSnapshotUri,
  processFieldPhotoFile,
} from '../../utils/imageFingerprint';
import {
  computeNearestNeighborRoute,
  formatCategoryLabel,
  formatIstTime,
  matchesSearchAndBounds,
} from '../../utils/spatial';
import { StarRatingBar } from '../CivicCharts';
import GeoCameraModal from '../GeoCameraModal';
import KannadaVoiceWidget, {
  speakCivicConfirmation,
} from '../KannadaVoiceWidget';
import QrScannerModal from '../QrScannerModal';
import { tr } from '../../utils/i18n';

const MIXED_REASON_TAGS = [
  'Hazardous/Sanitary Mixed',
  'Unsegregated Bulk',
];

export default function BBMPFleetView() {
  const {
    fleet,
    reports,
    authSession,
    selectedWard,
    selectedEntity,
    setSelectedEntity,
    focusMap,
    liveStreamEnabled,
    optimizedRoute,
    setOptimizedRoute,
    flagCameraDetection,
    addReport,
    resolveReport,
    rejectReport,
    setMobileView,
    searchQuery,
    filterByMapBounds,
    mapViewportBounds,
    langMode,
  } = useCivic();

  const [isDashcamOpen, setIsDashcamOpen] = useState(false);
  const [isWorkerVoiceOpen, setIsWorkerVoiceOpen] = useState(false);
  const [workerVoiceTranscript, setWorkerVoiceTranscript] = useState('');
  const [workerVoiceChip, setWorkerVoiceChip] = useState(null);
  const [manualTruckId, setManualTruckId] = useState(fleet[0]?.id || null);
  const [wardOnlyTickets, setWardOnlyTickets] = useState(true);
  const [resolutionTicketId, setResolutionTicketId] = useState(null);
  const [afterPhoto, setAfterPhoto] = useState(null);
  const [secondAnglePhoto, setSecondAnglePhoto] = useState(null);
  const [qrVerifiedAsset, setQrVerifiedAsset] = useState(null);
  const [qrError, setQrError] = useState(null);
  const [isWorkerQrModalOpen, setIsWorkerQrModalOpen] = useState(false);
  const [isWorkerCameraOpen, setIsWorkerCameraOpen] = useState(false);
  const [isAfterStaleSim, setIsAfterStaleSim] = useState(false);
  const [lockCountdown, setLockCountdown] = useState(null);
  const [mixedPhoto, setMixedPhoto] = useState(null);
  const [mixedReasonTag, setMixedReasonTag] = useState(MIXED_REASON_TAGS[0]);
  const [mixedNotes, setMixedNotes] = useState('');
  const [actionBanner, setActionBanner] = useState(null);

  const visibleFleet = useMemo(
    () =>
      selectedWard === 'ALL'
        ? fleet
        : fleet.filter((t) => t.ward === selectedWard),
    [fleet, selectedWard],
  );

  const activeTruck = useMemo(() => {
    if (selectedEntity?.type === 'truck') {
      const matched = fleet.find((t) => t.id === selectedEntity.id);
      if (matched) return matched;
    }
    return (
      visibleFleet.find((t) => t.id === manualTruckId) ||
      visibleFleet[0] ||
      fleet[0]
    );
  }, [fleet, visibleFleet, selectedEntity, manualTruckId]);

  const sortedOpenTickets = useMemo(() => {
    const base = reports.filter(
      (r) =>
        r.status === 'OPEN' &&
        (!wardOnlyTickets || r.ward === activeTruck?.ward) &&
        matchesSearchAndBounds({
          textParts: [
            r.id,
            r.streetName,
            r.ward,
            formatCategoryLabel(r.category),
            r.agency,
          ],
          lat: r.lat,
          lng: r.lng,
          searchQuery,
          filterByMapBounds,
          mapViewportBounds,
        }),
    );
    return [...base].sort((a, b) => {
      if ((b.upvotes || 0) !== (a.upvotes || 0)) {
        return (b.upvotes || 0) - (a.upvotes || 0);
      }
      return (a.slaHoursRemaining || 99) - (b.slaHoursRemaining || 99);
    });
  }, [
    reports,
    wardOnlyTickets,
    activeTruck?.ward,
    searchQuery,
    filterByMapBounds,
    mapViewportBounds,
  ]);

  const activeResolutionTicket = useMemo(() => {
    if (!resolutionTicketId) return null;
    return (
      reports.find(
        (r) => r.id === resolutionTicketId && r.status === 'OPEN',
      ) || null
    );
  }, [reports, resolutionTicketId]);

  useEffect(() => {
    if (!activeResolutionTicket) return undefined;
    const onEsc = (e) => {
      if (e.key === 'Escape') {
        setResolutionTicketId(null);
      }
    };
    window.addEventListener('keydown', onEsc);
    return () => window.removeEventListener('keydown', onEsc);
  }, [activeResolutionTicket]);

  useEffect(() => {
    if (lockCountdown === null || lockCountdown <= 0) return undefined;
    const timer = window.setInterval(() => {
      setLockCountdown((prev) => {
        if (prev === null || prev <= 1) return 0;
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [lockCountdown]);

  const handleSelectTruck = (truck) => {
    setManualTruckId(truck.id);
    setSelectedEntity({ type: 'truck', id: truck.id });
    const pos = truck.routeCoords[truck.currentIndex] || truck.routeCoords[0];
    focusMap(pos, 15);
  };

  const handleOpenTicketResolution = (ticket) => {
    setResolutionTicketId(ticket.id);
    setSelectedEntity({ type: 'report', id: ticket.id });
    setAfterPhoto(null);
    setSecondAnglePhoto(null);
    setQrVerifiedAsset(null);
    setQrError(null);
    setIsAfterStaleSim(false);
    setLockCountdown(null);
    setMixedPhoto(null);
    setActionBanner(null);
    focusMap([ticket.lat, ticket.lng], 17);
  };

  const handleWorkerVoiceQuickReport = () => {
    if (!activeTruck) return;
    const chip = workerVoiceChip || {
      category: 'GARBAGE_BLACKSPOT',
      enLabel: 'Garbage',
      knLabel: 'ಕಸ',
      streetHint: 'Field Route Alert',
    };
    const pos =
      activeTruck.routeCoords[activeTruck.currentIndex] ||
      activeTruck.routeCoords[0];
    const hashHex = Date.now().toString(16).slice(-12).padStart(16, 'f');
    const created = addReport({
      category: chip.category,
      ward: activeTruck.ward,
      wardNumber: activeTruck.wardNumber,
      streetName: `${activeTruck.routeName} (${chip.streetHint})`,
      lat: pos[0],
      lng: pos[1],
      voiceTranscript: workerVoiceTranscript || `${chip.knLabel} Field Voice Note`,
      imageHash: `phash:${hashHex}`,
      beforePhoto: createCivicPhotoUri({
        mode: chip.category === 'DUG_ROAD' ? 'ROAD' : chip.category === 'CD_DEBRIS' ? 'DEBRIS' : 'BLACKSPOT',
        title: `CREW VOICE LOG · ${activeTruck.id}`,
        ward: `WARD ${activeTruck.wardNumber} · ${activeTruck.ward.toUpperCase()}`,
        subtitle: workerVoiceTranscript || `${chip.knLabel} (${chip.enLabel}) · WORKER MIC`,
        stamp: `VOICE-TAG · ${activeTruck.id} · ${chip.enLabel.toUpperCase()}`,
        accent: '#1A73E8',
      }),
      agency: 'BBMP',
      slaHoursRemaining: chip.category === 'GARBAGE_BLACKSPOT' ? 24 : 48,
      officerEmail: `si.${activeTruck.ward.toLowerCase().replace(/\s+/g, '')}${activeTruck.wardNumber}@bbmp.gov.in`,
    });
    setSelectedEntity({ type: 'report', id: created.id });
    focusMap(pos, 16);
    speakCivicConfirmation(
      `ನಮ್ಮ ಸಿವಿಕ್ ಕಾರ್ಮಿಕರ ವರದಿ ದಾಖಲಾಗಿದೆ. Worker voice report ${created.id} logged.`,
      'kn-IN',
    );
    setWorkerVoiceTranscript('');
    setActionBanner({
      tone: 'cobalt',
      text: `Worker Kannada voice report #${created.id} pinned on ${activeTruck.routeName}.`,
    });
  };

  const handleSimulateCameraDetection = () => {
    if (!activeTruck) return;
    const result = flagCameraDetection(activeTruck.id);
    if (!result?.report) return;
    setResolutionTicketId(result.report.id);
    setSelectedEntity({ type: 'report', id: result.report.id });
    focusMap([result.report.lat, result.report.lng], 17);
    setActionBanner({
      tone: 'amber',
      text: `Edge cam flagged #${result.report.id} (${result.snapshot.flag}) at ${activeTruck.id} live GPS.`,
    });
  };

  const handleOptimizeRoute = () => {
    if (!activeTruck) return;
    const plan = computeNearestNeighborRoute(activeTruck, reports);
    if (!plan) return;
    setOptimizedRoute(plan);
    focusMap(plan.startCoord, 14);
    setActionBanner({
      tone: 'cobalt',
      text: `Optimized route ready for ${activeTruck.id}: ${plan.baselineKm} km → ${plan.optimizedKm} km (-${plan.savingsPct}%).`,
    });
  };

  const handleAfterFileUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processFieldPhotoFile(file);
      const fileAgeMin = Math.round(
        Math.max(0, (Date.now() - (file.lastModified || Date.now())) / 60000),
      );
      setIsAfterStaleSim(fileAgeMin > 10);
      setAfterPhoto({
        url: processed.photoUrl,
        label: processed.label,
        proximityMeters: 11,
        capturedAtMs: Date.now(),
        exifAgeMinutes: fileAgeMin,
      });
    } catch {
      setActionBanner({
        tone: 'crimson',
        text: 'Failed to read After image file.',
      });
    }
    event.target.value = '';
  };

  const handleSampleCleanPhoto = () => {
    if (!activeResolutionTicket) return;
    setIsAfterStaleSim(false);
    setAfterPhoto({
      url: createCivicPhotoUri({
        mode: 'CLEAN',
        title: `AFTER · ${activeResolutionTicket.streetName}`,
        ward: `WARD ${activeResolutionTicket.wardNumber} · VERIFIED CLEAN`,
        subtitle: `${activeResolutionTicket.lat.toFixed(4)}° N, ${activeResolutionTicket.lng.toFixed(4)}° E · ${activeTruck?.id || 'BBMP'}`,
        stamp: `CLEARED · LIVE CAPTURE (<1M) · ${authSession?.identifier || activeResolutionTicket.officerEmail}`,
        accent: '#059669',
      }),
      label: 'verified_clean_curbside.jpg',
      proximityMeters: 8,
      capturedAtMs: Date.now(),
      exifAgeMinutes: 0,
    });
  };

  const handleSecondAngleUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processFieldPhotoFile(file);
      setSecondAnglePhoto({
        url: processed.photoUrl,
        label: processed.label,
      });
    } catch {
      setActionBanner({
        tone: 'crimson',
        text: 'Failed to read 2nd angle photo.',
      });
    }
    event.target.value = '';
  };

  const handleCaptureSecondAngleSample = () => {
    if (!activeResolutionTicket) return;
    setSecondAnglePhoto({
      url: createCivicPhotoUri({
        mode: 'CLEAN',
        title: `2ND ANGLE · ${activeResolutionTicket.streetName}`,
        ward: `WARD ${activeResolutionTicket.wardNumber} · WIDE STREET FRAME`,
        subtitle: `PERIMETER CHECK · ${qrVerifiedAsset?.binId || activeTruck?.id || 'BBMP'}`,
        stamp: 'ANTI-COLLUSION 2ND ANGLE MATCHED',
        accent: '#1A73E8',
      }),
      label: 'wide_angle_street_frame.jpg',
    });
  };

  const isAfterFresh = Boolean(afterPhoto) && !isAfterStaleSim;
  const isSecondAngleOrLockReady =
    Boolean(secondAnglePhoto) || lockCountdown === 0;
  const isQrPresent = Boolean(qrVerifiedAsset);
  const canVerifyAndClean =
    isQrPresent && isAfterFresh && isSecondAngleOrLockReady;

  const handleVerifyCleaned = () => {
    if (!activeResolutionTicket || !canVerifyAndClean) return;
    resolveReport(activeResolutionTicket.id, {
      afterPhoto: afterPhoto.url,
      officerEmail:
        authSession?.mode === 'OFFICER'
          ? authSession.identifier
          : activeResolutionTicket.officerEmail,
      verificationMeta: {
        qrVerifiedBinId: qrVerifiedAsset.binId,
        secondAngleVerified: Boolean(secondAnglePhoto),
        lockVerified: lockCountdown === 0,
        freshnessMinutes: isAfterStaleSim ? 18 : afterPhoto.exifAgeMinutes ?? 0,
        integrityBadge: 'Evidence Integrity: Verified (EXIF + Geofence Match)',
      },
    });
    speakCivicConfirmation(
      `ಕೆಲಸ ಪೂರ್ಣಗೊಂಡಿದೆ. Ticket ${activeResolutionTicket.id} verified clean.`,
      'kn-IN',
    );
    setActionBanner({
      tone: 'emerald',
      text: `Ticket #${activeResolutionTicket.id} marked VERIFIED_CLEAN with EXIF + Geofence + QR Proof.`,
    });
    setResolutionTicketId(null);
    setAfterPhoto(null);
    setSecondAnglePhoto(null);
    setQrVerifiedAsset(null);
    setQrError(null);
    setLockCountdown(null);
    setMixedPhoto(null);
  };

  const handleMixedFileUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processFieldPhotoFile(file);
      setMixedPhoto({
        url: processed.photoUrl,
        label: processed.label,
      });
    } catch {
      setActionBanner({
        tone: 'crimson',
        text: 'Failed to read Mixed-Waste photo file.',
      });
    }
    event.target.value = '';
  };

  const handleSampleMixedPhoto = () => {
    if (!activeResolutionTicket) return;
    setMixedPhoto({
      url: createCivicPhotoUri({
        mode: 'BLACKSPOT',
        title: `DISPUTE · ${activeResolutionTicket.streetName}`,
        ward: `WARD ${activeResolutionTicket.wardNumber} · MIXED LOAD EVIDENCE`,
        subtitle: `${mixedReasonTag} · WORKER DISPUTE LOGGED`,
        stamp: `STANDOFF-PROOF · ${activeTruck?.id || 'BBMP'} · ${mixedReasonTag}`,
        accent: '#D97706',
      }),
      label: 'mixed_waste_dispute_evidence.jpg',
    });
  };

  const handleRejectMixed = () => {
    if (!activeResolutionTicket || !mixedPhoto || !mixedReasonTag) return;
    const reasonText = mixedNotes.trim()
      ? `${mixedReasonTag}: ${mixedNotes.trim()}`
      : `${mixedReasonTag}: Unsegregated waste requires source separation prior to tipper pickup.`;
    rejectReport(
      activeResolutionTicket.id,
      reasonText,
      authSession?.mode === 'OFFICER'
        ? authSession.identifier
        : activeResolutionTicket.officerEmail,
      mixedPhoto.url,
    );
    speakCivicConfirmation(
      `Dispute logged on ${activeResolutionTicket.id}. Crew shielded from SLA penalty.`,
      'en-IN',
    );
    setActionBanner({
      tone: 'amber',
      text: `Dispute logged on #${activeResolutionTicket.id} (${mixedReasonTag}). Worker protected from SLA penalty.`,
    });
    setResolutionTicketId(null);
    setAfterPhoto(null);
    setSecondAnglePhoto(null);
    setQrVerifiedAsset(null);
    setQrError(null);
    setLockCountdown(null);
    setIsAfterStaleSim(false);
    setMixedPhoto(null);
    setMixedNotes('');
  };

  return (
    <div className="divide-y divide-[#E8EAED]">
      {/* Header */}
      <div className="flex items-start justify-between gap-2 pb-3">
        <div>
          <h1 className="text-base font-medium leading-snug text-[#202124]">
            {tr('fleet_title', langMode)}
          </h1>
          <p className="text-xs leading-snug text-[#70757A]">
            {tr('fleet_subtitle', langMode)}
          </p>
        </div>
        <span
          className={`font-mono-data shrink-0 rounded-full px-2.5 py-0.5 text-[10px] font-medium ${
            liveStreamEnabled
              ? 'bg-[#E6F4EA] text-[#188038]'
              : 'bg-[#F1F3F4] text-[#5F6368]'
          }`}
        >
          {liveStreamEnabled ? 'STREAM 3S' : 'PAUSED'}
        </span>
      </div>

      {/* 1. COLLAPSIBLE LIVE 360° DASHCAM STRIP AT THE TOP */}
      {activeTruck && (
        <section className="py-3">
          <button
            type="button"
            onClick={() => setIsDashcamOpen((prev) => !prev)}
            aria-expanded={isDashcamOpen}
            className="flex w-full items-center justify-between gap-2 text-left"
          >
            <div className="flex min-w-0 items-center gap-2">
              <Camera
                className="h-4 w-4 shrink-0 text-[#188038]"
                aria-hidden="true"
              />
              <div className="min-w-0">
                <div className="truncate text-[13px] font-medium text-[#202124]">
                  {tr('fleet_dashcamStrip', langMode)} · {activeTruck.id}
                </div>
                <div className="font-mono-data truncate text-[11px] text-[#70757A]">
                  {activeTruck.dashcamSnapshots.length} frames · DPDP Auto-Blurred
                </div>
              </div>
            </div>
            {isDashcamOpen ? (
              <ChevronUp className="h-4 w-4 shrink-0 text-[#5F6368]" />
            ) : (
              <ChevronDown className="h-4 w-4 shrink-0 text-[#5F6368]" />
            )}
          </button>

          {isDashcamOpen && (
            <div className="mt-2.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="inline-flex items-center gap-1.5 rounded-full bg-[#E6F4EA] px-2.5 py-1 text-[10px] font-medium text-[#188038]">
                  <EyeOff className="h-3 w-3 shrink-0" aria-hidden="true" />
                  <span>DPDP Privacy: Faces &amp; Plates Blurred on Edge</span>
                </div>
                <span className="font-mono-data text-[10px] text-[#70757A]">
                  ~15 MB/shift
                </span>
              </div>

              <div className="flex gap-2 overflow-x-auto pb-1">
                {activeTruck.dashcamSnapshots.map((snap) => {
                  const previewUrl = createDashcamSnapshotUri({
                    vehicleId: activeTruck.id,
                    flag: snap.flag,
                    lat: snap.lat,
                    lng: snap.lng,
                    timestampLabel: `${formatIstTime(snap.timestamp)} IST`,
                  });
                  return (
                    <button
                      key={snap.id}
                      type="button"
                      onClick={() => {
                        focusMap([snap.lat, snap.lng], 17);
                        setMobileView('MAP');
                      }}
                      className="w-48 shrink-0 overflow-hidden rounded-xl border border-[#E8EAED] bg-white text-left hover:bg-[#F8F9FA]"
                    >
                      <img
                        src={previewUrl}
                        alt={`Edge dashcam frame ${snap.id} (${snap.flag})`}
                        className="h-24 w-full object-cover"
                      />
                      <div className="flex items-center justify-between px-2 py-1.5 text-[10px]">
                        <span className="font-mono-data text-[#70757A]">
                          {formatIstTime(snap.timestamp)} IST
                        </span>
                        <span
                          className={`font-mono-data font-semibold ${
                            snap.flag === 'CLEAR'
                              ? 'text-[#188038]'
                              : snap.flag === 'OVERFLOW_DETECTED'
                                ? 'text-[#D93025]'
                                : 'text-[#92400E]'
                          }`}
                        >
                          {snap.flag}
                        </span>
                      </div>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={handleSimulateCameraDetection}
                className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-2 text-xs font-medium text-[#92400E] hover:bg-amber-100 sm:min-h-[38px]"
              >
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                {tr('fleet_simCamFlag', langMode)}
              </button>
            </div>
          )}
        </section>
      )}

      {/* 1B. WORKER KANNADA VOICE-FIRST FIELD LOGGER */}
      <section className="py-3">
        <button
          type="button"
          onClick={() => setIsWorkerVoiceOpen((prev) => !prev)}
          aria-expanded={isWorkerVoiceOpen}
          className="flex w-full items-center justify-between gap-2 text-left"
        >
          <div className="flex min-w-0 items-center gap-2">
            <Mic className="h-4 w-4 shrink-0 text-[#1A73E8]" aria-hidden="true" />
            <div className="min-w-0">
              <div className="truncate text-[13px] font-medium text-[#202124]">
                {tr('fleet_crewVoice', langMode)}
              </div>
              <div className="truncate text-[11px] text-[#70757A]">
                Zero-typing crew field issue &amp; drain/road alert
              </div>
            </div>
          </div>
          {isWorkerVoiceOpen ? (
            <ChevronUp className="h-4 w-4 shrink-0 text-[#5F6368]" />
          ) : (
            <ChevronDown className="h-4 w-4 shrink-0 text-[#5F6368]" />
          )}
        </button>

        {isWorkerVoiceOpen && (
          <div className="mt-2.5 space-y-2">
            <KannadaVoiceWidget
              mode="WORKER"
              selectedCategory={workerVoiceChip?.category || 'GARBAGE_BLACKSPOT'}
              activeChipId={workerVoiceChip?.id || 'GARBAGE'}
              transcript={workerVoiceTranscript}
              onTranscriptChange={setWorkerVoiceTranscript}
              onChipSelect={(chip) => setWorkerVoiceChip(chip)}
            />
            <button
              type="button"
              onClick={handleWorkerVoiceQuickReport}
              className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white shadow-2xs hover:bg-[#1557B0] sm:min-h-[42px]"
            >
              <Mic className="h-3.5 w-3.5" aria-hidden="true" />
              {tr('fleet_logVoiceBtn', langMode)} ({activeTruck?.id})
            </button>
          </div>
        )}
      </section>

      {actionBanner && (
        <div
          className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
            actionBanner.tone === 'emerald'
              ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
              : actionBanner.tone === 'cobalt'
                ? 'border-[#0052CC]/25 bg-[#0052CC]/10 text-[#0052CC]'
                : actionBanner.tone === 'crimson'
                  ? 'border-rose-200 bg-rose-50 text-rose-800'
                  : 'border-amber-200 bg-amber-50 text-amber-800'
          }`}
        >
          {actionBanner.text}
        </div>
      )}

      {/* Fleet Vehicle Selector & Shortest-Travel Route Optimizer */}
      <section className="space-y-2.5 py-3">
        <div className="flex gap-1.5 overflow-x-auto pb-1 no-scrollbar">
          {visibleFleet.map((truck) => {
            const isSelected = activeTruck?.id === truck.id;
            return (
              <button
                key={truck.id}
                type="button"
                onClick={() => handleSelectTruck(truck)}
                className={`shrink-0 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                  isSelected
                    ? 'bg-[#C2E7FF] text-[#001D35]'
                    : 'border border-[#DADCE0] bg-white text-[#3C4043] hover:bg-[#F8F9FA]'
                }`}
              >
                <span className="font-mono-data">{truck.id.replace('BBMP-', '')}</span> · {truck.ward}
              </button>
            );
          })}
        </div>

        {activeTruck && (
          <div className="space-y-2.5 rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-3 text-xs">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <Truck className="h-4 w-4 text-[#188038]" aria-hidden="true" />
                  <span className="font-medium text-[#202124]">
                    {activeTruck.routeName}
                  </span>
                </div>
                <div className="mt-0.5 text-[11px] text-[#70757A]">
                  {activeTruck.driverName} · GPS Pings{' '}
                  <span className="font-mono-data font-semibold text-[#202124]">
                    {activeTruck.gpsVerifiedPings}/{activeTruck.targetPings}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  const pos =
                    activeTruck.routeCoords[activeTruck.currentIndex] ||
                    activeTruck.routeCoords[0];
                  focusMap(pos, 15);
                  setMobileView('MAP');
                }}
                className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-full bg-[#C2E7FF]/70 px-3 py-1.5 text-[11px] font-medium text-[#001D35] hover:bg-[#C2E7FF] sm:min-h-[32px] sm:py-1"
              >
                <MapPin className="h-3 w-3" aria-hidden="true" />
                {tr('fleet_locate', langMode)}
              </button>
            </div>

            {activeTruck.missedStreets.length > 0 && (
              <div className="rounded-lg bg-[#FCE8E6] px-2.5 py-1.5 text-[11px] font-medium text-[#C5221F]">
                Missed Segments: {activeTruck.missedStreets.join(', ')}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-2 pt-1">
              <button
                type="button"
                onClick={handleOptimizeRoute}
                className="inline-flex min-h-[40px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white shadow-xs transition-colors hover:bg-[#1557B0]"
              >
                <Route className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                <span>{tr('fleet_optimizeBtn', langMode)}</span>
              </button>
              {optimizedRoute && (
                <button
                  type="button"
                  onClick={() => setOptimizedRoute(null)}
                  className="min-h-[40px] rounded-full border border-[#DADCE0] bg-white px-3 py-2 text-xs font-medium text-[#3C4043] hover:bg-[#F1F3F4]"
                >
                  Clear
                </button>
              )}
            </div>

            {optimizedRoute && optimizedRoute.truckId === activeTruck.id && (
              <div className="space-y-1.5 rounded-xl border border-[#D2E3FC] bg-white p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                  <span className="inline-flex items-center gap-1 font-medium text-[#1A73E8]">
                    <Navigation className="h-3 w-3" aria-hidden="true" />
                    Distance: {optimizedRoute.baselineKm} km →{' '}
                    {optimizedRoute.optimizedKm} km
                  </span>
                  <span className="font-mono-data rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[10px] font-medium text-[#188038]">
                    -{optimizedRoute.savingsPct}% fuel &amp; time
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-1 text-[10px] text-[#202124]">
                  {optimizedRoute.stops.map((s) => (
                    <span
                      key={s.id}
                      className="font-mono-data rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[#1967D2]"
                    >
                      {s.order}. {s.label.split(',')[0]} ({s.legKm}km)
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </section>

      {/* 2. GOOGLE MAPS-STYLE ASSIGNED TICKET QUEUE WITH THUMBNAILS */}
      <section className="pt-3">
        <div className="mb-1 flex items-center justify-between gap-2">
          <h2 className="text-[13px] font-medium text-[#202124]">
            {tr('fleet_ticketQueue', langMode)} ({sortedOpenTickets.length})
          </h2>
          <button
            type="button"
            onClick={() => setWardOnlyTickets((prev) => !prev)}
            className="rounded-full border border-[#DADCE0] bg-white px-3 py-1 text-[11px] font-medium text-[#3C4043] hover:bg-[#F8F9FA]"
          >
            {wardOnlyTickets ? `${activeTruck?.ward} Only` : 'All 4 Wards'}
          </button>
        </div>

        {sortedOpenTickets.length === 0 ? (
          <div className="py-5 text-center text-xs text-[#70757A]">
            Zero open tickets match current filters. Expand Dashcam Strip or switch to All 4 Wards.
          </div>
        ) : (
          <div className="divide-y divide-[#E8EAED]">
            {sortedOpenTickets.map((ticket) => {
              const selected = activeResolutionTicket?.id === ticket.id;
              const priorityRating = Number(
                Math.min(5, 2.4 + (ticket.upvotes || 0) / 10).toFixed(1),
              );
              return (
                <div
                  key={ticket.id}
                  className={`-mx-2 rounded-xl px-2 py-3 transition-colors ${
                    selected ? 'bg-[#F8FAFF]' : 'hover:bg-[#F8F9FA]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <h3 className="truncate text-[15px] font-medium text-[#202124]">
                        {ticket.streetName}
                      </h3>
                      <div className="mt-0.5">
                        <StarRatingBar
                          score5={priorityRating}
                          countText={`${ticket.upvotes} upvotes`}
                        />
                      </div>
                      <div className="mt-0.5 truncate text-xs text-[#70757A]">
                        {formatCategoryLabel(ticket.category)} · {ticket.ward}
                        {ticket.source === 'CAMERA_FLAGGED' ? ' · Edge Cam' : ''}
                      </div>
                      <div className="mt-0.5 flex items-center gap-1.5 text-xs">
                        <span className="font-medium text-[#D93025]">
                          SLA {ticket.slaHoursRemaining}h rem
                        </span>
                        <span className="text-[#70757A]">·</span>
                        <span className="font-mono-data text-[#70757A]">
                          {ticket.id}
                        </span>
                      </div>
                    </div>

                    <img
                      src={ticket.beforePhoto}
                      alt={ticket.streetName}
                      className="h-[84px] w-[84px] shrink-0 rounded-xl border border-[#E8EAED] object-cover"
                    />
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => handleOpenTicketResolution(ticket)}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#C2E7FF]/70 px-3.5 py-1.5 text-xs font-medium text-[#001D35] hover:bg-[#C2E7FF] sm:min-h-[34px]"
                    >
                      <ShieldCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      {tr('fleet_uploadResolve', langMode)}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedEntity({ type: 'report', id: ticket.id });
                        focusMap([ticket.lat, ticket.lng], 17);
                        setMobileView('MAP');
                      }}
                      className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-[#DADCE0] bg-white px-3 py-1.5 text-xs font-medium text-[#3C4043] hover:bg-[#F8F9FA] sm:min-h-[34px]"
                    >
                      <MapPin className="h-3.5 w-3.5 text-[#1A73E8]" aria-hidden="true" />
                      {tr('fleet_flyPin', langMode)}
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. SLIDE-OVER GOOGLE SIDEBAR TICKET RESOLUTION DRAWER */}
      {activeResolutionTicket && (
        <div
          className="fixed top-[104px] right-2 bottom-2 left-2 z-30 flex flex-col overflow-x-hidden overflow-y-auto rounded-2xl border border-[#DADCE0] bg-white p-4 text-[#202124] shadow-[0_6px_24px_rgba(60,64,67,0.28)] lg:top-0 lg:right-auto lg:bottom-0 lg:left-0 lg:w-[408px] lg:rounded-none lg:border-y-0 lg:border-l-0 lg:border-r"
          role="dialog"
          aria-modal="false"
          aria-labelledby="worker-resolution-drawer-title"
        >
          <div className="flex w-full min-w-0 max-w-full flex-col">
            <div className="flex items-start justify-between gap-2 border-b border-black/[0.06] pb-3">
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <h2
                    id="worker-resolution-drawer-title"
                    className="font-mono-data text-sm font-semibold text-[#0A0A0A]"
                  >
                    Resolve · {activeResolutionTicket.id}
                  </h2>
                  {activeResolutionTicket.source === 'CAMERA_FLAGGED' && (
                    <span className="font-mono-data rounded-md border border-[#0052CC]/25 bg-[#0052CC]/10 px-1.5 py-0.5 text-[9px] font-semibold text-[#0052CC]">
                      EDGE CAM
                    </span>
                  )}
                </div>
                <div className="mt-0.5 text-xs font-medium text-[#0A0A0A]">
                  {activeResolutionTicket.streetName} · Ward{' '}
                  {activeResolutionTicket.wardNumber}
                </div>
                <div className="font-mono-data mt-0.5 text-[10px] text-[#52525B]">
                  {activeResolutionTicket.lat.toFixed(5)},{' '}
                  {activeResolutionTicket.lng.toFixed(5)} ·{' '}
                  {formatIstTime(activeResolutionTicket.createdAt)} IST
                </div>
              </div>
              <button
                type="button"
                onClick={() => setResolutionTicketId(null)}
                aria-label="Close resolution drawer"
                className="rounded-lg p-1.5 text-[#52525B] hover:bg-[#F5F5F3] hover:text-[#0A0A0A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4 text-xs">
              {actionBanner && (
                <div
                  className={`rounded-xl border px-3 py-2 text-[11px] font-medium ${
                    actionBanner.tone === 'emerald'
                      ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                      : actionBanner.tone === 'cobalt'
                        ? 'border-[#0052CC]/25 bg-[#0052CC]/10 text-[#0052CC]'
                        : actionBanner.tone === 'crimson'
                          ? 'border-rose-200 bg-rose-50 text-rose-800'
                          : 'border-amber-200 bg-amber-50 text-[#92400E]'
                  }`}
                >
                  {actionBanner.text}
                </div>
              )}

              {/* Fixed h-44 w-full BEFORE Photo */}
              <div>
                <div className="mb-1 flex items-center justify-between text-[10px] text-[#52525B]">
                  <span className="font-semibold">BEFORE EVIDENCE (READ-ONLY)</span>
                  <span className="font-mono-data font-semibold text-[#DC2626]">
                    {activeResolutionTicket.imageHash}
                  </span>
                </div>
                <div className="h-44 w-full overflow-hidden rounded-xl border border-black/[0.06] bg-[#F7F7F5]">
                  <img
                    src={activeResolutionTicket.beforePhoto}
                    alt={`Before evidence for ${activeResolutionTicket.id}`}
                    className="h-44 w-full object-cover"
                  />
                </div>
              </div>

              {/* Step 1: Physical Bin QR Presence Check */}
              <section className="space-y-2 rounded-xl border border-[#D2E3FC] bg-[#F8FAFF] p-3">
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#1967D2]">
                    <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                    {tr('fleet_step1Qr', langMode)}
                  </span>
                  {qrVerifiedAsset ? (
                    <span className="font-mono-data rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[10px] font-semibold text-[#188038]">
                      QR VERIFIED ✓
                    </span>
                  ) : (
                    <span className="font-mono-data rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                      REQUIRED
                    </span>
                  )}
                </div>

                {qrError && (
                  <div className="rounded-lg border border-rose-200 bg-[#FCE8E6] px-2.5 py-1.5 text-[11px] font-medium text-[#C5221F]">
                    {qrError}
                  </div>
                )}

                {qrVerifiedAsset ? (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#CEEAD6] bg-white px-2.5 py-1.5 text-[11px] text-[#137333]">
                    <span className="font-mono-data truncate font-semibold">
                      {qrVerifiedAsset.payload}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setQrVerifiedAsset(null);
                        setQrError(null);
                      }}
                      className="shrink-0 text-[10px] underline"
                    >
                      Re-scan
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setIsWorkerQrModalOpen(true)}
                    className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-3 py-2 text-xs font-semibold text-white hover:bg-[#1557B0]"
                  >
                    <QrCode className="h-3.5 w-3.5" aria-hidden="true" />
                    {tr('fleet_verifyQrBtn', langMode)}
                  </button>
                )}
              </section>

              {/* Step 2: Before -> After Proof + Anti-Cheating Checks */}
              <section className="space-y-2.5 rounded-xl border border-black/[0.06] bg-[#F7F7F5] p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="inline-flex items-center gap-1.5 font-semibold text-[#0A0A0A]">
                    <CheckCircle2
                      className="h-3.5 w-3.5 text-[#059669]"
                      aria-hidden="true"
                    />
                    {tr('fleet_step2Proof', langMode)}
                  </span>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setIsWorkerCameraOpen(true)}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1 rounded-xl bg-[#1A73E8] px-2.5 py-1.5 text-center text-[10px] font-semibold leading-snug text-white shadow-2xs hover:bg-[#1557B0] sm:min-h-[38px]"
                    >
                      <Camera className="h-3 w-3 shrink-0" aria-hidden="true" />
                      <span>{tr('drawer_useLiveCam', langMode)}</span>
                    </button>
                    <label
                      htmlFor="worker-after-upload"
                      className="inline-flex min-h-[44px] cursor-pointer items-center justify-center gap-1 rounded-xl border border-black/15 bg-white px-2.5 py-1.5 text-center text-[10px] font-medium leading-snug text-[#0A0A0A] hover:bg-[#F5F5F3] sm:min-h-[38px]"
                    >
                      <Upload
                        className="h-3 w-3 shrink-0 text-[#059669]"
                        aria-hidden="true"
                      />
                      <span>{tr('drawer_uploadFile', langMode)}</span>
                    </label>
                    <input
                      id="worker-after-upload"
                      type="file"
                      accept="image/*"
                      onChange={handleAfterFileUpload}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      onClick={handleSampleCleanPhoto}
                      className="col-span-2 min-h-[40px] rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-center text-[10px] font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      Use Verified Clean Street Sample
                    </button>
                  </div>
                </div>

                {/* Fixed h-44 w-full AFTER preview container */}
                <div className="relative h-44 w-full overflow-hidden rounded-xl border border-black/[0.06] bg-white">
                  {afterPhoto ? (
                    <>
                      <img
                        src={afterPhoto.url}
                        alt="After remediation proof"
                        className="h-44 w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setAfterPhoto(null);
                          setIsAfterStaleSim(false);
                        }}
                        aria-label="Remove After photo"
                        className="absolute top-2 right-2 rounded-lg bg-white/95 p-1 text-[#0A0A0A] shadow-sm hover:bg-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1.5 px-4 text-center text-[11px] text-[#52525B]">
                      <Lock
                        className="h-4 w-4 text-[#92400E]"
                        aria-hidden="true"
                      />
                      <span>
                        Upload an After street photo (&lt;10 min live capture) to begin
                      </span>
                    </div>
                  )}
                </div>

                {/* Anti-Cheating Freshness Check + Second Angle / 30s Lock */}
                {afterPhoto && (
                  <div className="space-y-2 rounded-xl border border-[#E8EAED] bg-white p-2.5 text-[11px]">
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 font-medium ${
                          isAfterStaleSim ? 'text-[#C5221F]' : 'text-[#188038]'
                        }`}
                      >
                        <Clock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        {isAfterStaleSim
                          ? 'Stale Capture (>10m) — Blocked'
                          : `10-Min Live Capture Freshness Verified (${afterPhoto.exifAgeMinutes ?? 0}m ago)`}
                      </span>
                      {isAfterStaleSim ? (
                        <button
                          type="button"
                          onClick={() => setIsWorkerCameraOpen(true)}
                          className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[10px] font-semibold text-[#C5221F] hover:bg-rose-100"
                        >
                          Capture Fresh Photo
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setIsAfterStaleSim(true)}
                          className="rounded-full border border-[#DADCE0] px-2 py-0.5 text-[10px] font-medium text-[#5F6368] hover:bg-[#F8F9FA]"
                        >
                          Test &gt;10m Stale
                        </button>
                      )}
                    </div>

                    <div className="border-t border-[#E8EAED] pt-2">
                      <div className="mb-1.5 flex items-center justify-between">
                        <span className="font-semibold text-[#202124]">
                          2nd-Angle Confirmation (or 30s Lock)
                        </span>
                        {isSecondAngleOrLockReady && (
                          <span className="font-mono-data text-[10px] font-semibold text-[#188038]">
                            PASSED ✓
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <label
                          htmlFor="worker-second-angle-upload"
                          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#DADCE0] bg-white px-2.5 py-1 text-[10px] font-medium text-[#202124] hover:bg-[#F8F9FA]"
                        >
                          <Camera className="h-3 w-3 text-[#1A73E8]" aria-hidden="true" />
                          Upload 2nd Angle
                        </label>
                        <input
                          id="worker-second-angle-upload"
                          type="file"
                          accept="image/*"
                          onChange={handleSecondAngleUpload}
                          className="sr-only"
                        />
                        <button
                          type="button"
                          onClick={handleCaptureSecondAngleSample}
                          className={`rounded-full px-2.5 py-1 text-[10px] font-semibold ${
                            secondAnglePhoto
                              ? 'bg-[#E6F4EA] text-[#188038]'
                              : 'bg-[#E8F0FE] text-[#1967D2] hover:bg-[#D2E3FC]'
                          }`}
                        >
                          {secondAnglePhoto
                            ? '2nd Angle Captured ✓'
                            : 'Capture 2nd Angle Confirmation'}
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            if (lockCountdown === null) {
                              setLockCountdown(30);
                            } else if (lockCountdown > 0) {
                              setLockCountdown(0);
                            }
                          }}
                          className={`font-mono-data rounded-full border px-2.5 py-1 text-[10px] font-medium ${
                            lockCountdown === 0
                              ? 'border-[#CEEAD6] bg-[#E6F4EA] text-[#188038]'
                              : 'border-[#DADCE0] bg-white text-[#3C4043]'
                          }`}
                        >
                          {lockCountdown === null
                            ? 'Start 30s Lock'
                            : lockCountdown > 0
                              ? `Lock ${lockCountdown}s (Tap Fast-Verify)`
                              : '30s Lock Verified ✓'}
                        </button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Upfront 3-Gate Lock Checklist */}
                <div className="rounded-xl border border-black/[0.06] bg-white px-2.5 py-2 text-[11px]">
                  <div className="mb-1 text-[10px] font-semibold uppercase tracking-wide text-[#52525B]">
                    {tr('fleet_lockChecklist', langMode)}
                  </div>
                  <div className="grid grid-cols-1 gap-1 sm:grid-cols-3">
                    <span
                      className={`font-medium ${
                        isQrPresent ? 'text-[#188038]' : 'text-[#92400E]'
                      }`}
                    >
                      {isQrPresent ? '✓' : '○'} Bin QR Matched
                    </span>
                    <span
                      className={`font-medium ${
                        isAfterFresh ? 'text-[#188038]' : 'text-[#92400E]'
                      }`}
                    >
                      {isAfterFresh ? '✓' : '○'} Photo &lt;10m Fresh
                    </span>
                    <span
                      className={`font-medium ${
                        isSecondAngleOrLockReady ? 'text-[#188038]' : 'text-[#92400E]'
                      }`}
                    >
                      {isSecondAngleOrLockReady ? '✓' : '○'} 2nd Angle / 30s Lock
                    </span>
                  </div>
                </div>

                {canVerifyAndClean && (
                  <div className="flex items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-2 text-[11px] text-emerald-800">
                    <span className="inline-flex items-center gap-1.5 font-semibold">
                      <ShieldCheck className="h-4 w-4 shrink-0" aria-hidden="true" />
                      Evidence Integrity: Verified (EXIF + Geofence Match)
                    </span>
                    <Unlock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  </div>
                )}

                <button
                  type="button"
                  disabled={!canVerifyAndClean}
                  onClick={handleVerifyCleaned}
                  className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium shadow-sm transition-colors ${
                    canVerifyAndClean
                      ? 'bg-[#059669] text-white hover:bg-emerald-700'
                      : 'cursor-not-allowed border border-black/10 bg-white text-[#52525B] opacity-50'
                  }`}
                >
                  {canVerifyAndClean ? (
                    <Unlock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  ) : (
                    <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  )}
                  <span>{tr('fleet_verifyCleaned', langMode)}</span>
                </button>
              </section>

              {/* Mixed-Waste Standoff Handler */}
              <section className="space-y-2.5 rounded-xl border border-amber-200 bg-amber-50/70 p-3">
                <div className="flex items-center gap-1.5 font-semibold text-amber-900">
                  <AlertTriangle
                    className="h-3.5 w-3.5 text-[#92400E]"
                    aria-hidden="true"
                  />
                  <span>{tr('fleet_mixedTitle', langMode)}</span>
                </div>

                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="mixed-reason-tag"
                      className="mb-1 block text-[10px] font-medium text-[#52525B]"
                    >
                      Reason Tag
                    </label>
                    <select
                      id="mixed-reason-tag"
                      value={mixedReasonTag}
                      onChange={(e) => setMixedReasonTag(e.target.value)}
                      className="w-full rounded-xl border border-black/10 bg-white px-2.5 py-1.5 text-[11px] text-[#0A0A0A]"
                    >
                      {MIXED_REASON_TAGS.map((tag) => (
                        <option key={tag} value={tag}>
                          {tag}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label
                      htmlFor="mixed-reason-notes"
                      className="mb-1 block text-[10px] font-medium text-[#52525B]"
                    >
                      Field Note (Optional)
                    </label>
                    <input
                      id="mixed-reason-notes"
                      type="text"
                      value={mixedNotes}
                      onChange={(e) => setMixedNotes(e.target.value)}
                      placeholder="Mixed wet + inert load"
                      className="w-full rounded-xl border border-black/10 bg-white px-2.5 py-1.5 text-[11px] text-[#0A0A0A] placeholder-[#52525B]"
                    />
                  </div>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[#0A0A0A]">
                    Mixed-Waste Photo Proof
                  </span>
                  <div className="flex items-center gap-1.5">
                    <label
                      htmlFor="worker-mixed-upload"
                      className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-black/15 bg-white px-2.5 py-1 text-[10px] font-medium text-[#0A0A0A] hover:bg-[#F5F5F3]"
                    >
                      <Upload
                        className="h-3 w-3 text-[#D97706]"
                        aria-hidden="true"
                      />
                      Upload Proof
                    </label>
                    <input
                      id="worker-mixed-upload"
                      type="file"
                      accept="image/*"
                      onChange={handleMixedFileUpload}
                      className="sr-only"
                    />
                    <button
                      type="button"
                      onClick={handleSampleMixedPhoto}
                      className="rounded-xl border border-amber-300 bg-white px-2.5 py-1 text-[10px] font-semibold text-amber-800 hover:bg-amber-100"
                    >
                      Use Mixed-Waste Sample Photo
                    </button>
                  </div>
                </div>

                <div className="relative h-44 w-full overflow-hidden rounded-xl border border-black/[0.06] bg-white">
                  {mixedPhoto ? (
                    <>
                      <img
                        src={mixedPhoto.url}
                        alt="Mixed waste standoff evidence"
                        className="h-44 w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setMixedPhoto(null)}
                        aria-label="Remove mixed waste proof"
                        className="absolute top-2 right-2 rounded-lg bg-white/95 p-1 text-[#0A0A0A] shadow-sm hover:bg-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </>
                  ) : (
                    <div className="flex h-full w-full items-center justify-center px-4 text-center text-[11px] text-[#52525B]">
                      Attach mixed-waste photo to log dispute &amp; shield crew
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!mixedPhoto || !mixedReasonTag}
                  onClick={handleRejectMixed}
                  className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium shadow-sm transition-colors ${
                    mixedPhoto && mixedReasonTag
                      ? 'bg-[#92400E] text-white hover:bg-amber-900'
                      : 'cursor-not-allowed border border-black/10 bg-white text-[#52525B] opacity-50'
                  }`}
                >
                  <Ban className="h-3.5 w-3.5" aria-hidden="true" />
                  {tr('fleet_rejectMixed', langMode)}
                </button>
              </section>
            </div>
          </div>
        </div>
      )}
      <QrScannerModal
        isOpen={isWorkerQrModalOpen}
        mode="WORKER"
        defaultWard={activeResolutionTicket?.ward || activeTruck?.ward}
        onScanComplete={(asset) => {
          if (
            activeResolutionTicket &&
            asset.ward &&
            asset.ward !== activeResolutionTicket.ward
          ) {
            setQrError(
              `Ward Mismatch — Wrong Bin QR (${asset.binId} belongs to ${asset.ward}, expected ${activeResolutionTicket.ward}).`,
            );
            setQrVerifiedAsset(null);
            return;
          }
          setQrError(null);
          setQrVerifiedAsset(asset);
          speakCivicConfirmation(
            `Bin QR ${asset.binId} verified at Ward ${asset.wardNumber}.`,
            'en-IN',
          );
        }}
        onClose={() => setIsWorkerQrModalOpen(false)}
      />

      <GeoCameraModal
        isOpen={isWorkerCameraOpen}
        mode="WORKER"
        wardName={activeResolutionTicket?.ward || activeTruck?.ward || 'Mahadevapura'}
        wardNumber={activeResolutionTicket?.wardNumber || activeTruck?.wardNumber || 82}
        streetName={activeResolutionTicket?.streetName || activeTruck?.routeName || 'Ward Corridor'}
        fallbackLat={activeResolutionTicket?.lat || 12.9856}
        fallbackLng={activeResolutionTicket?.lng || 77.7289}
        onCaptureConfirm={(captured) => {
          setIsAfterStaleSim(false);
          setAfterPhoto({
            url: captured.photoUrl,
            label: `${captured.evidenceId} · ${captured.label}`,
            proximityMeters: captured.proximityMeters ?? 8,
            capturedAtMs: captured.capturedAtMs,
            exifAgeMinutes: 0,
          });
        }}
        onClose={() => setIsWorkerCameraOpen(false)}
      />
    </div>
  );
}
