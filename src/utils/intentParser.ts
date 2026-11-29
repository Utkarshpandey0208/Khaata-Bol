import {
  CONTAINER_ONLY_ITEMS,
  ITEM_UNITS,
  MULTI_WORD_ITEMS,
  QUANTITY_PREFIX_WORDS,
  SINGLE_WORD_ITEMS,
} from '../data/itemLexicon';
import {
  Customer,
  EntryType,
  LedgerEntry,
  ParsedUtterance,
  PaymentMode,
  QueryAnswer,
  ReminderPayload,
  UncertainField,
} from '../types/ledger';
import { formatINR, formatRelativeDay, isToday } from './formatters';

export interface StructuredLedgerJson {
  customer_name: string;
  entry_type: EntryType | null;
  amount: number | null;
  payment_mode: PaymentMode;
  items_note: string;
  remaining_balance: number | null;
}

export const LARGE_AMOUNT_THRESHOLD = 10000;

export function shouldAutoSaveTransaction(
  parsed: ParsedUtterance,
  speechConfidence?: number | null,
): { autoSave: boolean; reason?: string } {
  if (parsed.intent !== 'transaction') {
    return { autoSave: false, reason: 'not-transaction' };
  }
  if (typeof speechConfidence === 'number' && speechConfidence > 0 && speechConfidence < 0.6) {
    return { autoSave: false, reason: 'low-speech-confidence' };
  }
  if (parsed.confidence !== 'high' || parsed.uncertainFields.length > 0) {
    return { autoSave: false, reason: 'uncertain-fields' };
  }
  if (!parsed.matchedCustomerId || parsed.isNewCustomer || !parsed.customerName.trim()) {
    return { autoSave: false, reason: 'uncertain-or-new-customer' };
  }
  if (!parsed.entryType) {
    return { autoSave: false, reason: 'ambiguous-direction' };
  }
  if (parsed.amount === null || parsed.amount <= 0) {
    return { autoSave: false, reason: 'invalid-amount' };
  }
  if (parsed.amount > LARGE_AMOUNT_THRESHOLD) {
    return { autoSave: false, reason: 'large-amount' };
  }
  return { autoSave: true };
}

/**
 * Parses short confirmation/cancellation voice replies when the confirmation sheet is active.
 */
export function parseConfirmationVoiceReply(rawText: string): 'confirm' | 'cancel' | null {
  const normalized = normalizeHinglishText(rawText);
  if (!normalized) return null;

  if (
    /\b(cancel|nahi|nahin|na|naa|no|mat|ruko|chhodo|hatao|discard|stop)\b/i.test(
      normalized,
    )
  ) {
    return 'cancel';
  }

  if (
    /\b(confirm|haan|haanji|hanji|han|ha|yes|ok|okay|save|theek|thik|sahi|done)\b/i.test(
      normalized,
    )
  ) {
    return 'confirm';
  }

  return null;
}
export function toStructuredLedgerJson(parsed: ParsedUtterance): StructuredLedgerJson {
  return {
    customer_name: parsed.customerName,
    entry_type: parsed.entryType,
    amount: parsed.amount,
    payment_mode: parsed.paymentMode,
    items_note: parsed.itemsNote,
    remaining_balance: parsed.calculatedRemainingBalance,
  };
}

/**
 * Shared text normalization layer:
 * - lowercases & collapses extra spaces
 * - strips stray punctuation while preserving numeric commas/decimals & hyphenated items
 * - unifies common Hindi/Hinglish phonetic & spelling variations
 */
