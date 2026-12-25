import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type KeyboardEvent as ReactKeyboardEvent } from "react";
import { Check, ExternalLink, ListFilter, RefreshCw, Square, Volume2 } from "lucide-react";
import type { InboxPage, OttoScope, ReviewedRecap } from "@wrazy/work-os-shared/admin-otto/contracts";
import { computeMenuPlacement } from "../menuPlacement";
import { renderViewportSurface } from "../viewportSurface";
import { fetchAdminOttoInbox } from "./api";
import { ADMIN_INBOX_PAGE_SIZE, createAdminInboxController, type AdminInboxController, type AdminInboxLoad } from "./inbox";
import { adminRecapWindow, adminReviewStatusLabel } from "./labels";
import type { AdminRecapPlayback } from "./AdminRecapView";

/** The employee choice is a presentation filter over the loaded inbox; it is
 * never an authorization boundary. Admin Otto keeps it while a recap is open. */
export type AdminRecapPersonFilter = { id: string; displayName: string };

type AdminRecapPersonOption = AdminRecapPersonFilter & { count: number };

export type AdminRecapInboxProps = {
  scope: OttoScope;
  onOpenRecap: (recap: ReviewedRecap) => void;
  onListen: (recap: ReviewedRecap) => void;
  /** Open the recap in the Tasks & Recaps ledger. */
  onViewInApp: (recap: ReviewedRecap) => void;
  /** Optional typed transport for the local preview and component tests. */
  transport?: AdminInboxLoad;
  initialPage?: InboxPage | null;
  initialError?: string | null;
  /** A presentation fixture for a read that is refreshing over existing rows. */
  refreshing?: boolean;
  /** Mounted without a backend: render this snapshot rather than fetching. */
  previewOnly?: boolean;
  /** Changes when a delivery poll accepted a grouped arrival. The inbox
   * refreshes in place; it never changes the selected recap, steals focus, or
   * scrolls the reader. */
  refreshRevision?: number;
  playback?: AdminRecapPlayback | null;
  recapUpdates?: Record<string, ReviewedRecap>;
  controllerRef?: (controller: AdminInboxController | null) => void;
  onSnapshot?: (snapshot: ReturnType<AdminInboxController["snapshot"]>) => void;
  /** Controlled employee filter. Admin Otto owns it so opening a recap and
   * returning to the inbox does not reset the administrator's choice. */
  personFilter?: AdminRecapPersonFilter | null;
  onPersonFilterChange?: (filter: AdminRecapPersonFilter | null) => void;
};

function remainingLabel(page: InboxPage): string {
  const remaining = Math.max(0, page.total - page.items.length);
  return remaining > 0
    ? `Load ${Math.min(ADMIN_INBOX_PAGE_SIZE, remaining)} more`
    : "Load more";
}

function recapCountLabel(count: number): string {
  return `${count} recap${count === 1 ? "" : "s"}`;
}

