export interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  maxAlternatives: number;
  onresult: ((event: SpeechRecognitionEventLike) => void) | null;
  onerror: ((event: SpeechRecognitionErrorEventLike) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
  abort: () => void;
}

export interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: ArrayLike<{
    isFinal: boolean;
    0: {
      transcript: string;
      confidence: number;
    };
  }>;
}

export interface SpeechRecognitionErrorEventLike {
  error: string;
  message?: string;
}

type SpeechRecognitionConstructor = new () => SpeechRecognitionLike;

export type SpeechErrorKind =
  | 'unsupported'
  | 'permission-denied'
  | 'network'
  | 'audio-capture'
  | 'no-speech'
  | 'aborted'
  | 'unknown';

export function getSpeechRecognitionConstructor(): SpeechRecognitionConstructor | null {
  if (typeof window === 'undefined') return null;
  const win = window as unknown as {
    SpeechRecognition?: SpeechRecognitionConstructor;
    webkitSpeechRecognition?: SpeechRecognitionConstructor;
  };
  return win.SpeechRecognition ?? win.webkitSpeechRecognition ?? null;
}

export function isSpeechRecognitionSupported(): boolean {
  return getSpeechRecognitionConstructor() !== null;
}

export function isSpeechSynthesisSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    'speechSynthesis' in window &&
    typeof SpeechSynthesisUtterance !== 'undefined'
  );
}

export function classifySpeechError(errorCode: string): {
  kind: SpeechErrorKind;
  userMessage: string;
  requiresFallback: boolean;
} {
  switch (errorCode) {
    case 'not-allowed':
    case 'service-not-allowed':
      return {
        kind: 'permission-denied',
        userMessage:
          'Mic permission blocked in this browser/webview. Open in Chrome/Edge or type / tap a prompt below.',
        requiresFallback: true,
      };
    case 'network':
      return {
        kind: 'network',
        userMessage:
          'Web Speech service unreachable here. Open in Chrome/Edge for live mic, or use Manual Input / quick prompts below.',
        requiresFallback: true,
      };
    case 'audio-capture':
      return {
        kind: 'audio-capture',
        userMessage:
          'No microphone detected or mic is busy. Check mic access or type manually below.',
        requiresFallback: true,
      };
    case 'no-speech':
      return {
        kind: 'no-speech',
        userMessage: 'Koi awaaz nahi suni — mic ke paas bolein ya neeche manual type karein.',
        requiresFallback: false,
      };
    case 'aborted':
      return {
        kind: 'aborted',
        userMessage: '',
        requiresFallback: false,
      };
    default:
      return {
        kind: 'unknown',
        userMessage: `Mic unavailable (${errorCode || 'error'}) — switched to Manual Mode.`,
        requiresFallback: true,
      };
  }
}

export interface VoiceSessionCallbacks {
  onInterim: (finalPart: string, interimPart: string, confidence: number | null) => void;
  onComplete: (capturedText: string, confidence: number | null) => void;
  onError: (kind: SpeechErrorKind, message: string, requiresFallback: boolean, partialText: string) => void;
}

const MAX_LISTEN_MS = 12000;
const SILENCE_WATCHDOG_MS = 6000;

/**
 * Hardened Web Speech controller managing locale fallback ('en-IN' -> 'hi-IN' -> default),
 * automatic silence/timeout guards, and collision-free abort/stop before TTS playback.
 */
export class VoiceRecognitionController {
  private recognition: SpeechRecognitionLike | null = null;
  private maxTimer: number | null = null;
  private silenceTimer: number | null = null;
  private transcript = '';
  private confidence: number | null = null;
  private errorHandled = false;
  private active = false;

  isActive(): boolean {
    return this.active;
  }

  private clearTimers(): void {
    if (this.maxTimer !== null) {
      window.clearTimeout(this.maxTimer);
      this.maxTimer = null;
    }
    if (this.silenceTimer !== null) {
      window.clearTimeout(this.silenceTimer);
      this.silenceTimer = null;
    }
  }

