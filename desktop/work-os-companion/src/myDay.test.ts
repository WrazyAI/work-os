import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = dirname(fileURLToPath(import.meta.url));
const read = (name: string) => readFileSync(resolve(root, name), "utf8").replace(/\r\n/g, "\n");
const css = read("styles/my-day.css").replace(/\/\*[\s\S]*?\*\//g, "");

describe("Paper Trail My Day", () => {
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

  it("reserves the sunburst for confirmed time so uncertain attendance stays visible", () => {
    const bursts = css.match(/[^{}]+\{[^{}]*repeating-conic-gradient[^{}]*\}/g) ?? [];
    expect(bursts).toHaveLength(1);
    expect(bursts[0]).toContain(".dashboard-status-dot.dashboard-status-signal");
  });

  it("never hides dashboard content", () => {
    expect(css).not.toMatch(/display:\s*none|visibility:\s*hidden/);
  });
});
