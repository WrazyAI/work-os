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

  // Every block that names the selector on its own, whatever the formatting
  // around it: some of these sheets put several rules on one line.
  const blocks = (css: string, selector: string) => {
    const found = [...css.matchAll(/([^{}]+)\{([^{}]*)\}/g)]
      .filter((match) => match[1]!.split(",").some((part) => part.trim() === selector))
      .map((match) => match[2]!.replace(/\s+/g, " ").replace(/\s*:\s*/g, ": ").replace(/,\s*/g, ", "));
    expect(found.length, `${selector} is missing`).toBeGreaterThan(0);
    return found;
  };
  const windowHeight = /(?:^|[^-\w])(?:max-)?height: (?:calc\(\s*)?100d?vh/;

  it.each([
    ["admin/insights-preview.css", ".insight-record"],
    ["admin/payroll/ledger.css", ".pl-dialog"],
    ["styles/eod-guided.css", ".eod-evidence-drawer"],
    ["styles/eod-letter.css", ".paper-eod .eod-evidence-drawer"],
  ])("floats the native side panel in %s off every edge", (file, selector) => {
    const all = blocks(read(file), selector).join(";");
    expect(all).toContain("inset: calc(var(--app-frame-top, 0px) + var(--side-panel-gap, 12px)) var(--side-panel-gap, 12px) var(--side-panel-gap, 12px) auto");
    expect(all).toContain("max-height: 100%");
    expect(all).toContain("border-radius: 16px");
    expect(all).toMatch(/(?:^|[ ;])border: 1px solid/);
    expect(all).not.toContain("border-left:");
    expect(all).not.toMatch(windowHeight);
  });

  it("floats administration drawers off every edge", () => {
    const admin = read("admin/admin.css");
    const backdrop = blocks(admin, ".admin-drawer-backdrop").join(";");
    expect(backdrop).toContain("inset: var(--app-frame-top, 0px) 0 0");
    expect(backdrop).toContain("padding: var(--side-panel-gap, 12px)");
    const drawer = blocks(admin, ".admin-drawer").join(";");
    expect(drawer).toContain("max-height: 100%");
    expect(drawer).toContain("border-radius: 16px");
    expect(drawer).toContain("border: 1px solid var(--line)");
  });

  // One gap value for every panel, the ones outside .work-os-side-panel-layer included.
  it("narrows the gap for every side panel at once", () => {
    expect(read("styles/dashboard.css")).toMatch(/@media \(max-width: 720px\) \{\s*:root \{ --side-panel-gap: 8px; \}/);
  });

  it.each([
    ["styles/legacy-surfaces.css", ".task-modal-backdrop", ".task-modal"],
    ["styles/dashboard.css", ".evidence-preview-backdrop", ".evidence-preview-modal"],
    ["styles/eod-letter.css", ".paper-eod.eod-draft-backdrop", null],
    ["styles/workspace-surfaces.css", ".eod-shot-modal", ".eod-shot-modal-panel"],
    ["styles/workspace-surfaces.css", ".eod-shot-lightbox", null],
    ["styles/workspace-surfaces.css", ".memory-modal", ".memory-modal-panel"],
    ["styles/workspace-surfaces.css", ".suggestion-modal", ".suggestion-modal-panel"],
    ["task-finder.css", ".task-finder-dialog", ".task-finder-panel"],
    ["theme-prompt.css", ".theme-prompt-backdrop", ".theme-prompt"],
    ["admin/admin.css", ".admin-shot-modal", ".admin-shot-dialog"],
    ["admin/payroll/payroll.css", ".payroll-frame-fullscreen", ".payroll-frame-fullscreen img"],
    ["insight-press.css", ".press-insights.ip-modal-layer", ".press-insights .ip-modal"],
    ["admin/dispatch.css", ".dispatch-layer", ".dispatch-layer .ip-modal"],
    ["styles/evidence-postmark.css", ".paper-evidence-layer", ".evidence-folio"],
  ] as const)("keeps the centred dialog in %s (%s) below the title bar", (file, backdrop, panel) => {
    const css = read(file);
    const layer = blocks(css, backdrop).join(";");
    expect(layer).toContain("inset: var(--app-frame-top, 0px) 0 0");
    expect(layer).not.toMatch(/inset: 0(?:;|$)/);
    if (!panel) return;
    const sizes = blocks(css, panel).join(";");
    expect(sizes).toMatch(/height: (?:min\([^;]*, )?100%/);
    expect(sizes).not.toMatch(windowHeight);
  });

  // A native dialog has no layer of its own to pad, so the browser would centre
  // it in the whole window. The inset moves that centre below the title bar and
  // the height cap leaves the same room at the top and bottom.
  it.each([
    ["styles/eod-letter-study.css", ".eod-letter-dialog"],
    ["styles/eod-guided.css", ".eod-guided-dialog"],
    ["styles/eod-studies.css", ".eh-dialog"],
    ["styles/dashboard.css", ".task-focus-dialog"],
    ["styles/legacy-surfaces.css", ".profile-leave-dialog"],
    ["admin/admin.css", "dialog.admin-confirm-dialog"],
  ])("centres the native dialog in %s (%s) in the space below the title bar", (file, selector) => {
    const all = blocks(read(file), selector);
    const joined = all.join(";");
    expect(joined).toContain("inset: calc(var(--app-frame-top, 0px) + 16px) 16px 16px");
    expect(joined).toContain("border-radius: 16px");
    expect(joined).not.toMatch(/(?:^|[ ;])width: [^;]*100vw/);
    expect(heights(all)).not.toHaveLength(0);
    for (const height of heights(all)) expect(height).toContain(belowFrame);
  });

  const belowFrame = "calc(100% - var(--app-frame-top, 0px) - 32px)";
  const heights = (all: string[]) => all.flatMap((block) => [...block.matchAll(/max-height: ([^;]+)/g)].map((match) => match[1]!));

  // The Paper Trail and phone rules restate the cap, and must keep the room.
  it("keeps every focus dialog variant inside the space below the title bar", () => {
    const all = blocks(paper, "body.paper-tasks-open .task-focus-dialog");
    expect(heights(all)).toHaveLength(2);
    for (const height of heights(all)) expect(height).toContain(belowFrame);
    expect(all.join(";")).not.toMatch(/(?:^|[ ;])(?:inset|width):/);
  });

  it("floats the administration recap below the title bar, fixed or sticky", () => {
    const css = read("admin/recap-ledger.css");
    const folio = blocks(css, ".admin-recap-folio").join(";");
    expect(folio).toContain("max-height: calc(100vh - var(--app-frame-top, 0px) - 32px)");
    expect(folio).toContain("inset: calc(var(--app-frame-top, 0px) + var(--side-panel-gap, 12px)) var(--side-panel-gap, 12px) var(--side-panel-gap, 12px) auto");
    expect(folio).toContain("border-radius: 16px");
    expect(folio).not.toMatch(/(?:^|[ ;])(?:top|right|bottom|left): (?:8|12)px/);
    const scrim = blocks(css, ".admin-recap-scrim").join(";");
    expect(scrim).toContain("inset: var(--app-frame-top, 0px) 0 0");
    // A button keeps its own height between two offsets, so it needs the sum.
    expect(scrim).toContain("height: calc(100% - var(--app-frame-top, 0px))");
  });

  it("rounds all four corners of the phone-width Evidence record", () => {
    const folio = blocks(read("styles/evidence-postmark.css"), ".evidence-folio").join(";");
    expect(folio).toContain("border-radius: 16px");
    expect(folio).not.toMatch(/border-radius: [^;]* 0/);
  });

  // 100vw ignores the backdrop's padding, so these ran past it on the right.
  it.each([".task-modal.profile-modal", ".task-modal.guide-modal", ".task-modal.guide-modal.guide-tour"])("sizes %s from its padded backdrop", (selector) => {
    expect(blocks(read("styles/legacy-surfaces.css"), selector).join(";")).not.toMatch(/(?:^|[ ;])width: [^;]*100vw/);
  });
});
