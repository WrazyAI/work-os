import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from "react";
import { ArrowLeft, Search } from "lucide-react";
import mark from "./assets/work-os-mark.png";
import { ProfileAvatar } from "./ProfileSettings";
import { SettingsFinder } from "./SettingsFinder";
import { focusSettingsTitle } from "./SettingsPageHead";
import { settingsNavGroup, settingsScope, type SettingsScope } from "./settingsNavigation";
import type { SidebarCount } from "./SidebarNav";
import type { SettingsNavPage } from "./settingsSections";

type SettingsSidebarProps<T extends string> = {
  active: T;
  /** Only the pages this account may open. */
  pages: SettingsNavPage<T>[];
  onSelect: (page: T) => void;
  onBack: () => void;
  hasPersonalRecord: boolean;
  displayName?: string | null;
  avatarUrl?: string | null;
  role?: "employee" | "admin";
  /** Resolves the page a scope reopens; supplied only by administration. */
  pageForScope?: (scope: SettingsScope) => T | null;
  /** Pending work beside a settings page, such as memories awaiting review. */
  counts?: Partial<Record<T, SidebarCount>> | undefined;
};

/** Folio styles every Settings-owned surface, including dialogs portalled to
 * the body, exactly while this index is on screen. */
export const SETTINGS_BODY_CLASS = "folio-settings-open";

const FIND_KEYS = typeof navigator !== "undefined" && /mac/i.test(navigator.platform ?? "") ? "⌘ K" : "Ctrl K";

const SCOPES: { id: SettingsScope; label: string }[] = [
  { id: "personal", label: "Personal" },
  { id: "workspace", label: "Workspace" },
];

/** The Work OS sidebar becomes this index while Settings is on screen. The
 * content page is a sibling in the stage; the index owns navigation, the
 * finder, the administration scope, and the way back to the app. Narrow
 * windows keep the same controls as a bar above the page. */
