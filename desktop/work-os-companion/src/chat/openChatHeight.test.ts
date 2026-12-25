import { readFileSync } from "node:fs";
import { expect, it } from "vitest";

const read = (file: string) => readFileSync(new URL(file, import.meta.url), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
const css = read("./conversation.css");

it("keeps the open chat below the title bar at every window size", () => {
  const open = [...css.matchAll(/\[data-conversation-surface="in-app"\]\.progress-dock\.open\s*\{([^}]*)\}/g)].map((match) => match[1]!);
  const heights = open.flatMap((body) => [...body.matchAll(/(?:max-)?height:\s*([^;]+);/g)].map((match) => match[1]!));
  expect(heights.length).toBeGreaterThan(0);
  expect(heights.filter((value) => !value.includes("var(--app-frame-top, 0px)"))).toEqual([]);
});

it("keeps Administration's chat below it too, in a window it fills", () => {
  const narrow = read("../adminOtto/adminOtto.css").split("@media (max-width: 700px)")[1]!;
  expect(narrow.match(/\.admin-otto-surface\s*\{[^}]*[^-]height:\s*([^;]+);/)![1]).toContain("var(--app-frame-top, 0px)");
});
