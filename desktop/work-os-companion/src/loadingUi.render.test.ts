import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashboardSkeleton, EodSkeleton, FadeArc, InsightsSkeleton, TaskDetailSkeleton, TaskListSkeleton, Wave } from "./LoadingUi";

describe("loading language", () => {
  it("wave renders a status with five animated bars", () => {
    const markup = renderToStaticMarkup(createElement(Wave));
    expect(markup).toContain('role="status"');
    expect((markup.match(/loading-wave-bar/g) || []).length).toBe(5);
    expect(markup).toContain("Loading");
    expect(markup).toContain('class="loading-wave"');
  });

  it("fade arc renders an accessible spinner with gradient stops", () => {
    const markup = renderToStaticMarkup(createElement(FadeArc, { size: 18 }));
    expect(markup).toContain('role="status"');
    expect(markup).toContain("loading-ui-fade-arc-spin");
    expect(markup).toContain("linearGradient");
  });

  it("dashboard skeleton mirrors the dashboard anatomy", () => {
    const markup = renderToStaticMarkup(createElement(DashboardSkeleton));
    expect(markup).toContain('aria-busy="true"');
    // Today's page: one ticket, a tab row and task rows, with the day beside
    // them. The number tiles and cards belonged to the old dashboard.
    for (const part of ["day-skeleton-ticket", "day-skeleton-tabs", "day-skeleton-side"]) expect(markup.split(part).length - 1, part).toBe(1);
    expect((markup.match(/class="skeleton-task-row"/g) || []).length).toBeGreaterThanOrEqual(3);
    expect(markup).not.toMatch(/skeleton-(kpi|card|hero)/);
  });

  it("EOD skeleton draws the step rail beside the report", () => {
    const markup = renderToStaticMarkup(createElement(EodSkeleton));
    expect(markup).toContain('aria-label="Loading your EOD report"');
    expect((markup.match(/eod-skeleton-step/g) || []).length).toBe(4);
    expect(markup).toContain("eod-skeleton-sheet");
  });

  it("list, detail, and insights skeletons render their rows", () => {
    const list = renderToStaticMarkup(createElement(TaskListSkeleton, { rows: 4 }));
    expect((list.match(/skeleton-task-row/g) || []).length).toBe(4);
    const detail = renderToStaticMarkup(createElement(TaskDetailSkeleton));
    expect((detail.match(/class="skeleton-subtask-row"/g) || []).length).toBe(3);
    const insights = renderToStaticMarkup(createElement(InsightsSkeleton));
    expect((insights.match(/skeleton-bar\b/g) || []).length).toBe(7);
  });
});
