import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { expect, it } from "vitest";

const css = readFileSync(resolve(__dirname, "styles/eod-letter.css"), "utf8").replace(/\r\n/g, "\n");

it("keeps the whole EOD side panel in view beside the list, not the ticket alone", () => {
  const start = css.indexOf("@media (min-width: 801px) {\n  .eod-letter-archive-aside {");
  expect(start).toBeGreaterThan(-1);
  const block = css.slice(start, css.indexOf("\n}\n", start));
  expect(block).toMatch(/\.eod-letter-archive-aside \{\s*position: sticky;/);
  // The panel can be taller than the window, and the window frame has a title bar.
  expect(block).toMatch(/max-height: calc\(100vh - var\(--app-frame-top, 0px\) - 28px\);/);
  expect(block).toContain("overflow-y: auto;");
  // A ticket that also stuck would cover Earlier days when the panel scrolls.
  expect(block).toMatch(/\.eod-letter-archive-aside \.eod-letter-ticket \{\s*position: static;/);
});
