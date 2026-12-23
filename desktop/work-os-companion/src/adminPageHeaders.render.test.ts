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

/** The card that owns a title, sliced out of the page markup. */
function cardOf(markup: string, title: string) {
  const at = markup.indexOf(title);
  expect(at, `card title not found: ${title}`).toBeGreaterThan(-1);
  const start = markup.lastIndexOf("<section", at);
  const end = markup.indexOf("</section>", at);
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return markup.slice(start, end);
}

/** The card's first row: its title marker up to the controls band it leads. */
function titleRow(card: string) {
  const start = card.indexOf("admin-card-title");
  const end = card.indexOf("admin-card-controls");
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return card.slice(start, end);
}

/** The card's controls band: its controls marker up to the body it precedes. */
function controlsBand(card: string) {
  const start = card.indexOf("admin-card-controls");
  const end = card.indexOf("admin-card-body");
  expect(start).toBeGreaterThan(-1);
  expect(end).toBeGreaterThan(start);
  return card.slice(start, end);
}

function expectCleanTitleRow(card: string, title: string) {
  const row = titleRow(card);
  expect(row).toContain(title);
  // These pages keep filters and extra controls off the title row; the Tasks
  // record is the documented exception with one primary Add task action.
  expect(row).not.toMatch(/<(button|input|select|textarea)\b/);
  expect(row).not.toContain('role="group"');
  expect(row).not.toContain('role="button"');
  expect(row).not.toContain('role="tablist"');
}

describe("administration page headers", () => {
  it("keeps the review queue's title row text-only and its tabs, range cone, and people on one controls row", () => {
    const markup = renderPage(createElement(ReviewPage, {}));
    const card = cardOf(markup, "Review queue");
    expectCleanTitleRow(card, "Review queue");
    const controls = controlsBand(card);
    expect(controls).toContain('aria-label="Report status"');
    expect(controls).toContain('aria-label="Filter by person"');
    // One controls row now: the status views first, the range filter cone
    // next to them, the person filter after (right-aligned while there is
    // room). The range names itself on the icon button and in the popup the
    // button opens; no visible range text rides the row.
    const rows = controls.split('class="admin-controls"').slice(1);
    expect(rows).toHaveLength(1);
    expect(rows[0].indexOf('aria-label="Report status"')).toBeLessThan(rows[0].indexOf("admin-range-button"));
    expect(rows[0].indexOf("admin-range-button")).toBeLessThan(rows[0].indexOf('aria-label="Filter by person"'));
    expect(rows[0]).toContain('class="admin-controls-group is-range"');
    expect(rows[0]).toContain('class="admin-controls-group is-end"');
    expect(rows[0]).toContain(`aria-label="Filter reports by date range: ${formatWorkOsFullDate(isoDaysAgo(30))} – ${formatWorkOsFullDate(todayIso())}"`);
    expect(controls).not.toContain('aria-label="Reports from date"');
    expect(controls).not.toContain(`>${formatWorkOsFullDate(isoDaysAgo(30))} – ${formatWorkOsFullDate(todayIso())}<`);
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

  it("keeps the roster's search, role, and attendance filters grouped under the title", () => {
    const markup = renderPage(createElement(PeoplePage, {}));
    const card = cardOf(markup, "Roster");
    expectCleanTitleRow(card, "Roster");
    const controls = controlsBand(card);
    expect(controls).toContain('aria-label="Search people"');
    expect(controls).toContain('aria-label="Filter by role profile"');
    expect(controls).toContain('aria-label="Filter by attendance"');
    // One row, filters before the attendance views.
    expect(controls.split('class="admin-controls"').slice(1)).toHaveLength(1);
    expect(controls.indexOf('aria-label="Search people"')).toBeLessThan(controls.indexOf('aria-label="Filter by attendance"'));
  });

  it("gives the insights control room one toolbar for range and person and one matrix measure strip", () => {
    const markup = renderPage(createElement(InsightsPage, {}));
    expect(markup).toContain("Control room");
    expect(markup).toContain("People × days");
    expect(markup).toContain('aria-label="Insight range"');
    expect(markup).toContain('aria-label="Filter insights by person"');
    expect(markup).toContain('aria-label="Matrix measure"');
    for (const label of ["Session time", "Completed tasks", "Check-ins", "Evidence"]) expect(markup).toContain(label);
    expect(markup).toContain("Session time runs clock-in to clock-out");
    expect(markup).toContain("24 on time · 3 late");
    expect(markup).toContain("Completed tasks on time: 89%");
  });

  it("keeps the hybrid view switch at the top, above the record filters", () => {
    const markup = renderPage(createElement(EvidencePage, {}));
    expect(markup).toContain('class="evidence-viewbar"');
    expect(markup).toContain('class="evidence-view-toggle"');
    expect(markup).toContain("Record");
    expect(markup).toContain("Coverage");
    expect(markup).toContain('aria-label="Evidence from date"');
    expect(markup).toContain('aria-label="Evidence to date"');
    expect(markup).toContain('aria-label="Person"');
    expect(markup).toContain('aria-label="Source"');
    expect(markup).toContain("Disputed only");
    const toggle = markup.indexOf('class="evidence-view-toggle"');
    const from = markup.indexOf('aria-label="Evidence from date"');
    const query = markup.indexOf('class="evidence-query"');
    expect(toggle).toBeGreaterThan(-1);
    expect(from).toBeGreaterThan(toggle);
    expect(query).toBeGreaterThan(from);
  });

  it("keeps the card pages' controls out of the title action slot and the evidence controls in their own bar", () => {
    for (const page of ["ReviewPage", "PeoplePage"]) {
      const source = readText(resolve(root, `src/admin/${page}.tsx`));
      expect(source, page).toContain("controls={");
      expect(source, page).toMatch(/<AdminControls[\s>]/);
      expect(source, page).toContain("<AdminControlsGroup");
      expect(source, page).not.toContain('className="admin-toolbar"');
    }
    const evidence = readText(resolve(root, "src/admin/EvidencePage.tsx"));
    expect(evidence).not.toContain("controls={");
    expect(evidence).toContain("evidence-viewbar");
    expect(readText(resolve(root, "src/admin/EvidenceRecordView.tsx"))).toContain("evidence-query");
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
