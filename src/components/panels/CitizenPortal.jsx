import { useCallback, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Bot,
  Camera,
  Check,
  ChevronDown,
  ChevronRight,
  Copy,
  Crosshair,
  Flame,
  Layers,
  Loader2,
  LocateFixed,
  Lock,
  Mail,
  Map as MapIcon,
  MapPin,
  MessageCircle,
  Mic,
  Phone,
  QrCode,
  ReceiptIndianRupee,
  RefreshCw,
  Search,
  Share2,
  ShieldCheck,
  Smartphone,
  Sparkles,
  ThumbsUp,
  Truck,
  Upload,
  UserCheck,
  WifiOff,
  X,
} from 'lucide-react';
import { useCivicStore } from '../../context/CivicStoreContext';
import { STREET_PRESETS } from '../../data/bengaluruSeed';
import { analyzeIssuePhotoWithAI } from '../../utils/aiTriage';
import {
  createSampleFieldPhoto,
  createWatermarkedCaptureFromSource,
  extractExifGpsFromFile,
  loadImageFromFile,
  processFieldPhotoFile,
  releaseLoadedImage,
} from '../../utils/imageFingerprint';
import {
  formatCoordsDisplay,
  requestLiveGpsFix,
  resolveLiveLocationMeta,
  reverseGeocodeCoords,
} from '../../utils/liveLocation';
import {
  distanceMeters,
  formatCategoryLabel,
  matchesSearchAndBounds,
} from '../../utils/spatial';
import {
  buildBilingualWhatsAppText,
  buildWhatsAppShareHref,
  copyTextToClipboard,
  shareBilingualWhatsAppCard,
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
  { id: 'WATERLOGGED_POTHOLE', label: 'Waterlogged Pothole', slaHours: 24, agency: 'BBMP' },
  { id: 'OVERFLOWING_DRAIN', label: 'Overflowing Storm Drain', slaHours: 12, agency: 'BWSSB' },
  { id: 'BROKEN_STREETLIGHT', label: 'Broken Streetlight', slaHours: 36, agency: 'BBMP' },
  { id: 'CD_DEBRIS', label: 'C&D Debris', slaHours: 48, agency: 'BBMP' },
  { id: 'DUG_ROAD', label: 'Repeatedly Dug Road', slaHours: 48, agency: 'BWSSB' },
  { id: 'ILLEGAL_FEE', label: 'Unofficial Cash Demand', slaHours: 24, agency: 'BBMP' },
];

const NEARBY_CORROBORATE_RADIUS_METERS = 100;

