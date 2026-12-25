import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = fileURLToPath(new URL(".", import.meta.url));
const sources = readdirSync(root, { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile() && /\.tsx?$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name))
  .map((entry) => join(entry.parentPath, entry.name))
  .filter((path) => relative(root, path) !== "dateFormat.ts");

/** Reading the device's own timezone name is not formatting. */
const DEVICE_ZONE = /Intl\.DateTimeFormat\(\)\.resolvedOptions\(\)/g;

const offenders = (pattern: RegExp) => sources.flatMap((path) => readFileSync(path, "utf8").replace(DEVICE_ZONE, "").split("\n")
  .flatMap((line, index) => pattern.test(line) ? [`${relative(root, path)}:${index + 1}`] : []));

/** Dates, times and durations are written in one place, so they read the same on
 * every page and follow the person's clock setting. Use the functions in
 * dateFormat.ts; add one there if none fits. */
describe("only dateFormat.ts writes dates, times and durations", () => {
  it("has no other date or time formatter", () => {
    expect(offenders(/Intl\.DateTimeFormat|\.toLocale(?:Date|Time)String\(|\.slice\(11, ?16\)/)).toEqual([]);
  });

  it("does not use the payroll package's long dates on screen", () => {
    expect(offenders(/\bpayroll(?:FullDate|FullDateTime|DateRange|TimeLabel)\b/)).toEqual([]);
  });

  it("has no other hours-and-minutes text", () => {
    expect(offenders(/\$\{[^`]*\}\s?(?:h|hr|hrs) \$\{|\/ ?60\)?[^`]{0,40}\}h[ `]/)).toEqual([]);
  });

  it("gets the person's clock setting from their profile", () => {
    expect(readFileSync(join(root, "App.tsx"), "utf8")).toContain("setWorkOsTimeFormat(visibleOnboarding.profile.timeFormat)");
  });
});
