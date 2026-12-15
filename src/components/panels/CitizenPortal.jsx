import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  Ban,
  Camera,
  Check,
  CheckCircle2,
  Crosshair,
  Flame,
  Layers,
  Mail,
  MapPin,
  Phone,
  ReceiptIndianRupee,
  ShieldCheck,
  ThumbsUp,
  Truck,
  Upload,
  UserCheck,
  X,
} from 'lucide-react';
import { useCivic } from '../../context/CivicContext';
import { createCivicPhotoUri, STREET_PRESETS } from '../../data/bengaluruSeed';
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
import { StarRatingBar } from '../CivicCharts';
import EscalationModal from '../EscalationModal';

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
  const [customStreetInput, setCustomStreetInput] = useState(null);
  const [draftPhoto, setDraftPhoto] = useState(null);
  const [photoError, setPhotoError] = useState(null);
  const [submitBanner, setSubmitBanner] = useState(null);
  const [escalationState, setEscalationState] = useState(null);

  const [extortionFeedback, setExtortionFeedback] = useState(null);
  const [bwgComplex, setBwgComplex] = useState('Prestige Shantiniketan Phase II');
  const [customBwgWard, setCustomBwgWard] = useState(null);
  const [bwgWet, setBwgWet] = useState('420');
  const [bwgDry, setBwgDry] = useState('260');
  const [bwgSanitary, setBwgSanitary] = useState('45');
  const [bwgSpecial, setBwgSpecial] = useState('14');
  const [bwgConfirmation, setBwgConfirmation] = useState(null);

  const streetInput = customStreetInput ?? activePreset.streetName;
  const bwgWard = customBwgWard ?? activePreset.ward;

  const activeCoords = useMemo(
    () =>
      citizenDraftPin
        ? { lat: citizenDraftPin.lat, lng: citizenDraftPin.lng, source: citizenDraftPin.source }
        : { lat: activePreset.lat, lng: activePreset.lng, source: 'STREET_DEFAULT' },
    [citizenDraftPin, activePreset],
  );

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
    setCitizenDraftPin({
      lat: activePreset.lat,
      lng: activePreset.lng,
      source: 'STREET_PIN',
    });
    setCustomStreetInput(null);
    focusMap([activePreset.lat, activePreset.lng], 16);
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

    const finalPhoto =
      draftPhoto ||
      createSampleFieldPhoto({
        mode: 'FRESH',
        streetName: streetInput || activePreset.streetName,
        ward: activePreset.ward,
        wardNumber: activePreset.wardNumber,
        category,
      });

    const created = addReport({
      category,
      ward: activePreset.ward,
      wardNumber: activePreset.wardNumber,
      streetName: streetInput.trim() || activePreset.streetName,
      lat: activeCoords.lat,
      lng: activeCoords.lng,
      imageHash: finalPhoto.imageHash,
      beforePhoto: finalPhoto.photoUrl,
      agency: categoryMeta.agency,
      slaHoursRemaining: categoryMeta.slaHours,
      officerEmail: `si.${activePreset.ward.toLowerCase().replace(/\s+/g, '')}${activePreset.wardNumber}@bbmp.gov.in`,
    });

    setSelectedEntity({ type: 'report', id: created.id });
    focusMap([created.lat, created.lng], 16);
    setDraftPhoto(null);
    setCitizenDraftPin(null);
    setIsReportDrawerOpen(false);
    setSubmitBanner({
      tone: 'emerald',
      text: `Ticket #${created.id} logged (${categoryMeta.slaHours}h SLA · ${created.ward}).`,
    });
  };

  const handleReportExtortion = () => {
    const hashHex = Date.now().toString(16).slice(-12).padStart(16, 'e');
    const created = addReport({
      category: 'ILLEGAL_FEE',
      ward: activePreset.ward,
      wardNumber: activePreset.wardNumber,
      streetName: `${activePreset.streetName} (Fee Overcharge)`,
      lat: activePreset.lat,
      lng: activePreset.lng,
      imageHash: `phash:${hashHex}`,
      beforePhoto: createCivicPhotoUri({
        mode: 'FEE',
        title: `${activePreset.streetName} · Extra Cash Demand`,
        ward: `WARD ${activePreset.wardNumber} · ${activePreset.ward.toUpperCase()}`,
        subtitle: `BYLAW CAP: INR ${activePreset.residentialFeeInr}–${activePreset.commercialFeeInr} / MO`,
        stamp: `EXTORTION-SHIELD · HASH ${hashHex.slice(0, 8)}`,
        accent: '#D97706',
      }),
      agency: 'BBMP',
      slaHoursRemaining: 24,
      officerEmail: `aro.${activePreset.ward.toLowerCase().replace(/\s+/g, '')}@bbmp.gov.in`,
    });
    setSelectedEntity({ type: 'report', id: created.id });
    focusMap([created.lat, created.lng], 16);
    setExtortionFeedback(
      `Filed #${created.id} against unofficial cash demand in ${activePreset.ward}.`,
    );
  };

  const handleBwgSubmit = (event) => {
    event.preventDefault();
    const wetKg = Math.max(0, Number(bwgWet) || 0);
    const dryKg = Math.max(0, Number(bwgDry) || 0);
    const sanitaryKg = Math.max(0, Number(bwgSanitary) || 0);
    const specialKg = Math.max(0, Number(bwgSpecial) || 0);

    const created = addBwgLog({
      complexName: bwgComplex.trim() || 'Apartment Complex BWG',
      ward: bwgWard,
      wetKg,
      dryKg,
      sanitaryKg,
      specialKg,
      status: 'COMPLIANT_4_STREAM',
    });

    setBwgConfirmation(
      `Logged ${created.id} (${wetKg + dryKg + sanitaryKg + specialKg} kg across 4 streams).`,
    );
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
    <div className="-mx-4 -my-3 flex min-h-[calc(100%+1.5rem)] flex-col justify-between bg-white">
      <div className="divide-y divide-[#E8EAED] px-4 py-3">
        {/* Header + Street Selector + Google Pill Tabs */}
        <div className="space-y-2.5 pb-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h1 className="text-base font-medium text-[#202124]">
                Citizen Portal
              </h1>
              <p className="text-xs text-[#70757A]">
                Tipper reliability, Penalty Shield &amp; active street issues
              </p>
            </div>
            <span className="font-mono-data shrink-0 whitespace-nowrap rounded-full bg-[#E6F4EA] px-2.5 py-0.5 text-[10px] font-semibold text-[#188038]">
              Ward {activePreset.wardNumber}
            </span>
          </div>

          <div>
            <label
              htmlFor="citizen-street-select"
              className="mb-1 block text-[11px] font-medium text-[#5F6368]"
            >
              Active Ward &amp; Street Corridor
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
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="inline-flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wide text-[#1967D2]">
                    <UserCheck className="h-3 w-3" aria-hidden="true" />
                    Your Ward Councillor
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
                  className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[#1A73E8] px-3 py-1.5 text-[11px] font-medium text-white shadow-2xs hover:bg-[#1557B0]"
                >
                  <Mail className="h-3 w-3" aria-hidden="true" />
                  <span>Mail Area Councillor</span>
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
              className={`flex-1 rounded-full py-1.5 text-xs font-medium transition-colors ${
                subTab === 'FEED'
                  ? 'bg-[#C2E7FF] text-[#001D35]'
                  : 'border border-[#DADCE0] bg-white text-[#3C4043] hover:bg-[#F8F9FA]'
              }`}
            >
              Street Feed
            </button>
            <button
              type="button"
              onClick={() => setSubTab('FEE_BWG')}
              aria-pressed={subTab === 'FEE_BWG'}
              className={`flex-1 rounded-full py-1.5 text-xs font-medium transition-colors ${
                subTab === 'FEE_BWG'
                  ? 'bg-[#C2E7FF] text-[#001D35]'
                  : 'border border-[#DADCE0] bg-white text-[#3C4043] hover:bg-[#F8F9FA]'
              }`}
            >
              Fee &amp; Apartment Log
            </button>
          </div>
        </div>

        {subTab === 'FEED' ? (
          <div className="divide-y divide-[#E8EAED]">
            {submitBanner && (
              <div className="py-2.5 text-xs font-medium text-[#188038]">
                {submitBanner.text}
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
                    <span className="text-[13px] font-medium text-[#202124]">
                      {policySimulations?.tokyoPrecision
                        ? 'Fixed 15-Min Slot: 07:15–07:30 AM'
                        : '6:00–8:00 AM Auto-Tipper Window'}
                    </span>
                  </div>
                  <div className="font-mono-data mt-0.5 text-[11px] text-[#70757A]">
                    {assignedTruck?.id} ·{' '}
                    {liveStreamEnabled
                      ? `Live Waypoint #${(assignedTruck?.currentIndex ?? 0) + 1} (${formatIstTime(assignedTruck?.lastPingAt)} IST)`
                      : activePreset.etaLabel}
                  </div>
                </div>
                <span
                  className={`font-mono-data shrink-0 rounded-full px-2 py-0.5 text-[10px] font-medium ${
                    assignedTruck?.status === 'ON_SCHEDULE'
                      ? 'bg-[#E6F4EA] text-[#188038]'
                      : assignedTruck?.status === 'DELAYED_BY_35M'
                        ? 'bg-[#FEF7E0] text-[#B06000]'
                        : 'bg-[#FCE8E6] text-[#C5221F]'
                  }`}
                >
                  {formatFleetStatus(assignedTruck?.status)}
                </span>
              </div>

              {/* 7-Day Street Arrival Streak Bar */}
              <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5">
                <div className="mb-1.5 flex items-center justify-between text-[11px] text-[#5F6368]">
                  <span>7-Day Street Arrival Streak</span>
                  <span
                    className={`font-mono-data font-semibold ${
                      activeWard.pickupConsistencyPct >= 75
                        ? 'text-[#188038]'
                        : 'text-[#D93025]'
                    }`}
                  >
                    Reliability: {activeWard.pickupConsistencyPct}%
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

              {/* Automated Penalty Shield Banner */}
              {penaltyShieldActive ? (
                <div className="rounded-xl border border-[#CEEAD6] bg-[#E6F4EA]/70 p-2.5 text-xs">
                  <div className="flex items-start gap-2">
                    <ShieldCheck
                      className="mt-0.5 h-4 w-4 shrink-0 text-[#188038]"
                      aria-hidden="true"
                    />
                    <p className="text-[11px] leading-relaxed text-[#137333]">
                      <span className="font-semibold">
                        PENALTY SHIELD ACTIVE
                      </span>{' '}
                      — GPS telemetry confirms BBMP tipper missed your 6:00–8:00
                      AM window. You are legally exempt from missed-handover or
                      roadside-placement fines.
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
                    Regular morning pickup verified for {activePreset.streetName}.
                  </span>
                </div>
              )}

              {/* 1-Click Crowd Check-in */}
              <div className="space-y-1.5 pt-1">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="font-medium text-[#5F6368]">
                    Did the Tipper Arrive Today?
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
                    className={`inline-flex items-center justify-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                      todayCheckIn === 'COLLECTED'
                        ? 'bg-[#E6F4EA] text-[#188038]'
                        : 'bg-[#C2E7FF]/60 text-[#001D35] hover:bg-[#C2E7FF]'
                    }`}
                  >
                    <Check className="h-3.5 w-3.5 text-[#188038]" aria-hidden="true" />
                    Yes, Collected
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
                    className={`inline-flex items-center justify-center gap-1 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
                      todayCheckIn === 'MISSED'
                        ? 'bg-[#FCE8E6] text-[#C5221F]'
                        : 'border border-[#DADCE0] bg-white text-[#3C4043] hover:bg-[#F8F9FA]'
                    }`}
                  >
                    <X className="h-3.5 w-3.5 text-[#D93025]" aria-hidden="true" />
                    Skipped Street
                  </button>
                </div>
              </div>
            </section>

            {/* (c) GOOGLE MAPS-STYLE STREET REPORT LIST WITH RIGHT THUMBNAILS */}
            <section className="pt-3">
              <div className="mb-1 flex items-center justify-between">
                <h2 className="text-[13px] font-medium text-[#202124]">
                  Active Street Reports ({activePreset.ward} Priority)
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
                              {formatCategoryLabel(report.category)} · Ward{' '}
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
                            className="inline-flex items-center gap-1 rounded-full bg-[#C2E7FF]/70 px-2.5 py-1.5 text-xs font-medium text-[#001D35] hover:bg-[#C2E7FF]"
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
                            className="inline-flex items-center gap-1 rounded-full bg-[#C2E7FF]/70 px-2.5 py-1.5 text-xs font-medium text-[#001D35] hover:bg-[#C2E7FF]"
                          >
                            <MapPin className="h-3 w-3" aria-hidden="true" />
                            <span>Pin</span>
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
                            className="inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-2.5 py-1.5 text-xs font-medium text-[#1967D2] hover:bg-[#D2E3FC]"
                          >
                            <Mail className="h-3 w-3" aria-hidden="true" />
                            <span>Mail Councillor</span>
                          </button>

                          <button
                            type="button"
                            onClick={() =>
                              setEscalationState({
                                report,
                                openedAtMs: Date.now(),
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-full bg-[#FCE8E6] px-2.5 py-1.5 text-xs font-medium text-[#C5221F] hover:bg-[#F9D0CC]"
                          >
                            <Flame className="h-3 w-3" aria-hidden="true" />
                            <span>Roast</span>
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
                    className="h-4 w-4 text-[#F9AB00]"
                    aria-hidden="true"
                  />
                  Nov 2026 Karnataka SWM Bylaw Fee
                </span>
                <span className="font-mono-data text-[11px] font-medium text-[#188038]">
                  Ward {activePreset.wardNumber}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5">
                  <div className="text-[11px] text-[#70757A]">
                    Residential Cap
                  </div>
                  <div className="font-mono-data mt-0.5 text-sm font-semibold text-[#188038]">
                    ₹{activePreset.residentialFeeInr}/mo
                  </div>
                </div>
                <div className="rounded-xl border border-[#E8EAED] bg-[#F8F9FA] p-2.5">
                  <div className="text-[11px] text-[#70757A]">
                    Commercial Cap
                  </div>
                  <div className="font-mono-data mt-0.5 text-sm font-semibold text-[#202124]">
                    ₹{activePreset.commercialFeeInr}/mo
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

              <button
                type="button"
                onClick={handleReportExtortion}
                className="min-h-[40px] w-full rounded-full bg-[#FCE8E6] px-4 py-2 text-xs font-medium text-[#C5221F] hover:bg-[#F9D0CC]"
              >
                Report Collector Demanding Extra Cash
              </button>

              {extortionFeedback && (
                <div className="rounded-xl bg-[#E6F4EA] px-3 py-2 text-xs font-medium text-[#137333]">
                  {extortionFeedback}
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
                  4-Stream Apartment / BWG Logger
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
                      className="mb-1 block text-[10px] font-medium text-[#B06000]"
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
                  className="min-h-[42px] w-full rounded-full bg-[#1A73E8] px-4 py-2 text-xs font-medium text-white shadow-xs hover:bg-[#1557B0]"
                >
                  Log 4-Stream Handover
                </button>

                {bwgConfirmation && (
                  <div className="rounded-xl bg-[#E6F4EA] px-3 py-2 text-xs font-medium text-[#137333]">
                    {bwgConfirmation}
                  </div>
                )}
              </form>
            </section>
          </div>
        )}
      </div>

      {/* (b) BOTTOM-ANCHORED THUMB-ZONE GOOGLE BLUE PILL CTA (min-height 44px) */}
      <div className="sticky bottom-0 z-10 border-t border-[#E8EAED] bg-white px-4 py-2.5">
        <button
          type="button"
          onClick={() => setIsReportDrawerOpen(true)}
          className="inline-flex min-h-[44px] w-full items-center justify-center gap-2 rounded-full bg-[#1A73E8] px-4 py-2.5 text-sm font-medium text-white shadow-xs transition-colors hover:bg-[#1557B0]"
        >
          <Camera className="h-4 w-4" aria-hidden="true" />
          <span>Snap &amp; Report Issue</span>
        </button>
      </div>

      {/* SLIDE-OVER GOOGLE SIDEBAR REPORT DRAWER */}
      {isReportDrawerOpen && (
        <div
          className="fixed top-[104px] right-2 bottom-2 left-2 z-30 flex flex-col overflow-y-auto rounded-2xl border border-[#DADCE0] bg-white p-4 text-[#202124] shadow-[0_6px_24px_rgba(60,64,67,0.28)] lg:top-0 lg:right-auto lg:bottom-0 lg:left-0 lg:w-[408px] lg:rounded-none lg:border-y-0 lg:border-l-0 lg:border-r"
          role="dialog"
          aria-modal="false"
          aria-labelledby="snap-report-drawer-title"
        >
          <div className="flex h-full w-full flex-col">
            <div className="flex items-center justify-between border-b border-black/[0.06] pb-3">
              <div className="flex items-center gap-2">
                <Camera className="h-4 w-4 text-[#0A0A0A]" aria-hidden="true" />
                <h2
                  id="snap-report-drawer-title"
                  className="text-sm font-semibold text-[#0A0A0A]"
                >
                  Snap &amp; Report Issue (&lt;30s)
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setIsReportDrawerOpen(false)}
                aria-label="Close report drawer"
                className="rounded-lg p-1.5 text-[#52525B] hover:bg-[#F5F5F3] hover:text-[#0A0A0A]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form
              onSubmit={handleSubmitReport}
              className="mt-4 flex flex-1 flex-col gap-3.5"
            >
              {/* Coordinates Strip */}
              <div className="space-y-1.5 rounded-xl border border-black/[0.06] bg-[#F7F7F5] p-2.5">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-mono-data text-xs font-semibold text-[#0A0A0A]">
                    {activeCoords.lat.toFixed(5)}, {activeCoords.lng.toFixed(5)}
                  </span>
                  <span className="font-mono-data rounded-md border border-emerald-200 bg-emerald-50 px-1.5 py-0.5 text-[9px] font-semibold text-emerald-800">
                    {activeCoords.source === 'MAP_CLICK'
                      ? 'MAP CLICK'
                      : activeCoords.source === 'NEARBY_TEST'
                        ? '18M PROBE'
                        : 'STREET PIN'}
                  </span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={handleUseStreetPin}
                    className="inline-flex items-center gap-1 rounded-xl border border-black/15 bg-white px-2.5 py-1 text-[10px] font-medium text-[#0A0A0A] hover:bg-[#F5F5F3]"
                  >
                    <Crosshair
                      className="h-3 w-3 text-[#059669]"
                      aria-hidden="true"
                    />
                    Use Current Street Pin
                  </button>
                  <button
                    type="button"
                    onClick={handleNearbyTestPin}
                    className="inline-flex items-center gap-1 rounded-xl border border-amber-200 bg-amber-50 px-2.5 py-1 text-[10px] font-medium text-amber-800 hover:bg-amber-100"
                  >
                    <MapPin className="h-3 w-3" aria-hidden="true" />
                    Pin 18m From ITPL Open Spot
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
                      className={`rounded-xl border px-2.5 py-2 text-left text-[11px] font-medium transition-colors ${
                        active
                          ? 'border-[#0A0A0A] bg-[#0A0A0A] text-white'
                          : 'border-black/[0.06] bg-[#F7F7F5] text-[#52525B] hover:text-[#0A0A0A]'
                      }`}
                    >
                      {cat.label}
                    </button>
                  );
                })}
              </div>

              {/* Street Label */}
              <div>
                <label
                  htmlFor="report-street-input"
                  className="mb-1 block text-[11px] font-medium text-[#52525B]"
                >
                  Street / Landmark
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

              {/* Fixed h-44 w-full Photo Capture Frame (Zero Layout Shift) */}
              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="report-photo-upload"
                    className="text-[11px] font-medium text-[#52525B]"
                  >
                    On-Site Evidence Photo
                  </label>
                  <label
                    htmlFor="report-photo-upload"
                    className="inline-flex cursor-pointer items-center gap-1 rounded-xl border border-black/15 bg-white px-2.5 py-1 text-[10px] font-medium text-[#0A0A0A] hover:bg-[#F5F5F3]"
                  >
                    <Upload className="h-3 w-3 text-[#059669]" aria-hidden="true" />
                    Upload File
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
                    className="rounded-xl border border-emerald-200 bg-emerald-50 px-2 py-1.5 text-[10px] font-medium text-emerald-800 hover:bg-emerald-100"
                  >
                    Load Sample Field Photo (Fresh)
                  </button>
                  <button
                    type="button"
                    onClick={() => handleSamplePhoto('RECYCLED')}
                    className="rounded-xl border border-rose-200 bg-rose-50 px-2 py-1.5 text-[10px] font-medium text-rose-800 hover:bg-rose-100"
                  >
                    Load Sample Field Photo (Recycled)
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

              <div className="mt-auto pt-2">
                <button
                  type="submit"
                  disabled={guardAnalysis.status !== 'VALID'}
                  className={`min-h-[44px] w-full rounded-full px-4 py-2.5 text-sm font-medium shadow-xs transition-colors ${
                    guardAnalysis.status === 'VALID'
                      ? 'bg-[#1A73E8] text-white hover:bg-[#1557B0]'
                      : 'cursor-not-allowed bg-[#F1F3F4] text-[#70757A]'
                  }`}
                >
                  Submit Geo-Tagged Report
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <EscalationModal
        report={escalationState?.report || null}
        openedAtMs={escalationState?.openedAtMs || null}
        onClose={() => setEscalationState(null)}
      />
    </div>
  );
}
