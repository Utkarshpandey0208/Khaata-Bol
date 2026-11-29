import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Code2,
  Edit3,
  Mic,
  UserPlus,
  X,
  RefreshCw,
} from 'lucide-react';
import { Customer, EntryType, ParsedUtterance, PaymentMode } from '../types/ledger';
import { formatINR } from '../utils/formatters';

interface ConfirmationCardProps {
  parsed: ParsedUtterance;
  customers: Customer[];
  speechSupported?: boolean;
  isListeningReply?: boolean;
  liveReplyTranscript?: string;
  onVoiceReplyToggle?: () => void;
  onRetryMic?: () => void;
  onConfirm: (payload: {
    customerId: string | null;
    customerName: string;
    entryType: EntryType;
    amount: number;
    paymentMode: PaymentMode;
    itemsNote: string;
    rawTranscript: string;
    remainingBalance: number;
  }) => void;
  onReparse: (newTranscript: string) => void;
  onCancel: () => void;
}

const QUICK_AMOUNTS = [100, 200, 500, 1000, 2000];

export const ConfirmationCard: React.FC<ConfirmationCardProps> = ({
  parsed,
  customers,
  speechSupported = false,
  isListeningReply = false,
  liveReplyTranscript = '',
  onVoiceReplyToggle,
  onRetryMic,
  onConfirm,
  onReparse,
  onCancel,
}) => {
  const [isEditing, setIsEditing] = useState(
    parsed.confidence !== 'high' || parsed.uncertainFields.length > 0,
  );
  const [selectedCustomerId, setSelectedCustomerId] = useState<string | null>(
    parsed.matchedCustomerId,
  );
  const [customerName, setCustomerName] = useState<string>(parsed.customerName);
  const [entryType, setEntryType] = useState<EntryType | null>(parsed.entryType);
  const [amountInput, setAmountInput] = useState<string>(
    parsed.amount !== null ? String(parsed.amount) : '',
  );
  const [amountVerified, setAmountVerified] = useState<boolean>(
    !parsed.uncertainFields.includes('amount') && parsed.amount !== null,
  );
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(parsed.paymentMode);
  const [itemsNote, setItemsNote] = useState<string>(parsed.itemsNote);
  const [transcriptDraft, setTranscriptDraft] = useState<string>(parsed.rawTranscript);
  const [useExplicitBalance, setUseExplicitBalance] = useState<boolean>(
    parsed.explicitRemainingBalance !== null,
  );
  const [showJson, setShowJson] = useState(false);

  useEffect(() => {
    setIsEditing(parsed.confidence !== 'high' || parsed.uncertainFields.length > 0);
    setSelectedCustomerId(parsed.matchedCustomerId);
    setCustomerName(parsed.customerName);
    setEntryType(parsed.entryType);
    setAmountInput(parsed.amount !== null ? String(parsed.amount) : '');
    setAmountVerified(!parsed.uncertainFields.includes('amount') && parsed.amount !== null);
    setPaymentMode(parsed.paymentMode);
    setItemsNote(parsed.itemsNote);
    setTranscriptDraft(parsed.rawTranscript);
    setUseExplicitBalance(parsed.explicitRemainingBalance !== null);
  }, [parsed]);

  const numericAmount = Number(amountInput.replace(/,/g, '').trim());
  const validAmount =
    Number.isFinite(numericAmount) && numericAmount > 0 ? Math.round(numericAmount) : null;

  const activeCustomer = customers.find((c) => c.id === selectedCustomerId) ?? null;
  const existingBalance = activeCustomer ? activeCustomer.balance : 0;

  const computedBalance =
    validAmount !== null && entryType !== null
      ? entryType === 'credit_given'
        ? existingBalance + validAmount
        : existingBalance - validAmount
      : existingBalance;

  const finalRemainingBalance =
    useExplicitBalance && parsed.explicitRemainingBalance !== null
      ? parsed.explicitRemainingBalance
      : computedBalance;

  const customerMissing = !selectedCustomerId && !customerName.trim();
  const showCustomerHighlight = parsed.uncertainFields.includes('customer') || customerMissing;
  const showAmountHighlight =
    (parsed.uncertainFields.includes('amount') && !amountVerified) || validAmount === null;
  const showDirectionHighlight = parsed.uncertainFields.includes('entryType') && entryType === null;

  const needsAmountVerify = validAmount !== null && !amountVerified;
  const canSave =
    Boolean(customerName.trim()) && validAmount !== null && entryType !== null && amountVerified;

  const chipCustomers =
    parsed.similarCustomers.length > 0 ? parsed.similarCustomers : customers.slice(0, 4);

  const rawSpokenNewName =
    parsed.rawCustomerName &&
    !customers.some((c) => c.name.toLowerCase() === parsed.rawCustomerName.toLowerCase())
      ? parsed.rawCustomerName
      : !customers.some((c) => c.name.toLowerCase() === customerName.trim().toLowerCase()) &&
          customerName.trim()
        ? customerName.trim()
        : '';

  const handleSelectCustomerChip = (cust: Customer) => {
    setSelectedCustomerId(cust.id);
    setCustomerName(cust.name);
  };

  const handleChooseNewCustomer = (nameToUse: string) => {
    setSelectedCustomerId(null);
    setCustomerName(nameToUse);
  };

  const handleQuickAmount = (amt: number) => {
    setAmountInput(String(amt));
    setAmountVerified(true);
  };

  const handleSubmit = () => {
    if (!canSave || validAmount === null || entryType === null) return;
    onConfirm({
      customerId: selectedCustomerId,
      customerName: customerName.trim(),
      entryType,
      amount: validAmount,
      paymentMode,
      itemsNote: itemsNote.trim(),
      rawTranscript: transcriptDraft.trim() || parsed.rawTranscript,
      remainingBalance: finalRemainingBalance,
    });
  };

  const confidenceBadge =
    parsed.confidence === 'high'
      ? {
          label: 'Ready',
          cls: 'bg-emerald-50 text-[#059669] border-emerald-200 dark:bg-emerald-500/15 dark:text-[#34D399] dark:border-emerald-500/30',
        }
      : parsed.confidence === 'medium'
        ? {
            label: 'Check Field',
            cls: 'bg-amber-50 text-[#B45309] border-amber-200 dark:bg-amber-500/15 dark:text-[#FBBF24] dark:border-amber-500/30',
          }
        : {
            label: 'Needs Review',
            cls: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-500/15 dark:text-rose-300 dark:border-rose-500/30',
          };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 dark:bg-black/70 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onCancel}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Confirm ledger entry"
        className="w-full max-w-[430px] bg-white dark:bg-[#161B22] rounded-t-[24px] sm:rounded-[24px] shadow-2xl border border-[#E5E7EB] dark:border-[#262C36] max-h-[90vh] flex flex-col overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-[#2C3340]" />
        </div>

        <div className="px-5 py-2.5 border-b border-[#E5E7EB]/80 dark:border-[#262C36] flex items-center justify-between gap-2 shrink-0">
          <div className="flex items-center gap-2">
            <span className="text-sm font-bold text-[#0F172A] dark:text-[#F1F5F9]">Confirm Entry</span>
            <span
              className={`text-[10px] font-semibold px-2 py-0.5 rounded-full border ${confidenceBadge.cls}`}
            >
              {confidenceBadge.label}
            </span>
          </div>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setShowJson((prev) => !prev)}
              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-1 rounded-lg border cursor-pointer ${
                showJson
                  ? 'bg-[#0D9488] text-white border-[#0D9488]'
                  : 'bg-[#F6F7F9] dark:bg-[#222832] border-[#E5E7EB] dark:border-[#2C3340] text-[#475569] dark:text-slate-300'
              }`}
              title="Inspect parsed JSON"
            >
              <Code2 className="w-3 h-3" />
              <span>JSON</span>
            </button>
            <button
              type="button"
              onClick={() => setIsEditing((prev) => !prev)}
              className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-lg border cursor-pointer ${
                isEditing
                  ? 'bg-[#0F172A] dark:bg-[#F1F5F9] text-white dark:text-[#0F172A] border-[#0F172A] dark:border-[#F1F5F9]'
                  : 'bg-[#F6F7F9] dark:bg-[#222832] border-[#E5E7EB] dark:border-[#2C3340] text-[#0F172A] dark:text-slate-200'
              }`}
            >
              <Edit3 className="w-3 h-3" />
              <span>{isEditing ? 'Compact' : 'Edit'}</span>
            </button>
            <button
              type="button"
              onClick={onCancel}
              aria-label="Cancel"
              className="p-1.5 rounded-lg text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white hover:bg-[#F6F7F9] dark:hover:bg-[#222832] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-4 sm:p-5 space-y-3 overflow-y-auto">
          <div className="bg-[#F6F7F9] dark:bg-[#0E1116] rounded-2xl px-3.5 py-2.5 border border-[#E5E7EB] dark:border-[#262C36]">
            <div className="flex items-center justify-between gap-2 mb-0.5">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-400">
                Live / Raw Transcript
              </span>
              {transcriptDraft !== parsed.rawTranscript && transcriptDraft.trim() && (
                <button
                  type="button"
                  onClick={() => onReparse(transcriptDraft)}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0D9488] dark:text-teal-400 cursor-pointer"
                >
                  <RefreshCw className="w-3 h-3" />
                  <span>Re-parse</span>
                </button>
              )}
            </div>
            {isEditing ? (
              <input
                type="text"
                value={transcriptDraft}
                onChange={(e) => setTranscriptDraft(e.target.value)}
                placeholder="Partial or noisy transcript..."
                className="w-full text-xs bg-white dark:bg-[#161B22] border border-[#E5E7EB] dark:border-[#2C3340] rounded-xl px-2.5 py-1.5 text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-[#0D9488] mt-1"
              />
            ) : (
              <p className="text-xs text-[#475569] dark:text-slate-300 italic truncate">
                {parsed.rawTranscript ? `“${parsed.rawTranscript}”` : '(Empty / no speech detected)'}
              </p>
            )}
          </div>

          {parsed.warnings.length > 0 && (
            <div className="bg-amber-50 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 rounded-2xl p-3 space-y-2">
              <div className="space-y-1">
                {parsed.warnings.map((w, i) => (
                  <div
                    key={i}
                    className="flex items-start gap-2 text-xs text-[#92400E] dark:text-amber-200 font-medium"
                  >
                    <AlertTriangle className="w-3.5 h-3.5 text-[#D97706] dark:text-[#FBBF24] shrink-0 mt-0.5" />
                    <span>{w}</span>
                  </div>
                ))}
              </div>
              {speechSupported && onRetryMic && parsed.confidence === 'low' && (
                <button
                  type="button"
                  onClick={onRetryMic}
                  className="inline-flex items-center gap-1.5 text-xs font-bold px-3 py-1.5 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-white cursor-pointer"
                >
                  <Mic className="w-3.5 h-3.5" />
                  <span>Repeat Closer to Mic</span>
                </button>
              )}
            </div>
          )}

          {/* Customer Block */}
          <div
            className={`rounded-2xl p-3 border transition-colors ${
              showCustomerHighlight
                ? 'border-[#D97706] bg-amber-50/40 dark:bg-amber-500/10 ring-2 ring-amber-200/70 dark:ring-amber-500/25'
                : 'border-[#E5E7EB] dark:border-[#262C36] bg-white dark:bg-[#0E1116]/60'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-400">
                Customer {showCustomerHighlight && <span className="text-[#D97706] dark:text-[#FBBF24]">· Verify</span>}
              </span>
              {selectedCustomerId ? (
                <span className="text-[11px] font-medium text-[#475569] dark:text-slate-400 tabular-nums">
                  Current:{' '}
                  <strong className="text-[#0F172A] dark:text-[#F1F5F9]">
                    {formatINR(existingBalance)}
                  </strong>
                </span>
              ) : customerName.trim() ? (
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-[#0D9488] dark:text-teal-300 bg-teal-50 dark:bg-teal-500/15 px-2 py-0.5 rounded-full border border-teal-200 dark:border-teal-500/30">
                  <UserPlus className="w-3 h-3" />
                  New Customer
                </span>
              ) : null}
            </div>

            {isEditing || showCustomerHighlight ? (
              <input
                type="text"
                value={customerName}
                onChange={(e) => {
                  const val = e.target.value;
                  setCustomerName(val);
                  const exact = customers.find(
                    (c) => c.name.toLowerCase() === val.trim().toLowerCase(),
                  );
                  setSelectedCustomerId(exact ? exact.id : null);
                }}
                placeholder="Customer name..."
                className={`w-full text-sm font-bold rounded-xl px-3 py-2 border focus:outline-none focus:ring-2 bg-white dark:bg-[#161B22] text-[#0F172A] dark:text-[#F1F5F9] ${
                  customerMissing
                    ? 'border-rose-400 focus:ring-rose-400'
                    : 'border-[#E5E7EB] dark:border-[#2C3340] focus:ring-[#0D9488]'
                }`}
              />
            ) : (
              <div className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                {customerName || 'Unknown Customer'}
              </div>
            )}

            {(showCustomerHighlight || isEditing) && (
              <div className="mt-2 flex flex-wrap gap-1.5">
                {chipCustomers.map((cust) => {
                  const active = selectedCustomerId === cust.id;
                  return (
                    <button
                      key={cust.id}
                      type="button"
                      onClick={() => handleSelectCustomerChip(cust)}
                      className={`text-xs px-2.5 py-1 rounded-full border font-medium tabular-nums transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F172A] dark:bg-[#F1F5F9] text-white dark:text-[#0F172A] border-[#0F172A] dark:border-[#F1F5F9]'
                          : 'bg-[#F6F7F9] dark:bg-[#222832] text-[#0F172A] dark:text-slate-200 border-[#E5E7EB] dark:border-[#2C3340] hover:bg-slate-200/70 dark:hover:bg-[#2B3340]'
                      }`}
                    >
                      {cust.name} · {formatINR(cust.balance)}
                    </button>
                  );
                })}
                {rawSpokenNewName && (
                  <button
                    type="button"
                    onClick={() => handleChooseNewCustomer(rawSpokenNewName)}
                    className={`inline-flex items-center gap-1 text-xs px-2.5 py-1 rounded-full border font-semibold cursor-pointer ${
                      selectedCustomerId === null &&
                      customerName.trim().toLowerCase() === rawSpokenNewName.toLowerCase()
                        ? 'bg-[#0D9488] text-white border-[#0D9488]'
                        : 'bg-teal-50 dark:bg-teal-500/15 text-[#0D9488] dark:text-teal-300 border-teal-200 dark:border-teal-500/30'
                    }`}
                  >
                    <UserPlus className="w-3 h-3" />
                    New “{rawSpokenNewName}”
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Direction & Amount */}
          <div className="grid grid-cols-2 gap-2.5">
            <div
              className={`rounded-2xl p-3 border ${
                showDirectionHighlight
                  ? 'border-rose-400 bg-rose-50/40 dark:bg-rose-500/10 ring-2 ring-rose-200 dark:ring-rose-500/25'
                  : 'border-[#E5E7EB] dark:border-[#262C36] bg-white dark:bg-[#0E1116]/60'
              }`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-400 mb-2">
                Direction {showDirectionHighlight && <span className="text-rose-500">· Tap 1</span>}
              </div>
              <div className="space-y-1.5">
                <button
                  type="button"
                  onClick={() => setEntryType('payment_received')}
                  className={`w-full flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    entryType === 'payment_received'
                      ? 'bg-[#059669] text-white border-[#059669]'
                      : 'bg-emerald-50/70 dark:bg-emerald-500/10 text-[#059669] dark:text-[#34D399] border-emerald-200/80 dark:border-emerald-500/25'
                  }`}
                >
                  <ArrowDownLeft className="w-3.5 h-3.5" />
                  <span>Cash In</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEntryType('credit_given')}
                  className={`w-full flex items-center justify-center gap-1.5 py-2 px-2 rounded-xl text-xs font-bold border transition-all cursor-pointer ${
                    entryType === 'credit_given'
                      ? 'bg-[#D97706] text-white border-[#D97706]'
                      : 'bg-amber-50/70 dark:bg-amber-500/10 text-[#B45309] dark:text-[#FBBF24] border-amber-200/80 dark:border-amber-500/25'
                  }`}
                >
                  <ArrowUpRight className="w-3.5 h-3.5" />
                  <span>Udhaar Out</span>
                </button>
              </div>
            </div>

            <div
              className={`rounded-2xl p-3 border ${
                showAmountHighlight
                  ? 'border-rose-400 bg-rose-50/40 dark:bg-rose-500/10 ring-2 ring-rose-200 dark:ring-rose-500/25'
                  : 'border-[#E5E7EB] dark:border-[#262C36] bg-white dark:bg-[#0E1116]/60'
              }`}
            >
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-400 mb-1.5">
                Amount{' '}
                {showAmountHighlight && (
                  <span className="text-rose-500">{needsAmountVerify ? '· Confirm' : '· Required'}</span>
                )}
              </div>
              {isEditing || showAmountHighlight ? (
                <div className="relative">
                  <span className="absolute left-2.5 top-1/2 -translate-y-1/2 text-sm font-bold text-[#475569] dark:text-slate-400">
                    ₹
                  </span>
                  <input
                    type="number"
                    min={1}
                    inputMode="numeric"
                    value={amountInput}
                    onChange={(e) => {
                      setAmountInput(e.target.value);
                      setAmountVerified(true);
                    }}
                    placeholder="0"
                    className="w-full pl-6 pr-2.5 py-2 text-lg font-extrabold tabular-nums rounded-xl border border-[#E5E7EB] dark:border-[#2C3340] bg-white dark:bg-[#161B22] text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                  />
                </div>
              ) : (
                <div className="text-2xl font-extrabold text-[#0F172A] dark:text-[#F1F5F9] tabular-nums pt-1">
                  {validAmount !== null ? formatINR(validAmount) : '—'}
                </div>
              )}
            </div>
          </div>

          {showAmountHighlight && (
            <div className="flex flex-wrap gap-1.5">
              {validAmount !== null && !amountVerified && (
                <button
                  type="button"
                  onClick={() => setAmountVerified(true)}
                  className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#059669] text-white hover:bg-emerald-700 tabular-nums cursor-pointer"
                >
                  ✓ Confirm {formatINR(validAmount)}
                </button>
              )}
              {QUICK_AMOUNTS.map((amt) => (
                <button
                  key={amt}
                  type="button"
                  onClick={() => handleQuickAmount(amt)}
                  className="text-xs font-semibold px-2.5 py-1 rounded-full bg-[#F6F7F9] dark:bg-[#222832] border border-[#E5E7EB] dark:border-[#2C3340] text-[#0F172A] dark:text-slate-200 tabular-nums cursor-pointer"
                >
                  {formatINR(amt)}
                </button>
              ))}
            </div>
          )}

          {/* Mode & Note */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="rounded-2xl p-3 border border-[#E5E7EB] dark:border-[#262C36] bg-white dark:bg-[#0E1116]/60">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-400 mb-1.5">
                Payment Mode
              </div>
              <div className="grid grid-cols-3 gap-1">
                {(['cash', 'upi', 'unspecified'] as PaymentMode[]).map((mode) => {
                  const active = paymentMode === mode;
                  const label = mode === 'cash' ? 'Cash' : mode === 'upi' ? 'UPI' : 'Other';
                  return (
                    <button
                      key={mode}
                      type="button"
                      onClick={() => setPaymentMode(mode)}
                      className={`py-1.5 px-2 rounded-xl text-xs font-semibold border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F172A] dark:bg-[#F1F5F9] text-white dark:text-[#0F172A] border-[#0F172A] dark:border-[#F1F5F9]'
                          : 'bg-[#F6F7F9] dark:bg-[#222832] text-[#475569] dark:text-slate-300 border-[#E5E7EB] dark:border-[#2C3340]'
                      }`}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-2xl p-3 border border-[#E5E7EB] dark:border-[#262C36] bg-white dark:bg-[#0E1116]/60">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-400 mb-1">
                Items / Note
              </div>
              {isEditing ? (
                <input
                  type="text"
                  value={itemsNote}
                  onChange={(e) => setItemsNote(e.target.value)}
                  placeholder="e.g. dal-chawal"
                  className="w-full text-xs font-medium rounded-xl border border-[#E5E7EB] dark:border-[#2C3340] px-2.5 py-1.5 bg-white dark:bg-[#161B22] text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              ) : (
                <div className="text-xs font-medium text-[#0F172A] dark:text-slate-200 pt-0.5 truncate">
                  {itemsNote || <span className="text-[#475569]/60 dark:text-slate-500">None</span>}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-2xl bg-[#0F172A] dark:bg-[#0E1116] text-white px-4 py-3 flex items-center justify-between gap-2 border border-slate-800 dark:border-[#262C36]">
            <div>
              <div className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">
                {useExplicitBalance && parsed.explicitRemainingBalance !== null
                  ? 'Stated Remaining Balance'
                  : 'New Remaining Balance'}
              </div>
              <div className="text-lg font-extrabold text-[#FBBF24] tabular-nums">
                {formatINR(finalRemainingBalance)} baaki
              </div>
            </div>
            {parsed.explicitRemainingBalance !== null && (
              <button
                type="button"
                onClick={() => setUseExplicitBalance((prev) => !prev)}
                className="text-[11px] px-2.5 py-1 rounded-xl bg-slate-800 dark:bg-[#222832] hover:bg-slate-700 text-slate-200 border border-slate-700 dark:border-[#2C3340] tabular-nums cursor-pointer"
              >
                {useExplicitBalance
                  ? `Use Calc (${formatINR(computedBalance)})`
                  : `Use Stated (${formatINR(parsed.explicitRemainingBalance)})`}
              </button>
            )}
          </div>

          {showJson && (
            <pre className="bg-[#0E1116] text-[#34D399] text-[11px] rounded-2xl p-3 overflow-x-auto border border-[#262C36]">
              {JSON.stringify(
                {
                  customer_name: customerName.trim(),
                  entry_type: entryType,
                  amount: validAmount,
                  payment_mode: paymentMode,
                  items_note: itemsNote.trim(),
                  remaining_balance: finalRemainingBalance,
                },
                null,
                2,
              )}
            </pre>
          )}
        </div>

        <div className="px-4 sm:px-5 py-3.5 border-t border-[#E5E7EB]/80 dark:border-[#262C36] bg-white dark:bg-[#161B22] space-y-2.5 shrink-0">
          {speechSupported && onVoiceReplyToggle && (
            <button
              type="button"
              onClick={onVoiceReplyToggle}
              className={`w-full flex items-center justify-between gap-2 px-3.5 py-2 rounded-2xl border text-xs font-semibold transition-all cursor-pointer ${
                isListeningReply
                  ? 'bg-rose-50 dark:bg-rose-500/15 border-rose-300 dark:border-rose-500/40 text-rose-700 dark:text-rose-300'
                  : 'bg-[#F6F7F9] dark:bg-[#0E1116] border-[#E5E7EB] dark:border-[#262C36] text-[#475569] dark:text-slate-300 hover:border-[#0D9488]'
              }`}
            >
              <span className="inline-flex items-center gap-2 truncate">
                <Mic
                  className={`w-3.5 h-3.5 shrink-0 ${
                    isListeningReply ? 'text-rose-600 animate-pulse' : 'text-[#0D9488] dark:text-teal-400'
                  }`}
                />
                <span className="truncate">
                  {isListeningReply
                    ? liveReplyTranscript || 'Listening... say "Haan" or "Nahi"'
                    : 'Voice reply: Say "Confirm / Haan" or "Cancel / Nahi"'}
                </span>
              </span>
              <span className="text-[10px] font-bold uppercase shrink-0 text-[#0D9488] dark:text-teal-400">
                {isListeningReply ? 'Stop' : 'Speak'}
              </span>
            </button>
          )}

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onCancel}
              className="py-3 px-4 rounded-2xl bg-[#F6F7F9] dark:bg-[#222832] hover:bg-slate-200/80 dark:hover:bg-[#2B3340] text-[#0F172A] dark:text-[#F1F5F9] font-semibold text-sm border border-[#E5E7EB] dark:border-[#2C3340] cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSubmit}
              disabled={!canSave}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-3 px-4 rounded-2xl bg-[#0D9488] hover:bg-teal-700 disabled:bg-slate-200 dark:disabled:bg-[#262C36] disabled:text-slate-400 dark:disabled:text-slate-500 text-white font-bold text-sm shadow-sm transition-colors cursor-pointer"
            >
              <Check className="w-4 h-4" />
              <span>{needsAmountVerify ? 'Verify Amount' : 'Confirm & Save'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
