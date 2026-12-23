import { useEffect, useRef, useState } from "react";
import { Check, ChevronDown } from "lucide-react";
import { MascotMark } from "./chat/MascotMark";
import { MASCOT } from "./mascot";

/** One assistant work stage. Stages are driven by the real request lifecycle —
 * only stages that actually started are rendered. */
export interface AvatarThinkingStage {
  label: string;
  detail?: string;
}

function formatElapsed(ms: number): string {
  const seconds = ms / 1000;
  if (seconds < 60) return `${seconds.toFixed(1)}s`;
  return `${Math.floor(seconds / 60)}m ${(seconds % 60).toFixed(1)}s`;
}

/** Expandable assistant trace for the avatar window. While work is in flight
 * the trace stays open with a shimmer header and live elapsed timer; once
 * settled it collapses to a one-line receipt that remains expandable. */
export function AvatarThinking({
  stages,
  active,
  startedAt,
  settledMs,
  result,
  activeLabel = "Thinking",
}: {
  stages: AvatarThinkingStage[];
  /** Index of the in-flight stage, or -1 once settled. */
  active: number;
  startedAt: number;
  /** Total time once settled; omit while working. */
  settledMs?: number;
  /** One-line outcome shown after settling, e.g. "Reviewed 4 tasks". */
  result?: string;
  activeLabel?: string;
}) {
  const working = active >= 0;
  const [manualExpanded, setManualExpanded] = useState<boolean | null>(null);
  const elapsedRef = useRef<HTMLSpanElement>(null);
  const expanded = manualExpanded ?? working;
  const visible = working ? stages.slice(0, Math.min(stages.length, active + 1)) : stages;
  // The step in progress leads the body; the steps already done stay visible
  // beneath it, quiet and in their original order (design §7.1).
  const rows = visible.map((stage, index) => ({ stage, index }));
  const orderedRows = working
    ? [...rows.filter((row) => row.index === active), ...rows.filter((row) => row.index !== active)]
    : rows;
  const spokenStatus = working
    ? [activeLabel, visible.at(-1)?.label].filter(Boolean).join(": ")
    : `${settledMs !== undefined ? `Thought for ${formatElapsed(settledMs)}` : "Thought"}${result ? ` · ${result}` : ""}`;

  // 100ms ticks keep the 0.1s readout honest. Each tick paints the readout's
  // text directly (its only child is that string), so a tick never re-renders
  // the trace; any render in between writes the same current value. The timer
  // is aria-hidden so screen readers announce the status once, not every tick.
  useEffect(() => {
    if (!working) return;
    const paint = () => {
      if (elapsedRef.current) elapsedRef.current.textContent = formatElapsed(Math.max(0, Date.now() - startedAt));
    };
    paint();
    const timer = setInterval(paint, 100);
    return () => clearInterval(timer);
  }, [working, startedAt]);

  return (
    <div
      className="avatar-thinking"
      data-workos-tool-surface="thinking"
      data-workos-tool-state={working ? "working" : "settled"}
      data-workos-thinking-stage-count={visible.length}
      data-expanded={expanded ? "true" : "false"}
    >
      <button
        type="button"
        aria-expanded={expanded}
        aria-busy={working}
        onClick={() => setManualExpanded((current) => !(current ?? working))}
        className="avatar-thinking-head"
      >
        <MascotMark pose={MASCOT.thinkingPose} animated={working} className="chat-thinking-mark" />
        <span className="avatar-thinking-copy">
          <span className="avatar-thinking-kicker">{working ? "Working now" : "Completed"}</span>
          {working ? (
            <span className="avatar-thinking-active">{activeLabel}</span>
          ) : (
            <span className="avatar-thinking-done">
              {settledMs !== undefined ? `Thought for ${formatElapsed(settledMs)}` : "Thought"}
              {result ? ` · ${result}` : ""}
            </span>
          )}
        </span>
        {working && (
          <span ref={elapsedRef} className="avatar-thinking-elapsed" aria-hidden="true">
            {formatElapsed(Math.max(0, Date.now() - startedAt))}
          </span>
        )}
        <ChevronDown
          size={14}
          aria-hidden="true"
          className={`avatar-thinking-chevron ${expanded ? "open" : ""}`}
        />
      </button>
      <span className="sr-only" role="status" aria-live="polite">{spokenStatus}</span>
      <div
        className="avatar-thinking-trace-wrap"
        style={{ gridTemplateRows: expanded ? "1fr" : "0fr", opacity: expanded ? 1 : 0 }}
      >
        <div className="avatar-thinking-trace-clip">
          <div className="avatar-thinking-trace">
            {orderedRows.map(({ stage, index }) => {
              const done = !working || index !== active;
              return (
                <div
                  key={`${index}-${stage.label}`}
                  className={`avatar-thinking-row ${done ? "is-done" : "is-active"}`}
                  aria-current={done ? undefined : "step"}
                >
                  {done ? (
                    <Check size={14} aria-hidden="true" className="avatar-thinking-check" />
                  ) : (
                    <span aria-hidden="true" className="avatar-thinking-spinner" />
                  )}
                  <span className="avatar-thinking-label">{stage.label}</span>
                  {stage.detail && <span className="avatar-thinking-detail">{stage.detail}</span>}
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </div>
  );
}