export function SettingsSidebar<T extends string>({ active, pages, onSelect, onBack, hasPersonalRecord, displayName, avatarUrl, role = "employee", pageForScope, counts }: SettingsSidebarProps<T>) {
  const navRef = useRef<HTMLElement | null>(null);
  const [finding, setFinding] = useState(false);
  const activePage = pages.find((page) => page.id === active) ?? pages[0];
  const scope = activePage ? settingsScope(activePage) : "personal";
  const navPages = pageForScope ? pages.filter((page) => settingsScope(page) === scope) : pages;
  const groups = Array.from(new Set(navPages.map(settingsNavGroup)));

  useLayoutEffect(() => {
    document.body.classList.add(SETTINGS_BODY_CLASS);
    return () => document.body.classList.remove(SETTINGS_BODY_CLASS);
  }, []);

  useEffect(() => {
    const onShortcut = (event: globalThis.KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.key.toLowerCase() !== "k") return;
      if (event.defaultPrevented || document.querySelector('dialog[open], [aria-modal="true"]')) return;
      event.preventDefault();
      setFinding(true);
    };
    window.addEventListener("keydown", onShortcut);
    return () => window.removeEventListener("keydown", onShortcut);
  }, []);

  useEffect(() => {
    navRef.current?.querySelector('[aria-current="page"]')?.scrollIntoView?.({ block: "nearest" });
  }, [active]);

  const openFromFinder = (page: T) => {
    onSelect(page);
    focusSettingsTitle();
  };

  const onNavKeyDown = (event: KeyboardEvent<HTMLButtonElement>, pageId: T) => {
    const keys = ["ArrowDown", "ArrowUp", "Home", "End"];
    if (!keys.includes(event.key)) return;
    const buttons = Array.from(navRef.current?.querySelectorAll<HTMLButtonElement>("[data-settings-nav]") ?? []);
    if (!buttons.length) return;
    event.preventDefault();
    const index = buttons.findIndex((button) => button.dataset.settingsNav === pageId);
    const next = event.key === "Home" ? 0
      : event.key === "End" ? buttons.length - 1
        : (index + (event.key === "ArrowDown" ? 1 : buttons.length - 1)) % buttons.length;
    const button = buttons[next];
    if (!button) return;
    button.focus();
    button.click();
  };

  const navButton = (page: SettingsNavPage<T>) => {
    const count = counts?.[page.id];
    const hasCount = !!count && count.count > 0;
    const current = page.id === activePage?.id;
    return <button
      key={page.id}
      type="button"
      className={`settings-nav-item${current ? " is-active" : ""}`}
      data-settings-nav={page.id}
      aria-label={hasCount ? `${page.label}, ${count.label}` : page.label}
      aria-current={current ? "page" : undefined}
      tabIndex={current ? 0 : -1}
      onClick={() => onSelect(page.id)}
      onKeyDown={(event) => onNavKeyDown(event, page.id)}
    >
      <page.icon size={18} strokeWidth={1.8} aria-hidden="true" />
      <span>{page.label}</span>
      {hasCount ? <span className="settings-nav-count" aria-hidden="true">{count.count > 99 ? "99+" : count.count}</span> : null}
    </button>;
  };

  const name = displayName?.trim() || (role === "admin" ? "Administrator" : "Your profile");
  const identity = <>
    <ProfileAvatar name={name} avatarUrl={avatarUrl} />
    <span className="settings-profile-copy"><strong>{name}</strong><small>{role === "admin" ? "Administrator" : "Employee"}</small></span>
  </>;

  return <aside className="settings-sidebar" aria-label="Settings">
    <div className="settings-sidebar-head">
      <button type="button" className="settings-back" onClick={onBack}>
        <ArrowLeft size={16} aria-hidden="true" />
        <span>Back to app</span>
      </button>
      <div className="settings-brand"><img src={mark} alt="" /><span>Settings</span></div>
      <button type="button" className="settings-find" aria-haspopup="dialog" aria-keyshortcuts="Control+K Meta+K" onClick={() => setFinding(true)}>
        <Search size={17} aria-hidden="true" />
        <span>Find a setting</span>
        <kbd aria-hidden="true">{FIND_KEYS}</kbd>
      </button>
      {pageForScope ? <div className="settings-scope" role="group" aria-label="Settings scope">
        {SCOPES.map((option) => <button
          key={option.id}
          type="button"
          aria-pressed={scope === option.id}
          onClick={() => {
            const next = option.id === scope ? null : pageForScope(option.id);
            if (next) onSelect(next);
          }}
        >{option.label}</button>)}
      </div> : null}
      {/* Narrow windows hide the index, so its pages move into this menu. */}
      <label className="settings-section-picker">
        <span className="sr-only">Settings section</span>
        <select value={activePage?.id ?? ""} onChange={(event) => onSelect(event.target.value as T)}>
          {groups.map((group) => <optgroup key={group} label={group}>
            {navPages.filter((page) => settingsNavGroup(page) === group).map((page) => {
              const waiting = counts?.[page.id]?.count ?? 0;
              return <option key={page.id} value={page.id}>{waiting > 0 ? `${page.label} (${waiting > 99 ? "99+" : waiting})` : page.label}</option>;
            })}
          </optgroup>)}
        </select>
      </label>
    </div>

    <nav className="settings-sidebar-nav" aria-label="Settings sections" ref={navRef}>
      {groups.map((group) => <div className="settings-nav-group" key={group}>
        <p className="settings-nav-group-label">{group}</p>
        {navPages.filter((page) => settingsNavGroup(page) === group).map(navButton)}
      </div>)}
    </nav>

    {hasPersonalRecord
      ? <button type="button" className="settings-profile-row" title="Open profile settings" onClick={() => onSelect("profile" as T)}>{identity}</button>
      : <div className="settings-profile-row">{identity}</div>}

    {finding ? <SettingsFinder pages={pages} active={active} onSelect={openFromFinder} onClose={() => setFinding(false)} /> : null}
  </aside>;
}
