import { describe, expect, it } from 'vitest';
import { createSeedState } from '../data/seedData';
import { formatINR } from './formatters';
import {
  LARGE_AMOUNT_THRESHOLD,
  normalizeHinglishText,
  parseConfirmationVoiceReply,
  parseHinglishUtterance,
  shouldAutoSaveTransaction,
  simulateNoisyTranscript,
  toStructuredLedgerJson,
} from './intentParser';
import { buildConfirmationSpeech, classifySpeechError } from './speechEngine';

describe('intentParser & normalization', () => {
  const seed = createSeedState();

  it('parses cash payment with explicit remaining balance', () => {
    const res = parseHinglishUtterance(
      'Ramesh ne aaj 2,000 cash diya, 5,500 baaki hai',
      seed.customers,
      seed.entries,
    );
    expect(toStructuredLedgerJson(res)).toEqual({
      customer_name: 'Ramesh',
      entry_type: 'payment_received',
      amount: 2000,
      payment_mode: 'cash',
      items_note: '',
      remaining_balance: 5500,
    });
    expect(res.matchedCustomerId).toBe('cust-ramesh');
    expect(res.confidence).toBe('high');
  });

  it('parses udhaar credit with items note and calculates balance', () => {
    const res = parseHinglishUtterance(
      'Suresh ko 450 ka dal-chawal udhaar',
      seed.customers,
      seed.entries,
    );
    expect(toStructuredLedgerJson(res)).toEqual({
      customer_name: 'Suresh',
      entry_type: 'credit_given',
      amount: 450,
      payment_mode: 'unspecified',
      items_note: 'dal-chawal',
      remaining_balance: 1650,
    });
    expect(res.confidence).toBe('high');
  });

  it('parses "Kavita se 1,500 UPI aaya" accurately', () => {
    const res = parseHinglishUtterance(
      'Kavita se 1,500 UPI aaya',
      seed.customers,
      seed.entries,
    );
    expect(toStructuredLedgerJson(res)).toEqual({
      customer_name: 'Kavita',
      entry_type: 'payment_received',
      amount: 1500,
      payment_mode: 'upi',
      items_note: '',
      remaining_balance: 1900,
    });
  });

  it('parses spoken Hindi numbers + item quantities without confusing item qty as INR', () => {
    const res = parseHinglishUtterance(
      'Manoj ko do hazaar ka 20 box led bulb udhaar',
      seed.customers,
      seed.entries,
    );
    expect(toStructuredLedgerJson(res)).toEqual({
      customer_name: 'Manoj',
      entry_type: 'credit_given',
      amount: 2000,
      payment_mode: 'unspecified',
      items_note: '20 box led bulb',
      remaining_balance: 2000,
    });
  });

  it('supports standalone Indian number words from ek through sau', () => {
    const fifty = parseHinglishUtterance(
      'Suresh ko pachaas udhaar',
      seed.customers,
      seed.entries,
    );
    expect(fifty.amount).toBe(50);
    expect(fifty.entryType).toBe('credit_given');

    const hundred = parseHinglishUtterance(
      'Ramesh ne sau cash diya',
      seed.customers,
      seed.entries,
    );
    expect(hundred.amount).toBe(100);
    expect(hundred.entryType).toBe('payment_received');

    const eighty = parseHinglishUtterance(
      'Manoj ko assi rupaye udhaar',
      seed.customers,
      seed.entries,
    );
    expect(eighty.amount).toBe(80);
  });

  it('maps "online", "jama", "vasool", and "baki rakhna" cues properly', () => {
    const onlineRes = parseHinglishUtterance(
      'Ramesh ne paanch sau online bheja',
      seed.customers,
      seed.entries,
    );
    expect(onlineRes.entryType).toBe('payment_received');
    expect(onlineRes.paymentMode).toBe('upi');
    expect(onlineRes.amount).toBe(500);

    const vasoolRes = parseHinglishUtterance(
      'Kavita se 500 vasool',
      seed.customers,
      seed.entries,
    );
    expect(vasoolRes.entryType).toBe('payment_received');
    expect(vasoolRes.amount).toBe(500);

    const bakiRakhnaRes = parseHinglishUtterance(
      'Suresh ne 800 baki rakha',
      seed.customers,
      seed.entries,
    );
    expect(bakiRakhnaRes.entryType).toBe('credit_given');
    expect(bakiRakhnaRes.amount).toBe(800);
  });

  it('normalizes multi-word new shop/person names', () => {
    const res = parseHinglishUtterance(
      'sharma kirana ko 1,200 ka udhaar',
      seed.customers,
      seed.entries,
    );
    expect(res.customerName).toBe('Sharma Kirana');
    expect(res.isNewCustomer).toBe(true);
    expect(res.entryType).toBe('credit_given');
    expect(res.amount).toBe(1200);
  });

  it('answers daily cash, daily udhaar, and customer balance queries accurately', () => {
    const cashQuery = parseHinglishUtterance(
      'Aaj total kitna cash aaya?',
      seed.customers,
      seed.entries,
    );
    expect(cashQuery.intent).toBe('query_daily_summary');
    expect(cashQuery.queryAnswer?.summary).toContain('650');

    const udhaarQuery = parseHinglishUtterance(
      'Aaj total udhaar kitna hua?',
      seed.customers,
      seed.entries,
    );
    expect(udhaarQuery.intent).toBe('query_daily_summary');
    expect(udhaarQuery.queryAnswer?.summary).toContain('1,900');

    const custQuery = parseHinglishUtterance(
      'Suresh ka kitna baaki hai?',
      seed.customers,
      seed.entries,
    );
    expect(custQuery.intent).toBe('query_customer_balance');
    expect(custQuery.queryAnswer?.highlightCustomerId).toBe('cust-suresh');
  });

  it('generates spoken due reminders across varied phrasing orders', () => {
    const rem1 = parseHinglishUtterance('yaad dilao Ramesh ko', seed.customers, seed.entries);
    expect(rem1.intent).toBe('reminder');
    expect(rem1.reminder?.customerId).toBe('cust-ramesh');
    expect(rem1.reminder?.balance).toBe(7500);

    const rem2 = parseHinglishUtterance('Suresh ko yaad dilana', seed.customers, seed.entries);
    expect(rem2.intent).toBe('reminder');
    expect(rem2.reminder?.customerId).toBe('cust-suresh');

    const rem3 = parseHinglishUtterance('send karo reminder Kavita ko', seed.customers, seed.entries);
    expect(rem3.intent).toBe('reminder');
    expect(rem3.reminder?.customerId).toBe('cust-kavita');

    const unknown = parseHinglishUtterance('Vikram ko reminder bhejo', seed.customers, seed.entries);
    expect(unknown.intent).toBe('reminder');
    expect(unknown.customerName).toBe('Vikram');
    expect(unknown.matchedCustomerId).toBeNull();
  });

  it('looks up customer last transaction and handles missing customer fallback', () => {
    const rameshLast = parseHinglishUtterance(
      'Ramesh ka pichhla transaction kya tha?',
      seed.customers,
      seed.entries,
    );
    expect(rameshLast.intent).toBe('query_last_transaction');
    expect(rameshLast.queryAnswer?.highlightEntryId).toBe('entry-seed-1');

    const lastOfKavita = parseHinglishUtterance(
      'last entry of Kavita',
      seed.customers,
      seed.entries,
    );
    expect(lastOfKavita.intent).toBe('query_last_transaction');
    expect(lastOfKavita.queryAnswer?.highlightEntryId).toBe('entry-seed-2');

    const missing = parseHinglishUtterance(
      'pichhla transaction kya tha?',
      seed.customers,
      seed.entries,
    );
    expect(missing.intent).toBe('query_last_transaction');
    expect(missing.uncertainFields).toContain('customer');
  });

  it('handles noisy, empty, and normalized edge cases cleanly', () => {
    expect(normalizeHinglishText('Ramesh ko 2,000 udhar, 500 baki!')).toBe(
      'ramesh ko 2,000 udhaar 500 baaki',
    );
    const degraded = simulateNoisyTranscript('Ramesh ne aaj 2,000 cash diya');
    const noisyParsed = parseHinglishUtterance(degraded, seed.customers, seed.entries);
    expect(noisyParsed.confidence).toBe('low');

    const empty = parseHinglishUtterance('', seed.customers, seed.entries);
    expect(empty.intent).toBe('unclear');
    expect(empty.confidence).toBe('low');
  });

  it('guards INR formatting against NaN/Infinity and classifies speech errors cleanly', () => {
    expect(formatINR(Number.NaN)).toBe('₹0');
    expect(formatINR(Number.POSITIVE_INFINITY)).toBe('₹0');
    expect(formatINR(7500)).toBe('₹7,500');

    expect(classifySpeechError('network').requiresFallback).toBe(true);
    expect(classifySpeechError('not-allowed').kind).toBe('permission-denied');
    expect(classifySpeechError('no-speech').kind).toBe('no-speech');

    const speech = buildConfirmationSpeech({
      rawTranscript: 'Ramesh paid 2000 cash',
      customerName: 'Ramesh',
      entryType: 'payment_received',
      amount: 2000,
      paymentMode: 'cash',
      remainingBalance: 5500,
    });
    expect(speech.text).toContain('Saved 2000 rupees');
  });

  it('auto-saves clear entries and requires confirmation for uncertain, new, or large entries', () => {
    const clearEntry = parseHinglishUtterance(
      'Ramesh ne aaj 2,000 cash diya, 5,500 baaki hai',
      seed.customers,
      seed.entries,
    );
    expect(shouldAutoSaveTransaction(clearEntry, 0.92)).toEqual({ autoSave: true });
    expect(shouldAutoSaveTransaction(clearEntry, 0.35)).toEqual({
      autoSave: false,
      reason: 'low-speech-confidence',
    });

    const newCustomerEntry = parseHinglishUtterance(
      'Vikram ko 500 udhaar',
      seed.customers,
      seed.entries,
    );
    expect(shouldAutoSaveTransaction(newCustomerEntry).autoSave).toBe(false);

    const ambiguousEntry = parseHinglishUtterance(
      'Ramesh 500',
      seed.customers,
      seed.entries,
    );
    expect(shouldAutoSaveTransaction(ambiguousEntry).autoSave).toBe(false);

    const largeEntry = parseHinglishUtterance(
      `Ramesh ko ${LARGE_AMOUNT_THRESHOLD + 5000} udhaar`,
      seed.customers,
      seed.entries,
    );
    expect(largeEntry.uncertainFields).toContain('amount');
    expect(shouldAutoSaveTransaction(largeEntry).autoSave).toBe(false);
  });

  it('parses confirmation sheet voice replies ("confirm"/"haan" vs "cancel"/"nahi")', () => {
    expect(parseConfirmationVoiceReply('confirm')).toBe('confirm');
    expect(parseConfirmationVoiceReply('Haan ji, save kar do')).toBe('confirm');
    expect(parseConfirmationVoiceReply('cancel')).toBe('cancel');
    expect(parseConfirmationVoiceReply('Nahi, ruko')).toBe('cancel');
    expect(parseConfirmationVoiceReply('Ramesh ko 500 udhaar')).toBeNull();
  });

  it('extracts kirana/trade items cleanly without "kiye" or stray verbs', () => {
    const chawalSabun = parseHinglishUtterance(
      'Ramesh ko 650 ka 5 kg chawal aur sabun kiye',
      seed.customers,
      seed.entries,
    );
    expect(chawalSabun.entryType).toBe('credit_given');
    expect(chawalSabun.amount).toBe(650);
    expect(chawalSabun.itemsNote).toBe('5 kg chawal, sabun');
    expect(chawalSabun.itemsNote).not.toContain('kiye');

    const dalChawal = parseHinglishUtterance(
      'Suresh ko 450 ka dal-chawal udhaar',
      seed.customers,
      seed.entries,
    );
    expect(dalChawal.itemsNote).toBe('dal-chawal');

    const cashOnly = parseHinglishUtterance(
      'Manoj ne 1,200 cash diya',
      seed.customers,
      seed.entries,
    );
    expect(cashOnly.entryType).toBe('payment_received');
    expect(cashOnly.amount).toBe(1200);
    expect(cashOnly.paymentMode).toBe('cash');
    expect(cashOnly.itemsNote).toBe('');

    const multiItems = parseHinglishUtterance(
      'Kavita ko 350 ka 2 kg chawal, 1 packet chai patti udhaar',
      seed.customers,
      seed.entries,
    );
    expect(multiItems.itemsNote).toBe('2 kg chawal, 1 packet chai patti');

    const halfKg = parseHinglishUtterance(
      'Ramesh ko 250 ka aadha kilo paneer aur 3 bottle cold drink kiye',
      seed.customers,
      seed.entries,
    );
    expect(halfKg.itemsNote).toBe('aadha kilo paneer, 3 bottle cold drink');

    const fallbackItem = parseHinglishUtterance(
      'Suresh ko 300 ka steel thali kiye',
      seed.customers,
      seed.entries,
    );
    expect(fallbackItem.itemsNote).toBe('steel thali');
  });
});
