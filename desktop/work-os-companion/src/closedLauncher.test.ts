import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ConversationLauncher } from "./chat/ConversationLauncher";
import { layout } from "./welcome/assembly2/geometry";

const root = dirname(fileURLToPath(import.meta.url));
const read = (name: string) => readFileSync(resolve(root, name), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");

describe("the closed launcher", () => {
  it("becomes a 48px round button in a small window", () => {
    const css = read("chat/conversation.css");
    const small = css.slice(css.indexOf("@media (max-width: 899px), (max-height: 759px)"));
    expect(small).toMatch(/--launcher-size: 48px;/);
    expect(small).toMatch(/:is\(\.conversation-launcher-copy, \.conversation-launcher-action\) \{ display: none; \}/);
  });

  it("leaves the first-run scene's own launcher at full size, and parks it where the real one sits", () => {
    const css = read("chat/conversation.css");
    const small = css.slice(css.indexOf("@media (max-width: 899px), (max-height: 759px)"));
    expect(small).toMatch(/\.conversation-launcher:not\(\.a2-launch\) \{/);
    expect(small).not.toMatch(/^ {2}\.conversation-launcher \{/m);
    const gap = (width: number, height: number) => { const { privacy } = layout(width, height, false).parts; return [width - privacy.x - privacy.w, height - privacy.y - privacy.h]; };
    expect(gap(720, 600)).toEqual([12, 12]);
    expect(gap(1440, 700)).toEqual([12, 12]);
    expect(gap(1000, 960)).toEqual([24, 24]);
  });

  it("keeps the page's last row clear by its own height plus 16px", () => {
    expect(read("chat/conversation.css")).toMatch(/--dock-clearance: calc\(var\(--launcher-size\) \+ var\(--launcher-inset\) \+ 16px\);/);
  });

  it("still says an update is due when only the face shows", () => {
    const label = (required: boolean) => renderToStaticMarkup(createElement(ConversationLauncher, { mode: "progress", required, onOpen: () => undefined }));
    expect(label(true)).toMatch(/aria-label="Update due\. Open Otto update composer"/);
    expect(label(true)).toMatch(/title="Update due"/);
    expect(label(false)).toMatch(/title="Share an update"/);
  });
});

describe("compact controls on My Day and in the task drawer", () => {
  const ruleFor = (sheet: string, selector: string) => {
    const css = read(sheet).replace(/@media[^{]*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, "");
    const at = css.lastIndexOf(`${selector} {`);
    expect(at, `${selector} is missing outside a media query`).toBeGreaterThanOrEqual(0);
    return css.slice(at, css.indexOf("}", at));
  };
  it("gives each small mark a 40px hit area at every window size", () => {
    expect(ruleFor("styles/dashboard.css", ".dashboard-task-check::after")).toContain("inset: -12px");
    expect(ruleFor("styles/dashboard.css", ".dashboard-task-row-copy::after")).toContain("inset: -10px 0");
    expect(ruleFor("styles/paper-tasks.css", "body.paper-tasks-open .task-detail-subtask-check::after")).toContain("inset: -11px");
    expect(ruleFor("styles/paper-tasks.css", "body.paper-tasks-open .task-detail-subtask-title::after")).toContain("inset: -9px -4px");
    expect(ruleFor("styles/dashboard.css", ".dashboard-inline-link")).toContain("min-height: 36px");
  });
});
