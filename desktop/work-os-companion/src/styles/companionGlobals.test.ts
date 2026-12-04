import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";

const read = (name: string) => readFileSync(resolve(import.meta.dirname, name), "utf8").replace(/\r\n/g, "\n");

type Block = { kind: string; source: string; text: string };

function blocksOf(file: string): Block[] {
  return [...read(file).matchAll(/\/\* (from|tokens from) (styles\/[\w-]+\.css)[^*]*\*\/\n([\s\S]*?)(?=\n\n\/\* (?:from|tokens from) |\n?$)/g)]
    .map((match) => ({ kind: match[1], source: match[2], text: match[3].trim() }));
}

/** The floating companion mirrors a few product-wide rules from workspace
 * stylesheets it no longer loads. A `/* from <file> *\/` block must still
 * appear verbatim in that file; a `/* tokens from <file> … *\/` block's
 * declarations must each still appear there. Either way the copy cannot drift
 * from what the main window renders. */
describe("companion mirrored styles", () => {
  const files = {
    "companion-globals.css": [
      "from styles/legacy-surfaces.css",
      "from styles/legacy-surfaces.css",
      "from styles/legacy-surfaces.css",
      "from styles/legacy-surfaces.css",
      "from styles/legacy-surfaces.css",
    ],
    "companion-workspace.css": [
      "from styles/workspace-shell.css",
      "from styles/workspace-shell.css",
      "tokens from styles/dashboard.css",
      "from styles/dashboard.css",
      "from styles/dashboard.css",
      "from styles/workspace-shell.css",
    ],
  };

  for (const [file, expected] of Object.entries(files)) {
    const blocks = blocksOf(file);
    it(`${file} declares the blocks it mirrors`, () => {
      expect(blocks.map((block) => `${block.kind} ${block.source}`)).toEqual(expected);
    });
    for (const block of blocks) {
      it(`${file} ${block.kind} ${block.source}: ${block.text.split("\n")[0].slice(0, 40)}`, () => {
        const source = read(block.source.replace(/^styles\//, ""));
        if (block.kind === "from") {
          expect(source).toContain(block.text);
          return;
        }
        const declarations = block.text.match(/--[\w-]+:\s*[^;]+;/g) ?? [];
        expect(declarations.length).toBeGreaterThan(0);
        for (const declaration of declarations) expect(source).toContain(declaration);
      });
    }
  }

  it("loads the base before theme.css and the workspace overrides after it", () => {
    const aggregate = read("../entries/avatar-entry.css");
    const globals = aggregate.indexOf('@import "../styles/companion-globals.css"');
    const theme = aggregate.indexOf('@import "../theme.css"');
    const workspace = aggregate.indexOf('@import "../styles/companion-workspace.css"');
    expect(globals).toBeGreaterThan(-1);
    expect(theme).toBeGreaterThan(globals);
    expect(workspace).toBeGreaterThan(theme);
  });
});
