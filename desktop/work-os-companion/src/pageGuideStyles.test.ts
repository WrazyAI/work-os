import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const css = readFileSync(new URL("./styles/guides.css", import.meta.url), "utf8");

describe("page guide sheet", () => {
  it("takes every colour from the paper tokens, so both themes follow the app", () => {
    expect(css).not.toMatch(/#[0-9a-f]{3,8}\b|rgba?\(/i);
  });

  it("holds the film at 16:9 with the still under the clip", () => {
    expect(css).toMatch(/\.guide-film \{[^}]*aspect-ratio: 16 \/ 9;/);
    expect(css).toMatch(/\.guide-film video \{ opacity: 0; \}/);
    expect(css).toMatch(/\.guide-film video\.is-shown \{ opacity: 1; \}/);
  });

  it("stops the step line under reduced motion", () => {
    expect(css).toMatch(/prefers-reduced-motion: reduce\)[\s\S]*data-state="playing"\] \{ animation: none;/);
  });
});
