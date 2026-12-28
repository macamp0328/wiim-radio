import { Component, type ReactNode } from 'react';

interface Props {
  /** What is shown once drawing the children has failed, for as long as this page lasts. */
  fallback: ReactNode;
  onFault?: (what: string) => void;
  children: ReactNode;
}

/**
 * Catches what goes wrong while its children are drawn, or in their effects. Without it React takes
 * the whole page down, and a TV plays on with an empty screen (#482).
 */
export class Guard extends Component<Props, { failed: boolean }> {
  override state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  override componentDidCatch(error: unknown): void {
    this.props.onFault?.(error instanceof Error ? error.message : String(error));
  }

  override render() {
    return this.state.failed ? this.props.fallback : this.props.children;
  }
}
