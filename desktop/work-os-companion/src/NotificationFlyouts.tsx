import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { AlertTriangle, Check, Info, X } from "lucide-react";
import { MascotMark } from "./chat/MascotMark";

export type NotificationTone = "success" | "error" | "warning" | "info";
export type NotificationPersistence = "transient" | "persistent";
/** Identity for the card's leading tile: the agent's own mark for reminders it
 * authors, the tone icon otherwise. */
export type NotificationIcon = "otto";

export type NotificationAction = { label: string; onClick: () => void; kind?: "primary" | "quiet" };
export type NotificationProgress = { value: number | null; max: number; valueText: string };

export type AppNotification = {
  id: string;
  tone: NotificationTone;
  title: string;
  message: string;
  persistence?: NotificationPersistence;
  persistenceKey?: string;
  action?: { label: string; onClick: () => void };
  actions?: NotificationAction[];
  progress?: NotificationProgress;
  /** When set, the leading tile renders the agent mark for reviewer reminders. */
  icon?: NotificationIcon;
  /** Review reminders put a visible Dismiss action beside their destination. */
  dismissAsAction?: boolean;
  /** Locks the card while work is in flight: no dismiss control. */
  locked?: boolean;
  /** An error nobody can act on: it clears by itself like a receipt. */
  passing?: boolean;
};

type NotificationOptions = Pick<AppNotification, "icon" | "dismissAsAction" | "passing">;
type NotificationInput = Omit<AppNotification, "id">;
type PersistentOptions = {
  action?: AppNotification["action"];
  actions?: NotificationAction[];
  progress?: NotificationProgress;
  icon?: NotificationIcon;
  locked?: boolean;
};
type NotificationContextValue = {
  notify: (tone: NotificationTone, message: string, title?: string, action?: AppNotification["action"], options?: NotificationOptions) => void;
  success: (message: string, title?: string, action?: AppNotification["action"], options?: NotificationOptions) => void;
  error: (message: string, title?: string, action?: AppNotification["action"], options?: NotificationOptions) => void;
  info: (message: string, title?: string, action?: AppNotification["action"], options?: NotificationOptions) => void;
  persistent: (key: string, message: string, title?: string, tone?: NotificationTone, options?: PersistentOptions) => void;
  clearPersistent: (key: string) => void;
};

const NotificationContext = createContext<NotificationContextValue | null>(null);
const DEFAULT_TITLES: Record<NotificationTone, string> = {
  success: "Done",
  error: "Something went wrong",
  warning: "Needs attention",
  info: "Heads up",
};

function notificationId() {
  return globalThis.crypto?.randomUUID?.() ?? `notification-${Date.now()}-${Math.random().toString(16).slice(2)}`;
}

/** Receipts clear by themselves; everything else waits for the person. */
export function isStandingNotification(notification: Pick<AppNotification, "persistence" | "tone" | "passing">): boolean {
  if (notification.persistence === "persistent") return true;
  return !notification.passing && (notification.tone === "error" || notification.tone === "warning");
}

/** Receipts and one-off failures are capped, oldest first. Standing notices
 * under a key never are: dropping one silently is how update notices got lost. */
export function appendNotification(current: AppNotification[], input: NotificationInput, receiptMaximum = 3, failureMaximum = 5): AppNotification[] {
  const persistence = input.persistence ?? "transient";
  const duplicate = persistence === "persistent" && input.persistenceKey
    ? current.find((item) => item.persistence === "persistent" && item.persistenceKey === input.persistenceKey)
    : current.find((item) => (item.persistence ?? "transient") === persistence && item.tone === input.tone && item.title === input.title && item.message === input.message);
  const item: AppNotification = { ...input, persistence, id: persistence === "persistent" && duplicate ? duplicate.id : notificationId() };
  // A keyed notice updates where it is; anything repeated comes back as new.
  if (duplicate && persistence === "persistent") return current.map((entry) => entry.id === duplicate.id ? item : entry);
  const next = [...current.filter((entry) => entry.id !== duplicate?.id), item];
  const newest = (matches: (entry: AppNotification) => boolean, maximum: number) => new Set(next.filter(matches).slice(-maximum));
  const isFailure = (entry: AppNotification) => entry.persistence !== "persistent" && isStandingNotification(entry);
  const receipts = newest((entry) => !isStandingNotification(entry), receiptMaximum);
  const failures = newest(isFailure, failureMaximum);
  return next.filter((entry) => entry.persistence === "persistent" || receipts.has(entry) || failures.has(entry));
}

