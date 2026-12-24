import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import {
  TaskRecordViewProvider,
  TaskRecordViewSwitch,
  useTaskRecordView,
} from "./TaskRecordView";

function SharedLabel() {
  const state = useTaskRecordView();
  return <span>{state.view}</span>;
}

describe("Tasks / Recaps view switch", () => {
  it("names both records and marks the open one", () => {
    const markup = renderToStaticMarkup(createElement(TaskRecordViewSwitch, { view: "recaps", onChange: () => undefined }));
    expect(markup).toContain('role="tablist" aria-label="Tasks and recaps view"');
    expect(markup).toMatch(/aria-selected="false">.*Tasks<\/button>.*aria-selected="true" class="is-active">.*Recaps<\/button>/);
  });

  it("shares one view state with the shell and falls back locally without it", () => {
    const shared = renderToStaticMarkup(createElement(TaskRecordViewProvider, {
      view: "recaps",
      onChange: () => undefined,
      children: createElement(SharedLabel),
    }));
    expect(shared).toContain("recaps");
    const local = renderToStaticMarkup(createElement(SharedLabel));
    expect(local).toContain("tasks");
  });
});
