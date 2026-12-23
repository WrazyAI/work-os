import { createElement, type ReactNode } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import AdminWorkspace, { type AdminNotifications } from "./AdminWorkspace";
import { NotificationProvider } from "../NotificationFlyouts";
import { adminPreviewConcernSummary, adminPreviewOverview } from "./adminFixtures";
import type { AdminSection, SessionResponse } from "./types";
import SidebarNav from "../SidebarNav";

const noop = () => undefined;

const session: SessionResponse = {
  organizationId: "org-test",
  role: "admin",
  personId: "p-admin",
  userId: "u-admin",
  featureFlags: {},
};

const notifications: AdminNotifications = {
  memoryCandidates: 0,
  recap: null,
  overdueTasks: 0,
  days: [],
  loading: false,
  error: null,
  open: false,
  onToggle: noop,
  onClose: noop,
  onSelect: noop,
  onOpenMemory: noop,
  onOpenRecap: noop,
  onOpenOverdue: noop,
  onRetry: noop,
};

function render(overrides: Partial<Parameters<typeof AdminWorkspace>[0]> = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const Component = AdminWorkspace as (props: Parameters<typeof AdminWorkspace>[0]) => ReactNode;
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client },
      createElement(NotificationProvider, null,
        createElement(Component, { session, notifications, section: "overview", focus: {}, onNavigate: noop, onOpenRecaps: noop, onSwitchToEmployee: noop, onSignOut: noop, ...overrides }))),
  );
}

describe("native Payroll navigation", () => {
  it("appears in the administration rail", () => {
    expect(render()).toContain('aria-label="Payroll"');
  });

  it("opens the native audits stage, never for a non-admin session", () => {
    expect(render({ section: "payroll" })).toContain("Loading payroll audits");
    expect(render({ section: "payroll", session: { ...session, role: "employee" } })).not.toContain("Loading payroll audits");
  });

  it("keeps the synthetic payroll ledger behind the same admin boundary", () => {
    const payrollPreview = { page: "Sample ledger", refresh: noop };
    expect(render({ section: "payroll", payrollPreview })).toContain("Sample ledger");
    expect(render({ section: "payroll", payrollPreview, session: { ...session, role: "employee" } })).not.toContain("Sample ledger");
  });

  it("offers New audit on the single audits view, without an approval action", () => {
    const markup = render({ section: "payroll" });
    expect(markup).toContain("New audit");
    expect(markup).not.toContain('aria-label="Payroll view"');
    expect(markup).not.toContain(">Records<");
    expect(markup).not.toContain("Approve payable hours");
  });

  it("is absent from the personal workspace rail", () => {
    const markup = renderToStaticMarkup(createElement(SidebarNav, { mode: "employee", activeView: "day", onNavigate: noop, onNewChat: noop }));
    expect(markup).not.toContain('aria-label="Payroll"');
  });
});

describe("administration People concern entry", () => {
  it("colors and labels the masthead entry from the pending count", () => {
    const markup = render({ section: "people", concernSummary: adminPreviewConcernSummary("dense") });
    expect(markup).toContain("admin-concerns-button is-watch");
    expect(markup).toContain("3 concerns");
    expect(markup).toContain('aria-label="Open employee concerns, 3 unresolved concerns"');
  });

  it("is calm at zero and stays on the People section", () => {
    const clear = render({ section: "people", concernSummary: adminPreviewConcernSummary("empty") });
    expect(clear).toContain("admin-concerns-button is-clear");
    expect(clear).toContain("Concerns");
    const overview = render({ section: "overview", concernSummary: adminPreviewConcernSummary("dense") });
    expect(overview).not.toContain("admin-concerns-button");
  });
});

describe("administration concern rail badge", () => {
  const nav = (concernCount: number) => renderToStaticMarkup(createElement(SidebarNav, {
    mode: "admin",
    activeView: "day",
    onNavigate: noop,
    onNewChat: noop,
    adminSection: "people",
    onAdminNavigate: noop,
    concernCount,
    onOpenConcerns: noop,
  }));

  it("keeps the People row on the roster and gives the count its own Concerns control", () => {
    const markup = nav(12);
    expect(markup).toContain('aria-label="People"');
    expect(markup).toContain('aria-label="Open 12 unresolved employee concerns"');
    expect(markup).toContain('class="sidebar-concern-badge is-alert"');
  });

  it("uses the watch tone for a small unresolved batch", () => {
    expect(nav(3)).toContain('class="sidebar-concern-badge is-watch"');
  });

  it("renders no badge when the ledger is clear", () => {
    expect(nav(0)).not.toContain("sidebar-concern-badge");
    expect(nav(0)).toContain('aria-label="People"');
  });
});

