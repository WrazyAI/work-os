import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { AvatarThinking } from "./AvatarThinking";

const stages = [{ label: "Reading today's context" }, { label: "Matching tasks", detail: "4 open" }];

describe("AvatarThinking", () => {
  it("shows only started stages while working", () => {
    const html = renderToStaticMarkup(
      createElement(AvatarThinking, { stages, active: 0, startedAt: Date.now() }),
    );
    expect(html).toContain("Thinking");
    expect(html).toContain('data-workos-tool-surface="thinking"');
    expect(html).toContain("Reading today&#x27;s context");
    expect(html).not.toContain("Matching tasks");
    expect(html).toContain("aria-expanded=\"true\"");
    // The in-flight step is the hero row; the card owns the full turn.
    expect(html).toContain("avatar-thinking-row is-active");
    expect(html).toContain('aria-current="step"');
    expect(html).toContain("avatar-thinking-active");
  });

  it("keeps the step in progress first and the finished steps beneath it", () => {
    const html = renderToStaticMarkup(
      createElement(AvatarThinking, { stages, active: 1, startedAt: Date.now() }),
    );
    const activeAt = html.indexOf("avatar-thinking-row is-active");
    const doneAt = html.indexOf("avatar-thinking-row is-done");
    expect(activeAt).toBeGreaterThan(-1);
    expect(doneAt).toBeGreaterThan(-1);
    expect(activeAt).toBeLessThan(doneAt);
    expect(html).toContain("Matching tasks");
  });

  it("settles to a collapsed receipt with the honest outcome", () => {
    const html = renderToStaticMarkup(
      createElement(AvatarThinking, { stages, active: -1, startedAt: 0, settledMs: 2400, result: "Reviewed 4 tasks" }),
    );
    expect(html).toContain("Thought for 2.4s");
    expect(html).toContain("Reviewed 4 tasks");
    expect(html).toContain("aria-expanded=\"false\"");
    // Settled steps keep their place in the trace, quietly checked.
    expect(html).toContain("avatar-thinking-row is-done");
    expect(html).toContain("avatar-thinking-done");
  });
});

describe("AvatarThinking elapsed readout", () => {
  it("paints the live 0.1s readout without React state ticks", async () => {
    const { readFileSync } = await import("node:fs");
    const { resolve } = await import("node:path");
    const source = readFileSync(resolve(import.meta.dirname, "AvatarThinking.tsx"), "utf8");
    expect(source).not.toMatch(/setElapsed\(/);
    expect(source).toMatch(/elapsedRef\.current\.textContent = formatElapsed/);
    expect(source).toMatch(/setInterval\(paint, 100\)/);
  });

  it("renders the starting elapsed value on the first paint", () => {
    const html = renderToStaticMarkup(
      createElement(AvatarThinking, { stages, active: 0, startedAt: Date.now() - 2_000 }),
    );
    expect(html).toMatch(/avatar-thinking-elapsed[^>]*>2(\.\d)?s/);
  });
});
