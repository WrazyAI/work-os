import { useEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { createPortal } from "react-dom";
import {
  ArrowLeftRight,
  BriefcaseBusiness,
  Check,
  ChevronDown,
  ChevronRight,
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
import { SIDEBAR_TOGGLE_EVENT } from "./windowChrome";
import { concernTone, type ConcernTone } from "@wrazy/work-os-shared/admin-concerns";
import type { AdminSection } from "./admin/types";

export type SidebarView = "day" | "tasks" | "review" | "insights" | "evidence" | "settings";

/** A pending-work count beside an employee destination. `label` is the
 * accessible sentence the row's name appends, such as "3 pending tasks". */
export type SidebarCount = {
  count: number;
  label: string;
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
  { id: "tasks", label: "Tasks", icon: ListChecks },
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

const PRIMARY_DESTINATION_IDS = new Set<SidebarView>(["day", "tasks", "review"]);
const CONTEXT_DESTINATION_IDS = new Set<SidebarView>(["insights"]);
const ADMIN_PRIMARY_IDS = new Set<AdminSection>(["overview", "people", "tasks"]);
const ADMIN_CONTEXT_IDS = new Set<AdminSection>(["review", "payroll", "insights", "evidence"]);

const menuWidth = 228;

function SidebarGlideGroup({ children, className = "" }: { children: ReactNode; className?: string }) {
  const groupRef = useRef<HTMLDivElement | null>(null);
  const [highlight, setHighlight] = useState({ visible: false, top: 0, height: 0 });

  const moveHighlight = (target: EventTarget | null) => {
    if (!(target instanceof Element)) return;
    const row = target.closest<HTMLElement>("[data-sidebar-row]");
    const group = groupRef.current;
    if (!row || !group) return;
    const groupRect = group.getBoundingClientRect();
    const rowRect = row.getBoundingClientRect();
    setHighlight({ visible: true, top: rowRect.top - groupRect.top, height: rowRect.height });
  };

  return (
    <div
      ref={groupRef}
      className={`sidebar-glide-group ${className}`}
      onPointerMove={(event) => moveHighlight(event.target)}
      onFocusCapture={(event) => moveHighlight(event.target)}
      onPointerLeave={() => setHighlight((current) => ({ ...current, visible: false }))}
      onBlurCapture={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget as Node | null)) {
          setHighlight((current) => ({ ...current, visible: false }));
        }
      }}
    >
      <span
        aria-hidden="true"
        className={`sidebar-glide-highlight${highlight.visible ? " is-visible" : ""}`}
        style={{ transform: `translateY(${highlight.top}px)`, height: highlight.height }}
      />
      {children}
    </div>
  );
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
}) {
  const hasCount = !!count && count.count > 0;
  const accessibleLabel = hasCount ? `${label}, ${count.label}` : label;
  return (
    <div className={`sidebar-row-shell ${className}`} data-sidebar-row>
      <button
        type="button"
        data-sidebar-nav-option
        data-label={label}
        title={hint ? `${accessibleLabel} (${hint})` : accessibleLabel}
        aria-label={accessibleLabel}
        aria-current={active ? "page" : undefined}
        className={`sidebar-row ${active ? "active" : ""}`}
        onClick={onClick}
      >
        <span className="sidebar-row-icon"><Icon size={18} strokeWidth={1.85} /></span>
        <span className="sidebar-row-copy">
          <span className="sidebar-row-copy-full">{label}</span>
          <span className="sidebar-row-copy-short" aria-hidden="true">{shortLabel ?? label}</span>
        </span>
        {hasCount ? <span className="sidebar-row-count" aria-hidden="true">{count.count > 99 ? "99+" : count.count}</span> : null}
      </button>
      {badge && badge.count > 0 ? (
        <button
          type="button"
          className={`sidebar-concern-badge is-${badge.tone}`}
          aria-label={badge.label}
          title={badge.label}
          onClick={(event) => {
            event.stopPropagation();
            badge.onOpen?.();
          }}
        >
          {badge.count > 99 ? "99+" : badge.count}
        </button>
      ) : null}
    </div>
  );
}

