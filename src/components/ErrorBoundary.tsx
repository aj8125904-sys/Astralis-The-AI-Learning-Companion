import React from 'react';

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
      errorMessage: error?.message || 'An unexpected application error occurred.',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo): void {
    console.error('ErrorBoundary caught error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-[#0B1F4B] text-[#F3F1E2] flex items-center justify-center p-6">
          <div className="max-w-lg w-full yuga-card-dark p-8 space-y-5">
            <h1 className="text-4xl text-[#A8E27C]">Session Interrupted</h1>
            <p className="text-sm text-[#A7B6D6] leading-relaxed">
              Something went wrong while synchronizing your learning workspace. Your saved learner
              progress remains protected.
            </p>
            <pre className="text-xs font-mono bg-[#071535] border border-[#2B4C8A] p-3 overflow-x-auto text-[#F3F1E2]">
              {this.state.errorMessage.slice(0, 320)}
            </pre>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="yuga-btn-lime px-5 py-2.5 text-sm font-semibold tracking-wide uppercase cursor-pointer"
            >
              Reload Workspace
            </button>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
