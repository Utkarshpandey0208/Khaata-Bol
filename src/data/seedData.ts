import { Customer, LedgerEntry, LedgerState } from '../types/ledger';

export interface SamplePhrase {
  id: string;
  label: string;
  text: string;
  category: 'payment' | 'credit' | 'query' | 'edge';
}

export const SAMPLE_PHRASES: SamplePhrase[] = [
  {
    id: 'ramesh-cash',
    label: 'Cash + Baaki',
    text: 'Ramesh ne aaj 2,000 cash diya, 5,500 baaki hai',
    category: 'payment',
  },
  {
    id: 'suresh-udhaar',
    label: 'Udhaar + Items',
    text: 'Suresh ko 450 ka dal-chawal udhaar',
    category: 'credit',
  },
  {
    id: 'kavita-upi',
    label: 'UPI Vasooli',
    text: 'Kavita se 1,500 UPI aaya',
    category: 'payment',
  },
  {
    id: 'reminder-ramesh',
    label: 'Send Reminder',
    text: 'Ramesh ko yaad dilaao',
    category: 'query',
  },
  {
    id: 'last-kavita',
    label: 'Last Entry',
    text: 'Kavita ka last entry batao',
    category: 'query',
  },
  {
    id: 'query-cash',
    label: 'Daily Cash',
    text: 'Aaj total kitna cash aaya?',
    category: 'query',
  },
  {
    id: 'query-udhaar',
    label: 'Daily Udhaar',
    text: 'Aaj total udhaar kitna hua?',
    category: 'query',
  },
  {
    id: 'query-suresh',
    label: 'Suresh Baaki',
    text: 'Suresh ka kitna baaki hai?',
    category: 'query',
  },
  {
    id: 'noisy-edge',
    label: 'Ambiguous',
    text: 'Rames ko kuch paise... shayad 300',
    category: 'edge',
  },
];

function todayAt(hours: number, minutes: number): string {
  const d = new Date();
  d.setHours(hours, minutes, 0, 0);
  return d.toISOString();
}

export function createSeedState(): LedgerState {
  const customers: Customer[] = [
    {
      id: 'cust-ramesh',
      name: 'Ramesh',
      phone: '+91 98201 44321',
      balance: 7500,
    },
    {
      id: 'cust-suresh',
      name: 'Suresh',
      phone: '+91 98204 11890',
      balance: 1200,
    },
    {
      id: 'cust-kavita',
      name: 'Kavita',
      phone: '+91 98192 77654',
      balance: 3400,
    },
    {
      id: 'cust-manoj',
      name: 'Manoj',
      phone: '+91 97650 33112',
      balance: 0,
    },
  ];

  const entries: LedgerEntry[] = [
    {
      id: 'entry-seed-1',
      customerId: 'cust-ramesh',
      customerName: 'Ramesh',
      entryType: 'credit_given',
      amount: 1500,
      paymentMode: 'unspecified',
      itemsNote: 'Atta 10kg, Tel 5L',
      rawTranscript: 'Ramesh ko 1500 ka atta aur tel udhaar diya',
      timestamp: todayAt(11, 20),
      remainingBalance: 7500,
    },
    {
      id: 'entry-seed-2',
      customerId: 'cust-kavita',
      customerName: 'Kavita',
      entryType: 'payment_received',
      amount: 1000,
      paymentMode: 'upi',
      itemsNote: 'Part payment',
      rawTranscript: 'Kavita ne 1000 UPI kiya',
      timestamp: todayAt(10, 45),
      remainingBalance: 3400,
    },
    {
      id: 'entry-seed-3',
      customerId: 'cust-suresh',
      customerName: 'Suresh',
      entryType: 'credit_given',
      amount: 400,
      paymentMode: 'unspecified',
      itemsNote: 'Chini, Chai Patti',
      rawTranscript: 'Suresh ko 400 ka chini chai patti udhaar',
      timestamp: todayAt(9, 30),
      remainingBalance: 1200,
    },
    {
      id: 'entry-seed-4',
      customerId: 'cust-manoj',
      customerName: 'Manoj',
      entryType: 'payment_received',
      amount: 650,
      paymentMode: 'cash',
      itemsNote: 'Hisaab clear',
      rawTranscript: 'Manoj ne 650 cash diya, hisaab clear',
      timestamp: todayAt(8, 50),
      remainingBalance: 0,
    },
  ];

  return { customers, entries };
}
