import { useCallback, useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeftRight,
  BriefcaseBusiness,
  ChevronDown,
  Gauge,
  Images,
  LayoutDashboard,
  ListChecks,
  LogOut,
  Menu,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Sparkles,
  SquarePen,
  Users,
  type LucideIcon,
} from "lucide-react";
import wordmark from "./assets/work-os-mark.png";
import { ProfileAvatar } from "./ProfileSettings";
import { FEATURES } from "./features";
import { useRailTooltip } from "./RailTooltip";
import { glideRail } from "./sidebarMotion";
import { SIDEBAR_TOGGLE_EVENT } from "./windowChrome";
import { moveMenuFocus } from "./taskSurfaces";
import { concernTone, type ConcernTone } from "@wrazy/work-os-shared/admin-concerns";
import type { AdminSection } from "./admin/types";

export type SidebarView = "day" | "tasks" | "review" | "insights" | "evidence" | "settings";

/** A pending-work count beside an employee destination. `label` is the
 * accessible sentence the row's name appends, such as "3 pending tasks". */
export type SidebarCount = {
  count: number;
  label: string;
};

/** Who is signed in, for the rail's footer. `status` is the live workday or
 * workspace state; leave it out when the record does not state one. */
export type SidebarIdentity = {
  name: string;
  avatarUrl?: string | null | undefined;
  status?: { label: string; tone: "on" | "off" | "admin" } | null | undefined;
};

export type SidebarNavProps = {
  activeView: SidebarView;
  onNavigate: (view: SidebarView) => void;
  onNewChat: () => void;
  onSignOut?: () => void;
  initiallyCollapsed?: boolean;
  /** "admin" swaps the rail to the administration destinations. */
  mode?: "employee" | "admin";
  adminSection?: AdminSection;
  onAdminNavigate?: (section: AdminSection) => void;
  /** When present, the workspace menu offers the workspace switch. */
  onSwitchWorkspace?: () => void;
  switchLabel?: string;
  /** Administration only: the workspace menu offers one "What's new" item that
   * opens the bundled changelog. The employee rail reaches it from Settings,
   * so it never passes this. */
  onWhatsNew?: (() => void) | undefined;
  /** Administration only: unresolved employee concerns. The People row keeps
   * its roster destination; the count is its own Concerns entry. */
  concernCount?: number;
  onOpenConcerns?: (() => void) | undefined;
  /** Employee only: pending work beside a destination. The destination itself
   * stays the one action; the count is part of its accessible name. */
  counts?: Partial<Record<SidebarView, SidebarCount>> | undefined;
  /** Administration only: workspace-wide pending work beside a destination. */
  adminCounts?: Partial<Record<AdminSection, SidebarCount>> | undefined;
  identity?: SidebarIdentity | null | undefined;
  /** The workspace's one notifications entry, a rail-placed `NotificationsBell`.
   * The app owns its data and open state; the rail only gives it a place. */
  notifications?: ReactNode;
};

type Destination = {
  id: SidebarView;
  label: string;
  /** The narrow bottom bar has ~46px per destination; the accessible name
   * stays the full label. */
  shortLabel?: string;
  icon: LucideIcon;
};

type AdminDestination = {
  id: AdminSection;
  label: string;
  shortLabel?: string;
  icon: LucideIcon;
};

const DESTINATIONS: Destination[] = [
  { id: "day", label: "My Day", icon: LayoutDashboard },
  { id: "tasks", label: "Tasks & Recaps", icon: ListChecks },
  { id: "review", label: "EOD Review", shortLabel: "EOD", icon: MessageSquareText },
  { id: "insights", label: "Insights", icon: Gauge },
  { id: "settings", label: "Settings", icon: Settings },
];

const ADMIN_DESTINATIONS: AdminDestination[] = [
  { id: "overview", label: "Overview", icon: LayoutDashboard },
  { id: "people", label: "People", icon: Users },
  { id: "tasks", label: "Tasks & Recaps", icon: ListChecks },
  { id: "review", label: "EOD Review", shortLabel: "EOD", icon: MessageSquareText },
  { id: "payroll", label: "Payroll", icon: BriefcaseBusiness },
  { id: "insights", label: "Insights", icon: Gauge },
  { id: "evidence", label: "Evidence", icon: Images },
  { id: "settings", label: "Settings", icon: Settings },
];

