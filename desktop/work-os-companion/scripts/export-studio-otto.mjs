/** Run after npm ci: node scripts/export-studio-otto.mjs
 * Generate bundled static art from the SAME component used by the app.
 * The temporary CommonJS directory lives here so the installed React resolves.
 */
import { mkdtempSync, readFileSync, writeFileSync, rmSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import ts from "typescript";
import React from "react";
import { renderToStaticMarkup } from "react-dom/server";

const root = fileURLToPath(new URL("../", import.meta.url));
const temp = mkdtempSync(join(root, ".studio-export-"));
// Static SVGs have no timers, CSS animations, filters, or font dependencies. The arm angles are the resting pose targets.
const css = '.studio-otto{display:block;width:100%;height:100%}.studio-face{fill:none;stroke:var(--studio-phosphor);stroke-width:5.6;stroke-linecap:round;stroke-linejoin:round}.studio-eye{stroke-width:10}.studio-upper,.studio-fore{transform-box:view-box}.studio-arm-left .studio-upper{transform-origin:55px 121px;transform:rotate(30deg)}.studio-arm-left .studio-fore{transform-origin:55px 133px;transform:rotate(-14deg)}.studio-arm-right .studio-upper{transform-origin:105px 121px;transform:rotate(-30deg)}.studio-arm-right .studio-fore{transform-origin:105px 133px;transform:rotate(14deg)}.studio-admin-accessory{display:none}';
try {
  writeFileSync(join(temp, "package.json"), '{"type":"commonjs"}');
  for (const [name, ext] of [["studioOttoPalette", "ts"], ["StudioOtto", "tsx"]]) {
    const source = readFileSync(join(root, "src", `${name}.${ext}`), "utf8").replace('import "./studio-otto.css";', "");
    const { outputText } = ts.transpileModule(source, { compilerOptions: {
      module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.ReactJSX, target: ts.ScriptTarget.ES2020,
    }});
    writeFileSync(join(temp, `${name}.js`), outputText);
  }
  const require = createRequire(import.meta.url);
  const { StudioOtto } = require(join(temp, "StudioOtto.js"));
  for (const crop of ["full", "head"]) {
    const rendered = renderToStaticMarkup(React.createElement(StudioOtto, { pose: "idle", crop }));
    const svg = rendered.replace("<svg ", '<svg data-static="true" ').replace(/(<svg[^>]*>)/, `$1<style>${css}</style>`);
    writeFileSync(join(root, "public", crop === "head" ? "studio-otto-mark.svg" : "studio-otto.svg"), `${svg}\n`);
  }
  console.log("Exported Studio Otto full figure and mark.");
} finally {
  rmSync(temp, { recursive: true, force: true });
}