/** The reviewed-recap inbox, one read-only row per delivery. */
export function AdminRecapInbox({
  scope,
  onOpenRecap,
  onListen,
  onViewInApp,
  transport,
  initialPage = null,
  initialError = null,
  refreshing: refreshingFixture = false,
  previewOnly = false,
  refreshRevision = 0,
  playback = null,
  recapUpdates = {},
  controllerRef,
  onSnapshot,
  personFilter,
  onPersonFilterChange,
}: AdminRecapInboxProps) {
  void scope;
  const load = transport ?? fetchAdminOttoInbox;
  const [controller] = useState(() => createAdminInboxController(load, initialPage));
  const state = useSyncExternalStore(controller.subscribe, controller.snapshot, controller.snapshot);
  const lastRevision = useRef(refreshRevision);
  const [localPersonFilter, setLocalPersonFilter] = useState<AdminRecapPersonFilter | null>(null);
  const selectedPerson = personFilter !== undefined ? personFilter : localPersonFilter;
  const setSelectedPerson = onPersonFilterChange ?? setLocalPersonFilter;

  useEffect(() => {
    controllerRef?.(controller);
    return () => controllerRef?.(null);
  }, [controller, controllerRef]);

  useEffect(() => {
    onSnapshot?.(state);
  }, [state, onSnapshot]);

  useEffect(() => {
    if (!previewOnly) void controller.refresh();
    return () => controller.dispose();
  }, [controller, previewOnly]);

  useEffect(() => {
    if (lastRevision.current === refreshRevision) return;
    lastRevision.current = refreshRevision;
    if (!previewOnly) void controller.refresh();
  }, [controller, previewOnly, refreshRevision]);

  const page = state.page;
  const people = useMemo<AdminRecapPersonOption[]>(() => {
    const counts = new Map<string, AdminRecapPersonOption>();
    for (const item of page?.items ?? []) {
      const person = item.recap.person;
      const current = counts.get(person.id);
      if (current) current.count += 1;
      else counts.set(person.id, { id: person.id, displayName: person.displayName, count: 1 });
    }
    return [...counts.values()].sort((left, right) => left.displayName.localeCompare(right.displayName, undefined, { sensitivity: "base" }));
  }, [page?.items]);

  const visibleItems = useMemo(() => {
    if (!selectedPerson) return page?.items ?? [];
    return (page?.items ?? []).filter((item) => item.recap.person.id === selectedPerson.id);
  }, [page?.items, selectedPerson]);

  // A refresh can age the chosen employee out of the loaded window. Clear the
  // filter rather than leaving the reader on a list that cannot explain itself.
  useEffect(() => {
    if (!selectedPerson || !page || state.loading) return;
    if (page.items.some((item) => item.recap.person.id === selectedPerson.id)) return;
    setSelectedPerson(null);
  }, [page, selectedPerson, setSelectedPerson, state.loading]);

  const presentedError = state.error ?? (page === null ? initialError : null);
  const initialLoading = state.loading && page === null && !initialError;
  const refreshing = refreshingFixture || (state.refreshing && page !== null);
  const initialFailed = !!presentedError && page === null && !initialLoading;
  const empty = page !== null && page.items.length === 0 && !state.loading && !presentedError;
  const activeIntervalId = playback?.intervalId ?? null;
  const activePlaying = playback?.status === "loading" || playback?.status === "playing";
  const filteredEmpty = !!selectedPerson && visibleItems.length === 0 && page !== null && page.items.length > 0;

  return (
    <section
      className="admin-otto-inbox"
      aria-label="Reviewed recap inbox"
      aria-busy={initialLoading || refreshing || state.loadingMore}
      data-state={initialLoading ? "loading" : initialFailed ? "error" : empty ? "empty" : "ready"}
    >
      <header className="admin-otto-inbox-head">
        <div>
          <h3>Reviewed recaps</h3>
          <p>
            {page
              ? selectedPerson
                ? `${recapCountLabel(visibleItems.length)} from ${selectedPerson.displayName} in this view`
                : `${recapCountLabel(page.total)} from the last 30 days`
              : "Employee-confirmed, corrected, or auto-approved for payroll"}
          </p>
        </div>
        <div className="admin-otto-inbox-head-actions">
          {people.length > 0 || selectedPerson ? (
            <AdminRecapEmployeeFilter
              people={people}
              selected={selectedPerson}
              hasMore={!!page?.nextCursor}
              onSelect={setSelectedPerson}
            />
          ) : null}
          <button
            type="button"
            className="admin-otto-refresh"
            aria-label="Refresh reviewed recaps"
            title="Refresh reviewed recaps"
            disabled={state.loading || state.loadingMore}
            onClick={() => void controller.refresh()}
          >
            <RefreshCw size={14} aria-hidden="true" />
            <span>{refreshing ? "Refreshing" : "Refresh"}</span>
          </button>
        </div>
      </header>

      {initialLoading ? (
        <div className="admin-otto-inbox-loading" role="status">
          <span className="admin-otto-skeleton" aria-hidden="true" />
          <span className="admin-otto-skeleton" aria-hidden="true" />
          <span className="admin-otto-skeleton" aria-hidden="true" />
          <p>Getting reviewed recaps…</p>
        </div>
      ) : null}

      {refreshing ? <p className="admin-otto-inbox-refreshing" role="status">Checking for new recaps…</p> : null}

      {initialFailed ? (
        <div className="admin-otto-inbox-error" role="alert">
          <p>{"Otto couldn't load the recaps."} {presentedError}</p>
          <button type="button" className="admin-otto-secondary" onClick={() => void controller.refresh()}>Try again</button>
        </div>
      ) : null}

      {empty ? (
        <div className="admin-otto-empty">
          <p>No reviewed recaps yet.</p>
          <p className="admin-otto-quiet">When someone confirms or corrects a recap, it appears here.</p>
        </div>
      ) : null}

      {page && page.items.length > 0 ? (
        <>
          {state.error ? (
            <p className="admin-otto-inbox-inline-error" role="alert">
              {state.error}
              <button type="button" onClick={() => void (state.errorAction === "loadMore" ? controller.loadMore() : controller.refresh())}>Retry</button>
            </p>
          ) : null}
          {filteredEmpty ? (
            <div className="admin-otto-empty">
              <p>No recaps from {selectedPerson?.displayName} in this view.</p>
              <p className="admin-otto-quiet">Load older recaps or show every employee.</p>
              <button type="button" className="admin-otto-secondary" onClick={() => setSelectedPerson(null)}>Show all employees</button>
            </div>
          ) : (
            <ol className="admin-otto-inbox-list">
              {visibleItems.map((item) => {
                const recap = recapUpdates[item.recap.intervalId] ?? item.recap;
                const listening = activePlaying && activeIntervalId === recap.intervalId;
                return (
                  <li key={item.deliveryId}>
                    <article className="admin-otto-inbox-item" data-unread={item.seenAt ? undefined : "true"} aria-label={`Reviewed recap for ${recap.person.displayName}`}>
                      <header className="admin-otto-inbox-item-head">
                        <strong>{recap.person.displayName}</strong>
                        <span className={`admin-otto-review-status is-${recap.reviewStatus}`}>
                          {adminReviewStatusLabel(recap.reviewStatus, recap.reviewSource)}
                        </span>
                      </header>
                      <p className="admin-otto-inbox-when">{adminRecapWindow(recap)}</p>
                      {recap.original.headline ? <p className="admin-otto-inbox-headline">{recap.original.headline}</p> : null}
                      {recap.original.detail ? <p className="admin-otto-inbox-detail">{recap.original.detail}</p> : null}
                      <p className="admin-otto-inbox-meta">
                        {item.listenedAt ? "Listened" : "Not listened"}, {item.seenAt ? "seen" : "unread"}
                      </p>
                      <footer className="admin-otto-inbox-actions">
                        <button
                          type="button"
                          className="admin-otto-secondary"
                          data-admin-recap-id={recap.intervalId}
                          data-admin-recap-action="view"
                          onClick={() => onOpenRecap(recap)}
                        >View recap</button>
                        <button
                          type="button"
                          className={`admin-otto-listen${listening ? " is-listening" : ""}`}
                          aria-label={listening ? `Stop reading the recap for ${recap.person.displayName}` : `Listen to the recap for ${recap.person.displayName}`}
                          aria-pressed={listening}
                          onClick={() => onListen(recap)}
                        >
                          {listening ? <Square size={12} aria-hidden="true" /> : <Volume2 size={14} aria-hidden="true" />}
                          {listening ? "Stop" : "Listen"}
                        </button>
                        <button
                          type="button"
                          className="admin-otto-view-app"
                          data-admin-recap-id={recap.intervalId}
                          data-admin-recap-action="view-in-app"
                          aria-label={`View ${recap.person.displayName}'s recap in Tasks & Recaps`}
                          onClick={() => onViewInApp(recap)}
                        >
                          <ExternalLink size={13} aria-hidden="true" />
                          View in App
                        </button>
                      </footer>
                    </article>
                  </li>
                );
              })}
            </ol>
          )}
          <footer className="admin-otto-inbox-footer">
            <p>{selectedPerson
              ? `Showing ${visibleItems.length} from ${selectedPerson.displayName} among ${page.items.length} loaded recaps`
              : `Showing ${page.items.length} of ${page.total}`}</p>
            {page.nextCursor ? (
              <button
                type="button"
                className="admin-otto-secondary"
                disabled={state.loadingMore}
                onClick={() => void controller.loadMore()}
              >
                {state.loadingMore ? "Loading…" : remainingLabel(page)}
              </button>
            ) : null}
          </footer>
        </>
      ) : null}
    </section>
  );
}

