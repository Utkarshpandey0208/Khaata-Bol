import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Moon,
  RotateCcw,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ConfirmationCard } from './components/ConfirmationCard';
import { CustomerDetailModal } from './components/CustomerDetailModal';
import { CustomersList } from './components/CustomersList';
import { EntryDetailSheet } from './components/EntryDetailSheet';
import { QueryBanner } from './components/QueryBanner';
import { RecentEntriesFeed } from './components/RecentEntriesFeed';
import { ReminderSheet } from './components/ReminderSheet';
import { VoiceCaptureState, VoiceDock } from './components/VoiceDock';
import {
  Customer,
  EntryType,
  LedgerEntry,
  LedgerState,
  ParsedUtterance,
  PaymentMode,
  ReminderPayload,
} from './types/ledger';
import { formatINR, isToday, sanitizeAmount } from './utils/formatters';
import {
  buildCustomerReminder,
  parseConfirmationVoiceReply,
  parseHinglishUtterance,
  shouldAutoSaveTransaction,
  simulateNoisyTranscript,
} from './utils/intentParser';
import {
  buildConfirmationSpeech,
  detectUtteranceLanguage,
  isSpeechRecognitionSupported,
  speakReadback,
  stopSpeaking,
  VoiceRecognitionController,
} from './utils/speechEngine';
import {
  loadLedgerState,
  loadThemePreference,
  resetLedgerState,
  saveLedgerState,
  saveThemePreference,
} from './utils/storage';

interface UndoSnapshot {
  entry: LedgerEntry;
  previousState: LedgerState;
  autoSaved: boolean;
}

