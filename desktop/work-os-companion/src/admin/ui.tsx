import { useEffect, useRef, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { PortraitBadge, usePortrait } from "@wrazy/work-os-shared/ui/Portrait";
import { isTopDrawerLayer, pushDrawerLayer, removeDrawerLayer } from "./drawerStack";
import { acquirePageScrollLock } from "./scrollLock";
import { Skeleton } from "../LoadingUi";

/** Administration workspace primitives.
 *
 * The desktop admin pages share the companion's material system (panel, card
 * title, tokens) and add the small set of operational controls the workspace
 * needs: pills, drawers, segmented filters, notices, and skeletons. Every
 * primitive keeps its contract in markup + admin.css rather than inline styles
 * so the surfaces stay consistent. */

export function cx(...items: Array<string | false | null | undefined>) {
  return items.filter(Boolean).join(" ");
}

export function AdminCard({ icon: Icon, title, detail, action, controls, padded = true, children, className }: {
  icon?: typeof X;
  title?: string;
  detail?: string;
  action?: ReactNode;
  /** The card's filter and toolbar controls. They render in their own band
   * under the title, so the name and its one-line detail own the first row
   * and the controls below it group in reading order (design.md §2.2, §8.2). */
  controls?: ReactNode;
  padded?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cx("panel admin-card", className)}>
      {title ? (
        <div className="card-title admin-card-title">
          <span>{Icon ? <Icon size={17} aria-hidden /> : null} {title}</span>
          <div className="admin-card-meta">
            {detail ? <small>{detail}</small> : null}
            {action}
          </div>
        </div>
      ) : null}
      {controls ? <div className="admin-card-controls">{controls}</div> : null}
      <div className={cx("admin-card-body", padded && "is-padded")}>{children}</div>
    </section>
  );
}

/** One row of a card's controls band. Rows sit under the card title and wrap
 * their groups in a deliberate order instead of crowding the name. */
export function AdminControls({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cx("admin-controls", className)}>{children}</div>;
}

/** A logical group of controls inside one controls row: a segmented view, a
 * search field, a select, or a date pair. A group reflows to the next line as
 * one unit; the group marked `end` carries the row's primary action, which
 * stays the last thing in the band and right-aligns while the row has room. */
export function AdminControlsGroup({ children, end = false, className }: { children: ReactNode; end?: boolean; className?: string }) {
  return <div className={cx("admin-controls-group", end && "is-end", className)}>{children}</div>;
}

export type PillTone = "ok" | "warn" | "err" | "info" | "neutral" | "observed";

export function Pill({ tone = "neutral", icon: Icon, children, title }: {
  tone?: PillTone;
  icon?: typeof X;
  children: ReactNode;
  title?: string;
}) {
  return <span className={`admin-pill ${tone}`} title={title}>{Icon ? <Icon size={11} aria-hidden /> : null}{children}</span>;
}

export const nameInitials = (name: string) => name
  .split(/\s+/)
  .filter(Boolean)
  .slice(0, 2)
  .map((part) => part[0]?.toUpperCase() ?? "")
  .join("") || "?";

/** One person's circle: their saved portrait, otherwise their initials. Pass
 * the employee id wherever the record has one; a name alone never matches a
 * portrait, because two people can share it. */
export function Avatar({ name, size = 30, personId, membershipId }: {
  name: string; size?: number; personId?: string | null; membershipId?: string | null;
}) {
  const portrait = usePortrait({ personId, membershipId });
  return (
    <span
      className={cx("admin-avatar", !!portrait && "has-portrait")}
      style={{ width: size, height: size, fontSize: Math.round(size * 0.38) }}
      aria-hidden
    >{portrait ? <PortraitBadge value={portrait} /> : nameInitials(name)}</span>
  );
}

/** The people on a task: a small mark and the full name for each. */
export function AssigneeNames({ people, empty = "Unassigned" }: {
  people?: ReadonlyArray<{ displayName?: string | null; personId?: string | null }> | null; empty?: string;
}) {
  const named = Array.isArray(people) ? people.filter((person) => person?.displayName) : [];
  if (!named.length) return <>{empty}</>;
  return <span className="admin-assignees">{named.map((person, index) => (
    <span className="admin-name-mark" key={person.personId ?? `${person.displayName}-${index}`}>
      <Avatar name={person.displayName!} personId={person.personId} size={20} /><span>{person.displayName}</span>
    </span>
  ))}</span>;
}

