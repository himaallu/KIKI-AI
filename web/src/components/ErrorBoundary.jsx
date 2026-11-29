import { Component } from 'react';

// If anything in the UI crashes, show a friendly screen with Reload instead of a blank page.
export default class ErrorBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { error: null };
  }

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error, info) {
    console.error('KIKI UI error:', error, info?.componentStack);
  }

  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="mx-auto flex h-[100dvh] max-w-[420px] flex-col items-center justify-center gap-4 bg-wa-chat px-8 text-center">
        <div className="flex h-16 w-16 items-center justify-center rounded-full bg-wa-green text-2xl font-bold text-white">K</div>
        <div className="text-lg font-semibold text-wa-ink">Oops, something went wrong.</div>
        <p className="text-sm text-wa-muted">Your chat is saved. Reload to continue talking to Kiki.</p>
        <button type="button" onClick={() => window.location.reload()} className="rounded-full bg-wa-teal px-6 py-2.5 text-sm font-semibold text-white">
          Reload
        </button>
      </div>
    );
  }
}
