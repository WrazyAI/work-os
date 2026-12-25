import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import { NotificationsBell, outstandingRowMeta, type AdminNotificationFeed } from "./NotificationsBell";
import { adminPreviewConcernSummary, adminPreviewOverview } from "./admin/adminFixtures";
import type { OutstandingEodDay } from "./types";

// The fixtures are from 2026, and a date leaves out only the current year.
vi.setSystemTime("2026-12-23T12:00:00Z");

const noop = () => undefined;
const days: OutstandingEodDay[] = [
  { date: "2026-09-10", status: "draft_unsubmitted", reportId: "r-1", observedMinutes: 290, completedTasks: 10, hasPlan: true },
  { date: "2026-09-08", status: "no_draft", reportId: null, observedMinutes: 319, completedTasks: 7, hasPlan: true },
];

type Props = Parameters<typeof NotificationsBell>[0];

function render(overrides: Partial<Props> = {}) {
  return renderToStaticMarkup(createElement(NotificationsBell, {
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
    ...overrides,
  }));
}

describe("NotificationsBell trigger", () => {
  it("is the shared round icon button in a page header", () => {
    expect(render({ placement: "header" })).toContain('class="ui-icon-button notifications-bell"');
    expect(render({ placement: "rail" })).toContain('class="sidebar-row notifications-bell"');
  });

  it("hides the count when nothing is waiting", () => {
    const markup = render();
    expect(markup).toContain('aria-label="Notifications"');
    expect(markup).not.toContain("notifications-bell-count");
  });

  it("counts memories, a ready recap, overdue tasks, and outstanding EOD days together", () => {
    const markup = render({ memoryCandidates: 2, recap: { id: "recap-1", label: "2:00–3:00 PM" }, days });
    expect(markup).toContain('aria-label="Notifications, 5 items need attention"');
    expect(markup).toContain("notifications-bell-count");
    expect(markup).toContain(">5<");
    const withOverdue = render({ memoryCandidates: 1, overdueTasks: 2 });
    expect(withOverdue).toContain('aria-label="Notifications, 3 items need attention"');
  });
});

describe("NotificationsBell panel", () => {
  it("lists the memory reminder with a Review action", () => {
    const markup = render({ memoryCandidates: 3, open: true });
    expect(markup).toContain('aria-label="Notifications"');
    expect(markup).toContain("This is what Otto remembers about you so far");
    expect(markup).toContain("3 proposed facts waiting for your review");
    expect(markup).toContain("notifications-lead");
    expect(markup).toContain('<span class="notifications-tag">Review</span>');
  });

  it("lists the ready recap with its interval label", () => {
    const markup = render({ recap: { id: "recap-1", label: "2:00–3:00 PM" }, open: true });
    expect(markup).toContain("Your recap is ready");
    expect(markup).toContain("2:00–3:00 PM is ready to confirm or correct");
  });

  it("names each outstanding EOD by what it needs, with its day and status", () => {
    const markup = render({ days, open: true });
    expect(markup).toContain("Outstanding EODs");
    expect(markup).toContain("Thursday · 4h 50m observed · 10 completed tasks");
    expect(markup).toContain("Sep 10 · Thursday");
    expect(markup).toContain("Finish your EOD draft");
    expect(markup).toContain('<span class="notifications-tag">Draft</span>');
    expect(markup).toContain("Write your EOD");
    expect(markup).toContain('<span class="notifications-tag">Needs draft</span>');
    const returned = render({ days: [{ ...days[0]!, status: "changes_requested" }], open: true });
    expect(returned).toContain("EOD needs changes");
    expect(returned).toContain('<span class="notifications-tag is-alert">Returned</span>');
  });

  it("surfaces overdue tasks as a needs-attention row", () => {
    const markup = render({ overdueTasks: 2, open: true });
    expect(markup).toContain("Needs attention");
    expect(markup).toContain("2 tasks are overdue");
    expect(markup).toContain("Unfinished work past its due date");
    expect(markup).toContain("notifications-lead");
  });

  it("says one task is overdue in the singular", () => {
    const markup = render({ overdueTasks: 1, open: true });
    expect(markup).toContain("1 task is overdue");
  });

  it("keeps the overdue row unread without inflating the badge", () => {
    const overdue = ["overdue:a:2026-12-01", "overdue:b:2026-12-01", "overdue:c:2026-12-01"];
    const markup = render({
      overdueTasks: 3,
      overdueKeys: overdue,
      overdueDigestKey: "overdue:digest:2026-12-10",
      readKeys: new Set(overdue),
      open: true,
    });
    expect(markup).toContain("notifications-row review overdue is-unread");
    expect(markup).toContain('aria-label="Notifications, 1 unread"');
    expect(markup).toContain('data-notification-keys="overdue:a:2026-12-01 overdue:b:2026-12-01 overdue:c:2026-12-01 overdue:digest:2026-12-10"');
  });

  it("shows the caught-up empty state only when nothing is waiting", () => {
    const empty = render({ open: true });
    expect(empty).toContain("caught up");
    const busy = render({ days, open: true });
    expect(busy).not.toContain("caught up");
  });
});