/** The employee filter is a custom single-choice menu. Inactive opens the menu;
 * active clears in one press, matching the employee filter's toggle rhythm. */
function AdminRecapEmployeeFilter({ people, selected, hasMore, onSelect }: {
  people: AdminRecapPersonOption[];
  selected: AdminRecapPersonFilter | null;
  hasMore: boolean;
  onSelect: (filter: AdminRecapPersonFilter | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState<{ top: number; left: number } | null>(null);
  const triggerRef = useRef<HTMLButtonElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  // Reposition when the menu opens or its option count changes. Focus is a
  // separate open-only effect so a refresh cannot steal the reader's option.
  useLayoutEffect(() => {
    if (!open) return;
    const trigger = triggerRef.current;
    const menu = menuRef.current;
    if (!trigger || !menu) return;
    const placement = computeMenuPlacement({
      trigger: trigger.getBoundingClientRect(),
      menu: { width: menu.getBoundingClientRect().width, height: menu.getBoundingClientRect().height },
      viewport: { width: window.innerWidth, height: window.innerHeight },
    });
    setPosition({ top: placement.top, left: placement.left });
  }, [open, people.length]);

  useLayoutEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector<HTMLButtonElement>('[role="menuitemradio"]')?.focus();
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const closeOnOutsidePress = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target || triggerRef.current?.contains(target) || menuRef.current?.contains(target)) return;
      setOpen(false);
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      event.preventDefault();
      setOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("pointerdown", closeOnOutsidePress);
    document.addEventListener("keydown", closeOnEscape);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePress);
      document.removeEventListener("keydown", closeOnEscape);
    };
  }, [open]);

  const leaveMenu = (backwards: boolean) => {
    const trigger = triggerRef.current;
    if (!trigger) return;
    if (backwards) {
      trigger.focus();
      return;
    }
    const selector = 'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';
    const candidates = [...document.querySelectorAll<HTMLElement>(selector)]
      .filter((element) => !menuRef.current?.contains(element) && element.tabIndex >= 0);
    const index = candidates.indexOf(trigger);
    const next = index >= 0 ? candidates[index + 1] : null;
    if (next) next.focus();
    else trigger.focus();
  };

  const moveMenuFocus = (event: ReactKeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Tab") {
      event.preventDefault();
      setOpen(false);
      leaveMenu(event.shiftKey);
      return;
    }
    if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
    const items = [...(menuRef.current?.querySelectorAll<HTMLButtonElement>('[role="menuitemradio"]') ?? [])];
    if (!items.length) return;
    event.preventDefault();
    const current = items.findIndex((item) => item === document.activeElement);
    const next = event.key === "Home"
      ? 0
      : event.key === "End"
        ? items.length - 1
        : event.key === "ArrowDown"
          ? current < 0 ? 0 : (current + 1) % items.length
          : current <= 0 ? items.length - 1 : current - 1;
    items[next]?.focus();
  };

  const choose = (person: AdminRecapPersonOption) => {
    onSelect({ id: person.id, displayName: person.displayName });
    setOpen(false);
    window.requestAnimationFrame(() => triggerRef.current?.focus());
  };

  const label = selected ? `Clear employee filter (${selected.displayName})` : "Filter recaps by employee";

  return (
    <>
      <button
        ref={triggerRef}
        type="button"
        className={`recap-filter-button admin-recap-employee-filter${selected ? " is-active" : ""}`}
        aria-label={label}
        title={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-pressed={!!selected}
        onClick={() => {
          if (selected) {
            onSelect(null);
            return;
          }
          setOpen((current) => !current);
        }}
      >
        <ListFilter size={14} strokeWidth={2.2} aria-hidden="true" />
      </button>
      {open ? renderViewportSurface(
        <div
          ref={menuRef}
          className="admin-recap-filter-menu"
          role="menu"
          aria-label="Filter recaps by employee"
          style={{ top: position?.top ?? 0, left: position?.left ?? 0 }}
          onKeyDown={moveMenuFocus}
        >
          <p className="admin-recap-filter-menu-label">Filter by employee</p>
          {people.map((person) => (
            <button
              key={person.id}
              type="button"
              role="menuitemradio"
              tabIndex={-1}
              aria-checked={selected?.id === person.id}
              aria-label={`${person.displayName}, ${recapCountLabel(person.count)}`}
              onClick={() => choose(person)}
            >
              <span>{person.displayName}</span>
              <small>{selected?.id === person.id ? <Check size={13} aria-hidden="true" /> : person.count}</small>
            </button>
          ))}
          {hasMore ? <p className="admin-recap-filter-menu-note">More employees appear as you load older recaps.</p> : null}
        </div>,
      ) : null}
    </>
  );
}
