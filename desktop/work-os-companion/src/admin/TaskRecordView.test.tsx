import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  TaskRecordViewProvider,
  TaskRecordViewSwitch,
  taskRecordViewFits,
  useTaskRecordView,
} from "./TaskRecordView";

function SharedLabel() {
  const state = useTaskRecordView();
  return <span>{state.view}:{String(state.shared)}</span>;
}

describe("Tasks / Recaps view switch", () => {
  it("shows labels while there is room for the full switch", () => {
    const markup = renderToStaticMarkup(createElement(TaskRecordViewSwitch, {
      view: "tasks",
      onChange: () => undefined,
    }));
    expect(markup).toContain('role="tablist"');
    expect(markup).toContain('aria-label="Tasks and recaps view"');
    expect(markup).toContain('aria-selected="true"');
    expect(markup).toContain("<span>Tasks</span>");
    expect(markup).toContain("<span>Recaps</span>");
  });

  it("keeps names and titles without visible labels in the narrow icon-only fallback", () => {
    const markup = renderToStaticMarkup(createElement(TaskRecordViewSwitch, {
      view: "recaps",
      iconOnly: true,
      onChange: () => undefined,
    }));
    expect(markup).toContain('aria-label="Tasks"');
    expect(markup).toContain('aria-label="Recaps"');
    expect(markup).toContain('title="Tasks"');
    expect(markup).toContain('title="Recaps"');
    expect(markup).not.toContain("<span>Tasks</span>");
    expect(markup).not.toContain("<span>Recaps</span>");
  });

  it("uses the real available width to decide when the labeled switch fits", () => {
    expect(taskRecordViewFits({ availableWidth: 473, coreWidth: 280, gap: 10, switchWidth: 184 })).toBe(false);
    expect(taskRecordViewFits({ availableWidth: 474, coreWidth: 280, gap: 10, switchWidth: 184 })).toBe(true);
    expect(taskRecordViewFits({ availableWidth: 350, coreWidth: 180, gap: 8, switchWidth: 92 })).toBe(true);
  });

  it("shares one view state with the shell and falls back locally without it", () => {
    const shared = renderToStaticMarkup(createElement(TaskRecordViewProvider, {
      view: "recaps",
      onChange: () => undefined,
      children: createElement(SharedLabel),
    }));
    expect(shared).toContain("recaps:true");
    const local = renderToStaticMarkup(createElement(SharedLabel));
    expect(local).toContain("tasks:false");
  });
});