const admin: AdminNotificationFeed = {
  overview: adminPreviewOverview("dense"),
  loading: false,
  error: null,
  onRetry: noop,
  onNavigate: noop,
};

describe("NotificationsBell audiences", () => {
  it("keeps the single employee list when no administration record is supplied", () => {
    const markup = render({ open: true, memoryCandidates: 2 });
    expect(markup).not.toContain("notifications-tabs");
    expect(markup).toContain("This is what Otto remembers about you so far");
  });

  it("puts the audience switcher in the header and keeps the summary to counts", () => {
    const markup = render({ admin, defaultTab: "admin", open: true });
    const headerStart = markup.indexOf('class="notifications-head has-tabs"');
    const tablist = markup.indexOf('role="tablist"');
    const headerEnd = markup.indexOf("</header>");
    expect(markup).not.toContain("<strong>Notifications</strong>");
    expect(headerStart).toBeGreaterThan(-1);
    expect(tablist).toBeGreaterThan(headerStart);
    expect(tablist).toBeLessThan(headerEnd);
    // The Index design states the total once, above the rows it counts; it
    // never restates a row.
    expect(markup.indexOf("notifications-summary")).toBeGreaterThan(headerEnd);
    expect(markup.match(/notifications-summary/g)).toHaveLength(1);
    expect(markup).toContain("<strong>11 need attention</strong>");
    expect(markup).not.toContain("notifications-headline");
    expect(markup).not.toContain("2 EOD reports to review");
    expect(markup).toContain("2 EOD reports are waiting for review");
  });

  it("keeps the header quiet when there is no audience switcher", () => {
    const markup = render({ memoryCandidates: 2, open: true });
    expect(markup).not.toContain('role="tablist"');
    expect(markup).not.toContain("<strong>Notifications</strong>");
    expect(markup).not.toContain("notifications-headline");
    expect(markup.slice(0, markup.indexOf("</header>"))).not.toContain("notifications-summary");
    expect(markup).toContain('aria-label="Close notifications"');
    expect(markup).toContain("2 proposed facts waiting for your review");
  });

  it("opens on the admin tab when the administration workspace is current", () => {
    const markup = render({ admin, defaultTab: "admin", open: true });
    expect(markup).toContain('role="tablist"');
    expect(markup).toContain('data-tab="admin"');
    expect(markup).toContain('aria-selected="true"');
    expect(markup).toContain("2 EOD reports are waiting for review");
    expect(markup).toContain("5 open tasks are past their due date");
    expect(markup).toContain("Needs your decision");
    expect(markup).toContain("Today across the workspace");
    expect(markup).toContain("Recent team activity");
    expect(markup).toContain("Open overview");
    // The bell's badge and accessible name match the audience it will open on.
    expect(markup).toContain('aria-label="Notifications, 11 items need attention"');
    expect(markup).toContain(">9+<");
  });

  it("opens on the employee tab in the employee workspace even when admin data exists", () => {
    const markup = render({ admin, defaultTab: "employee", open: true, memoryCandidates: 2 });
    expect(markup).toContain("This is what Otto remembers about you so far");
    expect(markup).not.toContain("Needs your decision");
    expect(markup).toContain('aria-label="Notifications, 2 items need attention"');
  });

  it("renders the admin empty record without inventing decisions", () => {
    const empty = render({
      admin: { ...admin, overview: adminPreviewOverview("empty") },
      defaultTab: "admin",
      open: true,
    });
    expect(empty).toContain("No decisions are waiting.");
    expect(empty).toContain("No activity has been recorded today yet.");
    expect(empty).not.toContain("EOD reports are waiting for review");
  });

  it("keeps a retry path when the administration record fails to load", () => {
    const failed = render({
      admin: { ...admin, overview: null, loading: false, error: "Workspace notifications could not be loaded." },
      defaultTab: "admin",
      open: true,
    });
    expect(failed).toContain("Workspace notifications could not be loaded.");
    expect(failed).toContain("Try again");
  });
});

