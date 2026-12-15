import { useEffect, useRef, useState } from 'react';
import {
  Construction,
  Droplets,
  Mic,
  MicOff,
  Sparkles,
  Trash2,
  Volume2,
} from 'lucide-react';
import { useCivic } from '../context/CivicContext';
import { tr } from '../utils/i18n';

const VOICE_LANGS = [
  { code: 'kn-IN', shortLabel: 'ಕನ್ನಡ', appLang: 'KN' },
  { code: 'en-IN', shortLabel: 'EN', appLang: 'EN' },
  { code: 'hi-IN', shortLabel: 'हिन्दी', appLang: null },
];

export const VOICE_ICON_CHIPS = [
  {
    id: 'GARBAGE',
    category: 'GARBAGE_BLACKSPOT',
    knLabel: 'ಕಸ',
    enLabel: 'Garbage',
    streetHint: 'Curbside Garbage Pile',
    icon: Trash2,
    activeClass: 'border-[#DC2626] bg-rose-50 text-[#C5221F]',
  },
  {
    id: 'DRAIN',
    category: 'CD_DEBRIS',
    knLabel: 'ಚರಂಡಿ',
    enLabel: 'Drain',
    streetHint: 'Stormwater Drain Blockage',
    icon: Droplets,
    activeClass: 'border-[#D97706] bg-amber-50 text-[#B06000]',
  },
  {
    id: 'ROAD_DIGGING',
    category: 'DUG_ROAD',
    knLabel: 'ರಸ್ತೆ ಅಗೆತ',
    enLabel: 'Road Digging',
    streetHint: 'Unplanned Road Digging',
    icon: Construction,
    activeClass: 'border-[#1A73E8] bg-[#E8F0FE] text-[#1967D2]',
  },
];

const SIMULATED_SAMPLES_BY_MODE = {
  CITIZEN: [
    {
      kn: 'ಐಟಿಪಿಎಲ್ ಮುಖ್ಯ ರಸ್ತೆಯಲ್ಲಿ ಕಸದ ರಾಶಿ ಬಿದ್ದಿದೆ, ಬೆಳಿಗ್ಗೆ ಟಿಪ್ಪರ್ ಬಂದಿಲ್ಲ.',
      en: 'Garbage pile dumped on ITPL Main Rd corner, morning tipper did not arrive.',
      chipId: 'GARBAGE',
    },
    {
      kn: 'ಮಳೆನೀರು ಚರಂಡಿ ಕಟ್ಟಿಕೊಂಡು ಕಟ್ಟಡದ ತ್ಯಾಜ್ಯ ರಸ್ತೆಗೆ ಹರಿಯುತ್ತಿದೆ.',
      en: 'Stormwater drain blocked with C&D debris overflowing onto street.',
      chipId: 'DRAIN',
    },
    {
      kn: 'ಮತ್ತೆ ರಸ್ತೆ ಅಗೆತ ಮಾಡಿದ್ದಾರೆ, ಸಾರ್ವಜನಿಕರಿಗೆ ತೊಂದರೆಯಾಗಿದೆ.',
      en: 'Road dug up again without utility duct notice, causing traffic disruption.',
      chipId: 'ROAD_DIGGING',
    },
  ],
  WORKER: [
    {
      kn: 'ಸ್ಥಳದ ಕಸ ತೆರವುಗೊಳಿಸಲಾಗಿದೆ, ರಸ್ತೆ ಸ್ವಚ್ಛವಾಗಿದೆ ಮತ್ತು ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಲಾಗಿದೆ.',
      en: 'Curbside waste cleared, street swept clean and geotagged proof uploaded.',
      chipId: 'GARBAGE',
    },
    {
      kn: 'ಚರಂಡಿ ಪಕ್ಕದಲ್ಲಿ ಮಿಶ್ರ ಕಸ ಮತ್ತು ಕಟ್ಟಡ ತ್ಯಾಜ್ಯ ಕಂಡುಬಂದಿದೆ.',
      en: 'Mixed waste and C&D rubble detected alongside stormwater drain.',
      chipId: 'DRAIN',
    },
    {
      kn: 'ರಸ್ತೆ ಅಗೆತ ಸ್ಥಳದಲ್ಲಿ ಟಿಪ್ಪರ್ ಮಾರ್ಗ ಬದಲಾವಣೆ ಅಗತ್ಯವಿದೆ.',
      en: 'Tipper detour required due to active utility road trench.',
      chipId: 'ROAD_DIGGING',
    },
  ],
};

