import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  Bot,
  Check,
  Copy,
  Loader2,
  MapPin,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { useCivicStore } from '../context/CivicStoreContext';
import { askCivicCopilot, buildLiveMapContext } from '../utils/civicCopilot';
import { copyTextToClipboard } from '../utils/whatsappShare';

const QUICK_PROMPTS = [
  'Analyze live map hotspots',
  'How did other cities solve our top map issue?',
  'Draft BBMP work order for worst cluster',
];

export default function CivicAICopilot({ isOpen, onClose }) {
  const {
    reports,
    infrastructurePins,
    wards,
    langMode,
  } = useCivicStore();

  const liveContext = useMemo(
    () =>
      buildLiveMapContext({
        reports,
        infrastructurePins,
        wards,
      }),
    [reports, infrastructurePins, wards],
  );

  const [messages, setMessages] = useState([]);
  const [inputValue, setInputValue] = useState('');
  const [isThinking, setIsThinking] = useState(false);
  const [copiedId, setCopiedId] = useState(null);
  const threadRef = useRef(null);

  useEffect(() => {
    if (threadRef.current) {
      threadRef.current.scrollTop = threadRef.current.scrollHeight;
    }
  }, [messages, isThinking]);

  useEffect(() => {
    if (!isOpen) return undefined;
    const onKeyDown = (e) => {
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const sendPrompt = async (promptText) => {
    const trimmed = String(promptText || '').trim();
    if (!trimmed || isThinking) return;

    const userMsg = {
      id: `user-${Date.now()}`,
      role: 'user',
      text: trimmed,
    };
    setMessages((prev) => [...prev, userMsg]);
    setInputValue('');
    setIsThinking(true);

    try {
      const reply = await askCivicCopilot({
        question: trimmed,
        liveContext,
        langMode,
      });
      setMessages((prev) => [
        ...prev,
        {
          id: `bot-${Date.now()}`,
          role: 'assistant',
          text: reply.text,
          source: reply.source,
        },
      ]);
    } finally {
      setIsThinking(false);
    }
  };

  const handleCopy = async (id, text) => {
    const copied = await copyTextToClipboard(text);
    if (copied) {
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    }
  };

  const worstWard = liveContext.wardBreakdown[0];

  return createPortal(
    <div
      className="fixed inset-0 z-[75] flex justify-end bg-black/40 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
      aria-labelledby="civic-ai-copilot-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div className="flex min-h-[100dvh] h-[100dvh] w-full max-w-md flex-col border-l border-[#DADCE0] bg-white text-[#202124] shadow-[-12px_0_36px_rgba(0,0,0,0.2)]">
        {/* Header */}
        <div className="flex items-center justify-between gap-2 border-b border-[#E8EAED] px-4 py-3">
          <div className="flex min-w-0 items-center gap-2.5">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1A73E8] text-white">
              <Bot className="h-4.5 w-4.5" aria-hidden="true" />
            </div>
            <div className="min-w-0">
              <h2
                id="civic-ai-copilot-title"
                className="truncate text-sm font-semibold text-[#202124]"
              >
                Civic AI Analyst
              </h2>
              <div className="font-mono-data truncate text-[10px] text-[#188038]">
                LIVE SYNC · {liveContext.openCount} OPEN ·{' '}
                {liveContext.spatialClusters.length} CLUSTERS
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Civic AI Analyst"
            className="rounded-full p-1.5 text-[#5F6368] hover:bg-[#F1F3F4]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Live Telemetry Bar */}
        <div className="flex flex-wrap items-center gap-1.5 border-b border-[#E8EAED] bg-[#F8F9FA] px-4 py-2 text-[11px]">
          <span className="font-mono-data inline-flex items-center gap-1 rounded-full bg-[#E8F0FE] px-2.5 py-0.5 font-semibold text-[#1967D2]">
            <MapPin className="h-3 w-3" aria-hidden="true" />
            {liveContext.totalCount} Live Pins
          </span>
          {worstWard && (
            <span className="font-mono-data rounded-full bg-[#FCE8E6] px-2.5 py-0.5 font-semibold text-[#C5221F]">
              Top Ward: {worstWard.ward} ({worstWard.open} open)
            </span>
          )}
        </div>

        {/* Messages Thread */}
        <div
          ref={threadRef}
          className="flex-1 space-y-3 overflow-y-auto px-4 py-3"
        >
          <div className="flex justify-start">
            <div className="max-w-[90%] rounded-2xl border border-[#E8EAED] bg-[#F8F9FA] px-3.5 py-2.5 text-xs leading-relaxed text-[#202124]">
              Connected to live Bengaluru map ({liveContext.openCount} open pins,{' '}
              {liveContext.resolvedCount} resolved,{' '}
              {liveContext.spatialClusters.length} active spatial clusters). Ask
              any question or tap a quick prompt below.
            </div>
          </div>
          {messages.map((m) => {
            const isUser = m.role === 'user';
            return (
              <div
                key={m.id}
                className={`flex ${isUser ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    isUser
                      ? 'bg-[#1A73E8] text-white'
                      : 'border border-[#E8EAED] bg-[#F8F9FA] text-[#202124]'
                  }`}
                >
                  <div>{m.text}</div>
                  {!isUser && m.id !== 'welcome' && (
                    <div className="mt-2 flex items-center justify-end border-t border-black/[0.06] pt-1.5">
                      <button
                        type="button"
                        onClick={() => handleCopy(m.id, m.text)}
                        className="inline-flex items-center gap-1 text-[10px] font-medium text-[#1967D2] hover:underline"
                      >
                        {copiedId === m.id ? (
                          <>
                            <Check className="h-3 w-3 text-[#188038]" />
                            <span className="text-[#188038]">Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="h-3 w-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              </div>
            );
          })}
          {isThinking && (
            <div className="flex justify-start">
              <div className="inline-flex items-center gap-2 rounded-2xl border border-[#E8EAED] bg-[#F8F9FA] px-3.5 py-2 text-xs text-[#5F6368]">
                <Loader2 className="h-3.5 w-3.5 animate-spin text-[#1A73E8]" />
                <span>Analyzing live Bengaluru telemetry...</span>
              </div>
            </div>
          )}
        </div>

        {/* 3 One-Click Quick-Prompt Chips */}
        <div className="border-t border-[#E8EAED] bg-[#F8F9FA] px-3 py-2">
          <div className="mb-1.5 flex items-center gap-1 text-[10px] font-semibold text-[#5F6368]">
            <Sparkles className="h-3 w-3 text-[#1A73E8]" aria-hidden="true" />
            <span>Quick Analysis Prompts</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((chip) => (
              <button
                key={chip}
                type="button"
                disabled={isThinking}
                onClick={() => sendPrompt(chip)}
                className="rounded-full border border-[#D2E3FC] bg-white px-2.5 py-1 text-left text-[11px] font-medium text-[#1967D2] transition-colors hover:bg-[#E8F0FE] disabled:opacity-60"
              >
                {chip}
              </button>
            ))}
          </div>
        </div>

        {/* Input Form */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            sendPrompt(inputValue);
          }}
          className="flex items-center gap-2 border-t border-[#E8EAED] bg-white px-3 py-2.5"
        >
          <label htmlFor="civic-copilot-input" className="sr-only">
            Ask Civic AI Analyst about live map issues
          </label>
          <input
            id="civic-copilot-input"
            type="text"
            value={inputValue}
            onChange={(e) => setInputValue(e.target.value)}
            placeholder="Ask about hotspots, wards, or global playbooks..."
            className="min-w-0 flex-1 rounded-full border border-[#DADCE0] bg-[#F8F9FA] px-3.5 py-2 text-xs text-[#202124] placeholder:text-[#70757A] focus:border-[#1A73E8] focus:bg-white focus:outline-none"
          />
          <button
            type="submit"
            disabled={!inputValue.trim() || isThinking}
            aria-label="Send message to Civic AI Analyst"
            className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#1A73E8] text-white shadow-xs hover:bg-[#1557B0] disabled:bg-[#DADCE0]"
          >
            <Send className="h-4 w-4" aria-hidden="true" />
          </button>
        </form>
      </div>
    </div>,
    document.body,
  );
}
