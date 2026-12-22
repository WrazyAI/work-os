import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  BellRing,
  CalendarClock,
  CheckCheck,
  CheckCircle2,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Clock3,
  FileCheck2,
  FileText,
  Flag,
  ListChecks,
  MessageSquareText,
  RefreshCw,
  Scale,
  ShieldAlert,
  Sparkles,
  UserRound,
  X,
} from "lucide-react";
import { Skeleton } from "./LoadingUi";
import { formatWorkOsDate } from "./dateFormat";
import { useAnchoredMenu } from "./taskSurfaces";
import { MASCOT } from "./mascot";
import { renderViewportSurface } from "./viewportSurface";
import { eodNotificationKey } from "@wrazy/work-os-shared/engagement";
import { concernTone } from "@wrazy/work-os-shared/admin-concerns";
import { notificationsBadgeCount, overdueSummary, unreadBellCount } from "./notificationsLogic";
import {
  adminNotificationActivity,
  adminNotificationDecisions,
  adminNotificationPulse,
} from "./admin/adminNotificationModel";
import type { AdminConcernSummary, AdminOverview, AdminSection, AdminSectionFocus } from "./admin/types";
import type { OutstandingEodDay, OutstandingEodStatus } from "./types";

export const OUTSTANDING_STATUS_META: Record<OutstandingEodStatus, { label: string; className: string }> = {
  no_draft: { label: "Needs draft", className: "needs-draft" },
  draft_unsubmitted: { label: "Draft not submitted", className: "draft-open" },
  changes_requested: { label: "Changes requested", className: "changes-requested" },
};

/** The panel names each day by what it needs, so its tag stays one word where
 * the archive's pill spells the status out. */
const OUTSTANDING_ROW: Record<OutstandingEodStatus, { title: string; tag: string; tone?: "alert" }> = {
  no_draft: { title: "Write your EOD", tag: "Needs draft" },
  draft_unsubmitted: { title: "Finish your EOD draft", tag: "Draft" },
  changes_requested: { title: "EOD needs changes", tag: "Returned", tone: "alert" },
};

/** The administration record the Admin tab reads. The app owns the query so a
 * closed bell still carries an accurate badge; the workspace owns where each
 * row lands. */
export type AdminNotificationFeed = {
  overview: AdminOverview | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
  onNavigate: (section: AdminSection, focus?: AdminSectionFocus) => void;
  /** One aggregate concern row. The row is unread only when a concern arrived
   * after this administrator's last acknowledgement. */
  concerns?: AdminConcernSummary | null;
  concernsLoading?: boolean;
  concernsError?: string | null;
  onRetryConcerns?: () => void;
  /** Acknowledge through the latest concern instant the panel displayed, so a
   * concern that arrived during the click remains unread. */
  onAcknowledgeConcerns?: (through: string | null) => void;
};