const RECEIPT_MS = { success: 6_000, info: 7_000, warning: 10_000, error: 10_000 } as const;
/** Long enough to read the line and reach its button. */
const ACTION_RECEIPT_MS = 10_000;

/** How long a card stays, or null for one that waits to be closed. */
export function notificationAutoDismissMs(notification: AppNotification): number | null {
  if (isStandingNotification(notification)) return null;
  return notification.action || notification.actions?.length ? ACTION_RECEIPT_MS : RECEIPT_MS[notification.tone];
}

export function notificationAriaRole(tone: NotificationTone) {
  return tone === "error" ? "alert" : "status";
}

export function NotificationProvider({ children }: { children: ReactNode }) {
  const [notifications, setNotifications] = useState<AppNotification[]>([]);
  const dismiss = useCallback((id: string) => setNotifications((current) => current.filter((item) => item.id !== id)), []);
  const clearAll = useCallback(() => setNotifications((current) => current.filter((item) => item.locked)), []);
  const clearPersistent = useCallback((key: string) => setNotifications((current) => current.filter((item) => item.persistenceKey !== key)), []);
  const notify = useCallback((tone: NotificationTone, message: string, title = DEFAULT_TITLES[tone], action?: AppNotification["action"], options?: NotificationOptions) => {
    const cleanMessage = message.trim();
    if (!cleanMessage) return;
    setNotifications((current) => appendNotification(current, { tone, title, message: cleanMessage, action, ...options }));
  }, []);
  const persistent = useCallback((key: string, message: string, title = "Needs attention", tone: NotificationTone = "info", options?: PersistentOptions) => {
    const cleanKey = key.trim();
    const cleanMessage = message.trim();
    if (!cleanKey || !cleanMessage) return;
    setNotifications((current) => appendNotification(current, {
      tone,
      title,
      message: cleanMessage,
      action: options?.action,
      actions: options?.actions,
      progress: options?.progress,
      icon: options?.icon,
      locked: options?.locked,
      persistence: "persistent",
      persistenceKey: cleanKey,
    }));
  }, []);
  const value = useMemo<NotificationContextValue>(() => ({
    notify,
    success: (message, title, action, options) => notify("success", message, title, action, options),
    error: (message, title, action, options) => notify("error", message, title, action, options),
    info: (message, title, action, options) => notify("info", message, title, action, options),
    persistent,
    clearPersistent,
  }), [clearPersistent, notify, persistent]);

  useEffect(() => {
    const onError = (event: ErrorEvent) => notify("error", event.error instanceof Error ? event.error.message : event.message || "An unexpected application error occurred.", undefined, undefined, { passing: true });
    const onRejection = (event: PromiseRejectionEvent) => notify("error", event.reason instanceof Error ? event.reason.message : typeof event.reason === "string" ? event.reason : "An unexpected operation failed.", undefined, undefined, { passing: true });
    window.addEventListener("error", onError);
    window.addEventListener("unhandledrejection", onRejection);
    return () => {
      window.removeEventListener("error", onError);
      window.removeEventListener("unhandledrejection", onRejection);
    };
  }, [notify]);

  return <NotificationContext.Provider value={value}>{children}<NotificationFlyouts notifications={notifications} onDismiss={dismiss} onClear={clearAll} /></NotificationContext.Provider>;
}

