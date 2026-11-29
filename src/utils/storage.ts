import { createSeedState } from '../data/seedData';
import { Customer, EntryType, LedgerEntry, LedgerState, PaymentMode } from '../types/ledger';

const STORAGE_KEY = 'khatabol_ledger_v1';
const THEME_KEY = 'khatabol_theme_v1';

const VALID_ENTRY_TYPES = new Set<EntryType>(['credit_given', 'payment_received']);
const VALID_PAYMENT_MODES = new Set<PaymentMode>(['cash', 'upi', 'unspecified']);

function isValidCustomer(item: unknown): item is Customer {
  if (!item || typeof item !== 'object') return false;
  const c = item as Record<string, unknown>;
  return (
    typeof c.id === 'string' &&
    c.id.trim().length > 0 &&
    typeof c.name === 'string' &&
    c.name.trim().length > 0 &&
    typeof c.phone === 'string' &&
    typeof c.balance === 'number' &&
    Number.isFinite(c.balance)
  );
}

function isValidLedgerEntry(item: unknown): item is LedgerEntry {
  if (!item || typeof item !== 'object') return false;
  const e = item as Record<string, unknown>;
  return (
    typeof e.id === 'string' &&
    e.id.trim().length > 0 &&
    typeof e.customerId === 'string' &&
    e.customerId.trim().length > 0 &&
    typeof e.customerName === 'string' &&
    e.customerName.trim().length > 0 &&
    typeof e.entryType === 'string' &&
    VALID_ENTRY_TYPES.has(e.entryType as EntryType) &&
    typeof e.amount === 'number' &&
    Number.isFinite(e.amount) &&
    e.amount > 0 &&
    typeof e.paymentMode === 'string' &&
    VALID_PAYMENT_MODES.has(e.paymentMode as PaymentMode) &&
    typeof e.itemsNote === 'string' &&
    typeof e.rawTranscript === 'string' &&
    typeof e.timestamp === 'string' &&
    !Number.isNaN(new Date(e.timestamp).getTime()) &&
    typeof e.remainingBalance === 'number' &&
    Number.isFinite(e.remainingBalance)
  );
}

export function loadLedgerState(): LedgerState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) {
      const seed = createSeedState();
      saveLedgerState(seed);
      return seed;
    }

    const parsed = JSON.parse(raw) as Partial<LedgerState> | null;
    if (!parsed || !Array.isArray(parsed.customers) || !Array.isArray(parsed.entries)) {
      const seed = createSeedState();
      saveLedgerState(seed);
      return seed;
    }

    const customers = parsed.customers.filter(isValidCustomer).map((c) => ({
      ...c,
      name: c.name.trim(),
      balance: Math.round(c.balance),
    }));

    const entries = parsed.entries.filter(isValidLedgerEntry).map((e) => ({
      ...e,
      customerName: e.customerName.trim(),
      amount: Math.max(1, Math.round(e.amount)),
      remainingBalance: Math.round(e.remainingBalance),
    }));

    if (customers.length === 0 && parsed.customers.length > 0) {
      // Corrupted customer records detected — recover safely with seed data
      const seed = createSeedState();
      saveLedgerState(seed);
      return seed;
    }

    return { customers, entries };
  } catch {
    return createSeedState();
  }
}

export function saveLedgerState(state: LedgerState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota or private-mode errors safely
  }
}

export function resetLedgerState(): LedgerState {
  const seed = createSeedState();
  saveLedgerState(seed);
  return seed;
}

export function loadThemePreference(): 'light' | 'dark' {
  try {
    const saved = window.localStorage.getItem(THEME_KEY);
    return saved === 'dark' ? 'dark' : 'light';
  } catch {
    return 'light';
  }
}

export function saveThemePreference(theme: 'light' | 'dark'): void {
  try {
    window.localStorage.setItem(THEME_KEY, theme);
  } catch {
    // Ignore storage quota or private-mode errors safely
  }
}