/** The app menu lists the same places, so it wears the rail's icons. */
export function destinationIcon(id: string): LucideIcon | undefined {
  return [...DESTINATIONS, ...ADMIN_DESTINATIONS].find((item) => item.id === id)?.icon;
}

/** The one gate on the employee's Evidence page (docs/design-exceptions.md).
 * While it is off, the rail, the Go menu, and Insights all leave the page out. */
const EMPLOYEE_DESTINATIONS: Destination[] = FEATURES.evidence
  ? DESTINATIONS.flatMap((item) => (item.id === "settings" ? [{ id: "evidence" as const, label: "Evidence", icon: Images }, item] : [item]))
  : DESTINATIONS;

/** Above the rail's rule: the work itself. Below it: the records about it. */
const CORE_IDS = new Set<SidebarView>(["day", "tasks", "review"]);
const ADMIN_CORE_IDS = new Set<AdminSection>(["overview", "people", "tasks", "review", "payroll"]);
/** The narrow bottom bar fits three destinations beside Inbox and More. */
const BAR_IDS = new Set<SidebarView>(["day", "tasks", "review"]);
const ADMIN_BAR_IDS = new Set<AdminSection>(["overview", "people", "tasks"]);

const menuWidth = 252;
const COMPACT_NAV_QUERY = "(max-width: 560px)";
const capCount = (count: number) => count > 99 ? "99+" : String(count);

function IdentityAvatar({ identity }: { identity: SidebarIdentity }) {
  return <span className="sidebar-identity-avatar" data-tone={identity.status?.tone}><ProfileAvatar name={identity.name} avatarUrl={identity.avatarUrl} /></span>;
}

function SidebarRow({
  icon: Icon,
  label,
  shortLabel,
  active = false,
  hint,
  onClick,
  className = "",
  badge,
  count,
  collapsed = false,
}: {
  icon: LucideIcon;
  label: string;
  shortLabel?: string | undefined;
  active?: boolean;
  hint?: string | undefined;
  onClick?: () => void;
  className?: string;
  badge?: {
    count: number;
    tone: ConcernTone;
    label: string;
    onOpen?: (() => void) | undefined;
  } | undefined;
  count?: SidebarCount | undefined;
  /** The compact rail shows its own label, so the native one would double it. */
  collapsed?: boolean;
}) {
  const hasCount = !!count && count.count > 0;
  const accessibleLabel = hasCount ? `${label}, ${count.label}` : label;
  return (
    <div className={`sidebar-row-shell ${className}`}>
      <button
        type="button"
        data-sidebar-nav-option
        data-rail-hint={hasCount ? `${label} · ${count.label}` : label}
        data-count={hasCount ? capCount(count.count) : undefined}
        title={collapsed ? undefined : hint ? `${accessibleLabel} (${hint})` : accessibleLabel}
        aria-label={accessibleLabel}
        aria-current={active ? "page" : undefined}
        className={`sidebar-row ${active ? "active" : ""}`}
        onClick={onClick}
      >
        <span className="sidebar-row-icon"><Icon size={18} strokeWidth={1.8} /></span>
        <span className="sidebar-row-copy">
          <span className="sidebar-row-copy-full">{label}</span>
          <span className="sidebar-row-copy-short" aria-hidden="true">{shortLabel ?? label}</span>
        </span>
        {hasCount ? <span className="sidebar-row-count" aria-hidden="true">{capCount(count.count)}</span> : null}
      </button>
      {badge && badge.count > 0 ? (
        <button
          type="button"
          data-sidebar-nav-option
          data-rail-hint={badge.label}
          className={`sidebar-concern-badge is-${badge.tone}`}
          aria-label={badge.label}
          title={collapsed ? undefined : badge.label}
          onClick={(event) => {
            event.stopPropagation();
            badge.onOpen?.();
          }}
        >
          {capCount(badge.count)}
        </button>
      ) : null}
    </div>
  );
}

type MenuDestination = { id: string; label: string; icon: LucideIcon; active: boolean; count?: SidebarCount | undefined; onSelect: () => void };

