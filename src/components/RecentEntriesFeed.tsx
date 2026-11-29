import React from 'react';
import { ArrowDownLeft, ArrowUpRight } from 'lucide-react';
import { LedgerEntry } from '../types/ledger';
import { formatINR, formatTime, isToday } from '../utils/formatters';

interface RecentEntriesFeedProps {
  entries: LedgerEntry[];
  newestEntryId?: string | null;
  highlightedEntryId?: string | null;
  onSelectEntry: (entry: LedgerEntry) => void;
}

export const RecentEntriesFeed: React.FC<RecentEntriesFeedProps> = ({
  entries,
  newestEntryId = null,
  highlightedEntryId = null,
  onSelectEntry,
}) => {
  if (entries.length === 0) {
    return (
      <div className="bg-white dark:bg-[#161B22] rounded-[22px] border border-[#E5E7EB] dark:border-[#262C36] p-8 text-center text-sm text-[#475569] dark:text-slate-400">
        No transactions yet. Tap the mic or pick a phrase below to log your first entry.
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-[#161B22] rounded-[22px] border border-[#E5E7EB] dark:border-[#262C36] shadow-[0_1px_3px_rgba(15,23,42,0.04)] divide-y divide-[#E5E7EB]/70 dark:divide-[#262C36] overflow-hidden">
      {entries.map((entry) => {
        const isPayment = entry.entryType === 'payment_received';
        const isNew = entry.id === newestEntryId;
        const isHighlighted = entry.id === highlightedEntryId;
        const timeStr = isToday(entry.timestamp)
          ? formatTime(entry.timestamp)
          : new Date(entry.timestamp).toLocaleDateString('en-IN', {
              day: 'numeric',
              month: 'short',
            });

        return (
          <button
            key={entry.id}
            type="button"
            onClick={() => onSelectEntry(entry)}
            className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-[#F6F7F9] dark:hover:bg-[#1D232C] active:scale-[0.99] transition-all text-left cursor-pointer ${
              isHighlighted
                ? 'bg-teal-50/90 dark:bg-teal-500/15 ring-2 ring-inset ring-[#0D9488] dark:ring-teal-400'
                : isNew
                  ? 'animate-entry-in bg-emerald-50/50 dark:bg-emerald-500/10'
                  : ''
            }`}
          >
            <div className="flex items-center gap-3 min-w-0">
              <div className="relative shrink-0">
                <div
                  className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm border ${
                    isPayment
                      ? 'bg-emerald-50 text-[#059669] border-emerald-200 dark:bg-emerald-500/15 dark:text-[#34D399] dark:border-emerald-500/30'
                      : 'bg-amber-50 text-[#D97706] border-amber-200 dark:bg-amber-500/15 dark:text-[#FBBF24] dark:border-amber-500/30'
                  }`}
                >
                  {entry.customerName.charAt(0).toUpperCase()}
                </div>
                <span
                  aria-hidden="true"
                  className={`absolute -bottom-0.5 -right-0.5 w-4 h-4 rounded-full border-2 border-white dark:border-[#161B22] flex items-center justify-center ${
                    isPayment ? 'bg-[#059669] text-white' : 'bg-[#D97706] text-white'
                  }`}
                >
                  {isPayment ? (
                    <ArrowDownLeft className="w-2.5 h-2.5" />
                  ) : (
                    <ArrowUpRight className="w-2.5 h-2.5" />
                  )}
                </span>
              </div>

              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] text-[14px] truncate">
                    {entry.customerName}
                  </span>
                  <span
                    className={`inline-flex items-center gap-0.5 text-[10px] font-semibold px-1.5 py-0.5 rounded-md shrink-0 ${
                      isPayment
                        ? 'bg-emerald-50 text-[#059669] dark:bg-emerald-500/15 dark:text-[#34D399]'
                        : 'bg-amber-50 text-[#B45309] dark:bg-amber-500/15 dark:text-[#FBBF24]'
                    }`}
                  >
                    {isPayment ? 'Cash In' : 'Udhaar Out'}
                  </span>
                </div>

                <div className="flex items-center gap-1.5 mt-1 min-w-0">
                  {entry.paymentMode !== 'unspecified' && (
                    <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded-md bg-[#F6F7F9] dark:bg-[#222832] text-[#475569] dark:text-slate-300 border border-[#E5E7EB] dark:border-[#2C3340] shrink-0">
                      {entry.paymentMode}
                    </span>
                  )}
                  {entry.itemsNote && (
                    <span className="text-[11px] font-medium text-[#475569] dark:text-slate-300 truncate">
                      {entry.itemsNote}
                    </span>
                  )}
                  <span className="text-[11px] text-[#475569]/80 dark:text-slate-400 tabular-nums shrink-0">
                    {entry.itemsNote || entry.paymentMode !== 'unspecified' ? '· ' : ''}
                    {timeStr}
                  </span>
                </div>
              </div>
            </div>

            <div className="text-right shrink-0">
              <div
                className={`text-[15px] font-bold tabular-nums tracking-tight ${
                  isPayment
                    ? 'text-[#059669] dark:text-[#34D399]'
                    : 'text-[#D97706] dark:text-[#FBBF24]'
                }`}
              >
                {isPayment ? '+' : '−'}
                {formatINR(entry.amount)}
              </div>
              <div className="text-[11px] text-[#475569] dark:text-slate-400 font-medium tabular-nums mt-0.5">
                Bal {formatINR(entry.remainingBalance)}
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
};