export function normalizeHinglishText(rawText: string): string {
  let s = rawText.toLowerCase().trim();
  if (!s) return '';

  s = s.replace(/\brs\.?\s*/gi, 'rs ');
  s = s.replace(/[?!;"'()[\]{}]+/g, ' ');
  s = s.replace(/(?<!\d),(?!\d)|(?<!\d),|,(?!\d)/g, ' ');
  s = s.replace(/(?<!\d)\.(?!\d)|(?<!\d)\./g, ' ');
  s = s.replace(/\s+/g, ' ').trim();

  // Canonicalize multi-word action phrases
  s = s.replace(
    /\byaad\s+(?:dil(?:aao|ao|aaye|aye|ana|aana|wana|waao|wao|a)|karw?(?:aao|ao|ana|aana|a))(?:\s+(?:do|de|dena))?\b/g,
    'yaad dila',
  );
  s = s.replace(/\bsend\s+kar(?:o|na)?\b/g, 'bhejo');
  s = s.replace(/\bbhej\s+(?:do|de|dena)\b/g, 'bhejo');
  s = s.replace(/\b(?:kya\s+tha|kya\s+hai|kya\s+hua)\b/g, 'kya');

  // Unify phonetic/spelling variants
  const wordAliases: Array<[RegExp, string]> = [
    [/\budhar\b/g, 'udhaar'],
    [/\b(?:baki|baakii|bakki)\b/g, 'baaki'],
    [/\b(?:hajar|hajaar|hazzar|thousand)\b/g, 'hazaar'],
    [/\b(?:lakh|lac|lacs|lakhs)\b/g, 'lakh'],
    [/\b(?:sau|so|hundred)\b/g, 'sau'],
    [/\b(?:pachas|pachaas|pachhas)\b/g, 'pachaas'],
    [/\b(?:panch|paanch)\b/g, 'paanch'],
    [/\b(?:chaar|char)\b/g, 'char'],
    [/\b(?:chhe|che|cheh)\b/g, 'chhe'],
    [/\b(?:hisab|hisaab)\b/g, 'hisaab'],
    [/\b(?:vasul|vasool|vasooli|wasool|wasooli)\b/g, 'vasool'],
    [/\b(?:pichla|pichhala|pichhla)\b/g, 'pichhla'],
    [/\b(?:akhri|aakhri|akhiri|aakhiri)\b/g, 'aakhiri'],
    [/\b(?:dilaye|dilaaye|dilaao|dilao|dilana|dilaana|dilwana)\b/g, 'dila'],
    [/\b(?:batao|bataye|bataaye|batana|bata)\b/g, 'batao'],
    [/\b(?:bhejna|bhejo)\b/g, 'bhejo'],
    [/\b(?:rakha|rakho|rakhna)\b/g, 'rakhna'],
    [/\b(?:likha|likho|likhna|likh)\b/g, 'likh'],
    [/\b(?:karo|karna|kardo)\b/g, 'karo'],
  ];

  for (const [pattern, replacement] of wordAliases) {
    s = s.replace(pattern, replacement);
  }

  return s.replace(/\s+/g, ' ').trim();
}

const WORD_NUMBERS: Record<string, number> = {
  ek: 1,
  one: 1,
  do: 2,
  two: 2,
  teen: 3,
  three: 3,
  char: 4,
  four: 4,
  paanch: 5,
  five: 5,
  chhe: 6,
  six: 6,
  saat: 7,
  sat: 7,
  seven: 7,
  aath: 8,
  ath: 8,
  eight: 8,
  nau: 9,
  nine: 9,
  das: 10,
  ten: 10,
  gyarah: 11,
  eleven: 11,
  barah: 12,
  twelve: 12,
  terah: 13,
  thirteen: 13,
  chaudah: 14,
  fourteen: 14,
  pandrah: 15,
  fifteen: 15,
  solah: 16,
  sixteen: 16,
  satrah: 17,
  seventeen: 17,
  atharah: 18,
  eighteen: 18,
  unnis: 19,
  nineteen: 19,
  bees: 20,
  twenty: 20,
  ikkis: 21,
  bais: 22,
  teis: 23,
  chaubis: 24,
  pachchis: 25,
  pachis: 25,
  pachees: 25,
  chhabbis: 26,
  sattais: 27,
  atthais: 28,
  untis: 29,
  tees: 30,
  thirty: 30,
  paitis: 35,
  paintis: 35,
  chalis: 40,
  forty: 40,
  paitalis: 45,
  pachaas: 50,
  fifty: 50,
  pachpan: 55,
  saath: 60,
  sixty: 60,
  painsath: 65,
  sattar: 70,
  seventy: 70,
  pachhattar: 75,
  assi: 80,
  eighty: 80,
  pichasi: 85,
  nabbe: 90,
  ninety: 90,
  pichanve: 95,
};

const MULTIPLIERS: Record<string, number> = {
  sau: 100,
  hazaar: 1000,
  k: 1000,
  lakh: 100000,
};

const STOP_WORDS = new Set([
  'aaj',
  'kal',
  'abhi',
  'subah',
  'shaam',
  'raat',
  'ne',
  'ko',
  'ka',
  'ke',
  'ki',
  'se',
  'mein',
  'me',
  'par',
  'pe',
  'of',
  'for',
  'from',
  'to',
  'about',
  'the',
  'is',
  'was',
  'what',
  'how',
  'much',
  'aur',
  'or',
  'ya',
  'hai',
  'hain',
  'tha',
  'the',
  'thi',
  'ho',
  'hua',
  'gaya',
  'gaye',
  'gayi',
  'diya',
  'diye',
  'di',
  'liya',
  'liye',
  'li',
  'bheja',
  'bheji',
  'mila',
  'mile',
  'mili',
  'aaya',
  'aaye',
  'aayi',
  'kiya',
  'kiye',
  'kardiya',
  'kardiye',
  'kar',
  'karo',
  'de',
  'le',
  'do',
  'rakhna',
  'cash',
  'nagad',
  'rokda',
  'upi',
  'gpay',
  'paytm',
  'phonepe',
  'bhim',
  'online',
  'udhaar',
  'baaki',
  'remaining',
  'balance',
  'pending',
  'due',
  'total',
  'kitna',
  'kitne',
  'kitni',
  'kya',
  'hisaab',
  'khata',
  'khate',
  'rupaye',
  'rupees',
  'rs',
  'inr',
  'paisa',
  'paise',
  'payment',
  'paid',
  'received',
  'credit',
  'jama',
  'vasool',
  'wapas',
  'clear',
  'settled',
  'likh',
  'add',
  'entry',
  'transaction',
  'pichhla',
  'last',
  'aakhiri',
  'recent',
  'previous',
  'latest',
  'yaad',
  'dila',
  'reminder',
  'remind',
  'bhejo',
  'batao',
  'message',
  'whatsapp',
  'sms',
  'summary',
  'report',
  'check',
  'kuch',
  'shayad',
  'lagbhag',
  'approx',
  'around',
  'please',
  'bhai',
  'ji',
  'sahab',
  'saman',
  'saamaan',
  'kaam',
  'hmm',
  'uh',
  'um',
  'aah',
  'hazaar',
  'sau',
  'lakh',
  'dedh',
  'dhai',
  'saade',
  ...Object.keys(WORD_NUMBERS),
]);

const QUANTITY_UNIT_FOLLOWUP =
  /^\s*(?:box|boxes|packet|packets|pkt|pkts|kg|kilo|g|gm|gms|gram|grams|litre|litres|liter|liters|ltr|ml|piece|pieces|pcs|pc|bag|bags|bottle|bottles|dozen|darjan|carton|cartons|peti|bora|bori|tin|tins|dabba|pack|packs|plate|plates|cup|cups|unit|units|meter|metre|m)\b/i;

interface ExtractedAmount {
  value: number;
  startIndex: number;
  endIndex: number;
  raw: string;
}

/**
 * Extracts numeric and Indian word-based monetary amounts in order of appearance,
 * ignoring item quantities such as "20 box" or "5 kg".
 */
export function extractAmounts(text: string): ExtractedAmount[] {
  const results: ExtractedAmount[] = [];
  const lower = text.toLowerCase();

  // Pattern 1: Fractional Hindi multipliers ("dedh sau", "dhai hazaar", "saade teen sau")
  const fractionRegex = /\b(dedh|dhai|saade\s+[a-z]+)\s+(sau|hazaar|lakh)\b/gi;
  for (const match of lower.matchAll(fractionRegex)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    const prefix = match[1].trim();
    const unit = MULTIPLIERS[match[2].toLowerCase()] ?? 1;
    let base = 0;
    if (prefix === 'dedh') base = 1.5;
    else if (prefix === 'dhai') base = 2.5;
    else if (prefix.startsWith('saade')) {
      const word = prefix.replace(/^saade\s+/, '');
      if (WORD_NUMBERS[word]) base = WORD_NUMBERS[word] + 0.5;
    }
    if (base > 0) {
      results.push({
        value: Math.round(base * unit),
        startIndex: start,
        endIndex: end,
        raw: match[0],
      });
    }
  }

  // Pattern 2: Digits optionally followed by multiplier ("2,000", "1 hazaar", "1.5k", "₹450")
  const digitRegex = /(?:₹|rs\s*)?(\d{1,3}(?:,\d{2,3})+|\d+(?:\.\d+)?)\s*(hazaar|sau|lakh|k\b)?/gi;
  for (const match of lower.matchAll(digitRegex)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (results.some((r) => start >= r.startIndex && start < r.endIndex)) continue;

    const hasCurrencyOrMult = /^(?:₹|rs)/i.test(match[0].trim()) || Boolean(match[2]);
    const trailing = lower.slice(end);
    if (!hasCurrencyOrMult && QUANTITY_UNIT_FOLLOWUP.test(trailing)) {
      continue;
    }

    const numericPart = parseFloat(match[1].replace(/,/g, ''));
    if (Number.isNaN(numericPart)) continue;
    const multKey = match[2]?.trim().toLowerCase();
    const mult = multKey ? (MULTIPLIERS[multKey] ?? 1) : 1;
    const value = Math.round(numericPart * mult);
    if (value > 0) {
      results.push({
        value,
        startIndex: start,
        endIndex: end,
        raw: match[0],
      });
    }
  }

  // Pattern 3: Word number chains with multipliers ("ek lakh bees hazaar", "do hazaar paanch sau pachaas")
  const wordMultRegex =
    /\b([a-z]+)\s+(lakh|hazaar|sau)(?:\s+([a-z]+)\s+(hazaar|sau))?(?:\s+([a-z]+)\s+(sau))?(?:\s+([a-z]+))?/gi;
  for (const match of lower.matchAll(wordMultRegex)) {
    const start = match.index ?? 0;
    const n1 = WORD_NUMBERS[match[1].toLowerCase()];
    const m1 = MULTIPLIERS[match[2].toLowerCase()];
    if (!n1 || !m1) continue;

    let total = n1 * m1;
    let consumed = `${match[1]} ${match[2]}`;
    if (match[3] && match[4]) {
      const n2 = WORD_NUMBERS[match[3].toLowerCase()];
      const m2 = MULTIPLIERS[match[4].toLowerCase()];
      if (n2 && m2 && m2 < m1) {
        total += n2 * m2;
        consumed += ` ${match[3]} ${match[4]}`;
      }
    }
    if (match[5] && match[6]) {
      const n3 = WORD_NUMBERS[match[5].toLowerCase()];
      const m3 = MULTIPLIERS[match[6].toLowerCase()];
      if (n3 && m3) {
        total += n3 * m3;
        consumed += ` ${match[5]} ${match[6]}`;
      }
    }
    const tailWord = match[7]?.toLowerCase();
    if (tailWord && WORD_NUMBERS[tailWord] && WORD_NUMBERS[tailWord] < 100 && tailWord !== 'do') {
      total += WORD_NUMBERS[tailWord];
      consumed += ` ${match[7]}`;
    }

    const regexMatchedPrefix = lower
      .slice(start)
      .match(new RegExp(`^${consumed.replace(/\s+/g, '\\s+')}`, 'i'));
    const end = start + (regexMatchedPrefix ? regexMatchedPrefix[0].length : consumed.length);

    if (results.some((r) => start < r.endIndex && end > r.startIndex)) continue;

    results.push({
      value: total,
      startIndex: start,
      endIndex: end,
      raw: text.slice(start, end),
    });
  }

  // Pattern 4: Standalone multiplier ("sau", "hazaar", "lakh")
  const standaloneSauRegex = /\b(sau|hazaar|lakh)\b/gi;
  for (const match of lower.matchAll(standaloneSauRegex)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (results.some((r) => start < r.endIndex && end > r.startIndex)) continue;
    const val = MULTIPLIERS[match[1].toLowerCase()];
    if (val) {
      results.push({ value: val, startIndex: start, endIndex: end, raw: match[0] });
    }
  }

  // Pattern 5: Standalone Indian word numbers >= 10 ("pachaas", "bees", "assi") when not followed by a unit
  const wordRegex = /\b([a-z]+)\b/gi;
  for (const match of lower.matchAll(wordRegex)) {
    const start = match.index ?? 0;
    const end = start + match[0].length;
    if (results.some((r) => start < r.endIndex && end > r.startIndex)) continue;
    const val = WORD_NUMBERS[match[1].toLowerCase()];
    if (val && val >= 10) {
      const trailing = lower.slice(end);
      if (QUANTITY_UNIT_FOLLOWUP.test(trailing)) continue;
      results.push({ value: val, startIndex: start, endIndex: end, raw: match[0] });
    }
  }

  results.sort((a, b) => a.startIndex - b.startIndex);
  return results;
}

function levenshtein(a: string, b: string): number {
  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => Array(n + 1).fill(0));
  for (let i = 0; i <= m; i++) dp[i][0] = i;
  for (let j = 0; j <= n; j++) dp[0][j] = j;
  for (let i = 1; i <= m; i++) {
    for (let j = 1; j <= n; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      dp[i][j] = Math.min(dp[i - 1][j] + 1, dp[i][j - 1] + 1, dp[i - 1][j - 1] + cost);
    }
  }
  return dp[m][n];
}

function normalizeToken(token: string): string {
  return token.toLowerCase().replace(/[^a-z]/g, '');
}

export function normalizeCustomerName(str: string): string {
  return str
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
    .join(' ');
}

interface CustomerMatchResult {
  matchedCustomer: Customer | null;
  similarCustomers: Customer[];
  extractedName: string;
  isNewCustomer: boolean;
  isNameUncertain: boolean;
}

/**
 * Extracts customer names cleanly regardless of word order or trailing/leading action verbs,
 * matching exact case-insensitive customer names first, then prefix/Levenshtein fuzzy candidates.
 */
function matchCustomer(normalizedText: string, customers: Customer[]): CustomerMatchResult {
  for (const cust of customers) {
    const custLower = cust.name.toLowerCase();
    const regex = new RegExp(`\\b${custLower.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
    if (regex.test(normalizedText)) {
      return {
        matchedCustomer: cust,
        similarCustomers: [],
        extractedName: cust.name,
        isNewCustomer: false,
        isNameUncertain: false,
      };
    }
  }

  const rawTokens = normalizedText
    .replace(/[₹,]/g, ' ')
    .split(/\s+/)
    .map((t) => t.trim())
    .filter(Boolean);

  const phrases: string[] = [];
  let currentPhrase: string[] = [];
  for (const tok of rawTokens) {
    const clean = normalizeToken(tok);
    const isNumeric = /^\d+(?:\.\d+)?$/.test(tok);
    if (!clean || clean.length < 2 || isNumeric || STOP_WORDS.has(clean)) {
      if (currentPhrase.length > 0) {
        phrases.push(currentPhrase.join(' '));
        currentPhrase = [];
      }
      continue;
    }
    currentPhrase.push(clean);
    if (currentPhrase.length >= 3) {
      phrases.push(currentPhrase.join(' '));
      currentPhrase = [];
    }
  }
  if (currentPhrase.length > 0) {
    phrases.push(currentPhrase.join(' '));
  }

  const candidateTokens: string[] = [];
  for (const p of phrases) {
    if (!candidateTokens.includes(p)) candidateTokens.push(p);
    for (const part of p.split(/\s+/)) {
      if (!candidateTokens.includes(part)) candidateTokens.push(part);
    }
  }

  const scored: Array<{ customer: Customer; dist: number; token: string }> = [];
  for (const cand of candidateTokens) {
    const candNorm = normalizeToken(cand);
    for (const cust of customers) {
      const custNorm = normalizeToken(cust.name);
      const dist = levenshtein(candNorm, custNorm);
      const maxLen = Math.max(candNorm.length, custNorm.length);
      const startsSimilar =
        candNorm.length >= 3 && (custNorm.startsWith(candNorm) || candNorm.startsWith(custNorm));
      if (dist <= 2 || (startsSimilar && maxLen - Math.min(candNorm.length, custNorm.length) <= 2)) {
        scored.push({ customer: cust, dist, token: cand });
      }
    }
  }

  scored.sort((a, b) => a.dist - b.dist);

  if (scored.length > 0) {
    const uniqueSimilar: Customer[] = [];
    for (const item of scored) {
      if (!uniqueSimilar.some((c) => c.id === item.customer.id)) {
        uniqueSimilar.push(item.customer);
      }
    }
    const top = scored[0];
    return {
      matchedCustomer: top.customer,
      similarCustomers: uniqueSimilar,
      extractedName: normalizeCustomerName(top.token),
      isNewCustomer: false,
      isNameUncertain: true,
    };
  }

  if (candidateTokens.length > 0) {
    const guessed = normalizeCustomerName(candidateTokens[0]);
    return {
      matchedCustomer: null,
      similarCustomers: customers.slice(0, 4),
      extractedName: guessed,
      isNewCustomer: true,
      isNameUncertain: true,
    };
  }

  return {
    matchedCustomer: null,
    similarCustomers: customers.slice(0, 4),
    extractedName: '',
    isNewCustomer: false,
    isNameUncertain: true,
  };
}

function detectPaymentMode(normalized: string): PaymentMode {
  if (
    /\b(upi|gpay|google\s*pay|phonepe|phone\s*pe|paytm|bhim|online|qr|scan|neft|imps)\b/i.test(
      normalized,
    )
  ) {
    return 'upi';
  }
  if (/\b(cash|nagad|rokda)\b/i.test(normalized)) {
    return 'cash';
  }
  return 'unspecified';
}

function detectEntryType(normalized: string): { entryType: EntryType | null; uncertain: boolean } {
  const hasCreditCue =
    /\b(udhaar|credit|khata|khate|baaki\s+(?:rakhna|likh|karo)|due\s+likh)\b/i.test(
      normalized,
    );
  const hasPaymentWord =
    /\b(jama|vasool|paid|received|payment|wapas|clear|settled|chuka|bheja|mila|mile|mili|aaya|aaye|aayi)\b/i.test(
      normalized,
    );
  const hasUpiOrCash = /\b(cash|nagad|upi|gpay|phonepe|paytm|bhim|online)\b/i.test(normalized);

  const hasNe = /\bne\b/i.test(normalized);
  const hasKo = /\bko\b/i.test(normalized);
  const hasSe = /\bse\b/i.test(normalized);
  const hasDiya = /\b(diya|diye|di)\b/i.test(normalized);
  const hasLiya = /\b(liya|liye|li|le\s+gaya|took|borrowed)\b/i.test(normalized);

  if (hasCreditCue && !hasPaymentWord) {
    return { entryType: 'credit_given', uncertain: false };
  }

  if (hasNe && (hasDiya || hasPaymentWord || hasUpiOrCash) && !hasLiya && !hasCreditCue) {
    return { entryType: 'payment_received', uncertain: false };
  }

  if (hasSe && (hasLiya || hasDiya || hasPaymentWord || hasUpiOrCash)) {
    return { entryType: 'payment_received', uncertain: false };
  }

  if ((hasKo && hasDiya) || (hasNe && hasLiya)) {
    return { entryType: 'credit_given', uncertain: false };
  }

  if (hasPaymentWord && !hasCreditCue) {
    return { entryType: 'payment_received', uncertain: false };
  }

  if (hasLiya && !hasSe) {
    return { entryType: 'credit_given', uncertain: false };
  }

  if (hasKo && /\bka\b/i.test(normalized) && !hasPaymentWord && !hasUpiOrCash) {
    return { entryType: 'credit_given', uncertain: false };
  }

  if (hasUpiOrCash && (hasDiya || /\b(kiya|kiye)\b/i.test(normalized)) && !hasKo) {
    return { entryType: 'payment_received', uncertain: false };
  }

  return { entryType: null, uncertain: true };
}

const ITEM_ACTION_BOUNDARY_REGEX =
  /\b(?:diya|diye|liya|liye|kiye|kiya|kardiya|kardiye|kar|karo|cash|nagad|upi|online|baaki|total|udhaar|jama|vasool|payment|paid|received|settled|hai|hain|tha|the)\b/i;

const ITEM_FILLER_TOKENS = new Set([
  'kiye',
  'kiya',
  'kardiye',
  'kardiya',
  'kar',
  'karo',
  'diya',
  'diye',
  'di',
  'liya',
  'liye',
  'li',
  'hai',
  'hain',
  'tha',
  'the',
  'thi',
  'aur',
  'ka',
  'ki',
  'ke',
  'ko',
  'se',
  'ne',
  'aaj',
  'kal',
  'udhaar',
  'cash',
  'upi',
  'online',
  'baaki',
  'total',
  'jama',
  'vasool',
  'payment',
  'paid',
  'received',
  'settled',
]);

const UNIT_PATTERN = ITEM_UNITS.join('|');
const QTY_PREFIX_PATTERN = Array.from(QUANTITY_PREFIX_WORDS).join('|');
const LEFT_QTY_WITH_UNIT_REGEX = new RegExp(
  `(?:^|\\s)((?:\\d+(?:\\.\\d+)?|${QTY_PREFIX_PATTERN})\\s+(?:${UNIT_PATTERN}))\\s*$`,
  'i',
);
const LEFT_DIGIT_ONLY_REGEX = /(?:^|\s)(\d+(?:\.\d+)?)\s*$/;

function escapeRegex(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function scanLexiconItems(stripped: string): string[] {
  const occupied: Array<{ start: number; end: number }> = [];
  const matches: Array<{ start: number; label: string }> = [];

  const isOccupied = (start: number, end: number) =>
    occupied.some((r) => start < r.end && end > r.start);

  const tryMatchTermList = (terms: readonly string[], allowContainerOnly: boolean) => {
    for (const term of terms) {
      const isContainer = CONTAINER_ONLY_ITEMS.has(term);
      if (!allowContainerOnly && isContainer) continue;
      if (allowContainerOnly && !isContainer) continue;

      const termRegex = new RegExp(`(?<![a-z0-9-])${escapeRegex(term)}(?![a-z0-9-])`, 'gi');
      for (const m of stripped.matchAll(termRegex)) {
        const itemStart = m.index ?? 0;
        const itemEnd = itemStart + m[0].length;
        if (isOccupied(itemStart, itemEnd)) continue;

        // Find nearest preceding occupied boundary so we don't steal an earlier item's tail
        const prevEnd = occupied.reduce(
          (max, r) => (r.end <= itemStart && r.end > max ? r.end : max),
          0,
        );
        const leftSlice = stripped.slice(prevEnd, itemStart);

        let qtyPrefix = '';
        let fullStart = itemStart;

        const withUnit = leftSlice.match(LEFT_QTY_WITH_UNIT_REGEX);
        if (withUnit) {
          qtyPrefix = withUnit[1].trim();
          fullStart = prevEnd + (withUnit.index ?? leftSlice.length - withUnit[0].length);
        } else if (!isContainer) {
          const digitOnly = leftSlice.match(LEFT_DIGIT_ONLY_REGEX);
          if (digitOnly) {
            qtyPrefix = digitOnly[1].trim();
            fullStart = prevEnd + (digitOnly.index ?? leftSlice.length - digitOnly[0].length);
          }
        }

        const matchedText = m[0].toLowerCase();
        const label = qtyPrefix ? `${qtyPrefix} ${matchedText}` : matchedText;
        occupied.push({ start: fullStart, end: itemEnd });
        matches.push({ start: fullStart, label });
      }
    }
  };

  // Match longest/specific items first, then non-container items, then standalone packaging items
  tryMatchTermList(MULTI_WORD_ITEMS, false);
  tryMatchTermList(SINGLE_WORD_ITEMS, false);
  tryMatchTermList(SINGLE_WORD_ITEMS, true);

  matches.sort((a, b) => a.start - b.start);
  return matches.map((m) => m.label);
}

export function extractItemsNote(
  normalized: string,
  customerName: string,
  amounts: ExtractedAmount[],
): string {
  // Strip extracted monetary spans first using original normalized indices, then customer name
  let stripped = normalized;
  const orderedAmounts = [...amounts].sort((a, b) => b.startIndex - a.startIndex);
  for (const amt of orderedAmounts) {
    stripped = stripped.slice(0, amt.startIndex) + ' ' + stripped.slice(amt.endIndex);
  }
  if (customerName) {
    stripped = stripped.replace(new RegExp(`\\b${escapeRegex(customerName)}\\b`, 'ig'), ' ');
  }
  stripped = stripped.replace(/\s+/g, ' ').trim();

  // 1. Scan Indian general-store / kirana / trade lexicon first
  const lexiconMatches = scanLexiconItems(stripped);
  if (lexiconMatches.length > 0) {
    return lexiconMatches.join(', ');
  }

  // 2. Fallback: look after "ka / ke / ki" before payment/balance/action markers
  const kaClause = stripped.match(/\b(?:ka|ke|ki)\s+(.+)$/i);
  const candidateSegment = kaClause
    ? kaClause[1].split(ITEM_ACTION_BOUNDARY_REGEX)[0]
    : stripped;

  const rawTokens = candidateSegment
    .replace(/[₹,?!.]/g, ' ')
    .split(/\s+/)
    .filter(Boolean);

  const tokens = rawTokens.filter((w, idx) => {
    if (/^\d+(?:\.\d+)?$/.test(w)) {
      const nextWord = rawTokens[idx + 1] ?? '';
      return QUANTITY_UNIT_FOLLOWUP.test(` ${nextWord}`);
    }
    const norm = normalizeToken(w);
    if (!norm || norm.length < 2) return false;
    if (ITEM_FILLER_TOKENS.has(norm) || STOP_WORDS.has(norm)) return false;
    return true;
  });

  return tokens.length > 0 && tokens.length <= 6 ? tokens.join(' ') : '';
}

function isReminderUtterance(normalized: string): boolean {
  return /\b(yaad\s+dila|reminder|remind|(?:message|whatsapp|sms)\s+bhejo)\b/i.test(
    normalized,
  );
}

function isLastTransactionQuery(normalized: string): boolean {
  return (
    /\b(pichhla|last|aakhiri|recent|previous|latest)\b/i.test(normalized) &&
    /\b(transaction|entry|hisaab|khata|payment|udhaar|batao|kya)\b/i.test(normalized)
  );
}

function isBalanceOrTotalQuery(normalized: string, hasQuestionMark: boolean): boolean {
  return (
    /\b(kitna|kitne|kitni|total|hisaab|summary|report|batao|check|balance|pending|how\s+much|what\s+is)\b/i.test(
      normalized,
    ) || hasQuestionMark
  );
}

export function buildCustomerReminder(
  customer: Customer,
  entries: LedgerEntry[],
): ReminderPayload {
  const customerEntries = entries.filter((e) => e.customerId === customer.id);
  const latestCredit = customerEntries.find((e) => e.entryType === 'credit_given');
  const latestEntry = customerEntries[0];

  let recentContext = '';
  if (latestCredit?.itemsNote) {
    recentContext = `pichhla udhaar: ${latestCredit.itemsNote}`;
  } else if (latestEntry) {
    recentContext =
      latestEntry.entryType === 'credit_given'
        ? `aakhri udhaar ${formatINR(latestEntry.amount)} (${formatRelativeDay(latestEntry.timestamp)})`
        : `aakhri payment ${formatINR(latestEntry.amount)} (${formatRelativeDay(latestEntry.timestamp)})`;
  }

  if (customer.balance <= 0) {
    const message = `Namaste ${customer.name} ji, aapka KhataBol hisaab bilkul clear hai (₹0 baaki). Dhanyavaad!`;
    return {
      customerId: customer.id,
      customerName: customer.name,
      phone: customer.phone,
      balance: customer.balance,
      message,
      spokenText: `${customer.name} ka hisaab bilkul clear hai, koi baaki nahi hai.`,
      recentContext,
    };
  }

  const contextSegment = recentContext ? ` (${recentContext})` : '';
  const message = `Namaste ${customer.name} ji, KhataBol se yaad dila rahe hain — aapke ${formatINR(customer.balance)} baaki hain${contextSegment}. Kripya suvidha anusar UPI ya cash se payment kar dein. Dhanyavaad!`;
  const spokenText = `${customer.name} ke ${customer.balance} rupaye baaki hain. Reminder message ready hai.`;

  return {
    customerId: customer.id,
    customerName: customer.name,
    phone: customer.phone,
    balance: customer.balance,
    message,
    spokenText,
    recentContext,
  };
}

export function simulateNoisyTranscript(rawText: string): string {
  const trimmed = rawText.trim();
  if (!trimmed) {
    return 'hmm... kuch paisa...';
  }
  const tokens = trimmed.split(/\s+/);
  if (tokens.length <= 2) {
    return `${tokens[0]}... shayad`;
  }
  const firstWord = tokens[0].length > 4 ? tokens[0].slice(0, -1) : tokens[0];
  const numberToken = tokens.find((t) => /\d/.test(t));
  const clippedNum = numberToken ? `${numberToken.replace(/[,]/g, '').slice(0, 2)}...` : '';
  return `${firstWord} ko kuch${clippedNum ? ` shayad ${clippedNum}` : '...'}`;
}

function buildDailySummaryAnswer(
  entries: LedgerEntry[],
  customers: Customer[],
  normalized: string,
): QueryAnswer {
  const todayEntries = entries.filter((e) => isToday(e.timestamp));
  const cashToday = todayEntries
    .filter((e) => e.entryType === 'payment_received' && e.paymentMode === 'cash')
    .reduce((sum, e) => sum + e.amount, 0);
  const upiToday = todayEntries
    .filter((e) => e.entryType === 'payment_received' && e.paymentMode === 'upi')
    .reduce((sum, e) => sum + e.amount, 0);
  const totalReceivedToday = todayEntries
    .filter((e) => e.entryType === 'payment_received')
    .reduce((sum, e) => sum + e.amount, 0);
  const udhaarToday = todayEntries
    .filter((e) => e.entryType === 'credit_given')
    .reduce((sum, e) => sum + e.amount, 0);
  const totalOutstanding = customers.reduce((sum, c) => sum + Math.max(0, c.balance), 0);

  const askingUpi = /\b(upi|online|gpay|phonepe|paytm)\b/i.test(normalized);
  const askingCash = /\b(cash|nagad)\b/i.test(normalized);
  const askingUdhaar =
    /\b(udhaar|credit|gaya|diya)\b/i.test(normalized) && !askingCash && !askingUpi;
  const askingTotalBaaki =
    /\b(baaki|pending|due)\b/i.test(normalized) && !askingCash && !askingUpi && !askingUdhaar;

  let summary = `Aaj total ${formatINR(cashToday)} cash aur ${formatINR(upiToday)} UPI aaya (kul ${formatINR(totalReceivedToday)}).`;
  let spokenText = `Aaj total ${cashToday} rupaye cash aur ${upiToday} rupaye UPI aaya hai.`;
  let highlightMetric: QueryAnswer['highlightMetric'] = 'received';

  if (askingCash && !askingUpi) {
    summary = `Aaj total ${formatINR(cashToday)} cash receive hua hai. Kul collection (Cash + UPI) ${formatINR(totalReceivedToday)} hai.`;
    spokenText = `Aaj total ${cashToday} rupaye cash aaya hai.`;
    highlightMetric = 'received';
  } else if (askingUpi && !askingCash) {
    summary = `Aaj total ${formatINR(upiToday)} UPI se receive hua hai. Kul collection ${formatINR(totalReceivedToday)} hai.`;
    spokenText = `Aaj total ${upiToday} rupaye UPI aaya hai.`;
    highlightMetric = 'received';
  } else if (askingUdhaar) {
    summary = `Aaj total ${formatINR(udhaarToday)} ka udhaar diya gaya. Sabhi customers par kul ${formatINR(totalOutstanding)} baaki hai.`;
    spokenText = `Aaj total ${udhaarToday} rupaye ka udhaar hua hai.`;
    highlightMetric = 'udhaar';
  } else if (askingTotalBaaki) {
    summary = `Sabhi customers par kul ${formatINR(totalOutstanding)} baaki hai. Aaj ${formatINR(udhaarToday)} ka naya udhaar aur ${formatINR(totalReceivedToday)} vasooli hui.`;
    spokenText = `Sabhi customers par kul ${totalOutstanding} rupaye baaki hain.`;
    highlightMetric = 'total_dues';
  }

  return {
    title: "Aaj Ka Hisaab (Today's Summary)",
    summary,
    spokenText,
    highlightMetric,
    stats: [
      { label: 'Cash Aaya', value: formatINR(cashToday), tone: 'green' },
      { label: 'UPI Aaya', value: formatINR(upiToday), tone: 'green' },
      { label: 'Udhaar Diya', value: formatINR(udhaarToday), tone: 'amber' },
      { label: 'Kul Baaki', value: formatINR(totalOutstanding), tone: 'neutral' },
    ],
  };
}

export function parseHinglishUtterance(
  rawTranscript: string,
  customers: Customer[],
  entries: LedgerEntry[],
): ParsedUtterance {
  const trimmed = rawTranscript.trim();
  const hasQuestionMark = /\?\s*$/.test(trimmed);
  const hasTrailingEllipsis = /\.\.\.\s*$/.test(trimmed);
  const hasInlineEllipsis = /\.\.\./.test(trimmed);
  const normalized = normalizeHinglishText(trimmed);

  const meaningfulChars = normalized.replace(/[^a-z0-9]/g, '');
  if (!normalized || meaningfulChars.length < 3) {
    return {
      intent: 'unclear',
      customerName: '',
      rawCustomerName: '',
      matchedCustomerId: null,
      similarCustomers: customers.slice(0, 4),
      isNewCustomer: false,
      entryType: null,
      amount: null,
      paymentMode: 'unspecified',
      itemsNote: '',
      explicitRemainingBalance: null,
      calculatedRemainingBalance: null,
      rawTranscript: trimmed,
      confidence: 'low',
      warnings: [
        'Voice bahut halki ya clear nahi thi. Mic ke paas bolkar phir try karein ya neeche edit karein.',
      ],
      uncertainFields: ['customer', 'amount', 'entryType'],
    };
  }

  const amounts = extractAmounts(normalized);
  const customerMatch = matchCustomer(normalized, customers);
  const paymentMode = detectPaymentMode(normalized);

  // PRIORITY 1: Reminder intent
  if (isReminderUtterance(normalized)) {
    if (customerMatch.matchedCustomer) {
      const cust = customerMatch.matchedCustomer;
      const reminder = buildCustomerReminder(cust, entries);
      return {
        intent: 'reminder',
        customerName: cust.name,
        rawCustomerName: customerMatch.extractedName,
        matchedCustomerId: cust.id,
        similarCustomers: customerMatch.similarCustomers,
        isNewCustomer: false,
        entryType: null,
        amount: null,
        paymentMode: 'unspecified',
        itemsNote: '',
        explicitRemainingBalance: null,
        calculatedRemainingBalance: cust.balance,
        rawTranscript: trimmed,
        confidence: customerMatch.isNameUncertain ? 'medium' : 'high',
        warnings: customerMatch.isNameUncertain
          ? [`"${customerMatch.extractedName}" se milta-julta customer ${cust.name} chuna gaya hai.`]
          : [],
        uncertainFields: customerMatch.isNameUncertain ? ['customer'] : [],
        reminder,
      };
    }

    return {
      intent: 'reminder',
      customerName: customerMatch.extractedName,
      rawCustomerName: customerMatch.extractedName,
      matchedCustomerId: null,
      similarCustomers: customerMatch.similarCustomers,
      isNewCustomer: false,
      entryType: null,
      amount: null,
      paymentMode: 'unspecified',
      itemsNote: '',
      explicitRemainingBalance: null,
      calculatedRemainingBalance: null,
      rawTranscript: trimmed,
      confidence: 'low',
      warnings: [
        customerMatch.extractedName
          ? `"${customerMatch.extractedName}" naam ka customer khata mein nahi mila. Neeche se customer chunein.`
          : 'Reminder bhejne ke liye customer ka naam batayein ya list se chunein.',
      ],
      uncertainFields: ['customer'],
    };
  }

  // PRIORITY 2: Last-transaction / history lookup intent
  if (isLastTransactionQuery(normalized) && amounts.length === 0) {
    if (customerMatch.matchedCustomer) {
      const cust = customerMatch.matchedCustomer;
      const lastEntry = entries.find((e) => e.customerId === cust.id);

      if (!lastEntry) {
        return {
          intent: 'query_last_transaction',
          customerName: cust.name,
          rawCustomerName: customerMatch.extractedName,
          matchedCustomerId: cust.id,
          similarCustomers: customerMatch.similarCustomers,
          isNewCustomer: false,
          entryType: null,
          amount: null,
          paymentMode: 'unspecified',
          itemsNote: '',
          explicitRemainingBalance: null,
          calculatedRemainingBalance: cust.balance,
          rawTranscript: trimmed,
          confidence: 'high',
          warnings: [],
          uncertainFields: [],
          queryAnswer: {
            title: `${cust.name} — Pichhla Transaction`,
            summary: `${cust.name} ka abhi tak koi transaction darj nahi hai. Current balance ${formatINR(cust.balance)} hai.`,
            spokenText: `${cust.name} ka abhi tak koi transaction nahi mila.`,
            highlightCustomerId: cust.id,
            stats: [
              {
                label: 'Running Balance',
                value: formatINR(cust.balance),
                tone: cust.balance > 0 ? 'amber' : 'green',
              },
            ],
          },
        };
      }

      const isPayment = lastEntry.entryType === 'payment_received';
      const directionLabel = isPayment ? 'Cash In (Jama)' : 'Udhaar Out';
      const modeLabel =
        lastEntry.paymentMode !== 'unspecified'
          ? ` (${lastEntry.paymentMode.toUpperCase()})`
          : '';
      const itemPart = lastEntry.itemsNote ? ` · ${lastEntry.itemsNote}` : '';
      const timeLabel = formatRelativeDay(lastEntry.timestamp);

      const summary = `${cust.name} ka pichhla transaction: ${formatINR(lastEntry.amount)} ${directionLabel}${modeLabel}${itemPart} (${timeLabel}). Abhi ${formatINR(cust.balance)} baaki hain.`;
      const spokenType = isPayment
        ? `${lastEntry.paymentMode !== 'unspecified' ? lastEntry.paymentMode + ' ' : ''}payment jama`
        : 'udhaar';
      const spokenText = `${cust.name} ka pichhla transaction ${lastEntry.amount} rupaye ka ${spokenType} tha, aur abhi ${cust.balance} rupaye baaki hain.`;

      return {
        intent: 'query_last_transaction',
        customerName: cust.name,
        rawCustomerName: customerMatch.extractedName,
        matchedCustomerId: cust.id,
        similarCustomers: customerMatch.similarCustomers,
        isNewCustomer: false,
        entryType: null,
        amount: null,
        paymentMode: 'unspecified',
        itemsNote: '',
        explicitRemainingBalance: null,
        calculatedRemainingBalance: cust.balance,
        rawTranscript: trimmed,
        confidence: customerMatch.isNameUncertain ? 'medium' : 'high',
        warnings: [],
        uncertainFields: customerMatch.isNameUncertain ? ['customer'] : [],
        queryAnswer: {
          title: `${cust.name} — Pichhla Transaction`,
          summary,
          spokenText,
          highlightCustomerId: cust.id,
          highlightEntryId: lastEntry.id,
          stats: [
            {
              label: 'Last Amount',
              value: `${isPayment ? '+' : '−'}${formatINR(lastEntry.amount)}`,
              tone: isPayment ? 'green' : 'amber',
            },
            {
              label: isPayment ? 'Cash In' : 'Udhaar Out',
              value:
                lastEntry.paymentMode !== 'unspecified'
                  ? lastEntry.paymentMode.toUpperCase()
                  : lastEntry.itemsNote || 'Recorded',
              tone: 'neutral',
            },
            {
              label: 'Running Balance',
              value: formatINR(cust.balance),
              tone: cust.balance > 0 ? 'amber' : 'green',
            },
          ],
        },
      };
    }

    return {
      intent: 'query_last_transaction',
      customerName: customerMatch.extractedName,
      rawCustomerName: customerMatch.extractedName,
      matchedCustomerId: null,
      similarCustomers: customerMatch.similarCustomers,
      isNewCustomer: false,
      entryType: null,
      amount: null,
      paymentMode: 'unspecified',
      itemsNote: '',
      explicitRemainingBalance: null,
      calculatedRemainingBalance: null,
      rawTranscript: trimmed,
      confidence: 'low',
      warnings: [
        customerMatch.extractedName
          ? `"${customerMatch.extractedName}" naam ka customer khata mein nahi mila. Neeche se customer chunein.`
          : 'Kis customer ka pichhla transaction dekhna hai? Neeche se chunein.',
      ],
      uncertainFields: ['customer'],
      queryAnswer: {
        title: 'Customer Select Karein',
        summary: customerMatch.extractedName
          ? `"${customerMatch.extractedName}" naam ka khata nahi mila. Neeche se sahi customer chunein.`
          : 'Customer clear nahi hua. Neeche list se ek tap mein chunein.',
        spokenText: 'Kripya customer ka naam list se chunein.',
        stats: [],
      },
    };
  }

  // PRIORITY 3: Balance / daily total query intent
  if (isBalanceOrTotalQuery(normalized, hasQuestionMark) && amounts.length === 0) {
    const isDailyAsk =
      /\b(aaj|today|total|cash|upi|sab|sabhi|all|gaya)\b/i.test(normalized) &&
      !customerMatch.matchedCustomer;
    if (
      isDailyAsk ||
      (!customerMatch.matchedCustomer && /\b(total|aaj|cash|upi)\b/i.test(normalized))
    ) {
      return {
        intent: 'query_daily_summary',
        customerName: '',
        rawCustomerName: '',
        matchedCustomerId: null,
        similarCustomers: [],
        isNewCustomer: false,
        entryType: null,
        amount: null,
        paymentMode,
        itemsNote: '',
        explicitRemainingBalance: null,
        calculatedRemainingBalance: null,
        rawTranscript: trimmed,
        confidence: 'high',
        warnings: [],
        uncertainFields: [],
        queryAnswer: buildDailySummaryAnswer(entries, customers, normalized),
      };
    }

    if (customerMatch.matchedCustomer) {
      const cust = customerMatch.matchedCustomer;
      const lastEntry = entries.find((e) => e.customerId === cust.id);
      const dueText =
        cust.balance > 0
          ? `${cust.name} ke ${formatINR(cust.balance)} baaki hain.`
          : cust.balance === 0
            ? `${cust.name} ka hisaab clear hai (₹0 baaki).`
            : `${cust.name} ka ${formatINR(Math.abs(cust.balance))} advance jama hai.`;
      const spokenText =
        cust.balance > 0
          ? `${cust.name} ke ${cust.balance} rupaye baaki hain.`
          : `${cust.name} ka hisaab bilkul clear hai.`;

      return {
        intent: 'query_customer_balance',
        customerName: cust.name,
        rawCustomerName: customerMatch.extractedName,
        matchedCustomerId: cust.id,
        similarCustomers: customerMatch.similarCustomers,
        isNewCustomer: false,
        entryType: null,
        amount: null,
        paymentMode: 'unspecified',
        itemsNote: '',
        explicitRemainingBalance: null,
        calculatedRemainingBalance: cust.balance,
        rawTranscript: trimmed,
        confidence: customerMatch.isNameUncertain ? 'medium' : 'high',
        warnings: customerMatch.isNameUncertain
          ? [`"${customerMatch.extractedName}" se milta-julta customer ${cust.name} dikhaya gaya hai.`]
          : [],
        uncertainFields: customerMatch.isNameUncertain ? ['customer'] : [],
        queryAnswer: {
          title: `${cust.name} — Baaki Hisaab`,
          summary: dueText,
          spokenText,
          highlightCustomerId: cust.id,
          stats: [
            {
              label: 'Current Balance',
              value: formatINR(cust.balance),
              tone: cust.balance > 0 ? 'amber' : 'green',
            },
            {
              label: 'Last Entry',
              value: lastEntry
                ? `${lastEntry.entryType === 'payment_received' ? 'Jama' : 'Udhaar'} ${formatINR(lastEntry.amount)}`
                : 'No entries yet',
              tone: 'neutral',
            },
          ],
        },
      };
    }

    return {
      intent: 'query_customer_balance',
      customerName: customerMatch.extractedName,
      rawCustomerName: customerMatch.extractedName,
      matchedCustomerId: null,
      similarCustomers: customerMatch.similarCustomers,
      isNewCustomer: true,
      entryType: null,
      amount: null,
      paymentMode: 'unspecified',
      itemsNote: '',
      explicitRemainingBalance: null,
      calculatedRemainingBalance: null,
      rawTranscript: trimmed,
      confidence: 'low',
      warnings: [
        customerMatch.extractedName
          ? `"${customerMatch.extractedName}" naam ka customer khata mein nahi mila. Neeche se customer chunein.`
          : 'Customer ka naam clear nahi hua. Neeche list se chunein.',
      ],
      uncertainFields: ['customer'],
      queryAnswer: {
        title: 'Customer Select Karein',
        summary: customerMatch.extractedName
          ? `"${customerMatch.extractedName}" naam ka koi khata nahi mila. Neeche se customer chunein.`
          : 'Customer clear nahi hua. Neeche list se ek tap mein chunein.',
        spokenText: 'Yeh customer khata mein nahi mila. List se chunein.',
        stats: [],
      },
    };
  }

  // PRIORITY 4: Credit vs. Payment entry intent
  let primaryAmount: number | null = amounts.length > 0 ? amounts[0].value : null;
  let explicitRemainingBalance: number | null = null;

  if (amounts.length >= 2) {
    const baakiKeywordRegex = /\b(baaki|remaining|balance|due|reh\s+gaya)\b/i;
    const baakiMatch = baakiKeywordRegex.exec(normalized);
    if (baakiMatch) {
      const baakiPos = baakiMatch.index;
      let closestIdx = amounts.length - 1;
      let minDist = Infinity;
      amounts.forEach((amt, idx) => {
        const dist = Math.min(Math.abs(amt.endIndex - baakiPos), Math.abs(amt.startIndex - baakiPos));
        if (dist < minDist) {
          minDist = dist;
          closestIdx = idx;
        }
      });
      explicitRemainingBalance = amounts[closestIdx].value;
      const otherAmounts = amounts.filter((_, idx) => idx !== closestIdx);
      primaryAmount = otherAmounts.length > 0 ? otherAmounts[0].value : null;
    }
  } else if (amounts.length === 1) {
    if (
      /\bbaaki\s+(?:hai|hain|bacha|reh)\b/i.test(normalized) &&
      !/\b(diya|liya|udhaar|cash|upi|online|bheja|mila|aaya|rakhna)\b/i.test(normalized)
    ) {
      explicitRemainingBalance = amounts[0].value;
      primaryAmount = null;
    }
  }

  const { entryType, uncertain: isDirectionUncertain } = detectEntryType(normalized);

  const uncertainFields: UncertainField[] = [];
  const warnings: string[] = [];

  if (!customerMatch.matchedCustomer || customerMatch.isNameUncertain) {
    uncertainFields.push('customer');
    if (customerMatch.isNameUncertain && customerMatch.matchedCustomer) {
      warnings.push(
        `Naam "${customerMatch.extractedName}" thoda alag tha — kya aapka matlab "${customerMatch.matchedCustomer.name}" tha?`,
      );
    } else if (customerMatch.isNewCustomer && customerMatch.extractedName) {
      warnings.push(
        `"${customerMatch.extractedName}" naya customer lag raha hai. Naya khata banayein ya existing customer chunein.`,
      );
    } else {
      warnings.push('Customer ka naam clear nahi hua — neeche se select ya type karein.');
    }
  }

  if (primaryAmount === null || primaryAmount <= 0) {
    uncertainFields.push('amount');
    warnings.push('Amount samajh nahi aaya — kripya rakam (₹) daalein.');
  } else if (
    /\b(shayad|lagbhag|kuch|approx|maybe)\b/i.test(normalized) ||
    hasTrailingEllipsis ||
    (primaryAmount < 10 && hasInlineEllipsis)
  ) {
    uncertainFields.push('amount');
    warnings.push(
      'Amount adhura ya uncertain lag raha hai — save karne se pehle ₹ rakam verify/confirm karein.',
    );
  } else if (primaryAmount > LARGE_AMOUNT_THRESHOLD) {
    uncertainFields.push('amount');
    warnings.push(
      `Badi rakam (${formatINR(primaryAmount)}) — save karne se pehle ek baar verify/confirm karein.`,
    );
  }

  if (isDirectionUncertain || entryType === null) {
    uncertainFields.push('entryType');
    warnings.push('Yeh "Udhaar Out" hai ya "Cash In"? Neeche ek tap mein chunein.');
  }

  const existingBalance = customerMatch.matchedCustomer ? customerMatch.matchedCustomer.balance : 0;
  let calculatedRemainingBalance: number | null = null;
  if (explicitRemainingBalance !== null) {
    calculatedRemainingBalance = explicitRemainingBalance;
  } else if (primaryAmount !== null && entryType !== null) {
    calculatedRemainingBalance =
      entryType === 'credit_given'
        ? existingBalance + primaryAmount
        : existingBalance - primaryAmount;
  }

  const resolvedCustomerName = customerMatch.matchedCustomer
    ? customerMatch.matchedCustomer.name
    : customerMatch.extractedName;

  const itemsNote = extractItemsNote(normalized, resolvedCustomerName, amounts);

  const confidence: 'high' | 'medium' | 'low' =
    uncertainFields.length === 0
      ? 'high'
      : uncertainFields.length === 1 && primaryAmount !== null
        ? 'medium'
        : 'low';

  return {
    intent: 'transaction',
    customerName: resolvedCustomerName,
    rawCustomerName: customerMatch.extractedName,
    matchedCustomerId: customerMatch.matchedCustomer?.id ?? null,
    similarCustomers: customerMatch.similarCustomers,
    isNewCustomer: customerMatch.isNewCustomer,
    entryType,
    amount: primaryAmount,
    paymentMode,
    itemsNote,
    explicitRemainingBalance,
    calculatedRemainingBalance,
    rawTranscript: trimmed,
    confidence,
    warnings,
    uncertainFields,
  };
}
