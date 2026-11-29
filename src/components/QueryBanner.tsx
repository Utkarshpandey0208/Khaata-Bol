import React from 'react';
import { Volume2, X, Sparkles } from 'lucide-react';
import { Customer, QueryAnswer } from '../types/ledger';

interface QueryBannerProps {
  answer: QueryAnswer;
  rawTranscript: string;
  customers?: Customer[];
  showCustomerPicker?: boolean;
  onSelectCustomerFromPicker?: (customer: Customer) => void;
  onSpeak: () => void;
  onDismiss: () => void;
  onInspectCustomer?: (customerId: string) => void;
}

export const QueryBanner: React.FC<QueryBannerProps> = ({
  answer,
  rawTranscript,
  customers = [],
  showCustomerPicker = false,
  onSelectCustomerFromPicker,
  onSpeak,
  onDismiss,
  onInspectCustomer,
}) => {
  return (
    <div className="bg-white dark:bg-[#161B22] border border-[#0D9488]/40 dark:border-teal-500/40 rounded-[22px] p-4 shadow-[0_2px_14px_rgba(13,148,136,0.08)] ring-1 ring-[#0D9488]/20 animate-entry-in">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-7 h-7 rounded-full bg-teal-50 dark:bg-teal-500/15 text-[#0D9488] dark:text-teal-400 border border-teal-200 dark:border-teal-500/30 flex items-center justify-center shrink-0">
            <Sparkles className="w-3.5 h-3.5" />
          </div>
          <div>
            <p className="text-[10px] font-bold uppercase tracking-wider text-[#0D9488] dark:text-teal-400">
              Voice Answer
            </p>
            <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F1F5F9]">
              {answer.title}
            </h3>
          </div>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={onSpeak}
            className="p-1.5 rounded-xl bg-[#F6F7F9] dark:bg-[#222832] text-[#0D9488] dark:text-teal-400 hover:bg-teal-50 dark:hover:bg-teal-500/15 border border-[#E5E7EB] dark:border-[#262C36] cursor-pointer"
            title="Speak answer aloud"
          >
            <Volume2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onDismiss}
            className="p-1.5 rounded-xl text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white hover:bg-[#F6F7F9] dark:hover:bg-[#222832] cursor-pointer"
            title="Dismiss"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <p className="mt-2.5 text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9] bg-teal-50/70 dark:bg-teal-500/10 rounded-2xl px-3.5 py-2.5 border border-teal-100 dark:border-teal-500/20 tabular-nums">
        {answer.summary}
      </p>

      {showCustomerPicker && customers.length > 0 && onSelectCustomerFromPicker && (
        <div className="mt-2.5 flex flex-wrap gap-1.5">
          {customers.map((cust) => (
            <button
              key={cust.id}
              type="button"
              onClick={() => onSelectCustomerFromPicker(cust)}
              className="text-xs px-2.5 py-1 rounded-full bg-[#F6F7F9] dark:bg-[#222832] hover:bg-teal-50 dark:hover:bg-teal-500/15 border border-[#E5E7EB] dark:border-[#2C3340] text-[#0F172A] dark:text-[#F1F5F9] font-semibold cursor-pointer active:scale-95 transition-all"
            >
              {cust.name}
            </button>
          ))}
        </div>
      )}

      {answer.stats.length > 0 && (
        <div className="mt-2.5 grid grid-cols-2 sm:grid-cols-3 gap-1.5">
          {answer.stats.map((stat) => {
            const toneClass =
              stat.tone === 'green'
                ? 'text-[#059669] dark:text-[#34D399] bg-emerald-50/70 dark:bg-emerald-500/10 border-emerald-200/80 dark:border-emerald-500/25'
                : stat.tone === 'amber'
                  ? 'text-[#D97706] dark:text-[#FBBF24] bg-amber-50/70 dark:bg-amber-500/10 border-amber-200/80 dark:border-amber-500/25'
                  : 'text-[#0F172A] dark:text-[#F1F5F9] bg-[#F6F7F9] dark:bg-[#222832] border-[#E5E7EB] dark:border-[#2C3340]';
            return (
              <div key={stat.label} className={`rounded-xl border px-2.5 py-1.5 ${toneClass}`}>
                <div className="text-[10px] font-medium opacity-80">{stat.label}</div>
                <div className="text-xs font-bold tabular-nums mt-0.5">{stat.value}</div>
              </div>
            );
          })}
        </div>
      )}

      <div className="mt-2.5 flex items-center justify-between gap-2 text-[11px] text-[#475569] dark:text-slate-400">
        <span className="truncate">Heard: “{rawTranscript}”</span>
        {answer.highlightCustomerId && onInspectCustomer && (
          <button
            type="button"
            onClick={() => onInspectCustomer(answer.highlightCustomerId!)}
            className="shrink-0 font-semibold text-[#0D9488] dark:text-teal-400 hover:underline cursor-pointer"
          >
            Inspect Khata →
          </button>
        )}
      </div>
    </div>
  );
};
