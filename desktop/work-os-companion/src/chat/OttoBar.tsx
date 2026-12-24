import type { MouseEvent as ReactMouseEvent, ReactNode } from "react";
import { MASCOT } from "../mascot";
import { ChatTabs } from "./ChatTabs";
import type { ChatTab } from "./core";
import { cx } from "./cx";

/** The composed signal wave behind Otto's header: one signal at five strengths,
 * meeting where it crosses the centre line. Five lines, because a header this
 * shallow turns more of them into a solid shape. Static artwork, built once. */
const WAVE_PATHS = [44, 29, 14, -10, -24].map((swell) =>
  `M-4 50 C14 ${50 - swell} 32 ${50 - swell} 50 50 S86 ${50 + swell} 104 50 S140 ${50 - swell} 158 50 S194 ${50 + swell} 212 50`,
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
