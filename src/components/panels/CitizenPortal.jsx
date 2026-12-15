import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Camera,
  Check,
  CheckCircle2,
  Copy,
  Crosshair,
  Flame,
  Layers,
  Lock,
  Mail,
  MapPin,
  MessageCircle,
  Mic,
  Phone,
  QrCode,
  ReceiptIndianRupee,
  RefreshCw,
  ShieldCheck,
  ThumbsUp,
  Truck,
  Upload,
  UserCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { useCivic } from '../../context/CivicContext';
import { STREET_PRESETS } from '../../data/bengaluruSeed';
import {
  createSampleFieldPhoto,
  processFieldPhotoFile,
} from '../../utils/imageFingerprint';
import {
  distanceMeters,
  formatCategoryLabel,
  formatFleetStatus,
  formatIstTime,
  matchesSearchAndBounds,
} from '../../utils/spatial';
import {
  buildBilingualWhatsAppText,
  buildWhatsAppBotReportHref,
  buildWhatsAppShareHref,
  copyTextToClipboard,
} from '../../utils/whatsappShare';
import { tr } from '../../utils/i18n';
import { StarRatingBar } from '../CivicCharts';
import EscalationModal from '../EscalationModal';
import GeoCameraModal from '../GeoCameraModal';
import KannadaVoiceWidget, {
  speakCivicConfirmation,
} from '../KannadaVoiceWidget';
import QrScannerModal from '../QrScannerModal';

const REPORT_CATEGORIES = [
  { id: 'GARBAGE_BLACKSPOT', label: 'Garbage Blackspot', slaHours: 24, agency: 'BBMP' },
  { id: 'CD_DEBRIS', label: 'C&D Debris', slaHours: 48, agency: 'BBMP' },
  { id: 'DUG_ROAD', label: 'Repeatedly Dug Road', slaHours: 48, agency: 'BWSSB' },
  { id: 'ILLEGAL_FEE', label: 'Unofficial Cash Demand', slaHours: 24, agency: 'BBMP' },
];

