import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = dirname(fileURLToPath(import.meta.url));
const read = (name: string) => readFileSync(resolve(root, name), "utf8").replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "");
const rule = (css: string, selector: string) => {
  const start = `\n${css}`.indexOf(`\n${selector} {`);
  expect(start, `${selector} is missing`).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf("}", start));
};

// docs/design/patterns/paper-sheets.md: a panel clears the title bar and floats
// off the top, right and bottom edges. Sliding under the caption bar hid the
// close button on Windows, where those pixels belong to the window controls.
describe("detached panels", () => {
  const dashboard = read("styles/dashboard.css");
  const sheets = read("styles/paper-sheets.css");
  const paper = read("styles/paper-tasks.css");

  it("starts side panels below the title bar with a gap on every side", () => {
    const layer = rule(dashboard, ".work-os-side-panel-layer");
    expect(layer).toContain("inset: var(--app-frame-top, 0px) 0 0");
    expect(layer).toMatch(/padding: var\(--side-panel-gap, \d+px\)/);
    const panel = rule(dashboard, ".work-os-side-panel");
    expect(panel).toContain("max-height: 100%");
    expect(panel).toContain("border-radius: 16px");
  });

  it("never sizes the paper task panel to the whole window", () => {
    const drawer = [...paper.matchAll(/([^{}]*task-detail-modal[^{}]*)\{([^{}]*)\}/g)].map((match) => match[2]!).join("\n");
    expect(drawer).toContain("max-height: 100%");
    expect(drawer).not.toMatch(/100d?vh/);
  });

  it("keeps information dialogs below the title bar and scrolling inside themselves", () => {
    expect(rule(sheets, ".paper-sheet-backdrop")).toContain("inset: var(--app-frame-top, 0px) 0 0");
    expect(rule(sheets, ".paper-sheet")).toContain("max-height: 100%");
    expect(rule(sheets, ".paper-sheet-body")).toContain("overflow-y: auto");
    expect(sheets).toContain("prefers-reduced-motion: reduce");
    for (const file of ["WhatsNewModal.tsx", "DashboardSurface.tsx"]) expect(read(file)).toContain("paper-sheet-backdrop");
  });

  it("pins New task below the title bar and grows it downward", () => {
    const backdrop = rule(paper, "body.paper-tasks-open .task-modal-backdrop:has(> .task-draft-modal)");
    expect(backdrop).toContain("inset: var(--app-frame-top, 0px) 0 0");
    expect(backdrop).toContain("align-items: flex-start");
    expect(rule(paper, "body.paper-tasks-open .task-modal.task-draft-modal")).toContain("max-height: 100%");
    // The generic boxed field style must not paint over the lime card.
    expect(paper).not.toContain(".task-modal:not(.docket-modal) ");
  });

  it("shows a loading task's title on the same card it lands on", () => {
    expect(read("taskSurfaces.tsx")).toMatch(/loading \? <><section className="task-detail-intro"><h2 className="task-detail-title"/);
  });
});
