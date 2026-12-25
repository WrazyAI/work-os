import { readFileSync } from "node:fs";
import { resolve } from "node:path";

/** For tests: what each --ui-* colour is in a theme, or on a coloured card. */
const css = readFileSync(resolve(import.meta.dirname, "colors.css"), "utf8").replace(/\r\n/g, "\n").replace(/\/\*[\s\S]*?\*\//g, "");

function values(selector: string): [string, string][] {
  const start = css.indexOf(`${selector} {`);
  if (start < 0) throw new Error(`colors.css has no ${selector} block`);
  return [...css.slice(start, css.indexOf("}", start)).matchAll(/--ui-([\w-]+):\s*(#[0-9a-f]{6}|rgba\([^)]*\))/gi)].map((match) => [match[1]!, match[2]!.toLowerCase()]);
}

export type Theme = "light" | "dark";
export type Sheet = "lime" | "tint" | "cobalt";

export function colours(theme: Theme, sheet?: Sheet): Map<string, string> {
  const found = new Map([
    ...values(":root"),
    ...(theme === "dark" ? values('[data-theme="dark"]') : []),
    ...(sheet ? values(`[data-sheet="${sheet}"]${sheet === "lime" ? ",\n[data-sheet=\"tint\"]" : ""}`) : []),
  ]);
  return found;
}

function luminance(hex: string): number {
  return [1, 3, 5]
    .map((at) => Number.parseInt(hex.slice(at, at + 2), 16) / 255)
    .map((part) => part <= 0.03928 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4)
    .reduce((sum, part, index) => sum + part * [0.2126, 0.7152, 0.0722][index]!, 0);
}

export function contrast(first: string, second: string): number {
  const [a, b] = [luminance(first), luminance(second)];
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
