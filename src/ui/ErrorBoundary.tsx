import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };
  static getDerivedStateFromError(error: Error) {
    return { error };
  }
  render() {
    if (!this.state.error) return this.props.children;
    return (
      <div className="card stack" style={{ maxWidth: 520, margin: '40px auto' }}>
        <h2>Oops, something went wrong.</h2>
        <p className="muted small">Your progress is saved on this device.</p>
        <pre className="small" style={{ whiteSpace: 'pre-wrap' }}>{this.state.error.message}</pre>
        <button className="btn primary" onClick={() => location.reload()}>Reload</button>
      </div>
    );
  }
}
