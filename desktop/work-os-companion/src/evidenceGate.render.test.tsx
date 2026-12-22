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
