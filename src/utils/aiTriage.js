import { distanceMeters, formatCategoryLabel } from './spatial';

const CATEGORY_KEYWORDS = [
  {
    category: 'WATERLOGGED_POTHOLE',
    regex: /pothole|crater|asphalt|waterlog|puddle|road hole|ಗುಂಡಿ|ರಸ್ತೆ/i,
  },
  {
    category: 'OVERFLOWING_DRAIN',
    regex: /drain|stormwater|culvert|sewer|flood|overflow|ಚರಂಡಿ|ನೀರು/i,
  },
  {
    category: 'BROKEN_STREETLIGHT',
    regex: /light|lamp|pole|dark|led|street\s*light|ದೀಪ|ಕತ್ತಲೆ/i,
  },
  {
    category: 'CD_DEBRIS',
    regex: /debris|rubble|concrete|brick|cement|c&d|ಕಟ್ಟಡ/i,
  },
  {
    category: 'DUG_ROAD',
    regex: /dug|trench|excavat|bwssb|bescom|cable|ಅಗೆತ/i,
  },
  {
    category: 'GARBAGE_BLACKSPOT',
    regex: /garbage|trash|waste|dump|blackspot|bin|plastic|ಕಸ|ತ್ಯಾಜ್ಯ/i,
  },
];

const CATEGORY_TRIAGE_DEFAULTS = {
  GARBAGE_BLACKSPOT: {
    baseSeverity: 7.8,
    agency: 'BBMP',
    slaHours: 24,
    hazardEn: 'Uncollected mixed waste pile obstructing curb and attracting disease vectors.',
    hazardKn: 'ರಸ್ತೆ ಬದಿಯಲ್ಲಿ ಸಂಗ್ರಹವಾಗದ ಕಸದ ರಾಶಿ ವಾಹನ ಸಂಚಾರ ಮತ್ತು ಆರೋಗ್ಯಕ್ಕೆ ಅಪಾಯ ತಂದಿದೆ.',
  },
  WATERLOGGED_POTHOLE: {
    baseSeverity: 8.6,
    agency: 'BBMP',
    slaHours: 24,
    hazardEn: 'Submerged asphalt crater posing acute two-wheeler skidding and axle-damage risk.',
    hazardKn: 'ನೀರು ತುಂಬಿದ ರಸ್ತೆ ಗುಂಡಿಯಿಂದ ದ್ವಿಚಕ್ರ ವಾಹನಗಳು ಜಾರಿ ಬೀಳುವ ತೀವ್ರ ಅಪಾಯವಿದೆ.',
  },
  OVERFLOWING_DRAIN: {
    baseSeverity: 8.9,
    agency: 'BWSSB',
    slaHours: 12,
    hazardEn: 'Silt-blocked stormwater grate causing greywater/monsoon backup onto carriageway.',
    hazardKn: 'ಹೂಳು ತುಂಬಿದ ಮಳೆನೀರು ಚರಂಡಿ ಉಕ್ಕಿ ಹರಿದು ರಸ್ತೆ ಜಲಾವೃತಗೊಳ್ಳುತ್ತಿದೆ.',
  },
  BROKEN_STREETLIGHT: {
    baseSeverity: 7.2,
    agency: 'BBMP',
    slaHours: 36,
    hazardEn: 'Dark pedestrian corridor with non-functional LED fixture reducing night visibility.',
    hazardKn: 'ಬೀದಿ ದೀಪ ಹಾಳಾಗಿರುವುದರಿಂದ ರಾತ್ರಿ ಪಾದಚಾರಿಗಳ ಸುರಕ್ಷತೆಗೆ ತೊಂದರೆಯಾಗಿದೆ.',
  },
  CD_DEBRIS: {
    baseSeverity: 7.4,
    agency: 'BBMP',
    slaHours: 48,
    hazardEn: 'Unpermitted construction rubble narrowing carriageway and blocking roadside drains.',
    hazardKn: 'ಅಕ್ರಮ ಕಟ್ಟಡ ತ್ಯಾಜ್ಯ ರಸ್ತೆ ಹಾಗೂ ಚರಂಡಿ ಮಾರ್ಗವನ್ನು ತಡೆದಿದೆ.',
  },
  DUG_ROAD: {
    baseSeverity: 8.1,
    agency: 'BWSSB',
    slaHours: 48,
    hazardEn: 'Open utility excavation trench disrupting traffic flow and pedestrian access.',
    hazardKn: 'ರಸ್ತೆ ಅಗೆತದ ಗುಂಡಿಯಿಂದ ಸಂಚಾರಕ್ಕೆ ತೀವ್ರ ಅಡಚಣೆಯಾಗಿದೆ.',
  },
  ILLEGAL_FEE: {
    baseSeverity: 8.0,
    agency: 'BBMP',
    slaHours: 24,
    hazardEn: 'Unreceipted cash demand exceeding statutory SWM user-fee cap.',
    hazardKn: 'ಅಧಿಕೃತ ಶುಲ್ಕ ಮಿತಿಗಿಂತ ಹೆಚ್ಚಿನ ಅನಧಿಕೃತ ನಗದು ಬೇಡಿಕೆ ವರದಿಯಾಗಿದೆ.',
  },
};

