import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it } from "vitest";
import { NotificationProvider } from "../NotificationFlyouts";
import { adminKeys, todayIso } from "./data";
import TasksPage from "./TasksPage";

const summary = { open: 245, overdue: 12, completedWeek: 7 };

function renderPages(summary: { open: number; overdue: number; completedWeek: number }, ...pageSizes: number[]) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  client.setQueryData(adminKeys.people(), { people: [] });
  client.setQueryData(adminKeys.projects(), { projects: [] });
  let offset = 0;
  const pageParams: number[] = [];
  const pages = pageSizes.map((size) => {
    pageParams.push(offset);
    const tasks = Array.from({ length: size }, (_, i) => ({
      id: `task-${offset + i + 1}`,
      title: `Pagination task ${offset + i + 1}`,
      completed: false,
    }));
    offset += size;
    return { tasks, nextOffset: size === 100 ? offset : null, summary };
  });
  const filters = { filter: "open", personId: "", projectId: "", completed: "false", date: todayIso() };
  client.setQueryData(adminKeys.tasks({ ...filters, limit: "100" }), { pages, pageParams });
  return renderToStaticMarkup(createElement(QueryClientProvider, { client },
    createElement(NotificationProvider, null, createElement(TasksPage))));
}

const renderTasks = (...pageSizes: number[]) => renderPages(summary, ...pageSizes);

describe("desktop Admin Tasks pagination", () => {
  it("renders 100 initial tasks, workload counts and an explicit continuation", () => {
    const markup = renderTasks(100);
    expect(markup.match(/data-pan-row="true"/g)).toHaveLength(100);
    expect(markup).toContain("><span>Show more</span></button>");
    // The summary states the whole record, and the ledger says how much of it is shown.
    expect(markup).toContain("<strong>245</strong>");
    expect(markup).toContain("<b>12 overdue</b>");
    expect(markup).toContain("7 completed in the last 7 days");
    expect(markup).toContain("100 of 245 open tasks");
  });

  it("keeps earlier tasks when subsequent pages go past the old 200-row cap", () => {
    const markup = renderTasks(100, 100, 45);
    expect(markup.match(/data-pan-row="true"/g)).toHaveLength(245);
    expect(markup).toContain('aria-label="Open task Pagination task 1"');
    expect(markup).toContain('aria-label="Open task Pagination task 245"');
    expect(markup).not.toContain("><span>Show more</span></button>");
  });

  it("renders a genuine empty record without a continuation", () => {
    const markup = renderPages({ open: 0, overdue: 0, completedWeek: 0 }, 0);
    expect(markup).toContain("The docket is clear.");
    expect(markup).not.toContain("No tasks match these filters.");
    expect(markup).not.toContain("><span>Show more</span></button>");
  });
});
