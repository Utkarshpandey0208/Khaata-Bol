export type EntryType = 'credit_given' | 'payment_received';

export type PaymentMode = 'cash' | 'upi' | 'unspecified';

export interface Customer {
  id: string;
  name: string;
  phone: string;
  balance: number;
}

export interface LedgerEntry {
  id: string;
  customerId: string;
  customerName: string;
  entryType: EntryType;
  amount: number;
  paymentMode: PaymentMode;
  itemsNote: string;
  rawTranscript: string;
  timestamp: string;
  remainingBalance: number;
}

export type ParseIntent =
  | 'transaction'
  | 'query_customer_balance'
  | 'query_daily_summary'
  | 'query_last_transaction'
  | 'reminder'
  | 'unclear';

export type UncertainField = 'customer' | 'amount' | 'entryType';

export interface QueryAnswer {
  title: string;
  summary: string;
  spokenText: string;
  highlightCustomerId?: string;
  highlightEntryId?: string;
  highlightMetric?: 'received' | 'udhaar' | 'total_dues';
  stats: Array<{ label: string; value: string; tone?: 'neutral' | 'green' | 'amber' }>;
}

export interface ReminderPayload {
  customerId: string | null;
  customerName: string;
  phone: string;
  balance: number;
  message: string;
  spokenText: string;
  recentContext: string;
}

export interface ParsedUtterance {
  intent: ParseIntent;
  customerName: string;
  rawCustomerName: string;
  matchedCustomerId: string | null;
  similarCustomers: Customer[];
  isNewCustomer: boolean;
  entryType: EntryType | null;
  amount: number | null;
  paymentMode: PaymentMode;
  itemsNote: string;
  explicitRemainingBalance: number | null;
  calculatedRemainingBalance: number | null;
  rawTranscript: string;
  confidence: 'high' | 'medium' | 'low';
  warnings: string[];
  uncertainFields: UncertainField[];
  queryAnswer?: QueryAnswer;
  reminder?: ReminderPayload;
}

export interface LedgerState {
  customers: Customer[];
  entries: LedgerEntry[];
}