/** Optional form for shared surfaces that are also rendered in isolated
 * previews/tests without the app-level provider. Production always has one. */
export function useNotificationsOrNull() {
  return useContext(NotificationContext);
}

export function useNotifications() {
  const value = useContext(NotificationContext);
  if (!value) throw new Error("useNotifications must be used inside NotificationProvider");
  return value;
}

export const MAX_VISIBLE_NOTIFICATIONS = 4;
const CLEAR_ALL_FROM = 3;
/** Below this height a fourth card would run into the update strip or Otto. */
const SHORT_WINDOW = "(max-height: 759px)";

/** Reading order, top to bottom: fresh receipts, then what still needs the
 * person, newest first. Standing cards hold the corner, so a receipt coming or
 * going never moves a button somebody is reaching for. */
export function orderNotifications(notifications: AppNotification[]): AppNotification[] {
  const newestFirst = [...notifications].reverse();
  return [
    ...newestFirst.filter((notification) => !isStandingNotification(notification)),
    ...newestFirst.filter(isStandingNotification),
  ];
}

/** The cards shown before "Show more". A burst of receipts gives way to
 * standing notices, never the other way round. */
export function visibleNotifications(ordered: AppNotification[], maximum = MAX_VISIBLE_NOTIFICATIONS): AppNotification[] {
  const standing = ordered.filter(isStandingNotification);
  const receipts = ordered.filter((notification) => !isStandingNotification(notification));
  const shownStanding = standing.slice(0, Math.max(maximum - 1, maximum - receipts.length));
  return [...receipts.slice(0, maximum - shownStanding.length), ...shownStanding];
}

function useVisibleMaximum(): number {
  const [short, setShort] = useState(false);
  useEffect(() => {
    const query = window.matchMedia?.(SHORT_WINDOW);
    if (!query) return;
    const sync = () => setShort(query.matches);
    sync();
    query.addEventListener("change", sync);
    return () => query.removeEventListener("change", sync);
  }, []);
  return short ? MAX_VISIBLE_NOTIFICATIONS - 1 : MAX_VISIBLE_NOTIFICATIONS;
}

/** Side panels keep to one edge and the cards move to the other. */
const SIDE_PANELS = ".work-os-side-panel, .admin-drawer, .admin-recap-folio";

function centredDialogOpen(): boolean {
  return [...document.querySelectorAll('[aria-modal="true"], dialog[open]')].some((dialog) => !dialog.matches(SIDE_PANELS));
}

/** Setup or a welcome is over the whole page. A card under it can't be seen. */
const covered = () => document.querySelector("[data-welcome]") !== null;

/** While a centred dialog is up, the cards that were already waiting when it
 * opened; null while there is none. "all" while the page is covered. Only watches when there is a card to place. */
function useCardsBehindDialog(notifications: AppNotification[]): ReadonlySet<string> | "all" | null {
  const [behind, setBehind] = useState<ReadonlySet<string> | "all" | null>(null);
  const before = useRef<ReadonlySet<string>>(new Set());
  useLayoutEffect(() => {
    if (!notifications.length) {
      before.current = new Set();
      setBehind(null);
      return;
    }
    const check = () => {
      if (covered()) { setBehind("all"); return; }
      if (centredDialogOpen()) { setBehind(before.current); return; }
      before.current = new Set(notifications.map((notification) => notification.id));
      setBehind(null);
    };
    check();
    const observer = new MutationObserver(check);
    observer.observe(document.body, { subtree: true, childList: true, attributes: true, attributeFilter: ["aria-modal", "open", "data-welcome"] });
    return () => observer.disconnect();
  }, [notifications]);
  return behind;
}

