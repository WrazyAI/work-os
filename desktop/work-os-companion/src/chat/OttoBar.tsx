import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { MASCOT } from "../mascot";
import { ChatTabs } from "./ChatTabs";
import type { ChatTab } from "./core";
import { cx } from "./cx";

/** The composed signal wave behind Otto's header. Static artwork: the paths are
 * built once at module load and never animate. */
const WAVE_PATHS = Array.from({ length: 24 }, (_, i) =>
  `M-5 ${20 + i * 3} C85 ${160 - i * 7} 100 ${-80 + i * 6} 205 ${32 + i * 2}`,
);

export function OttoWave({ className }: { className?: string }) {
  return (
    <svg className={cx("otto-wave", className)} viewBox="0 0 200 100" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      {WAVE_PATHS.map((d) => <path key={d} d={d} vectorEffect="non-scaling-stroke" />)}
    </svg>
  );
}

export type OttoBarTone = "on" | "off" | "due";

/** Otto's one header row, shared by the in-app panel, the floating window, and
 * Administration in both. It holds the identity, the peer tabs, and the
 * window actions; nothing navigational sits below it. */
export function OttoBar({
  leading,
  title = MASCOT.name,
  context,
  contextTitle,
  tone = "on",
  status,
  tabs,
  active = "",
  onSelect,
  tabsLabel = `${MASCOT.name} views`,
  actions,
  dragRegion = false,
  onMouseDown,
  className,
}: {
  /** The mascot mark or the Employee/Administration view switch. */
  leading: ReactNode;
  title?: string;
  /** Whose Otto this is, or the shift it follows. One short phrase. */
  context?: ReactNode;
  contextTitle?: string;
  tone?: OttoBarTone;
  /** Full state for assistive technology when the context is abbreviated. */
  status?: string;
  tabs?: ChatTab[];
  active?: string;
  onSelect?: (id: string) => void;
  tabsLabel?: string;
  actions: ReactNode;
  dragRegion?: boolean;
  onMouseDown?: (event: ReactMouseEvent<HTMLElement>) => void;
  className?: string;
}) {
  return (
    <header className={cx("otto-bar", !tabs?.length && "has-no-tabs", className)} onMouseDown={onMouseDown}>
      <OttoWave />
      <div className="otto-bar-id">
        {leading}
        <span className="otto-bar-copy" title={contextTitle} {...(dragRegion ? { "data-tauri-drag-region": true } : {})}>
          <strong className="conversation-pane-title">{title}</strong>
          {context ? <span className="otto-bar-context" data-tone={tone}>{context}</span> : null}
        </span>
        {status ? <span className="sr-only" aria-live="polite">{status}</span> : null}
      </div>
      {tabs?.length ? <ChatTabs tabs={tabs} active={active} onSelect={(id) => onSelect?.(id)} ariaLabel={tabsLabel} /> : null}
      <span className="otto-bar-actions progress-header-actions">{actions}</span>
    </header>
  );
}