async function sampleImageVisualSignals(photoUrl) {
  if (typeof document === 'undefined' || !photoUrl) {
    return { brightness: 120, blueRatio: 0.33, brownWarmRatio: 0.33, darkFraction: 0.2 };
  }
  const canvas = document.createElement('canvas');
  canvas.width = 24;
  canvas.height = 24;
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('image-load-failed'));
      el.src = photoUrl;
    });
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      return { brightness: 120, blueRatio: 0.33, brownWarmRatio: 0.33, darkFraction: 0.2 };
    }
    ctx.drawImage(img, 0, 0, 24, 24);
    const data = ctx.getImageData(0, 0, 24, 24).data;

    let lumSum = 0;
    let blueDominant = 0;
    let warmOrEarth = 0;
    let darkPixels = 0;
    const total = 24 * 24;

    for (let i = 0; i < data.length; i += 4) {
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const lum = 0.299 * r + 0.587 * g + 0.114 * b;
      lumSum += lum;
      if (lum < 60) darkPixels += 1;
      if (b > r + 14 && b > g + 6) blueDominant += 1;
      if (r > b + 15 && g >= b) warmOrEarth += 1;
    }

    return {
      brightness: lumSum / total,
      blueRatio: blueDominant / total,
      brownWarmRatio: warmOrEarth / total,
      darkFraction: darkPixels / total,
    };
  } catch {
    return { brightness: 120, blueRatio: 0.33, brownWarmRatio: 0.33, darkFraction: 0.2 };
  } finally {
    canvas.width = 0;
    canvas.height = 0;
  }
}

export function buildEscalationNoticeDraft({
  category,
  severityScore,
  hazardExplanation,
  ward,
  wardNumber,
  streetName,
  lat,
  lng,
  langMode = 'EN',
}) {
  const catLabel = formatCategoryLabel(category);
  const coordText =
    typeof lat === 'number' && typeof lng === 'number'
      ? `${lat.toFixed(5)}, ${lng.toFixed(5)}`
      : 'Bengaluru GPS Pin';
  const meta = CATEGORY_TRIAGE_DEFAULTS[category] || CATEGORY_TRIAGE_DEFAULTS.GARBAGE_BLACKSPOT;
  const safeScoreText = (Number.isFinite(Number(severityScore)) ? Number(severityScore) : 7.5).toFixed(1);

  if (langMode === 'KN') {
    return [
      `ವಿಷಯ: ತುರ್ತು ನಾಗರಿಕ ದೂರು — ${catLabel} (ತೀವ್ರತೆ ${safeScoreText}/10)`,
      `ಗೆ, ವಾರ್ಡ್ ${wardNumber} (${ward}) ಸಹಾಯಕ ಕಾರ್ಯಪಾಲಕ ಎಂಜಿನಿಯರ್ / ಕೌನ್ಸಿಲರ್, BBMP`,
      `ಸ್ಥಳ: ${streetName} (${coordText})`,
      `AI ಪರಿಶೀಲನೆ: ${hazardExplanation}`,
      `ದಯವಿಟ್ಟು ${meta.slaHours} ಗಂಟೆಗಳ SLA ಒಳಗಾಗಿ ಸ್ಥಳ ಪರಿಶೀಲನೆ ಮತ್ತು ದುರಸ್ತಿ ಕಾರ್ಯ ಕೈಗೊಳ್ಳಲು ವಿನಂತಿ.`,
    ].join('\n');
  }

  return [
    `Subject: Urgent Civic Notice — ${catLabel} (Severity ${safeScoreText}/10)`,
    `To: Ward ${wardNumber} (${ward}) Nodal Officer & Area Councillor, BBMP / ${meta.agency}`,
    `Location: ${streetName} (${coordText})`,
    `AI Hazard Assessment: ${hazardExplanation}`,
    `Action Requested: Dispatch field crew and upload geotagged After-proof within ${meta.slaHours}h SLA.`,
  ].join('\n');
}