export function NotificationFlyouts({ notifications, onDismiss, onClear }: {
  notifications: AppNotification[];
  onDismiss: (id: string) => void;
  onClear?: () => void;
}) {
  const behindDialog = useCardsBehindDialog(notifications);
  /** A dialog's buttons are never covered: cards wait until it closes. A new
   * failure is most likely the dialog's own, so it shows, away from them. */
  const isHeld = (notification: AppNotification) => behindDialog !== null
    && (behindDialog === "all" || notification.tone !== "error" || behindDialog.has(notification.id));
  const everyCard = useMemo(() => orderNotifications(notifications), [notifications]);
  const ordered = everyCard.filter((notification) => !isHeld(notification));
  const [hovered, setHovered] = useState(false);
  const [focused, setFocused] = useState(false);
  const [showAll, setShowAll] = useState(false);
  const listRef = useRef<HTMLDivElement | null>(null);
  const [clocks] = useState<ReceiptClocks>(() => new Map());
  const maximum = useVisibleMaximum();
  const hiddenCount = Math.max(0, ordered.length - maximum);
  const visible = showAll ? ordered : visibleNotifications(ordered, maximum);
  const clearable = ordered.filter((notification) => !notification.locked).length >= CLEAR_ALL_FROM;
  const paused = hovered || focused;

  useEffect(() => {
    if (ordered.length === 0) {
      setHovered(false);
      setFocused(false);
    }
  }, [ordered.length]);
  useEffect(() => {
    if (hiddenCount === 0) setShowAll(false);
  }, [hiddenCount]);

  /** Closing a card from the keyboard moves to its neighbour, not to the page. */
  const handleDismiss = useCallback((id: string) => {
    const list = listRef.current;
    const focusInside = list?.contains(document.activeElement) ?? false;
    const index = ordered.findIndex((item) => item.id === id);
    const neighbour = ordered[index + 1]?.id ?? ordered[index - 1]?.id ?? null;
    onDismiss(id);
    if (!focusInside || !neighbour) return;
    window.requestAnimationFrame(() => {
      list?.querySelector<HTMLElement>(`[data-notification-id="${CSS.escape(neighbour)}"] button`)?.focus();
    });
  }, [onDismiss, ordered]);

  return (
    <section className="notification-flyouts" aria-label="Application notifications" data-paused={paused ? "true" : "false"} data-over-dialog={behindDialog ? "true" : undefined}>
      {everyCard.map((notification) => <ReceiptTimer key={notification.id} notification={notification} paused={paused || isHeld(notification)} clocks={clocks} onDismiss={handleDismiss} />)}
      {ordered.length > 0 && (
        <div
          ref={listRef}
          className="notification-list"
          onMouseEnter={() => setHovered(true)}
          onMouseLeave={() => setHovered(false)}
          onFocus={() => setFocused(true)}
          onBlur={(event) => {
            if (!event.currentTarget.contains(event.relatedTarget as Node | null)) setFocused(false);
          }}
        >
          {visible.map((notification) => (
            <NotificationCard key={notification.id} notification={notification} clocks={clocks} onDismiss={handleDismiss} />
          ))}
          {(hiddenCount > 0 || (clearable && onClear)) && <div className="notification-list-foot">
            {hiddenCount > 0 && <button type="button" aria-expanded={showAll} onClick={() => setShowAll((current) => !current)}>
              {showAll ? "Show fewer" : `Show ${hiddenCount} more`}
            </button>}
            {clearable && onClear && <button type="button" onClick={onClear}>Clear all</button>}
          </div>}
        </div>
      )}
    </section>
  );
}

/** How long each receipt has been counting, for the hairline on its card. */
type ReceiptClocks = Map<string, () => number>;

/** Counts one receipt down whether or not its card is among those shown, so
 * coming out from behind "Show more" never starts it over. */
