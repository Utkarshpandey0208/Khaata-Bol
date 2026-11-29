import React, { useEffect, useRef, useState } from 'react';
import { AudioLines, Keyboard, Loader2, Mic, MicOff, RotateCcw, Send, Square } from 'lucide-react';
import { SAMPLE_PHRASES } from '../data/seedData';
import { LedgerEntry } from '../types/ledger';
import { formatINR } from '../utils/formatters';

export type VoiceCaptureState = 'idle' | 'listening' | 'processing' | 'fallback';

interface VoiceDockProps {
  voiceState: VoiceCaptureState;
  speechSupported: boolean;
  micError: string | null;
  finalTranscript: string;
  interimTranscript: string;
  manualInputOpen: boolean;
  noisyMarketMode: boolean;
  lastSavedEntry: LedgerEntry | null;
  lastSavedAuto?: boolean;
  onStartListening: () => void;
  onStopListening: () => void;
  onSelectSamplePhrase: (text: string) => void;
  onSubmitManualText: (text: string) => void;
  onToggleNoisyMarket: () => void;
  onUndoLast: () => void;
  onDismissUndo: () => void;
  onDismissMicError?: () => void;
  onToggleManualInput: () => void;
}

export const VoiceDock: React.FC<VoiceDockProps> = ({
  voiceState,
  speechSupported,
  micError,
  finalTranscript,
  interimTranscript,
  manualInputOpen,
  noisyMarketMode,
  lastSavedEntry,
  lastSavedAuto = false,
  onStartListening,
  onStopListening,
  onSelectSamplePhrase,
  onSubmitManualText,
  onToggleNoisyMarket,
  onUndoLast,
  onDismissUndo,
  onDismissMicError,
  onToggleManualInput,
}) => {
  const [dockText, setDockText] = useState('');
  const manualInputRef = useRef<HTMLInputElement | null>(null);
  const pressStartRef = useRef<number | null>(null);
  const holdTriggeredRef = useRef(false);
  const startedOnThisPressRef = useRef(false);

  const isListening = voiceState === 'listening';
  const isProcessing = voiceState === 'processing';
  const isFallback = voiceState === 'fallback';

  // Automatically focus manual text input when fallback/manual drawer opens or a speech error triggers fallback
  useEffect(() => {
    if ((manualInputOpen || isFallback || Boolean(micError)) && !isListening && !isProcessing) {
      const timer = window.setTimeout(() => {
        manualInputRef.current?.focus();
      }, 40);
      return () => window.clearTimeout(timer);
    }
  }, [manualInputOpen, isFallback, micError, isListening, isProcessing]);

  const handlePointerDown = () => {
    if (!speechSupported || isProcessing) return;
    if (!isListening) {
      pressStartRef.current = Date.now();
      holdTriggeredRef.current = false;
      startedOnThisPressRef.current = true;
      onStartListening();
    } else {
      startedOnThisPressRef.current = false;
    }
  };

  const handlePointerUp = () => {
    if (!speechSupported || !pressStartRef.current) return;
    const heldMs = Date.now() - pressStartRef.current;
    pressStartRef.current = null;
    if (heldMs > 320 && isListening) {
      holdTriggeredRef.current = true;
      startedOnThisPressRef.current = false;
      onStopListening();
    }
  };

  const handleClickMic = () => {
    if (holdTriggeredRef.current) {
      holdTriggeredRef.current = false;
      return;
    }
    if (startedOnThisPressRef.current) {
      startedOnThisPressRef.current = false;
      return;
    }
    if (isProcessing) return;
    if (!speechSupported) {
      onToggleManualInput();
      window.setTimeout(() => manualInputRef.current?.focus(), 40);
      return;
    }
    if (isListening) {
      onStopListening();
    } else {
      onStartListening();
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!dockText.trim()) return;
    onSubmitManualText(dockText.trim());
    setDockText('');
  };

  return (
    <div className="fixed bottom-0 inset-x-0 z-40 pointer-events-none">
      <div className="max-w-[430px] mx-auto px-3.5 pb-3 pt-2 space-y-2 pointer-events-auto">
        {lastSavedEntry && (
          <div className="animate-entry-in bg-[#0F172A] dark:bg-[#1E2530] text-white rounded-full px-4 py-2 shadow-lg flex items-center justify-between gap-2 border border-slate-800 dark:border-[#303846]">
            <div className="flex items-center gap-2 min-w-0">
              <span className="w-2 h-2 rounded-full bg-[#34D399] shrink-0" />
              <span className="text-xs font-medium text-slate-100 truncate tabular-nums">
                {lastSavedAuto ? 'Auto-saved' : 'Saved'} {lastSavedEntry.customerName} ·{' '}
                {formatINR(lastSavedEntry.amount)}
              </span>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <button
                type="button"
                onClick={onUndoLast}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#FBBF24] hover:bg-amber-300 text-[#0F172A] text-[11px] font-bold cursor-pointer active:scale-95 transition-transform"
              >
                <RotateCcw className="w-3 h-3" />
                <span>Undo last</span>
              </button>
              <button
                type="button"
                onClick={onDismissUndo}
                aria-label="Dismiss undo notice"
                className="px-1.5 py-1 text-[11px] text-slate-400 hover:text-white cursor-pointer"
              >
                ✕
              </button>
            </div>
          </div>
        )}

        {(isListening || isProcessing) && (
          <div className="bg-[#0F172A]/95 dark:bg-[#161B22]/95 backdrop-blur-md text-white rounded-[20px] px-4 py-3 shadow-xl border border-teal-500/40">
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <div className="flex items-center gap-2 text-[11px] font-semibold uppercase tracking-wider text-teal-300">
                {isListening ? (
                  <>
                    <span className="flex items-end gap-0.5 h-3.5" aria-hidden="true">
                      <span className="w-0.5 h-3.5 bg-teal-400 rounded-full animate-audio-bar-1 origin-bottom" />
                      <span className="w-0.5 h-3.5 bg-[#34D399] rounded-full animate-audio-bar-2 origin-bottom" />
                      <span className="w-0.5 h-3.5 bg-teal-400 rounded-full animate-audio-bar-3 origin-bottom" />
                      <span className="w-0.5 h-3.5 bg-[#34D399] rounded-full animate-audio-bar-4 origin-bottom" />
                    </span>
                    <span>Listening...</span>
                  </>
                ) : (
                  <>
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-300" />
                    <span>Parsing speech...</span>
                  </>
                )}
              </div>
              <span className="text-[10px] text-slate-400">Hinglish · EN</span>
            </div>

            <div className="text-sm font-medium min-h-[1.25rem]">
              {finalTranscript || interimTranscript ? (
                <span>
                  <span className="text-white">{finalTranscript}</span>
                  {finalTranscript && interimTranscript ? ' ' : ''}
                  <span className="text-teal-200 italic">{interimTranscript}</span>
                </span>
              ) : (
                <span className="text-slate-400 text-xs">
                  Speak: &ldquo;Ramesh ne aaj 2,000 cash diya, 5,500 baaki hai&rdquo;
                </span>
              )}
            </div>
          </div>
        )}

        {(manualInputOpen || isFallback) && !isListening && !isProcessing && (
          <div className="bg-white/95 dark:bg-[#161B22]/95 backdrop-blur-md rounded-[20px] border border-[#E5E7EB] dark:border-[#262C36] p-2.5 shadow-lg space-y-1.5">
            {micError && (
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-[#B45309] dark:text-[#FBBF24] px-1 leading-snug">
                <span>{micError}</span>
                {onDismissMicError && (
                  <button
                    type="button"
                    onClick={onDismissMicError}
                    aria-label="Dismiss mic notice"
                    className="text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 px-1 cursor-pointer shrink-0"
                  >
                    ✕
                  </button>
                )}
              </div>
            )}
            <form onSubmit={handleManualSubmit} className="flex gap-1.5">
              <input
                ref={manualInputRef}
                type="text"
                value={dockText}
                onChange={(e) => setDockText(e.target.value)}
                placeholder='Type Hinglish e.g. "Kavita se 1,500 UPI aaya"'
                className="flex-1 text-sm bg-[#F6F7F9] dark:bg-[#0E1116] border border-[#E5E7EB] dark:border-[#262C36] text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#475569]/70 dark:placeholder:text-slate-500 rounded-xl px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
              />
              <button
                type="submit"
                disabled={!dockText.trim()}
                className="inline-flex items-center gap-1 px-3.5 py-2 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-bold disabled:opacity-35 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Parse</span>
              </button>
            </form>
          </div>
        )}

        {/* Frosted-Glass Floating Dock */}
        <div className="bg-white/90 dark:bg-[#161B22]/92 backdrop-blur-xl border border-[#E5E7EB] dark:border-[#262C36] rounded-[24px] p-2.5 shadow-[0_10px_34px_rgba(15,23,42,0.12)] dark:shadow-[0_10px_34px_rgba(0,0,0,0.5)] space-y-2.5">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar px-0.5">
            {SAMPLE_PHRASES.map((phrase) => (
              <button
                key={phrase.id}
                type="button"
                onClick={() => onSelectSamplePhrase(phrase.text)}
                title={phrase.text}
                className="shrink-0 text-[11px] font-medium px-2.5 py-1 rounded-full bg-[#F6F7F9] dark:bg-[#222832] hover:bg-slate-200/75 dark:hover:bg-[#2C3340] text-[#0F172A] dark:text-[#F1F5F9] border border-[#E5E7EB] dark:border-[#2C3340] transition-all cursor-pointer active:scale-[0.97]"
              >
                {phrase.label}
              </button>
            ))}
            <button
              type="button"
              onClick={onToggleNoisyMarket}
              title="Simulate noisy background audio on the next input"
              className={`shrink-0 inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full border transition-all cursor-pointer active:scale-[0.97] ${
                noisyMarketMode
                  ? 'bg-amber-100 dark:bg-amber-500/20 text-[#B45309] dark:text-[#FBBF24] border-amber-300 dark:border-amber-500/40'
                  : 'bg-[#F6F7F9] dark:bg-[#222832] text-[#475569] dark:text-slate-400 border-[#E5E7EB] dark:border-[#2C3340] hover:text-[#0F172A] dark:hover:text-white'
              }`}
            >
              <AudioLines className="w-3 h-3" />
              <span>{noisyMarketMode ? 'Noisy Market: ON' : 'Noisy Market'}</span>
            </button>
          </div>

          <div className="flex items-center justify-between gap-2 px-1">
            <div className="w-11 flex items-center justify-start">
              {isListening ? (
                <span className="flex items-end gap-0.5 h-4 pl-1" aria-hidden="true">
                  <span className="w-0.5 h-4 bg-[#0D9488] dark:bg-teal-400 rounded-full animate-audio-bar-1 origin-bottom" />
                  <span className="w-0.5 h-4 bg-[#34D399] rounded-full animate-audio-bar-2 origin-bottom" />
                  <span className="w-0.5 h-4 bg-[#0D9488] dark:bg-teal-400 rounded-full animate-audio-bar-3 origin-bottom" />
                </span>
              ) : (
                <span className="text-[10px] font-semibold text-[#475569] dark:text-slate-400 pl-1">
                  {isFallback ? 'Manual' : 'Voice'}
                </span>
              )}
            </div>

            <button
              type="button"
              onPointerDown={handlePointerDown}
              onPointerUp={handlePointerUp}
              onPointerLeave={handlePointerUp}
              onClick={handleClickMic}
              disabled={isProcessing}
              aria-label={isListening ? 'Stop listening' : 'Tap or hold to speak'}
              className={`relative flex items-center justify-center gap-2.5 h-12 px-7 rounded-full font-bold text-sm transition-all cursor-pointer select-none active:scale-[0.97] ${
                isListening
                  ? 'bg-rose-600 hover:bg-rose-700 text-white shadow-[0_0_24px_rgba(225,29,72,0.45)]'
                  : isProcessing
                    ? 'bg-[#0D9488] text-white cursor-wait opacity-90'
                    : 'bg-[#0D9488] hover:bg-teal-700 text-white shadow-[0_6px_20px_rgba(13,148,136,0.30)]'
              }`}
            >
              {isListening && (
                <span className="absolute inset-0 rounded-full border-2 border-rose-400 animate-pulse-ring pointer-events-none" />
              )}
              {isListening ? (
                <>
                  <Square className="w-4 h-4 fill-current shrink-0" />
                  <span>Listening · Tap to Stop</span>
                </>
              ) : isProcessing ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin shrink-0" />
                  <span>Parsing...</span>
                </>
              ) : isFallback || !speechSupported ? (
                <>
                  <MicOff className="w-4 h-4 shrink-0" />
                  <span>Speak / Type</span>
                </>
              ) : (
                <>
                  <Mic className="w-4 h-4 shrink-0" />
                  <span>Tap to Speak</span>
                </>
              )}
            </button>

            <div className="w-11 flex items-center justify-end">
              <button
                type="button"
                onClick={onToggleManualInput}
                title="Toggle manual keyboard input"
                aria-label="Toggle manual keyboard input"
                className={`w-10 h-10 rounded-full flex items-center justify-center border transition-colors cursor-pointer active:scale-95 ${
                  manualInputOpen
                    ? 'bg-[#0D9488] text-white border-[#0D9488]'
                    : 'bg-[#F6F7F9] dark:bg-[#222832] hover:bg-slate-200/75 dark:hover:bg-[#2C3340] text-[#475569] dark:text-slate-300 border-[#E5E7EB] dark:border-[#2C3340]'
                }`}
              >
                <Keyboard className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