function weekdayLabel(date: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) return null;
  const parsed = new Date(`${date}T12:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== date) return null;
  try {
    return new Intl.DateTimeFormat("en-US", { timeZone: "UTC", weekday: "long" }).format(parsed);
  } catch {
    return null;
  }
}

function observedLabel(minutes: number) {
  if (!Number.isFinite(minutes) || minutes <= 0) return null;
  const hours = Math.floor(minutes / 60);
  const rest = Math.round(minutes % 60);
  return hours ? `${hours}h ${String(rest).padStart(2, "0")}m observed` : `${rest}m observed`;
}

export function outstandingRowMeta(day: OutstandingEodDay) {
  const outcomes = day.completedTasks > 0 ? `${day.completedTasks} completed task${day.completedTasks === 1 ? "" : "s"}` : null;
  return [weekdayLabel(day.date), observedLabel(day.observedMinutes), outcomes].filter(Boolean).join(" · ");
}

/** One recap the employee has not decided yet, as the panel names it. */
export interface ReadyRecapSummary {
  id: string;
  label: string;
}

function decisionIcon(code: string) {
  if (code === "reports_pending_review") return <FileCheck2 />;
  if (code === "eod_outstanding") return <CalendarClock />;
  if (code === "tasks_overdue") return <CircleAlert />;
  if (code === "evidence_disputed") return <Scale />;
  if (code === "readiness_blocked") return <ShieldAlert />;
  return <Flag />;
}

function activityIcon(kind: AdminOverview["recentActivity"][number]["kind"]) {
  if (kind === "task_completed") return <CircleCheck />;
  if (kind === "eod_submitted") return <FileCheck2 />;
  if (kind === "evidence") return <Sparkles />;
  if (kind === "recap") return <MessageSquareText />;
  return <UserRound />;
}

/** Where the trigger sits. The rail entry opens the panel beside the rail; the
 * masthead icon is used where the settings navigation replaces the rail. */
type BellPlacement = "rail" | "masthead";

const FOCUSABLE = 'button:not([disabled]):not([tabindex="-1"]), [href], [tabindex="0"]';

/** Keep the panel beside the rail while the rail changes width. The offset is
 * written to the elements directly: the panel follows the rail's animation
 * without re-rendering its contents on every frame. */
function useBesideRail(active: boolean, triggerRef: RefObject<HTMLElement | null>, layerRefs: ReadonlyArray<RefObject<HTMLElement | null>>) {
  useLayoutEffect(() => {
    const rail = active ? triggerRef.current?.closest<HTMLElement>(".sidebar-nav") : null;
    if (!rail) return;
    const place = () => {
      const edge = `${Math.round(rail.getBoundingClientRect().right)}px`;
      for (const layer of layerRefs) layer.current?.style.setProperty("--rail-edge", edge);
    };
    place();
    window.addEventListener("resize", place);
    const observer = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(place);
    observer?.observe(rail);
    return () => { window.removeEventListener("resize", place); observer?.disconnect(); };
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps -- refs are stable
}

function EmptyRows() {
  return <ul className="notifications-list" aria-hidden="true">{[0, 1, 2].map((row) => <li key={row} className="notifications-row is-skeleton"><Skeleton className="notifications-skeleton-tile" /><span className="notifications-row-main"><Skeleton className="skeleton-line skeleton-title" /><Skeleton className="skeleton-line skeleton-body" /></span></li>)}</ul>;
}

/**
 * The notification center. One surface, two audiences: the Employee tab is the
 * account's own list of what needs the employee right now; the Admin tab is the
 * live workspace decision queue and team pulse. The active tab starts on the
 * workspace the person is in, so opening it never makes an administrator read
 * their personal reminders first.
 *
 * Reading and resolving stay separate. A row that has been on screen for a
 * second is recorded as seen straight away, but keeps its unread mark until the
 * panel closes: the marks say what is new since the last visit, and would mean
 * nothing if opening the panel erased them.
 */
export function NotificationsBell({ memoryCandidates, recap, overdueTasks, days, memoryKeys, overdueKeys, overdueDigestKey, recapKey, eodKeys, readKeys, onSeen, onTabViewed, loading, error, open, onToggle, onClose, onSelect, onOpenMemory, onOpenRecap, onOpenOverdue, onRetry, admin, defaultTab = "employee", placement = "masthead" }: {
  memoryCandidates: number;
  recap: ReadyRecapSummary | null;
  overdueTasks: number;
  days: OutstandingEodDay[];
  /** Current underlying keys. Aggregate rows mark every key when seen. */
  memoryKeys?: readonly string[];
  overdueKeys?: readonly string[];
  /** The daily row marker; it makes the row unread without adding an item. */
  overdueDigestKey?: string | null;
  recapKey?: string | null;
  eodKeys?: readonly string[];
  readKeys?: ReadonlySet<string>;
  onSeen?: (keys: readonly string[], clicked: boolean) => void;
  onTabViewed?: (tab: "employee" | "admin") => void;
  loading: boolean;
  error: string | null;
  open: boolean;
  onToggle: () => void;
  onClose: () => void;
  onSelect: (day: OutstandingEodDay) => void;
  onOpenMemory: () => void;
  onOpenRecap: () => void;
  onOpenOverdue: () => void;
  onRetry: () => void;
  /** Present only for administrators. It supplies the Admin tab and its badge. */
  admin?: AdminNotificationFeed | null;
  /** Which audience the bell starts on when it opens. Reset on every open. */
  defaultTab?: "employee" | "admin";
  placement?: BellPlacement;
}) {
  const inRail = placement === "rail";
  const { triggerRef, menuRef, style } = useAnchoredMenu(open && !inRail);
  const scrimRef = useRef<HTMLDivElement>(null);
  useBesideRail(open && inRail, triggerRef, [menuRef, scrimRef]);
  // The shell passes fresh callbacks on every render. The focus and visibility
  // effects read them from here, so a background refresh never moves the
  // keyboard focus or restarts the one-second reading clock.
  const latest = useRef({ onClose, onSeen, readKeys });
  useLayoutEffect(() => { latest.current = { onClose, onSeen, readKeys }; });
  const bodyRef = useRef<HTMLDivElement>(null);
  const baseId = useId();
  const [tab, setTab] = useState<"employee" | "admin">(defaultTab);
  // Opening the panel starts on the workspace that owns the bell. Reset during
  // render, not in an effect, so the first painted frame is already correct
  // even after a previous visit ended on the other audience.
  const [unreadOnly, setUnreadOnly] = useState(false);
  // Seen during this visit: already recorded, still marked until it ends.
  const [seenThisVisit, setSeenThisVisit] = useState<ReadonlySet<string>>(new Set());
  const [previousOpen, setPreviousOpen] = useState(open);
  if (open !== previousOpen) {
    setPreviousOpen(open);
    setUnreadOnly(false);
    setSeenThisVisit(new Set());
    if (open) setTab(defaultTab);
  }
  const [previousDefaultTab, setPreviousDefaultTab] = useState(defaultTab);
  if (defaultTab !== previousDefaultTab) {
    setPreviousDefaultTab(defaultTab);
    if (open) setTab(defaultTab);
  }
  const hasKeyState = Boolean(memoryKeys || overdueKeys || recapKey || eodKeys);
  const isRead = (key: string) => (readKeys?.has(key) ?? false) && !seenThisVisit.has(key);
  const employeeKeys = [...(memoryKeys ?? []), ...(recapKey ? [recapKey] : []), ...(overdueKeys ?? []), ...(overdueDigestKey ? [overdueDigestKey] : []), ...(eodKeys ?? [])];
  const employeeCount = hasKeyState
    ? unreadBellCount({ memory: memoryKeys ?? [], recap: recapKey ?? null, overdue: overdueKeys ?? [], overdueDigest: overdueDigestKey, eod: eodKeys ?? [] }, new Set(employeeKeys.filter(isRead)))
    : notificationsBadgeCount({ memoryCandidates, recapReady: !!recap, overdueTasks, outstandingEodDays: days.length });
  const hasEmployeeItems = memoryCandidates > 0 || !!recap || overdueTasks > 0 || days.length > 0;
  // The immediate EOD concern replaces the broader 7-day backlog row in the
  // bell, so one missing report is not counted twice. The Overview page keeps
  // the full backlog record.
  const adminDecisions = admin?.overview ? adminNotificationDecisions(admin.overview) : [];
  const suppressEodBacklog = (admin?.concerns?.pendingByKind.eod_missing ?? 0) > 0;
  const visibleAdminDecisions = adminDecisions.filter((decision) => !(suppressEodBacklog && decision.code === "eod_outstanding"));
  const adminCount = visibleAdminDecisions.reduce((total, decision) => total + decision.count, 0)
    + (admin?.concerns?.unread ?? 0);
  const showTabs = Boolean(admin);
  const activeTab = showTabs ? tab : "employee";
  // While the panel is open the badge follows the audience being read; when it
  // closes it snaps back to the one the next open will show. The accessible
  // label uses the same audience as the count.
  const closedAudience = showTabs && defaultTab === "admin" ? "admin" : "employee";
  const audience = open ? activeTab : closedAudience;
  const count = open
    ? activeTab === "admin" ? adminCount : employeeCount
    : closedAudience === "admin" ? adminCount : employeeCount;
  const openItems = memoryCandidates + (recap ? 1 : 0) + overdueTasks + days.length;
  const label = count > 0
    ? audience === "admin" || !hasKeyState
      ? `Notifications, ${count} item${count === 1 ? "" : "s"} need attention`
      : `Notifications, ${count} unread`
    : "Notifications";
  const tracksReading = !!onSeen;
  const unread = (keys: readonly string[]) => keys.some((key) => !isRead(key));
  const activeTabId = `${baseId}-${activeTab}-tab`;
  const panelId = `${baseId}-panel`;

  useEffect(() => {
    // A tab is a new list: never inherit the previous audience's scroll offset.
    if (open) bodyRef.current?.scrollTo({ top: 0 });
  }, [activeTab, open, unreadOnly]);

  useEffect(() => {
    if (!open) return;
    const previousFocus = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const frame = window.requestAnimationFrame(() => {
      const firstRow = menuRef.current?.querySelector<HTMLElement>(".notifications-row");
      const selectedTab = menuRef.current?.querySelector<HTMLElement>('.notifications-tab[aria-selected="true"]');
      const close = menuRef.current?.querySelector<HTMLElement>(".notifications-close");
      // The anchored-menu effect fixes the card only a frame after mount; until
      // then it sits at the document's end, where a plain focus() would scroll
      // the window there. A detached surface never shifts the user's scroll
      // position (design §8.3).
      (firstRow ?? selectedTab ?? close)?.focus({ preventScroll: true });
    });
    const onKey = (event: globalThis.KeyboardEvent) => {
      // A layer above the panel has already taken this Escape.
      if (event.key === "Escape" && !event.defaultPrevented) { event.preventDefault(); latest.current.onClose(); }
    };
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target instanceof Node ? event.target : null;
      if (!target || (!menuRef.current?.contains(target) && !triggerRef.current?.contains(target))) latest.current.onClose();
    };
    document.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", onPointerDown);
    return () => {
      window.cancelAnimationFrame(frame);
      document.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", onPointerDown);
      if (previousFocus?.isConnected) previousFocus.focus();
    };
  }, [menuRef, open, triggerRef]);

  /* A pressed control can leave with its own result: Try again gives way to the
   * list, Dismiss to the rest of the queue. The browser then drops focus on the
   * page behind the panel, so the panel takes it back. */
  const focusedRef = useRef<Element | null>(null);
  useLayoutEffect(() => {
    if (!open) { focusedRef.current = null; return; }
    if (!focusedRef.current || focusedRef.current.isConnected) return;
    focusedRef.current = null;
    if (!document.activeElement || document.activeElement === document.body) menuRef.current?.focus({ preventScroll: true });
  });

  const selectTab = (next: "employee" | "admin") => {
    setTab(next);
    onTabViewed?.(next);
  };
  const seenKeysRef = useRef<Set<string>>(new Set());

  /* The first tab shown on open is a view too. User tab changes call
   * selectTab directly, so this records only the opening audience. */
  const openedTabRef = useRef(false);
  useEffect(() => {
    if (!open) {
      openedTabRef.current = false;
      return;
    }
    if (openedTabRef.current) return;
    openedTabRef.current = true;
    onTabViewed?.(activeTab);
  }, [open, activeTab, onTabViewed]);

  /* A row is read when it is actually visible, not merely mounted below a
   * long list. Aggregate rows carry every current key, so seeing the memory or
   * overdue row marks the records it names. */
  useEffect(() => {
    if (!open || !tracksReading || typeof IntersectionObserver === "undefined") return;
    const root = menuRef.current;
    if (!root) return;
    const rows = Array.from(root.querySelectorAll<HTMLElement>("[data-notification-keys]"));
    if (!rows.length) return;
    const pending = new Set<string>();
    let timer: number | null = null;
    const flush = () => {
      if (timer !== null) { window.clearTimeout(timer); timer = null; }
      const keys = [...pending].filter((key) => !seenKeysRef.current.has(key));
      pending.clear();
      if (!keys.length) return;
      for (const key of keys) seenKeysRef.current.add(key);
      const fresh = keys.filter((key) => !latest.current.readKeys?.has(key));
      if (fresh.length) setSeenThisVisit((current) => new Set([...current, ...fresh]));
      latest.current.onSeen?.(keys, false);
    };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        if (!entry.isIntersecting || entry.intersectionRatio < 0.5) continue;
        const keys = (entry.target as HTMLElement).dataset.notificationKeys?.split(/\s+/).filter(Boolean) ?? [];
        for (const key of keys) pending.add(key);
      }
      if (pending.size && timer === null) timer = window.setTimeout(flush, 1_000);
    }, { threshold: [0.5] });
    for (const row of rows) observer.observe(row);
    return () => {
      observer.disconnect();
      if (timer !== null) window.clearTimeout(timer);
    };
  }, [open, tracksReading, activeTab, unreadOnly, memoryCandidates, recap?.id, overdueTasks, overdueDigestKey, days.length]); // eslint-disable-line react-hooks/exhaustive-deps -- row identities are bounded by these list shapes

  const settle = (keys: readonly string[]) => {
    for (const key of keys) seenKeysRef.current.add(key);
    setSeenThisVisit((current) => new Set([...current].filter((key) => !keys.includes(key))));
  };
  const markClicked = (keys: readonly string[]) => {
    if (!keys.length) return;
    settle(keys);
    onSeen?.(keys, true);
  };
  /* The same per-item read record the rows write, for every current key at
   * once. It never confirms, submits, or completes anything. */
  const markAllRead = () => {
    const keys = employeeKeys.filter((key) => !isRead(key));
    if (!keys.length) return;
    settle(keys);
    onSeen?.(keys, false);
  };

  const moveRowFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Tab") {
      // The panel is portaled to the end of the document; Tab stays in it
      // instead of leaving the page. Escape and Close are the ways out.
      const stops = Array.from(menuRef.current?.querySelectorAll<HTMLElement>(FOCUSABLE) ?? []);
      const edge = event.shiftKey ? stops[0] : stops.at(-1);
      const leaving = document.activeElement === edge || (event.shiftKey && document.activeElement === menuRef.current);
      if (!stops.length || (!leaving && menuRef.current?.contains(document.activeElement))) return;
      event.preventDefault();
      (event.shiftKey ? stops.at(-1) : stops[0])?.focus();
      return;
    }
    // The tablist consumes its own arrow keys first; without this guard the
    // bubbling event would also jump into the first row.
    if (event.defaultPrevented) return;
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const rows = Array.from(menuRef.current?.querySelectorAll<HTMLElement>(".notifications-row") ?? []);
    if (!rows.length) return;
    event.preventDefault();
    const current = rows.indexOf(document.activeElement as HTMLElement);
    const next = event.key === "Home" ? 0
      : event.key === "End" ? rows.length - 1
        : event.key === "ArrowDown" ? (current + 1) % rows.length
          : (current - 1 + rows.length) % rows.length;
    rows[next]?.focus();
  };

  const moveTabFocus = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!["ArrowLeft", "ArrowRight", "Home", "End"].includes(event.key)) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'));
    if (!tabs.length) return;
    event.preventDefault();
    const current = tabs.indexOf(document.activeElement as HTMLElement);
    const next = event.key === "Home" ? 0
      : event.key === "End" ? tabs.length - 1
        : event.key === "ArrowRight" ? (current + 1) % tabs.length
          : (current - 1 + tabs.length) % tabs.length;
    const nextTab = tabs[next]?.dataset.tab === "admin" ? "admin" : "employee";
    selectTab(nextTab);
    tabs[next]?.focus();
  };

  /** One personal row: what it is, what it needs, and one press to its exact
   * record. Hidden, not unmounted from the count, by the Unread filter. */
  const personalRow = ({ id, icon, title, meta, tag, tone, keys, className = "", onOpen }: {
    id: string; icon: ReactNode; title: string; meta: string; tag: string; tone?: "alert" | undefined; keys: readonly string[]; className?: string; onOpen: () => void;
  }) => {
    const isUnread = unread(keys);
    if (unreadOnly && !isUnread) return null;
    return <li key={id}>
      <button
        type="button"
        className={`notifications-row${className}${isUnread ? " is-unread" : ""}`}
        data-notification-keys={keys.join(" ")}
        onClick={() => { markClicked(keys); onOpen(); }}
      >
        <span className={`notifications-lead${tone ? " is-error" : ""}`} aria-hidden="true">{icon}</span>
        <span className="notifications-row-main">
          <span className="notifications-row-title">{title}</span>
          <span className="notifications-row-meta">{meta}</span>
        </span>
        {isUnread && <span className="sr-only">Unread</span>}
        <span className={`notifications-tag${tone ? " is-alert" : ""}`}>{tag}</span>
        <ChevronRight aria-hidden="true" />
      </button>
    </li>;
  };
  const group = (title: string, label: string, rows: ReactNode[]) => {
    const visible = rows.filter(Boolean);
    return visible.length ? <section key={title} className="notifications-section" aria-label={label}>
      <h3>{title}</h3>
      <ul className="notifications-list">{visible}</ul>
    </section> : null;
  };

  const employeeBody = () => {
    if (loading && !hasEmployeeItems) return <EmptyRows />;
    if (error && !hasEmployeeItems) return <div className="notifications-notice" role="status"><span>{error}</span><button type="button" onClick={onRetry}><RefreshCw /> Try again</button></div>;
    if (!hasEmployeeItems) return <div className="notifications-summary is-clear">
      <strong>You&apos;re caught up</strong>
      <small>Recaps, memories, overdue tasks, and EODs show up here when they need you.</small>
    </div>;
    const overdueRowKeys = [...(overdueKeys ?? []), ...(overdueDigestKey ? [overdueDigestKey] : [])];
    const groups = [
      group("Waiting for you", "Waiting for your review", [
        memoryCandidates > 0 && personalRow({
          id: "memory", icon: <Sparkles />, className: " review", keys: memoryKeys ?? [], onOpen: onOpenMemory, tag: "Review",
          title: `This is what ${MASCOT.name} remembers about you so far`,
          meta: `${memoryCandidates} proposed fact${memoryCandidates === 1 ? "" : "s"} waiting for your review`,
        }),
        recap && personalRow({
          id: "recap", icon: <Clock3 />, className: " review", keys: recapKey ? [recapKey] : [], onOpen: onOpenRecap, tag: "Review",
          title: "Your recap is ready", meta: `${recap.label || "Your last interval"} is ready to confirm or correct`,
        }),
      ]),
      group("Needs attention", "Tasks needing attention", [
        overdueTasks > 0 && personalRow({
          id: "overdue", icon: <ListChecks />, className: " review overdue", tone: "alert", keys: overdueRowKeys, onOpen: onOpenOverdue, tag: "Overdue",
          title: overdueSummary(overdueTasks), meta: "Unfinished work past its due date",
        }),
      ]),
      group("Outstanding EODs", "Outstanding EODs", days.map((day, index) => {
        const row = OUTSTANDING_ROW[day.status];
        return personalRow({
          id: day.date, icon: <FileText />, tone: row.tone, keys: [eodKeys?.[index] ?? eodNotificationKey(day.date, day.status)], onOpen: () => onSelect(day), tag: row.tag,
          title: row.title, meta: [formatWorkOsDate(day.date), outstandingRowMeta(day) || "Recorded workday"].join(" · "),
        });
      })),
    ];
    return <>
      {error && <div className="notifications-notice is-inline" role="status"><span>{error} Showing the last list.</span><button type="button" onClick={onRetry}><RefreshCw /> Retry</button></div>}
      <div className="notifications-summary">
        <strong>{!hasKeyState ? `${openItems} waiting` : employeeCount > 0 ? `${employeeCount} unread` : "All read"}</strong>
        <small>{hasKeyState ? `${openItems} item${openItems === 1 ? "" : "s"} still open` : "Everything that still needs you"}</small>
      </div>
      {hasKeyState && onSeen ? <div className="notifications-filters" role="group" aria-label="Show">
        <button type="button" aria-pressed={!unreadOnly} onClick={() => setUnreadOnly(false)}>All</button>
        <button type="button" aria-pressed={unreadOnly} onClick={() => setUnreadOnly(true)}>Unread</button>
        {/* aria-disabled, not disabled: finishing the list must not drop the
            keyboard focus that is resting on this button. */}
        <button type="button" className="notifications-mark-read" aria-disabled={employeeCount === 0} onClick={markAllRead}><CheckCheck aria-hidden="true" /> Mark all read</button>
      </div> : null}
      {groups}
      {unreadOnly && groups.every((entry) => !entry) ? <p className="notifications-all-clear">No unread notifications. Choose All to see what is still open.</p> : null}
    </>;
  };

  const adminBody = () => {
    if (!admin) return null;
    if (!admin.overview && admin.loading) return <EmptyRows />;
    if (!admin.overview) {
      return <div className="notifications-notice" role="status">
        <span>{admin.error ?? "The workspace record is not available."}</span>
        <button type="button" onClick={admin.onRetry}><RefreshCw /> Try again</button>
      </div>;
    }
    const pulse = adminNotificationPulse(admin.overview);
    const activity = adminNotificationActivity(admin.overview);
    const concerns = admin.concerns;
    const concernCopy = concerns?.notification;
    const acknowledgeConcerns = () => admin.onAcknowledgeConcerns?.(concerns?.latestPendingAt ?? null);
    return <>
      {admin.error && <div className="notifications-notice is-inline" role="status">
        <span>{admin.error} Showing the last workspace record.</span>
        <button type="button" onClick={admin.onRetry}><RefreshCw /> Retry</button>
      </div>}
      {admin.concernsError ? <div className="notifications-notice is-inline" role="status">
        <span>{admin.concernsError}</span>
        {admin.onRetryConcerns ? <button type="button" onClick={admin.onRetryConcerns}><RefreshCw /> Retry</button> : null}
      </div> : null}
      <section className="notifications-summary is-admin" aria-label="Today across the workspace">
        <strong>{adminCount > 0 ? `${adminCount} need${adminCount === 1 ? "s" : ""} attention` : "Nothing is waiting"}</strong>
        <small className="notifications-pulse">{pulse.map((item) => <span key={item.label}><b>{item.value}</b> {item.label}</span>)}</small>
      </section>
      {concerns && concerns.counts.pending > 0 && concerns.unread > 0 ? <section className={`notifications-concern-row is-${concernTone(concerns.counts.pending)}`} aria-label="Employee concerns">
        <span className="notifications-row-title"><ShieldAlert aria-hidden="true" />{concernCopy?.title ?? `${concerns.counts.pending} unresolved employee concern${concerns.counts.pending === 1 ? "" : "s"}`}</span>
        <span className="notifications-row-meta">{concernCopy?.body ?? "Open People to review them."}</span>
        <div className="notifications-concern-actions">
          <button type="button" className="notifications-concern-view" onClick={() => {
            acknowledgeConcerns();
            admin.onNavigate("people", {
              peopleView: "concerns",
              ...(concerns.counts.pending === 1 && concerns.latest ? { concernId: concerns.latest.id } : {}),
            });
          }}>View concerns <ArrowUpRight aria-hidden="true" /></button>
          <button type="button" className="notifications-concern-dismiss" title="Clears this notice. The concerns stay open in People." onClick={acknowledgeConcerns}>Dismiss</button>
        </div>
      </section> : null}
      <section className="notifications-section" aria-label="Needs your decision">
        <h3>Needs your decision</h3>
        {visibleAdminDecisions.length ? <ul className="notifications-list">{visibleAdminDecisions.map((decision) => <li key={decision.id}>
          <button type="button" className="notifications-row review admin-notification-decision" onClick={() => admin.onNavigate(decision.section, decision.focus)}>
            <span className={`notifications-lead is-${decision.severity}`} aria-hidden="true">{decisionIcon(decision.code)}</span>
            <span className="notifications-row-main">
              <span className="notifications-row-title">{decision.title}</span>
              <span className="notifications-row-meta">{decision.meta}</span>
            </span>
            <span className="sr-only">{decision.action}</span>
            <ArrowUpRight aria-hidden="true" />
          </button>
        </li>)}</ul>
          : <p className="notifications-all-clear"><CheckCircle2 aria-hidden="true" />No decisions are waiting.</p>}
      </section>
      <section className="notifications-section" aria-label="Recent team activity">
        <h3>Recent team activity</h3>
        {activity.length ? <ul className="notifications-list">{activity.map((item) => <li key={item.id}>
          <button type="button" className="notifications-row admin-notification-activity" onClick={() => admin.onNavigate(item.section, item.focus)}>
            <span className="notifications-lead" aria-hidden="true">{activityIcon(item.kind)}</span>
            <span className="notifications-row-main">
              <span className="notifications-row-title">{item.title}</span>
              <span className="notifications-row-meta">{item.meta || "Recorded today"}</span>
            </span>
            <span className="notifications-activity-time">{item.time}</span>
            <ArrowUpRight aria-hidden="true" />
          </button>
        </li>)}</ul>
          : <p className="notifications-all-clear"><CheckCircle2 aria-hidden="true" />No activity has been recorded today yet.</p>}
      </section>
      <button type="button" className="notifications-overview" onClick={() => admin.onNavigate("overview")}>Open overview <ArrowRight aria-hidden="true" /></button>
    </>;
  };

  const audienceTab = (name: "employee" | "admin", title: string, total: number) => <button
    type="button"
    role="tab"
    id={`${baseId}-${name}-tab`}
    data-tab={name}
    className="notifications-tab"
    aria-selected={activeTab === name}
    aria-controls={panelId}
    tabIndex={activeTab === name ? 0 : -1}
    onClick={() => selectTab(name)}
  >
    <span>{title}</span>
    {total > 0 && <em className="notifications-tab-count">{total > 99 ? "99+" : total}</em>}
  </button>;
  const setTrigger = useCallback((node: HTMLButtonElement | null) => { triggerRef.current = node; }, [triggerRef]);
  const BellIcon = count > 0 ? BellRing : Bell;

  return <>
    <button
      type="button"
      className={inRail ? "sidebar-row notifications-bell" : "icon notifications-bell"}
      ref={setTrigger}
      aria-label={label}
      aria-haspopup="dialog"
      aria-expanded={open}
      title={inRail ? undefined : "Notifications"}
      data-sidebar-nav-option={inRail ? "" : undefined}
      data-rail-hint={inRail ? label.replace(", ", " · ") : undefined}
      onClick={onToggle}
    >
      {inRail ? <>
        <span className="sidebar-row-icon"><BellIcon size={18} strokeWidth={1.8} /></span>
        <span className="sidebar-row-copy"><span className="sidebar-row-copy-full">Notifications</span><span className="sidebar-row-copy-short" aria-hidden="true">Inbox</span></span>
        {count > 0 && <span className="sidebar-row-count notifications-bell-count" aria-hidden="true">{count > 99 ? "99+" : count}</span>}
      </> : <>
        <BellIcon size={17} />
        {count > 0 && <em className="notifications-bell-count" aria-hidden="true">{count > 9 ? "9+" : count}</em>}
      </>}
    </button>
    {open && renderViewportSurface(<>
      {inRail ? <div className="notifications-scrim" aria-hidden="true" ref={scrimRef} /> : null}
      <div
        className={`notifications-card${inRail ? " is-beside-rail" : ""}${activeTab === "admin" ? " is-admin" : ""}`}
        role="dialog"
        aria-label="Notifications"
        ref={menuRef}
        tabIndex={-1}
        style={inRail ? undefined : style}
        onFocus={(event) => { focusedRef.current = event.target; }}
        onKeyDown={moveRowFocus}
      >
        <header className={`notifications-head${showTabs ? " has-tabs" : ""}`}>
          <h2>Notifications</h2>
          <button type="button" className="notifications-close" aria-label="Close notifications" onClick={onClose}><X aria-hidden="true" /></button>
          {showTabs && <div className="notifications-tabs" role="tablist" aria-label="Notification audience" onKeyDown={moveTabFocus}>
            {audienceTab("employee", "Employee", employeeCount)}
            {audienceTab("admin", "Admin", adminCount)}
          </div>}
        </header>
        <div
          className="notifications-body"
          ref={bodyRef}
          id={panelId}
          role={showTabs ? "tabpanel" : undefined}
          aria-labelledby={showTabs ? activeTabId : undefined}
          aria-busy={activeTab === "admin" ? (admin?.loading ?? false) : loading}
        >
          {activeTab === "admin" ? adminBody() : employeeBody()}
        </div>
      </div>
    </>)}
  </>;
}
