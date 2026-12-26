// @vitest-environment happy-dom
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  forgetLastPosition,
  readChosenMode,
  readLastPosition,
  readWorkspaceMode,
  rememberAdminPage,
  rememberEmployeePage,
  rememberWorkspaceChoice,
  rememberWorkspaceOnScreen,
} from "./lastPosition";

/** A refresh keeps the tab's session storage; quitting the app drops it. */
const restartApp = () => sessionStorage.clear();

beforeEach(() => { localStorage.clear(); sessionStorage.clear(); });

describe("workspace mode", () => {
  it("has no answer until a mode was used on this device", () => {
    expect(readWorkspaceMode()).toBeNull();
  });

  it("reopens in the mode the person chose", () => {
    rememberWorkspaceChoice("admin");
    expect(readWorkspaceMode()).toBe("admin");
    restartApp();
    expect(readWorkspaceMode()).toBe("admin");
  });

  it("a reminder that opens an employee page never replaces a chosen admin mode", () => {
    rememberWorkspaceChoice("admin");
    rememberWorkspaceOnScreen("employee");
    // A refresh stays on what was on screen; closing returns to the choice.
    expect(readWorkspaceMode()).toBe("employee");
    expect(readChosenMode()).toBe("admin");
    restartApp();
    expect(readWorkspaceMode()).toBe("admin");
  });

  it("keeps the choice an earlier version saved", () => {
    localStorage.setItem("work-os.workspace-mode", "admin");
    expect(readWorkspaceMode()).toBe("admin");
  });

  it("ignores an unknown stored mode", () => {
    localStorage.setItem("work-os.workspace-mode", "owner");
    expect(readWorkspaceMode()).toBeNull();
  });
});

describe("last page", () => {
  const home = { view: "day", taskView: "today", taskRecordView: "tasks", adminSection: "overview", adminFocus: {} };

  it("starts on each workspace's home", () => {
    expect(readLastPosition()).toEqual(home);
  });

  it("a refresh returns to each workspace's page", () => {
    rememberEmployeePage("tasks", "overdue", "recaps");
    rememberAdminPage("payroll", {});
    expect(readLastPosition()).toEqual({ view: "tasks", taskView: "overdue", taskRecordView: "recaps", adminSection: "payroll", adminFocus: {} });
  });

  it("quitting and reopening starts on home, in the chosen mode", () => {
    rememberWorkspaceChoice("admin");
    rememberEmployeePage("tasks", "overdue", "recaps");
    rememberAdminPage("payroll", {});
    restartApp();
    expect(readLastPosition()).toEqual(home);
    expect(readWorkspaceMode()).toBe("admin");
  });

  it("restores only the tab that belongs to the administration page", () => {
    rememberAdminPage("people", { peopleView: "concerns", personId: "person-1", settingsPage: "teams", taskRecordView: "recaps" });
    expect(readLastPosition().adminFocus).toEqual({ peopleView: "concerns" });
    rememberAdminPage("tasks", { taskRecordView: "recaps", recapId: "recap-1" });
    expect(readLastPosition().adminFocus).toEqual({ taskRecordView: "recaps" });
    rememberAdminPage("settings", { settingsPage: "teams" });
    expect(readLastPosition().adminFocus).toEqual({ settingsPage: "teams" });
  });

  it("never stores which person or record was open", () => {
    rememberAdminPage("people", { personId: "person-1", personName: "Ada", concernId: "concern-1" });
    expect(JSON.stringify([{ ...localStorage }, { ...sessionStorage }])).not.toMatch(/person-1|Ada|concern-1/);
  });

  it("falls back to home for damaged, unknown or gated pages", () => {
    for (const raw of ["{", "null", "[]", '{"employee":{"view":"payroll","taskView":"later"},"admin":{"section":"billing"}}', '{"employee":{"view":"evidence"},"admin":3}']) {
      sessionStorage.setItem("work-os.last-position", raw);
      expect(readLastPosition()).toEqual(home);
    }
  });

  it("forgets the page on sign out and keeps the chosen mode", () => {
    rememberWorkspaceChoice("admin");
    rememberEmployeePage("insights", "today", "tasks");
    rememberAdminPage("review", {});
    forgetLastPosition();
    expect(readLastPosition()).toEqual(home);
    expect(readWorkspaceMode()).toBe("admin");
  });

  it("the main window forgets the page when it crashes, so a reload escapes it", () => {
    const entry = readFileSync(resolve(__dirname, "entries/appEntry.tsx"), "utf8");
    expect(entry).toContain("<ErrorBoundary onCrash={forgetLastPosition}");
  });

  it("opens on home when the device refuses storage", () => {
    const blocked = () => { throw new Error("blocked"); };
    vi.stubGlobal("window", { get localStorage() { return blocked(); }, get sessionStorage() { return blocked(); } });
    expect(() => { rememberWorkspaceChoice("admin"); rememberEmployeePage("tasks", "all", "tasks"); }).not.toThrow();
    expect(readLastPosition()).toEqual(home);
    expect(readWorkspaceMode()).toBeNull();
    vi.unstubAllGlobals();
  });
});
