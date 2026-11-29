import React from 'react';
import { AlertTriangle, RefreshCw, RotateCcw } from 'lucide-react';
import { resetLedgerState } from '../utils/storage';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected application error.',
    };
  }

  handleReload = () => {
    window.location.reload();
  };

  handleResetDemo = () => {
    resetLedgerState();
    this.setState({ hasError: false, errorMessage: '' });
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#F6F7F9] dark:bg-[#0E1116] flex items-center justify-center p-4">
          <div className="w-full max-w-[400px] bg-white dark:bg-[#161B22] border border-[#E5E7EB] dark:border-[#262C36] rounded-[24px] p-6 shadow-lg text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-50 dark:bg-amber-500/15 border border-amber-200 dark:border-amber-500/30 text-amber-600 dark:text-amber-400 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1">
              <h1 className="text-lg font-bold text-[#0F172A] dark:text-[#F1F5F9]">
                KhataBol hit a snag
              </h1>
              <p className="text-xs text-[#475569] dark:text-slate-400">
                Your saved ledger data is safe in local storage. Reload or reset demo data to recover.
              </p>
              {this.state.errorMessage && (
                <p className="text-[11px] font-mono text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-500/10 rounded-xl px-3 py-1.5 mt-2 break-words">
                  {this.state.errorMessage}
                </p>
              )}
            </div>
            <div className="grid grid-cols-2 gap-2.5 pt-1">
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-[#0D9488] hover:bg-teal-700 text-white text-xs font-bold cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Reload App</span>
              </button>
              <button
                type="button"
                onClick={this.handleResetDemo}
                className="inline-flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-2xl bg-[#F6F7F9] dark:bg-[#21262F] hover:bg-slate-200/80 text-[#0F172A] dark:text-[#F1F5F9] border border-[#E5E7EB] dark:border-[#262C36] text-xs font-bold cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Reset Demo Data</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
