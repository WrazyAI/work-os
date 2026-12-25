import { createElement, type ReactElement } from "react";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { NotificationProvider } from "./NotificationFlyouts";
import { seedAdminFixtures } from "./admin/adminFixtures";
import { isoDaysAgo, todayIso } from "./admin/data";
import { formatWorkOsFullDate } from "./dateFormat";
import EvidencePage from "./admin/EvidencePage";
import InsightsPage from "./admin/InsightsPage";
import PeoplePage from "./admin/PeoplePage";
import ReviewPage from "./admin/ReviewPage";
import TasksPage from "./admin/TasksPage";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readText = (path: string) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

function renderPage(page: ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  seedAdminFixtures(client, "dense");
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client }, createElement(NotificationProvider, null, page)),
  );
}

describe("administration page headers", () => {
  it("keeps the review queue's views, range, people and drafting in one toolbar above its days", () => {
    const markup = renderPage(createElement(ReviewPage, {}));
    const toolbar = markup.slice(markup.indexOf('class="db-tools"'), markup.indexOf('class="db-book"'));
    const positions = ['aria-label="Report status"', "admin-range-button", 'aria-label="Filter by person: All people"', 'aria-label="Draft report"', 'aria-label="Report day"']
      .map((needle) => toolbar.indexOf(needle));
    for (const position of positions) expect(position).toBeGreaterThan(-1);
    expect(positions).toEqual([...positions].sort((left, right) => left - right));
    expect(toolbar).toContain(`aria-label="Filter reports by date range: ${formatWorkOsFullDate(isoDaysAgo(30))} – ${formatWorkOsFullDate(todayIso())}"`);
    // The range opens in its own popup; its calendars never sit in the row.
    expect(toolbar).not.toContain('aria-label="Reports from date"');
  });

  it("keeps the docket's views, search, filters and sort in one toolbar, with Add task beside the layout switch", () => {
    const markup = renderPage(createElement(TasksPage, {}));
    const toolbar = markup.slice(markup.indexOf('class="dk-toolbar"'), markup.indexOf('class="dk-result"'));
    const positions = ['aria-label="Task views"', 'aria-label="Search tasks"', 'aria-label="Filter by person: All people"', 'aria-label="Filter by project: All projects"', 'aria-label="Sort tasks: Newest first"']
      .map((needle) => toolbar.indexOf(needle));
    for (const position of positions) expect(position).toBeGreaterThan(-1);
    expect(positions).toEqual([...positions].sort((left, right) => left - right));
    expect(toolbar).not.toContain("Add task");
    const tools = markup.slice(markup.indexOf('class="dk-tools"'), markup.indexOf('class="dk-hero"'));
    expect(tools.indexOf('aria-label="Layout"')).toBeGreaterThan(-1);
    expect(tools.indexOf('aria-label="Layout"')).toBeLessThan(tools.indexOf("Add task"));
    // One summary: the calendar replaces it rather than joining it.
    expect(markup.match(/class="dk-hero"/g)).toHaveLength(1);
    expect(markup).not.toContain('class="dk-week"');
  });

  it("keeps the People search, role and attendance filters above the team index", () => {
    const markup = renderPage(createElement(PeoplePage, {}));
    const order = ['aria-label="Search people"', 'aria-label="Filter by role profile: All roles"', 'aria-label="Filter by attendance"', 'aria-label="Choose a teammate"'].map((label) => markup.indexOf(label));
    expect(order.every((at) => at > -1)).toBe(true);
    expect(order).toEqual([...order].sort((left, right) => left - right));
  });

  it("gives Insights one toolbar for section, range and employee, and one measure strip for its team grid", () => {
    const markup = renderPage(createElement(InsightsPage, {}));
    for (const label of ["Insights", "Range", "Employee: Everyone", "Measure", "Team activity measure"]) expect(markup.split(`aria-label="${label}"`), label).toHaveLength(2);
    expect(markup.indexOf('aria-label="Range"')).toBeLessThan(markup.indexOf('aria-label="Measure"'));
    expect(markup.indexOf('aria-label="Measure"')).toBeLessThan(markup.indexOf('aria-label="Team activity measure"'));
    for (const label of ["Session time", "Tasks completed", "Check-ins", "Reports submitted", "Evidence"]) expect(markup).toContain(label);
    expect(markup).toContain("Clock-in to clock-out, without pauses.");
    expect(markup).toContain("3 late");
    expect(markup).not.toMatch(/Control room|Outcomes|Output records/);
  });

  it("keeps the evidence sections above the record filters", () => {
    const markup = renderPage(createElement(EvidencePage, {}));
    const order = ['aria-label="Evidence sections"', 'aria-label="Show records as"', 'aria-label="Filter evidence"', 'aria-label="Evidence kind"', 'aria-label="Records"'].map((label) => markup.indexOf(label));
    expect(order.every((at) => at > -1)).toBe(true);
    expect(order).toEqual([...order].sort((left, right) => left - right));
    for (const section of ["Records", "Coverage", "Recaps", "Connections", "List", "By person", "Disputed only"]) expect(markup).toContain(section);
    for (const label of ["Search evidence\"", "Employee: All people", "Source: All sources"]) expect(markup).toContain(`aria-label="${label}`);
    expect(markup).toContain('aria-label="Dates: ');
  });

  it("keeps the evidence controls in their own bar", () => {
    const evidence = readText(resolve(root, "src/admin/EvidencePage.tsx"));
    expect(evidence).not.toContain("controls={");
    expect(evidence).toContain("<EvidenceToolbar");
  });

  it("keeps the overview and the settings page quiet", () => {
    for (const page of ["OverviewPage", "SettingsPage"]) {
      const source = readText(resolve(root, `src/admin/${page}.tsx`));
      expect(source, page).not.toContain("<AdminControls");
    }
  });

  it("styles the shared controls band with wrapping rows and full-width narrow targets", () => {
    const css = readText(resolve(root, "src/admin/admin.css"));
    const ui = readText(resolve(root, "src/admin/ui.tsx"));
    expect(ui).toContain('className="admin-card-controls"');
    expect(ui).toContain('"admin-controls"');
    expect(ui).toContain('"admin-controls-group"');
    expect(css).toMatch(/\.admin-card-controls \{[\s\S]*?display: grid/);
    expect(css).toMatch(/\.admin-card-controls \.admin-controls \{[\s\S]*?flex-wrap: wrap/);
    expect(css).toMatch(/\.admin-card-controls \.admin-controls-group \{[\s\S]*?flex-wrap: wrap/);
    expect(css).toMatch(/\.admin-card-controls \.admin-controls-group\.is-end \{[\s\S]*?margin-left: auto/);
    // The narrow block keeps the stack one column wide with 40px targets.
    const narrow = css.slice(css.indexOf("@media (max-width: 560px)"));
    expect(narrow).toContain(".admin-card-controls .admin-seg");
    expect(narrow).toContain("flex-wrap: wrap");
    expect(narrow).toContain("min-height: 40px");
    // The earlier single-line title contract stays intact underneath.
    expect(css).toMatch(/\.admin-card-title > span \{[\s\S]*?white-space: nowrap/);
  });
});
