import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { readBaseStyles, readDashboardStyles, readWorkspaceStyles } from "./styles/readStyles";

const root = resolve(dirname(fileURLToPath(import.meta.url)));
const read = (name: string) => readFileSync(resolve(root, name), "utf8").replace(/\r\n/g, "\n");
const theme = read("theme.css");
const dashboard = readDashboardStyles();
const workspace = readWorkspaceStyles();
const styles = readBaseStyles();
const chat = read("chat/chat.css");
const avatar = read("avatar.css");
const toolSurfaces = read("chat/tool-surfaces.css");

function rule(source: string, selector: string): string {
  const escaped = selector.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return source.match(new RegExp(`${escaped}\\s*\\{([\\s\\S]*?)\\}`))?.[1] ?? "";
}

describe("dashboard and EOD hover surfaces", () => {
  it("paints a count hover with the theme inset, never a light block", () => {
    const body = rule(dashboard, ".band-fact:hover:not(.is-empty)");
    expect(body).toContain("var(--ui-inset)");
    expect(body).not.toMatch(/#f[0-9a-f]{5}/i);
  });

  it("paints an earlier-EOD row hover with the theme inset", () => {
    const body = rule(workspace, ".eod-start-earlier li > button:hover");
    expect(body).toContain("var(--ui-inset)");
    expect(body).not.toMatch(/#f[0-9a-f]{5}/i);
    expect(rule(workspace, ".eod-start-earlier header")).toContain("var(--ui-rule)");
    expect(rule(workspace, ".eod-start-earlier li + li")).toContain("var(--ui-rule)");
  });
});

describe("settings memory bands", () => {
  it("keeps the mascot tile on a theme surface", () => {
    const tile = rule(workspace, ".memory-summary-figure");
    expect(tile).toContain("var(--ui-inset)");
    expect(tile).not.toContain("radial-gradient");
  });
});

describe("Otto chat cards", () => {
  it("keeps the activity card action hover on a theme surface", () => {
    const body = rule(chat, ".chat-activity-view:hover");
    expect(body).not.toContain("#2b362b");
  });

  it("keeps the task-selection footer and disabled action on theme surfaces", () => {
    expect(rule(toolSurfaces, '[data-workos-tool-surface="task-selection"] .chat-task-footer')).toContain("var(--ui-soft)");
    const disabled = rule(toolSurfaces, '[data-workos-tool-surface="task-selection"] .task-selection-primary:disabled');
    expect(disabled).toContain("var(--ui-soft)");
    expect(disabled).toContain("var(--ui-muted)");
    expect(chat).not.toContain(".chat-task-card .task-selection-primary:not(:disabled) { color: #fff; }");
  });

  it("keeps agenda-review and context cards on theme surfaces", () => {
    for (const selector of [".agenda-review-card", ".avatar-context"]) {
      const body = rule(avatar, selector);
      expect(body, selector).toContain("background: var(--ui-ok-soft)");
    }
    expect(rule(avatar, ".agenda-review-question input")).toContain("background: var(--ui-raised)");
    expect(rule(avatar, ".agenda-review-send")).toContain("background: var(--ui-text)");
    expect(rule(avatar, ".avatar-context.eod")).toContain("background: var(--ui-warning-soft)");
  });

  it("keeps Otto's spoken actions dark on his lime in both themes", () => {
    const speech = read("chat/speech.css");
    expect(speech).toMatch(/:is\(\.avatar-prompt-action, \.avatar-bubble-more, \.avatar-bubble-confirm\),[^{]*\{[^}]*background: var\(--ui-on-lime\)/);
    // The bubble sits on the person's desktop, so the theme never recolours it.
    expect(speech).not.toContain('data-theme="dark"');
  });

  it("pairs the main button's words with its fill", () => {
    expect(toolSurfaces).toContain('[data-workos-tool-surface="batch"] .task-batch-foot button.primary {');
    expect(rule(toolSurfaces, '[data-workos-tool-surface="batch"] .task-batch-foot button.primary')).toContain("color: var(--ui-on-fill);");
  });
});

describe("tool card geometry", () => {
  it("defines the shared radius in the dark material, not only the light one", () => {
    const dark = rule(theme, ':root[data-theme="dark"]');
    expect(dark).toContain("--tool-radius: 16px;");
    expect(dark).toContain("--tool-shadow-hover:");
  });

  it("rounds both card surfaces with that token", () => {
    for (const selector of [
      '[data-workos-tool-surface="task-selection"].chat-task-card',
      '[data-workos-tool-surface="batch"].task-batch-card',
    ]) {
      expect(rule(toolSurfaces, selector), selector).toContain("border-radius: var(--tool-radius)");
    }
  });
});

describe("focus goal surfaces", () => {
  it("paints the saved goal card on the theme raised surface", () => {
    const card = rule(workspace, ".goal-card");
    expect(card).toContain("background: var(--ui-raised)");
    expect(card).toContain("border-radius: 12px");
    expect(card).not.toContain("background: #fff");
  });

  it("paints the editor on the theme inset with a muted placeholder", () => {
    const field = rule(workspace, ".goal-editor-field > textarea");
    expect(field).toContain("background: var(--ui-inset)");
    expect(field).not.toContain("background: #fff");
    expect(rule(workspace, ".goal-editor-field > textarea::placeholder")).toContain("var(--ui-muted)");
    expect(rule(workspace, ".goal-card-edit:hover")).toContain("var(--ui-inset)");
  });

  it("keeps the editor's cancel action off a hardcoded white block", () => {
    const secondary = rule(workspace, ".goal-editor-actions button.secondary");
    expect(secondary).toContain("background: var(--ui-raised)");
    expect(secondary).not.toContain("background: #fff");
  });

  it("follows the material for the activity hairline and disclosure hover", () => {
    const stream = rule(workspace, ".goal-composer-panel .chat-activity-stream");
    expect(stream).toContain("border-top: 1px solid var(--ui-rule)");
    expect(stream).not.toContain("#e4e8e0");
    const disclosure = rule(workspace, ".focus-goal-disclosure:hover");
    expect(disclosure).toContain("background: var(--ui-rule)");
    expect(disclosure).not.toContain("rgba(24, 32, 24, 0.09)");
  });

  it("draws the textarea resize mark in theme ink", () => {
    const resizer = rule(workspace, ".goal-editor-field > textarea::-webkit-resizer");
    expect(resizer).toContain("var(--ui-muted)");
    expect(resizer).not.toContain("#bcc5b6");
  });

  it("draws every Recaps panel hairline with the material line token", () => {
    expect(workspace).not.toContain("#e4e8e0");
    expect(rule(workspace, ".active-task-toolbar")).toContain("border-top: 1px solid var(--ui-rule)");
  });
});

describe("planning and attendance dialogs", () => {
  const sheets = read("styles/paper-sheets.css");

  it("keeps the feedback cards above the dialog they belong to", () => {
    const layer = Number(/z-index: (\d+)/.exec(rule(sheets, ".paper-sheet-backdrop"))![1]);
    for (const card of [".selection-annotator", ".annotation-popover"]) {
      expect(Number(/z-index: (\d+)/.exec(rule(workspace, card))![1]), card).toBeGreaterThan(layer);
    }
  });
});

describe("activity stream view-in-app action", () => {
  it("keeps the light ink pill and swaps it for a raised chip in dark", () => {
    const view = rule(chat, ".chat-activity-view");
    expect(view).toContain("background: var(--ui-text)");
    expect(view).toContain("color: var(--ui-on-fill)");

    const dark = theme.slice(theme.indexOf(':root[data-theme="dark"]'));
    const darkStart = dark.indexOf(".chat-activity-view {");
    expect(darkStart, "the dark material must re-material the view-in-app action").toBeGreaterThan(-1);
    const darkRule = dark.slice(darkStart);
    const body = darkRule.slice(0, darkRule.indexOf("}"));
    expect(body).toContain("background: var(--ui-raised)");
    expect(body).toContain("color: var(--ui-text)");
    expect(body).toContain("border-color: var(--ui-rule)");

    const hoverStart = darkRule.indexOf(".chat-activity-view:hover {");
    expect(hoverStart).toBeGreaterThan(-1);
    const hover = darkRule.slice(hoverStart);
    expect(hover.slice(0, hover.indexOf("}"))).toContain("background: var(--ui-inset)");
  });
});