  start(callbacks: VoiceSessionCallbacks, localeIndex = 0): boolean {
    const Ctor = getSpeechRecognitionConstructor();
    if (!Ctor) {
      callbacks.onError(
        'unsupported',
        'Browser SpeechRecognition unsupported — Fallback / Manual Mode active.',
        true,
        '',
      );
      return false;
    }

    this.abort();
    stopSpeaking();

    const locales: Array<string | undefined> = ['en-IN', 'hi-IN', undefined];
    const targetLocale = locales[Math.min(localeIndex, locales.length - 1)];

    this.transcript = '';
    this.confidence = null;
    this.errorHandled = false;

    try {
      const recognition = new Ctor();
      if (targetLocale) {
        recognition.lang = targetLocale;
      }
      recognition.interimResults = true;
      recognition.continuous = false;
      recognition.maxAlternatives = 1;

      const resetSilenceWatchdog = () => {
        if (this.silenceTimer !== null) {
          window.clearTimeout(this.silenceTimer);
        }
        this.silenceTimer = window.setTimeout(() => {
          this.stop();
        }, SILENCE_WATCHDOG_MS);
      };

      this.maxTimer = window.setTimeout(() => {
        this.stop();
      }, MAX_LISTEN_MS);
      resetSilenceWatchdog();

      recognition.onresult = (event) => {
        resetSilenceWatchdog();
        let finalPart = '';
        let interimPart = '';
        let latestConf: number | null = null;

        for (let i = 0; i < event.results.length; i++) {
          const res = event.results[i];
          const text = res[0]?.transcript ?? '';
          if (res.isFinal) {
            finalPart += text + ' ';
            if (typeof res[0]?.confidence === 'number') {
              latestConf = res[0].confidence;
            }
          } else {
            interimPart += text + ' ';
          }
        }

        const cleanFinal = finalPart.trim();
        const cleanInterim = interimPart.trim();
        this.transcript = [cleanFinal, cleanInterim].filter(Boolean).join(' ').trim();
        if (latestConf !== null) {
          this.confidence = latestConf;
        }
        callbacks.onInterim(cleanFinal, cleanInterim, this.confidence);
      };

      recognition.onerror = (event) => {
        // Fallback to next locale if language-not-supported
        if (event.error === 'language-not-supported' && localeIndex < locales.length - 1) {
          this.clearTimers();
          this.active = false;
          this.start(callbacks, localeIndex + 1);
          return;
        }

        this.errorHandled = true;
        this.active = false;
        this.clearTimers();

        const classified = classifySpeechError(event.error);
        const partial = this.transcript;
        this.transcript = '';
        callbacks.onError(
          classified.kind,
          classified.userMessage,
          classified.requiresFallback,
          partial,
        );
      };

      recognition.onend = () => {
        this.clearTimers();
        this.active = false;
        if (this.errorHandled) {
          this.errorHandled = false;
          return;
        }
        const captured = this.transcript.trim();
        const conf = this.confidence;
        this.transcript = '';
        callbacks.onComplete(captured, conf);
      };

      this.recognition = recognition;
      this.active = true;
      recognition.start();
      return true;
    } catch {
      this.clearTimers();
      this.active = false;
      callbacks.onError(
        'unknown',
        'Could not start microphone — switched to Fallback / Manual Mode.',
        true,
        '',
      );
      return false;
    }
  }

  stop(): void {
    this.clearTimers();
    if (!this.recognition) return;
    try {
      this.recognition.stop();
    } catch {
      this.active = false;
    }
  }

  abort(): void {
    this.clearTimers();
    this.active = false;
    if (!this.recognition) return;
    try {
      this.errorHandled = true;
      this.recognition.abort();
    } catch {
      // Safe no-op
    } finally {
      this.recognition = null;
      this.transcript = '';
    }
  }
}

const HINGLISH_MARKERS =
  /\b(ne|ko|ka|ke|ki|se|aaj|kal|diya|diye|liya|liye|udhaar|udhar|baaki|baki|jama|vasool|vasooli|hazaar|hazar|sau|hisaab|hisab|khata|kitna|kitne|aaya|aaye|bheja|mila|mile|rakhna|rakha|rupaye|hai|hain|yaad|pichhla|pichla)\b/i;

