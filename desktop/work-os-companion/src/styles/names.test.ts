import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { expect, it } from "vitest";

const src = fileURLToPath(new URL("..", import.meta.url));
const files = (readdirSync(src, { recursive: true }) as string[]).filter((file) => /\.(css|tsx?)$/.test(file) && !/\.test\./.test(file));
const text = files.map((file) => [file, readFileSync(join(src, file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "")] as const);

/* A name nobody sets draws nothing at all: no colour, no edge, no error. */
it("sets every name the styles read, unless they say what to use without it", () => {
  const all = text.map(([, body]) => body).join("\n");
  const set = new Set([...all.matchAll(/(--[\w-]+)["'`]?\]?\s*:/g), ...all.matchAll(/["'`](--[\w-]+)["'`]/g)].map((match) => match[1]!));
  const missing = text.filter(([file]) => file.endsWith(".css"))
    .flatMap(([file, body]) => [...body.matchAll(/var\((--[\w-]+)\s*\)/g)].filter((match) => !set.has(match[1]!)).map((match) => `${file} ${match[1]}`));
  expect([...new Set(missing)]).toEqual([]);
});

/* The work schedule form is drawn in the shared package, so its names look unused from here. */
it("styles every part of the shared work schedule form", () => {
  const form = readFileSync(join(src, "../../../packages/work-os-shared/src/ui/WorkArrangementFields.tsx"), "utf8");
  const css = readFileSync(join(src, "styles/folio-settings.css"), "utf8");
  const names = new Set([...form.matchAll(/className="([\w-]+)"/g)].map((match) => match[1]!));
  names.delete("work-arrangement-input"); // The profile form brings its own time field.
  expect(names.size).toBeGreaterThan(3);
  expect([...names].filter((name) => !new RegExp(`\\.${name}[^{}]*\\{[^{}]*display:`).test(css))).toEqual([]);
});

/* The welcomes are laid over the app, outside every page that sets names of its own. */
it("sets every name the welcomes read in the welcomes", () => {
  const own = text.filter(([file]) => file.startsWith("welcome/"));
  const set = own.map(([, body]) => body).join("\n");
  const read = own.flatMap(([, body]) => [...body.matchAll(/var\((--[\w-]+)\s*\)/g)].map((match) => match[1]!)).filter((name) => !name.startsWith("--ui-"));
  expect([...new Set(read)].filter((name) => !new RegExp(`${name}["'\`]?\\]?\\s*[:,\\]]`).test(set))).toEqual([]);
});
