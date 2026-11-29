import React, { useState } from 'react';
import {
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Edit3,
  Trash2,
  User,
  X,
} from 'lucide-react';
import { EntryType, LedgerEntry, PaymentMode } from '../types/ledger';
import { formatINR, formatRelativeDay } from '../utils/formatters';

interface EntryDetailSheetProps {
  entry: LedgerEntry;
  onClose: () => void;
  onUpdateEntry: (
    entryId: string,
    updates: {
      entryType: EntryType;
      amount: number;
      paymentMode: PaymentMode;
      itemsNote: string;
    },
  ) => void;
  onDeleteEntry: (entryId: string) => void;
  onInspectCustomer: (customerId: string) => void;
}

export const EntryDetailSheet: React.FC<EntryDetailSheetProps> = ({
  entry,
  onClose,
  onUpdateEntry,
  onDeleteEntry,
  onInspectCustomer,
}) => {
  const [editing, setEditing] = useState(false);
  const [entryType, setEntryType] = useState<EntryType>(entry.entryType);
  const [amountInput, setAmountInput] = useState(String(entry.amount));
  const [paymentMode, setPaymentMode] = useState<PaymentMode>(entry.paymentMode);
  const [itemsNote, setItemsNote] = useState(entry.itemsNote);

  const isPayment = entry.entryType === 'payment_received';
  const parsedAmount = Number(amountInput.trim());
  const validAmount =
    Number.isFinite(parsedAmount) && parsedAmount > 0 ? Math.round(parsedAmount) : null;

  const handleSaveEdit = () => {
    if (validAmount === null) return;
    onUpdateEntry(entry.id, {
      entryType,
      amount: validAmount,
      paymentMode,
      itemsNote: itemsNote.trim(),
    });
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 dark:bg-black/70 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Transaction details"
        className="w-full max-w-[430px] bg-white dark:bg-[#161B22] rounded-t-[24px] sm:rounded-[24px] shadow-2xl border border-[#E5E7EB] dark:border-[#262C36] overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-[#2C3340]" />
        </div>

        <div className="px-5 py-3 border-b border-[#E5E7EB]/80 dark:border-[#262C36] flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div
              className={`w-9 h-9 rounded-full flex items-center justify-center font-bold text-sm border ${
                isPayment
                  ? 'bg-emerald-50 text-[#059669] border-emerald-200 dark:bg-emerald-500/15 dark:text-[#34D399] dark:border-emerald-500/30'
                  : 'bg-amber-50 text-[#D97706] border-amber-200 dark:bg-amber-500/15 dark:text-[#FBBF24] dark:border-amber-500/30'
              }`}
            >
              {entry.customerName.charAt(0).toUpperCase()}
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                {entry.customerName}
              </h3>
              <p className="text-[11px] text-[#475569] dark:text-slate-400 tabular-nums">
                {formatRelativeDay(entry.timestamp)}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() => setEditing((v) => !v)}
              aria-label="Edit entry"
              className="p-2 rounded-xl text-[#475569] dark:text-slate-300 hover:bg-[#F6F7F9] dark:hover:bg-[#222832] cursor-pointer"
            >
              <Edit3 className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close"
              className="p-2 rounded-xl text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white hover:bg-[#F6F7F9] dark:hover:bg-[#222832] cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 space-y-4">
          {!editing ? (
            <>
              <div className="flex items-baseline justify-between">
                <div>
                  <span
                    className={`inline-flex items-center gap-1 text-[11px] font-semibold px-2.5 py-1 rounded-full ${
                      isPayment
                        ? 'bg-emerald-50 text-[#059669] dark:bg-emerald-500/15 dark:text-[#34D399]'
                        : 'bg-amber-50 text-[#B45309] dark:bg-amber-500/15 dark:text-[#FBBF24]'
                    }`}
                  >
                    {isPayment ? (
                      <ArrowDownLeft className="w-3 h-3" />
                    ) : (
                      <ArrowUpRight className="w-3 h-3" />
                    )}
                    {isPayment ? 'Cash In' : 'Udhaar Out'}
                    {entry.paymentMode !== 'unspecified'
                      ? ` · ${entry.paymentMode.toUpperCase()}`
                      : ''}
                  </span>
                </div>
                <div className="text-right">
                  <div
                    className={`text-2xl font-extrabold tabular-nums ${
                      isPayment
                        ? 'text-[#059669] dark:text-[#34D399]'
                        : 'text-[#D97706] dark:text-[#FBBF24]'
                    }`}
                  >
                    {isPayment ? '+' : '−'}
                    {formatINR(entry.amount)}
                  </div>
                  <div className="text-xs text-[#475569] dark:text-slate-400 tabular-nums">
                    Bal {formatINR(entry.remainingBalance)}
                  </div>
                </div>
              </div>

              {entry.itemsNote && (
                <div className="rounded-2xl bg-[#F6F7F9] dark:bg-[#0E1116] border border-[#E5E7EB] dark:border-[#262C36] px-3.5 py-2.5">
                  <div className="text-[10px] font-semibold uppercase tracking-wide text-[#475569] dark:text-slate-400">
                    Items / Note
                  </div>
                  <div className="text-sm font-medium text-[#0F172A] dark:text-[#F1F5F9] mt-0.5">
                    {entry.itemsNote}
                  </div>
                </div>
              )}

              <div className="rounded-2xl bg-[#F6F7F9] dark:bg-[#0E1116] border border-[#E5E7EB] dark:border-[#262C36] px-3.5 py-2.5">
                <div className="text-[10px] font-semibold uppercase tracking-wide text-[#475569] dark:text-slate-400">
                  Voice / Raw Transcript
                </div>
                <div className="text-xs text-[#475569] dark:text-slate-300 italic mt-0.5">
                  “{entry.rawTranscript}”
                </div>
              </div>

              <div className="grid grid-cols-3 gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    onClose();
                    onInspectCustomer(entry.customerId);
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#F6F7F9] dark:bg-[#222832] hover:bg-slate-200/80 dark:hover:bg-[#2B3340] text-[#0F172A] dark:text-[#F1F5F9] border border-[#E5E7EB] dark:border-[#2C3340] text-xs font-semibold cursor-pointer"
                >
                  <User className="w-3.5 h-3.5" />
                  <span>Khata</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(true)}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    onDeleteEntry(entry.id);
                    onClose();
                  }}
                  className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-rose-50 dark:bg-rose-500/15 hover:bg-rose-100 dark:hover:bg-rose-500/25 text-rose-700 dark:text-rose-300 border border-rose-200 dark:border-rose-500/30 text-xs font-semibold cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Undo / Del</span>
                </button>
              </div>
            </>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setEntryType('payment_received')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                    entryType === 'payment_received'
                      ? 'bg-[#059669] text-white border-[#059669]'
                      : 'bg-[#F6F7F9] dark:bg-[#222832] text-[#0F172A] dark:text-slate-200 border-[#E5E7EB] dark:border-[#2C3340]'
                  }`}
                >
                  Cash In
                </button>
                <button
                  type="button"
                  onClick={() => setEntryType('credit_given')}
                  className={`py-2 px-3 rounded-xl text-xs font-bold border cursor-pointer ${
                    entryType === 'credit_given'
                      ? 'bg-[#D97706] text-white border-[#D97706]'
                      : 'bg-[#F6F7F9] dark:bg-[#222832] text-[#0F172A] dark:text-slate-200 border-[#E5E7EB] dark:border-[#2C3340]'
                  }`}
                >
                  Udhaar Out
                </button>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] dark:text-slate-400 mb-1">
                    Amount (₹)
                  </label>
                  <input
                    type="number"
                    min={1}
                    value={amountInput}
                    onChange={(e) => setAmountInput(e.target.value)}
                    className="w-full px-3 py-2 text-sm font-bold tabular-nums rounded-xl border border-[#E5E7EB] dark:border-[#2C3340] bg-white dark:bg-[#0E1116] text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#475569] dark:text-slate-400 mb-1">
                    Mode
                  </label>
                  <div className="grid grid-cols-3 gap-1">
                    {(['cash', 'upi', 'unspecified'] as PaymentMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setPaymentMode(m)}
                        className={`py-2 rounded-xl text-[11px] font-semibold border cursor-pointer ${
                          paymentMode === m
                            ? 'bg-[#0F172A] dark:bg-[#F1F5F9] text-white dark:text-[#0F172A] border-[#0F172A] dark:border-[#F1F5F9]'
                            : 'bg-[#F6F7F9] dark:bg-[#222832] text-[#475569] dark:text-slate-300 border-[#E5E7EB] dark:border-[#2C3340]'
                        }`}
                      >
                        {m === 'cash' ? 'Cash' : m === 'upi' ? 'UPI' : 'Other'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#475569] dark:text-slate-400 mb-1">
                  Items / Note
                </label>
                <input
                  type="text"
                  value={itemsNote}
                  onChange={(e) => setItemsNote(e.target.value)}
                  placeholder="Optional note..."
                  className="w-full px-3 py-2 text-sm rounded-xl border border-[#E5E7EB] dark:border-[#2C3340] bg-white dark:bg-[#0E1116] text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
                />
              </div>

              <div className="flex gap-2 pt-1">
                <button
                  type="button"
                  disabled={validAmount === null}
                  onClick={handleSaveEdit}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#0D9488] hover:bg-teal-700 disabled:opacity-40 text-white text-xs font-bold cursor-pointer"
                >
                  <Check className="w-3.5 h-3.5" />
                  <span>Save Changes</span>
                </button>
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="py-2.5 px-4 rounded-xl bg-[#F6F7F9] dark:bg-[#222832] text-[#0F172A] dark:text-slate-200 border border-[#E5E7EB] dark:border-[#2C3340] text-xs font-semibold cursor-pointer"
                >
                  Back
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
