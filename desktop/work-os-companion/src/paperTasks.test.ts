import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = dirname(fileURLToPath(import.meta.url));
const read = (name: string) => readFileSync(resolve(root, name), "utf8").replace(/\r\n/g, "\n");
const css = read("styles/paper-tasks.css").replace(/\/\*[\s\S]*?\*\//g, "");

function block(selector: string): string {
  const start = css.indexOf(`\n${selector} {`);
  expect(start, `${selector} is missing`).toBeGreaterThanOrEqual(0);
  return css.slice(start, css.indexOf("}", start));
}

describe("Paper Trail Tasks", () => {
  it("scopes its stylesheet to the pages that share the task panel, and to an open panel elsewhere", () => {
    expect(css).not.toContain("body:has(.paper-tasks)");
    expect(css).toContain("body.paper-tasks-open");
    const app = read("App.tsx");
    expect(app).toContain('${view === "tasks" ? " paper-tasks" : ""}');
    expect(app).toContain("document.body.classList.toggle(\"paper-tasks-open\", active)");
    // My Day and Evidence open the same task drawer as Tasks, so its portalled
    // dialogs share these rules. Another page only takes them while a task is open, new or being edited.
    expect(app).toContain('const paperTaskSurface = view === "day" || view === "tasks" || view === "evidence" || taskDetails !== null || taskComposerOpen || editRequest !== null;');
    expect(app).toContain("const active = employeeWorkspaceBranch && paperTaskSurface;");
    expect(read("entries/appEntry.tsx")).toContain('import "../styles/paper-tasks.css"');
    expect(read("TasksPreview.tsx")).toContain('document.body.classList.add("paper-tasks-open")');
    expect(read("TaskDateNavigator.tsx")).toContain("PaperDatePicker");
    expect(read("taskSurfaces.tsx")).toContain("PaperDatePicker");
    expect(read("TaskFinder.tsx")).toContain("PaperDatePicker");
  });

  it("keeps reduced motion and its narrow layouts covered", () => {
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("@container page-frame");
    expect(css).toContain("@container (max-width: 440px)");
    // The prototype's layout selector is a development-only preview control.
    expect(read("App.tsx")).not.toMatch(/<ViewSwitch\b/);
    expect(read("TasksPreview.tsx")).toContain('<ViewSwitch label="Layout"');
  });

  it("keeps the task sheet header inline and the mobile sheet layer-scoped", () => {
    const actions = block("body.paper-tasks-open .task-detail-header-actions");
    expect(actions).toContain("flex-direction: row");
    expect(actions).toContain("flex-wrap: nowrap");
    expect(css).toContain("body.paper-tasks-open .task-detail-layer > .task-detail-modal");
    expect(css).toContain("align-self: flex-end");
    expect(read("taskSurfaces.tsx")).toContain('className="task-detail-masthead"');
    expect(read("taskSurfaces.tsx")).toContain('className="task-detail-barcode"');
  });

  it("ships the docket, date picker and Up next production seams", () => {
    const surfaces = read("taskSurfaces.tsx");
    const completion = read("CompletionEvidence.tsx");
    expect(surfaces).toContain("docket-head");
    expect(surfaces).toContain("task-draft-card");
    expect(surfaces).toContain("task-draft-picker");
    expect(surfaces).toContain("due-leaf");
    expect(surfaces).toContain("Discard this task draft?");
    expect(completion).toContain("evidence-drop");
    expect(read("PaperTaskTicket.tsx")).toContain('aria-label={pinned ? "Unpin task" : "Pin task"}');
    expect(read("PaperTaskTicket.tsx")).toContain("Suggested by");
    const workspace = read("app/views/TasksWorkspace.tsx");
    expect(workspace).toContain("PaperTaskTicket");
    expect(workspace).toContain("PaperSubtaskTally");
    expect(workspace).toContain("upNext?.canPin(ticketCurrent)");
    expect(workspace).not.toContain("taskTicket");
  });
});