function ReceiptTimer({ notification, paused, clocks, onDismiss }: {
  notification: AppNotification;
  paused: boolean;
  clocks: ReceiptClocks;
  onDismiss: (id: string) => void;
}) {
  const duration = notificationAutoDismissMs(notification);
  const remainingRef = useRef<number | null>(duration);
  const startedAtRef = useRef<number | null>(null);

  useEffect(() => {
    remainingRef.current = duration;
  }, [duration, notification.id]);

  useEffect(() => {
    if (duration === null) return;
    if (paused) {
      if (startedAtRef.current !== null && remainingRef.current !== null) {
        remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
        startedAtRef.current = null;
      }
      return;
    }
    const wait = remainingRef.current ?? duration;
    if (wait <= 0) {
      onDismiss(notification.id);
      return;
    }
    startedAtRef.current = Date.now();
    const timer = window.setTimeout(() => onDismiss(notification.id), wait);
    return () => {
      window.clearTimeout(timer);
      if (startedAtRef.current !== null && remainingRef.current !== null) {
        remainingRef.current = Math.max(0, remainingRef.current - (Date.now() - startedAtRef.current));
        startedAtRef.current = null;
      }
    };
  }, [duration, notification.id, onDismiss, paused]);

  useEffect(() => {
    if (duration === null) return;
    clocks.set(notification.id, () => duration - (remainingRef.current ?? duration)
      + (startedAtRef.current === null ? 0 : Date.now() - startedAtRef.current));
    return () => { clocks.delete(notification.id); };
  }, [clocks, duration, notification.id]);

  return null;
}

function NotificationCard({ notification, clocks, onDismiss }: {
  notification: AppNotification;
  clocks: ReceiptClocks;
  onDismiss: (id: string) => void;
}) {
  const duration = notificationAutoDismissMs(notification);
  const [elapsed] = useState(() => clocks.get(notification.id)?.() ?? 0);

  const Icon = notification.tone === "success" ? Check : notification.tone === "error" || notification.tone === "warning" ? AlertTriangle : Info;
  const configuredActions = notification.actions ?? (notification.action ? [{ ...notification.action, kind: "primary" as const }] : []);
  const dismissInline = notification.dismissAsAction && !notification.locked;
  const actions: NotificationAction[] = dismissInline
    ? [{ label: "Dismiss", kind: "quiet", onClick: () => onDismiss(notification.id) }, ...configuredActions]
    : configuredActions;
  const progress = notification.progress;
  const progressPercent = progress && progress.value !== null && progress.max > 0 ? Math.max(0, Math.min(100, Math.round((progress.value / progress.max) * 100))) : null;

  return <div
    className={`notification-flyout ${notification.tone} ${notification.persistence ?? "transient"}${notification.locked ? " locked" : ""}`}
    role={notificationAriaRole(notification.tone)}
    aria-atomic="true"
    data-notification-id={notification.id}
    style={duration === null ? undefined : { "--notification-duration": `${duration}ms`, "--notification-elapsed": `${-elapsed}ms` } as CSSProperties}
  >
    <span className={`notification-icon${notification.icon === "otto" ? " is-mascot" : ""}`}>{notification.icon === "otto" ? <MascotMark className="notification-mascot" /> : <Icon size={15} />}</span>
    <div>
      <strong>{notification.title}</strong>
      <p>{notification.message}</p>
      {progress && progressPercent !== null && <div
        className="notification-progress"
        role="progressbar"
        aria-label="Download progress"
        aria-valuemin={0}
        aria-valuemax={progress.max}
        aria-valuenow={progress.value ?? undefined}
        aria-valuetext={progress.valueText}
      ><i style={{ width: `${progressPercent}%` }} /></div>}
      {actions.length > 0 && <div className="notification-actions">{actions.map((entry, actionIndex) => <button
        key={`${entry.label}-${actionIndex}`}
        className={`notification-action${entry.kind === "quiet" ? " quiet" : ""}`}
        type="button"
        onClick={entry.onClick}
      >{entry.label}</button>)}</div>}
    </div>
    {!notification.locked && !dismissInline && <button className="notification-dismiss" type="button" aria-label={`Dismiss ${notification.title}`} onClick={() => onDismiss(notification.id)}><X size={14} /></button>}
    {duration !== null && <i aria-hidden="true" />}
  </div>;
}
