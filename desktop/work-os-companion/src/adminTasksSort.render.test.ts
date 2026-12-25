import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { NotificationProvider } from "./NotificationFlyouts";
import { seedAdminFixtures } from "./admin/adminFixtures";
import { isoDaysAgo } from "./admin/data";
import { shiftWorkOsDate, formatWorkOsDay } from "./dateFormat";
import TasksPage, { sortTaskRows, TASK_SORT_COLUMNS, TaskTableHead, type TaskSortState } from "./admin/TasksPage";
import { attachAdminAssigneeNames } from "./admin/data";

// The fixtures are from 2026, and a date leaves out only the current year.
vi.setSystemTime("2026-12-23T12:00:00Z");

function renderPageWithState(state: "dense" | "sparse") {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  seedAdminFixtures(client, state);
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client }, createElement(NotificationProvider, null, createElement(TasksPage, {}))),
  );
}

function renderPage() {
  return renderPageWithState("dense");
}

function renderHead(sort: TaskSortState | null) {
  return renderToStaticMarkup(createElement(TaskTableHead, { sort, onSort: () => undefined }));
}

function headOf(markup: string) {
  const start = markup.indexOf("<thead>");
  const end = markup.indexOf("</thead>");
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return markup.slice(start, end + "</thead>".length);
}

function bodyOf(markup: string) {
  const start = markup.indexOf("<tbody>");
  const end = markup.indexOf("</tbody>");
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return markup.slice(start + "<tbody>".length, end);
}

/** The `<tr>` that owns a task title, sliced out of the body markup. */
function rowFor(body: string, title: string) {
  // The title now sits inside the shared reveal line, so anchor on the text and
  // walk out to its row rather than assuming the title is the cell's last node.
  const at = body.indexOf(`>${title}<`);
  expect(at, `task row not found: ${title}`).toBeGreaterThan(-1);
  const start = body.lastIndexOf("<tr", at);
  const end = body.indexOf("</tr>", at);
  return body.slice(start, end + "</tr>".length);
}

/** A row's cells in column order. */
function cellsOf(row: string) {
  return [...row.matchAll(/<td[^>]*>([\s\S]*?)<\/td>/g)].map((match) => match[1]);
}

/** The `<th>` that owns a column label, sliced out of the head markup. */
function thFor(head: string, label: string) {
  const at = head.indexOf(`>${label}</span>`);
  expect(at, `header label not found: ${label}`).toBeGreaterThan(-1);
  const start = head.lastIndexOf("<th", at);
  const end = head.indexOf("</th>", at);
  return head.slice(start, end + "</th>".length);
}

describe("administration task table sorting affordances", () => {
  it("renders every labeled column as a sort button with an idle indicator, unsorted by default", () => {
    const head = headOf(renderPage());
    expect((head.match(/admin-sort-button/g) ?? []).length).toBe(4);
    expect((head.match(/<button type="button"/g) ?? []).length).toBe(4);
    // The default order is recency, not a column, so no header claims aria-sort.
    expect(head).not.toContain("aria-sort=");
    // A stable indicator slot exists on every column before any hover.
    expect((head.match(/lucide-chevrons-up-down/g) ?? []).length).toBe(4);
    expect(head.indexOf(">Task<")).toBeLessThan(head.indexOf(">Assignees<"));
    expect(head.indexOf(">Assignees<")).toBeLessThan(head.indexOf(">Due<"));
    // Created is ordered from the sort menu; the row states it on its due date.
    expect(head).not.toContain(">Created<");
    expect(head.indexOf(">Due<")).toBeLessThan(head.indexOf(">Status<"));
    // The empty actions column stays non-sortable.
    const actionsTh = head.slice(head.lastIndexOf("<th"));
    expect(actionsTh).not.toContain("<button");
  });

  it("marks only the sorted column's th with aria-sort and shows its direction arrow", () => {
    const head = headOf(renderHead({ key: "due", direction: "asc" }));
    expect((head.match(/aria-sort=/g) ?? []).length).toBe(1);
    const due = thFor(head, "Due");
    expect(due).toContain('aria-sort="ascending"');
    expect(due).toContain("Due, sorted earliest first. Activate to sort latest first.");
    expect(due).toContain("lucide-arrow-up");
    expect(due).not.toContain("lucide-chevrons-up-down");
    // The other columns keep their quiet affordance and no aria-sort.
    for (const label of ["Task", "Assignees", "Status"]) {
      const th = thFor(head, label);
      expect(th).not.toContain("aria-sort=");
      expect(th).toContain("lucide-chevrons-up-down");
    }
  });

  it("orders Created newest first by default and oldest first from the sort menu", () => {
    const rows = [
      { id: "old", title: "Old", completed: false, created_at: "2026-09-01T09:00:00.000Z" },
      { id: "new", title: "New", completed: false, created_at: "2026-11-01T09:00:00.000Z" },
      { id: "mid", title: "Mid", completed: false, created_at: "2026-10-01T09:00:00.000Z" },
    ];
    const order = (direction: "asc" | "desc") => sortTaskRows(rows, { key: "created", direction }, "2026-12-01").map((row) => row.id);
    expect(order("desc")).toEqual(["new", "mid", "old"]);
    expect(order("asc")).toEqual(["old", "mid", "new"]);
    expect(TASK_SORT_COLUMNS.find((column) => column.key === "created")).toMatchObject({ firstDirection: "desc", directions: { desc: "newest first", asc: "oldest first" } });
  });

  it("names the attention order and reverse action when Status is sorted descending", () => {
    const head = headOf(renderHead({ key: "status", direction: "desc" }));
    const status = thFor(head, "Status");
    expect(status).toContain('aria-sort="descending"');
    expect(status).toContain("Status, sorted done first. Activate to sort overdue first.");
    expect(status).toContain("lucide-arrow-down");
    // Another column's next activation starts at its own natural direction.
    expect(thFor(head, "Task")).toContain("Sort by Task, A to Z.");
    expect(thFor(head, "Task")).toContain("lucide-chevrons-up-down");
  });

  it("resolves assignee ids through the roster", () => {
    const [resolved] = attachAdminAssigneeNames(
      [{ id: "t-1", title: "Fix it", assignee_person_ids: ["p-1"], assignees: [] }],
      [{ id: "p-1", display_name: "Amara Okafor" }],
    );
    expect(resolved.assignees).toEqual([{ personId: "p-1", displayName: "Amara Okafor" }]);
    // An identity embed always wins over the raw ids.
    const [kept] = attachAdminAssigneeNames(
      [{ id: "t-2", assignees: [{ displayName: "Daniel Osei" }] }],
      [{ id: "p-1", display_name: "Amara Okafor" }],
    );
    expect(kept.assignees).toEqual([{ displayName: "Daniel Osei" }]);
  });

  it("keeps the record in the default newest-created order until a column is activated", () => {
    const markup = renderPage();
    const body = markup.slice(markup.indexOf("<tbody>"), markup.indexOf("</tbody>"));
    const titles = [...body.matchAll(/aria-label="Open task ([^"]*)"/g)].map((match) => match[1]);
    // Newest created first — matching the Created column the operator reads —
    // with the one row that records no created date last.
    expect(titles).toEqual([
      "Quarterly retention policy review",
      "Plan the next release train",
      "Vendor comparison matrix",
      "Accessibility pass on the composer",
      "Design review for the admin surface",
      "Migration dry-run script",
      "Search indexing backfill",
      "Settings information architecture",
      "Retry handling for failed billing webhooks",
      "Deployment runbook for staging",
    ]);
  });
});