export function Notice({ tone = "info", children, action }: { tone?: "info" | "ok" | "warn" | "err"; children: ReactNode; action?: ReactNode }) {
  return <div className={`admin-notice ${tone}`} role="status">{children}{action ? <span className="admin-notice-action">{action}</span> : null}</div>;
}

export function AdminRowsSkeleton({ label, rows = 4, leading = false }: {
  label: string;
  rows?: number;
  leading?: boolean;
}) {
  return (
    <div className="skeleton-task-list admin-loading-rows" role="group" aria-label={label} aria-busy="true">
      {Array.from({ length: rows }, (_, index) => (
        <div className={cx("skeleton-task-row admin-loading-row", leading && "has-leading")} key={index}>
          {leading && <Skeleton className="skeleton-check" />}
          <div className="skeleton-task-copy">
            <Skeleton className="skeleton-line skeleton-task-title" style={{ width: `${48 + index % 3 * 12}%` }} />
            <Skeleton className="skeleton-line skeleton-task-meta" style={{ width: `${28 + index % 3 * 8}%` }} />
          </div>
          <Skeleton className="skeleton-line skeleton-meta admin-loading-meta" />
        </div>
      ))}
    </div>
  );
}

export function Empty({ title, body }: { title: string; body: string }) {
  return <div className="admin-empty"><strong>{title}</strong><p>{body}</p></div>;
}

export function Segmented<T extends string>({ value, onChange, options, ariaLabel }: {
  value: T;
  onChange: (next: T) => void;
  options: Array<{ value: T; label: string; count?: number }>;
  ariaLabel: string;
}) {
  return (
    <div className="admin-seg" role="group" aria-label={ariaLabel}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          className={value === option.value ? "active" : ""}
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
        >
          {option.label}
          {typeof option.count === "number" ? <small>{option.count}</small> : null}
        </button>
      ))}
    </div>
  );
}

export function SelectField({ label, value, onChange, options, placeholder, ariaLabel, disabled = false }: {
  label?: string;
  value: string;
  onChange: (next: string) => void;
  options: Array<{ value: string; label: string }>;
  placeholder?: string;
  ariaLabel?: string;
  disabled?: boolean;
}) {
  return (
    <label className="admin-field">
      {label ? <span>{label}</span> : null}
      <select value={value} aria-label={ariaLabel ?? label} disabled={disabled} onChange={(event) => onChange(event.target.value)}>
        {placeholder ? <option value="">{placeholder}</option> : null}
        {options.map((option) => <option key={option.value} value={option.value}>{option.label}</option>)}
      </select>
    </label>
  );
}

export function TextField({ label, type = "text", value, onChange, ariaLabel, placeholder }: {
  label?: string;
  type?: "text" | "date" | "search";
  value: string;
  onChange: (next: string) => void;
  ariaLabel?: string;
  placeholder?: string;
}) {
  return (
    <label className="admin-field">
      {label ? <span>{label}</span> : null}
      <input type={type} value={value} placeholder={placeholder} aria-label={ariaLabel ?? label} onChange={(event) => onChange(event.target.value)} />
    </label>
  );
}

export function CheckField({ label, checked, onChange, disabled = false }: { label: string; checked: boolean; onChange: (next: boolean) => void; disabled?: boolean }) {
  return (
    <label className="admin-check">
      <input type="checkbox" checked={checked} disabled={disabled} onChange={(event) => onChange(event.target.checked)} />
      {label}
    </label>
  );
}

export function SectionLabel({ children }: { children: ReactNode }) {
  return <p className="admin-section-label">{children}</p>;
}

export function KeyValue({ label, value, mono = false }: { label: string; value: ReactNode; mono?: boolean }) {
  return (
    <div className="admin-kv">
      <span>{label}</span>
      <b className={mono ? "is-mono" : undefined}>{value}</b>
    </div>
  );
}

/** Wraps Tab from the last control of a modal panel to its first, and back. */
export function cycleFocus(event: KeyboardEvent, panel: HTMLElement | null) {
  const active = document.activeElement;
  if (!panel || !(active instanceof HTMLElement) || !panel.contains(active)) return;
  const items = Array.from(panel.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), a[href], summary, [tabindex]"))
    .filter((node) => node.tabIndex >= 0 && node.getClientRects().length > 0);
  const edge = event.shiftKey ? items[0] : items.at(-1);
  if (!items.length || (active !== edge && active !== panel)) return;
  event.preventDefault();
  (event.shiftKey ? items.at(-1) : items[0])?.focus();
}