describe("NotificationsBell aggregate employee concerns", () => {
  const concerns = adminPreviewConcernSummary("dense");
  const withConcerns: AdminNotificationFeed = {
    ...admin,
    concerns,
    onAcknowledgeConcerns: noop,
    onRetryConcerns: noop,
  };

  it("renders one aggregate row instead of one row per concern", () => {
    const markup = render({ admin: withConcerns, defaultTab: "admin", open: true });
    expect(markup).toContain("Employee concerns");
    expect(markup).toContain("3 unresolved employee concerns");
    expect(markup).toContain("2 teammates");
    expect(markup).toContain("View");
    expect(markup).toContain("Dismiss");
    expect(markup.match(/notifications-concern-row/g)?.length).toBe(1);
  });

  it("suppresses the duplicate EOD backlog while the immediate concern is present", () => {
    const markup = render({ admin: withConcerns, defaultTab: "admin", open: true });
    expect(markup).not.toContain("3 workdays still have an unsubmitted EOD report.");
    expect(markup).toContain("2 EOD reports are waiting for review");
  });

  it("hides the row after acknowledgement and keeps the immediate EOD concern authoritative", () => {
    const acknowledged = { ...concerns, unread: 0, acknowledgedAt: new Date().toISOString() };
    const markup = render({
      admin: { ...withConcerns, concerns: acknowledged },
      defaultTab: "admin",
      open: true,
    });
    expect(markup).not.toContain("Employee concerns");
    expect(markup).not.toContain("3 workdays still have an unsubmitted EOD report.");
    expect(markup).toContain("2 EOD reports are waiting for review");
  });

  it("restores the broader backlog once the immediate concern is gone", () => {
    const clear = {
      ...concerns,
      counts: { ...concerns.counts, pending: 0, pendingPeople: 0 },
      pendingByKind: { late_clock_in: 0, no_clock_in_2h: 0, no_clock_in: 0, inactivity: 0, no_recap: 0, eod_missing: 0 },
      unread: 0,
      latest: null,
      notification: null,
    };
    const markup = render({
      admin: { ...withConcerns, concerns: clear },
      defaultTab: "admin",
      open: true,
    });
    expect(markup).not.toContain("Employee concerns");
    expect(markup).toContain("3 workdays still have an unsubmitted EOD report.");
  });

  it("keeps a local retry when the concern summary fails", () => {
    const markup = render({
      admin: { ...admin, concerns: null, concernsError: "Employee concerns could not be loaded.", onRetryConcerns: noop },
      defaultTab: "admin",
      open: true,
    });
    expect(markup).toContain("Employee concerns could not be loaded.");
    expect(markup).toContain("Retry");
  });
});

describe("outstandingRowMeta", () => {
  it("names the weekday, observed time, and completed tasks", () => {
    expect(outstandingRowMeta(days[0]!)).toBe("Thursday · 4h 50m observed · 10 completed tasks");
  });

  it("omits empty observed and completed-task segments", () => {
    expect(outstandingRowMeta({ ...days[0]!, observedMinutes: 0, completedTasks: 0 })).toBe("Thursday");
  });

  it("never renders an invalid date", () => {
    expect(outstandingRowMeta({ ...days[0]!, date: "not-a-date" })).toBe("4h 50m observed · 10 completed tasks");
  });
});

describe("NotificationsBell unread state", () => {
  it("counts only unread keys and marks the unread row", () => {
    const markup = render({
      memoryCandidates: 2,
      memoryKeys: ["memory:1", "memory:2"],
      readKeys: new Set(["memory:1"]),
      open: true,
    });
    expect(markup).toContain('aria-label="Notifications, 1 unread"');
    expect(markup).toContain("notifications-row review is-unread");
    expect(markup).toContain(">Unread</span>");
  });

  it("keeps a fully read list visible instead of saying the employee is caught up", () => {
    const markup = render({
      memoryCandidates: 2,
      memoryKeys: ["memory:1", "memory:2"],
      readKeys: new Set(["memory:1", "memory:2"]),
      open: true,
    });
    expect(markup).not.toContain("caught up");
    expect(markup).toContain("This is what Otto remembers about you so far");
    expect(markup).toContain('aria-label="Notifications"');
  });

  it("marks an unread outstanding EOD day and leaves read days quiet", () => {
    const keys = days.map((day) => `eod:${day.date}:${day.status}`);
    const markup = render({ days, eodKeys: keys, readKeys: new Set([keys[1]!]), open: true });
    expect(markup).toContain("is-unread");
    expect(markup).toContain(">Unread</span>");
  });
});

describe("NotificationsBell closed audience", () => {
  it("names the audience the next open will show", () => {
    const markup = render({ admin, defaultTab: "admin", memoryCandidates: 2, open: false });
    expect(markup).toContain('aria-label="Notifications, 11 items need attention"');
  });
});
