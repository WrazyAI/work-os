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
const token = (source: string, name: string) => new RegExp(`--${name}:\\s*(#[0-9a-f]{6})`).exec(source)?.[1] ?? "";
const luminance = (hex: string) => [1, 3, 5]
  .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
  .map((part) => part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)
  .reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index]!, 0);
const contrast = (first: string, second: string) => {
  const [a, b] = [luminance(first), luminance(second)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
};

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

  it("keeps fluid type on the text-scale hook and reduced motion covered", () => {
    const fluid = css.split("\n").filter((line) => /font(-size)?:[^;]*(vw|vh|cqi|cqw)/.test(line));
    expect(fluid.length).toBeGreaterThan(0);
    for (const line of fluid) expect(line).toContain("var(--text-scale");
    expect(css).toContain("@media (prefers-reduced-motion: reduce)");
    expect(css).toContain("@container page-frame");
    expect(css).toContain("@container (max-width: 440px)");
    // The prototype's layout selector is a development-only preview control.
    expect(read("App.tsx")).not.toMatch(/<ViewSwitch\b/);
    expect(read("TasksPreview.tsx")).toContain('<ViewSwitch label="Layout"');
  });

  it("keeps printed text readable on the sheet, ticket, focus and status pills in both themes", () => {
    const light = block("body.paper-tasks-open");
    const dark = block(':root[data-theme="dark"] body.paper-tasks-open');
    const ticket = block("body.paper-tasks-open .paper-ticket");
    const focus = block("body.paper-tasks-open .paper-tasks .tasks-workspace .task-agenda-strip");
    for (const theme of [light, dark]) {
      expect(contrast(token(theme, "pt-ink"), token(theme, "pt-sheet"))).toBeGreaterThanOrEqual(7);
      expect(contrast(token(theme, "pt-muted"), token(theme, "pt-sheet"))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token(theme, "pt-danger-text"), token(theme, "pt-sheet"))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token(ticket, "pt-ink"), token(theme, "pt-ticket"))).toBeGreaterThanOrEqual(7);
      expect(contrast(token(ticket, "pt-muted"), token(theme, "pt-ticket"))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token(focus, "pt-ink"), token(theme, "pt-blue"))).toBeGreaterThanOrEqual(4.5);
      expect(contrast(token(focus, "pt-muted"), token(theme, "pt-blue"))).toBeGreaterThanOrEqual(4.5);
    }
    // The ticket stays lime with its own ink in dark mode instead of inheriting dark tokens.
    expect(dark).toContain("--pt-ticket: #c3ef58");
    expect(dark).toContain("--pt-ink: #f6f4ec");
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
