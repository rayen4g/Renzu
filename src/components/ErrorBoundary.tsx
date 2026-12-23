import React from 'react';
import { RefreshCw, AlertTriangle } from 'lucide-react';

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      message: error?.message || 'An unexpected interface error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('[RENZU UI ErrorBoundary]', error, info.componentStack);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleReset = () => {
    this.setState({ hasError: false, message: '' });
  };

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-renzu-bg text-renzu-text flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-2xl border border-white/10 bg-renzu-surface p-7 text-center shadow-2xl space-y-5">
            <div className="mx-auto w-12 h-12 rounded-xl bg-renzu-accent/15 border border-renzu-accent/40 flex items-center justify-center text-renzu-accent">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-2">
              <h1 className="text-xl font-bold tracking-tight">Something went wrong</h1>
              <p className="text-sm text-zinc-400 leading-relaxed">
                RENZU encountered an unexpected display error. You can try recovering or reload the page.
              </p>
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
              <button
                type="button"
                onClick={this.handleReset}
                className="px-4 py-2.5 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 text-sm font-medium text-white"
              >
                Try Again
              </button>
              <button
                type="button"
                onClick={this.handleReload}
                className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-renzu-accent hover:bg-renzu-accent-hover text-sm font-semibold text-white"
              >
                <RefreshCw className="w-4 h-4" />
                Reload RENZU
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
