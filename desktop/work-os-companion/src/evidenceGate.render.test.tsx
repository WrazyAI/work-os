import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterEach, expect, it, vi } from "vitest";
import { FEATURES } from "./features";

afterEach(() => { vi.doUnmock("./features"); vi.resetModules(); });

async function rail(evidence: boolean) {
  vi.resetModules();
  vi.doMock("./features", () => ({ FEATURES: { evidence } }));
  const { default: SidebarNav } = await import("./SidebarNav");
  return renderToStaticMarkup(<SidebarNav activeView="day" onNavigate={() => {}} onNewChat={() => {}} />);
}

it("ships with the employee Evidence page behind its privacy gate", () => {
  expect(FEATURES.evidence).toBe(false);
});

it("offers Evidence in the rail only when the gate is open", async () => {
  expect(await rail(false)).not.toContain('aria-label="Evidence"');
  expect(await rail(true)).toContain('aria-label="Evidence"');
}, 20_000);

// The stylesheet loads even while the page is off, so a shared class name would
// restyle the administration workspace.
it("shares no class name with the administration surfaces", () => {
  const classes = new Set(Array.from(readFileSync(join(__dirname, "styles/evidence-postmark.css"), "utf8").replace(/\/\*[\s\S]*?\*\//g, "").matchAll(/\.(evidence-[a-z-]+)/g), (match) => match[1]!));
  expect(classes.size).toBeGreaterThan(40);
  const admin = readdirSync(join(__dirname, "admin")).filter((name) => /\.(css|tsx)$/.test(name)).map((name) => readFileSync(join(__dirname, "admin", name), "utf8")).join("\n");
  expect([...classes].filter((name) => new RegExp(`(?<![\\w-])${name}(?![\\w-])`).test(admin))).toEqual([]);
});
