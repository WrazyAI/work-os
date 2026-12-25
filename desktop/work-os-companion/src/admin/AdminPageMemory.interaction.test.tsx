// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { hasUnfinishedWork } from "../closeToHome";
import { NotificationProvider } from "../NotificationFlyouts";
import AdminWorkspace from "./AdminWorkspace";
import { TaskRecordViewSwitch, useTaskRecordView } from "./TaskRecordView";
import type { AdminMemory } from "./sectionMemory";
import type { AdminSection, AdminSectionFocus, SessionResponse } from "./types";

const kept = vi.hoisted(() => ({ memory: null as AdminMemory | null }));
vi.mock("./sectionMemory", async (original) => {
  const real = await original<typeof import("./sectionMemory")>();
  return { ...real, newAdminMemory: () => (kept.memory = real.newAdminMemory()) };
});

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const session: SessionResponse = { organizationId: "org-test", role: "admin", personId: "p-admin", userId: "u-admin", featureFlags: {} };
const noop = () => undefined;
const host = document.createElement("div");
let root: ReturnType<typeof createRoot>;

beforeEach(() => {
  vi.stubGlobal("matchMedia", (query: string) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
  vi.stubGlobal("fetch", () => new Promise(() => undefined));
  document.body.append(host);
  root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); vi.unstubAllGlobals(); });

function Switch() {
  const { view, setView } = useTaskRecordView();
  return <TaskRecordViewSwitch view={view} onChange={setView} />;
}

function show(section: AdminSection, focus: AdminSectionFocus, onPageChange: (section: AdminSection, tab: AdminSectionFocus) => void) {
  const page = { page: <Switch />, refresh: noop };
  act(() => root.render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NotificationProvider>
        <AdminWorkspace session={session} section={section} focus={focus} taskPreview={page}
          onNavigate={noop} onOpenRecaps={noop} onSignOut={noop} onPageChange={onPageChange} />
      </NotificationProvider>
    </QueryClientProvider>,
  ));
}

it("reopens Tasks & Recaps on Recaps and reports a tab the person switches", () => {
  const onPageChange = vi.fn();
  show("tasks", { taskRecordView: "recaps" }, onPageChange);
  expect(onPageChange).toHaveBeenLastCalledWith("tasks", expect.objectContaining({ taskRecordView: "recaps" }));

  const tasksTab = [...host.querySelectorAll<HTMLElement>("[role=tab]")].find((tab) => tab.textContent?.trim() === "Tasks")!;
  act(() => { tasksTab.click(); });
  expect(onPageChange).toHaveBeenLastCalledWith("tasks", expect.objectContaining({ taskRecordView: "tasks" }));
});

it("reports Concerns when People reopens on it without a link", () => {
  const onPageChange = vi.fn();
  show("people", { peopleView: "concerns" }, onPageChange);
  show("overview", {}, onPageChange);
  show("people", {}, onPageChange);
  expect(onPageChange).toHaveBeenLastCalledWith("people", expect.objectContaining({ peopleView: "concerns" }));
});

it("counts an unsent review note as unfinished from any page, until it is gone", () => {
  show("overview", {}, noop);
  expect(hasUnfinishedWork()).toBe(false);
  kept.memory!.notes.set("report-1:rejected", { text: " ", edited: false, version: "" });
  expect(hasUnfinishedWork()).toBe(false);
  kept.memory!.notes.set("report-1:rejected", { text: "Add Friday's calls", edited: false, version: "" });
  expect(hasUnfinishedWork()).toBe(true);
  act(() => root.render(null));
  expect(hasUnfinishedWork()).toBe(false);
});

it("reports a page change", () => {
  const onPageChange = vi.fn();
  show("payroll", {}, onPageChange);
  expect(onPageChange).toHaveBeenLastCalledWith("payroll", expect.anything());
});