export function detectUtteranceLanguage(text: string): 'hinglish' | 'en' {
  return HINGLISH_MARKERS.test(text) ? 'hinglish' : 'en';
}

export function buildConfirmationSpeech(params: {
  rawTranscript: string;
  customerName: string;
  entryType: 'credit_given' | 'payment_received';
  amount: number;
  paymentMode: 'cash' | 'upi' | 'unspecified';
  remainingBalance: number;
}): { text: string; lang: 'en-IN' | 'hi-IN' } {
  const userLang = detectUtteranceLanguage(params.rawTranscript);
  const modeLabel =
    params.paymentMode === 'cash'
      ? 'cash'
      : params.paymentMode === 'upi'
        ? 'UPI'
        : '';

  if (userLang === 'en') {
    const action =
      params.entryType === 'payment_received'
        ? `${modeLabel ? modeLabel + ' ' : ''}payment received from ${params.customerName}`
        : `credit given to ${params.customerName}`;
    const due =
      params.remainingBalance > 0
        ? `Remaining balance is ${params.remainingBalance} rupees.`
        : 'Balance is now settled.';
    return {
      text: `Saved ${params.amount} rupees ${action}. ${due}`,
      lang: 'en-IN',
    };
  }

  const actionPhrase =
    params.entryType === 'payment_received'
      ? `${modeLabel ? modeLabel + ' ' : ''}jama ho gaya`
      : 'udhaar likh diya';
  const balancePhrase =
    params.remainingBalance > 0
      ? `Ab ${params.remainingBalance} rupaye baaki hain.`
      : 'Hisaab clear ho gaya.';
  return {
    text: `${params.customerName} ke ${params.amount} rupaye ${actionPhrase}. ${balancePhrase}`,
    lang: 'en-IN',
  };
}

let ttsTimeoutHandle: number | null = null;

export function speakReadback(
  text: string,
  enabled = true,
  preferredLang: 'en-IN' | 'hi-IN' = 'en-IN',
  beforeSpeak?: () => void,
): boolean {
  if (!enabled || !text.trim() || !isSpeechSynthesisSupported()) {
    return false;
  }
  try {
    beforeSpeak?.();
    const synth = window.speechSynthesis;
    if (typeof synth.cancel === 'function') {
      synth.cancel();
    }
    if (typeof synth.speak !== 'function') {
      return false;
    }

    if (ttsTimeoutHandle !== null) {
      window.clearTimeout(ttsTimeoutHandle);
      ttsTimeoutHandle = null;
    }

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.lang = preferredLang;
    utterance.rate = 1.0;
    utterance.pitch = 1.0;

    const cleanup = () => {
      if (ttsTimeoutHandle !== null) {
        window.clearTimeout(ttsTimeoutHandle);
        ttsTimeoutHandle = null;
      }
    };

    utterance.onend = cleanup;
    utterance.onerror = cleanup;

    const voices = typeof synth.getVoices === 'function' ? synth.getVoices() : [];
    const preferred =
      voices.find((v) => v.lang.toLowerCase() === preferredLang.toLowerCase()) ??
      voices.find((v) => v.lang.toLowerCase() === 'en-in') ??
      voices.find((v) => v.lang.toLowerCase() === 'hi-in') ??
      voices.find((v) => v.lang.toLowerCase().startsWith('en'));
    if (preferred) {
      utterance.voice = preferred;
    }

    // Safety guard so hung browser TTS engines clear cleanly
    ttsTimeoutHandle = window.setTimeout(() => {
      try {
        synth.cancel?.();
      } catch {
        // Safe no-op
      }
      ttsTimeoutHandle = null;
    }, 8500);

    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

export function stopSpeaking(): void {
  if (ttsTimeoutHandle !== null) {
    window.clearTimeout(ttsTimeoutHandle);
    ttsTimeoutHandle = null;
  }
  if (!isSpeechSynthesisSupported()) return;
  try {
    if (typeof window.speechSynthesis.cancel === 'function') {
      window.speechSynthesis.cancel();
    }
  } catch {
    // Safe no-op
  }
}
