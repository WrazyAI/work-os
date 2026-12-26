import type { TaskRecordView } from "./admin/TaskRecordView";
import type { AdminSection, AdminSectionFocus } from "./admin/types";
import { WORKSPACE_MODE_KEY } from "./app/constants";
import type { TaskView, View } from "./app/types";
import { FEATURES } from "./features";

/**
 * What the app returns to. A refresh keeps the mode and page on screen; a
 * launch opens the last chosen mode on its home, My Day or Overview.
 *
 * Every value is a best-effort view preference: the account's role, setup and
 * administration context still decide what may open (see `bootSurface`).
 * Records, people, dates and drafts are never stored.
 */
export type WorkspaceMode = "employee" | "admin";

export interface LastPosition {
  view: View;
  taskView: TaskView;
  taskRecordView: TaskRecordView;
  adminSection: AdminSection;
  adminFocus: AdminSectionFocus;
}

const LAST_POSITION_KEY = "work-os.last-position";

const VIEWS: readonly View[] = ["day", "tasks", "review", "insights", "evidence", "settings"];
const TASK_VIEWS: readonly TaskView[] = ["today", "unfinished", "overdue", "completed", "all"];
const ADMIN_SECTIONS: readonly AdminSection[] = ["overview", "people", "tasks", "review", "payroll", "insights", "evidence", "settings"];

function read(store: () => Storage, key: string): string | null {
  try { return store().getItem(key); } catch { return null; }
}
function write(store: () => Storage, key: string, value: string) {
  try { store().setItem(key, value); } catch { /* best effort */ }
}
const device = () => window.localStorage;
/** Survives a refresh of this window and ends when the app quits. */
const sitting = () => window.sessionStorage;

/** The mode to open in: the one on screen before a refresh, otherwise the one
 * last chosen on this device, otherwise null. */
export function readWorkspaceMode(): WorkspaceMode | null {
  const value = read(sitting, WORKSPACE_MODE_KEY);
  return value === "admin" || value === "employee" ? value : readChosenMode();
}

/** The mode the person last picked themselves, whatever is on screen now. */
export function readChosenMode(): WorkspaceMode | null {
  const value = read(device, WORKSPACE_MODE_KEY);
  return value === "admin" || value === "employee" ? value : null;
}

/** Any mode change, including a reminder that opens the other workspace. Only
 * a refresh returns to it. */
export function rememberWorkspaceOnScreen(mode: WorkspaceMode) {
  write(sitting, WORKSPACE_MODE_KEY, mode);
}

/** A mode the person picked themselves. Later launches open in it. */
export function rememberWorkspaceChoice(mode: WorkspaceMode) {
  rememberWorkspaceOnScreen(mode);
  write(device, WORKSPACE_MODE_KEY, mode);
}

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === "object" ? value as Record<string, unknown> : {};
}
function known<T extends string>(values: readonly T[], value: unknown, fallback: T): T {
  return values.find((candidate) => candidate === value) ?? fallback;
}

/** The tab a page was on, without the person or record it was opened for. */
function adminTab(section: AdminSection, value: unknown): AdminSectionFocus {
  const focus = asRecord(value);
  if (section === "people" && focus.peopleView === "concerns") return { peopleView: "concerns" };
  if (section === "tasks" && focus.taskRecordView === "recaps") return { taskRecordView: "recaps" };
  if (section === "settings" && typeof focus.settingsPage === "string") return { settingsPage: focus.settingsPage };
  return {};
}

function stored(): Record<string, unknown> {
  try { return asRecord(JSON.parse(read(sitting, LAST_POSITION_KEY) ?? "null")); } catch { return {}; }
}

export function readLastPosition(): LastPosition {
  const saved = stored();
  const employee = asRecord(saved.employee);
  const admin = asRecord(saved.admin);
  const view = known(VIEWS, employee.view, "day");
  const adminSection = known(ADMIN_SECTIONS, admin.section, "overview");
  return {
    view: view === "evidence" && !FEATURES.evidence ? "day" : view,
    taskView: known(TASK_VIEWS, employee.taskView, "today"),
    taskRecordView: employee.taskRecordView === "recaps" ? "recaps" : "tasks",
    adminSection,
    adminFocus: adminTab(adminSection, admin.focus),
  };
}

export function rememberEmployeePage(view: View, taskView: TaskView, taskRecordView: TaskRecordView) {
  write(sitting, LAST_POSITION_KEY, JSON.stringify({ ...stored(), employee: { view, taskView, taskRecordView } }));
}

export function rememberAdminPage(section: AdminSection, focus: AdminSectionFocus) {
  write(sitting, LAST_POSITION_KEY, JSON.stringify({ ...stored(), admin: { section, focus: adminTab(section, focus) } }));
}

/** The next load starts on home: after signing out, and after a crash, so
 * reloading never returns to a page that cannot open. */
export function forgetLastPosition() {
  try { sitting().removeItem(LAST_POSITION_KEY); } catch { /* best effort */ }
}
