import React from 'react';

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
      message: error.message || 'An unexpected error occurred.',
    };
  }

  override componentDidCatch(error: Error) {
    console.error('Application boundary caught error:', error);
  }

  override render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#06080D] text-[#F4F6FA] flex items-center justify-center p-6">
          <div className="max-w-lg w-full glass-surface rounded-2xl p-8 space-y-4">
            <h1 className="text-xl font-semibold text-white">Something went wrong</h1>
            <p className="text-sm text-slate-300 leading-relaxed">
              CAF HUB CENTRE encountered an unexpected issue while loading this view.
            </p>
            <div className="text-xs font-mono-tabular bg-black/50 border border-white/10 rounded-lg p-3 text-slate-400 break-words">
              {this.state.message}
            </div>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="px-5 py-2.5 rounded-lg bg-[#2F7DFF] hover:bg-[#1E66E5] text-white text-sm font-medium transition-colors"
            >
              Reload Showroom
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
