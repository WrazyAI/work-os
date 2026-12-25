import { Component, type ErrorInfo, type ReactNode } from "react";
import { diagnostics } from "./diagnostics";
import "./windowStop.css";

type CrashFallback = (error: Error) => ReactNode;

/** The last boundary in a window. The screen it draws carries the news itself: a
 * pop-up would only cover it. `fallback` replaces the small reload note the
 * companion and the debugger use. `onCrash` lets a window avoid coming back to
 * whatever just failed. */
export default class ErrorBoundary extends Component<{ children: ReactNode; fallback?: CrashFallback; onCrash?: () => void }, { error: Error | null }> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(value: unknown) {
    return { error: value instanceof Error ? value : new Error(String(value)) };
  }

  componentDidCatch(value: unknown, info: ErrorInfo) {
    const message = value instanceof Error ? value.message : String(value);
    diagnostics.error("react.error_boundary", message, { componentStack: info.componentStack ?? "" });
    this.props.onCrash?.();
  }

  render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    if (this.props.fallback) return this.props.fallback(error);
    return <main className="window-stop">
      <h1>This window stopped</h1>
      <p>Reload it to carry on. The details are in the diagnostics log.</p>
      <button type="button" onClick={() => window.location.reload()}>Reload window</button>
    </main>;
  }
}

export function ChatErrorFallback({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="chat-error" role="alert">
      <strong>This message couldn&apos;t render</strong>
      <p>Your conversation is preserved. Try again, and the failure is logged for diagnostics.</p>
      <button type="button" onClick={onRetry}>Try again</button>
    </div>
  );
}

/** Isolates one chat region so a single bad card can never blank the whole
 * conversation. Failures are reported to diagnostics with their component
 * stack for later inspection. */
export class ChatSectionBoundary extends Component<{ label: string; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };

  static getDerivedStateFromError(_error: Error) {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    diagnostics.error("react.chat_boundary", `${this.props.label}: ${error.message}`, { componentStack: info.componentStack ?? "" });
  }

  render() {
    if (!this.state.failed) return this.props.children;
    return <ChatErrorFallback onRetry={() => this.setState({ failed: false })} />;
  }
}