async function runOptionalGeminiVisionTriage({
  photoUrl,
  voiceTranscript,
  streetName,
  ward,
  apiKey,
}) {
  if (!apiKey || !photoUrl || !photoUrl.startsWith('data:image/')) {
    return { ok: false, reason: apiKey ? 'INVALID_IMAGE' : 'NO_API_KEY', result: null };
  }
  const match = photoUrl.match(/^data:(image\/(?:jpeg|jpg|png|webp));base64,(.+)$/i);
  const mimeType = match ? (match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1]) : 'image/jpeg';
  const base64Data = match?.[2] || photoUrl.split(',')[1];
  if (!base64Data) return { ok: false, reason: 'EMPTY_IMAGE_DATA', result: null };

  const controller = typeof AbortController !== 'undefined' ? new AbortController() : null;
  const timeoutId = controller ? window.setTimeout(() => controller.abort(), 10000) : null;

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${encodeURIComponent(apiKey)}`;
    const prompt = [
      'Analyze this Bengaluru civic issue image and return strict JSON with keys:',
      'category (one of: GARBAGE_BLACKSPOT, WATERLOGGED_POTHOLE, OVERFLOWING_DRAIN, BROKEN_STREETLIGHT, CD_DEBRIS, DUG_ROAD),',
      'severityScore (number 1.0 to 10.0),',
      'hazardExplanation (concise 1-sentence reason).',
      `Context: street="${streetName || ''}", ward="${ward || ''}", voice="${voiceTranscript || ''}".`,
    ].join(' ');

    const res = await fetch(endpoint, {
      method: 'POST',
      signal: controller?.signal,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        contents: [
          {
            parts: [
              { text: prompt },
              {
                inlineData: {
                  mimeType,
                  data: base64Data,
                },
              },
            ],
          },
        ],
        generationConfig: {
          responseMimeType: 'application/json',
          temperature: 0.2,
        },
      }),
    });
    if (!res.ok) {
      return { ok: false, reason: `HTTP_${res.status}`, result: null };
    }
    const json = await res.json();
    const rawText = json?.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!rawText) {
      return { ok: false, reason: 'EMPTY_RESPONSE', result: null };
    }
    const cleanedText = String(rawText)
      .trim()
      .replace(/^```(?:json)?\s*/i, '')
      .replace(/\s*```$/i, '')
      .trim();
    let parsed = null;
    try {
      parsed = JSON.parse(cleanedText);
    } catch {
      return { ok: false, reason: 'INVALID_JSON', result: null };
    }
    const allowed = Object.keys(CATEGORY_TRIAGE_DEFAULTS);
    const category = allowed.includes(parsed?.category)
      ? parsed.category
      : null;
    const severityScore = Number(parsed?.severityScore);
    if (!category || !Number.isFinite(severityScore)) {
      return { ok: false, reason: 'INVALID_SCHEMA', result: null };
    }
    return {
      ok: true,
      reason: 'OK',
      result: {
        source: 'GEMINI_VISION',
        category,
        severityScore: Math.max(1, Math.min(10, Number(severityScore.toFixed(1)))),
        hazardExplanation: String(parsed?.hazardExplanation || '').slice(0, 220),
      },
    };
  } catch (err) {
    return {
      ok: false,
      reason: err?.name === 'AbortError' ? 'TIMEOUT' : 'NETWORK_ERROR',
      result: null,
    };
  } finally {
    if (timeoutId !== null) window.clearTimeout(timeoutId);
  }
}

/**
 * Zero-Key Safe AI Triage Engine:
 * Uses optional VITE_GEMINI_API_KEY when present, with instant client-side fallback
 * covering category detection, 1.0-10.0 severity scoring, 25m same-type Turf.js
 * spatial duplicate check, and EN/KN BBMP escalation notice drafting.
 */
export async function analyzeIssuePhotoWithAI({
  photoUrl,
  voiceTranscript = '',
  selectedCategory = 'GARBAGE_BLACKSPOT',
  streetName = '',
  ward = 'Jayanagar 4th Block',
  wardNumber = 153,
  lat,
  lng,
  reports = [],
  langMode = 'EN',
}) {
  const apiKey = import.meta.env.VITE_GEMINI_API_KEY || '';
  const combinedText = `${voiceTranscript} ${streetName}`.trim();

  // 1. Try optional Gemini Vision if key configured
  const geminiAttempt = await runOptionalGeminiVisionTriage({
    photoUrl,
    voiceTranscript,
    streetName,
    ward,
    apiKey,
  });
  const geminiResult = geminiAttempt?.ok ? geminiAttempt.result : null;

  let detectedCategory = geminiResult?.category || selectedCategory || 'GARBAGE_BLACKSPOT';
  let severityScore = geminiResult?.severityScore || null;
  let hazardExplanation = geminiResult?.hazardExplanation || '';
  const fallback = !geminiResult;
  const engineLabel = geminiResult ? 'Gemini Vision AI' : 'On-Device Civic AI';

  // 2. Deterministic client-side vision/context heuristic fallback
  if (!geminiResult) {
    const keywordMatch = CATEGORY_KEYWORDS.find((entry) =>
      entry.regex.test(combinedText),
    );
    const visuals = await sampleImageVisualSignals(photoUrl);

    if (keywordMatch) {
      detectedCategory = keywordMatch.category;
    } else if (visuals.darkFraction > 0.55 && visuals.brightness < 85) {
      detectedCategory = 'BROKEN_STREETLIGHT';
    } else if (visuals.blueRatio > 0.22) {
      detectedCategory =
        visuals.darkFraction > 0.25 ? 'WATERLOGGED_POTHOLE' : 'OVERFLOWING_DRAIN';
    } else if (selectedCategory && selectedCategory !== 'ILLEGAL_FEE') {
      detectedCategory = selectedCategory;
    } else if (visuals.brownWarmRatio > 0.35) {
      detectedCategory = 'GARBAGE_BLACKSPOT';
    }

    const defaults =
      CATEGORY_TRIAGE_DEFAULTS[detectedCategory] ||
      CATEGORY_TRIAGE_DEFAULTS.GARBAGE_BLACKSPOT;

    const visualBoost =
      visuals.darkFraction * 0.8 +
      visuals.blueRatio * 0.9 +
      (voiceTranscript ? 0.3 : 0);
    severityScore = Number(
      Math.max(1, Math.min(9.8, defaults.baseSeverity + visualBoost - 0.3)).toFixed(1),
    );
    hazardExplanation = langMode === 'KN' ? defaults.hazardKn : defaults.hazardEn;
  }

  // 3. Turf.js 25-meter same-type spatial duplicate check
  let sameTypeDuplicate25m = null;
  if (typeof lat === 'number' && typeof lng === 'number') {
    let bestDist = Infinity;
    for (const r of reports) {
      if (
        r.status !== 'OPEN' ||
        r.category !== detectedCategory ||
        typeof r.lat !== 'number' ||
        typeof r.lng !== 'number'
      ) {
        continue;
      }
      const d = distanceMeters(lat, lng, r.lat, r.lng);
      if (d <= 25 && d < bestDist) {
        bestDist = d;
        sameTypeDuplicate25m = {
          report: r,
          distanceMeters: Math.max(1, Math.round(d)),
        };
      }
    }
  }

  const noticeDraft = buildEscalationNoticeDraft({
    category: detectedCategory,
    severityScore,
    hazardExplanation,
    ward,
    wardNumber,
    streetName: streetName || `${ward} Corridor`,
    lat,
    lng,
    langMode,
  });

  return {
    engineLabel,
    category: detectedCategory,
    severityScore,
    hazardExplanation,
    sameTypeDuplicate25m,
    noticeDraft,
    isGarbage: detectedCategory === 'GARBAGE_BLACKSPOT' || fallback,
    confidence: geminiResult ? 0.9 : 0,
    fallback,
    fallbackReason: fallback ? geminiAttempt?.reason || 'FALLBACK' : null,
  };
}