describe("administration rail pending counts", () => {
  it("reads the task and EOD counts from the admin overview feed", () => {
    const markup = render({
      notifications: {
        ...notifications,
        admin: {
          overview: adminPreviewOverview("dense"),
          loading: false,
          error: null,
          onRetry: noop,
          onNavigate: noop,
        },
      },
    });
    expect(markup).toContain('aria-label="Tasks &amp; Recaps, 5 tasks overdue"');
    expect(markup).toContain('aria-label="EOD Review, 2 EOD reports awaiting review"');
  });
});

describe("administration loading states", () => {
  it("holds the overview's own layout while it loads", () => {
    const markup = render({ section: "overview" });
    expect(markup).toContain('aria-label="Loading overview" aria-busy="true"');
    expect(markup).not.toContain("No decisions");
  });
  it.each<AdminSection>(["people", "tasks", "review", "payroll", "insights", "evidence", "settings"])(
    "uses the shared companion skeleton while %s loads",
    (section) => {
      const markup = render({ section });
      expect(markup).toMatch(/class="skeleton /);
      expect(markup).toContain('aria-busy="true"');
    },
  );
});

describe("administration Settings masthead", () => {
  it("does not repeat a purpose subtitle under the Settings title", () => {
    const markup = render({ section: "settings" });
    expect(markup).toContain("Settings");
    expect(markup).not.toContain("Your own settings, then the workspace's configuration");
  });
});

describe("administration masthead profile entry", () => {
  it("opens the account's profile through the same avatar contract as the employee masthead", () => {
    const markup = render({ profile: { name: "Ada Lovelace", avatarUrl: null, onOpen: noop } });
    expect(markup).toContain('aria-label="Profile for Ada Lovelace"');
    expect(markup).toContain('title="Open profile settings"');
    expect(markup).toContain('class="avatar"');
    expect(markup).toContain("AL");
  });

  it("renders no avatar while the shell supplies no profile record", () => {
    const markup = render();
    expect(markup).not.toContain("Profile for ");
    expect(markup).toContain("Switch to employee view");
  });

  it("hides the switch action while the shell withholds the callback", () => {
    // A mapped admin whose context is loading or failed has a personId but no
    // usable switch target; the button must not render a dead control.
    const markup = render({ onSwitchToEmployee: undefined });
    expect(markup).not.toContain("Switch to employee view");
    expect(markup).not.toContain("No personal workday is mapped");
  });
});

describe("administration Tasks & Recaps switch", () => {
  it("renders the labeled switch beside the page title in the masthead and measures it off-flow", () => {
    const markup = render({ section: "tasks", guideView: "admin_tasks", onOpenGuide: noop });
    const titleRow = markup.indexOf('class="masthead-title-row"');
    const firstSwitch = markup.indexOf('aria-label="Tasks and recaps view"');
    const probe = markup.indexOf('class="admin-record-view-probe"');
    const main = markup.indexOf("<main");
    expect(firstSwitch).toBeGreaterThan(titleRow);
    expect(firstSwitch).toBeLessThan(probe);
    expect(probe).toBeLessThan(main);
    expect(markup.slice(main)).not.toContain('aria-label="Tasks and recaps view"');
  });

  it("keeps the narrow fallback off the accessibility tree until it is needed", () => {
    const markup = render({ section: "tasks" });
    expect(markup).toContain('class="admin-record-view-probe" aria-hidden="true"');
    expect(markup).not.toContain("admin-record-views-fallback");
  });
});

describe("administration masthead Otto entry", () => {
  it("renders a labeled Ask Otto button when the shell supplies the resume callback", () => {
    // No mapped personal workday: the administration entry must not depend on
    // the employee switch being available. Ask Otto is the reopen control, so
    // the New chat callback alone is not what gates it.
    const markup = render({ session: { ...session, personId: null }, notifications: null, onOpenOtto: noop });
    expect(markup).toContain('class="admin-switch admin-ask-otto"');
    expect(markup).toContain("Ask Otto");
    expect(markup).toContain("No personal workday is mapped");
  });

  it("falls back to the New chat callback for hosts that predate the resume split", () => {
    const markup = render({ session: { ...session, personId: null }, notifications: null, onNewChat: noop });
    expect(markup).toContain('class="admin-switch admin-ask-otto"');
  });

  it("omits the entry when the shell supplies no callback", () => {
    const markup = render();
    expect(markup).not.toContain("Ask Otto");
  });
});

describe("administration settings personal half", () => {
  it("forwards the supplied personal settings into the settings section only", () => {
    const personalSettings = createElement("p", null, "PERSONAL-HALF-MARKER");
    const settings = render({ section: "settings", personalSettings });
    expect(settings).toContain("PERSONAL-HALF-MARKER");
    const overview = render({ section: "overview", personalSettings });
    expect(overview).not.toContain("PERSONAL-HALF-MARKER");
  });
});

describe("administration masthead refresh control", () => {
  const REFRESH_SECTIONS: AdminSection[] = ["overview", "people", "tasks", "review", "insights", "evidence"];

  it("renders the shared page refresh control on every section but settings", () => {
    for (const section of REFRESH_SECTIONS) {
      const markup = render({ section });
      expect(markup, section).toContain('title="Refresh this page"');
      expect(markup, section).toContain('aria-label="Refresh this page"');
      expect(markup, section).toContain('class="icon"');
    }
    expect(render({ section: "settings" })).not.toContain("Refresh this page");
  });

  it("sits between the notifications bell and the profile avatar", () => {
    const markup = render({ profile: { name: "Ada Lovelace", avatarUrl: null, onOpen: noop } });
    const bell = markup.indexOf("notifications-bell");
    const refresh = markup.indexOf('aria-label="Refresh this page"');
    const avatar = markup.indexOf('aria-label="Profile for Ada Lovelace"');
    expect(bell).toBeGreaterThan(-1);
    expect(refresh).toBeGreaterThan(bell);
    expect(avatar).toBeGreaterThan(refresh);
  });

  it("stays hidden from sessions that are not administrators", () => {
    const markup = render({ session: { ...session, role: "employee" } });
    expect(markup).not.toContain("Refresh this page");
  });

  it("starts enabled: nothing in the section is fetching on first paint", () => {
    const markup = render();
    const button = markup.slice(markup.indexOf('aria-label="Refresh this page"'));
    expect(button.slice(0, 200)).not.toContain("disabled");
    expect(markup).toContain("lucide-refresh-cw");
  });
});

describe("administration masthead copy and floating notices", () => {
  it("renders no purpose subtitle on any administration section", () => {
    for (const section of ["overview", "people", "tasks", "review", "payroll", "insights", "evidence", "settings"] as const) {
      const markup = render({ section });
      expect(markup, `${section} should not render a purpose subtitle`).not.toContain('class="admin-purpose"');
    }
    expect(render({ section: "overview" })).not.toContain("What is happening across the workspace right now.");
    expect(render({ section: "people" })).not.toContain("Roster, schedules, and each teammate's recent record.");
  });

  it("places the page guide beside the page title, ahead of the masthead actions", () => {
    const markup = render({ guideView: "admin_overview", onOpenGuide: noop });
    const title = markup.indexOf("<h1>Overview</h1>");
    const guide = markup.indexOf('class="icon guide-launch"');
    const actions = markup.indexOf('class="mast-actions"');
    expect(title).toBeGreaterThan(-1);
    expect(guide).toBeGreaterThan(title);
    expect(guide).toBeLessThan(actions);
  });

  it("does not embed an in-flow notification region inside the page shell", () => {
    const markup = render({ section: "overview" });
    expect(markup).not.toContain("work-os-notification-region");
    expect(markup).not.toContain("notification-region");
  });
});

it("keeps the Insights prototype inside the admin role gate", () => {
  const insightsPreview = { page: "Sample insights", refresh: noop };
  expect(render({ section: "insights", insightsPreview })).toContain("Sample insights");
  expect(render({ section: "insights", insightsPreview, session: { ...session, role: "employee" } })).not.toContain("Sample insights");
});
