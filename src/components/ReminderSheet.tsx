import React, { useEffect, useState } from 'react';
import {
  Check,
  Copy,
  MessageCircle,
  Phone,
  Volume2,
  X,
} from 'lucide-react';
import { Customer, LedgerEntry, ReminderPayload } from '../types/ledger';
import { formatINR } from '../utils/formatters';
import { buildCustomerReminder } from '../utils/intentParser';

interface ReminderSheetProps {
  reminder: ReminderPayload;
  customers: Customer[];
  entries: LedgerEntry[];
  onClose: () => void;
  onSpeakReminder: (text: string) => void;
}

export const ReminderSheet: React.FC<ReminderSheetProps> = ({
  reminder,
  customers,
  entries,
  onClose,
  onSpeakReminder,
}) => {
  const [activeReminder, setActiveReminder] = useState<ReminderPayload>(reminder);
  const [messageText, setMessageText] = useState<string>(reminder.message);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    setActiveReminder(reminder);
    setMessageText(reminder.message);
    setCopied(false);
  }, [reminder]);

  const handleSelectCustomer = (cust: Customer) => {
    const built = buildCustomerReminder(cust, entries);
    setActiveReminder(built);
    setMessageText(built.message);
    setCopied(false);
  };

  const handleCopy = async () => {
    try {
      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(messageText);
      } else {
        const ta = document.createElement('textarea');
        ta.value = messageText;
        ta.style.position = 'fixed';
        ta.style.opacity = '0';
        document.body.appendChild(ta);
        ta.select();
        document.execCommand('copy');
        document.body.removeChild(ta);
      }
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Ignore copy errors safely
    }
  };

  const phoneDigits = activeReminder.phone.replace(/\D/g, '');
  const waUrl = phoneDigits
    ? `https://wa.me/${phoneDigits}?text=${encodeURIComponent(messageText)}`
    : `https://wa.me/?text=${encodeURIComponent(messageText)}`;

  const hasDue = activeReminder.balance > 0;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 dark:bg-black/70 backdrop-blur-[3px] flex items-end sm:items-center justify-center p-0 sm:p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Payment reminder"
        className="w-full max-w-[430px] bg-white dark:bg-[#161B22] rounded-t-[24px] sm:rounded-[24px] shadow-2xl border border-[#E5E7EB] dark:border-[#262C36] overflow-hidden animate-sheet-up"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex justify-center pt-2.5 pb-1">
          <div className="w-10 h-1 rounded-full bg-slate-200 dark:bg-[#2C3340]" />
        </div>

        <div className="px-5 py-3 border-b border-[#E5E7EB]/80 dark:border-[#262C36] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-full bg-emerald-50 dark:bg-emerald-500/15 text-[#059669] dark:text-[#34D399] border border-emerald-200/80 dark:border-emerald-500/30 flex items-center justify-center font-bold text-sm">
              {activeReminder.customerName
                ? activeReminder.customerName.charAt(0).toUpperCase()
                : '?'}
            </div>
            <div>
              <h3 className="text-sm font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                Payment Reminder{activeReminder.customerName ? ` · ${activeReminder.customerName}` : ''}
              </h3>
              <p className="inline-flex items-center gap-1 text-[11px] text-[#475569] dark:text-slate-400 tabular-nums">
                <Phone className="w-3 h-3" />
                <span>{activeReminder.phone || 'Phone not saved'}</span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="p-2 rounded-xl text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-white hover:bg-[#F6F7F9] dark:hover:bg-[#222832] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5">
          {!activeReminder.customerId && (
            <div className="rounded-2xl p-3 bg-amber-50/80 dark:bg-amber-500/10 border border-amber-200 dark:border-amber-500/30 space-y-2">
              <div className="text-[11px] font-semibold text-[#B45309] dark:text-[#FBBF24]">
                {activeReminder.customerName
                  ? `“${activeReminder.customerName}” not found — pick a customer:`
                  : 'Select customer for reminder:'}
              </div>
              <div className="flex flex-wrap gap-1.5">
                {customers.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => handleSelectCustomer(c)}
                    className="text-xs px-2.5 py-1 rounded-full bg-white dark:bg-[#222832] border border-[#E5E7EB] dark:border-[#2C3340] text-[#0F172A] dark:text-[#F1F5F9] font-semibold tabular-nums hover:bg-slate-100 dark:hover:bg-[#2B3340] cursor-pointer active:scale-95 transition-all"
                  >
                    {c.name} · {formatINR(c.balance)}
                  </button>
                ))}
              </div>
            </div>
          )}

          <div className="flex items-center justify-between rounded-2xl px-3.5 py-2.5 bg-[#F6F7F9] dark:bg-[#0E1116] border border-[#E5E7EB] dark:border-[#262C36]">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-400">
                Pending Due
              </div>
              <div
                className={`text-lg font-extrabold tabular-nums ${
                  hasDue
                    ? 'text-[#D97706] dark:text-[#FBBF24]'
                    : 'text-[#059669] dark:text-[#34D399]'
                }`}
              >
                {formatINR(activeReminder.balance)}
              </div>
            </div>
            <button
              type="button"
              onClick={() =>
                onSpeakReminder(
                  messageText.trim() !== activeReminder.message.trim()
                    ? messageText
                    : activeReminder.spokenText,
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-[#161B22] border border-[#E5E7EB] dark:border-[#2C3340] text-xs font-semibold text-[#0F172A] dark:text-[#F1F5F9] hover:bg-slate-50 dark:hover:bg-[#222832] cursor-pointer"
            >
              <Volume2 className="w-3.5 h-3.5 text-[#0D9488] dark:text-teal-400" />
              <span>Speak Reminder</span>
            </button>
          </div>

          <div>
            <div className="flex items-center justify-between mb-1">
              <span className="text-[10px] font-semibold uppercase tracking-wider text-[#475569] dark:text-slate-400">
                WhatsApp / SMS Message
              </span>
              {activeReminder.recentContext && (
                <span className="text-[10px] text-[#475569] dark:text-slate-400 truncate max-w-[190px]">
                  Context included
                </span>
              )}
            </div>
            <textarea
              rows={4}
              value={messageText}
              onChange={(e) => setMessageText(e.target.value)}
              className="w-full text-xs leading-relaxed rounded-2xl p-3 bg-[#F6F7F9] dark:bg-[#0E1116] border border-[#E5E7EB] dark:border-[#262C36] text-[#0F172A] dark:text-[#F1F5F9] focus:outline-none focus:ring-2 focus:ring-[#0D9488] resize-none"
            />
          </div>

          <div className="grid grid-cols-2 gap-2.5 pt-0.5">
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center justify-center gap-1.5 py-3 px-3 rounded-2xl bg-[#F6F7F9] dark:bg-[#222832] hover:bg-slate-200/80 dark:hover:bg-[#2B3340] text-[#0F172A] dark:text-[#F1F5F9] border border-[#E5E7EB] dark:border-[#2C3340] font-bold text-xs cursor-pointer active:scale-[0.98] transition-all"
            >
              {copied ? (
                <>
                  <Check className="w-4 h-4 text-[#059669] dark:text-[#34D399]" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="w-4 h-4" />
                  <span>Copy Message</span>
                </>
              )}
            </button>

            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center justify-center gap-1.5 py-3 px-3 rounded-2xl bg-[#059669] hover:bg-emerald-700 text-white font-bold text-xs shadow-sm active:scale-[0.98] transition-all"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Open WhatsApp</span>
            </a>
          </div>
        </div>
      </div>
    </div>
  );
};
