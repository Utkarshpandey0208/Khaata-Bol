import React from 'react';
import { ArrowDownLeft, ArrowUpRight, MessageCircle, Phone, Volume2, X } from 'lucide-react';
import { Customer, LedgerEntry } from '../types/ledger';
import { formatINR, formatRelativeDay } from '../utils/formatters';

interface CustomerDetailModalProps {
  customer: Customer;
  entries: LedgerEntry[];
  onClose: () => void;
  onSpeakBalance: (customer: Customer) => void;
  onQuickUtterance: (text: string) => void;
  onOpenReminder: (customer: Customer) => void;
}

export const CustomerDetailModal: React.FC<CustomerDetailModalProps> = ({
  customer,
  entries,
  onClose,
  onSpeakBalance,
  onQuickUtterance,
  onOpenReminder,
}) => {
  const customerEntries = entries.filter((e) => e.customerId === customer.id);
  const hasDue = customer.balance > 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 dark:bg-black/70 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={`${customer.name} ledger details`}
        className="w-full max-w-[430px] bg-white dark:bg-[#161B22] rounded-t-[24px] sm:rounded-[24px] shadow-2xl border border-[#E5E7EB] dark:border-[#262C36] max-h-[86vh] flex flex-col overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 pb-1 shrink-0">
          <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-[#2C3340]" />
        </div>

        <div className="px-5 py-3 border-b border-[#E5E7EB]/80 dark:border-[#262C36] flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div
              className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm border ${
                hasDue
                  ? 'bg-amber-50 text-[#D97706] border-amber-200 dark:bg-amber-500/15 dark:text-[#FBBF24] dark:border-amber-500/30'
                  : 'bg-emerald-50 text-[#059669] border-emerald-200 dark:bg-emerald-500/15 dark:text-[#34D399] dark:border-emerald-500/30'
              }`}
            >
              {customer.name.charAt(0).toUpperCase()}
            </div>
            <div>
              <h3 className="text-base font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                {customer.name}
              </h3>
              <p className="inline-flex items-center gap-1 text-xs text-[#475569] dark:text-slate-400 tabular-nums">
                <Phone className="w-3 h-3" />
                <span>{customer.phone || 'Phone not added'}</span>
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-xl hover:bg-[#F6F7F9] dark:hover:bg-[#222832] text-[#475569] dark:text-slate-400 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4">
          <div
            className={`rounded-2xl p-4 border flex items-center justify-between gap-3 ${
              hasDue
                ? 'bg-amber-50/70 dark:bg-amber-500/10 border-amber-200/80 dark:border-amber-500/25'
                : 'bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200/80 dark:border-emerald-500/25'
            }`}
          >
            <div>
              <div className="text-[11px] font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-400">
                Current Balance
              </div>
              <div
                className={`text-2xl font-extrabold tabular-nums mt-0.5 ${
                  hasDue
                    ? 'text-[#D97706] dark:text-[#FBBF24]'
                    : 'text-[#059669] dark:text-[#34D399]'
                }`}
              >
                {formatINR(customer.balance)} {hasDue ? 'due' : 'settled'}
              </div>
            </div>
            <button
              type="button"
              onClick={() => onSpeakBalance(customer)}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white dark:bg-[#161B22] border border-[#E5E7EB] dark:border-[#2C3340] text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-slate-50 cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#0D9488] dark:text-teal-400" />
              <span>Speak</span>
            </button>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <button
              type="button"
              onClick={() => {
                onClose();
                onQuickUtterance(`${customer.name} ne 500 cash diya`);
              }}
              className="inline-flex items-center justify-center gap-1 py-2.5 px-2.5 rounded-2xl bg-[#059669] hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
            >
              <ArrowDownLeft className="w-3.5 h-3.5" />
              <span>Cash In</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onQuickUtterance(`${customer.name} ko 500 udhaar`);
              }}
              className="inline-flex items-center justify-center gap-1 py-2.5 px-2.5 rounded-2xl bg-[#D97706] hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
            >
              <ArrowUpRight className="w-3.5 h-3.5" />
              <span>Udhaar</span>
            </button>
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenReminder(customer);
              }}
              className="inline-flex items-center justify-center gap-1 py-2.5 px-2.5 rounded-2xl bg-[#F6F7F9] dark:bg-[#222832] hover:bg-slate-200/80 dark:hover:bg-[#2B3340] text-[#0F172A] dark:text-[#F1F5F9] border border-[#E5E7EB] dark:border-[#2C3340] text-xs font-bold cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5 text-[#0D9488] dark:text-teal-400" />
              <span>Remind</span>
            </button>
          </div>

          <div>
            <h4 className="text-[11px] font-bold uppercase tracking-wider text-[#475569] dark:text-slate-400 mb-2">
              History ({customerEntries.length})
            </h4>
            {customerEntries.length === 0 ? (
              <p className="text-sm text-[#475569] dark:text-slate-400 py-5 text-center bg-[#F6F7F9] dark:bg-[#0E1116] rounded-2xl border border-[#E5E7EB] dark:border-[#262C36]">
                No entries recorded yet.
              </p>
            ) : (
              <div className="bg-white dark:bg-[#0E1116]/60 rounded-2xl border border-[#E5E7EB] dark:border-[#262C36] divide-y divide-[#E5E7EB]/70 dark:divide-[#262C36] overflow-hidden">
                {customerEntries.map((entry) => {
                  const isPayment = entry.entryType === 'payment_received';
                  return (
                    <div
                      key={entry.id}
                      className="px-3.5 py-3 flex items-center justify-between gap-2"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <div
                          className={`w-7 h-7 rounded-full flex items-center justify-center shrink-0 ${
                            isPayment
                              ? 'bg-emerald-50 dark:bg-emerald-500/15 text-[#059669] dark:text-[#34D399]'
                              : 'bg-amber-50 dark:bg-amber-500/15 text-[#D97706] dark:text-[#FBBF24]'
                          }`}
                        >
                          {isPayment ? (
                            <ArrowDownLeft className="w-3.5 h-3.5" />
                          ) : (
                            <ArrowUpRight className="w-3.5 h-3.5" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
                            {isPayment ? 'Cash In' : 'Udhaar Out'}
                            {entry.paymentMode !== 'unspecified'
                              ? ` · ${entry.paymentMode.toUpperCase()}`
                              : ''}
                          </div>
                          <div className="text-[11px] text-[#475569] dark:text-slate-400 truncate tabular-nums">
                            {entry.itemsNote || formatRelativeDay(entry.timestamp)}
                          </div>
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div
                          className={`text-sm font-bold tabular-nums ${
                            isPayment
                              ? 'text-[#059669] dark:text-[#34D399]'
                              : 'text-[#D97706] dark:text-[#FBBF24]'
                          }`}
                        >
                          {isPayment ? '+' : '−'}
                          {formatINR(entry.amount)}
                        </div>
                        <div className="text-[10px] text-[#475569] dark:text-slate-400 tabular-nums">
                          Bal {formatINR(entry.remainingBalance)}
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