function WorkspaceMenu({
  anchor,
  onClose,
  onSettings,
  onSignOut,
  onSwitchWorkspace,
  switchLabel,
  onWhatsNew,
}: {
  anchor: HTMLElement;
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

  useEffect(() => {
    const updatePosition = () => {
      const rect = anchor.getBoundingClientRect();
      const height = menuRef.current?.getBoundingClientRect().height ?? 0;
      // An anchor on the bottom bar opens its menu upward; the top-right
      // workspace control keeps the familiar downward placement.
      const top = rect.top > window.innerHeight / 2
        ? Math.max(12, rect.top - height - 8)
        : rect.bottom + 8;
      const left = Math.min(rect.left, window.innerWidth - menuWidth - 12);
      setPosition({ top, left: Math.max(12, left) });
    };
    updatePosition();
    window.addEventListener("resize", updatePosition);
    window.addEventListener("scroll", updatePosition, true);
    menuRef.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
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
      className="sidebar-workspace-menu"
      style={{ top: position.top, left: position.left }}
    >
      <div className="sidebar-menu-heading">
        <span className="sidebar-menu-mark"><img src={wordmark} alt="" /></span>
        <span><strong>Work OS</strong><small>Current workspace</small></span>
        <Check size={16} aria-hidden="true" />
      </div>
      <div className="sidebar-menu-rule" />
      {onSwitchWorkspace ? (
        <button type="button" role="menuitem" onClick={() => { onClose(); onSwitchWorkspace(); }}>
          <ArrowLeftRight size={16} aria-hidden="true" />
          <span>{switchLabel ?? "Switch workspace"}</span>
          <ChevronRight size={15} aria-hidden="true" />
        </button>
      ) : null}
      <button type="button" role="menuitem" onClick={() => { onClose(); onSettings(); }}>
        <Settings size={16} aria-hidden="true" />
        <span>Workspace settings</span>
        <ChevronRight size={15} aria-hidden="true" />
      </button>
      {onWhatsNew ? (
        <button type="button" role="menuitem" onClick={() => { anchor.focus(); onClose(); onWhatsNew(); }}>
          <Sparkles size={16} aria-hidden="true" />
          <span>What's new</span>
        </button>
      ) : null}
      {onSignOut && (
        <button type="button" role="menuitem" onClick={() => { onClose(); onSignOut(); }}>
          <LogOut size={16} aria-hidden="true" />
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
}: SidebarNavProps) {
  const [collapsed, setCollapsed] = useState(initiallyCollapsed);
  const [workspaceOpen, setWorkspaceOpen] = useState(false);
  const [collapsedSurfaceHover, setCollapsedSurfaceHover] = useState(false);
  // Below the small class the rail is a labelled bottom bar, so the workspace
  // control opens its menu instead of expanding a rail that no longer exists.
  const [compactNav, setCompactNav] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 560px)").matches);
  const workspaceButtonRef = useRef<HTMLButtonElement | null>(null);
  useEffect(() => {
    const query = window.matchMedia("(max-width: 560px)");
    const update = () => setCompactNav(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  const admin = mode === "admin";
  const activeId: SidebarView | AdminSection = admin ? adminSection ?? "overview" : activeView;
  const navigate = (id: SidebarView | AdminSection) => {
    if (admin) onAdminNavigate?.(id as AdminSection);
    else onNavigate(id as SidebarView);
  };

  const setCollapsedState = (next: boolean) => {
    setCollapsed(next);
    setCollapsedSurfaceHover(false);
    setWorkspaceOpen(false);
  };

  /* The custom app bar's View item and Ctrl+B reach the rail without lifting
     its local collapsed state into the app shell. */
  useEffect(() => {
    const toggle = () => {
      setCollapsed((current) => !current);
      setCollapsedSurfaceHover(false);
      setWorkspaceOpen(false);
    };
    window.addEventListener(SIDEBAR_TOGGLE_EVENT, toggle);
    return () => window.removeEventListener(SIDEBAR_TOGGLE_EVENT, toggle);
  }, []);

  const primary = admin
    ? ADMIN_DESTINATIONS.filter(({ id }) => ADMIN_PRIMARY_IDS.has(id))
    : DESTINATIONS.filter(({ id }) => PRIMARY_DESTINATION_IDS.has(id));
  const context = admin
    ? ADMIN_DESTINATIONS.filter(({ id }) => ADMIN_CONTEXT_IDS.has(id))
    : DESTINATIONS.filter(({ id }) => CONTEXT_DESTINATION_IDS.has(id));
  const settings = admin
    ? ADMIN_DESTINATIONS.filter(({ id }) => id === "settings")
    : DESTINATIONS.filter(({ id }) => id === "settings");

  const updateCollapsedSurfaceHover = (target: EventTarget | null) => {
    if (!collapsed || !(target instanceof Element)) {
      setCollapsedSurfaceHover(false);
      return;
    }
    setCollapsedSurfaceHover(
      !target.closest("[data-sidebar-nav-option]") && !target.closest("[data-sidebar-workspace-trigger]"),
    );
  };

  const handleSidebarPointerMove = (event: ReactPointerEvent<HTMLElement>) => {
    updateCollapsedSurfaceHover(event.target);
  };

  const handleSidebarClick = (event: ReactMouseEvent<HTMLElement>) => {
    if (compactNav || !collapsed || !(event.target instanceof Element)) return;
    if (event.target.closest("[data-sidebar-nav-option]") || event.target.closest("[data-sidebar-workspace-trigger]")) return;
    setCollapsedState(false);
  };

  return (
    <aside
      className="sidebar-nav"
      data-sidebar-collapsed={collapsed ? "true" : "false"}
      data-sidebar-surface-hover={collapsed && collapsedSurfaceHover ? "true" : "false"}
      aria-label="Workspace navigation"
      onPointerMove={handleSidebarPointerMove}
      onPointerLeave={() => setCollapsedSurfaceHover(false)}
      onClick={handleSidebarClick}
    >
      <div className="sidebar-shell">
        <div className="sidebar-header">
          <button
            ref={compactNav ? undefined : workspaceButtonRef}
            type="button"
            data-sidebar-workspace-trigger
            className="sidebar-workspace-trigger"
            aria-label={collapsed && !compactNav ? "Expand sidebar" : "Work OS workspace menu"}
            title={collapsed && !compactNav ? "Expand sidebar" : "Work OS workspace menu"}
            aria-haspopup={collapsed && !compactNav ? undefined : "menu"}
            aria-expanded={collapsed && !compactNav ? undefined : workspaceOpen}
            onClick={() => {
              if (collapsed && !compactNav) {
                setCollapsedState(false);
                return;
              }
              setWorkspaceOpen((current) => !current);
            }}
          >
            <span className="sidebar-workspace-mark">
              <img src={wordmark} alt="" />
              <PanelLeftOpen className="sidebar-workspace-expand-icon" size={18} aria-hidden="true" />
            </span>
            <span className="sidebar-workspace-copy"><strong>Work OS</strong><small>Workspace</small></span>
            <ChevronDown className="sidebar-workspace-chevron" size={16} aria-hidden="true" />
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

        <div className="sidebar-new-chat-wrap">
          <button type="button" data-sidebar-row data-sidebar-nav-option data-label="New chat" title="New chat" aria-label="New chat" className="sidebar-row sidebar-new-chat" onClick={onNewChat}>
            <span className="sidebar-row-icon"><SquarePen size={18} strokeWidth={1.85} /></span>
            <span className="sidebar-row-copy">New chat</span>
          </button>
        </div>

        {!admin && (
          <>
            <nav className="sidebar-navigation" aria-label="Work OS">
              <SidebarGlideGroup className="nav-group nav-core">
                {primary.map(({ id, label, shortLabel, icon: Icon }) => (
                  <SidebarRow key={id} icon={Icon} label={label} shortLabel={shortLabel} active={activeId === id} count={counts?.[id as SidebarView]} onClick={() => navigate(id)} />
                ))}
              </SidebarGlideGroup>
              <SidebarGlideGroup className="nav-group nav-context">
                {context.map(({ id, label, shortLabel, icon: Icon }) => (
                  <SidebarRow key={id} icon={Icon} label={label} shortLabel={shortLabel} active={activeId === id} count={counts?.[id as SidebarView]} onClick={() => navigate(id)} />
                ))}
              </SidebarGlideGroup>
            </nav>
          </>
        )}
        {admin ? (
          <nav className="sidebar-navigation" aria-label="Work OS administration">
            <SidebarGlideGroup className="nav-group nav-core">
              {primary.map(({ id, label, shortLabel, icon: Icon }) => (
                <SidebarRow
                  key={id}
                  icon={Icon}
                  label={label}
                  shortLabel={shortLabel}
                  active={activeId === id}
                  onClick={() => navigate(id)}
                  count={adminCounts?.[id as AdminSection]}
                  badge={id === "people" && concernCount > 0 ? {
                    count: concernCount,
                    tone: concernTone(concernCount),
                    label: `Open ${concernCount} unresolved employee concern${concernCount === 1 ? "" : "s"}`,
                    onOpen: onOpenConcerns,
                  } : undefined}
                />
              ))}
            </SidebarGlideGroup>
            <SidebarGlideGroup className="nav-group nav-context">
              {context.map(({ id, label, shortLabel, icon: Icon }) => (
                <SidebarRow key={id} icon={Icon} label={label} shortLabel={shortLabel} active={activeId === id} count={adminCounts?.[id as AdminSection]} onClick={() => navigate(id)} />
              ))}
            </SidebarGlideGroup>
          </nav>
        ) : null}

        <div className="sidebar-footer">
          <SidebarGlideGroup className="nav-group nav-settings">
            {settings.map(({ id, label, shortLabel, icon: Icon }) => (
              <SidebarRow key={id} icon={Icon} label={label} shortLabel={shortLabel} active={activeId === id} hint={id === "settings" && !admin ? "Ctrl + ," : undefined} count={admin ? adminCounts?.[id as AdminSection] : counts?.[id as SidebarView]} onClick={() => navigate(id)} />
            ))}
          </SidebarGlideGroup>
        </div>

        {/* Small class only: the bar keeps the destinations, and the account
            menu (switch workspace, what's new, sign out) lives one press away
            instead of consuming another destination slot. */}
        <button
          ref={compactNav ? workspaceButtonRef : undefined}
          type="button"
          data-sidebar-nav-option
          data-sidebar-workspace-trigger
          className="sidebar-row sidebar-mobile-more"
          aria-label="Work OS workspace menu"
          aria-haspopup="menu"
          aria-expanded={workspaceOpen}
          title="Work OS workspace menu"
          onClick={() => setWorkspaceOpen((current) => !current)}
        >
          <span className="sidebar-row-icon"><Menu size={18} strokeWidth={1.85} /></span>
          <span className="sidebar-row-copy"><span className="sidebar-row-copy-full">More</span><span className="sidebar-row-copy-short" aria-hidden="true">More</span></span>
        </button>

        {!admin ? (
          <button type="button" data-sidebar-nav-option className="sidebar-row sidebar-mobile-chat" aria-label="New chat" title="New chat" onClick={onNewChat}>
            <span className="sidebar-row-icon"><SquarePen size={18} strokeWidth={1.85} /></span>
            <span className="sidebar-row-copy"><span className="sidebar-row-copy-full">New chat</span><span className="sidebar-row-copy-short" aria-hidden="true">Chat</span></span>
          </button>
        ) : null}
      </div>

      {workspaceOpen && workspaceButtonRef.current && (
        <WorkspaceMenu
          anchor={workspaceButtonRef.current}
          onClose={() => setWorkspaceOpen(false)}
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
