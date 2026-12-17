import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import SidebarNav, { type SidebarCount } from "./SidebarNav";
import { SettingsSidebar } from "./SettingsSidebar";
import { SETTINGS_PAGES } from "./settingsSections";

const counts: Partial<Record<"tasks" | "review" | "settings", SidebarCount>> = {
  tasks: { count: 3, label: "3 pending tasks" },
  review: { count: 120, label: "120 EOD reports need attention" },
  settings: { count: 2, label: "2 Otto memories need review" },
};

const renderEmployeeNav = (nextCounts: typeof counts) => renderToStaticMarkup(createElement(SidebarNav, {
  activeView: "tasks",
  onNavigate: () => undefined,
  onNewChat: () => undefined,
  initiallyCollapsed: false,
  counts: nextCounts,
}));

describe("employee sidebar pending counts", () => {
  it("renders one count per destination, caps at 99+, and names it accessibly", () => {
    const markup = renderEmployeeNav(counts);

    expect(markup).toContain('aria-label="Tasks, 3 pending tasks"');
    expect(markup).toContain('aria-label="EOD Review, 120 EOD reports need attention"');
    expect(markup).toContain('aria-label="Settings, 2 Otto memories need review"');
    expect(markup).toContain('class="sidebar-row-count" aria-hidden="true">3</span>');
    expect(markup).toContain('class="sidebar-row-count" aria-hidden="true">99+</span>');
    expect(markup).toContain('class="sidebar-row-count" aria-hidden="true">2</span>');
    expect(markup).toContain('title="Settings, 2 Otto memories need review (Ctrl + ,)"');
  });

  it("keeps a zero count out of the rail instead of drawing an empty pill", () => {
    const markup = renderEmployeeNav({
      tasks: { count: 0, label: "0 pending tasks" },
      review: { count: 0, label: "0 EOD reports need attention" },
      settings: { count: 0, label: "0 Otto memories need review" },
    });

    expect(markup).toContain('aria-label="Tasks"');
    expect(markup).not.toContain("sidebar-row-count");
  });

  it("does not leak employee counts into the administration rail", () => {
    const markup = renderToStaticMarkup(createElement(SidebarNav, {
      mode: "admin",
      activeView: "day",
      onNavigate: () => undefined,
      onNewChat: () => undefined,
      adminSection: "people",
      initiallyCollapsed: false,
      concernCount: 5,
      counts,
    }));

    expect(markup).toContain('class="sidebar-concern-badge is-watch"');
    expect(markup).toContain("Open 5 unresolved employee concerns");
    expect(markup).not.toContain("sidebar-row-count");
  });

  it("renders the administration task and EOD counts without touching People", () => {
    const markup = renderToStaticMarkup(createElement(SidebarNav, {
      mode: "admin",
      activeView: "day",
      onNavigate: () => undefined,
      onNewChat: () => undefined,
      adminSection: "tasks",
      initiallyCollapsed: false,
      concernCount: 5,
      adminCounts: {
        tasks: { count: 7, label: "7 tasks overdue" },
        review: { count: 2, label: "2 EOD reports awaiting review" },
      },
    }));

    expect(markup).toContain('aria-label="Tasks &amp; Recaps, 7 tasks overdue"');
    expect(markup).toContain('aria-label="EOD Review, 2 EOD reports awaiting review"');
    expect(markup).toContain('class="sidebar-row-count" aria-hidden="true">7</span>');
    expect(markup).toContain('class="sidebar-row-count" aria-hidden="true">2</span>');
    expect(markup).toContain('class="sidebar-concern-badge is-watch"');
    expect(markup).toContain("Open 5 unresolved employee concerns");
  });
});

describe("settings sidebar pending counts", () => {
  it("shows the review count on the Otto memory page", () => {
    const markup = renderToStaticMarkup(createElement(SettingsSidebar, {
      active: "otto",
      visiblePages: SETTINGS_PAGES,
      query: "",
      onQuery: () => undefined,
      onSelect: () => undefined,
      onBack: () => undefined,
      hasPersonalRecord: true,
      counts: { otto: { count: 4, label: "4 Otto memories need review" } },
    }));

    expect(markup).toContain('aria-label="Otto memory, 4 Otto memories need review"');
    expect(markup).toContain('class="settings-nav-count" aria-hidden="true">4</span>');

    const quiet = renderToStaticMarkup(createElement(SettingsSidebar, {
      active: "otto",
      visiblePages: SETTINGS_PAGES,
      query: "",
      onQuery: () => undefined,
      onSelect: () => undefined,
      onBack: () => undefined,
      hasPersonalRecord: true,
      counts: { otto: { count: 0, label: "0 Otto memories need review" } },
    }));
    expect(quiet).toContain('aria-label="Otto memory"');
    expect(quiet).not.toContain("settings-nav-count");
  });
});