function detectChipFromSpeech(text) {
  const normalized = String(text || '').toLowerCase();
  if (/ಚರಂಡಿ|drain|sewer|gutter|water|ನೀರು|नाली/.test(normalized)) {
    return VOICE_ICON_CHIPS[1];
  }
  if (/ರಸ್ತೆ|ಅಗೆತ|dig|road|trench|cable|pipe|गड्ढा|सड़क/.test(normalized)) {
    return VOICE_ICON_CHIPS[2];
  }
  if (/ಕಸ|garbage|waste|trash|bin|dump|कचरा/.test(normalized)) {
    return VOICE_ICON_CHIPS[0];
  }
  return null;
}

/**
 * Speaks an audio confirmation using Web Speech Synthesis when supported by the browser.
 */
export function speakCivicConfirmation(message, lang = 'kn-IN') {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }
  try {
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(message);
    utterance.lang = lang;
    utterance.rate = 0.96;
    const voices = window.speechSynthesis.getVoices?.() || [];
    const matchedVoice =
      voices.find((v) => v.lang?.toLowerCase().startsWith(lang.toLowerCase())) ||
      voices.find((v) => v.lang?.toLowerCase().startsWith('en-in')) ||
      voices[0];
    if (matchedVoice) {
      utterance.voice = matchedVoice;
    }
    window.speechSynthesis.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

/**
 * Reusable Bilingual Kannada + English Voice-First civic reporting widget.
 */
export default function KannadaVoiceWidget({
  mode = 'CITIZEN',
  selectedCategory,
  activeChipId,
  transcript = '',
  onTranscriptChange,
  onChipSelect,
}) {
  const { langMode, setLangMode } = useCivic();
  const [voiceLang, setVoiceLang] = useState('kn-IN');
  const [isListening, setIsListening] = useState(false);
  const [statusNotice, setStatusNotice] = useState(null);
  const [simIndex, setSimIndex] = useState(0);
  const recognitionRef = useRef(null);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop?.();
      } catch {
        // Ignore speech cleanup errors
      }
    };
  }, []);

  const handleChipClick = (chip) => {
    onChipSelect?.(chip);
    speakCivicConfirmation(
      `${chip.knLabel} — ${chip.enLabel} selected.`,
      voiceLang,
    );
  };

  const handleVoiceLangSelect = (langObj) => {
    setVoiceLang(langObj.code);
    if (langObj.appLang) {
      setLangMode(langObj.appLang);
    }
  };

  const handleToggleMic = () => {
    if (isListening) {
      try {
        recognitionRef.current?.stop?.();
      } catch {
        // Ignore stop errors
      }
      setIsListening(false);
      return;
    }

    const SpeechRecognitionCtor =
      typeof window !== 'undefined'
        ? window.SpeechRecognition || window.webkitSpeechRecognition
        : null;

    if (!SpeechRecognitionCtor) {
      setStatusNotice(
        'Browser speech mic unavailable — use Simulate Voice button.',
      );
      return;
    }

    try {
      const recognition = new SpeechRecognitionCtor();
      recognition.lang = voiceLang;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      recognition.onstart = () => {
        setIsListening(true);
        setStatusNotice(`Listening (${voiceLang})...`);
      };

      recognition.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i += 1) {
          combined += event.results[i][0]?.transcript || '';
        }
        const trimmed = combined.trim();
        onTranscriptChange?.(trimmed);
        const matchedChip = detectChipFromSpeech(trimmed);
        if (matchedChip) {
          onChipSelect?.(matchedChip);
        }
      };

      recognition.onerror = (event) => {
        setIsListening(false);
        setStatusNotice(
          event.error === 'not-allowed'
            ? 'Mic blocked by browser — tap Simulate Voice.'
            : `Mic fallback (${event.error || 'idle'}) — tap Simulate Voice.`,
        );
      };

      recognition.onend = () => {
        setIsListening(false);
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setIsListening(false);
      setStatusNotice('Could not start SpeechRecognition — use Simulate button.');
    }
  };

  const handleSimulateVoice = () => {
    const samples =
      SIMULATED_SAMPLES_BY_MODE[mode] || SIMULATED_SAMPLES_BY_MODE.CITIZEN;
    const sample = samples[simIndex % samples.length];
    setSimIndex((prev) => prev + 1);
    const outText =
      langMode === 'EN' || voiceLang === 'en-IN'
        ? sample.en
        : langMode === 'KN'
          ? sample.kn
          : `${sample.kn} (${sample.en})`;
    onTranscriptChange?.(outText);
    const chip = VOICE_ICON_CHIPS.find((c) => c.id === sample.chipId);
    if (chip) {
      onChipSelect?.(chip);
    }
    setStatusNotice(`Simulated ${voiceLang} voice captured`);
    speakCivicConfirmation(outText, voiceLang === 'en-IN' ? 'en-IN' : 'kn-IN');
  };

  return (
    <div className="min-w-0 max-w-full space-y-2.5 rounded-xl border border-[#D2E3FC] bg-[#F8FAFF] p-3 text-xs">
      {/* Header + Language Toggle (ಕನ್ನಡ / EN / EN+ಕನ್ನಡ) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-1.5 font-medium text-[#1967D2]">
          <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
          <span className="leading-snug">{tr('voice_header', langMode)}</span>
        </div>

        <div
          className="inline-flex shrink-0 flex-wrap rounded-full border border-[#DADCE0] bg-white p-0.5"
          role="group"
          aria-label="Voice & UI language switcher"
        >
          <button
            type="button"
            onClick={() => setLangMode('BILINGUAL')}
            aria-pressed={langMode === 'BILINGUAL'}
            className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors ${
              langMode === 'BILINGUAL'
                ? 'bg-[#001D35] text-white'
                : 'text-[#5F6368] hover:text-[#202124]'
            }`}
          >
            EN+ಕ
          </button>
          {VOICE_LANGS.map((lang) => {
            const active = voiceLang === lang.code;
            return (
              <button
                key={lang.code}
                type="button"
                onClick={() => handleVoiceLangSelect(lang)}
                aria-pressed={active}
                className={`rounded-full px-2 py-0.5 text-[10px] font-medium transition-colors ${
                  active
                    ? 'bg-[#1A73E8] text-white'
                    : 'text-[#5F6368] hover:text-[#202124]'
                }`}
              >
                {lang.shortLabel}
              </button>
            );
          })}
        </div>
      </div>

      {/* Prominent Thumb-Friendly Mic Button + Stage Fallback (No truncation) */}
      <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
        <button
          type="button"
          onClick={handleToggleMic}
          className={`inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-center text-xs font-semibold leading-snug shadow-2xs transition-colors ${
            isListening
              ? 'bg-[#D93025] text-white'
              : 'bg-[#1A73E8] text-white hover:bg-[#1557B0]'
          }`}
        >
          {isListening ? (
            <MicOff className="h-4 w-4 animate-pulse shrink-0" aria-hidden="true" />
          ) : (
            <Mic className="h-4 w-4 shrink-0" aria-hidden="true" />
          )}
          <span>
            {isListening
              ? tr('voice_stopBtn', langMode)
              : tr('voice_speakBtn', langMode)}
          </span>
        </button>

        <button
          type="button"
          onClick={handleSimulateVoice}
          className="inline-flex min-h-[46px] items-center justify-center gap-1.5 rounded-xl border border-[#DADCE0] bg-white px-3 py-2 text-center text-xs font-medium leading-snug text-[#202124] hover:bg-[#F8F9FA]"
        >
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-[#1A73E8]" aria-hidden="true" />
          <span>{tr('voice_simulateBtn', langMode)}</span>
        </button>
      </div>

      {/* Live Transcribed Text Output */}
      <div className="rounded-xl border border-[#E8EAED] bg-white px-3 py-2">
        <div className="mb-0.5 flex items-center justify-between text-[10px] text-[#5F6368]">
          <span>
            {tr('voice_liveTranscript', langMode)} ({voiceLang})
          </span>
          {transcript && (
            <button
              type="button"
              onClick={() => onTranscriptChange?.('')}
              className="font-medium text-[#1967D2] hover:underline"
            >
              Clear
            </button>
          )}
        </div>
        <div className="min-h-[32px] text-xs leading-relaxed text-[#202124]">
          {transcript || (
            <span className="text-[#70757A]">
              {tr('voice_placeholder', langMode)}
            </span>
          )}
        </div>
        {statusNotice && (
          <div className="mt-1 text-[10px] font-medium text-[#1967D2]">
            {statusNotice}
          </div>
        )}
      </div>

      {/* 3 Oversized Icon Chips (English + Kannada always clear) */}
      <div className="grid grid-cols-3 gap-1.5">
        {VOICE_ICON_CHIPS.map((chip) => {
          const Icon = chip.icon;
          const isSelected = activeChipId
            ? activeChipId === chip.id
            : selectedCategory === chip.category;
          return (
            <button
              key={chip.id}
              type="button"
              onClick={() => handleChipClick(chip)}
              aria-pressed={isSelected}
              className={`flex min-h-[64px] flex-col items-center justify-center gap-1 rounded-xl border p-2 text-center transition-colors ${
                isSelected
                  ? `${chip.activeClass} font-semibold shadow-2xs`
                  : 'border-[#DADCE0] bg-white text-[#202124] hover:bg-[#F8F9FA]'
              }`}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {langMode !== 'EN' && (
                <span className="text-[11px] leading-tight font-semibold">
                  {chip.knLabel}
                </span>
              )}
              {langMode !== 'KN' && (
                <span
                  className={`leading-tight ${
                    langMode === 'EN'
                      ? 'text-[11px] font-semibold'
                      : 'text-[10px] text-[#5F6368]'
                  }`}
                >
                  {chip.enLabel}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
