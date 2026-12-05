import { Component, type ReactNode } from 'react';

/** Without this, one rendering error leaves a blank screen in the middle of an event. */
export class CrashScreen extends Component<{ children: ReactNode }, { error: Error | null }> {
  override state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  override render() {
    if (!this.state.error) return this.props.children;
    return (
      <div role="alert" className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-bg-primary p-6 text-center text-text-primary">
        <p className="font-display text-3xl uppercase">Something went wrong</p>
        <p className="text-text-muted">Reload to carry on. Scores that were already saved are kept.</p>
        <button type="button" className="min-h-16 rounded-md bg-accent-gold px-10 text-xl font-bold text-text-inverse" onClick={() => location.reload()}>
          Reload
        </button>
        <p className="max-w-xl font-mono text-xs break-words text-text-muted">{this.state.error.message}</p>
      </div>
    );
  }
}