/** Right-side drawer for one record. Keeps the list behind it in place, holds
 * the shared page scroll lock while any drawer is open, closes on Escape and
 * backdrop press, and returns focus to the opener. Drawers layer in the order
 * they open: only the topmost answers Escape, so a detail drawer opened over
 * another surface closes alone. */
export function Drawer({ open, onClose, lead, title, subtitle, actions, children, footer, width = 560, backdropClassName }: {
  open: boolean;
  onClose: () => void;
  /** The person's avatar, when the drawer is one person's record. */
  lead?: ReactNode;
  title: string;
  subtitle?: string;
  /** A compact record action that belongs beside the close control, such as
   * the person's unresolved concern flag. */
  actions?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  width?: number;
  backdropClassName?: string;
}) {
  const closeRef = useRef<HTMLButtonElement | null>(null);
  const panelRef = useRef<HTMLElement | null>(null);
  const lastFocus = useRef<Element | null>(null);
  // Callers pass inline closures, so the effect must not depend on onClose:
  // a parent re-render (a typed note, a filter change) would otherwise re-run
  // it, yank focus back to the close button, and drop the open state.
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  useEffect(() => {
    if (!open) return;
    const layer = Symbol("admin-drawer");
    pushDrawerLayer(layer);
    lastFocus.current = document.activeElement;
    closeRef.current?.focus();
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape" && isTopDrawerLayer(layer)) {
        event.stopPropagation();
        onCloseRef.current();
      }
      // A modal panel keeps Tab inside itself. Popovers portal outside it and
      // own their own keys, so only focus within this panel is cycled.
      if (event.key === "Tab" && !event.defaultPrevented && isTopDrawerLayer(layer)) cycleFocus(event, panelRef.current);
    };
    document.addEventListener("keydown", onKeyDown);
    // Reference-counted: two drawers open at once share one lock, and the last
    // one to close restores the body's original inline overflow.
    const releaseScrollLock = acquirePageScrollLock();
    return () => {
      removeDrawerLayer(layer);
      document.removeEventListener("keydown", onKeyDown);
      releaseScrollLock();
      if (lastFocus.current instanceof HTMLElement) lastFocus.current.focus();
    };
  }, [open]);

  if (!open) return null;
  const content = (
    <div
      className={backdropClassName ? `admin-drawer-backdrop ${backdropClassName}` : "admin-drawer-backdrop"}
      onPointerDown={(event) => {
        if (event.target !== event.currentTarget) return;
        // Closing from the backdrop must not move focus to the body: cancelling
        // the pointer default stops the browser from blurring the opener, so
        // the focus restore in the effect's cleanup lands back on the trigger.
        event.preventDefault();
        onClose();
      }}
    >
      <aside ref={panelRef} className="admin-drawer" role="dialog" aria-modal="true" aria-label={title} style={{ width }}>
        <header className="admin-drawer-head">
          <div className={lead ? "admin-drawer-identity" : "min-w-0"}>
            {lead}
            <div className="min-w-0">
              <h2>{title}</h2>
              {subtitle ? <p>{subtitle}</p> : null}
            </div>
          </div>
          <div className="admin-drawer-head-actions">
            {actions}
            <button ref={closeRef} type="button" className="icon" aria-label="Close" onClick={onClose}>
              <X size={16} aria-hidden />
            </button>
          </div>
        </header>
        <div className="admin-drawer-body">{children}</div>
        {footer ? <footer className="admin-drawer-foot">{footer}</footer> : null}
      </aside>
    </div>
  );
  // The drawer portals to the document body so an ancestor transform (page
  // transitions, scroll containers) can never clip or offset the overlay.
  if (typeof document === "undefined") return content;
  return createPortal(content, document.body);
}

/** Action button in the workspace's quiet product language. */
export function AdminButton({ children, onClick, variant = "secondary", disabled, title, ariaLabel, icon: Icon, type = "button" }: {
  children?: ReactNode;
  onClick?: () => void;
  variant?: "primary" | "secondary" | "ghost" | "danger";
  disabled?: boolean;
  title?: string;
  ariaLabel?: string;
  icon?: typeof X;
  type?: "button" | "submit";
}) {
  return (
    <button type={type} className={`admin-button ${variant}`} onClick={onClick} disabled={disabled} title={title} aria-label={ariaLabel}>
      {Icon ? <Icon size={13} aria-hidden /> : null}
      {children}
    </button>
  );
}