function WorkspaceMenu({
  anchor,
  sheet,
  identity,
  destinations,
  settingsCount,
  onClose,
  onSettings,
  onSignOut,
  onSwitchWorkspace,
  switchLabel,
  onWhatsNew,
}: {
  anchor: HTMLElement;
  /** Small class: the menu is the sheet above the bottom bar. */
  sheet: boolean;
  identity: SidebarIdentity | null | undefined;
  /** The bottom bar's overflow: every destination it has no slot for. */
  destinations: MenuDestination[];
  settingsCount?: SidebarCount | undefined;
  onClose: () => void;
  onSettings: () => void;
  onSignOut?: () => void;
  onSwitchWorkspace?: (() => void) | undefined;
  switchLabel?: string | undefined;
  onWhatsNew?: (() => void) | undefined;
}) {
  const menuRef = useRef<HTMLDivElement | null>(null);
  const [position, setPosition] = useState(() => {
    const rect = anchor.getBoundingClientRect();
    return { top: rect.bottom + 8, left: rect.left };
  });

  useLayoutEffect(() => {
    const updatePosition = () => {
      const rect = anchor.getBoundingClientRect();
      const height = menuRef.current?.offsetHeight ?? 0;
      // An anchor in the lower half of the rail opens its menu upward.
      const top = rect.top > window.innerHeight / 2
        ? Math.max(12, rect.top - height - 8)
        : rect.bottom + 8;
      const left = Math.min(rect.left, window.innerWidth - menuWidth - 12);
      setPosition({ top, left: Math.max(12, left) });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus({ preventScroll: true });
    return () => {
      window.removeEventListener("resize", updatePosition);
      window.removeEventListener("scroll", updatePosition, true);
    };
  }, [anchor]);

  useEffect(() => {
    const close = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (!target?.closest("[data-sidebar-workspace-trigger]") && !target?.closest("[data-sidebar-workspace-menu]")) onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        anchor.focus();
        onClose();
      } else if (event.key === "Tab") {
        // A menu is one tab stop: leaving it returns to the control it came
        // from and lets the browser move on from there.
        anchor.focus();
        onClose();
      } else {
        moveMenuFocus(event);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [anchor, onClose]);

  return createPortal(
    <div
      ref={menuRef}
      data-sidebar-workspace-menu
      role="menu"
      aria-label="Work OS workspace menu"
      className={`sidebar-workspace-menu${sheet ? " is-sheet" : ""}`}
      style={sheet ? undefined : { top: position.top, left: position.left }}
    >
      <div className="sidebar-menu-heading" role="presentation">
        {identity ? <>
          <IdentityAvatar identity={identity} />
          <span><strong>{identity.name}</strong><small>{identity.status ? `${identity.status.label} · Work OS` : "Work OS"}</small></span>
        </> : <>
          <span className="sidebar-menu-mark"><img src={wordmark} alt="" /></span>
          <span><strong>Work OS</strong><small>Current workspace</small></span>
        </>}
      </div>
      <div className="sidebar-menu-rule" role="presentation" />
      {destinations.map(({ id, label, icon: Icon, active, count, onSelect }) => (
        <button
          key={id}
          type="button"
          role="menuitem"
          aria-current={active ? "page" : undefined}
          aria-label={count && count.count > 0 ? `${label}, ${count.label}` : undefined}
          onClick={() => { onClose(); onSelect(); }}
        >
          <Icon size={17} aria-hidden="true" />
          <span>{label}</span>
          {count && count.count > 0 ? <b aria-hidden="true">{capCount(count.count)}</b> : null}
        </button>
      ))}
      {destinations.length ? <div className="sidebar-menu-rule" role="presentation" /> : null}
      {onSwitchWorkspace ? (
        <button type="button" role="menuitem" onClick={() => { onClose(); onSwitchWorkspace(); }}>
          <ArrowLeftRight size={17} aria-hidden="true" />
          <span>{switchLabel ?? "Switch workspace"}</span>
        </button>
      ) : null}
      <button type="button" role="menuitem" aria-label={settingsCount && settingsCount.count > 0 ? `Workspace settings, ${settingsCount.label}` : undefined} onClick={() => { onClose(); onSettings(); }}>
        <Settings size={17} aria-hidden="true" />
        <span>Workspace settings</span>
        {settingsCount && settingsCount.count > 0 ? <b aria-hidden="true">{capCount(settingsCount.count)}</b> : null}
      </button>
      {onWhatsNew ? (
        <button type="button" role="menuitem" onClick={() => { anchor.focus(); onClose(); onWhatsNew(); }}>
          <Sparkles size={17} aria-hidden="true" />
          <span>What's new</span>
        </button>
      ) : null}
      {onSignOut && (
        <button type="button" role="menuitem" onClick={() => { onClose(); onSignOut(); }}>
          <LogOut size={17} aria-hidden="true" />
          <span>Sign out</span>
        </button>
      )}
    </div>,
    document.body,
  );
}

export default function SidebarNav({
  activeView,
  onNavigate,
  onNewChat,
  onSignOut,
  initiallyCollapsed = true,
  mode = "employee",
  adminSection,
  onAdminNavigate,
  onSwitchWorkspace,
  switchLabel,
  onWhatsNew,
  concernCount = 0,
  onOpenConcerns,
  counts,
  adminCounts,
  identity,
  notifications,
}: SidebarNavProps) {
  const [collapsed, setCollapsed] = useState(initiallyCollapsed);
  // The brand, the identity row, and the bottom bar's More all open the one
  // workspace menu; the control that opened it is where focus returns.
  const [menuAnchor, setMenuAnchor] = useState<{ id: "brand" | "identity" | "more"; element: HTMLElement } | null>(null);
  // The pointer is on the rail but on none of its controls: a click there
  // opens or closes the rail, and the brand mark previews which.
  const [surfaceHover, setSurfaceHover] = useState(false);
  const menuOpenAtPress = useRef(false);
  const railRef = useRef<HTMLElement | null>(null);
  const glide = useRef<Animation[]>([]);
  const settledCollapsed = useRef(collapsed);
  // Below the small class the rail is a labelled bottom bar, so the workspace
  // control opens its menu instead of expanding a rail that no longer exists.
  const [compactNav, setCompactNav] = useState(() => typeof window !== "undefined" && window.matchMedia(COMPACT_NAV_QUERY).matches);
  useEffect(() => {
    const query = window.matchMedia(COMPACT_NAV_QUERY);
    const update = () => { setCompactNav(query.matches); setMenuAnchor(null); };
    setCompactNav(query.matches);
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const admin = mode === "admin";
  const activeId: SidebarView | AdminSection = admin ? adminSection ?? "overview" : activeView;
  const navigate = (id: SidebarView | AdminSection) => {
    if (admin) onAdminNavigate?.(id as AdminSection);
    else onNavigate(id as SidebarView);
  };

  useLayoutEffect(() => {
    if (settledCollapsed.current === collapsed) return;
    settledCollapsed.current = collapsed;
    if (railRef.current && !compactNav) glide.current = glideRail(railRef.current, collapsed, glide.current);
  }, [collapsed, compactNav]);

  // A running glide would outrank the bottom bar's own width, and must not
  // outlive the rail it belongs to.
  useLayoutEffect(() => {
    const stop = () => {
      for (const animation of glide.current) animation.cancel();
      glide.current = [];
    };
    if (compactNav) stop();
    return stop;
  }, [compactNav]);

  const setCollapsedState = (next: boolean) => {
    setCollapsed(next);
    setSurfaceHover(false);
    setMenuAnchor(null);
  };

  /* The custom app bar's View item and Ctrl+B reach the rail without lifting
     its local collapsed state into the app shell. */
  useEffect(() => {
    const toggle = () => {
      setCollapsed((current) => !current);
      setSurfaceHover(false);
      setMenuAnchor(null);
    };
    window.addEventListener(SIDEBAR_TOGGLE_EVENT, toggle);
    return () => window.removeEventListener(SIDEBAR_TOGGLE_EVENT, toggle);
  }, []);

  const closeMenu = useCallback(() => setMenuAnchor(null), []);
  const toggleMenu = (id: "brand" | "identity" | "more", element: HTMLElement) => setMenuAnchor((current) => current?.id === id ? null : { id, element });
  const compactRail = collapsed && !compactNav;
  const { handlers: tooltipHandlers, tooltip } = useRailTooltip(compactRail && !menuAnchor);

  const all: Array<Destination | AdminDestination> = admin ? ADMIN_DESTINATIONS : EMPLOYEE_DESTINATIONS;
  const coreIds: ReadonlySet<string> = admin ? ADMIN_CORE_IDS : CORE_IDS;
  const barIds: ReadonlySet<string> = admin ? ADMIN_BAR_IDS : BAR_IDS;
  const core = all.filter(({ id }) => coreIds.has(id));
  const settings = all.filter(({ id }) => id === "settings");
  const context = all.filter(({ id }) => !coreIds.has(id) && id !== "settings");
  const overflow = all.filter(({ id }) => !barIds.has(id) && id !== "settings");
  const countFor = (id: string) => admin ? adminCounts?.[id as AdminSection] : counts?.[id as SidebarView];
  const overflowActive = !barIds.has(activeId);
  const overflowPending = [...overflow, ...settings].some(({ id }) => (countFor(id)?.count ?? 0) > 0);
  const renderRow = ({ id, label, shortLabel, icon: Icon }: Destination | AdminDestination) => (
    <SidebarRow
      key={id}
      icon={Icon}
      label={label}
      shortLabel={shortLabel ?? (id === "tasks" ? "Tasks" : undefined)}
      collapsed={compactRail}
      active={activeId === id}
      className={barIds.has(id) ? "" : "is-overflow"}
      hint={id === "settings" && !admin ? "Ctrl + ," : undefined}
      count={countFor(id)}
      onClick={() => navigate(id)}
      badge={admin && id === "people" && concernCount > 0 ? {
        count: concernCount,
        tone: concernTone(concernCount),
        label: `Open ${concernCount} unresolved employee concern${concernCount === 1 ? "" : "s"}`,
        onOpen: onOpenConcerns,
      } : undefined}
    />
  );

  // Menus and panels are portaled but still bubble here, so the rail only
  // answers for what it actually contains.
  const isSurface = (event: ReactMouseEvent<HTMLElement>) =>
    !compactNav
    && event.target instanceof Element
    && event.currentTarget.contains(event.target)
    && !event.target.closest("button, a");

  const handleSidebarPointerMove = (event: ReactPointerEvent<HTMLElement>) => setSurfaceHover(isSurface(event));

  const handleSidebarClick = (event: ReactMouseEvent<HTMLElement>) => {
    // The press that dismisses an open menu does only that.
    if (!isSurface(event) || menuOpenAtPress.current) return;
    setCollapsedState(!collapsed);
  };

  const SurfaceIcon = collapsed ? PanelLeftOpen : PanelLeftClose;

  return (
    <aside
      ref={railRef}
      className="sidebar-nav"
      data-sidebar-mode={mode}
      data-sidebar-collapsed={collapsed ? "true" : "false"}
      data-sidebar-surface-hover={surfaceHover ? "true" : "false"}
      aria-label="Workspace navigation"
      {...tooltipHandlers}
      onPointerMove={handleSidebarPointerMove}
      onPointerDown={() => { menuOpenAtPress.current = menuAnchor !== null; }}
      onPointerLeave={() => { setSurfaceHover(false); tooltipHandlers.onPointerLeave(); }}
      onClick={handleSidebarClick}
    >
      <div className="sidebar-shell">
        <div className="sidebar-header">
          <button
            type="button"
            data-sidebar-workspace-trigger
            data-rail-hint="Expand sidebar"
            className="sidebar-workspace-trigger"
            aria-label={collapsed && !compactNav ? "Expand sidebar" : "Work OS workspace menu"}
            title={compactRail ? undefined : "Work OS workspace menu"}
            aria-haspopup={compactRail ? undefined : "menu"}
            aria-expanded={compactRail ? false : menuAnchor?.id === "brand"}
            onClick={(event) => {
              if (collapsed && !compactNav) {
                setCollapsedState(false);
                return;
              }
              toggleMenu("brand", event.currentTarget);
            }}
          >
            <span className="sidebar-workspace-mark">
              <img src={wordmark} alt="" />
              <SurfaceIcon className="sidebar-workspace-expand-icon" size={18} aria-hidden="true" />
            </span>
            <span className="sidebar-workspace-copy"><strong>Work OS</strong></span>
            <ChevronDown className="sidebar-workspace-chevron" size={14} aria-hidden="true" />
          </button>
          {!collapsed && (
            <button
              type="button"
              className="sidebar-collapse-control"
              aria-label="Collapse sidebar"
              title="Collapse sidebar"
              aria-expanded="true"
              onClick={() => setCollapsedState(true)}
            >
              <PanelLeftClose size={18} aria-hidden="true" />
            </button>
          )}
        </div>

        <div className="sidebar-scroll" data-rail-scroll>
          <button type="button" data-sidebar-nav-option data-rail-hint="New chat" title={compactRail ? undefined : "New chat"} aria-label="New chat" className="sidebar-row sidebar-new-chat" onClick={onNewChat}>
            <span className="sidebar-row-icon"><SquarePen size={18} strokeWidth={1.8} /></span>
            <span className="sidebar-row-copy">New chat</span>
          </button>

          <nav className="sidebar-navigation" aria-label={admin ? "Work OS administration" : "Work OS"}>
            <div className="nav-group nav-core">{core.map(renderRow)}</div>
            <div className="nav-group nav-context">{context.map(renderRow)}</div>
          </nav>

          <div className="sidebar-footer">
            {notifications}
            <div className="nav-group nav-settings">
              {settings.map(renderRow)}
              {onSwitchWorkspace ? (
                <button
                  type="button"
                  data-sidebar-nav-option
                  data-rail-hint={admin ? "Employee view" : "Admin view"}
                  aria-label={admin ? "Switch to employee view" : "Switch to admin view"}
                  title={compactRail ? undefined : admin ? "Switch to employee view" : "Switch to admin view"}
                  className="sidebar-row sidebar-switch"
                  onClick={onSwitchWorkspace}
                >
                  <span className="sidebar-row-icon"><ArrowLeftRight size={18} strokeWidth={1.8} /></span>
                  <span className="sidebar-row-copy">{admin ? "Employee view" : "Admin view"}</span>
                </button>
              ) : null}
            </div>
          </div>
        </div>

        {identity ? (
          <button
            type="button"
            data-sidebar-nav-option
            data-sidebar-workspace-trigger
            data-rail-hint={identity.status ? `${identity.name} · ${identity.status.label}` : identity.name}
            className="sidebar-identity"
            aria-label={`${identity.name}${identity.status ? `, ${identity.status.label}` : ""}. Workspace menu`}
            title={compactRail ? undefined : identity.name}
            aria-haspopup="menu"
            aria-expanded={menuAnchor?.id === "identity"}
            onClick={(event) => toggleMenu("identity", event.currentTarget)}
          >
            <IdentityAvatar identity={identity} />
            <span className="sidebar-identity-copy">
              <strong>{identity.name}</strong>
              {identity.status ? <small data-tone={identity.status.tone}>{identity.status.label}</small> : null}
            </span>
            <ChevronDown className="sidebar-identity-chevron" size={14} aria-hidden="true" />
          </button>
        ) : null}

        {/* Small class only: the bar keeps the first destinations and the
            notifications entry; everything else lives one press away. */}
        <button
          type="button"
          data-sidebar-nav-option
          data-sidebar-workspace-trigger
          className={`sidebar-row sidebar-mobile-more${overflowActive ? " active" : ""}`}
          aria-label={overflowPending ? "More, workspace menu, with pending work" : "More, workspace menu"}
          aria-haspopup="menu"
          aria-expanded={menuAnchor?.id === "more"}
          onClick={(event) => toggleMenu("more", event.currentTarget)}
        >
          <span className="sidebar-row-icon"><Menu size={18} strokeWidth={1.8} /></span>
          <span className="sidebar-row-copy">More</span>
          {overflowPending ? <span className="sidebar-more-dot" aria-hidden="true" /> : null}
        </button>
      </div>
      {tooltip}

      {menuAnchor && (
        <WorkspaceMenu
          anchor={menuAnchor.element}
          sheet={compactNav}
          identity={identity}
          destinations={compactNav ? [
            { id: "new-chat", label: "New chat", icon: SquarePen, active: false, onSelect: onNewChat },
            ...overflow.map(({ id, label, icon }) => ({ id, label, icon, active: activeId === id, count: countFor(id), onSelect: () => navigate(id) })),
          ] : []}
          settingsCount={compactNav ? countFor("settings") : undefined}
          onClose={closeMenu}
          onSettings={() => navigate("settings")}
          onSignOut={onSignOut}
          onSwitchWorkspace={onSwitchWorkspace}
          switchLabel={switchLabel}
          onWhatsNew={onWhatsNew}
        />
      )}
    </aside>
  );
}