export default function CitizenPortal() {
  const {
    reports,
    wards,
    bwgLogs,
    streetCheckIns,
    selectedStreetId,
    setSelectedStreetId,
    citizenDraftPin,
    setCitizenDraftPin,
    setLiveUserLocation,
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
    searchQuery,
    setSearchQuery,
    filterByMapBounds,
    mapViewportBounds,
    openCouncillorMailer,
    effectiveOnline,
    toggleSimulatedOffline,
    offlineQueue,
    flushOfflineQueue,
    extortionDailyLimitReached,
    fileSealedExtortionPacket,
    deviceProfile,
    cloudSyncState,
    cloudSyncError,
    langMode,
    setIsCopilotOpen,
    setIsPhoneQrOpen,
  } = useCivicStore();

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

  const todayCheckIn =
    streetCheckIns[`${activePreset.ward}::${activePreset.streetName}`] || null;

  const penaltyShieldActive = todayCheckIn === 'MISSED';

  const [category, setCategory] = useState('GARBAGE_BLACKSPOT');
  const [activeVoiceChipId, setActiveVoiceChipId] = useState('GARBAGE');
  const [voiceTranscript, setVoiceTranscript] = useState('');
  const [customStreetInput, setCustomStreetInput] = useState(null);
  const [draftPhoto, setDraftPhoto] = useState(null);
  const [isProcessingPhoto, setIsProcessingPhoto] = useState(false);
  const [isTriaging, setIsTriaging] = useState(false);
  const [aiTriage, setAiTriage] = useState(null);
  const [copiedNotice, setCopiedNotice] = useState(false);
  const [photoError, setPhotoError] = useState(null);
  const [submitBanner, setSubmitBanner] = useState(null);
  const [lastFiledReport, setLastFiledReport] = useState(null);
  const [copiedWhatsAppId, setCopiedWhatsAppId] = useState(null);
  const [shareStatusMsg, setShareStatusMsg] = useState(null);
  const [showSharePreview, setShowSharePreview] = useState(false);
  const [isQrModalOpen, setIsQrModalOpen] = useState(false);
  const [isGeoCameraOpen, setIsGeoCameraOpen] = useState(false);
  const stagedPhotoRef = useRef(null);
  const handleCloseGeoCamera = useCallback(() => {
    setIsGeoCameraOpen(false);
  }, []);
  const [lockedQrAsset, setLockedQrAsset] = useState(null);
  const [escalationState, setEscalationState] = useState(null);

  const [extortionFeeTier, setExtortionFeeTier] = useState('RESIDENTIAL');
  const [extortionDemandInr, setExtortionDemandInr] = useState('250');
  const [extortionVoiceNote, setExtortionVoiceNote] = useState('');
  const [extortionReceiptPhoto, setExtortionReceiptPhoto] = useState(null);
  const [extortionFeedback, setExtortionFeedback] = useState(null);
  const [bwgComplex, setBwgComplex] = useState('');
  const [customBwgWard, setCustomBwgWard] = useState(null);
  const [bwgWet, setBwgWet] = useState('420');
  const [bwgDry, setBwgDry] = useState('260');
  const [bwgSanitary, setBwgSanitary] = useState('45');
  const [bwgSpecial, setBwgSpecial] = useState('14');
  const [bwgConfirmation, setBwgConfirmation] = useState(null);

  const effectiveWardName =
    lockedQrAsset?.ward || citizenDraftPin?.ward || activePreset.ward;
  const effectiveWardNumber =
    lockedQrAsset?.wardNumber ||
    citizenDraftPin?.wardNumber ||
    activePreset.wardNumber;
  const streetInput = lockedQrAsset
    ? lockedQrAsset.streetName
    : customStreetInput ?? citizenDraftPin?.streetName ?? activePreset.streetName;
  const bwgWard = customBwgWard ?? effectiveWardName;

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

    const checkLat = draftPhoto?.lat ?? activeCoords.lat;
    const checkLng = draftPhoto?.lng ?? activeCoords.lng;
    const openReports = reports.filter((r) => r.status === 'OPEN');
    let nearest = null;
    let nearestMeters = Infinity;

    for (const candidate of openReports) {
      const dist = distanceMeters(
        checkLat,
        checkLng,
        candidate.lat,
        candidate.lng,
      );
      if (dist < nearestMeters) {
        nearestMeters = dist;
        nearest = candidate;
      }
    }

    if (nearest && nearestMeters < NEARBY_CORROBORATE_RADIUS_METERS) {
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
      ward: preset.ward,
      wardNumber: preset.wardNumber,
      streetName: preset.streetName,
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
      ward: activePreset.ward,
      wardNumber: activePreset.wardNumber,
      streetName: activePreset.streetName,
    });
    setCustomStreetInput(null);
    focusMap([activePreset.lat, activePreset.lng], 16);
  };

  const handleUseMyGpsPin = async () => {
    setPhotoError(null);
    try {
      const fix = await requestLiveGpsFix();
      if (!fix?.ok) {
        setPhotoError(
          fix?.reason === 'INSECURE_CONTEXT'
            ? 'Live GPS needs HTTPS (or localhost) — tap Pick on Map instead.'
            : fix?.reason === 'DENIED'
              ? 'GPS permission blocked — click Pick on Map to place pin.'
              : 'Could not lock live GPS — tap Pick on Map or retry outdoors.',
        );
        return;
      }

      const geocodeResult = await reverseGeocodeCoords(fix.lat, fix.lng, 2200).catch(() => null);
      const detected = resolveLiveLocationMeta({
        lat: fix.lat,
        lng: fix.lng,
        wards,
        streetPresets: STREET_PRESETS,
        geocodeResult,
      });
      const safeWard = detected?.ward || effectiveWardName || 'Bengaluru';
      const safeWardNumber = detected?.wardNumber ?? effectiveWardNumber ?? 'LIVE';
      const safeStreet =
        detected?.streetName ||
        geocodeResult?.streetLabel ||
        geocodeResult?.address?.road ||
        'Pinned Location';

      setLockedQrAsset(null);
      setCustomStreetInput(null);
      setLiveUserLocation?.({
        lat: fix.lat,
        lng: fix.lng,
        accuracyMeters: fix.accuracyMeters ?? null,
        streetName: safeStreet,
        ward: safeWard,
        updatedAtMs: fix.updatedAtMs || Date.now(),
      });
      setCitizenDraftPin({
        lat: fix.lat,
        lng: fix.lng,
        source: 'LIVE_GPS',
        accuracyMeters: fix.accuracyMeters ?? null,
        ward: safeWard,
        wardNumber: safeWardNumber,
        streetName: safeStreet,
      });
      focusMap([fix.lat, fix.lng], 16);
    } catch (err) {
      console.error('GPS pin lookup failed:', err);
      setPhotoError('Could not lock live GPS — tap Pick on Map or retry outdoors.');
    }
  };

  const handleQrScanComplete = (asset) => {
    if (!asset) return;
    setLockedQrAsset(asset);
    setCitizenDraftPin({
      lat: asset.lat,
      lng: asset.lng,
      source: asset.gpsSource === 'LIVE_GPS' ? 'LIVE_GPS' : 'QR_SCAN',
      ward: asset.ward,
      wardNumber: asset.wardNumber,
      streetName: asset.streetName,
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

  const runAiTriageOnPhoto = async ({
    photoUrl,
    lat,
    lng,
    ward,
    wardNumber,
    streetName,
    transcript = voiceTranscript,
  }) => {
    if (!photoUrl) return;
    setIsTriaging(true);
    try {
      const result = await analyzeIssuePhotoWithAI({
        photoUrl,
        voiceTranscript: transcript,
        selectedCategory: category,
        streetName: streetName || 'Pinned Location',
        ward: ward || 'Bengaluru',
        wardNumber,
        lat,
        lng,
        reports,
        langMode,
      });
      setAiTriage(result);
      if (category !== 'ILLEGAL_FEE' && result?.category) {
        setCategory(result.category);
      }
    } catch (err) {
      console.error('AI triage failed:', err);
      setAiTriage({
        engineLabel: 'On-Device Civic AI',
        category: category !== 'ILLEGAL_FEE' ? category : 'GARBAGE_BLACKSPOT',
        severityScore: 7.5,
        hazardExplanation: 'AI verification unavailable — photo attached for immediate submission.',
        sameTypeDuplicate25m: null,
        noticeDraft: null,
        isGarbage: true,
        confidence: 0,
        fallback: true,
        fallbackReason: 'CLIENT_ERROR',
      });
    } finally {
      setIsTriaging(false);
    }
  };

  const handlePhotoUpload = async (event) => {
    const file = event.target?.files?.[0];
    if (event.target) {
      event.target.value = '';
    }
    if (!file) return;
    setPhotoError(null);
    setSubmitBanner(null);
    setIsProcessingPhoto(true);
    let img = null;
    try {
      const [loadedImg, liveFix, exifGps] = await Promise.all([
        loadImageFromFile(file),
        requestLiveGpsFix({ highAccuracyTimeoutMs: 6500, fallbackTimeoutMs: 5000 }).catch(() => ({
          ok: false,
          reason: 'UNAVAILABLE',
        })),
        extractExifGpsFromFile(file).catch(() => null),
      ]);
      img = loadedImg;

      const chosenGps = liveFix?.ok
        ? liveFix
        : exifGps?.ok
          ? exifGps
          : {
              lat: activeCoords?.lat ?? 12.9716,
              lng: activeCoords?.lng ?? 77.6412,
              accuracyMeters: null,
              source:
                activeCoords?.source === 'LIVE_GPS' ||
                activeCoords?.source === 'LIVE_CAMERA'
                  ? 'LIVE_GPS'
                  : 'MAP_LOCKED',
            };

      const hasRealGps =
        chosenGps?.source === 'LIVE_GPS' || chosenGps?.source === 'CAMERA_EXIF';

      let targetMeta = {
        ward: effectiveWardName || 'Bengaluru',
        wardNumber: effectiveWardNumber ?? 'LIVE',
        streetName: streetInput?.trim() || activePreset?.streetName || 'Pinned Location',
      };

      if (hasRealGps && !lockedQrAsset) {
        try {
          const geocodeResult = await reverseGeocodeCoords(
            chosenGps.lat,
            chosenGps.lng,
            1800,
          ).catch(() => null);
          const resolved = resolveLiveLocationMeta({
            lat: chosenGps.lat,
            lng: chosenGps.lng,
            wards,
            streetPresets: STREET_PRESETS,
            geocodeResult,
          });
          targetMeta = {
            ward: resolved?.ward || effectiveWardName || 'Bengaluru',
            wardNumber: resolved?.wardNumber ?? effectiveWardNumber ?? 'LIVE',
            streetName:
              resolved?.streetName ||
              geocodeResult?.streetLabel ||
              geocodeResult?.address?.road ||
              streetInput?.trim() ||
              'Pinned Location',
          };
          setCustomStreetInput(null);
          setLiveUserLocation?.({
            lat: chosenGps.lat,
            lng: chosenGps.lng,
            accuracyMeters: chosenGps.accuracyMeters ?? null,
            streetName: targetMeta.streetName,
            ward: targetMeta.ward,
            updatedAtMs: Date.now(),
          });
          setCitizenDraftPin({
            lat: chosenGps.lat,
            lng: chosenGps.lng,
            source: chosenGps.source === 'LIVE_GPS' ? 'LIVE_CAMERA' : 'CAMERA_EXIF',
            accuracyMeters: chosenGps.accuracyMeters ?? null,
            ward: targetMeta.ward,
            wardNumber: targetMeta.wardNumber,
            streetName: targetMeta.streetName,
          });
          focusMap([chosenGps.lat, chosenGps.lng], 16);
        } catch (locErr) {
          console.error('Post-capture location resolution failed:', locErr);
        }
      } else if (!hasRealGps && !liveFix?.ok) {
        setPhotoError(
          liveFix?.reason === 'INSECURE_CONTEXT'
            ? 'Photo captured. Live GPS requires HTTPS (or localhost) — pinned from map.'
            : 'Photo captured. Live GPS unavailable — adjust pin on map if needed.',
        );
      }

      const watermarked = createWatermarkedCaptureFromSource(img, {
        sourceWidth: img?.width || 800,
        sourceHeight: img?.height || 520,
        gpsSnapshot: chosenGps,
        wardName: targetMeta.ward,
        wardNumber: targetMeta.wardNumber,
        streetName: targetMeta.streetName,
        roleTag: 'CITIZEN EVIDENCE CAPTURE',
        labelPrefix: 'mobile',
      });

      setDraftPhoto({
        photoUrl: watermarked.photoUrl,
        imageHash: watermarked.imageHash,
        label: `${watermarked.evidenceId} · ${file.name || watermarked.label}`,
        capturedAtIso: watermarked.capturedAtIso,
        lat: watermarked.lat,
        lng: watermarked.lng,
        gpsSource: watermarked.gpsSource,
        accuracyMeters: watermarked.accuracyMeters,
      });
      runAiTriageOnPhoto({
        photoUrl: watermarked.photoUrl,
        lat: watermarked.lat,
        lng: watermarked.lng,
        ward: targetMeta.ward,
        wardNumber: targetMeta.wardNumber,
        streetName: targetMeta.streetName,
      });
    } catch {
      setPhotoError('Could not read image file. Try a JPEG/PNG photo.');
    } finally {
      releaseLoadedImage(img);
      setIsProcessingPhoto(false);
    }
  };

  const handleMergeCorroborate = () => {
    if (guardAnalysis.status !== 'DUPLICATE_NEARBY') return;
    const target = guardAnalysis.nearestReport;
    const hasPhoto = Boolean(draftPhoto?.photoUrl);
    upvoteReport(target.id, {
      enableUndo: true,
      toastMessage: hasPhoto
        ? `Merged photo & corroborated #${target.id} (+1 priority)`
        : `Merged & corroborated #${target.id} (+1 priority)`,
      corroborationPhoto: hasPhoto
        ? {
            photoUrl: draftPhoto.photoUrl,
            imageHash: draftPhoto.imageHash,
            lat: draftPhoto.lat,
            lng: draftPhoto.lng,
            gpsSource: draftPhoto.gpsSource,
            capturedAtIso: draftPhoto.capturedAtIso,
          }
        : null,
    });
    setSelectedEntity({ type: 'report', id: target.id });
    focusMap([target.lat, target.lng], 17);
    setDraftPhoto(null);
    setAiTriage(null);
    setCitizenDraftPin(null);
    setIsReportDrawerOpen(false);
    setSubmitBanner({
      tone: 'emerald',
      text: hasPhoto
        ? `Merged photo & corroborated #${target.id} (+1 priority · ${target.upvotes + 1} total).`
        : `Merged & corroborated #${target.id} (+1 priority · ${target.upvotes + 1} total).`,
    });
  };

  const handleSubmitReport = (event, { bypassNearbyCheck = false } = {}) => {
    event?.preventDefault?.();
    if (guardAnalysis.status === 'COPY_BLOCKED') return;
    if (
      guardAnalysis.status !== 'VALID' &&
      guardAnalysis.status !== 'DUPLICATE_NEARBY' &&
      !bypassNearbyCheck
    ) {
      return;
    }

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

    if (!draftPhoto) {
      setPhotoError('Please open the camera to click a photo or upload an image first.');
      return;
    }

    const created = addReport(
      {
        category,
        ward: effectiveWardName || 'Bengaluru',
        wardNumber: effectiveWardNumber ?? 'LIVE',
        streetName: streetInput?.trim() || activePreset?.streetName || 'Pinned Location',
        lat: draftPhoto.lat ?? activeCoords.lat,
        lng: draftPhoto.lng ?? activeCoords.lng,
        gpsSource: draftPhoto.gpsSource || (activeCoords.source === 'LIVE_GPS' || activeCoords.source === 'LIVE_CAMERA' ? 'LIVE_GPS' : activeCoords.source),
        accuracyMeters: draftPhoto.accuracyMeters ?? null,
        capturedAtIso: draftPhoto.capturedAtIso || new Date().toISOString(),
        binId: lockedQrAsset?.binId || null,
        voiceTranscript: voiceTranscript.trim() || null,
        imageHash: draftPhoto.imageHash,
        beforePhoto: draftPhoto.photoUrl,
        severityScore: aiTriage?.severityScore ?? 7.5,
        severityReason: aiTriage?.hazardExplanation || null,
        aiNoticeDraft: aiTriage?.noticeDraft || null,
        agency: categoryMeta.agency,
        slaHoursRemaining: categoryMeta.slaHours,
        officerEmail: `si.${String(effectiveWardName || 'bengaluru').toLowerCase().replace(/\s+/g, '')}${effectiveWardNumber ?? ''}@bbmp.gov.in`,
      },
      { queueIfOffline: true },
    );

    setLastFiledReport(created);
    setShareStatusMsg(null);
    setShowSharePreview(false);
    if (!created.queuedOffline) {
      setSelectedEntity({ type: 'report', id: created.id });
      focusMap([created.lat, created.lng], 16);
    }
    setDraftPhoto(null);
    setAiTriage(null);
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
    return created;
  };

  const buildBswmlWhatsAppHref = (textPayload) => {
    const safeText = String(textPayload || '').trim();
    return `https://wa.me/919448197197?text=${encodeURIComponent(safeText)}`;
  };

  const bswmlDraftText = useMemo(() => {
    const safeWard = effectiveWardName || 'Bengaluru';
    const safeWardNum = effectiveWardNumber ?? 'LIVE';
    const safeStreet = streetInput?.trim() || activePreset?.streetName || 'Pinned Location';
    const safeCategory =
      REPORT_CATEGORIES.find((c) => c.id === category)?.label || 'Garbage Blackspot';
    const latNum = Number(draftPhoto?.lat ?? activeCoords?.lat ?? 12.9716);
    const lngNum = Number(draftPhoto?.lng ?? activeCoords?.lng ?? 77.6412);
    const safeLat = Number.isFinite(latNum) ? latNum.toFixed(5) : '12.97160';
    const safeLng = Number.isFinite(lngNum) ? lngNum.toFixed(5) : '77.64120';
    return `REPORT | Ward: ${safeWard} (Ward ${safeWardNum}) | Street: ${safeStreet} | Issue: ${safeCategory} | GPS: ${safeLat}, ${safeLng}`;
  }, [
    effectiveWardName,
    effectiveWardNumber,
    streetInput,
    activePreset,
    category,
    draftPhoto,
    activeCoords,
  ]);

  const bswmlBotHref = buildBswmlWhatsAppHref(bswmlDraftText);

  const handleBswmlWhatsAppHandoff = async (event) => {
    if (typeof navigator === 'undefined' || typeof navigator.share !== 'function') {
      return;
    }
    event.preventDefault();
    try {
      const shareData = {
        title: 'NammaCivic BSWML Report',
        text: bswmlDraftText,
      };
      if (draftPhoto?.photoUrl && typeof draftPhoto.photoUrl === 'string') {
        const match = draftPhoto.photoUrl.match(
          /^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i,
        );
        if (match) {
          const mime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1];
          const bin = atob(match[2]);
          const bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i += 1) {
            bytes[i] = bin.charCodeAt(i);
          }
          const photoFile = new File([bytes], 'nammacivic-evidence.jpg', { type: mime });
          if (navigator.canShare?.({ files: [photoFile] })) {
            shareData.files = [photoFile];
          }
        }
      }
      await navigator.share(shareData);
      return;
    } catch (err) {
      if (err?.name === 'AbortError') return;
      console.error('Web Share hand-off failed, falling back to WhatsApp URL:', err);
    }
    try {
      window.open(bswmlBotHref, '_blank', 'noopener,noreferrer');
    } catch (openErr) {
      console.error('BSWML WhatsApp fallback navigation failed:', openErr);
    }
  };

  const handleShareReportCard = async (targetReport) => {
    if (!targetReport) return;
    const safeReport = {
      ...targetReport,
      ward: targetReport?.ward || 'Bengaluru',
      streetName: targetReport?.streetName || 'Pinned Location',
    };
    try {
      const res = await shareBilingualWhatsAppCard(safeReport, {
        penaltyShieldActive,
      });
      if (res?.method === 'WEB_SHARE_MEDIA') {
        setShareStatusMsg('Shared photo + live GPS location.');
      } else if (res?.method === 'WEB_SHARE') {
        setShareStatusMsg('Shared live GPS location & ticket details.');
      } else if (res?.method === 'CLIPBOARD') {
        setCopiedWhatsAppId(safeReport.id);
        setShareStatusMsg('Live location & report copied — paste to share or tap WhatsApp.');
        window.setTimeout(() => setCopiedWhatsAppId(null), 2400);
      } else if (res?.method === 'PREVIEW') {
        setLastFiledReport(safeReport);
        setShowSharePreview(true);
        setShareStatusMsg('Ready to share via WhatsApp or copy below.');
      }
    } catch (err) {
      console.error('Report share failed, falling back to BSWML WhatsApp:', err);
      try {
        const fallbackText = buildBilingualWhatsAppText(safeReport, { penaltyShieldActive });
        window.open(buildBswmlWhatsAppHref(fallbackText), '_blank', 'noopener,noreferrer');
      } catch (openErr) {
        console.error('Fallback WhatsApp open failed:', openErr);
      }
      setLastFiledReport(safeReport);
      setShowSharePreview(true);
      setShareStatusMsg('Opened WhatsApp fallback — you can also copy below.');
    }
  };

  const handleSubmitAndShare = async () => {
    if (guardAnalysis.status === 'COPY_BLOCKED') return;
    try {
      const fakeEvent = { preventDefault: () => {} };
      const created = handleSubmitReport(fakeEvent, { bypassNearbyCheck: true });
      if (created) {
        await handleShareReportCard(created);
      }
    } catch (err) {
      console.error('Submit and share failed:', err);
      setPhotoError('Could not complete share, but your report state was preserved.');
    }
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
    try {
      const safeReport = {
        ...targetReport,
        ward: targetReport?.ward || 'Bengaluru',
        streetName: targetReport?.streetName || 'Pinned Location',
      };
      const text = buildBilingualWhatsAppText(safeReport, {
        penaltyShieldActive,
      });
      const copied = await copyTextToClipboard(text);
      if (copied) {
        setCopiedWhatsAppId(safeReport.id);
        window.setTimeout(() => setCopiedWhatsAppId(null), 2200);
      } else {
        setLastFiledReport(safeReport);
        setShowSharePreview(true);
        setSubmitBanner({
          tone: 'amber',
          text: 'Clipboard access blocked — opened copyable WhatsApp text preview below.',
        });
      }
    } catch (err) {
      console.error('Copy WhatsApp text failed:', err);
      setShowSharePreview(true);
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

  return (
    <div className="-mx-3.5 flex min-h-full flex-col justify-between bg-[#F4F7FB] lg:-mx-4 lg:bg-white">
      <div className="space-y-3.5 px-3.5 pt-2 pb-6 lg:px-4 lg:pt-3 lg:pb-4">
        {/* 1. Welcome Hero Banner (BMTC 2.0-Inspired Clean Card) */}
        <div className="relative overflow-hidden rounded-2xl border border-[#BAE6FD] bg-gradient-to-r from-[#E0F2FE] via-[#DBEAFE] to-[#BFDBFE] p-3.5 shadow-2xs">
          <div className="relative z-10 flex items-center justify-between gap-3">
            <div className="flex min-w-0 items-center gap-3">
              <div className="flex h-12 w-12 shrink-0 flex-col items-center justify-center rounded-xl bg-[#00529B] text-white shadow-sm">
                <ShieldCheck className="h-5 w-5 text-[#93C5FD]" aria-hidden="true" />
                <span className="font-mono-data text-[8px] font-bold tracking-wider">
                  BLR 2.0
                </span>
              </div>
              <div className="min-w-0">
                <div className="text-[11px] font-medium text-[#1E3A8A]">
                  Welcome to
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  <h1 className="text-[16px] font-extrabold tracking-tight text-[#0F172A]">
                    {tr('citizen_title', langMode)}
                  </h1>
                  <span className="rounded-md bg-[#0284C7] px-1.5 py-0.5 text-[10px] font-bold text-white">
                    LIVE
                  </span>
                </div>
                <p className="mt-0.5 truncate text-[11px] text-[#334155]">
                  {tr('citizen_subtitle', langMode)}
                </p>
              </div>
            </div>
            <span className="font-mono-data shrink-0 rounded-full border border-[#86EFAC] bg-[#E6F4EA] px-2.5 py-1 text-[10px] font-semibold text-[#188038]">
              Ward {activePreset.wardNumber}
            </span>
          </div>
          <div
            aria-hidden="true"
            className="pointer-events-none absolute -right-4 -bottom-5 h-20 w-20 rounded-full bg-white/35"
          />
        </div>

        {/* Offline / Sync Queue Notice */}
        {(!effectiveOnline || offlineQueue.length > 0) && (
          <div className="rounded-2xl border border-amber-200 bg-amber-50/95 p-3 text-xs shadow-2xs">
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
                  Queued Offline ({offlineQueue.length})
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
                      Queued Offline
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 2. Search & Active Ward Card (BMTC 2.0 "Plan your journey" Style) */}
        <div className="space-y-2.5 rounded-2xl border border-[#DCE8FA] bg-[#EAF2FE] p-3.5 shadow-2xs">
          <div className="flex items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="text-[14px] font-bold text-[#0F172A]">
                {tr('citizen_wardLabel', langMode)}
              </div>
              <div className="text-[11px] text-[#475569]">
                Search Bengaluru wards, blackspots &amp; potholes
              </div>
            </div>
            <button
              type="button"
              onClick={toggleSimulatedOffline}
              className={`font-mono-data shrink-0 rounded-full px-2.5 py-1 text-[10px] font-semibold transition-colors ${
                effectiveOnline
                  ? 'bg-white text-[#188038] shadow-2xs'
                  : 'bg-amber-100 text-[#92400E]'
              }`}
            >
              {effectiveOnline ? tr('nav_online', langMode) : tr('nav_offline', langMode)}
            </button>
          </div>

          <div className="flex items-center gap-2 rounded-full bg-white px-3.5 py-2.5 shadow-[0_2px_8px_rgba(15,23,42,0.06)]">
            <Search
              className="h-4 w-4 shrink-0 text-[#1A73E8]"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={tr('nav_searchPlaceholder', langMode)}
              aria-label="Search Bengaluru wards, streets, or #NC reports"
              className="min-w-0 flex-1 bg-transparent text-xs font-medium text-[#0F172A] placeholder:text-[#64748B] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label="Clear search"
                className="rounded-full p-1 text-[#64748B] hover:bg-[#F1F5F9]"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>

          <select
            id="citizen-street-select"
            aria-label={tr('citizen_wardLabel', langMode)}
            value={activePreset.id}
            onChange={(e) => handleStreetChange(e.target.value)}
            className="w-full rounded-xl border border-[#CBD5E1] bg-white px-3 py-2 text-xs font-semibold text-[#1E293B] shadow-2xs"
          >
            {STREET_PRESETS.map((preset) => (
              <option key={preset.id} value={preset.id}>
                {preset.label}
              </option>
            ))}
          </select>
        </div>

        {/* 3. QUICK ACTIONS Divider + Elevated White Cards */}
        <div className="space-y-2.5">
          <div className="flex items-center gap-2.5 px-1">
            <span className="h-px flex-1 bg-[#DCE6F5]" />
            <span className="text-[11px] font-semibold tracking-wider text-[#64748B] uppercase">
              Quick Actions
            </span>
            <span className="h-px flex-1 bg-[#DCE6F5]" />
          </div>

          {/* Primary Wide Action Card */}
          <button
            type="button"
            onClick={() => {
              setIsReportDrawerOpen(true);
              setIsGeoCameraOpen(true);
            }}
            className="flex w-full items-center gap-3.5 rounded-2xl border border-[#E2E8F0] bg-white p-3.5 text-left shadow-[0_2px_10px_rgba(15,23,42,0.06)] transition-all hover:border-[#1A73E8]/50 hover:shadow-md active:scale-[0.99]"
          >
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1A73E8] text-white shadow-sm">
              <Camera className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-bold text-[#0F172A]">
                {tr('citizen_snapReport', langMode)}
              </div>
              <div className="mt-0.5 text-[11px] text-[#64748B]">
                AI hazard check, 25m duplicate check &amp; BBMP alert
              </div>
            </div>
            <ChevronRight className="h-4 w-4 shrink-0 text-[#94A3B8]" aria-hidden="true" />
          </button>

          {/* 2-Column Action Grid (Map Page + Civic AI Analyst + Test Phone + Scan QR) */}
          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => {
                setMobileView('MAP');
                focusMap([activePreset.lat, activePreset.lng], 15);
              }}
              className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-3.5 text-left shadow-[0_2px_10px_rgba(15,23,42,0.06)] transition-all hover:border-[#1A73E8]/50 active:scale-[0.99]"
            >
              <div>
                <div className="text-[13px] font-bold text-[#0F172A]">
                  {tr('nav_viewMap', langMode)}
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-[#64748B]">
                  Live issue pins, satellite &amp; routes
                </div>
              </div>
              <div className="mt-3 flex h-9 w-9 items-center justify-center rounded-xl bg-[#E8F0FE] text-[#1A73E8]">
                <MapIcon className="h-4 w-4" aria-hidden="true" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setIsCopilotOpen(true)}
              className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-3.5 text-left shadow-[0_2px_10px_rgba(15,23,42,0.06)] transition-all hover:border-[#1A73E8]/50 active:scale-[0.99]"
            >
              <div>
                <div className="text-[13px] font-bold text-[#0F172A]">
                  {tr('nav_aiAnalyst', langMode)}
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-[#64748B]">
                  Hotspot insights &amp; global city fixes
                </div>
              </div>
              <div className="mt-3 flex h-9 w-9 items-center justify-center rounded-xl bg-[#EEF2FF] text-[#4338CA]">
                <Bot className="h-4 w-4" aria-hidden="true" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setIsPhoneQrOpen(true)}
              className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-3.5 text-left shadow-[0_2px_10px_rgba(15,23,42,0.06)] transition-all hover:border-[#1A73E8]/50 active:scale-[0.99]"
            >
              <div>
                <div className="text-[13px] font-bold text-[#0F172A]">
                  {tr('citizen_testPhoneQr', langMode)}
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-[#64748B]">
                  Scan QR to test live on mobile
                </div>
              </div>
              <div className="mt-3 flex h-9 w-9 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#0284C7]">
                <Smartphone className="h-4 w-4" aria-hidden="true" />
              </div>
            </button>

            <button
              type="button"
              onClick={() => setIsQrModalOpen(true)}
              className="flex flex-col justify-between rounded-2xl border border-[#E2E8F0] bg-white p-3.5 text-left shadow-[0_2px_10px_rgba(15,23,42,0.06)] transition-all hover:border-[#1A73E8]/50 active:scale-[0.99]"
            >
              <div>
                <div className="text-[13px] font-bold text-[#0F172A]">
                  {tr('citizen_scanQr', langMode)}
                </div>
                <div className="mt-0.5 text-[11px] leading-snug text-[#64748B]">
                  Lock report GPS to BBMP bin QR
                </div>
              </div>
              <div className="mt-3 flex h-9 w-9 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#15803D]">
                <QrCode className="h-4 w-4" aria-hidden="true" />
              </div>
            </button>
          </div>
        </div>

        <div className="space-y-3">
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
                    {lastFiledReport.beforePhoto && (
                      <img
                        src={lastFiledReport.beforePhoto}
                        alt={lastFiledReport.streetName || lastFiledReport.id}
                        className="h-28 w-full rounded-lg border border-black/10 object-cover"
                      />
                    )}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-medium text-[#202124]">
                        {tr('citizen_evidenceCard', langMode)} · #{lastFiledReport.id}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleShareReportCard(lastFiledReport)}
                          className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1A73E8] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1557B0] sm:min-h-[34px]"
                        >
                          <Share2 className="h-3.5 w-3.5" aria-hidden="true" />
                          <span>Share Photo + GPS</span>
                        </button>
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
                    {shareStatusMsg && (
                      <div className="text-[11px] font-medium text-[#1967D2]">
                        {shareStatusMsg}
                      </div>
                    )}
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

            {/* (b) LIVE WARD ISSUE FEED WITH SEVERITY BADGES & +1 CONFIRM */}
            <section className="pt-1">
              <div className="mb-2.5 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h2 className="border-b-2 border-[#0F172A] pb-0.5 text-[15px] font-bold leading-snug text-[#0F172A]">
                    {tr('citizen_activeReports', langMode)}
                  </h2>
                  <span className="font-mono-data rounded-full bg-white px-2 py-0.5 text-[10px] font-semibold text-[#475569] shadow-2xs">
                    {openWardReports.length} open
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileView('MAP')}
                  className="inline-flex items-center gap-0.5 text-xs font-semibold text-[#1A73E8] hover:underline lg:hidden"
                >
                  <span>See all on Map</span>
                  <ChevronRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>

              {cloudSyncError && (
                <div className="mb-2 rounded-2xl border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] font-medium text-[#92400E]">
                  Cloud Sync Notice: {cloudSyncError}
                </div>
              )}

              {openWardReports.length === 0 ? (
                <div className="rounded-2xl border border-[#E2E8F0] bg-white py-6 text-center text-xs text-[#64748B]">
                  No open reports match your filter or map viewport.
                </div>
              ) : (
                <div className="space-y-2.5 lg:space-y-0 lg:divide-y lg:divide-[#E8EAED]">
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
                        className={`rounded-2xl border border-[#E2E8F0] bg-white p-3.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)] transition-colors lg:rounded-xl lg:border-0 lg:px-2 lg:py-3 lg:shadow-none ${
                          isSelected ? 'ring-1 ring-[#1A73E8] lg:bg-[#F8FAFF] lg:ring-0' : 'hover:bg-[#F8F9FA]'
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
                              {typeof report.severityScore === 'number' && (
                                <span
                                  className={`font-mono-data rounded-md border px-1.5 py-0.5 text-[10px] font-semibold ${
                                    report.severityScore >= 8
                                      ? 'border-rose-200 bg-rose-50 text-[#D93025]'
                                      : report.severityScore >= 6
                                        ? 'border-amber-200 bg-amber-50 text-[#92400E]'
                                        : 'border-slate-200 bg-slate-50 text-[#3C4043]'
                                  }`}
                                >
                                  Severity {Number(report.severityScore).toFixed(1)}/10
                                </span>
                              )}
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
                            {report.gpsSource === 'LIVE_GPS' && (
                              <div className="mt-1">
                                <span className="font-mono-data inline-flex items-center gap-1 rounded-full bg-[#E6F4EA] px-2 py-0.5 text-[10px] font-medium text-[#188038]">
                                  <Crosshair className="h-2.5 w-2.5" aria-hidden="true" />
                                  LIVE GPS ({Number(report.lat).toFixed(4)}, {Number(report.lng).toFixed(4)})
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

                          {/* Right-Side 84x84 Rounded Thumbnail */}
                          {report.beforePhoto ? (
                            <div className="relative h-[84px] w-[84px] shrink-0">
                              <img
                                src={report.beforePhoto}
                                alt={report.streetName}
                                className="h-[84px] w-[84px] rounded-xl border border-[#E8EAED] object-cover"
                              />
                              {Array.isArray(report.corroborationPhotos) &&
                                report.corroborationPhotos.length > 0 && (
                                  <span className="font-mono-data absolute right-1 bottom-1 rounded-md bg-black/80 px-1.5 py-0.5 text-[9px] font-semibold text-white">
                                    +{report.corroborationPhotos.length}
                                  </span>
                                )}
                            </div>
                          ) : (
                            <div className="flex h-[84px] w-[84px] shrink-0 items-center justify-center rounded-xl border border-[#E8EAED] bg-[#F8F9FA] text-[#70757A]">
                              <Camera className="h-5 w-5" aria-hidden="true" />
                            </div>
                          )}
                        </div>

                        {Array.isArray(report.corroborationPhotos) &&
                          report.corroborationPhotos.length > 0 && (
                            <div className="mt-2 flex items-center gap-1.5 overflow-x-auto pb-0.5">
                              <span className="font-mono-data shrink-0 text-[10px] font-medium text-[#5F6368]">
                                +{report.corroborationPhotos.length} added:
                              </span>
                              {report.corroborationPhotos.map((c, idx) => (
                                <img
                                  key={c.id || `${report.id}-cor-${idx}`}
                                  src={c.photoUrl}
                                  alt={`Corroborated evidence ${idx + 1} for ${report.streetName}`}
                                  className="h-12 w-12 shrink-0 rounded-lg border border-[#E8EAED] object-cover"
                                />
                              ))}
                            </div>
                          )}

                        {/* Soft Sky-Blue Google Pill Action Row */}
                        <div className="mt-2.5 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() =>
                              upvoteReport(report.id, {
                                enableUndo: true,
                                toastMessage: `Confirmed #${report.id} (+1 priority)`,
                              })
                            }
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#C2E7FF]/70 px-3 py-1.5 text-xs font-medium text-[#001D35] hover:bg-[#C2E7FF] sm:min-h-[32px] sm:px-2.5"
                          >
                            <ThumbsUp className="h-3 w-3" aria-hidden="true" />
                            <span>{tr('citizen_confirmPin', langMode)} ({report.upvotes})</span>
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

                          <button
                            type="button"
                            onClick={() => handleShareReportCard(report)}
                            className="inline-flex min-h-[44px] items-center gap-1 rounded-full bg-[#1A73E8] px-3 py-1.5 text-xs font-medium text-white hover:bg-[#1557B0] sm:min-h-[32px] sm:px-2.5"
                          >
                            <Share2 className="h-3 w-3" aria-hidden="true" />
                            <span>Share</span>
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

            {/* COLLAPSIBLE SECONDARY WIDGETS: Ward Utilities & Logs */}
            <details className="group rounded-2xl border border-[#E2E8F0] bg-white p-2.5 shadow-[0_2px_8px_rgba(15,23,42,0.04)]">
              <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-xl bg-[#F8FAFC] px-3 py-2.5 text-xs font-semibold text-[#0F172A] hover:bg-[#F1F5F9]">
                <span className="inline-flex items-center gap-2">
                  <Truck className="h-4 w-4 text-[#188038]" aria-hidden="true" />
                  <span>{tr('citizen_wardUtilities', langMode)}</span>
                </span>
                <ChevronDown
                  className="h-4 w-4 text-[#5F6368] transition-transform group-open:rotate-180"
                  aria-hidden="true"
                />
              </summary>

              <div className="mt-3 space-y-4 divide-y divide-[#E8EAED]">
                {/* Ward Councillor Card */}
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
                        className="inline-flex min-h-[40px] w-full items-center justify-center gap-1.5 rounded-full bg-[#1A73E8] px-3 py-1.5 text-[11px] font-medium text-white shadow-2xs hover:bg-[#1557B0] sm:w-auto sm:shrink-0"
                      >
                        <Mail className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                        <span>{tr('citizen_mailAreaCouncillor', langMode)}</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* Daily Morning Tipper Check-In (Real User Signal Only) */}
                <section className="space-y-2.5 pt-3">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5">
                      <Truck className="h-4 w-4 text-[#188038]" aria-hidden="true" />
                      <span className="text-[13px] font-medium text-[#202124]">
                        {tr('citizen_tipperWindow', langMode)}
                      </span>
                    </div>
                    {todayCheckIn && (
                      <span
                        className={`font-mono-data rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                          todayCheckIn === 'COLLECTED'
                            ? 'bg-[#E6F4EA] text-[#188038]'
                            : 'bg-[#FCE8E6] text-[#C5221F]'
                        }`}
                      >
                        {todayCheckIn}
                      </span>
                    )}
                  </div>

                  {penaltyShieldActive && (
                    <div className="rounded-xl border border-[#CEEAD6] bg-[#E6F4EA]/70 p-2.5 text-xs">
                      <div className="flex items-start gap-2">
                        <ShieldCheck
                          className="mt-0.5 h-4 w-4 shrink-0 text-[#188038]"
                          aria-hidden="true"
                        />
                        <p className="text-[11px] leading-relaxed text-[#137333]">
                          <span className="font-semibold">
                            {tr('citizen_shieldHeadline', langMode)}
                          </span>
                        </p>
                      </div>
                    </div>
                  )}

                  <div className="space-y-1.5 pt-1">
                    <div className="text-[11px] font-medium text-[#5F6368]">
                      {tr('citizen_arrivedQuestion', langMode)}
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

                {/* Fee & Apartment BWG Logger */}
                <section className="space-y-2.5 pt-3 text-xs">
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
                  ₹{activeWard?.statutoryMonthlyFeeInr || activePreset.residentialFeeInr}/mo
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
                    htmlFor="extortion-receipt-camera"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#1A73E8]/30 bg-[#E8F0FE] px-2.5 py-1 text-[11px] font-semibold text-[#1967D2] hover:bg-[#D2E3FC]"
                  >
                    <Smartphone className="h-3 w-3" aria-hidden="true" />
                    Mobile Cam
                  </label>
                  <label
                    htmlFor="extortion-receipt-upload"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-[#DADCE0] bg-white px-2.5 py-1 text-[11px] font-medium text-[#202124] hover:bg-[#F1F3F4]"
                  >
                    <Upload className="h-3 w-3 text-[#188038]" aria-hidden="true" />
                    Receipt Photo
                  </label>
                  <input
                    id="extortion-receipt-camera"
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handleExtortionReceiptUpload}
                    className="sr-only"
                  />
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
                    {extortionReceiptPhoto ? 'Receipt Attached ✓' : 'Use Receipt Slip Sample'}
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

              {bwgLogs.length > 0 && (
                <div className="text-[11px] font-medium text-[#188038]">
                  {bwgLogs.length} 4-stream handover log(s) saved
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
                      placeholder="Apartment / Tech Park Name (100+ Units)"
                      required
                      className="w-full rounded-xl border border-[#DADCE0] bg-white px-2.5 py-1.5 text-xs text-[#202124] placeholder:text-[#70757A]"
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
            </details>
          </div>
      </div>

      {/* (b) DESKTOP BOTTOM-ANCHORED THUMB-ZONE GOOGLE BLUE PILL CTA */}
      <div className="sticky bottom-0 z-10 hidden space-y-1.5 border-t border-[#E8EAED] bg-white px-4 py-2.5 lg:block">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => {
              setIsReportDrawerOpen(true);
              setIsGeoCameraOpen(true);
            }}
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

      {/* SLIDE-OVER REPORT DRAWER (Full screen sheet between top/bottom bars on mobile; left 408px drawer on desktop) */}
      {isReportDrawerOpen && (
        <div
          className="fixed top-[56px] right-0 bottom-[62px] left-0 z-30 flex flex-col overflow-x-hidden overflow-y-auto bg-white p-4 text-[#202124] lg:top-0 lg:right-auto lg:bottom-0 lg:left-0 lg:w-[408px] lg:border-r lg:border-[#DADCE0] lg:shadow-[0_6px_24px_rgba(60,64,67,0.28)]"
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
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono-data text-xs font-semibold text-[#0A0A0A]">
                      {formatCoordsDisplay(activeCoords.lat, activeCoords.lng, 5)}
                    </span>
                    <span className="font-mono-data rounded-md bg-[#E8F0FE] px-1.5 py-0.5 text-[9px] font-semibold text-[#1967D2]">
                      {effectiveWardNumber && effectiveWardNumber !== 'LIVE'
                        ? `W${effectiveWardNumber} · ${effectiveWardName}`
                        : `LIVE · ${effectiveWardName}`}
                    </span>
                  </div>
                  <span className="font-mono-data rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-800">
                    {activeCoords.source === 'QR_SCAN'
                      ? `QR LOCKED · ${lockedQrAsset?.binId}`
                      : activeCoords.source === 'LIVE_CAMERA'
                        ? 'LIVE CAM GPS'
                        : activeCoords.source === 'CAMERA_EXIF'
                          ? 'CAMERA EXIF GPS'
                          : activeCoords.source === 'MAP_LOCKED'
                            ? 'MAP-LOCKED GPS'
                            : activeCoords.source === 'LIVE_GPS'
                              ? 'DEVICE GPS'
                              : activeCoords.source === 'PIN_DRAG'
                                ? 'PIN ADJUSTED'
                                : activeCoords.source === 'MAP_CLICK'
                                  ? 'MAP CLICK'
                                  : activeCoords.source === 'NEARBY_TEST'
                                    ? '18M PROBE'
                                    : 'STREET PIN'}
                  </span>
                </div>
                {deviceProfile?.deviceId && (
                  <div className="flex items-center justify-between text-[10px] text-[#52525B]">
                    <span>
                      Identity:{' '}
                      <strong className="font-mono-data text-[#0A0A0A]">
                        {deviceProfile.alias}
                      </strong>
                    </span>
                    <span className="font-mono-data text-[#1967D2]">
                      {cloudSyncState === 'CLOUD_LIVE' ? 'Cloud Live' : 'Tab Sync'}
                    </span>
                  </div>
                )}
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
                    onClick={() => {
                      setIsReportDrawerOpen(false);
                      setMobileView('MAP');
                    }}
                    className="inline-flex items-center gap-1 rounded-xl border border-emerald-200 bg-emerald-50 px-2.5 py-1.5 text-[10px] font-semibold leading-snug text-emerald-800 hover:bg-emerald-100"
                  >
                    <MapPin className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span>Pick / Drag on Map</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleUseMyGpsPin}
                    className="inline-flex items-center gap-1 rounded-xl border border-black/15 bg-white px-2.5 py-1.5 text-[10px] font-medium leading-snug text-[#0A0A0A] hover:bg-[#F5F5F3]"
                  >
                    <LocateFixed
                      className="h-3 w-3 shrink-0 text-[#1A73E8]"
                      aria-hidden="true"
                    />
                    <span>My GPS</span>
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

                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setIsGeoCameraOpen(true)}
                    className="inline-flex min-h-[40px] items-center justify-center gap-1 rounded-xl bg-[#1A73E8] px-2 py-2 text-center text-[11px] font-semibold leading-snug text-white shadow-2xs hover:bg-[#1557B0]"
                  >
                    <Camera className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>{tr('drawer_useLiveCam', langMode)}</span>
                  </button>
                  <label
                    htmlFor="report-mobile-camera"
                    className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1 rounded-xl border border-[#1A73E8]/30 bg-[#E8F0FE] px-2 py-2 text-center text-[11px] font-semibold leading-snug text-[#1967D2] hover:bg-[#D2E3FC]"
                  >
                    <Smartphone className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                    <span>Mobile Cam</span>
                  </label>
                  <label
                    htmlFor="report-photo-upload"
                    className="inline-flex min-h-[40px] cursor-pointer items-center justify-center gap-1 rounded-xl border border-black/15 bg-white px-2 py-2 text-center text-[11px] font-medium leading-snug text-[#0A0A0A] hover:bg-[#F5F5F3]"
                  >
                    <Upload className="h-3.5 w-3.5 shrink-0 text-[#059669]" aria-hidden="true" />
                    <span>{tr('drawer_uploadFile', langMode)}</span>
                  </label>
                  <input
                    id="report-mobile-camera"
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                  <input
                    id="report-photo-upload"
                    type="file"
                    accept="image/*"
                    onChange={handlePhotoUpload}
                    className="sr-only"
                  />
                </div>

                {photoError && (
                  <div className="text-[11px] font-medium text-[#DC2626]">
                    {photoError}
                  </div>
                )}

                <div
                  ref={stagedPhotoRef}
                  className="relative h-44 w-full overflow-hidden rounded-xl border border-black/[0.06] bg-[#F7F7F5]"
                >
                  {isProcessingPhoto ? (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-center text-xs text-[#1967D2]">
                      <Loader2 className="h-6 w-6 animate-spin" aria-hidden="true" />
                      <span className="font-semibold">Locking live GPS &amp; stamping photo...</span>
                    </div>
                  ) : draftPhoto ? (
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
                        {draftPhoto.gpsSource === 'LIVE_GPS'
                          ? `LIVE GPS (${formatCoordsDisplay(draftPhoto.lat, draftPhoto.lng, 4)} · ±${draftPhoto.accuracyMeters || 12}m)`
                          : draftPhoto.gpsSource === 'CAMERA_EXIF'
                            ? `EXIF GPS (${formatCoordsDisplay(draftPhoto.lat, draftPhoto.lng, 4)})`
                            : draftPhoto.label}{' '}
                        · {draftPhoto.imageHash}
                      </span>
                    </>
                  ) : (
                    <button
                      type="button"
                      onClick={() => setIsGeoCameraOpen(true)}
                      className="flex h-full w-full flex-col items-center justify-center gap-1.5 text-center text-[11px] text-[#1967D2] hover:bg-[#E8F0FE]/50"
                    >
                      <Camera className="h-6 w-6 text-[#1A73E8]" aria-hidden="true" />
                      <span className="font-semibold">Tap to Open Camera &amp; Capture Live GPS</span>
                    </button>
                  )}
                </div>
              </div>

              {/* AI Triage Result Card (Zero-Key Safe Mode + Gemini Vision + 25m Turf.js Duplicate Check) */}
              {(isTriaging || aiTriage) && (
                <div className="space-y-2 rounded-xl border border-[#D2E3FC] bg-[#F8FAFF] p-3 text-[11px]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 font-semibold text-[#1967D2]">
                      <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>
                        {isTriaging
                          ? 'Running AI Triage...'
                          : aiTriage?.fallback
                            ? `${aiTriage?.engineLabel || 'On-Device Civic AI'} (Fallback)`
                            : `${aiTriage?.engineLabel || 'AI Triage'} Verified`}
                      </span>
                    </span>
                    {aiTriage && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        {aiTriage.fallback && (
                          <span className="font-mono-data rounded-full border border-slate-200 bg-white px-2 py-0.5 text-[10px] font-medium text-[#475569]">
                            Offline-Safe Mode
                          </span>
                        )}
                        <span
                          className={`font-mono-data rounded-full px-2 py-0.5 text-[10px] font-semibold ${
                            Number(aiTriage.severityScore ?? 7.5) >= 8
                              ? 'bg-[#FCE8E6] text-[#C5221F]'
                              : 'bg-amber-50 text-[#92400E]'
                          }`}
                        >
                          Severity {Number(aiTriage.severityScore ?? 7.5).toFixed(1)}/10
                        </span>
                      </div>
                    )}
                  </div>

                  {aiTriage && (
                    <>
                      <div className="text-[#202124]">
                        <strong>Category:</strong>{' '}
                        {tr(
                          `cat_${aiTriage.category}`,
                          langMode,
                          formatCategoryLabel(aiTriage.category),
                        )}
                      </div>
                      <div className="leading-relaxed text-[#5F6368]">
                        {aiTriage.hazardExplanation}
                      </div>

                      {aiTriage.sameTypeDuplicate25m && (
                        <div className="space-y-1.5 rounded-lg border border-amber-200 bg-amber-50 p-2 text-amber-900">
                          <div className="font-semibold">
                            Same-type pin #{aiTriage.sameTypeDuplicate25m.report.id} is{' '}
                            {aiTriage.sameTypeDuplicate25m.distanceMeters}m away
                          </div>
                          <button
                            type="button"
                            onClick={() => {
                              const dup = aiTriage.sameTypeDuplicate25m.report;
                              upvoteReport(dup.id, {
                                enableUndo: true,
                                toastMessage: `Confirmed #${dup.id} with photo (+1 priority)`,
                                corroborationPhoto: draftPhoto?.photoUrl
                                  ? {
                                      photoUrl: draftPhoto.photoUrl,
                                      imageHash: draftPhoto.imageHash,
                                      lat: draftPhoto.lat,
                                      lng: draftPhoto.lng,
                                      gpsSource: draftPhoto.gpsSource,
                                      capturedAtIso: draftPhoto.capturedAtIso,
                                    }
                                  : null,
                              });
                              setSelectedEntity({ type: 'report', id: dup.id });
                              focusMap([dup.lat, dup.lng], 17);
                              setDraftPhoto(null);
                              setAiTriage(null);
                              setIsReportDrawerOpen(false);
                            }}
                            className="w-full rounded-full bg-[#1A73E8] px-3 py-1.5 text-[11px] font-semibold text-white hover:bg-[#1557B0]"
                          >
                            +1 Confirm Existing Pin
                          </button>
                        </div>
                      )}

                      {aiTriage.noticeDraft && (
                        <div className="space-y-1 rounded-lg border border-[#E8EAED] bg-white p-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold text-[#5F6368]">
                              Auto-Drafted BBMP / Councillor Notice
                            </span>
                            <button
                              type="button"
                              onClick={async () => {
                                const ok = await copyTextToClipboard(
                                  aiTriage.noticeDraft,
                                );
                                if (ok) {
                                  setCopiedNotice(true);
                                  window.setTimeout(
                                    () => setCopiedNotice(false),
                                    1800,
                                  );
                                }
                              }}
                              className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#1967D2] hover:underline"
                            >
                              {copiedNotice ? (
                                <>
                                  <Check className="h-3 w-3 text-[#188038]" />
                                  <span className="text-[#188038]">Copied</span>
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  <span>Copy Notice</span>
                                </>
                              )}
                            </button>
                          </div>
                          <pre className="font-mono-data max-h-24 overflow-y-auto whitespace-pre-wrap text-[10px] leading-snug text-[#202124]">
                            {aiTriage.noticeDraft}
                          </pre>
                        </div>
                      )}
                    </>
                  )}
                </div>
              )}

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
                    {draftPhoto?.photoUrl
                      ? 'Attach Photo & Corroborate (+1 Priority)'
                      : 'Merge & Corroborate (+1 Priority)'}
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSubmitReport(null, { bypassNearbyCheck: true })
                    }
                    className="min-h-[40px] w-full rounded-full border border-[#DADCE0] bg-white px-4 py-2 text-xs font-medium text-[#202124] hover:bg-[#F8F9FA]"
                  >
                    Submit Report Without Merging
                  </button>
                </div>
              )}

              <div className="mt-auto space-y-2 pt-2">
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  <button
                    type="submit"
                    disabled={
                      guardAnalysis.status === 'COPY_BLOCKED' ||
                      (category === 'ILLEGAL_FEE' &&
                        (extortionDailyLimitReached ||
                          (!extortionVoiceNote && !extortionReceiptPhoto)))
                    }
                    className={`min-h-[44px] w-full rounded-full px-4 py-2.5 text-xs font-medium shadow-xs transition-colors ${
                      guardAnalysis.status !== 'COPY_BLOCKED' &&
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
                        : guardAnalysis.status === 'DUPLICATE_NEARBY'
                          ? 'Submit Report Without Merging'
                          : tr('drawer_submitReport', langMode)
                      : tr('drawer_saveOffline', langMode)}
                  </button>

                  {category !== 'ILLEGAL_FEE' && (
                    <button
                      type="button"
                      disabled={
                        guardAnalysis.status === 'COPY_BLOCKED' || !draftPhoto
                      }
                      onClick={handleSubmitAndShare}
                      className={`inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-full px-4 py-2.5 text-xs font-semibold transition-colors ${
                        guardAnalysis.status !== 'COPY_BLOCKED' && draftPhoto
                          ? 'border border-emerald-200 bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                          : 'cursor-not-allowed bg-[#F1F3F4] text-[#70757A]'
                      }`}
                    >
                      <Share2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
                      <span>Submit &amp; Share</span>
                    </button>
                  )}
                </div>

                <a
                  href={bswmlBotHref}
                  onClick={handleBswmlWhatsAppHandoff}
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
        lockLocationProps={Boolean(lockedQrAsset)}
        onCaptureConfirm={(captured) => {
          try {
            if (!captured?.photoUrl) {
              setPhotoError('Captured photo was empty. Please try again.');
              return;
            }
            setPhotoError(null);
            const safeLat = Number.isFinite(Number(captured?.lat))
              ? Number(captured.lat)
              : activeCoords?.lat ?? 12.9716;
            const safeLng = Number.isFinite(Number(captured?.lng))
              ? Number(captured.lng)
              : activeCoords?.lng ?? 77.6412;
            const safeWard = captured?.wardName || effectiveWardName || 'Bengaluru';
            const safeWardNum = captured?.wardNumber ?? effectiveWardNumber ?? 'LIVE';
            const safeStreet =
              captured?.streetName || streetInput?.trim() || 'Pinned Location';

            setDraftPhoto({
              photoUrl: captured.photoUrl,
              imageHash: captured.imageHash,
              label: `${captured.evidenceId || 'EVD'} · ${captured.label || 'capture.jpg'}`,
              capturedAtIso: captured.capturedAtIso || new Date().toISOString(),
              lat: safeLat,
              lng: safeLng,
              gpsSource: captured.gpsMode || 'MAP_LOCKED',
              accuracyMeters: captured.accuracyMeters ?? null,
            });
            if (!lockedQrAsset) {
              const hasRealGps =
                captured.gpsMode === 'LIVE_GPS' || captured.gpsMode === 'CAMERA_EXIF';
              setCustomStreetInput(null);
              if (hasRealGps) {
                setLiveUserLocation?.({
                  lat: safeLat,
                  lng: safeLng,
                  accuracyMeters: captured.accuracyMeters ?? null,
                  streetName: safeStreet,
                  ward: safeWard,
                  updatedAtMs: captured.capturedAtMs || Date.now(),
                });
              }
              setCitizenDraftPin({
                lat: safeLat,
                lng: safeLng,
                source:
                  captured.gpsMode === 'LIVE_GPS'
                    ? 'LIVE_CAMERA'
                    : captured.gpsMode === 'CAMERA_EXIF'
                      ? 'CAMERA_EXIF'
                      : 'MAP_LOCKED',
                accuracyMeters: captured.accuracyMeters ?? null,
                ward: safeWard,
                wardNumber: safeWardNum,
                streetName: safeStreet,
              });
              focusMap([safeLat, safeLng], 16);
            }
            runAiTriageOnPhoto({
              photoUrl: captured.photoUrl,
              lat: safeLat,
              lng: safeLng,
              ward: safeWard,
              wardNumber: safeWardNum,
              streetName: safeStreet,
            });
            window.requestAnimationFrame(() => {
              stagedPhotoRef.current?.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
              });
            });
          } catch (err) {
            console.error('Post-capture confirmation failed:', err);
            setPhotoError('Could not attach captured photo. Please try again.');
          }
        }}
        onCaptureAndShare={async (captured) => {
          try {
            if (!captured?.photoUrl) {
              setPhotoError('Captured photo was empty. Please try again.');
              return;
            }
            setPhotoError(null);
            const safeLat = Number.isFinite(Number(captured?.lat))
              ? Number(captured.lat)
              : activeCoords?.lat ?? 12.9716;
            const safeLng = Number.isFinite(Number(captured?.lng))
              ? Number(captured.lng)
              : activeCoords?.lng ?? 77.6412;
            const targetWard =
              lockedQrAsset?.ward || captured?.wardName || effectiveWardName || 'Bengaluru';
            const targetWardNum =
              lockedQrAsset?.wardNumber ?? captured?.wardNumber ?? effectiveWardNumber ?? 'LIVE';
            const targetStreet =
              lockedQrAsset?.streetName ||
              captured?.streetName ||
              streetInput?.trim() ||
              activePreset?.streetName ||
              'Pinned Location';

            const hashConflict = reports.find((r) => r.imageHash === captured.imageHash);
            const openReports = reports.filter((r) => r.status === 'OPEN');
            const nearbyConflict = openReports.some(
              (r) =>
                distanceMeters(safeLat, safeLng, r.lat, r.lng) <
                NEARBY_CORROBORATE_RADIUS_METERS,
            );

            if (hashConflict || nearbyConflict || category === 'ILLEGAL_FEE') {
              setDraftPhoto({
                photoUrl: captured.photoUrl,
                imageHash: captured.imageHash,
                label: `${captured.evidenceId || 'EVD'} · ${captured.label || 'capture.jpg'}`,
                capturedAtIso: captured.capturedAtIso || new Date().toISOString(),
                lat: safeLat,
                lng: safeLng,
                gpsSource: captured.gpsMode || 'MAP_LOCKED',
                accuracyMeters: captured.accuracyMeters ?? null,
              });
              if (!lockedQrAsset) {
                setCustomStreetInput(null);
                setCitizenDraftPin({
                  lat: safeLat,
                  lng: safeLng,
                  source:
                    captured.gpsMode === 'LIVE_GPS'
                      ? 'LIVE_CAMERA'
                      : captured.gpsMode === 'CAMERA_EXIF'
                        ? 'CAMERA_EXIF'
                        : 'MAP_LOCKED',
                  accuracyMeters: captured.accuracyMeters ?? null,
                  ward: targetWard,
                  wardNumber: targetWardNum,
                  streetName: targetStreet,
                });
              }
              setIsReportDrawerOpen(true);
              runAiTriageOnPhoto({
                photoUrl: captured.photoUrl,
                lat: safeLat,
                lng: safeLng,
                ward: targetWard,
                wardNumber: targetWardNum,
                streetName: targetStreet,
              });
              return;
            }

            const triage = await analyzeIssuePhotoWithAI({
              photoUrl: captured.photoUrl,
              voiceTranscript,
              selectedCategory: category,
              streetName: targetStreet,
              ward: targetWard,
              wardNumber: targetWardNum,
              lat: safeLat,
              lng: safeLng,
              reports,
              langMode,
            }).catch(() => null);
            const resolvedCategory = triage?.category || category;
            const categoryMeta =
              REPORT_CATEGORIES.find((c) => c.id === resolvedCategory) ||
              REPORT_CATEGORIES[0];
            const created = addReport(
              {
                category: resolvedCategory,
                ward: targetWard,
                wardNumber: targetWardNum,
                streetName: targetStreet,
                lat: safeLat,
                lng: safeLng,
                gpsSource: captured.gpsMode || 'MAP_LOCKED',
                accuracyMeters: captured.accuracyMeters ?? null,
                capturedAtIso: captured.capturedAtIso || new Date().toISOString(),
                binId: lockedQrAsset?.binId || null,
                voiceTranscript: voiceTranscript.trim() || null,
                imageHash: captured.imageHash,
                beforePhoto: captured.photoUrl,
                severityScore: triage?.severityScore ?? 7.5,
                severityReason: triage?.hazardExplanation || null,
                aiNoticeDraft: triage?.noticeDraft || null,
                agency: categoryMeta.agency,
                slaHoursRemaining: categoryMeta.slaHours,
                officerEmail: `si.${String(targetWard || 'bengaluru').toLowerCase().replace(/\s+/g, '')}${targetWardNum ?? ''}@bbmp.gov.in`,
              },
              { queueIfOffline: true },
            );

            setLastFiledReport(created);
            setShareStatusMsg(null);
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
            await handleShareReportCard(created);
          } catch (err) {
            console.error('Post-capture submit & share failed:', err);
            setIsReportDrawerOpen(true);
            setPhotoError('Photo capture succeeded, but auto-submit failed. Please review and submit manually.');
          }
        }}
        onClose={handleCloseGeoCamera}
      />

      <EscalationModal
        report={escalationState?.report || null}
        openedAtMs={escalationState?.openedAtMs || null}
        onClose={() => setEscalationState(null)}
      />
    </div>
  );
}