export default function CitizenPortal() {
  const {
    reports,
    fleet,
    wards,
    bwgLogs,
    streetCheckIns,
    selectedStreetId,
    setSelectedStreetId,
    citizenDraftPin,
    setCitizenDraftPin,
    isReportDrawerOpen,
    setIsReportDrawerOpen,
    selectedEntity,
    setSelectedEntity,
    focusMap,
    upvoteReport,
    addReport,
    addBwgLog,
    recordTipperCheckIn,
    setMobileView,
    liveStreamEnabled,
    policySimulations,
    searchQuery,
    filterByMapBounds,
    mapViewportBounds,
    openCouncillorMailer,
    effectiveOnline,
    toggleSimulatedOffline,
    offlineQueue,
    flushOfflineQueue,
    extortionDailyLimitReached,
    fileSealedExtortionPacket,
    langMode,
  } = useCivic();

  const activePreset = useMemo(
    () =>
      STREET_PRESETS.find((s) => s.id === selectedStreetId) ||
      STREET_PRESETS[0],
    [selectedStreetId],
  );

  const activeWard = useMemo(
    () =>
      wards.find((w) => w.wardName === activePreset.ward) || wards[0],
    [wards, activePreset],
  );

  const assignedTruck = useMemo(
    () =>
      fleet.find((t) => t.id === activePreset.vehicleId) ||
      fleet.find((t) => t.ward === activePreset.ward) ||
      fleet[0],
    [fleet, activePreset],
  );

  const todayCheckIn =
    streetCheckIns[`${activePreset.ward}::${activePreset.streetName}`] || null;

  const isStreetMissed = Boolean(
    assignedTruck?.missedStreets.includes(activePreset.streetName),
  );
  const penaltyShieldActive =
    isStreetMissed || (activeWard?.pickupConsistencyPct ?? 100) < 75;

  const [subTab, setSubTab] = useState('FEED');
  const [category, setCategory] = useState('GARBAGE_BLACKSPOT');
  const [activeVoiceChipId, setActiveVoiceChipId] = useState('GARBAGE');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [customStreetInput, setCustomStreetInput] = useState(null);
  const [draftPhoto, setDraftPhoto] = useState(null);
  const [photoError, setPhotoError] = useState(null);
  const [submitBanner, setSubmitBanner] = useState(null);
  const [lastFiledReport, setLastFiledReport] = useState(null);
  const [copiedWhatsAppId, setCopiedWhatsAppId] = useState(null);
  const [showSharePreview, setShowSharePreview] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isGeoCameraOpen, setIsGeoCameraOpen] = useState(false);
  const [lockedQrAsset, setLockedQrAsset] = useState(null);
  const [escalationState, setEscalationState] = useState(null);

  const [extortionFeeTier, setExtortionFeeTier] = useState('RESIDENTIAL');
  const [extortionDemandInr, setExtortionDemandInr] = useState('250');
  const [extortionVoiceNote, setExtortionVoiceNote] = useState('');
  const [extortionReceiptPhoto, setExtortionReceiptPhoto] = useState(null);
  const [extortionFeedback, setExtortionFeedback] = useState(null);
  const [bwgComplex, setBwgComplex] = useState('Prestige Shantiniketan Phase II');
  const [customBwgWard, setCustomBwgWard] = useState(null);
  const [bwgWet, setBwgWet] = useState('420');
  const [bwgDry, setBwgDry] = useState('260');
  const [bwgSanitary, setBwgSanitary] = useState('45');
  const [bwgSpecial, setBwgSpecial] = useState('14');
  const [bwgConfirmation, setBwgConfirmation] = useState(null);

  const streetInput = lockedQrAsset
    ? lockedQrAsset.streetName
    : customStreetInput ?? activePreset.streetName;
  const bwgWard = customBwgWard ?? activePreset.ward;
  const effectiveWardName = lockedQrAsset?.ward || activePreset.ward;
  const effectiveWardNumber =
    lockedQrAsset?.wardNumber || activePreset.wardNumber;

  const activeCoords = useMemo(() => {
    if (lockedQrAsset) {
      return {
        lat: lockedQrAsset.lat,
        lng: lockedQrAsset.lng,
        source: 'QR_SCAN',
      };
    }
    if (citizenDraftPin) {
      return {
        lat: citizenDraftPin.lat,
        lng: citizenDraftPin.lng,
        source: citizenDraftPin.source,
      };
    }
    return {
      lat: activePreset.lat,
      lng: activePreset.lng,
      source: 'STREET_DEFAULT',
    };
  }, [lockedQrAsset, citizenDraftPin, activePreset]);

  const guardAnalysis = useMemo(() => {
    if (draftPhoto?.imageHash) {
      const hashMatch = reports.find(
        (r) => r.imageHash === draftPhoto.imageHash,
      );
      if (hashMatch) {
        return {
          status: 'COPY_BLOCKED',
          matchedReport: hashMatch,
        };
      }
    }

    const openReports = reports.filter((r) => r.status === 'OPEN');
    let nearest = null;
    let nearestMeters = Infinity;

    for (const candidate of openReports) {
      const dist = distanceMeters(
        activeCoords.lat,
        activeCoords.lng,
        candidate.lat,
        candidate.lng,
      );
      if (dist < nearestMeters) {
        nearestMeters = dist;
        nearest = candidate;
      }
    }

    if (nearest && nearestMeters < 30) {
      return {
        status: 'DUPLICATE_NEARBY',
        nearestReport: nearest,
        distanceMeters: Math.max(1, Math.round(nearestMeters)),
      };
    }

    return { status: 'VALID' };
  }, [draftPhoto, reports, activeCoords]);

  const handleStreetChange = (nextId) => {
    const preset = STREET_PRESETS.find((s) => s.id === nextId);
    if (!preset) return;
    setSelectedStreetId(nextId);
    setLockedQrAsset(null);
    setCustomStreetInput(null);
    setCustomBwgWard(null);
    setCitizenDraftPin({
      lat: preset.lat,
      lng: preset.lng,
      source: 'STREET_PIN',
    });
    focusMap([preset.lat, preset.lng], 15);
    setSubmitBanner(null);
  };

  const handleUseStreetPin = () => {
    setLockedQrAsset(null);
    setCitizenDraftPin({
      lat: activePreset.lat,
      lng: activePreset.lng,
      source: 'STREET_PIN',
    });
    setCustomStreetInput(null);
    focusMap([activePreset.lat, activePreset.lng], 16);
  };

  const handleQrScanComplete = (asset) => {
    if (!asset) return;
    setLockedQrAsset(asset);
    setCitizenDraftPin({
      lat: asset.lat,
      lng: asset.lng,
      source: 'QR_SCAN',
    });
    setCustomStreetInput(asset.streetName);
    focusMap([asset.lat, asset.lng], 17);
    setIsReportDrawerOpen(true);
    speakCivicConfirmation(
      `QR scanned for ${asset.binId}, Ward ${asset.wardNumber}`,
      'en-IN',
    );
  };

  const handleNearbyTestPin = () => {
    const nearLat = 12.98574;
    const nearLng = 77.72898;
    setCitizenDraftPin({
      lat: nearLat,
      lng: nearLng,
      source: 'NEARBY_TEST',
    });
    setCustomStreetInput('ITPL Main Rd Junction (18m Offset)');
    focusMap([nearLat, nearLng], 18);
  };

  const handlePhotoUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    setPhotoError(null);
    setSubmitBanner(null);
    try {
      const processed = await processFieldPhotoFile(file);
      setDraftPhoto(processed);
    } catch {
      setPhotoError('Could not read image file. Try a JPEG/PNG photo.');
    }
    event.target.value = '';
  };

  const handleSamplePhoto = (mode) => {
    setPhotoError(null);
    setSubmitBanner(null);
    const sampleExisting =
      reports.find((r) => r.id === 'NC-2026-8201') || reports[0];
    const sample = createSampleFieldPhoto({
      mode,
      streetName: streetInput || activePreset.streetName,
      ward: activePreset.ward,
      wardNumber: activePreset.wardNumber,
      category,
      existingHash: sampleExisting?.imageHash || 'phash:9f4c2a81e70d3b14',
    });
    setDraftPhoto(sample);
  };

  const handleMergeCorroborate = () => {
    if (guardAnalysis.status !== 'DUPLICATE_NEARBY') return;
    const target = guardAnalysis.nearestReport;
    upvoteReport(target.id, {
      enableUndo: true,
      toastMessage: `Merged & corroborated #${target.id} (+1 priority)`,
    });
    setSelectedEntity({ type: 'report', id: target.id });
    focusMap([target.lat, target.lng], 17);
    setDraftPhoto(null);
    setCitizenDraftPin(null);
    setIsReportDrawerOpen(false);
    setSubmitBanner({
      tone: 'emerald',
      text: `Merged & corroborated #${target.id} (+1 priority · ${target.upvotes + 1} total).`,
    });
  };

  const handleSubmitReport = (event) => {
    event.preventDefault();
    if (guardAnalysis.status !== 'VALID') return;

    const categoryMeta =
      REPORT_CATEGORIES.find((c) => c.id === category) || REPORT_CATEGORIES[0];

    if (category === 'ILLEGAL_FEE') {
      const parsedDemand = Number(extortionDemandInr);
      if (!Number.isFinite(parsedDemand) || parsedDemand <= 0) {
        setPhotoError('Enter demanded cash amount greater than ₹0.');
        return;
      }
      if (!extortionVoiceNote && !extortionReceiptPhoto) {
        setPhotoError(
          'Attach a 10-second voice note or receipt photo for sealed evidence verification.',
        );
        return;
      }
      const resCap = activeWard?.statutoryMonthlyFeeInr || activePreset.residentialFeeInr;
      const comCap = Math.max(resCap + 40, activePreset.commercialFeeInr);
      const tierLabel =
        extortionFeeTier === 'COMMERCIAL'
          ? `Commercial Cap (₹${comCap}/mo)`
          : `Residential Cap (₹${resCap}/mo)`;
      const res = fileSealedExtortionPacket({
        ward: effectiveWardName,
        wardNumber: effectiveWardNumber,
        streetName: streetInput.trim() || activePreset.streetName,
        lat: activeCoords.lat,
        lng: activeCoords.lng,
        feeTierSelected: tierLabel,
        demandedAmountInr: parsedDemand,
        voiceNoteTranscript: extortionVoiceNote || null,
        voiceDurationSec: extortionVoiceNote ? 10 : 0,
        receiptPhotoUrl: extortionReceiptPhoto?.photoUrl || draftPhoto?.photoUrl,
        imageHash: extortionReceiptPhoto?.imageHash || draftPhoto?.imageHash,
      });

      if (res.blocked) {
        setPhotoError(res.reason);
        return;
      }

      setLastFiledReport(res.report);
      setShowSharePreview(false);
      setDraftPhoto(null);
      setLockedQrAsset(null);
      setCitizenDraftPin(null);
      setVoiceTranscript('');
      setExtortionVoiceNote('');
      setExtortionReceiptPhoto(null);
      setIsReportDrawerOpen(false);
      if (!res.queuedOffline) {
        setSelectedEntity({ type: 'report', id: res.report.id });
        focusMap([res.report.lat, res.report.lng], 16);
      }
      speakCivicConfirmation(
        'ನಮ್ಮ ಸಿವಿಕ್ ವರದಿ ದಾಖಲಾಗಿದೆ. Sealed evidence packet logged.',
        'kn-IN',
      );
      setSubmitBanner({
        tone: res.queuedOffline ? 'amber' : 'emerald',
        queuedOffline: res.queuedOffline,
        text: res.queuedOffline
          ? `Queued Offline — Will Auto-Sync (#${res.report.id} Sealed Evidence Packet).`
          : `Sealed Evidence Packet #${res.report.id} logged (Opens after 2 independent ward signals).`,
      });
      return;
    }

    const finalPhoto =
      draftPhoto ||
      createSampleFieldPhoto({
        mode: 'FRESH',
        streetName: streetInput || activePreset.streetName,
        ward: effectiveWardName,
        wardNumber: effectiveWardNumber,
        category,
      });

    const created = addReport(
      {
        category,
        ward: effectiveWardName,
        wardNumber: effectiveWardNumber,
        streetName: streetInput.trim() || activePreset.streetName,
        lat: activeCoords.lat,
        lng: activeCoords.lng,
        binId: lockedQrAsset?.binId || null,
        voiceTranscript: voiceTranscript.trim() || null,
        imageHash: finalPhoto.imageHash,
        beforePhoto: finalPhoto.photoUrl,
        agency: categoryMeta.agency,
        slaHoursRemaining: categoryMeta.slaHours,
        officerEmail: `si.${effectiveWardName.toLowerCase().replace(/\s+/g, '')}${effectiveWardNumber}@bbmp.gov.in`,
      },
      { queueIfOffline: true },
    );

    setLastFiledReport(created);
    setShowSharePreview(false);
    if (!created.queuedOffline) {
      setSelectedEntity({ type: 'report', id: created.id });
      focusMap([created.lat, created.lng], 16);
    }
    setDraftPhoto(null);
    setLockedQrAsset(null);
    setCitizenDraftPin(null);
    setVoiceTranscript('');
    setIsReportDrawerOpen(false);
    speakCivicConfirmation(
      `ನಮ್ಮ ಸಿವಿಕ್ ವರದಿ ದಾಖಲಾಗಿದೆ. Ticket ${created.id} filed for ${created.ward}.`,
      'kn-IN',
    );
    setSubmitBanner({
      tone: created.queuedOffline ? 'amber' : 'emerald',
      queuedOffline: created.queuedOffline,
      text: created.queuedOffline
        ? `Queued Offline — Will Auto-Sync (#${created.id} saved locally for ${created.ward}).`
        : `Ticket #${created.id} logged (${categoryMeta.slaHours}h SLA · ${created.ward}).`,
    });
  };

  const handleExtortionReceiptUpload = async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try {
      const processed = await processFieldPhotoFile(file);
      setExtortionReceiptPhoto(processed);
      setExtortionFeedback(null);
    } catch {
      setExtortionFeedback({
        tone: 'crimson',
        text: 'Could not read receipt photo. Try JPEG/PNG.',
      });
    }
    event.target.value = '';
  };

  const handleSimulateReceiptPhoto = () => {
    const sample = createSampleFieldPhoto({
      mode: 'FRESH',
      streetName: `${activePreset.streetName} · Bylaw Receipt Proof`,
      ward: activePreset.ward,
      wardNumber: activePreset.wardNumber,
      category: 'ILLEGAL_FEE',
    });
    setExtortionReceiptPhoto(sample);
    setExtortionFeedback(null);
  };

  const handleReportExtortion = () => {
    const parsedDemand = Number(extortionDemandInr);
    if (!Number.isFinite(parsedDemand) || parsedDemand <= 0) {
      setExtortionFeedback({
        tone: 'crimson',
        text: 'Enter demanded cash amount greater than ₹0.',
      });
      return;
    }

    if (!extortionVoiceNote && !extortionReceiptPhoto) {
      setExtortionFeedback({
        tone: 'crimson',
        text: 'Select Fee Card tier and attach a 10s voice note or receipt photo first.',
      });
      return;
    }

    const resCap = activeWard?.statutoryMonthlyFeeInr || activePreset.residentialFeeInr;
    const comCap = Math.max(resCap + 40, activePreset.commercialFeeInr);
    const tierLabel =
      extortionFeeTier === 'COMMERCIAL'
        ? `Commercial Cap (₹${comCap}/mo)`
        : `Residential Cap (₹${resCap}/mo)`;

    const result = fileSealedExtortionPacket({
      ward: activePreset.ward,
      wardNumber: activePreset.wardNumber,
      streetName: activePreset.streetName,
      lat: activePreset.lat,
      lng: activePreset.lng,
      feeTierSelected: tierLabel,
      demandedAmountInr: parsedDemand,
      voiceNoteTranscript: extortionVoiceNote || null,
      voiceDurationSec: extortionVoiceNote ? 10 : 0,
      receiptPhotoUrl: extortionReceiptPhoto?.photoUrl,
      imageHash: extortionReceiptPhoto?.imageHash,
    });

    if (result.blocked) {
      setExtortionFeedback({ tone: 'crimson', text: result.reason });
      return;
    }

    setLastFiledReport(result.report);
    if (!result.queuedOffline) {
      setSelectedEntity({ type: 'report', id: result.report.id });
      focusMap([result.report.lat, result.report.lng], 16);
    }
    setExtortionVoiceNote('');
    setExtortionReceiptPhoto(null);
    speakCivicConfirmation(
      'Sealed extortion evidence packet logged. No individual named.',
      'en-IN',
    );
    setExtortionFeedback({
      tone: 'emerald',
      text: result.queuedOffline
        ? `Queued Offline (#${result.report.id}) — SEALED EVIDENCE PACKET (Opens after 2 independent ward signals).`
        : `Filed #${result.report.id} as SEALED EVIDENCE PACKET (Opens after 2 independent ward signals).`,
    });
  };

  const handleCopyWhatsAppText = async (targetReport) => {
    if (!targetReport) return;
    const text = buildBilingualWhatsAppText(targetReport, {
      penaltyShieldActive,
    });
    const copied = await copyTextToClipboard(text);
    if (copied) {
      setCopiedWhatsAppId(targetReport.id);
      window.setTimeout(() => setCopiedWhatsAppId(null), 2200);
    } else {
      setLastFiledReport(targetReport);
      setShowSharePreview(true);
      setSubmitBanner({
        tone: 'amber',
        text: 'Clipboard access blocked — opened copyable WhatsApp text preview below.',
      });
    }
  };

  const handleBwgSubmit = (event) => {
    event.preventDefault();
    const wetKg = Math.max(0, Number(bwgWet) || 0);
    const dryKg = Math.max(0, Number(bwgDry) || 0);
    const sanitaryKg = Math.max(0, Number(bwgSanitary) || 0);
    const specialKg = Math.max(0, Number(bwgSpecial) || 0);
    const totalKg = wetKg + dryKg + sanitaryKg + specialKg;

    if (!Number.isFinite(totalKg) || totalKg <= 0) {
      setBwgConfirmation({
        tone: 'crimson',
        text: 'Enter > 0 kg in at least one waste stream before logging.',
      });
      return;
    }

    const created = addBwgLog({
      complexName: bwgComplex.trim() || 'Apartment Complex BWG',
      ward: bwgWard,
      wetKg,
      dryKg,
      sanitaryKg,
      specialKg,
      status: 'COMPLIANT_4_STREAM',
    });

    setBwgConfirmation({
      tone: 'emerald',
      text: `Logged ${created.id} (${totalKg} kg across 4 streams).`,
    });
  };

  const openWardReports = useMemo(() => {
    const open = reports.filter(
      (r) =>
        r.status === 'OPEN' &&
        matchesSearchAndBounds({
          textParts: [
            r.id,
            r.streetName,
            r.ward,
            `W${r.wardNumber}`,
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
    return [...open].sort((a, b) => {
      const aMatch = a.ward === activePreset.ward ? 0 : 1;
      const bMatch = b.ward === activePreset.ward ? 0 : 1;
      if (aMatch !== bMatch) return aMatch - bMatch;
      return b.upvotes - a.upvotes;
    });
  }, [
    reports,
    activePreset.ward,
    searchQuery,
    filterByMapBounds,
    mapViewportBounds,
  ]);

  const streakDays = useMemo(() => {
    return activePreset.streak.map((entry, idx) => {
      if (idx === activePreset.streak.length - 1 && todayCheckIn) {
        return { ...entry, ok: todayCheckIn === 'COLLECTED' };
      }
      return entry;
    });
  }, [activePreset, todayCheckIn]);

  return (
    <div className="-mx-4 flex min-h-full flex-col justify-between bg-white">
      <div className="divide-y divide-[#E8EAED] px-4 pt-3 pb-4">
        {/* Header + Street Selector + Google Pill Tabs */}
        <div className="space-y-2.5 pb-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <h1 className="text-base font-medium leading-snug text-[#202124]">
                {tr('citizen_title', langMode)}
              </h1>
              <p className="text-xs leading-snug text-[#70757A]">
                {tr('citizen_subtitle', langMode)}
              </p>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={toggleSimulatedOffline}
                className={`font-mono-data rounded-full px-2.5 py-0.5 text-[10px] font-semibold transition-colors ${
                  effectiveOnline
                    ? 'bg-[#F1F3F4] text-[#5F6368] hover:bg-[#E8EAED]'
                    : 'bg-amber-50 text-[#92400E]'
                }`}
              >
                {effectiveOnline ? tr('nav_online', langMode) : tr('nav_offline', langMode)}
              </button>
              <span className="font-mono-data whitespace-nowrap rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[10px] font-semibold text-[#188038]">
                Ward {activePreset.wardNumber}
              </span>
            </div>
          </div>

          {(!effectiveOnline || offlineQueue.length > 0) && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 font-semibold text-[#92400E]">
                  <WifiOff className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>
                    {!effectiveOnline
                      ? 'Offline Mode — Reports Save Locally'
                      : `${offlineQueue.length} Queued Report Ready to Sync`}
                  </span>
                </div>
                {effectiveOnline && offlineQueue.length > 0 ? (
                  <button
                    type="button"
                    onClick={flushOfflineQueue}
                    className="inline-flex items-center gap-1 rounded-full bg-[#1A73E8] px-2.5 py-1 text-[10px] font-semibold text-white hover:bg-[#1557B0]"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    Sync Now
                  </button>
                ) : (
                  <span className="font-mono-data rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                    Queued Offline — Will Auto-Sync ({offlineQueue.length})
                  </span>
                )}
              </div>
              {offlineQueue.length > 0 && (
                <div className="mt-2 space-y-1">
                  {offlineQueue.map((q) => (
                    <div
                      key={q.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-white px-2 py-1 text-[11px]"
                    >
                      <span className="truncate font-medium text-[#202124]">
                        #{q.id} · {q.streetName}
                      </span>
                      <span className="font-mono-data shrink-0 rounded bg-amber-100 px-1.5 py-0.5 text-[9px] font-semibold text-[#92400E]">
                        Queued Offline — Will Auto-Sync
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div>
            <label
              htmlFor="citizen-street-select"
              className="mb-1 block text-[11px] font-medium text-[#5F6368]"
            >
              {tr('citizen_wardLabel', langMode)}
            </label>
            <select
              id="citizen-street-select"
              value={activePreset.id}
              onChange={(e) => handleStreetChange(e.target.value)}
              className="w-full rounded-xl border border-[#DADCE0] bg-white px-3 py-2 text-xs font-medium text-[#202124]"
            >
              {STREET_PRESETS.map((preset) => (
                <option key={preset.id} value={preset.id}>
                  {preset.label}
                </option>
              ))}
            </select>
          </div>

          {/* Your Ward Councillor Contact Card + 1-Click Mailer */}
          {activeWard && (
            <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5 text-xs">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#1967D2]">
                    <UserCheck className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{tr('citizen_yourCouncillor', langMode)}</span>
                  </div>
                  <div className="mt-0.5 truncate font-medium text-[#202124]">
                    {activeWard.councillorName}
                  </div>
                  <div className="truncate text-[11px] text-[#70757A]">
                    {activeWard.councillorTitle}
                  </div>
                  <div className="font-mono-data mt-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[10px] text-[#5F6368]">
                    <span className="truncate">{activeWard.councillorEmail}</span>
                    <span className="inline-flex items-center gap-0.5">
                      <Phone className="h-2.5 w-2.5" aria-hidden="true" />
                      {activeWard.wardOfficePhone}
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() =>
                    openCouncillorMailer({
                      wardName: activeWard.wardName,
                      wardNumber: activeWard.wardNumber,
                      streetName: activePreset.streetName,
                      lat: activePreset.lat,
                      lng: activePreset.lng,
                      categoryLabel: 'Ward Sanitation & Civic Oversight',
                    })
                  }
                  className="inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-3 py-2 text-[11px] font-medium text-white shadow-2xs hover:bg-[#1557B0] sm:min-h-[36px] sm:w-auto sm:shrink-0 sm:py-1.5"
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr('citizen_mailAreaCouncillor', langMode)}</span>
                </button>
              </div>
            </div>
          )}

          {/* Material-3 Pill Switcher */}
          <div className="flex gap-1.5">
            <button
              type="button"
              onClick={() => setSubTab('FEED')}
              aria-pressed={subTab === 'FEED'}
              className={`flex-1 rounded-full px-2 py-1.5 text-center text-xs font-medium leading-snug transition-colors ${
                subTab === 'FEED'
                  ? 'bg-[#C2E7FF] text-[#001D35]'
                  : 'border border-[#DADCE0] bg-white text-[#3C4043] hover:bg-[#F8F9FA]'
              }`}
            >
              {tr('citizen_tabFeed', langMode)}
            </button>
            <button
              type="button"
              onClick={() => setSubTab('FEE_BWG')}
              aria-pressed={subTab === 'FEE_BWG'}
              className={`flex-1 rounded-full px-2 py-1.5 text-center text-xs font-medium leading-snug transition-colors ${
                subTab === 'FEE_BWG'
                  ? 'bg-[#C2E7FF] text-[#001D35]'
                  : 'border border-[#DADCE0] bg-white text-[#3C4043] hover:bg-[#F8F9FA]'
              }`}
            >
              {tr('citizen_tabFee', langMode)}
            </button>
          </div>
        </div>

        {subTab === 'FEED' ? (
          <div className="divide-y divide-[#E8EAED]">
            {(submitBanner || lastFiledReport) && (
              <div className="space-y-2 py-2.5">
                {submitBanner && (
                  <div
                    className={`flex flex-wrap items-center justify-between gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                      submitBanner.tone === 'amber' || submitBanner.queuedOffline
                        ? 'border border-amber-200 bg-amber-50 text-[#92400E]'
                        : 'border border-[#CEEAD6] bg-[#E6F4EA] text-[#188038]'
                    }`}
                  >
                    <span>{submitBanner.text}</span>
                    {submitBanner.queuedOffline && (
                      <span className="font-mono-data rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#92400E]">
                        Queued Offline — Will Auto-Sync
                      </span>
                    )}
                  </div>
                )}

                {lastFiledReport && (
                  <div className="space-y-2 rounded-xl border border-emerald-200 bg-[#F8F9FA] p-2.5 text-xs">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-[#202124]">
                        {tr('citizen_evidenceCard', langMode)} · #{lastFiledReport.id}
                      </span>
                      <div className="flex items-center gap-1.5">
                        <a
                          href={buildWhatsAppShareHref(lastFiledReport, {
                            penaltyShieldActive,
                          })}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1.5 text-[11px] font-semibold text-emerald-800 hover:bg-emerald-100 sm:min-h-[34px]"
                        >
                          <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>{tr('citizen_shareWa', langMode)}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopyWhatsAppText(lastFiledReport)}
                          aria-label="Copy WhatsApp Text"
                          title="Copy WhatsApp Text"
                          className="inline-flex h-10 w-10 items-center justify-center rounded-full border border-black/15 bg-white text-[#202124] hover:bg-[#F5F5F3] sm:h-8 sm:w-8"
                        >
                          {copiedWhatsAppId === lastFiledReport.id ? (
                            <Check className="h-3.5 w-3.5 text-[#059669]" />
                          ) : (
                            <Copy className="h-3.5 w-3.5" />
                          )}
                        </button>
                      </div>
                    </div>
                    {copiedWhatsAppId === lastFiledReport.id && (
                      <div className="text-[11px] font-medium text-[#059669]">
                        Bilingual Kannada + English text copied to clipboard
                      </div>
                    )}
                    <button
                      type="button"
                      onClick={() => setShowSharePreview((prev) => !prev)}
                      className="text-[11px] font-medium text-[#1967D2] hover:underline"
                    >
                      {showSharePreview
                        ? tr('citizen_hideWa', langMode)
                        : tr('citizen_previewWa', langMode)}
                    </button>
                    {showSharePreview && (
                      <pre className="font-mono-data max-h-32 overflow-y-auto rounded-lg border border-[#E8EAED] bg-white p-2 whitespace-pre-wrap text-[10px] text-[#202124]">
                        {buildBilingualWhatsAppText(lastFiledReport, {
                          penaltyShieldActive,
                        })}
                      </pre>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* (a) LIVE TIPPER ETA + PENALTY SHIELD BANNER */}
            <section className="space-y-2.5 py-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5">
                    <Truck
                      className="h-4 w-4 text-[#188038]"
                      aria-hidden="true"
                    />
                    <span className="text-[13px] font-medium leading-snug text-[#202124]">
                      {policySimulations?.tokyoPrecision
                        ? 'Fixed 15-Min Slot: 07:15–07:30 AM'
                        : tr('citizen_tipperWindow', langMode)}
                    </span>
                  </div>
                  <div className="font-mono-data mt-0.5 text-[11px] text-[#70757A]">
                    {assignedTruck?.id} ·{' '}
                    {policySimulations?.tokyoPrecision
                      ? 'GPS-locked 15-min window · On-time telemetry verified'
                      : liveStreamEnabled
                        ? `Live Waypoint #${(assignedTruck?.currentIndex ?? 0) + 1} (${formatIstTime(assignedTruck?.lastPingAt)} IST)`
                        : activePreset.etaLabel}
                  </div>
                </div>
                <span
                  className={`font-mono-data shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    assignedTruck?.status === 'ON_SCHEDULE'
                      ? 'bg-[#E6F4EA] text-[#188038]'
                      : assignedTruck?.status === 'DELAYED_BY_35M'
                        ? 'bg-amber-50 text-[#92400E]'
                        : 'bg-[#FCE8E6] text-[#C5221F]'
                  }`}
                >
                  {formatFleetStatus(assignedTruck?.status)}
                </span>
              </div>

              {/* 7-Day Street Arrival Streak Bar */}
              <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5">
                <div className="mb-1.5 flex flex-wrap items-center justify-between gap-1 text-[11px] text-[#5F6368]">
                  <span>{tr('citizen_streakTitle', langMode)}</span>
                  <span
                    className={`font-mono-data font-semibold ${
                      activeWard.pickupConsistencyPct >= 75
                        ? 'text-[#188038]'
                        : 'text-[#D93025]'
                    }`}
                  >
                    {tr('citizen_reliability', langMode)}: {activeWard.pickupConsistencyPct}%
                  </span>
                </div>
                <div className="grid grid-cols-7 gap-1">
                  {streakDays.map((d) => (
                    <div
                      key={d.day}
                      className={`flex flex-col items-center rounded-lg py-1 text-[10px] ${
                        d.ok
                          ? 'bg-[#E6F4EA] text-[#188038]'
                          : 'bg-[#FCE8E6] text-[#C5221F]'
                      }`}
                    >
                      <span className="font-mono-data text-[9px] text-[#5F6368]">
                        {d.day}
                      </span>
                      {d.ok ? (
                        <Check className="mt-0.5 h-3 w-3" aria-label="Collected" />
                      ) : (
                        <X className="mt-0.5 h-3 w-3" aria-label="Missed" />
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* Automated Penalty Shield Banner (Evidence, Not Enforcement) */}
              {penaltyShieldActive ? (
                <div className="rounded-xl border border-[#CEEAD6] bg-[#E6F4EA]/70 p-2.5 text-xs">
                  <div className="flex items-start gap-2">
                    <ShieldCheck
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#188038]"
                      aria-hidden="true"
                    />
                    <p className="text-[11px] leading-relaxed text-[#137333]">
                      <span className="font-semibold">
                        {tr('citizen_shieldHeadline', langMode)}
                      </span>{' '}
                      · {tr('citizen_shieldDesc', langMode)}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="flex items-center gap-2 rounded-xl bg-[#E6F4EA]/70 px-2.5 py-2 text-[11px] font-medium text-[#137333]">
                  <CheckCircle2
                    className="h-3.5 w-3.5 shrink-0 text-[#188038]"
                    aria-hidden="true"
                  />
                  <span>
                    {tr('citizen_regularPickup', langMode)} · {activePreset.streetName}
                  </span>
                </div>
              )}

              {/* 1-Click Crowd Check-in */}
              <div className="space-y-1.5 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-1 text-[11px]">
                  <span className="font-medium text-[#5F6368]">
                    {tr('citizen_arrivedQuestion', langMode)}
                  </span>
                  {todayCheckIn && (
                    <span className="font-mono-data text-[10px] font-semibold text-[#188038]">
                      Logged: {todayCheckIn}
                    </span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() =>
                      recordTipperCheckIn(
                        activePreset.ward,
                        activePreset.streetName,
                        true,
                      )
                    }
                    className={`inline-flex items-center justify-center gap-1 rounded-full px-2.5 py-1.5 text-center text-xs font-medium leading-snug transition-colors ${
                      todayCheckIn === 'COLLECTED'
                        ? 'bg-[#E6F4EA] text-[#188038]'
                        : 'bg-[#C2E7FF]/60 text-[#001D35] hover:bg-[#C2E7FF]'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5 shrink-0 text-[#188038]" aria-hidden="true" />
                    <span>{tr('citizen_yesCollected', langMode)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      recordTipperCheckIn(
                        activePreset.ward,
                        activePreset.streetName,
                        false,
                      )
                    }
                    className={`inline-flex items-center justify-center gap-1 rounded-full px-2.5 py-1.5 text-center text-xs font-medium leading-snug transition-colors ${
                      todayCheckIn === 'MISSED'
                        ? 'bg-[#FCE8E6] text-[#C5221F]'
                        : 'border border-[#DADCE0] bg-white text-[#3C4043] hover:bg-[#F8F9FA]'
                    }`}
                  >
                    <X className="h-3.5 w-3.5 shrink-0 text-[#D93025]" aria-hidden="true" />
                    <span>{tr('citizen_skippedStreet', langMode)}</span>
                  </button>
                </div>
              </div>
            </section>

            {/* (c) GOOGLE MAPS-STYLE STREET REPORT LIST WITH RIGHT THUMBNAILS */}
            <section className="pt-3">
              <div className="mb-1 flex items-center justify-between gap-2">
                <h2 className="text-[13px] font-medium leading-snug text-[#202124]">
                  {tr('citizen_activeReports', langMode)} ({activePreset.ward})
                </h2>
                <span className="font-mono-data text-[11px] text-[#70757A]">
                  {openWardReports.length} open
                </span>
              </div>

              {openWardReports.length === 0 ? (
                <div className="py-6 text-center text-xs text-[#70757A]">
                  No open reports match your filter or map viewport.
                </div>
              ) : (
                <div className="divide-y divide-[#E8EAED]">
                  {openWardReports.map((report) => {
                    const isSelected =
                      selectedEntity?.type === 'report' &&
                      selectedEntity?.id === report.id;
                    const priorityRating = Number(
                      Math.min(5, 2.5 + (report.upvotes || 0) / 10).toFixed(1),
                    );
                    const isUrgent = (report.slaHoursRemaining || 24) <= 6;

                    return (
                      <div
                        key={report.id}
                        className={`-mx-2 rounded-xl px-2 py-3 transition-colors ${
                          isSelected ? 'bg-[#F8FAFF]' : 'hover:bg-[#F8F9FA]'
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <h3 className="truncate text-[15px] font-medium text-[#202124]">
                              {report.streetName}
                            </h3>
                            <div className="mt-0.5">
                              <StarRatingBar
                                score5={priorityRating}
                                countText={`${report.upvotes} votes`}
                              />
                            </div>
                            <div className="mt-0.5 truncate text-xs text-[#70757A]">
                              {tr(`cat_${report.category}`, langMode, formatCategoryLabel(report.category))} · Ward{' '}
                              {report.wardNumber}, {report.ward}
                            </div>
                            <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs">
                              <span
                                className={
                                  isUrgent
                                    ? 'font-medium text-[#D93025]'
                                    : 'font-medium text-[#188038]'
                                }
                              >
                                Open
                              </span>
                              <span className="text-[#70757A]">·</span>
                              <span className="font-mono-data text-[#70757A]">
                                {report.id} · SLA {report.slaHoursRemaining}h
                              </span>
                            </div>
                            {(report.escalatedToCouncillorCount || 0) > 0 && (
                              <div className="mt-1">
                                <span className="font-mono-data inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-2 py-0.5 text-[10px] font-medium text-[#1967D2]">
                                  Escalated to Councillor ({report.escalatedToCouncillorCount})
                                </span>
                              </div>
                            )}
                            {report.sealedEvidence && (
                              <div className="mt-1">
                                <span
                                  className={`font-mono-data inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                                    (report.upvotes || 1) >= 2
                                      ? 'bg-[#E6F4EA] text-[#188038]'
                                      : 'bg-amber-50 text-[#92400E]'
                                  }`}
                                >
                                  <Lock className="h-2.5 w-2.5" aria-hidden="true" />
                                  {(report.upvotes || 1) >= 2
                                    ? 'UNSEALED WARD EVIDENCE (2+ signals)'
                                    : 'SEALED EVIDENCE PACKET (Opens after 2 independent ward signals)'}
                                </span>
                              </div>
                            )}
                            {report.binId && (
                              <div className="mt-1">
                                <span className="font-mono-data inline-flex items-center gap-1 rounded-full bg-[#F1F3F4] px-2 py-0.5 text-[10px] font-medium text-[#3C4043]">
                                  <QrCode className="h-2.5 w-2.5" aria-hidden="true" />
                                  QR: {report.binId}
                                </span>
                              </div>
                            )}
                          </div>

                          {/* Right-Side 84x84 Rounded Thumbnail (Matching Uploaded UI) */}
                          <img
                            src={report.beforePhoto}
                            alt={report.streetName}
                            className="h-[84px] w-[84px] shrink-0 rounded-xl border border-[#E8EAED] object-cover"
                          />
                        </div>

                        {/* Soft Sky-Blue Google Pill Action Row */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              upvoteReport(report.id, {
                                enableUndo: true,
                                toastMessage: `Corroborated #${report.id} (+1 priority)`,
                              })
                            }
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#C2E7FF]/70 px-3 py-1.5 text-xs font-medium text-[#001D35] hover:bg-[#C2E7FF] sm:min-h-[32px] sm:px-2.5"
                          >
                            <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                            <span>+1 ({report.upvotes})</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => {
                              setSelectedEntity({
                                type: 'report',
                                id: report.id,
                              });
                              focusMap([report.lat, report.lng], 16);
                              setMobileView('MAP');
                            }}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#C2E7FF]/70 px-3 py-1.5 text-xs font-medium text-[#001D35] hover:bg-[#C2E7FF] sm:min-h-[32px] sm:px-2.5"
                          >
                            <MapPin className="h-3 w-3" aria-hidden="true" />
                            <span>{tr('citizen_pin', langMode)}</span>
                            <ArrowUpRight
                              className="h-3 w-3"
                              aria-hidden="true"
                            />
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              openCouncillorMailer({ reportId: report.id })
                            }
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#E8F0FE] px-3 py-1.5 text-xs font-medium text-[#1967D2] hover:bg-[#D2E3FC] sm:min-h-[32px] sm:px-2.5"
                          >
                            <Mail className="h-3 w-3" aria-hidden="true" />
                            <span>{tr('citizen_mailCouncillor', langMode)}</span>
                          </button>

                          <a
                            href={buildWhatsAppShareHref(report, {
                              penaltyShieldActive,
                            })}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50/80 px-3 py-1.5 text-xs font-medium text-emerald-800 hover:bg-emerald-100 sm:min-h-[32px] sm:px-2.5"
                          >
                            <MessageCircle className="h-3 w-3" aria-hidden="true" />
                            <span>{tr('citizen_shareWa', langMode)}</span>
                          </a>

                          <button
                            type="button"
                            onClick={() => handleCopyWhatsAppText(report)}
                            aria-label={`Copy WhatsApp Text for ${report.id}`}
                            title="Copy WhatsApp Text"
                            className="inline-flex h-11 w-11 items-center justify-center rounded-full border border-black/15 bg-white text-[#3C4043] hover:bg-[#F5F5F3] sm:h-8 sm:w-8"
                          >
                            {copiedWhatsAppId === report.id ? (
                              <Check className="h-3 w-3 text-[#059669]" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setEscalationState({
                                report,
                                openedAtMs: Date.now(),
                              })
                            }
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#FCE8E6] px-3 py-1.5 text-xs font-medium text-[#C5221F] hover:bg-[#F9D0CC] sm:min-h-[32px] sm:px-2.5"
                          >
                            <Flame className="h-3 w-3" aria-hidden="true" />
                            <span>{tr('citizen_roast', langMode)}</span>
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </section>
          </div>
        ) : (
          /* SEGMENTED SUB-TAB 2: OFFICIAL WARD FEE & EXTORTION SHIELD + 4-STREAM BWG LOGGER */
          <div className="divide-y divide-[#E8EAED]">
            <section className="space-y-2.5 py-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#202124]">
                  <ReceiptIndianRupee
                    className="h-4 w-4 text-[#92400E]"
                    aria-hidden="true"
                  />
                  {tr('fee_title', langMode)}
                </span>
                <span className="font-mono-data text-[11px] font-medium text-[#188038]">
                  Ward {activePreset.wardNumber}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5">
                  <div className="text-[11px] text-[#70757A]">
                    {tr('fee_resCap', langMode)}
                  </div>
                  <div className="font-mono-data mt-0.5 text-sm font-semibold text-[#188038]">
                    ₹{activeWard?.statutoryMonthlyFeeInr || activePreset.residentialFeeInr}/mo
                  </div>
                </div>
                <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5">
                  <div className="text-[11px] text-[#70757A]">
                    {tr('fee_comCap', langMode)}
                  </div>
                  <div className="font-mono-data mt-0.5 text-sm font-semibold text-[#202124]">
                    ₹{Math.max((activeWard?.statutoryMonthlyFeeInr || activePreset.residentialFeeInr) + 40, activePreset.commercialFeeInr)}/mo
                  </div>
                </div>
              </div>

              <div className="text-xs text-[#5F6368]">
                Active Ward Rate:{' '}
                <span className="font-mono-data font-semibold text-[#202124]">
                  ₹{activeWard.statutoryMonthlyFeeInr}/mo
                </span>
                . Unreceipted extra cash demands are illegal.
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-2.5 text-[11px] text-[#78350F]">
                <div className="flex items-center gap-1.5 font-semibold text-[#92400E]">
                  <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr('fee_sealedBanner', langMode)}</span>
                </div>
                <p className="mt-1 leading-relaxed">
                  Collector identities are never published on single unverified
                  claims. Select Fee Card tier + 10s voice note or receipt photo
                  (1 packet/day per device).
                </p>
              </div>

              <div className="space-y-2 rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5">
                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setExtortionFeeTier('RESIDENTIAL')}
                    aria-pressed={extortionFeeTier === 'RESIDENTIAL'}
                    className={`rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-medium ${
                      extortionFeeTier === 'RESIDENTIAL'
                        ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#1967D2]'
                        : 'border-[#DADCE0] bg-white text-[#3C4043]'
                    }`}
                  >
                    Residential · ₹{activeWard?.statutoryMonthlyFeeInr || activePreset.residentialFeeInr}/mo
                  </button>
                  <button
                    type="button"
                    onClick={() => setExtortionFeeTier('COMMERCIAL')}
                    aria-pressed={extortionFeeTier === 'COMMERCIAL'}
                    className={`rounded-xl border px-2.5 py-1.5 text-left text-[11px] font-medium ${
                      extortionFeeTier === 'COMMERCIAL'
                        ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#1967D2]'
                        : 'border-[#DADCE0] bg-white text-[#3C4043]'
                    }`}
                  >
                    Commercial · ₹{Math.max((activeWard?.statutoryMonthlyFeeInr || activePreset.residentialFeeInr) + 40, activePreset.commercialFeeInr)}/mo
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="extortion-demand-inr"
                      className="mb-1 block text-[10px] font-medium text-[#5F6368]"
                    >
                      Cash Demanded (₹)
                    </label>
                    <input
                      id="extortion-demand-inr"
                      type="number"
                      min="1"
                      value={extortionDemandInr}
                      onChange={(e) => setExtortionDemandInr(e.target.value)}
                      className="font-mono-data w-full rounded-xl border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs text-[#202124]"
                    />
                  </div>
                  <div className="flex items-end">
                    <button
                      type="button"
                      onClick={() =>
                        setExtortionVoiceNote(
                          '10s Kannada Audio Note: ಅಧಿಕೃತ ₹60 ಶುಲ್ಕಕ್ಕಿಂತ ₹250 ಹೆಚ್ಚುವರಿ ನಗದು ಕೇಳಲಾಗಿದೆ.',
                        )
                      }
                      className="inline-flex min-h-[34px] w-full items-center justify-center gap-1 rounded-xl border border-[#DADCE0] bg-white px-2 py-1.5 text-[11px] font-medium text-[#202124] hover:bg-[#F1F3F4]"
                    >
                      <Mic className="h-3 w-3 text-[#1A73E8]" aria-hidden="true" />
                      {extortionVoiceNote ? '10s Voice Attached ✓' : 'Attach 10s Voice Note'}
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <label
                    htmlFor="extortion-receipt-upload"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#DADCE0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#202124] hover:bg-[#F1F3F4]"
                  >
                    <Upload className="h-3 w-3 text-[#188038]" aria-hidden="true" />
                    Receipt Photo
                  </label>
                  <input
                    id="extortion-receipt-upload"
                    type="file"
                    accept="image/*"
                    onChange={handleExtortionReceiptUpload}
                    className="sr-only"
                  />
                  <button
                    type="button"
                    onClick={handleSimulateReceiptPhoto}
                    className="rounded-full border border-[#CEEAD6] bg-[#E6F4EA] px-2.5 py-1 text-[11px] font-medium text-[#188038]"
                  >
                    {extortionReceiptPhoto ? 'Receipt Sample Attached ✓' : 'Use Receipt Slip Sample'}
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={extortionDailyLimitReached}
                onClick={handleReportExtortion}
                className={`min-h-[40px] w-full rounded-full px-4 py-2 text-xs font-medium ${
                  extortionDailyLimitReached
                    ? 'cursor-not-allowed bg-[#F1F3F4] text-[#70757A]'
                    : 'bg-[#FCE8E6] text-[#C5221F] hover:bg-[#F9D0CC]'
                }`}
              >
                {extortionDailyLimitReached
                  ? 'Daily Device Limit Reached (1 Sealed Packet / Day)'
                  : tr('fee_reportIllegal', langMode)}
              </button>

              {extortionFeedback && (
                <div
                  className={`rounded-xl px-3 py-2 text-xs font-medium ${
                    extortionFeedback.tone === 'crimson'
                      ? 'bg-[#FCE8E6] text-[#C5221F]'
                      : 'bg-[#E6F4EA] text-[#137333]'
                  }`}
                >
                  {extortionFeedback.text}
                </div>
              )}
            </section>

            <section className="space-y-2.5 py-3 text-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 font-medium text-[#202124]">
                  <Layers
                    className="h-4 w-4 text-[#188038]"
                    aria-hidden="true"
                  />
                  {tr('bwg_title', langMode)}
                </span>
                <span className="font-mono-data text-[11px] text-[#70757A]">
                  {bwgLogs.length} logs
                </span>
              </div>

              {policySimulations?.seoulRfid && (
                <div className="rounded-xl bg-[#E6F4EA] px-3 py-1.5 text-[11px] font-medium text-[#137333]">
                  Seoul RFID Policy Active: -30% projected wet-waste load
                </div>
              )}

              <form onSubmit={handleBwgSubmit} className="space-y-2.5">
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label
                      htmlFor="bwg-complex-name"
                      className="mb-1 block text-[11px] text-[#70757A]"
                    >
                      Complex (100+ Units)
                    </label>
                    <input
                      id="bwg-complex-name"
                      type="text"
                      value={bwgComplex}
                      onChange={(e) => setBwgComplex(e.target.value)}
                      required
                      className="w-full rounded-xl border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs text-[#202124]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="bwg-ward-select"
                      className="mb-1 block text-[11px] text-[#70757A]"
                    >
                      Ward
                    </label>
                    <select
                      id="bwg-ward-select"
                      value={bwgWard}
                      onChange={(e) => setCustomBwgWard(e.target.value)}
                      className="w-full rounded-xl border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs text-[#202124]"
                    >
                      {wards.map((w) => (
                        <option key={w.wardNumber} value={w.wardName}>
                          {w.wardName}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  <div>
                    <label
                      htmlFor="bwg-wet-kg"
                      className="mb-1 block text-[10px] font-medium text-[#188038]"
                    >
                      Wet (kg)
                    </label>
                    <input
                      id="bwg-wet-kg"
                      type="number"
                      min="0"
                      value={bwgWet}
                      onChange={(e) => setBwgWet(e.target.value)}
                      className="font-mono-data w-full rounded-xl border border-[#DADCE0] bg-white px-2 py-1.5 text-xs text-[#202124]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="bwg-dry-kg"
                      className="mb-1 block text-[10px] font-medium text-[#1A73E8]"
                    >
                      Dry (kg)
                    </label>
                    <input
                      id="bwg-dry-kg"
                      type="number"
                      min="0"
                      value={bwgDry}
                      onChange={(e) => setBwgDry(e.target.value)}
                      className="font-mono-data w-full rounded-xl border border-[#DADCE0] bg-white px-2 py-1.5 text-xs text-[#202124]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="bwg-sanitary-kg"
                      className="mb-1 block text-[10px] font-medium text-[#92400E]"
                    >
                      Sanitary (kg)
                    </label>
                    <input
                      id="bwg-sanitary-kg"
                      type="number"
                      min="0"
                      value={bwgSanitary}
                      onChange={(e) => setBwgSanitary(e.target.value)}
                      className="font-mono-data w-full rounded-xl border border-[#DADCE0] bg-white px-2 py-1.5 text-xs text-[#202124]"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="bwg-special-kg"
                      className="mb-1 block text-[10px] font-medium text-[#D93025]"
                    >
                      Special (kg)
                    </label>
                    <input
                      id="bwg-special-kg"
                      type="number"
                      min="0"
                      value={bwgSpecial}
                      onChange={(e) => setBwgSpecial(e.target.value)}
                      className="font-mono-data w-full rounded-xl border border-[#DADCE0] bg-white px-2 py-1.5 text-xs text-[#202124]"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="min-h-[44px] w-full rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#1557B0]"
                >
                  {tr('bwg_submit', langMode)}
                </button>

                {bwgConfirmation && (
                  <div
                    className={`rounded-xl px-3 py-2 text-xs font-medium ${
                      bwgConfirmation.tone === 'crimson'
                        ? 'bg-[#FCE8E6] text-[#C5221F]'
                        : 'bg-[#E6F4EA] text-[#137333]'
                    }`}
                  >
                    {bwgConfirmation.text}
                  </div>
                )}
              </form>

              {bwgLogs.length > 0 && (
                <div className="space-y-1.5 pt-1">
                  <div className="text-[11px] font-semibold text-[#5F6368]">
                    {tr('bwg_recentLogs', langMode)}
                  </div>
                  {bwgLogs.slice(0, 3).map((entry) => (
                    <div
                      key={entry.id}
                      className="flex flex-wrap items-center justify-between gap-1 rounded-xl border border-[#E8EAED] bg-[#F8F9FA] px-2.5 py-2 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-medium text-[#202124]">
                          {entry.complexName}
                        </div>
                        <div className="font-mono-data text-[10px] text-[#70757A]">
                          {entry.ward} · W:{entry.wetKg}kg D:{entry.dryKg}kg S:{entry.sanitaryKg}kg Sp:{entry.specialKg}kg
                        </div>
                      </div>
                      <span className="font-mono-data rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[9px] font-semibold text-[#188038]">
                        {entry.wetKg + entry.dryKg + entry.sanitaryKg + entry.specialKg} kg
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        )}
      </div>

      {/* (b) BOTTOM-ANCHORED THUMB-ZONE GOOGLE BLUE PILL CTA + VOICE/QR SHORTCUTS */}
      <div className="sticky bottom-0 z-10 space-y-1.5 border-t border-[#E8EAED] bg-white px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setIsReportDrawerOpen(true)}
            className="inline-flex min-h-[44px] flex-1 items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-3.5 py-2 text-center text-xs font-medium leading-snug text-white shadow-xs transition-colors hover:bg-[#1557B0]"
          >
            <Camera className="h-4 w-4 shrink-0" aria-hidden="true" />
            <span>{tr('citizen_snapReport', langMode)}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsReportDrawerOpen(true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#D2E3FC] bg-[#F8FAFF] px-3 py-2 text-xs font-semibold text-[#1967D2] hover:bg-[#E8F0FE]"
          >
            <Mic className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span>{tr('citizen_kannadaVoice', langMode)}</span>
          </button>
          <button
            type="button"
            onClick={() => setIsQrModalOpen(true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-full border border-[#DADCE0] bg-white px-3 py-2 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
          >
            <QrCode className="h-3.5 w-3.5 shrink-0 text-[#1A73E8]" aria-hidden="true" />
            <span>{tr('citizen_scanQr', langMode)}</span>
          </button>
        </div>
      </div>

      {/* SLIDE-OVER GOOGLE SIDEBAR REPORT DRAWER (overflow-x-hidden prevents horizontal left/right cutoffs) */}
      {isReportDrawerOpen && (
        <div
          className="fixed top-[104px] right-2 bottom-2 left-2 z-30 flex flex-col overflow-x-hidden overflow-y-auto rounded-2xl border border-[#DADCE0] bg-white p-4 text-[#202124] shadow-[0_6px_24px_rgba(60,64,67,0.28)] lg:top-0 lg:right-auto lg:bottom-0 lg:left-0 lg:w-[408px] lg:rounded-none lg:border-y-0 lg:border-l-0 lg:border-r"
          role="dialog"
          aria-modal="false"
          aria-labelledby="snap-report-drawer-title"
        >
          <div className="flex min-h-full w-full min-w-0 max-w-full flex-col">
            <div className="flex items-center justify-between gap-2 border-b border-black/[0.06] pb-3">
              <div className="flex min-w-0 items-center gap-2">
                <Camera className="h-4 w-4 shrink-0 text-[#0A0A0A]" aria-hidden="true" />
                <h2
                  id="snap-report-drawer-title"
                  className="text-sm font-semibold leading-snug text-[#0A0A0A]"
                >
                  {tr('drawer_snapTitle', langMode)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsReportDrawerOpen(false)}
                aria-label="Close report drawer"
                className="shrink-0 rounded-lg p-1.5 text-[#52525B] hover:bg-[#F5F5F3] hover:text-[#0A0A0A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitReport}
              className="mt-4 flex w-full min-w-0 max-w-full flex-1 flex-col gap-3.5"
            >
              {/* 1. Kannada Voice-First Module (Zero Typing + 3 Icon Chips) */}
              <KannadaVoiceWidget
                mode="CITIZEN"
                selectedCategory={category}
                activeChipId={activeVoiceChipId}
                transcript={voiceTranscript}
                onTranscriptChange={setVoiceTranscript}
                onChipSelect={(chip) => {
                  setActiveVoiceChipId(chip.id);
                  setCategory(chip.category);
                  if (!lockedQrAsset && !customStreetInput) {
                    setCustomStreetInput(
                      `${activePreset.streetName} (${chip.streetHint})`,
                    );
                  }
                }}
              />

              {/* Coordinates + Physical Bin / Tipper QR Lock Strip */}
              <div className="space-y-1.5 rounded-xl border border-black/[0.06] bg-[#F7F7F5] p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-mono-data text-xs font-semibold text-[#0A0A0A]">
                    {activeCoords.lat.toFixed(5)}, {activeCoords.lng.toFixed(5)}
                  </span>
                  <span className="font-mono-data rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-800">
                    {activeCoords.source === 'QR_SCAN'
                      ? `QR LOCKED · ${lockedQrAsset?.binId}`
                      : activeCoords.source === 'LIVE_CAMERA'
                        ? 'LIVE CAM GPS'
                        : activeCoords.source === 'MAP_LOCKED'
                          ? 'MAP-LOCKED GPS'
                          : activeCoords.source === 'MAP_CLICK'
                            ? 'MAP CLICK'
                            : activeCoords.source === 'NEARBY_TEST'
                              ? '18M PROBE'
                              : 'STREET PIN'}
                  </span>
                </div>
                {lockedQrAsset && (
                  <div className="flex items-center justify-between gap-2 rounded-lg border border-[#CEEAD6] bg-[#E6F4EA] px-2 py-1 text-[10px] font-semibold text-[#137333]">
                    <span>
                      Verified QR Lock: {lockedQrAsset.payload}
                    </span>
                    <button
                      type="button"
                      onClick={() => setLockedQrAsset(null)}
                      className="text-[#137333] underline"
                    >
                      Unlock
                    </button>
                  </div>
                )}
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsQrModalOpen(true)}
                    className="inline-flex items-center gap-1 rounded-xl border border-[#D2E3FC] bg-[#E8F0FE] px-2.5 py-1.5 text-[10px] font-semibold leading-snug text-[#1967D2] hover:bg-[#D2E3FC]"
                  >
                    <QrCode className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{tr('drawer_scanBinQr', langMode)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleUseStreetPin}
                    className="inline-flex items-center gap-1 rounded-xl border border-black/15 bg-white px-2.5 py-1.5 text-[10px] font-medium leading-snug text-[#0A0A0A] hover:bg-[#F5F5F3]"
                  >
                    <Crosshair
                      className="h-3 w-3 shrink-0 text-[#059669]"
                      aria-hidden="true"
                    />
                    <span>{tr('drawer_useStreetPin', langMode)}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleNearbyTestPin}
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1.5 text-[10px] font-medium leading-snug text-amber-800 hover:bg-amber-100"
                  >
                    <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>{tr('drawer_probe18m', langMode)}</span>
                  </button>
                </div>
              </div>

              {/* Category Pills */}
              <div className="grid grid-cols-2 gap-1.5">
                {REPORT_CATEGORIES.map((cat) => {
                  const active = category === cat.id;
                  return (
                    <button
                      key={cat.id}
                      type="button"
                      onClick={() => setCategory(cat.id)}
                      className={`rounded-xl border px-2.5 py-2 text-left text-[11px] font-medium leading-snug transition-colors ${
                        active
                          ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                          : 'border-black/[0.06] bg-[#F7F7F5] text-[#52525B] hover:text-[#0A0A0A]'
                      }`}
                    >
                      {tr(`cat_${cat.id}`, langMode, cat.label)}
                    </button>
                  );
                })}
              </div>

              {category === 'ILLEGAL_FEE' && (
                <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50/90 p-2.5 text-[11px]">
                  <div className="flex items-center gap-1.5 font-semibold text-[#92400E]">
                    <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      SEALED EVIDENCE PACKET (Opens after 2 independent ward signals)
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      onClick={() => setExtortionFeeTier('RESIDENTIAL')}
                      className={`rounded-lg border px-2 py-1 text-left text-[10px] font-medium ${
                        extortionFeeTier === 'RESIDENTIAL'
                          ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#1967D2]'
                          : 'border-[#DADCE0] bg-white text-[#3C4043]'
                      }`}
                    >
                      Residential ₹{activeWard?.statutoryMonthlyFeeInr || activePreset.residentialFeeInr}/mo
                    </button>
                    <button
                      type="button"
                      onClick={() => setExtortionFeeTier('COMMERCIAL')}
                      className={`rounded-lg border px-2 py-1 text-left text-[10px] font-medium ${
                        extortionFeeTier === 'COMMERCIAL'
                          ? 'border-[#1A73E8] bg-[#E8F0FE] text-[#1967D2]'
                          : 'border-[#DADCE0] bg-white text-[#3C4043]'
                      }`}
                    >
                      Commercial ₹{Math.max((activeWard?.statutoryMonthlyFeeInr || activePreset.residentialFeeInr) + 40, activePreset.commercialFeeInr)}/mo
                    </button>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        setExtortionVoiceNote(
                          '10s Audio Note: Extra cash requested above Ward Bylaw Fee card.',
                        )
                      }
                      className="inline-flex items-center gap-1 rounded-full border border-[#DADCE0] bg-white px-2.5 py-1 text-[10px] font-medium text-[#202124]"
                    >
                      <Mic className="h-3 w-3 text-[#1A73E8]" aria-hidden="true" />
                      {extortionVoiceNote ? '10s Voice Attached ✓' : 'Attach 10s Voice Note'}
                    </button>
                    <button
                      type="button"
                      onClick={handleSimulateReceiptPhoto}
                      className="rounded-full border border-[#CEEAD6] bg-[#E6F4EA] px-2.5 py-1 text-[10px] font-medium text-[#188038]"
                    >
                      {extortionReceiptPhoto ? 'Receipt Attached ✓' : 'Use Receipt Photo'}
                    </button>
                  </div>
                  {extortionDailyLimitReached && (
                    <div className="font-semibold text-[#C5221F]">
                      Device daily limit reached (1 sealed packet/day).
                    </div>
                  )}
                </div>
              )}

              {/* Street Label */}
              <div>
                <label
                  htmlFor="report-street-input"
                  className="mb-1 block text-[11px] font-medium text-[#52525B]"
                >
                  {tr('drawer_streetLabel', langMode)}
                </label>
                <input
                  id="report-street-input"
                  type="text"
                  value={streetInput}
                  onChange={(e) => setCustomStreetInput(e.target.value)}
                  required
                  className="w-full rounded-xl border border-black/10 bg-[#F7F7F5] px-3 py-2 text-xs text-[#0A0A0A]"
                />
              </div>

              {/* Clean Stacked Photo Action Grid (Zero Overlap on Narrow Screens) */}
              <div className="space-y-2">
                <label
                  htmlFor="report-photo-upload"
                  className="block text-[11px] font-medium text-[#52525B]"
                >
                  {tr('drawer_photoLabel', langMode)}
                </label>

                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setIsGeoCameraOpen(true)}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl bg-[#1A73E8] px-3 py-2 text-center text-[11px] font-semibold leading-snug text-white shadow-2xs hover:bg-[#1557B0]"
                  >
                    <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{tr('drawer_useLiveCam', langMode)}</span>
                  </button>
                  <label
                    htmlFor="report-photo-upload"
                    className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1.5 rounded-xl border border-black/15 bg-white px-3 py-2 text-center text-[11px] font-medium leading-snug text-[#0A0A0A] hover:bg-[#F5F5F3]"
                  >
                    <Upload className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
                    <span>{tr('drawer_uploadFile', langMode)}</span>
                  </label>
                  <input
                    id="report-photo-upload"
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleSamplePhoto('FRESH')}
                    className="min-h-[36px] rounded-xl border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-center text-[10px] font-medium leading-snug text-emerald-800 hover:bg-emerald-100"
                  >
                    {tr('drawer_sampleFresh', langMode)}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSamplePhoto('RECYCLED')}
                    className="min-h-[36px] rounded-xl border border-rose-200 bg-rose-50 px-2 py-1.5 text-center text-[10px] font-medium leading-snug text-rose-800 hover:bg-rose-100"
                  >
                    {tr('drawer_sampleRecycled', langMode)}
                  </button>
                </div>

                {photoError && (
                  <div className="text-[11px] font-medium text-[#DC2626]">
                    {photoError}
                  </div>
                )}

                <div className="relative h-44 w-full overflow-hidden rounded-xl border border-black/[0.06] bg-[#F7F7F5]">
                  {draftPhoto ? (
                    <>
                      <img
                        src={draftPhoto.photoUrl}
                        alt="Staged civic report evidence"
                        className="h-44 w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => setDraftPhoto(null)}
                        aria-label="Clear staged photo"
                        className="absolute top-2 right-2 rounded-lg bg-white/95 p-1 text-[#0A0A0A] shadow-sm hover:bg-white"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                      <span className="font-mono-data absolute right-2 bottom-2 left-2 truncate rounded-lg bg-white/95 px-2 py-0.5 text-[10px] text-[#0A0A0A] shadow-xs">
                        {draftPhoto.label} · {draftPhoto.imageHash}
                      </span>
                    </>
                  ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-1 text-center text-[11px] text-[#52525B]">
                      <Camera className="h-5 w-5 text-[#52525B]" aria-hidden="true" />
                      <span>Upload photo or load sample evidence</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Duplicate & Copy Guard Outcomes */}
              {guardAnalysis.status === 'COPY_BLOCKED' && (
                <div className="rounded-xl border border-rose-200 bg-rose-50 p-2.5 text-[11px] text-rose-800">
                  <div className="flex items-start gap-2">
                    <Ban className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#DC2626]" />
                    <div>
                      <div className="font-semibold">
                        Duplicate/Recycled Photo Detected — Please capture a live
                        on-site photo.
                      </div>
                      <div className="font-mono-data mt-0.5 text-[10px] text-rose-700">
                        Matches hash on #{guardAnalysis.matchedReport.id} (
                        {guardAnalysis.matchedReport.ward}).
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {guardAnalysis.status === 'DUPLICATE_NEARBY' && (
                <div className="space-y-2 rounded-xl border border-amber-200 bg-amber-50 p-2.5 text-[11px]">
                  <div className="flex items-start gap-2 text-amber-900">
                    <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D97706]" />
                    <div>
                      <span className="font-semibold text-amber-800">
                        Existing Open Blackspot Found{' '}
                        {guardAnalysis.distanceMeters}m Away (#
                        {guardAnalysis.nearestReport.id})
                      </span>
                      <div className="text-[10px] text-amber-800">
                        {guardAnalysis.nearestReport.streetName} ·{' '}
                        {guardAnalysis.nearestReport.upvotes} corroborations
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={handleMergeCorroborate}
                    className="min-h-[42px] w-full rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#1557B0]"
                  >
                    Merge &amp; Corroborate (+1 Priority)
                  </button>
                </div>
              )}

              <div className="mt-auto space-y-2 pt-2">
                <button
                  type="submit"
                  disabled={
                    guardAnalysis.status !== 'VALID' ||
                    (category === 'ILLEGAL_FEE' &&
                      (extortionDailyLimitReached ||
                        (!extortionVoiceNote && !extortionReceiptPhoto)))
                  }
                  className={`min-h-[44px] w-full rounded-full px-4 py-2.5 text-sm font-medium shadow-xs transition-colors ${
                    guardAnalysis.status === 'VALID' &&
                    (category !== 'ILLEGAL_FEE' ||
                      (!extortionDailyLimitReached &&
                        (extortionVoiceNote || extortionReceiptPhoto)))
                      ? effectiveOnline
                        ? 'bg-[#1A73E8] text-white hover:bg-[#1557B0]'
                        : 'bg-[#92400E] text-white hover:bg-amber-900'
                      : 'cursor-not-allowed bg-[#F1F3F4] text-[#70757A]'
                  }`}
                >
                  {effectiveOnline
                    ? category === 'ILLEGAL_FEE'
                      ? tr('fee_reportIllegal', langMode)
                      : tr('drawer_submitReport', langMode)
                    : tr('drawer_saveOffline', langMode)}
                </button>

                <a
                  href={buildWhatsAppBotReportHref({
                    ward: effectiveWardName,
                    wardNumber: effectiveWardNumber,
                    categoryLabel:
                      REPORT_CATEGORIES.find((c) => c.id === category)?.label ||
                      'Garbage Blackspot',
                    lat: activeCoords.lat,
                    lng: activeCoords.lng,
                  })}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50/70 px-4 py-2 text-center text-xs font-medium leading-snug text-emerald-800 transition-colors hover:bg-emerald-100"
                >
                  <MessageCircle className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                  <span>{tr('drawer_waBot', langMode)}</span>
                </a>
              </div>
            </form>
          </div>
        </div>
      )}

      <QrScannerModal
        isOpen={isQrModalOpen}
        mode="CITIZEN"
        defaultWard={activePreset.ward}
        onScanComplete={handleQrScanComplete}
        onClose={() => setIsQrModalOpen(false)}
      />

      <GeoCameraModal
        isOpen={isGeoCameraOpen}
        mode="CITIZEN"
        wardName={effectiveWardName}
        wardNumber={effectiveWardNumber}
        streetName={streetInput}
        fallbackLat={activeCoords.lat}
        fallbackLng={activeCoords.lng}
        onCaptureConfirm={(captured) => {
          setPhotoError(null);
          setDraftPhoto({
            photoUrl: captured.photoUrl,
            imageHash: captured.imageHash,
            label: `${captured.evidenceId} · ${captured.label}`,
            capturedAtIso: captured.capturedAtIso,
          });
          if (!lockedQrAsset) {
            setCitizenDraftPin({
              lat: captured.lat,
              lng: captured.lng,
              source: captured.gpsMode === 'LIVE_GPS' ? 'LIVE_CAMERA' : 'MAP_LOCKED',
            });
          }
        }}
        onClose={() => setIsGeoCameraOpen(false)}
      />

      <EscalationModal
        report={escalationState?.report || null}
        openedAtMs={escalationState?.openedAtMs || null}
        onClose={() => setEscalationState(null)}
      />
    </div>
  );
}
