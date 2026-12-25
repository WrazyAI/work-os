import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = dirname(fileURLToPath(import.meta.url));
const read = (name: string) => readFileSync(resolve(root, name), "utf8").replace(/\r\n/g, "\n");
const css = read("styles/my-day.css").replace(/\/\*[\s\S]*?\*\//g, "");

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

describe("Paper Trail My Day", () => {
  it("scales its window-sized type with the text size setting, once", () => {
    // The build seam only scales px bounds, so a vw size between them ignored it.
    const fluid = [...css.matchAll(/font(?:-size)?:[^;]*clamp\([^;]*;/g)].map(([rule]) => rule);
    expect(fluid.length).toBeGreaterThan(3);
    for (const rule of fluid) expect(rule).toMatch(/calc\(clamp\([^)]*\) \* var\(--text-scale, 1\)\)/);
    expect(block(".my-day .masthead h1")).toContain("calc(clamp(32px, 3.2vw, 50px) * var(--text-scale, 1))");
    expect(read("insight-press.css")).toContain("font-size: calc(clamp(34px, 3.4vw, 48px) * var(--text-scale, 1));");
  });

  it("scopes every rule to My Day so other pages keep their look", () => {
    const selectors = css.replace(/@media[^{]*\{/g, "").match(/[^{}]+(?=\{)/g)!.map((entry) => entry.trim()).filter(Boolean);
    expect(selectors.length).toBeGreaterThan(30);
    for (const selector of selectors) {
      // Split only on top-level commas, so :is(.a, .b) stays whole.
      for (const part of selector.split(/,(?![^(]*\))/)) expect(part.trim(), selector).toMatch(/^(:root\[data-theme="dark"\] )?\.my-day\b/);
    }
    expect(css).not.toContain("@font-face");
    const appSource = read("App.tsx");
    expect(appSource).toContain('`workspace${view === "day" ? " my-day" : ""}');
    expect(appSource).toContain('view === "insights" ? " press-insights" : ""');
    expect(appSource).toContain('view === "tasks" ? " paper-tasks" : ""');
    expect(appSource).toContain('view === "review" ? " paper-eod" : ""');
    expect(read("entries/appEntry.tsx")).toContain('import "../styles/my-day.css"');
    expect(read("entries/appEntry.tsx")).toContain('import "../styles/eod-letter.css"');
  });

  it("keeps printed text readable on paper, ticket and focus in both themes", () => {
    const light = block(".my-day");
    const dark = block(':root[data-theme="dark"] .my-day');
    const ticket = block(".my-day .up-next");
    const focus = block(".my-day .day-context .day-focus-strip");
    for (const theme of [light, dark]) {
      expect(contrast(token(theme, "print"), token(theme, "stationery"))).toBeGreaterThanOrEqual(7);
      for (const ink of ["dash-muted", "dash-danger", "dash-signal-deep"]) {
        expect(contrast(token(ticket, ink), token(theme, "ticket")), ink).toBeGreaterThanOrEqual(4.5);
      }
      expect(contrast(token(focus, "dash-muted"), token(theme, "trail-cobalt"))).toBeGreaterThanOrEqual(4.5);
    }
    expect(contrast(token(light, "dash-danger"), token(light, "stationery"))).toBeGreaterThanOrEqual(4.5);
  });

  it("reserves the sunburst for confirmed time so uncertain attendance stays visible", () => {
    const bursts = css.match(/[^{}]+\{[^{}]*repeating-conic-gradient[^{}]*\}/g) ?? [];
    expect(bursts).toHaveLength(1);
    expect(bursts[0]).toContain(".dashboard-status-dot.dashboard-status-signal");
  });

  it("never hides dashboard content", () => {
    expect(css).not.toMatch(/display:\s*none|visibility:\s*hidden/);
  });
});
