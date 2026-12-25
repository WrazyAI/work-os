import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = dirname(fileURLToPath(import.meta.url));
const read = (name: string) => readFileSync(resolve(root, name), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const SHEETS = ["paper-datepicker.css", "task-finder.css", "sidebar.css", "styles/paper-sheets.css", "styles/paper-tasks.css", "styles/dashboard.css", "styles/legacy-surfaces.css"];

describe("shared motion tokens (docs/design/patterns/motion.md)", () => {
  it("declares the curves and steps once, where both windows load them", () => {
    const base = read("styles/tokens-base.css");
    for (const name of ["ease-out", "ease-in-out", "fast", "base", "slow", "exit"]) expect(base).toContain(`--motion-${name}:`);
    expect(base).toMatch(/--motion-exit: 1[2-6]0ms;/);
  });

  it.each(SHEETS)("lets every closing panel in %s leave at once", (sheet) => {
    const exits = [...read(sheet).matchAll(/([^{}]*\.is-closing[^{}]*)\{([^{}]*)\}/g)]
      .filter(([, , body]) => /animation:/.test(body!) && !/animation: none/.test(body!));
    if (sheet !== "sidebar.css") expect(exits.length).toBeGreaterThan(0);
    for (const [, selector, body] of exits) expect(body, selector!.trim()).toMatch(/animation: [\w-]+ var\(--motion-(exit|fast)\) var\(--motion-ease-out\) both;/);
  });

  it("never overshoots in the rail", () => {
    expect(read("sidebar.css")).not.toMatch(/cubic-bezier\([^)]*,\s*1\.\d/);
    expect(read("sidebar.css")).not.toContain("--sidebar-spring");
  });
});
