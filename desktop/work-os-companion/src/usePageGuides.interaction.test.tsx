// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { GuideState, GuideView } from "./guideState";
import { usePageGuides, type PageGuides } from "./usePageGuides";

vi.mock("./api", () => ({ apiRequest: vi.fn(async () => ({ guides: {}, autoOpen: true })) }));
vi.mock("./vault", () => ({ secureState: { guideState: vi.fn(async () => null), saveGuideState: vi.fn(async () => undefined) } }));

let host: HTMLDivElement;
let root: Root;
let guides: PageGuides;

function Page({ view, fixture }: { view: GuideView; fixture: GuideState }) {
  guides = usePageGuides({ enabled: true, organizationId: "org", activeView: view, blocked: false, fixture });
  return null;
}
const visit = async (view: GuideView, fixture: GuideState) => {
  await act(async () => root.render(<Page view={view} fixture={fixture} />));
  await act(async () => { await vi.advanceTimersByTimeAsync(1_000); });
};

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  vi.useFakeTimers();
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });

const fresh: GuideState = { guides: {}, autoOpen: true };

it("opens a page's guide by itself on the first visit, once", async () => {
  await visit("day", fresh);
  expect(guides.open).toBe("day");
  await act(async () => guides.closeGuide());
  await visit("admin_payroll", fresh);
  expect(guides.open).toBe("admin_payroll");
  await act(async () => guides.closeGuide());
  await visit("day", fresh);
  expect(guides.open).toBeNull();
});

it("stays closed for someone who turned automatic guides off", async () => {
  await visit("day", { guides: {}, autoOpen: false });
  expect(guides.open).toBeNull();
});

it("does not open a guide the tour has already shown", async () => {
  await visit("day", { guides: { day: "2026-12-01T00:00:00.000Z" }, autoOpen: true });
  await act(async () => guides.markSeen("tasks"));
  await visit("tasks", { guides: { day: "2026-12-01T00:00:00.000Z" }, autoOpen: true });
  expect(guides.open).toBeNull();
});
