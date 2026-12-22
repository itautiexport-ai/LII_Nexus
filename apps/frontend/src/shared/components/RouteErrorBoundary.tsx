import { Component, ReactNode } from "react";

export class RouteErrorBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    if (this.state.failed) return <section role="alert" style={{ padding: 24 }}>
      <h2>This page could not be displayed.</h2>
      <p>Retry displaying this page, or use the menu to open another page.</p>
      <button type="button" onClick={() => this.setState({ failed: false })}>Retry page</button>
      <button type="button" onClick={() => window.location.reload()}>Reload page</button>
    </section>;
    return this.props.children;
  }
}
