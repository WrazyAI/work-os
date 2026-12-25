import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const src = fileURLToPath(new URL("..", import.meta.url));
const code = (dir: string): string[] => readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
  const path = join(dir, entry.name);
  return entry.isDirectory() ? code(path) : /\.tsx?$/.test(entry.name) && !/\.test\.|Preview\.tsx$/.test(entry.name) ? [path] : [];
});

/** A welcome finds parts of the real page by class name and quietly guesses
 * where a missing one would be, so a renamed class shows up only here. */
it("looks only for parts the pages still draw", () => {
  const welcome = join(src, "welcome"), files = code(src);
  const pages = files.filter((path) => !path.startsWith(welcome)).map((path) => readFileSync(path, "utf8")).join("\n");
  const asked = files.filter((path) => path.startsWith(welcome)).flatMap((path) => [...readFileSync(path, "utf8").matchAll(/"((?:\.[a-z][\w-]*(?:\[[\w-]+\])?\s?)+)"/g)])
    .flatMap((match) => [...match[1]!.matchAll(/\.([a-z][\w-]*)/g)].map((name) => name[1]!));
  const own = /^(?:a2|wl|wd|rv|f|b|is)-|^(?:wl|wd|a2)$/;
  const names = [...new Set(asked)].filter((name) => !own.test(name));
  expect(names).toEqual(expect.arrayContaining(["workday-band", "up-next", "dp-lead"]));
  expect(names.filter((name) => !new RegExp(`["'\`\\s]${name}["'\`\\s$]`).test(pages))).toEqual([]);
});
