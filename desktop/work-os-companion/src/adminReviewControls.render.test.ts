import { createElement } from "react";
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { NotificationProvider } from "./NotificationFlyouts";
import { adminKeys, isoDaysAgo, todayIso } from "./admin/data";
import { formatWorkOsFullDate } from "./dateFormat";
import { ReportRangeControl } from "./admin/ReportRange";
import { screenshotOf } from "./admin/ReportReader";
import { sortReportsNewestFirst } from "./admin/reviewModel";
import ReviewPage from "./admin/ReviewPage";
import type { EvidenceRow, ReportsResponse, WorkOsReportRow } from "./admin/types";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readText = (path: string) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");

/** One report row with every field a live payload carries. */
function report(id: string, overrides: Partial<WorkOsReportRow> = {}): WorkOsReportRow {
  return {
    id,
    person_id: null,
    report_date: "2026-10-01",
    status: "pending_review",
    title: id,
    markdown: "Goal: keep the week's outcomes moving",
    submitted_markdown: null,
    metrics: null,
    manager_notes: null,
    submitted_at: null,
    reviewed_at: null,
    created_at: "2026-10-01T08:00:00.000Z",
    person: null,
    ...overrides,
  };
}

function renderQueue(rows: WorkOsReportRow[], options: { status?: string; initialReportId?: string } = {}) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const status = options.status ?? "pending_review";
  const response = { reports: rows, counts: { draft: 0, pending_review: rows.length, approved: 0, rejected: 0, total: rows.length } } satisfies ReportsResponse;
  // A deep link opens the year-wide filtered queue so an older report cannot
  // fall outside the default thirty-day window.
  for (const from of [isoDaysAgo(30), isoDaysAgo(365)]) {
    client.setQueryData(adminKeys.reports({ status: status === "all" ? "" : status, personId: "", from, to: todayIso() }), response);
  }
  return renderToStaticMarkup(
    createElement(QueryClientProvider, { client }, createElement(NotificationProvider, null, createElement(ReviewPage, { initialReportId: options.initialReportId }))),
  );
}

/** The people in the queue, in reading order. */
const queueOf = (markup: string) => [...markup.matchAll(/class="db-row-top"><b>([^<]*)<\/b>/g)].map((match) => match[1]);
const person = (display_name: string) => ({ id: `p-${display_name}`, display_name, email: null });

describe("review evidence frames", () => {
  it("reads a retained screenshot summary from the API relation", () => {
    const row = {
      id: "evidence-1",
      title: "Worktivity screenshot context",
      event: { screenshot: [{ id: "summary-1", deleted_at: null }] },
    } as unknown as EvidenceRow;

    expect(screenshotOf(row)).toEqual({ summaryId: "summary-1", title: "Worktivity screenshot context" });
    expect(screenshotOf({ ...row, event: { screenshot: [{ id: "summary-1", deleted_at: "2026-11-10T00:00:00Z" }] } })).toBeNull();
  });
});

