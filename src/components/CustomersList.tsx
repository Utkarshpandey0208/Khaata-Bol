import React, { useMemo, useState } from 'react';
import { ArrowUpRight, CheckCircle2, ChevronRight, Search, UserSearch, X } from 'lucide-react';
import { Customer } from '../types/ledger';
import { formatINR } from '../utils/formatters';

interface CustomersListProps {
  customers: Customer[];
  highlightedCustomerId?: string | null;
  onSelectCustomer: (customerId: string) => void;
}

export const CustomersList: React.FC<CustomersListProps> = ({
  customers,
  highlightedCustomerId = null,
  onSelectCustomer,
}) => {
  const [query, setQuery] = useState('');
  const [filter, setFilter] = useState<'all' | 'due' | 'settled'>('all');

  const filteredCustomers = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...customers]
      .filter((c) => {
        if (filter === 'due' && c.balance <= 0) return false;
        if (filter === 'settled' && c.balance > 0) return false;
        if (!q) return true;
        return c.name.toLowerCase().includes(q) || c.phone.toLowerCase().includes(q);
      })
      .sort((a, b) => {
        if (highlightedCustomerId) {
          if (a.id === highlightedCustomerId) return -1;
          if (b.id === highlightedCustomerId) return 1;
        }
        return b.balance - a.balance;
      });
  }, [customers, query, filter, highlightedCustomerId]);

  const clearFilters = () => {
    setQuery('');
    setFilter('all');
  };

  return (
    <div className="space-y-2.5">
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="w-4 h-4 text-[#475569] dark:text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search customer or phone..."
            aria-label="Search customers"
            className="w-full pl-9 pr-8 py-2 text-sm bg-white dark:bg-[#161B22] border border-[#E5E7EB] dark:border-[#262C36] rounded-2xl text-[#0F172A] dark:text-[#F1F5F9] placeholder:text-[#475569]/70 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-[#0D9488]"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded-full text-[#475569] hover:text-[#0F172A] dark:text-slate-400 dark:hover:text-white cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        <div className="flex bg-[#E5E7EB]/80 dark:bg-[#1D232C] p-0.5 rounded-xl shrink-0">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'due', label: 'Due' },
              { id: 'settled', label: 'Clear' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setFilter(item.id)}
              className={`px-2.5 py-1.5 rounded-[10px] text-xs font-semibold transition-all cursor-pointer ${
                filter === item.id
                  ? 'bg-white dark:bg-[#262C36] text-[#0F172A] dark:text-[#F1F5F9] shadow-xs'
                  : 'text-[#475569] dark:text-slate-400 hover:text-[#0F172A] dark:hover:text-slate-200'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {filteredCustomers.length === 0 ? (
        <div className="bg-white dark:bg-[#161B22] rounded-[22px] border border-[#E5E7EB] dark:border-[#262C36] p-8 text-center space-y-2.5">
          <div className="w-10 h-10 rounded-full bg-[#F6F7F9] dark:bg-[#222832] text-[#475569] dark:text-slate-400 flex items-center justify-center mx-auto">
            <UserSearch className="w-5 h-5" />
          </div>
          <div className="text-sm font-semibold text-[#0F172A] dark:text-[#F1F5F9]">
            No matching customers
          </div>
          <p className="text-xs text-[#475569] dark:text-slate-400">
            {query ? `No customer found for “${query}”.` : 'No customers in this filter.'}
          </p>
          {(query || filter !== 'all') && (
            <button
              type="button"
              onClick={clearFilters}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
            >
              Reset filter
            </button>
          )}
        </div>
      ) : (
        <div className="bg-white dark:bg-[#161B22] rounded-[22px] border border-[#E5E7EB] dark:border-[#262C36] shadow-[0_1px_3px_rgba(15,23,42,0.04)] divide-y divide-[#E5E7EB]/70 dark:divide-[#262C36] overflow-hidden">
          {filteredCustomers.map((customer) => {
            const hasDue = customer.balance > 0;
            const isHighlighted = customer.id === highlightedCustomerId;
            return (
              <button
                key={customer.id}
                type="button"
                onClick={() => onSelectCustomer(customer.id)}
                className={`w-full flex items-center justify-between gap-3 px-4 py-3.5 active:scale-[0.99] transition-all text-left cursor-pointer ${
                  isHighlighted
                    ? 'bg-teal-50/90 dark:bg-teal-500/15 ring-2 ring-inset ring-[#0D9488] dark:ring-teal-400'
                    : 'hover:bg-[#F6F7F9] dark:hover:bg-[#1D232C]'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className={`w-10 h-10 rounded-full flex items-center justify-center font-bold text-sm shrink-0 border ${
                      isHighlighted
                        ? 'bg-[#0D9488] text-white border-[#0D9488]'
                        : hasDue
                          ? 'bg-amber-50 text-[#D97706] border-amber-200 dark:bg-amber-500/15 dark:text-[#FBBF24] dark:border-amber-500/30'
                          : 'bg-emerald-50 text-[#059669] border-emerald-200 dark:bg-emerald-500/15 dark:text-[#34D399] dark:border-emerald-500/30'
                    }`}
                  >
                    {customer.name.charAt(0).toUpperCase()}
                  </div>
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span className="font-semibold text-[#0F172A] dark:text-[#F1F5F9] text-[14px] truncate">
                        {customer.name}
                      </span>
                      {isHighlighted && (
                        <span className="text-[10px] font-bold uppercase px-1.5 py-0.5 rounded-full bg-[#0D9488] text-white">
                          Matched
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-[#475569] dark:text-slate-400 tabular-nums truncate mt-0.5">
                      {customer.phone || 'Phone not added'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <div className="text-right">
                    <div
                      className={`text-[15px] font-bold tabular-nums ${
                        hasDue
                          ? 'text-[#D97706] dark:text-[#FBBF24]'
                          : 'text-[#059669] dark:text-[#34D399]'
                      }`}
                    >
                      {formatINR(customer.balance)}
                    </div>
                    <div
                      className={`inline-flex items-center justify-end gap-0.5 text-[10px] font-semibold mt-0.5 ${
                        hasDue
                          ? 'text-[#B45309] dark:text-[#FBBF24]'
                          : 'text-[#059669] dark:text-[#34D399]'
                      }`}
                    >
                      {hasDue ? (
                        <>
                          <ArrowUpRight className="w-2.5 h-2.5" />
                          <span>Udhaar Due</span>
                        </>
                      ) : (
                        <>
                          <CheckCircle2 className="w-2.5 h-2.5" />
                          <span>Settled</span>
                        </>
                      )}
                    </div>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#475569]/50 dark:text-slate-500" />
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
