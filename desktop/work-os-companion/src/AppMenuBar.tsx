import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { ArrowDownToLine, ChevronDown, Power, type LucideIcon } from "lucide-react";
import wordmark from "./assets/work-os-mark.png";
import { isMacOS } from "./platform";
import { isEditableTarget, isQuitShortcut, isSidebarShortcut, SIDEBAR_TOGGLE_EVENT, shortcutLabel } from "./windowChrome";
import NightlyMoon from "./NightlyMoon";

/** Focus lands here when Later folds the update strip away. */
export const UPDATE_TAB_ID = "work-os-update-tab";

export type AppMenuItem = {
  /** Stable across menu rebuilds; the native menu maps clicks by this, never
   * by position. */
  id?: string;
  label: string;
  /** Makes the item the menu's heading: what this workspace is, not an action. */
  caption?: string;
  icon?: LucideIcon | undefined;
  shortcut?: string;
  /** The native menu bar needs a real accelerator, not the display label. */
  accelerator?: string;
  checked?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
};

/** `primary` marks the places; every other group is an action beside them. */
export type AppMenuGroup = { label?: string; primary?: boolean; items: AppMenuItem[] };

/** Windows draws its own window controls; macOS keeps the native traffic
 * lights at the leading edge. Everything between them is the same bar. */
export type AppMenuBarVariant = "windows" | "mac";

/** The Quit action is appended by the bar itself so every surface and test
 * gets the same bottom-of-menu contract. */
export function withQuitGroup(groups: AppMenuGroup[], onQuit: () => void, mac = isMacOS(), quitLabel = "Quit Work OS"): AppMenuGroup[] {
  return [
    ...groups.filter((group) => group.items.length > 0),
    { items: [{ label: quitLabel, icon: Power, shortcut: shortcutLabel("Q", mac), onSelect: onQuit }] },
  ];
}