describe("review queue order", () => {
  it("sorts newest report day first and puts missing dates last", () => {
    const sorted = sortReportsNewestFirst([
      report("r-old", { report_date: "2026-10-01", submitted_at: "2026-10-01T09:00:00.000Z" }),
      report("r-new", { report_date: "2026-10-03", submitted_at: "2026-10-03T09:00:00.000Z" }),
      report("r-draft", { report_date: "2026-10-02" }),
      report("r-undated", { report_date: "" }),
    ]);
    expect(sorted.map((row) => row.id)).toEqual(["r-new", "r-draft", "r-old", "r-undated"]);
  });

  it("does not let a late submission for an older day outrank a newer day", () => {
    const sorted = sortReportsNewestFirst([
      report("r-late-old-day", { report_date: "2026-11-11", submitted_at: "2026-11-23T12:00:00.000Z" }),
      report("r-new-day-old-submission", { report_date: "2026-11-20", submitted_at: "2026-11-20T09:00:00.000Z" }),
    ]);
    expect(sorted.map((row) => row.id)).toEqual(["r-new-day-old-submission", "r-late-old-day"]);
  });

  it("breaks a shared report day by submission time, then id, so the order never jitters", () => {
    const sorted = sortReportsNewestFirst([
      report("b", { report_date: "2026-10-02", submitted_at: "2026-10-03T09:00:00.000Z" }),
      report("c", { report_date: "2026-10-01", submitted_at: "2026-10-03T09:00:00.000Z" }),
      report("a", { report_date: "2026-10-02", submitted_at: "2026-10-03T09:00:00.000Z" }),
      report("d", { report_date: "2026-10-02", submitted_at: "2026-10-02T08:00:00.000Z" }),
      report("e", { report_date: "2026-10-02" }),
    ]);
    expect(sorted.map((row) => row.id)).toEqual(["a", "b", "d", "e", "c"]);
  });

  it("renders the queue newest report day first from unsorted rows", () => {
    const markup = renderQueue([
      report("r-old", { report_date: "2026-10-01", submitted_at: "2026-10-01T09:00:00.000Z", person: person("Oldest submission") }),
      report("r-undated", { report_date: "", person: person("Undated row") }),
      report("r-new", { report_date: "2026-10-03", submitted_at: "2026-10-03T09:00:00.000Z", person: person("Newest submission") }),
      report("r-draft", { report_date: "2026-10-02", person: person("Draft day") }),
      report("r-late", { report_date: "2026-10-01", submitted_at: "2026-10-04T09:00:00.000Z", person: person("Late older day") }),
    ]);
    expect(queueOf(markup)).toEqual(["Newest submission", "Draft day", "Late older day", "Oldest submission", "Undated row"]);
    // A late submission says which day it really came in.
    expect(markup).toMatch(/Submitted Oct 4, 2026, /);
  });

  it("still opens the deep-linked report whatever its place in the order", () => {
    const markup = renderQueue([
      report("r-new", { report_date: "2026-10-03", person: person("Newest submission") }),
      report("r-old", { report_date: "2026-10-01", person: person("Casey Old") }),
    ], { status: "all", initialReportId: "r-old" });
    expect(markup).toMatch(/<h2[^>]*>Casey Old<\/h2>/);
    expect(markup.match(/aria-current="true"/g)).toHaveLength(1);
    expect(queueOf(markup)).toEqual(["Newest submission", "Casey Old"]);
  });

  it("names the range on the filter button and never as a visible label", () => {
    const markup = renderQueue([report("r-1")]);
    expect(markup).toContain(`aria-label="Filter reports by date range: ${formatWorkOsFullDate(isoDaysAgo(30))} – ${formatWorkOsFullDate(todayIso())}"`);
    expect(markup).not.toContain(`>${formatWorkOsFullDate(isoDaysAgo(30))} – ${formatWorkOsFullDate(todayIso())}<`);
  });
});