describe("administration task table dates and details", () => {
  it("states each due date, tags the ones nobody recorded, and keeps the created date with it", () => {
    const body = bodyOf(renderPage());
    // Created yesterday with no recorded due date: due today, by default.
    const derived = cellsOf(rowFor(body, "Quarterly retention policy review"))[2];
    expect(derived).toContain(">Today</time>");
    expect(derived).toContain(">Default<");
    expect(derived).toContain(`Created ${formatWorkOsDay(isoDaysAgo(1))}.`);
    // A recorded due date still wins over the default, and carries no tag.
    const recorded = cellsOf(rowFor(body, "Retry handling for failed billing webhooks"))[2];
    expect(recorded).toContain('dateTime="2026-10-12"');
    expect(recorded).toContain("Created Sep 28.");
    expect(recorded).not.toContain("Default");
    // The one row that records no created date says nothing about it.
    const rows = body.match(/<tr[\s\S]*?<\/tr>/g) ?? [];
    expect(rows).toHaveLength(10);
    expect(rows.filter((row) => !row.includes(". Created "))).toHaveLength(1);
    expect(body).not.toContain("Created —");
  });

  it("reads a task past its derived due date as Overdue", () => {
    const row = rowFor(bodyOf(renderPage()), "Vendor comparison matrix");
    expect(cellsOf(row)[2]).toContain(`dateTime="${shiftWorkOsDate(isoDaysAgo(4), 1)}"`);
    expect(row).toContain('data-state="overdue"');
    expect(row).toContain(">Overdue<");
  });

  it("says when a record states no dates, with no overdue claim", () => {
    const row = rowFor(bodyOf(renderPageWithState("sparse")), "Design review for the admin surface");
    expect(cellsOf(row)[2]).toContain(">No date</time>");
    expect(cellsOf(row)[2]).not.toContain("Default");
    expect(row).not.toContain("Overdue");
    expect(row).toContain(">Pending<");
  });

  it("keeps the task record one flat list — per-task project detail, no grouping markup", () => {
    const markup = renderPage();
    // One tbody of plain rows: no project group headers, row groups, colspans,
    // or nested structure between the rows.
    expect((markup.match(/<tbody>/g) ?? []).length).toBe(1);
    const body = bodyOf(markup);
    const rows = body.match(/<tr[\s\S]*?<\/tr>/g) ?? [];
    expect(rows).toHaveLength(10);
    expect(body).not.toContain("colspan");
    expect(body).not.toContain('role="rowgroup"');
    expect(body).not.toMatch(/<th\b/);
    expect(body).not.toMatch(/<h[1-6]\b/);
    // Every row names its own project, priority, and labels as small per-task
    // details in the task cell.
    const taskCellOf = (title: string) => cellsOf(rowFor(body, title))[0];
    for (const row of rows) expect(cellsOf(row)[0]).toContain('class="admin-record"');
    expect(taskCellOf("Retry handling for failed billing webhooks")).toContain("Platform");
    expect(taskCellOf("Retry handling for failed billing webhooks")).toContain("High priority");
    expect(taskCellOf("Retry handling for failed billing webhooks")).toContain("platform");
    expect(taskCellOf("Settings information architecture")).toContain("Product");
    expect(taskCellOf("Settings information architecture")).toContain("Medium priority");
    expect(taskCellOf("Search indexing backfill")).toContain("Operations");
  });
});