function menuItems(menu: HTMLDivElement | null) {
  return Array.from(menu?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not([disabled])') ?? []);
}

/** The nearest row in the pane beside this one. Stacked panes share a left
 * edge, so there is nothing beside them and focus stays put. */
function besideItem(items: HTMLButtonElement[], from: HTMLButtonElement | undefined, direction: 1 | -1) {
  if (!from) return undefined;
  const origin = from.getBoundingClientRect();
  const distance = (item: HTMLButtonElement) => Math.abs(item.getBoundingClientRect().top - origin.top);
  return items
    .filter((item) => (item.getBoundingClientRect().left - origin.left) * direction > origin.width / 2)
    .sort((left, right) => distance(left) - distance(right))[0];
}

/** Drawn on whole pixels at the platform's own caption size. */
const GLYPHS = {
  minimize: "M.5 5.5h10",
  maximize: "M2 .5h7A1.5 1.5 0 0 1 10.5 2v7A1.5 1.5 0 0 1 9 10.5H2A1.5 1.5 0 0 1 .5 9V2A1.5 1.5 0 0 1 2 .5Z",
  restore: "M2 2.5h5A1.5 1.5 0 0 1 8.5 4v5A1.5 1.5 0 0 1 7 10.5H2A1.5 1.5 0 0 1 .5 9V4A1.5 1.5 0 0 1 2 2.5ZM3 .5h5A2.5 2.5 0 0 1 10.5 3v5",
  close: "m.75.75 9.5 9.5m0-9.5-9.5 9.5",
};

function Glyph({ name }: { name: keyof typeof GLYPHS }) {
  return <svg width="11" height="11" viewBox="0 0 11 11" fill="none" stroke="currentColor" aria-hidden="true"><path d={GLYPHS[name]} /></svg>;
}

export default function AppMenuBar({
  pageLabel,
  statusLabel = null,
  statusTone = "on",
  menuGroups,
  onQuit,
  quitLabel = "Quit Work OS",
  variant: requestedVariant,
  showTrafficLights = !isTauri(),
  nightly = false,
  updateTab = null,
}: {
  pageLabel: string;
  statusLabel?: string | null;
  /** Admin mode is a workspace, not attendance, so it must not borrow the
   * shift marker; off shift must not look like on shift either. */
  statusTone?: "on" | "off" | "admin";
  menuGroups: AppMenuGroup[];
  onQuit: () => void;
  quitLabel?: string;
  variant?: AppMenuBarVariant;
  showTrafficLights?: boolean;
  /** The update channel, not the build channel, drives the moon. */
  nightly?: boolean;
  /** Stands in for an update strip put off with Later, until it installs. */
  updateTab?: { label: string; onOpen: () => void } | null;
}) {
  const variant = requestedVariant ?? (isMacOS() ? "mac" : "windows");
  const mac = variant === "mac";
  const appWindow = useMemo(() => (isTauri() ? getCurrentWindow() : null), []);
  const [maximized, setMaximized] = useState(false);
  const [open, setOpen] = useState(false);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const menuId = useId();
  const groups = withQuitGroup(menuGroups, onQuit, mac, quitLabel);
  const heading = groups.flatMap((group) => group.items).find((item) => item.caption);
  const places = groups.filter((group) => group.primary);
  const actions = groups.filter((group) => !group.primary);

  useEffect(() => {
    document.documentElement.classList.add("window-chrome-active");
    return () => document.documentElement.classList.remove("window-chrome-active");
  }, []);

  useEffect(() => {
    if (!appWindow) return;
    let disposed = false;
    let unlisten: (() => void) | null = null;
    const sync = () => {
      void appWindow.isMaximized().then((value) => {
        if (!disposed) setMaximized(value);
      }).catch(() => undefined);
    };
    sync();
    void appWindow.onResized(sync).then((stop) => {
      if (disposed) stop();
      else unlisten = stop;
    }).catch(() => undefined);
    return () => {
      disposed = true;
      unlisten?.();
    };
  }, [appWindow]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (isQuitShortcut(event, mac)) {
        event.preventDefault();
        onQuit();
        return;
      }
      if (isSidebarShortcut(event, mac) && !isEditableTarget(event.target)) {
        event.preventDefault();
        window.dispatchEvent(new Event(SIDEBAR_TOGGLE_EVENT));
      }
    };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [mac, onQuit]);

  useEffect(() => {
    if (!open) return;
    const items = menuItems(menuRef.current);
    (items.find((item) => item.hasAttribute("aria-current")) ?? items[0])?.focus();
    const onPointer = (event: PointerEvent) => {
      const target = event.target as Node;
      if (menuRef.current?.contains(target) || triggerRef.current?.contains(target)) return;
      setOpen(false);
    };
    document.addEventListener("pointerdown", onPointer);
    return () => {
      document.removeEventListener("pointerdown", onPointer);
    };
  }, [open]);

  const closeMenu = () => {
    setOpen(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const choose = (item: AppMenuItem) => {
    setOpen(false);
    triggerRef.current?.focus();
    // The current page is where the person already is: choosing it only closes.
    if (!item.checked) item.onSelect?.();
  };

  const onTriggerKeyDown = (event: ReactKeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setOpen(true);
    } else if (event.key === "Escape") {
      event.preventDefault();
      setOpen(false);
    }
  };

  const onMenuKeyDown = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      closeMenu();
      return;
    }
    if (event.key === "Tab") {
      // A menu is one tab stop: focus returns to its button and the browser
      // moves on from there.
      triggerRef.current?.focus();
      setOpen(false);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    event.preventDefault();
    const items = menuItems(menuRef.current);
    const index = items.indexOf(document.activeElement as HTMLButtonElement);
    if (event.key === "ArrowLeft" || event.key === "ArrowRight") {
      besideItem(items, items[index], event.key === "ArrowRight" ? 1 : -1)?.focus();
      return;
    }
    const next = event.key === "Home"
      ? 0
      : event.key === "End"
        ? items.length - 1
        : Math.max(0, Math.min(items.length - 1, index + (event.key === "ArrowDown" ? 1 : -1)));
    items[next]?.focus();
  };

  const minimize = () => { void appWindow?.minimize().catch(() => undefined); };
  const toggleMaximize = () => { void appWindow?.toggleMaximize().catch(() => undefined); };
  const closeWindow = () => { void appWindow?.close().catch(() => undefined); };

  const renderGroups = (list: AppMenuGroup[]) => list.map((group, groupIndex) => {
    const items = group.items.filter((item) => item !== heading);
    return items.length === 0 ? null : <div className="wc-menu-group" role="group" aria-label={group.label} key={group.label ?? groupIndex}>
      {items.map((item) => <button
        key={item.id ?? item.label}
        type="button"
        role="menuitem"
        aria-current={item.checked ? "page" : undefined}
        disabled={item.disabled && !item.checked}
        onClick={() => choose(item)}
      >
        {item.icon ? <item.icon size={17} strokeWidth={1.8} aria-hidden="true" /> : null}
        <span>{item.label}</span>
        {item.shortcut ? <kbd>{item.shortcut}</kbd> : null}
      </button>)}
    </div>;
  });

  return <header className={`wc-bar${mac ? " wc-bar--mac" : ""}`} data-variant={variant} data-tone={statusTone} data-tauri-drag-region>
    <div className="wc-lead" data-tauri-drag-region="deep">
      {mac ? <span className={`wc-traffic${showTrafficLights ? "" : " is-native"}`} aria-hidden="true">
        {showTrafficLights ? <><i className="wc-traffic-close" /><i className="wc-traffic-min" /><i className="wc-traffic-zoom" /></> : null}
      </span> : null}
      <button
        ref={triggerRef}
        type="button"
        className={`wc-trigger${open ? " is-open" : ""}`}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? menuId : undefined}
        onClick={() => setOpen((current) => !current)}
        onKeyDown={onTriggerKeyDown}
      >Work OS <ChevronDown size={14} aria-hidden="true" /></button>
      {nightly ? <span className="wc-nightly-tag" role="img" aria-label="Nightly channel" title="Nightly channel"><NightlyMoon /></span> : null}
    </div>
    <span className="wc-page" title={pageLabel} data-tauri-drag-region="deep">{pageLabel}</span>
    <div className="wc-trail" data-tauri-drag-region="deep">
      {statusLabel ? <span className={`wc-status is-${statusTone}`}><i aria-hidden="true" />{statusLabel}</span> : null}
      {updateTab ? <button id={UPDATE_TAB_ID} type="button" className="wc-update-tab" onClick={updateTab.onOpen}><ArrowDownToLine size={14} aria-hidden="true" />{updateTab.label}</button> : null}
      {mac ? null : <div className="wc-controls">
        <button type="button" aria-label="Minimize" title="Minimize" onClick={minimize}><Glyph name="minimize" /></button>
        <button type="button" aria-label={maximized ? "Restore" : "Maximize"} title={maximized ? "Restore" : "Maximize"} onClick={toggleMaximize}><Glyph name={maximized ? "restore" : "maximize"} /></button>
        <button type="button" aria-label="Close window" title="Close window" className="wc-close" onClick={closeWindow}><Glyph name="close" /></button>
      </div>}
    </div>
    {open ? <div
      id={menuId}
      ref={menuRef}
      className={`wc-menu${places.length ? " has-places" : ""}`}
      role="menu"
      aria-label={heading ? `Work OS menu, ${heading.label}` : "Work OS menu"}
      onKeyDown={onMenuKeyDown}
    >
      {places.length ? <div className="wc-menu-places" role="none">
        {heading ? <div className="wc-menu-heading" role="none">
          <img src={wordmark} alt="" />
          <span><strong title={heading.label}>{heading.label}</strong><small>{heading.caption}</small></span>
        </div> : null}
        {renderGroups(places)}
      </div> : null}
      <div className="wc-menu-actions" role="none">{renderGroups(actions)}</div>
    </div> : null}
  </header>;
}
