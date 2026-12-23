import { useEffect, useRef, type ReactNode, type Ref } from "react";
import { ShieldCheck, SlidersHorizontal } from "lucide-react";
import { settingsScope, settingsScopeLabel } from "./settingsNavigation";
import type { SettingsNavPage } from "./settingsSections";

export const SETTINGS_TITLE_ID = "settings-page-title";

const PETALS = Array.from({ length: 44 }, (_, index) => (index * 180) / 44);

/** The engraved rosette. Lime prints personal and device pages, peach prints
 * workspace pages; the scope label beside the title says the same in words. */
function SettingsRosette({ page }: { page: SettingsNavPage }) {
  return <div className="settings-rosette" aria-hidden="true">
    <svg viewBox="-90 -90 180 180">
      {PETALS.map((angle) => <ellipse key={angle} rx={80} ry={27 + (page.label.length % 5) * 4} transform={`rotate(${angle})`} />)}
      <circle r="39" />
    </svg>
    <page.icon strokeWidth={1.7} />
  </div>;
}

/** One header for every Settings page in both workspaces: who the page
 * affects, its name, and what it holds. */
export function SettingsPageHead({ page, title, description, lead, headingRef }: {
  page: SettingsNavPage;
  title?: string;
  description?: string;
  /** Replaces the scope label, for a nested view's way back. */
  lead?: ReactNode;
  headingRef?: Ref<HTMLHeadingElement>;
}) {
  const head = useRef<HTMLElement | null>(null);
  const previous = useRef(page.id);
  const scope = settingsScope(page);

  // A new page starts at its title; the first render keeps the shell's scroll.
  useEffect(() => {
    if (previous.current === page.id) return;
    previous.current = page.id;
    let parent = head.current?.parentElement ?? null;
    while (parent && parent.scrollTop === 0) parent = parent.parentElement;
    parent?.scrollTo?.({ top: 0 });
  }, [page.id]);

  return <header className="settings-content-head" data-scope={scope} ref={head}>
    <div className="settings-content-copy">
      {lead ?? <p className="settings-content-eyebrow">
        {scope === "workspace" ? <ShieldCheck aria-hidden="true" /> : <SlidersHorizontal aria-hidden="true" />}
        {settingsScopeLabel(page)}
      </p>}
      <h2 id={SETTINGS_TITLE_ID} ref={headingRef} tabIndex={-1}>{title ?? page.label}</h2>
      <p className="settings-content-description">{description ?? page.description}</p>
    </div>
    <SettingsRosette page={page} />
  </header>;
}

/** Moves focus to the opened page's title unless something modal, such as the
 * unsaved-changes question, took the screen instead. */
export function focusSettingsTitle() {
  window.requestAnimationFrame(() => {
    if (document.querySelector("dialog[open]")) return;
    document.getElementById(SETTINGS_TITLE_ID)?.focus({ preventScroll: true });
  });
}