describe("review range control", () => {
  const renderRange = (from: string, to: string, initialOpen = false) => renderToStaticMarkup(createElement(ReportRangeControl, {
    from,
    to,
    onChange: () => undefined,
    initialOpen,
  }));

  it("renders the range as an icon-only filter-cone button that still names the range", () => {
    // The default range the component recognizes: 30 days back → today, computed
    // the same way at mount — hardcoded dates broke this test on date rollover.
    const from = isoDaysAgo(30);
    const to = todayIso();
    const markup = renderRange(from, to);
    expect(markup).toContain('class="admin-range-button"');
    expect(markup).toContain('aria-haspopup="dialog"');
    expect(markup).toContain('aria-expanded="false"');
    expect(markup).toContain(`aria-label="Filter reports by date range: ${formatWorkOsFullDate(from)} – ${formatWorkOsFullDate(to)}"`);
    // The cone icon is the button's only child: no visible range text.
    const button = markup.slice(markup.indexOf("admin-range-button"), markup.indexOf("</button>"));
    expect(button).toContain("<svg");
    expect(button).toContain("lucide-funnel");
    expect(button).not.toContain("<span");
    expect(markup).not.toContain(`>${formatWorkOsFullDate(from)}`);
    expect(markup).not.toContain("admin-range-popup");
    expect(markup).not.toContain("<input");
  });

  it("keeps the quiet state on the default range and raises it for any custom range", () => {
    // The default is 30 days back through today, the same pair the queue
    // seeds its state with; the button stays plain there.
    const quiet = renderRange(isoDaysAgo(30), todayIso());
    expect(quiet).toContain('class="admin-range-button"');
    expect(quiet).not.toContain("is-active");
    for (const [from, to] of [[isoDaysAgo(45), todayIso()], [isoDaysAgo(30), isoDaysAgo(10)]]) {
      expect(renderRange(from, to)).toContain('class="admin-range-button is-active"');
    }
  });

  it("opens as a labelled dialog holding the shared calendars and a Done action", () => {
    const markup = renderRange("2026-09-16", "2026-10-16", true);
    expect(markup).toContain('aria-expanded="true"');
    expect(markup).toContain('class="admin-range-popup"');
    expect(markup).toContain('role="dialog"');
    expect(markup).toContain('aria-label="Report date range"');
    expect(markup).toContain('aria-label="Reports from date"');
    expect(markup).toContain('aria-label="Reports to date"');
    expect(markup).not.toContain('type="date"');
    expect(markup).toContain("Sep 16, 2026");
    expect(markup).toContain("Oct 16, 2026");
    expect(markup).toContain(">Last 30 days<");
    expect(markup).toContain(">Done<");
  });

  it("wires Escape, outside press, and Done as the close paths", () => {
    // Vitest runs in the node/SSR environment, so the event paths themselves
    // are exercised in the rendered QA pass; this pins their wiring here.
    const source = readText(resolve(root, "src/admin/ReportRange.tsx"));
    expect(source).toContain('event.key !== "Escape"');
    expect(source).toContain('window.addEventListener("keydown", close)');
    expect(source).toContain('window.addEventListener("pointerdown", close)');
    expect(source).toContain("onClick={() => setOpen(false)}");
    // The popup measures itself and clamps to the viewport on open.
    expect(source).toContain("getBoundingClientRect");
    // A press in the calendar it opened is not an outside press.
    expect(source).toContain('target.closest(".paper-datepicker")');
  });

  it("floats the popup above the card body, below the drawer, and stills it under reduced motion", () => {
    const css = readText(resolve(root, "src/admin/admin.css"));
    expect(css).toMatch(/\.admin-range-popup \{[\s\S]*?position: absolute/);
    expect(css).toMatch(/\.admin-range-popup \{[\s\S]*?z-index: 20/);
    // The drawer layer (60) and the notifications stack (5100) stay above it.
    expect(css).toMatch(/\.admin-drawer-backdrop \{[\s\S]*?z-index: 60/);
    // The drawer portals to <body>; it must start below the custom window
    // chrome so its header and close button are never under the menu bar.
    expect(css).toMatch(/\.admin-drawer-backdrop \{[\s\S]*?inset: var\(--app-frame-top, 0px\) 0 0 0/);
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)", css.indexOf(".admin-range-popup")));
    expect(reduced).toContain(".admin-range-popup");
    expect(reduced).toContain("animation: none");
  });

  it("styles the icon button with a corner dot for the applied range and a 40px stacked target", () => {
    const css = readText(resolve(root, "src/admin/admin.css"));
    expect(css).toMatch(/\.admin-range-button \{[\s\S]*?width: 34px/);
    expect(css).toMatch(/\.admin-range-button\.is-active::after \{[\s\S]*?border-radius: 50%/);
    const narrow = css.slice(css.indexOf("@media (max-width: 560px)", css.indexOf(".admin-range-button")));
    expect(narrow).toMatch(/\.admin-range-button \{[\s\S]*?width: 40px/);
  });
});
