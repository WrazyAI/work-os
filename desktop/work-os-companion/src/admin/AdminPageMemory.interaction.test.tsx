// @vitest-environment happy-dom
import { act } from "react";
import { createRoot } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { NotificationProvider } from "../NotificationFlyouts";
import AdminWorkspace from "./AdminWorkspace";
import type { AdminSection, AdminSectionFocus, SessionResponse } from "./types";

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

function show(section: AdminSection, focus: AdminSectionFocus, onPageChange: (section: AdminSection, tab: AdminSectionFocus) => void) {
  const page = { page: null, refresh: noop };
  act(() => root.render(
    <QueryClientProvider client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}>
      <NotificationProvider>
        <AdminWorkspace session={session} section={section} focus={focus} taskPreview={page} payrollPreview={page}
          onNavigate={noop} onOpenRecaps={noop} onSignOut={noop} onPageChange={onPageChange} />
      </NotificationProvider>
    </QueryClientProvider>,
  ));
}

it("reopens Tasks & Recaps on Recaps and reports a tab the person switches", () => {
  const onPageChange = vi.fn();
  show("tasks", { taskRecordView: "recaps" }, onPageChange);
  expect(onPageChange).toHaveBeenLastCalledWith("tasks", expect.objectContaining({ taskRecordView: "recaps" }));

  const tasksTab = [...host.querySelectorAll<HTMLElement>("[data-task-record-switch] [role=tab]")]
    // The shell also draws an unfocusable copy to measure whether it fits.
    .find((tab) => tab.tabIndex !== -1 && (tab.textContent || tab.getAttribute("aria-label"))?.trim() === "Tasks")!;
  act(() => { tasksTab.click(); });
  expect(onPageChange).toHaveBeenLastCalledWith("tasks", expect.objectContaining({ taskRecordView: "tasks" }));
});

it("reports a page change", () => {
  const onPageChange = vi.fn();
  show("payroll", {}, onPageChange);
  expect(onPageChange).toHaveBeenLastCalledWith("payroll", expect.anything());
});
