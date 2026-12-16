import React from 'react';
export default class ErrorBoundary extends React.Component {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch(error) { console.error('Page failed to render:', error); }
  render() {
    if (!this.state.failed) return this.props.children;
    return <main style={{ padding: 32, color: 'white', background: '#080c14', minHeight: '100vh' }}><h1>We could not load this page</h1><p>Please reload and try again. If the problem continues, contact the dealership.</p><button onClick={() => window.location.reload()} style={{ marginTop: 16, padding: 12 }}>Reload page</button></main>;
  }
}