export function App() {
  const [ledger, setLedger] = useState<LedgerState>(() => loadLedgerState());
  const [theme, setTheme] = useState<'light' | 'dark'>(() => loadThemePreference());
  const [activeTab, setActiveTab] = useState<'activity' | 'customers'>('activity');
  const [voiceReadbackEnabled, setVoiceReadbackEnabled] = useState(true);
  const speechSupported = useMemo(() => isSpeechRecognitionSupported(), []);
  const [manualInputOpen, setManualInputOpen] = useState(() => !speechSupported);
  const [pendingParse, setPendingParse] = useState<ParsedUtterance | null>(null);
  const [activeQuery, setActiveQuery] = useState<{
    parsed: ParsedUtterance;
  } | null>(null);
  const [activeReminder, setActiveReminder] = useState<ReminderPayload | null>(null);
  const [noisyMarketMode, setNoisyMarketMode] = useState(false);
  const [undoSnapshot, setUndoSnapshot] = useState<UndoSnapshot | null>(null);
  const [newestEntryId, setNewestEntryId] = useState<string | null>(null);
  const [inspectedCustomerId, setInspectedCustomerId] = useState<string | null>(null);
  const [inspectedEntry, setInspectedEntry] = useState<LedgerEntry | null>(null);

  const [voiceState, setVoiceState] = useState<VoiceCaptureState>(() =>
    speechSupported ? 'idle' : 'fallback',
  );
  const [finalTranscript, setFinalTranscript] = useState('');
  const [interimTranscript, setInterimTranscript] = useState('');
  const [micError, setMicError] = useState<string | null>(null);

  const voiceControllerRef = useRef<VoiceRecognitionController | null>(null);
  const processingTimerRef = useRef<number | null>(null);
  const savingLockRef = useRef<boolean>(false);
  const pendingParseRef = useRef<ParsedUtterance | null>(null);

  useEffect(() => {
    pendingParseRef.current = pendingParse;
  }, [pendingParse]);

  if (!voiceControllerRef.current) {
    voiceControllerRef.current = new VoiceRecognitionController();
  }

  useEffect(() => {
    saveLedgerState(ledger);
  }, [ledger]);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    saveThemePreference(theme);
  }, [theme]);

  // Keyboard Escape handler to dismiss active sheets or banners cleanly
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (pendingParse) {
        setPendingParse(null);
      } else if (activeReminder) {
        setActiveReminder(null);
      } else if (inspectedEntry) {
        setInspectedEntry(null);
      } else if (inspectedCustomerId) {
        setInspectedCustomerId(null);
      } else if (activeQuery) {
        setActiveQuery(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [pendingParse, activeReminder, inspectedEntry, inspectedCustomerId, activeQuery]);

  useEffect(() => {
    const controller = voiceControllerRef.current;
    return () => {
      if (processingTimerRef.current !== null) {
        window.clearTimeout(processingTimerRef.current);
      }
      controller?.abort();
      stopSpeaking();
    };
  }, []);

  const abortMicBeforeSpeech = useCallback(() => {
    voiceControllerRef.current?.abort();
  }, []);

  const speakSafe = useCallback(
    (text: string, enabled = voiceReadbackEnabled, lang: 'en-IN' | 'hi-IN' = 'en-IN') => {
      speakReadback(text, enabled, lang, abortMicBeforeSpeech);
    },
    [abortMicBeforeSpeech, voiceReadbackEnabled],
  );

  const commitTransaction = useCallback(
    (
      payload: {
        customerId: string | null;
        customerName: string;
        entryType: EntryType;
        amount: number;
        paymentMode: PaymentMode;
        itemsNote: string;
        rawTranscript: string;
        remainingBalance: number;
      },
      autoSaved = false,
    ) => {
      if (savingLockRef.current) return;
      const cleanName = payload.customerName.trim();
      const safeAmount = sanitizeAmount(payload.amount);
      if (!cleanName || safeAmount <= 0) return;

      savingLockRef.current = true;
      window.setTimeout(() => {
        savingLockRef.current = false;
      }, 350);

      const safeRemaining = sanitizeAmount(payload.remainingBalance);

      const previousState: LedgerState = {
        customers: ledger.customers.map((c) => ({ ...c })),
        entries: ledger.entries.map((e) => ({ ...e })),
      };

      const existingCustomer =
        (payload.customerId
          ? ledger.customers.find((c) => c.id === payload.customerId)
          : undefined) ??
        ledger.customers.find((c) => c.name.toLowerCase() === cleanName.toLowerCase());

      let targetCustomerId: string;
      let updatedCustomers: Customer[];

      if (existingCustomer) {
        targetCustomerId = existingCustomer.id;
        updatedCustomers = ledger.customers.map((c) =>
          c.id === existingCustomer.id ? { ...c, balance: safeRemaining } : c,
        );
      } else {
        targetCustomerId = `cust-${Date.now()}`;
        const newCustomer: Customer = {
          id: targetCustomerId,
          name: cleanName,
          phone: '',
          balance: safeRemaining,
        };
        updatedCustomers = [newCustomer, ...ledger.customers];
      }

      const newEntry: LedgerEntry = {
        id: `entry-${Date.now()}`,
        customerId: targetCustomerId,
        customerName: existingCustomer ? existingCustomer.name : cleanName,
        entryType: payload.entryType,
        amount: safeAmount,
        paymentMode: payload.paymentMode,
        itemsNote: payload.itemsNote.trim(),
        rawTranscript: payload.rawTranscript.trim(),
        timestamp: new Date().toISOString(),
        remainingBalance: safeRemaining,
      };

      setLedger({
        customers: updatedCustomers,
        entries: [newEntry, ...ledger.entries],
      });
      setPendingParse(null);
      setUndoSnapshot({ entry: newEntry, previousState, autoSaved });
      setNewestEntryId(newEntry.id);
      setActiveTab('activity');

      const speech = buildConfirmationSpeech({
        rawTranscript: payload.rawTranscript,
        customerName: newEntry.customerName,
        entryType: payload.entryType,
        amount: safeAmount,
        paymentMode: payload.paymentMode,
        remainingBalance: safeRemaining,
      });

      speakSafe(speech.text, voiceReadbackEnabled, speech.lang);
    },
    [ledger.customers, ledger.entries, speakSafe, voiceReadbackEnabled],
  );

  const handleUtterance = useCallback(
    (rawText: string, speechConfidence?: number | null) => {
      // Optional voice reply ("confirm"/"haan" or "cancel"/"nahi") while confirmation sheet is active
      const activePending = pendingParseRef.current;
      if (activePending && !noisyMarketMode) {
        const reply = parseConfirmationVoiceReply(rawText);
        if (reply === 'cancel') {
          setPendingParse(null);
          const lang = detectUtteranceLanguage(rawText);
          speakSafe(
            lang === 'en' ? 'Entry cancelled.' : 'Entry cancel kar di gayi hai.',
          );
          return;
        }
        if (reply === 'confirm') {
          if (
            activePending.customerName.trim() &&
            activePending.entryType !== null &&
            activePending.amount !== null &&
            activePending.amount > 0 &&
            activePending.calculatedRemainingBalance !== null
          ) {
            commitTransaction(
              {
                customerId: activePending.matchedCustomerId,
                customerName: activePending.customerName,
                entryType: activePending.entryType,
                amount: activePending.amount,
                paymentMode: activePending.paymentMode,
                itemsNote: activePending.itemsNote,
                rawTranscript: activePending.rawTranscript,
                remainingBalance: activePending.calculatedRemainingBalance,
              },
              false,
            );
          } else {
            speakSafe('Customer, amount ya type adhura hai, kripya pehle select karein.');
          }
          return;
        }
      }

      let effectiveText = rawText;
      let effectiveConfidence = speechConfidence;
      let triggeredNoisySim = false;

      if (noisyMarketMode) {
        triggeredNoisySim = true;
        setNoisyMarketMode(false);
        effectiveText = simulateNoisyTranscript(rawText);
        effectiveConfidence = 0.25;
      }

      const parsed = parseHinglishUtterance(effectiveText, ledger.customers, ledger.entries);

      if (triggeredNoisySim) {
        parsed.confidence = 'low';
        if (!parsed.uncertainFields.includes('amount')) {
          parsed.uncertainFields.push('amount');
        }
        if (!parsed.uncertainFields.includes('entryType')) {
          parsed.uncertainFields.push('entryType');
        }
        parsed.warnings.unshift(
          'Noisy Market mode: background noise ke kaaran awaaz adhuri aayi — repeat karein ya neeche verify karein.',
        );
      } else if (
        typeof effectiveConfidence === 'number' &&
        effectiveConfidence > 0 &&
        effectiveConfidence < 0.6 &&
        parsed.intent === 'transaction'
      ) {
        parsed.confidence = 'low';
        if (!parsed.uncertainFields.includes('amount')) {
          parsed.uncertainFields.push('amount');
        }
        if (!parsed.warnings.some((w) => w.includes('clear') || w.includes('confidence'))) {
          parsed.warnings.unshift(
            'Speech confidence kam thi — mic ke paas bolkar retry karein ya details verify karein.',
          );
        }
      }

      if (parsed.intent === 'reminder') {
        setPendingParse(null);
        setActiveQuery(null);
        const reminderPayload: ReminderPayload = parsed.reminder ?? {
          customerId: null,
          customerName: parsed.customerName || '',
          phone: '',
          balance: 0,
          message: 'Namaste ji, KhataBol se payment reminder bhej rahe hain. Dhanyavaad!',
          spokenText: 'Reminder ke liye customer list se chunein.',
          recentContext: '',
        };
        setActiveReminder(reminderPayload);
        speakSafe(reminderPayload.spokenText);
        return;
      }

      if (
        parsed.intent === 'query_daily_summary' ||
        parsed.intent === 'query_customer_balance' ||
        parsed.intent === 'query_last_transaction'
      ) {
        setPendingParse(null);
        setActiveReminder(null);
        setActiveQuery({ parsed });
        if (parsed.intent === 'query_customer_balance') {
          setActiveTab('customers');
        } else if (parsed.intent === 'query_last_transaction') {
          setActiveTab('activity');
        }
        if (parsed.queryAnswer) {
          speakSafe(parsed.queryAnswer.spokenText);
        }
        return;
      }

      setActiveQuery(null);
      setActiveReminder(null);

      // Auto-save clear high-confidence transactions immediately with 1-tap Undo
      const decision = shouldAutoSaveTransaction(parsed, effectiveConfidence);
      if (
        decision.autoSave &&
        parsed.entryType !== null &&
        parsed.amount !== null &&
        parsed.calculatedRemainingBalance !== null
      ) {
        commitTransaction(
          {
            customerId: parsed.matchedCustomerId,
            customerName: parsed.customerName,
            entryType: parsed.entryType,
            amount: parsed.amount,
            paymentMode: parsed.paymentMode,
            itemsNote: parsed.itemsNote,
            rawTranscript: parsed.rawTranscript,
            remainingBalance: parsed.calculatedRemainingBalance,
          },
          true,
        );
        return;
      }

      setPendingParse(parsed);
    },
    [commitTransaction, ledger.customers, ledger.entries, noisyMarketMode, speakSafe],
  );

  const handleUtteranceRef = useRef(handleUtterance);
  useEffect(() => {
    handleUtteranceRef.current = handleUtterance;
  }, [handleUtterance]);

  const processCapturedUtterance = useCallback(
    (text: string, confidence?: number | null, stayFallback = false) => {
      if (processingTimerRef.current !== null) {
        window.clearTimeout(processingTimerRef.current);
      }
      setVoiceState('processing');
      setFinalTranscript(text);
      setInterimTranscript('');

      processingTimerRef.current = window.setTimeout(() => {
        handleUtteranceRef.current(text, confidence);
        setFinalTranscript('');
        setInterimTranscript('');
        setVoiceState(stayFallback || !speechSupported ? 'fallback' : 'idle');
        processingTimerRef.current = null;
      }, 180);
    },
    [speechSupported],
  );

  const stopListening = useCallback(() => {
    voiceControllerRef.current?.stop();
  }, []);

  const startListening = useCallback(() => {
    const controller = voiceControllerRef.current;
    if (!controller) return;

    setMicError(null);
    setFinalTranscript('');
    setInterimTranscript('');

    const started = controller.start({
      onInterim: (finalPart, interimPart) => {
        setFinalTranscript(finalPart);
        setInterimTranscript(interimPart);
      },
      onComplete: (capturedText, confidence) => {
        if (capturedText) {
          processCapturedUtterance(capturedText, confidence, false);
        } else {
          setFinalTranscript('');
          setInterimTranscript('');
          setVoiceState((prev) => (prev === 'fallback' ? 'fallback' : 'idle'));
        }
      },
      onError: (kind, message, requiresFallback, partialText) => {
        if (kind === 'no-speech') {
          setMicError(message);
          processCapturedUtterance(partialText, 0.2, false);
          return;
        }
        if (kind === 'aborted') {
          setVoiceState(speechSupported ? 'idle' : 'fallback');
          return;
        }
        setMicError(message);
        if (requiresFallback) {
          setVoiceState('fallback');
          setManualInputOpen(true);
        } else {
          setVoiceState(speechSupported ? 'idle' : 'fallback');
        }
      },
    });

    if (started) {
      setVoiceState('listening');
    }
  }, [processCapturedUtterance, speechSupported]);

  const handleToggleManualInput = () => {
    setManualInputOpen((prev) => {
      const next = !prev;
      if (speechSupported) {
        setVoiceState(next ? 'fallback' : 'idle');
      }
      return next;
    });
  };

  const handleConfirmEntry = (payload: {
    customerId: string | null;
    customerName: string;
    entryType: EntryType;
    amount: number;
    paymentMode: PaymentMode;
    itemsNote: string;
    rawTranscript: string;
    remainingBalance: number;
  }) => {
    commitTransaction(payload, false);
  };

  const handleUpdateExistingEntry = (
    entryId: string,
    updates: {
      entryType: EntryType;
      amount: number;
      paymentMode: PaymentMode;
      itemsNote: string;
    },
  ) => {
    const safeAmount = sanitizeAmount(updates.amount);
    if (safeAmount <= 0) return;

    const target = ledger.entries.find((e) => e.id === entryId);
    if (!target) return;

    const oldSigned = target.entryType === 'credit_given' ? target.amount : -target.amount;
    const newSigned = updates.entryType === 'credit_given' ? safeAmount : -safeAmount;
    const delta = newSigned - oldSigned;

    const updatedCustomers = ledger.customers.map((c) =>
      c.id === target.customerId ? { ...c, balance: sanitizeAmount(c.balance + delta) } : c,
    );
    const updatedEntries = ledger.entries.map((e) =>
      e.id === entryId
        ? {
            ...e,
            entryType: updates.entryType,
            amount: safeAmount,
            paymentMode: updates.paymentMode,
            itemsNote: updates.itemsNote.trim(),
            remainingBalance: sanitizeAmount(e.remainingBalance + delta),
          }
        : e,
    );

    setLedger({ customers: updatedCustomers, entries: updatedEntries });
  };

  const handleDeleteExistingEntry = (entryId: string) => {
    const target = ledger.entries.find((e) => e.id === entryId);
    if (!target) return;

    const previousState: LedgerState = {
      customers: ledger.customers.map((c) => ({ ...c })),
      entries: ledger.entries.map((e) => ({ ...e })),
    };

    const reverseDelta = target.entryType === 'credit_given' ? -target.amount : target.amount;
    const updatedCustomers = ledger.customers.map((c) =>
      c.id === target.customerId
        ? { ...c, balance: sanitizeAmount(c.balance + reverseDelta) }
        : c,
    );
    const updatedEntries = ledger.entries.filter((e) => e.id !== entryId);

    setLedger({ customers: updatedCustomers, entries: updatedEntries });
    setUndoSnapshot({ entry: target, previousState, autoSaved: false });
  };

  const handleUndoLast = () => {
    if (!undoSnapshot) return;
    setLedger(undoSnapshot.previousState);
    const lang = detectUtteranceLanguage(undoSnapshot.entry.rawTranscript);
    const msg =
      lang === 'en'
        ? `Undid last change for ${undoSnapshot.entry.customerName}.`
        : `Last entry for ${undoSnapshot.entry.customerName} wapas le li gayi hai.`;
    speakSafe(msg);
    setUndoSnapshot(null);
    setNewestEntryId(null);
  };

  const handleResetDemo = () => {
    voiceControllerRef.current?.abort();
    stopSpeaking();
    const fresh = resetLedgerState();
    setLedger(fresh);
    setPendingParse(null);
    setActiveQuery(null);
    setActiveReminder(null);
    setNoisyMarketMode(false);
    setUndoSnapshot(null);
    setNewestEntryId(null);
    setInspectedCustomerId(null);
    setInspectedEntry(null);
    setMicError(null);
    setFinalTranscript('');
    setInterimTranscript('');
    setVoiceState(speechSupported ? 'idle' : 'fallback');
  };

  const metrics = useMemo(() => {
    const todayEntries = ledger.entries.filter((e) => isToday(e.timestamp));
    const cashToday = todayEntries
      .filter((e) => e.entryType === 'payment_received' && e.paymentMode === 'cash')
      .reduce((acc, e) => acc + sanitizeAmount(e.amount), 0);
    const upiToday = todayEntries
      .filter((e) => e.entryType === 'payment_received' && e.paymentMode === 'upi')
      .reduce((acc, e) => acc + sanitizeAmount(e.amount), 0);
    const receivedToday = todayEntries
      .filter((e) => e.entryType === 'payment_received')
      .reduce((acc, e) => acc + sanitizeAmount(e.amount), 0);
    const udhaarToday = todayEntries
      .filter((e) => e.entryType === 'credit_given')
      .reduce((acc, e) => acc + sanitizeAmount(e.amount), 0);
    const totalDues = ledger.customers.reduce(
      (acc, c) => acc + Math.max(0, sanitizeAmount(c.balance)),
      0,
    );
    const dueCount = ledger.customers.filter((c) => c.balance > 0).length;

    return { cashToday, upiToday, receivedToday, udhaarToday, totalDues, dueCount };
  }, [ledger]);

  const inspectedCustomer = useMemo(
    () => ledger.customers.find((c) => c.id === inspectedCustomerId) ?? null,
    [ledger.customers, inspectedCustomerId],
  );

  const voiceDotColor =
    voiceState === 'listening'
      ? 'bg-rose-500 animate-ping'
      : voiceState === 'processing'
        ? 'bg-[#0D9488] animate-pulse'
        : voiceState === 'fallback'
          ? 'bg-[#D97706]'
          : 'bg-[#059669]';

  return (
    <div className="min-h-screen bg-[#E5E7EB] dark:bg-[#080A0D] transition-colors">
      {/* Centered 430px Mobile App Shell on Desktop, Full Viewport on Mobile */}
      <div className="max-w-[430px] mx-auto min-h-screen bg-[#F6F7F9] dark:bg-[#0E1116] text-[#0F172A] dark:text-[#F1F5F9] sm:border-x sm:border-[#E5E7EB] dark:sm:border-[#262C36] sm:shadow-[0_0_60px_rgba(15,23,42,0.08)] dark:sm:shadow-[0_0_60px_rgba(0,0,0,0.65)] pb-44 transition-colors">
        <header className="sticky top-0 z-30 bg-[#F6F7F9]/92 dark:bg-[#0E1116]/92 backdrop-blur-md border-b border-[#E5E7EB] dark:border-[#262C36]">
          <div className="px-4 h-14 flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <h1 className="text-[18px] font-extrabold tracking-tight text-[#0F172A] dark:text-[#F1F5F9]">
                KhataBol
              </h1>
              <span
                title={
                  voiceState === 'listening'
                    ? 'Listening'
                    : voiceState === 'fallback'
                      ? 'Manual / Sample Mode'
                      : 'Voice Ready (Offline)'
                }
                className="inline-flex items-center gap-1.5 text-[10px] font-semibold px-2 py-0.5 rounded-full bg-white dark:bg-[#161B22] border border-[#E5E7EB] dark:border-[#262C36] text-[#475569] dark:text-slate-300"
              >
                <span className={`w-1.5 h-1.5 rounded-full ${voiceDotColor}`} />
                <span>{voiceState === 'listening' ? 'Live' : voiceState === 'fallback' ? 'Manual' : 'Ready'}</span>
              </span>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTheme((t) => (t === 'light' ? 'dark' : 'light'))}
                aria-label={theme === 'light' ? 'Switch to dark mode' : 'Switch to light mode'}
                title={theme === 'light' ? 'Dark Mode' : 'Light Mode'}
                className="w-8 h-8 rounded-full flex items-center justify-center bg-white dark:bg-[#161B22] border border-[#E5E7EB] dark:border-[#262C36] text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#222832] transition-colors cursor-pointer"
              >
                {theme === 'light' ? (
                  <Moon className="w-3.5 h-3.5" />
                ) : (
                  <Sun className="w-3.5 h-3.5 text-[#FBBF24]" />
                )}
              </button>
              <button
                type="button"
                onClick={() => {
                  if (voiceReadbackEnabled) stopSpeaking();
                  setVoiceReadbackEnabled((v) => !v);
                }}
                aria-label={voiceReadbackEnabled ? 'Mute spoken readback' : 'Enable spoken readback'}
                title={voiceReadbackEnabled ? 'Mute spoken readback' : 'Enable spoken readback'}
                className={`w-8 h-8 rounded-full flex items-center justify-center border transition-colors cursor-pointer ${
                  voiceReadbackEnabled
                    ? 'bg-white dark:bg-[#161B22] border-[#E5E7EB] dark:border-[#262C36] text-[#0F172A] dark:text-[#F1F5F9] hover:bg-slate-100 dark:hover:bg-[#222832]'
                    : 'bg-[#F6F7F9] dark:bg-[#161B22] border-[#E5E7EB] dark:border-[#262C36] text-[#475569]/60 dark:text-slate-500'
                }`}
              >
                {voiceReadbackEnabled ? (
                  <Volume2 className="w-3.5 h-3.5" />
                ) : (
                  <VolumeX className="w-3.5 h-3.5" />
                )}
              </button>
              <button
                type="button"
                onClick={handleResetDemo}
                aria-label="Reset Demo Data"
                title="Reset Demo Data"
                className="w-8 h-8 rounded-full flex items-center justify-center bg-white dark:bg-[#161B22] border border-[#E5E7EB] dark:border-[#262C36] text-[#475569] dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-[#222832] transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </header>

        <main className="px-4 pt-3.5 space-y-3.5">
          {/* Hero Overview Card */}
          <section className="bg-white dark:bg-[#161B22] rounded-[24px] border border-[#E5E7EB] dark:border-[#262C36] p-4 shadow-[0_2px_10px_rgba(15,23,42,0.03)] space-y-3.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-400">
                  Net Pending Udhaar
                </div>
                <div
                  key={metrics.totalDues}
                  className="text-[30px] leading-tight font-extrabold tracking-tight text-[#0F172A] dark:text-[#F1F5F9] tabular-nums mt-0.5 animate-stat-pop"
                >
                  {formatINR(metrics.totalDues)}
                </div>
              </div>
              <span
                className={`text-[11px] font-semibold px-2.5 py-1 rounded-full border tabular-nums ${
                  activeQuery?.parsed.queryAnswer?.highlightMetric === 'total_dues'
                    ? 'bg-teal-50 dark:bg-teal-500/15 text-[#0D9488] dark:text-teal-300 border-teal-300 dark:border-teal-500/40'
                    : 'bg-[#F6F7F9] dark:bg-[#222832] text-[#475569] dark:text-slate-300 border-[#E5E7EB] dark:border-[#2C3340]'
                }`}
              >
                {metrics.dueCount} due
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div
                key={`rec-${metrics.receivedToday}`}
                className={`rounded-[18px] p-3 border transition-all animate-stat-pop ${
                  activeQuery?.parsed.queryAnswer?.highlightMetric === 'received'
                    ? 'bg-emerald-50/80 dark:bg-emerald-500/15 border-emerald-300 dark:border-emerald-500/40 ring-1 ring-emerald-300/60'
                    : 'bg-[#F6F7F9] dark:bg-[#0E1116] border-[#E5E7EB] dark:border-[#262C36]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-400">
                    Collected Today
                  </span>
                  <span className="w-5 h-5 rounded-full bg-emerald-100 dark:bg-emerald-500/20 text-[#059669] dark:text-[#34D399] flex items-center justify-center shrink-0">
                    <ArrowDownLeft className="w-3 h-3" />
                  </span>
                </div>
                <div className="text-lg font-extrabold text-[#059669] dark:text-[#34D399] tabular-nums mt-1">
                  +{formatINR(metrics.receivedToday)}
                </div>
                <div className="text-[10px] font-medium text-[#475569] dark:text-slate-400 tabular-nums mt-0.5 truncate">
                  Cash {formatINR(metrics.cashToday)} · UPI {formatINR(metrics.upiToday)}
                </div>
              </div>

              <div
                key={`udh-${metrics.udhaarToday}`}
                className={`rounded-[18px] p-3 border transition-all animate-stat-pop ${
                  activeQuery?.parsed.queryAnswer?.highlightMetric === 'udhaar'
                    ? 'bg-amber-50/80 dark:bg-amber-500/15 border-amber-300 dark:border-amber-500/40 ring-1 ring-amber-300/60'
                    : 'bg-[#F6F7F9] dark:bg-[#0E1116] border-[#E5E7EB] dark:border-[#262C36]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-[11px] font-semibold text-[#475569] dark:text-slate-400">
                    Udhaar Given Today
                  </span>
                  <span className="w-5 h-5 rounded-full bg-amber-100 dark:bg-amber-500/20 text-[#D97706] dark:text-[#FBBF24] flex items-center justify-center shrink-0">
                    <ArrowUpRight className="w-3 h-3" />
                  </span>
                </div>
                <div className="text-lg font-extrabold text-[#D97706] dark:text-[#FBBF24] tabular-nums mt-1">
                  −{formatINR(metrics.udhaarToday)}
                </div>
                <div className="text-[10px] font-medium text-[#475569] dark:text-slate-400 mt-0.5 truncate">
                  Added to khata
                </div>
              </div>
            </div>
          </section>

          {activeQuery?.parsed.queryAnswer && (
            <QueryBanner
              answer={activeQuery.parsed.queryAnswer}
              rawTranscript={activeQuery.parsed.rawTranscript}
              customers={ledger.customers}
              showCustomerPicker={
                activeQuery.parsed.uncertainFields.includes('customer') &&
                !activeQuery.parsed.matchedCustomerId
              }
              onSelectCustomerFromPicker={(cust) => {
                const phrase =
                  activeQuery.parsed.intent === 'query_last_transaction'
                    ? `${cust.name} ka pichhla transaction kya tha?`
                    : `${cust.name} ka kitna baaki hai?`;
                handleUtterance(phrase);
              }}
              onSpeak={() => speakSafe(activeQuery.parsed.queryAnswer!.spokenText, true)}
              onDismiss={() => setActiveQuery(null)}
              onInspectCustomer={(id) => setInspectedCustomerId(id)}
            />
          )}

          {/* Sticky Segmented Control */}
          <div className="sticky top-[57px] z-20 pt-1 pb-1.5 bg-[#F6F7F9]/95 dark:bg-[#0E1116]/95 backdrop-blur-md">
            <div className="bg-[#E5E7EB]/85 dark:bg-[#161B22] border border-[#E5E7EB] dark:border-[#262C36] p-1 rounded-2xl grid grid-cols-2 gap-1">
              <button
                type="button"
                onClick={() => setActiveTab('activity')}
                className={`py-2 px-3 rounded-[13px] text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  activeTab === 'activity'
                    ? 'bg-white dark:bg-[#222832] text-[#0F172A] dark:text-[#F1F5F9] shadow-xs'
                    : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                <span>Recent Activity</span>
                <span
                  className={`text-[10px] px-1.5 py-0.5 rounded-full tabular-nums ${
                    activeTab === 'activity'
                      ? 'bg-[#F6F7F9] dark:bg-[#161B22] text-[#475569] dark:text-slate-300'
                      : 'bg-slate-300/60 dark:bg-[#222832] text-[#475569] dark:text-slate-400'
                  }`}
                >
                  {ledger.entries.length}
                </span>
              </button>

              <button
                type="button"
                onClick={() => setActiveTab('customers')}
                className={`py-2 px-3 rounded-[13px] text-xs font-bold transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
                  activeTab === 'customers'
                    ? 'bg-white dark:bg-[#222832] text-[#0F172A] dark:text-[#F1F5F9] shadow-xs'
                    : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white'
                }`}
              >
                <span>Customers ({ledger.customers.length})</span>
              </button>
            </div>
          </div>

          {activeTab === 'activity' ? (
            <RecentEntriesFeed
              entries={ledger.entries}
              newestEntryId={newestEntryId}
              highlightedEntryId={
                activeQuery?.parsed.queryAnswer?.highlightEntryId ?? null
              }
              onSelectEntry={(entry) => setInspectedEntry(entry)}
            />
          ) : (
            <CustomersList
              customers={ledger.customers}
              highlightedCustomerId={
                activeQuery?.parsed.queryAnswer?.highlightCustomerId ?? null
              }
              onSelectCustomer={(id) => setInspectedCustomerId(id)}
            />
          )}
        </main>

        {pendingParse && (
          <ConfirmationCard
            parsed={pendingParse}
            customers={ledger.customers}
            speechSupported={speechSupported}
            isListeningReply={voiceState === 'listening'}
            liveReplyTranscript={[finalTranscript, interimTranscript].filter(Boolean).join(' ')}
            onVoiceReplyToggle={() => {
              if (voiceState === 'listening') {
                stopListening();
              } else {
                startListening();
              }
            }}
            onRetryMic={() => {
              setPendingParse(null);
              startListening();
            }}
            onConfirm={handleConfirmEntry}
            onReparse={(newText) => handleUtterance(newText)}
            onCancel={() => setPendingParse(null)}
          />
        )}

        {inspectedEntry && (
          <EntryDetailSheet
            entry={inspectedEntry}
            onClose={() => setInspectedEntry(null)}
            onUpdateEntry={handleUpdateExistingEntry}
            onDeleteEntry={handleDeleteExistingEntry}
            onInspectCustomer={(id) => setInspectedCustomerId(id)}
          />
        )}

        {inspectedCustomer && (
          <CustomerDetailModal
            customer={inspectedCustomer}
            entries={ledger.entries}
            onClose={() => setInspectedCustomerId(null)}
            onSpeakBalance={(cust) => {
              const msg =
                cust.balance > 0
                  ? `${cust.name} ke ${cust.balance} rupaye baaki hain.`
                  : `${cust.name} ka hisaab clear hai.`;
              speakSafe(msg, true);
            }}
            onQuickUtterance={(text) => handleUtterance(text)}
            onOpenReminder={(cust) => {
              const rem = buildCustomerReminder(cust, ledger.entries);
              setActiveReminder(rem);
              speakSafe(rem.spokenText);
            }}
          />
        )}

        {activeReminder && (
          <ReminderSheet
            reminder={activeReminder}
            customers={ledger.customers}
            entries={ledger.entries}
            onClose={() => setActiveReminder(null)}
            onSpeakReminder={(text) => speakSafe(text, true)}
          />
        )}

        <VoiceDock
          voiceState={voiceState}
          speechSupported={speechSupported}
          micError={micError}
          finalTranscript={finalTranscript}
          interimTranscript={interimTranscript}
          manualInputOpen={manualInputOpen}
          noisyMarketMode={noisyMarketMode}
          lastSavedEntry={undoSnapshot?.entry ?? null}
          lastSavedAuto={undoSnapshot?.autoSaved ?? false}
          onStartListening={startListening}
          onStopListening={stopListening}
          onSelectSamplePhrase={(text) => {
            setMicError(null);
            processCapturedUtterance(text, null, manualInputOpen);
          }}
          onSubmitManualText={(text) => {
            setMicError(null);
            processCapturedUtterance(text, null, true);
          }}
          onToggleNoisyMarket={() => setNoisyMarketMode((v) => !v)}
          onUndoLast={handleUndoLast}
          onDismissUndo={() => setUndoSnapshot(null)}
          onDismissMicError={() => setMicError(null)}
          onToggleManualInput={handleToggleManualInput}
        />
      </div>
    </div>
  );
}

export default App;
