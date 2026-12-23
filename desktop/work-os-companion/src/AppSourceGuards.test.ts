import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const app = readFileSync(resolve(root, "src/App.tsx"), "utf8").replace(/\r\n/g, "\n");

describe("App memory payload resilience", () => {
  it("treats a memory response without a facts array as empty", () => {
    expect(app).toContain("memoryQuery.data?.facts?.filter");
    expect(app).toContain("memoryQuery.data?.facts?.find");
    expect(app).not.toContain("memoryQuery.data?.facts.filter");
  });
});

describe("Profile settings navigation fence", () => {
  it("reports the page draft and routes settings navigation through the fence", () => {
    expect(app).toContain("onDirtyChange={setProfileDirty}");
    expect(app).toContain("leaveRequestToken={profileLeaveRequest?.token ?? 0}");
    expect(app).toContain("onSelect={selectSettingsPage}");
    expect(app).toContain("onBack={() => requestProfileLeave(() => setView(lastNonSettingsView.current))}");
    expect(app).toContain("requestNavigation={requestProfileLeave}");
    // The question closes the notification center first, so Escape answers it.
    const guard = app.slice(app.indexOf("const requestProfileLeave"), app.indexOf("const resolveProfileLeave"));
    expect(guard.indexOf("setNotificationsOpen(false)")).toBeGreaterThan(-1);
    expect(guard.indexOf("setNotificationsOpen(false)")).toBeLessThan(guard.indexOf("setProfileLeaveRequest("));
  });
});

describe("Tasks date ownership", () => {
  it("follows the live workday instead of a cached snapshot or a rollover", () => {
    // The cached day snapshot may describe yesterday. Letting it choose the
    // Tasks date silently hides the view tabs and Add action in history mode.
    expect(app).not.toContain("setPlanHistoryDate(snapshot.shiftDate)");
    expect(app).toContain("setPlanHistoryDate((current) => resolveTaskHistoryDate(current, nextDay.shiftDate, taskDatePinnedRef.current));");
    expect(app).toContain("taskDatePinnedRef.current = !!date && date !== (visibleDay?.shiftDate ?? \"\");");
  });
});

describe("Saved workspace mode", () => {
  it("is written only by the person's own switch, never by a reminder", () => {
    const commit = app.slice(app.indexOf("commit: (next) => {"), app.indexOf("retryContext: async () => {"));
    expect(commit).toContain("rememberWorkspaceOnScreen(next)");
    expect(commit).not.toContain("rememberWorkspaceChoice");

    const handoffs = app.slice(app.indexOf("const openRecapInEmployeeView"), app.indexOf("// Read only on demand (the Tasks refresh)"));
    expect(handoffs.match(/setWorkspaceMode\("employee"\)/g)).toHaveLength(3);
    expect(handoffs).not.toContain("chooseWorkspaceMode");
  });

  it("is written by every switch control", () => {
    expect(app).toContain("onSwitch={(next) => requestProfileLeave(() => { void chooseWorkspaceMode(next); })}");
    expect(app).toContain('switchToEmployeeAvailable ? () => chooseWorkspaceMode("employee")');
    expect(app).toContain('label: "Switch to my workspace", onSelect: () => requestProfileLeave(() => { void chooseWorkspaceMode("employee"); })');
    expect(app).toContain('label: "Switch to Administration", onSelect: () => requestProfileLeave(() => { void chooseWorkspaceMode("admin"); })');
    expect(app.match(/requestProfileLeave\(\(\) => chooseWorkspaceMode\("admin"\)\)/g)).toHaveLength(2);
  });

  it("signing out forgets the last page", () => {
    const logout = app.slice(app.indexOf("async function logout()"), app.indexOf("async function resetOnboarding()"));
    expect(logout).toContain("forgetLastPosition()");
  });
});
