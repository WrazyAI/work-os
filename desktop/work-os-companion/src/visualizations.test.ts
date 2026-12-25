import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

import { readMainAppSource } from "./app/readMainAppSource";
import { readBaseStyles, readDashboardStyles, readWorkspaceStyles } from "./styles/readStyles";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const readText = (path: string) => readFileSync(path, "utf8").replace(/\r\n/g, "\n");
const app = readMainAppSource();
const eodReviewView = readText(resolve(root, "src/app/views/EodReviewView.tsx"));
const submitReceipt = readText(resolve(root, "src/EodSubmitReceipt.tsx"));
const insightsView = readText(resolve(root, "src/InsightsView.tsx"));
const sidebar = readText(resolve(root, "src/SidebarNav.tsx"));
const sidebarStyles = readText(resolve(root, "src/sidebar.css"));
const settingsSections = readText(resolve(root, "src/settingsSections.tsx"));
const settingsWorkspaceStyles = readText(resolve(root, "src/settings-workspace.css"));
const avatarApp = readText(resolve(root, "src/AvatarApp.tsx"));
const avatarStyles = readText(resolve(root, "src/avatar.css"));
const chatPreview = readText(resolve(root, "src/ChatPreview.tsx"));
const taskSurfaces = readText(resolve(root, "src/taskSurfaces.tsx"));
const styles = readBaseStyles();
const workspaceStyles = readWorkspaceStyles();
const dashboardStyles = readDashboardStyles();
const dashboardSurface = readText(resolve(root, "src/DashboardSurface.tsx"));
const insightChartStyles = readText(resolve(root, "src/insight-charts.css"));
const insightCharts = readText(resolve(root, "src/InsightCharts.tsx"));
const insightDashboardStyles = readText(resolve(root, "src/insight-dashboard.css"));
const insightPressStyles = readText(resolve(root, "src/insight-press.css"));
const adminWorkspace = readText(resolve(root, "src/admin/AdminWorkspace.tsx"));
const adminData = readText(resolve(root, "src/admin/data.ts"));
const adminShellSource = readText(resolve(root, "src/adminShell.ts"));
const adminOttoChat = readText(resolve(root, "src/adminOtto/AdminOttoChat.tsx"));
const queryClientSource = readText(resolve(root, "src/queryClient.ts"));
const insightMath = readText(resolve(root, "src/insights.ts"));
const planningSession = readText(resolve(root, "src/PlanningSession.tsx"));
const planningStyles = readText(resolve(root, "src/styles/paper-planning.css"));
const planningSave = readText(resolve(root, "src/planningSave.ts"));
const modalScrollLock = readText(resolve(root, "src/modalScrollLock.ts"));
const memoryPanel = readText(resolve(root, "src/MemorySettings.tsx"));
const profileSettings = readText(resolve(root, "src/ProfileSettings.tsx"));
const personalSettings = readText(resolve(root, "src/PersonalSettings.tsx"));
const memoryStyles = workspaceStyles;
const listShift = readText(resolve(root, "src/listShift.ts"));
const appMenuBar = readText(resolve(root, "src/AppMenuBar.tsx"));
const windowChrome = readText(resolve(root, "src/windowChrome.ts"));
const windowChromeStyles = readText(resolve(root, "src/window-chrome.css"));
const mainEntry = readText(resolve(root, "src/main.tsx"));
const appEntry = readText(resolve(root, "src/entries/appEntry.tsx"));
const avatarEntryStyles = readText(resolve(root, "src/entries/avatar-entry.css"));
const tauriLib = readText(resolve(root, "src-tauri/src/lib.rs"));
const defaultCapability = readText(resolve(root, "src-tauri/capabilities/default.json"));
const appCommands = readText(resolve(root, "src-tauri/permissions/allow-app-commands.toml"));
const tauriConfig = readText(resolve(root, "src-tauri/tauri.conf.json"));
const themeStyles = readText(resolve(root, "src/theme.css"));
const themePrompt = readText(resolve(root, "src/ThemePrompt.tsx"));
const appearanceSettings = readText(resolve(root, "src/AppearanceSettings.tsx"));
const vaultSource = readText(resolve(root, "src/vault.ts"));

describe("operational visualizations", () => {
  it("keeps schedule, activity, and outcomes visibly separate", () => {
    expect(app).toContain("Worktivity owns clock actions; the Windows Companion waits for provider confirmation.");
    expect(app).toContain("Worktivity attendance");
    expect(workspaceStyles).toContain(".pulse-provider-popover.active");
    expect(insightsView).toContain("Observed session time and plan completion · weekdays only, separate scales");
    expect(insightChartStyles).toContain("Every series keeps its own scale");
    expect(app).toContain("Observed active time");
    expect(app).toContain("Clocked in");
    expect(app).toContain("Clocked out");
    expect(app).toContain("Last activity");
    expect(app).toContain("Not observed");
    expect(app).toContain('pulse.schedulePhase === "upcoming" ? "Next shift"');
    expect(app).toContain('pulse.schedulePhase === "upcoming" ? "Starts in"');
    expect(workspaceStyles).toContain(".pulse-provider-popover .pulse-provider-facts");
    expect(app).toContain('aria-label="Shift pulse options"');
    expect(app).toContain('role="menuitem"');
    expect(app).not.toContain('className="pulse-stats"');
  });

  it("uses unmistakable task-state semantics", () => {
    expect(styles).toMatch(/\.task-state\.open \{[^}]*var\(--inset\)/);
    expect(styles).toMatch(/\.task-state\.complete[\s\S]*var\(--tool-success-soft\)/);
    expect(styles).toMatch(/\.task-state\.overdue[\s\S]*var\(--danger-soft\)/);
    expect(styles).toMatch(/\.task-state\.sync-issue[\s\S]*var\(--warning-soft\)/);
    expect(app).toContain('className={`task-state ${displayState}`}');
    expect(app).toContain("taskStatusLabel(displayState)");
  });

  it("keeps the EOD Review page on the EOD flow without a proposal queue", () => {
    expect(app).not.toContain("Human in the loop");
    expect(app).not.toContain("ReviewWorkspace");
    expect(app).not.toContain("Reviews pending");
    expect(styles).not.toContain(".review-flow");
    expect(styles).not.toContain(".proposal-card");
  });

  it("retains reduced-motion support for chart transitions", () => {
    expect(styles).toContain("prefers-reduced-motion");
  });

  it("keeps the application hierarchy and sidebar footer intentional", () => {
    expect(sidebar).toContain("nav-group nav-core");
    expect(sidebar).toContain("nav-group nav-context");
    expect(sidebar).toContain("nav-group nav-settings");
    expect(sidebar).toContain("initiallyCollapsed = true");
    expect(sidebar).toContain('data-sidebar-collapsed={collapsed ? "true" : "false"}');
    expect(sidebarStyles).toContain("--sidebar-collapsed-width: 68px");
    expect(sidebarStyles).toContain("--sidebar-expanded-width: 222px");
    expect(sidebarStyles).toContain(":has(> .sidebar-nav[data-sidebar-collapsed=\"false\"])");
    expect(app).toContain("TaskDateNavigator");
    expect(styles).toContain("Settings and shift state form one full-width footer cluster");
    expect(styles).toContain("--ease-product");
    expect(styles).toContain("animation: pageEnter");
  });

  it("keeps the sidebar focused on navigation instead of an empty chat rail", () => {
    expect(sidebar).toContain('className="sidebar-nav"');
    expect(sidebar).not.toContain('className="rail sidebar-nav"');
    expect(sidebar).not.toContain("sidebar-chats");
    expect(sidebar).not.toContain("Search chats");
    expect(sidebar).not.toContain("No recent chats");
    expect(sidebarStyles).not.toContain(".rail.sidebar-nav");
    expect(sidebarStyles).toContain('.sidebar-nav[data-sidebar-collapsed="false"]');
    expect(sidebarStyles).toContain(".sidebar-row {\n  min-width: 0;");
    expect(sidebarStyles).toContain(".sidebar-footer");
  });

  it("draws compact rail labels outside the rail, above stage cards", () => {
    // The rail scrolls in a short window, so a label inside it would be
    // clipped. RailTooltip portals one label to the body for hover and focus
    // (SidebarNav.interaction.test.tsx runs it).
    const railTooltip = readText(resolve(root, "src/RailTooltip.tsx"));
    expect(railTooltip).toContain("createPortal(");
    expect(railTooltip).toContain("document.body");
    expect(sidebar).toContain("useRailTooltip(compactRail && !menuAnchor)");
    expect(sidebarStyles).not.toMatch(/content:\s*attr\(/);
    const railLayer = Number(sidebarStyles.match(/\.sidebar-nav \{[^}]*z-index: (\d+)/)?.[1]);
    const labelLayer = Number(sidebarStyles.match(/\.rail-tooltip \{[^}]*z-index: (\d+)/)?.[1]);
    expect(railLayer).toBe(100);
    expect(labelLayer).toBeGreaterThan(railLayer);
  });

  it("uses the logo and non-navigation surface as the collapsed expand affordance", () => {
    expect(sidebar).toContain("data-sidebar-nav-option");
    expect(sidebar).toContain("data-sidebar-surface-hover");
    expect(sidebar).toContain("if (collapsed && !compactNav) {");
    expect(sidebar).toContain("setCollapsedState(false);");
    expect(sidebar).toContain('aria-label={collapsed && !compactNav ? "Expand sidebar" : "Work OS workspace menu"}');
    expect(sidebar).not.toContain("<PanelLeftOpen size={18}");
    expect(sidebarStyles).toContain(".sidebar-workspace-expand-icon");
    expect(sidebarStyles).toContain('[data-sidebar-surface-hover="true"]');
    expect(sidebarStyles).toMatch(/\.sidebar-nav \{[^}]*cursor: ew-resize;/);
    expect(sidebarStyles).toMatch(/\.sidebar-row-count,\n\.sidebar-nav \.sidebar-concern-badge \{[^}]*border-radius: 999px;/);
    expect(sidebarStyles).toContain("width: 29px;");
  });

  it("hides the temporary evidence and shift-status surfaces", () => {
    // The employee rail keeps Evidence hidden until that surface is ready for
    // daily use; the administration rail owns it as a review surface (§16).
    const employeeDestinations = sidebar.slice(sidebar.indexOf("const DESTINATIONS"), sidebar.indexOf("const ADMIN_DESTINATIONS"));
    expect(employeeDestinations).not.toContain('label: "Evidence"');
    expect(employeeDestinations).not.toContain('label: "Overview"');
    expect(sidebar).not.toContain("evidenceEnabled");
    expect(sidebar).not.toContain("sidebar-status");
    expect(sidebarStyles).not.toContain(".sidebar-status");
    expect(app).not.toContain("evidenceEnabled={FEATURES.evidence}");
    expect(app).not.toContain("sidebarStatus");
    expect(sidebarStyles).toMatch(/\.sidebar-footer \{[^}]*flex: none;[^}]*margin-top: auto;/);
  });

  it("keeps profile settings reachable, calm, and consistent with the main Settings surface", () => {
    expect(app).toContain('title="Open profile settings"');
    expect(app).toContain('setProfileOpen(true)');
    expect(app).toContain('mode="modal"');
    expect(app).toContain('mode="page"');
    expect(app).toContain('<span>Workspace settings</span>');
    expect(app).toContain('Identity, schedule, privacy, notifications, and work context.');
    expect(settingsSections).toContain('Open profile settings');
    expect(profileSettings).toContain('title="Identity"');
    expect(profileSettings).toContain('title="Region &amp; time"');
    expect(profileSettings).toContain('title="Workday"');
    expect(profileSettings).toContain('title="Privacy"');
    expect(profileSettings).toContain('title="Work profile"');
    expect(profileSettings).toContain('className="profile-section-content"');
    expect(profileSettings).toContain('className="profile-photo-actions"');
    expect(profileSettings).toContain("Display name");
    expect(profileSettings).toContain("Account email");
    expect(profileSettings).toContain("Sensitive app or domain exclusions");
    expect(profileSettings).toContain("Screenshot analysis consent");
    expect(profileSettings).toContain("Changes sync when you save.");
    expect(profileSettings).not.toContain('eyebrow="Profile"');
    expect(app).toContain("new FormData()");
    expect(styles).toContain(".task-modal.profile-modal");
    expect(styles).toContain(".task-modal-backdrop.profile-backdrop");
    expect(styles).toContain(".profile-section-content");
    expect(styles).toMatch(/\.profile-editor-section \{[\s\S]*?grid-template-columns: minmax\(132px, 164px\) minmax\(0, 1fr\);/);
    expect(styles).toMatch(/\.profile-schedule \{[\s\S]*?border: 0;[\s\S]*?background: transparent;/);
    expect(styles).toContain(".profile-modal .profile-editor-body::-webkit-scrollbar");
    expect(styles).toContain(".profile-editor-modal > .profile-editor-actions .primary");
    expect(app).toContain("!!clockOutConfirmation");
    expect(app).toContain('aria-describedby="profile-settings-description"');
  });

  it("keeps agenda planning available independently of attendance", () => {
    expect(app).toContain("Scheduled today");
    expect(app).toContain("Due from yesterday");
    expect(app).toContain('type ComposerMode = "progress" | "agenda"');
    expect(app).toContain('mode={sessionActive && view === "day" ? "progress" : "agenda"}');
    expect(app).toContain('performWorktivityControl("clock_in", sent, id)');
    expect(app).toContain('performWorktivityControl("clock_out"');
    expect(app).toContain("retryWorktivityConfirmation");
    expect(app).not.toContain('sendOrQueue("/api/work-os/me/workday", "POST"');
    expect(app).toContain("Add a task — planning doesn't clock you in…");
    expect(app).toContain("Added from the Work OS daily composer.");
    expect(app).toContain("Share an update or add a task…");
    // The composer row carries only the add menu, the field, and the
    // send/record control; the day's goal stays in the Focus tab.
    expect(app).not.toContain("focus-dock-button");
    for (const label of ["Progress", "Completed work", "Blocker", "Priority change", "New task"]) expect(app).toContain(label);
    expect(app).toContain("mascot-hero");
    // The EOD confirmation keeps the page and plays the checked animation.
    expect(eodReviewView).toContain("EodSubmitReceipt");
    expect(submitReceipt).toContain("CheckedMoment");
    expect(submitReceipt).toContain("All EODs");
    expect(app).not.toContain("mascot-celebrate");
    expect(app).not.toContain("CompanionPet");
    expect(workspaceStyles).toContain(".kpi-strip");
    expect(workspaceStyles).toContain(".kpi-card em.kpi-attention");
    expect(workspaceStyles).toContain(".agenda-dock .progress-input-shell");
  });

  it("keeps the floating companion inside its 400 by 620 window", () => {
    expect(avatarApp).toContain("const AVATAR_EXPANDED = { width: 400, height: 620 };");
    // The whole panel header drags the window; controls keep their clicks.
    expect(avatarApp).toContain("isHeaderDragStart");
    expect(avatarApp).toContain("startDragging");
    expect(chatPreview).toContain('style={{ width: "min(400px, 100%)", height: 620 }}');
  });

  it("keeps the floating approval card on the shared compact footer", () => {
    // The floating chat must not force full-width approval actions, flex the
    // decisions apart, or hide the step arrows: each wrapped the footer onto a
    // second row and broke parity with the in-app sheet's compact card.
    expect(avatarStyles).not.toMatch(/\.avatar-chat \.approval-actions[^{]*\{[^}]*width:\s*100%/);
    expect(avatarStyles).not.toMatch(/\.avatar-chat \.approval-actions button[^{]*\{[^}]*flex:\s*1/);
    expect(avatarStyles).not.toMatch(/\.avatar-chat \.approval-step-nav[^{]*\{[^}]*display:\s*none/);
  });

  it("pins task row columns so the status pill aligns across every row shape", () => {
    expect(app).toContain("function KpiStrip");
    expect(app).toContain("kpiStrip={<KpiStrip");
    expect(app).toContain("kpiStrip?: ReactNode");
    expect(workspaceStyles).toContain(".task-records .workspace-task > .task-state { grid-column: 5;");
    expect(workspaceStyles).toContain(".task-records .workspace-task > .task-due { grid-column: 4;");
    expect(workspaceStyles).toContain(".task-records .workspace-task > .workspace-task-menu { grid-column: 6;");
    expect(styles).toContain("grid-template-columns: 24px minmax(0, 1fr) 56px max-content auto 30px !important");
  });

  it("spins the clicked checkbox and drops the row without freezing the list", () => {
    expect(app).toContain("completingTaskIds");
    expect(app).toContain("leavingTaskIds");
    expect(app).toContain('className={`task-check${flight === "completing" ? " is-completing" : ""}`}');
    expect(app).toContain('aria-busy={flight === "completing"}');
    // The old global freeze: no checkbox may gate on the shared busy flag.
    expect(app).not.toContain("disabled={busy || pendingStatus !== null}");
    expect(app).not.toContain("disabled={busy || historical || pendingStatus !== null}");
    expect(workspaceStyles).toContain(".task-check.is-completing");
    expect(workspaceStyles).toContain("task-row-leave");
    expect(workspaceStyles).toContain("@media (prefers-reduced-motion: reduce)");
  });

  it("keeps My day open-only, urgency-grouped, and states one honest count", () => {
    expect(app).toContain("My day is open work only");
    expect(app).toContain("const openToday = tasks.filter((task) => task.completed !== true);");
    expect(app).toContain("Today <em>{openToday.length}</em>");
    // My day is assembled on the client, so its chip and the list it opens all
    // derive from dayTaskGroups over the same day list.
    expect(app).toContain("dayTaskGroups(myDayTasks, currentDate, taskSort)");
    expect(app).toContain("dayTaskGroups(displayedTasks, currentDate, taskSort)");
    // One flat list in group order. The urgency groups lead the sequence and
    // print no header row: §6.2 keeps status section headers out of the list,
    // because one stacked under the column row reads as a second header.
    expect(app).toContain("dayGroupsForDisplay.flatMap((group) => group.tasks).map(renderTaskRow)");
    expect(app).not.toContain('className="task-record-section"');
    expect(dashboardStyles).not.toContain(".task-record-section");
    expect(styles).not.toContain(".task-record-section");
    expect(app).toContain("historyOrder === \"server\" && serverBackedRows");
    // Rows fold their due/status line at narrow widths instead of losing it.
    expect(app).toContain("task-meta-project");
    expect(app).toContain("task-meta-due");
    expect(dashboardStyles).toContain(".task-record.workspace-task .task-row-narrow { display: none;");
    expect(dashboardStyles).toMatch(/@media \(max-width: 780px\) \{[\s\S]*?\.task-record\.workspace-task \.task-row-narrow \{ display: flex; \}/);
    // The row's status pill takes §6.2's semantic vocabulary straight from
    // styles.css — open, complete, overdue, sync issue — and this layer only
    // places it; open is no longer restated as a separate monochrome chip.
    expect(styles).toContain(".task-state.open {");
    expect(styles).toContain(".task-state.overdue {");
    expect(dashboardStyles).not.toContain(".task-record.workspace-task .task-state.open");
    expect(dashboardStyles).not.toContain("@media (min-width: 721px) and (max-width: 780px)");
    expect(app).not.toContain('taskView === "today" && !historical && pageCounts ? pageCounts.open');    expect(app).toContain("My day is open work only");
  });

  it("draws one animated SVG progress ring everywhere instead of conic rings and tick meters", () => {
    expect(app).not.toContain("conic-gradient(var(--signal) var(--progress)");
    expect(styles).not.toContain(".completion-ring");
    expect(styles).not.toContain(".progress-ticks");
    expect(workspaceStyles).not.toContain(".completion-ring");
    expect(workspaceStyles).not.toContain(".progress-ticks");
    expect(workspaceStyles).toContain(".progress-ring-fill");
    expect(workspaceStyles).toContain("transition: stroke-dashoffset");
  });

  it("measures list shifts from layout positions and plays them once per membership change", () => {
    // A transform-inclusive rectangle re-records the from-keyframe position at
    // animation time 0, which made every later render replay the shift.
    expect(listShift).toContain("element.offsetTop");
    expect(listShift).toContain("element.offsetLeft");
    expect(listShift).not.toContain(".getBoundingClientRect(");
    // Only a real membership change animates; unrelated renders never restart it.
    expect(listShift).toContain("signature.current !== keys");
    expect(listShift).toContain("cancelListShift");
    expect(listShift).toContain('classList.contains("is-leaving")');
  });

  it("swaps an optimistic task into its slot instead of dropping and re-adding the row", () => {
    expect(app).toContain("replaceTaskInCaches");
    expect(app).toContain("insertPendingTaskIntoCaches");
    expect(app).not.toContain("unstable_batchedUpdates");
    expect(app).not.toContain("flushSync");
  });

  it("animates the composer closed and refreshes the open lists after an add", () => {
    expect(app).toContain("function closeTaskComposer");
    expect(app).toContain("closing={taskComposerClosing}");
    expect(styles).toContain(".task-modal-backdrop.is-closing");
    expect(app).toContain("cancelQueries({ queryKey: workOsKeys.taskHistory() })");
    expect(app).toContain("replaceTaskInCaches revalidates the active history variants.");
    expect(app).toContain("void queryClient.invalidateQueries({ queryKey: workOsKeys.taskBacklog() });");
  });

  it("keeps focus contextual and task lifecycle actions consistent", () => {
    expect(app).toContain('<TaskFocusDetails');
    expect(app).toContain('<TaskFocusDetails');
    expect(app).toContain("tasks={planTasks}");
    expect(app).toContain("focusTasks={focusDayTasks}");
    expect(dashboardStyles).toContain(".task-focus-subtasks");
    expect(dashboardStyles).toContain(".task-focus-subtask.is-planned");
    expect(dashboardStyles).toContain(".task-focus-dialog.is-closing");
    expect(dashboardStyles).toContain("task-focus-backdrop-out");
    expect(dashboardStyles).toContain("@media (min-width: 721px) and (max-width: 1080px)");
    expect(dashboardStyles).toContain(".band-window-range");
    expect(app).toContain('className={`task-list-tab ${taskView === id ? "active" : ""}`}');
    expect(app).toContain("Review unfinished work");
    expect(app).toContain("function DashboardTaskCard");
    expect(app).toContain('className={`task-check card-check');
    expect(app).toContain("onEditFocus={openPlanningSession}");
    expect(app).not.toContain('className="panel daily-goal-card"');
    expect(app).toContain("function TaskLifecycleMenu");
    expect(app).toContain("<TaskActionMenuItems");
    // The lifecycle items live in the shared action menu now, so every surface
    // (dashboard queue, workspace rows, admin rows) renders the same vocabulary.
    expect(taskSurfaces).toContain("Delete permanently");
    expect(taskSurfaces).toContain("Archive <small>reversible</small>");
    expect(workspaceStyles).toContain(".task-agenda-strip");
    expect(workspaceStyles).toContain(".dashboard-task-menu");
    expect(workspaceStyles).toContain(".goal-composer-panel .composer-goal-suggestion");
    expect(planningSession).toContain("openAnnotationCard");
    expect(planningSession).toContain("SelectionAnnotator");
    expect(planningSession).toContain("AnnotationPopover");
    expect(planningSession).toContain("rectFromElement");
    expect(planningSession).not.toContain("planning-feedback-composer");
    expect(planningSession).not.toContain("editsLocked");
    expect(workspaceStyles).toContain(".selection-annotator");
    expect(workspaceStyles).toContain(".annotation-popover");
    expect(workspaceStyles).not.toContain(".planning-feedback-composer");
    expect(app).toContain("sendPendingTask");
    expect(app).toContain("function PendingTaskControls");
    expect(app).toContain("retryPendingTask");
    expect(app).toContain("dismissPendingTask");
    expect(app).toContain("pending_status");
    expect(app).toContain("goal-retry");
    expect(planningSession).toContain("planning-loading");
    expect(planningSession).toContain("Wave");
    expect(workspaceStyles).toContain(".pending-indicator");
    expect(workspaceStyles).toContain(".pending-retry");
    expect(workspaceStyles).toContain(".goal-retry");
    expect(planningSession).toContain("Here is the day, shaped.");
    expect(planningSession).toContain('className="paper-sheet-close planning-back"');
    expect(planningSession).toContain("Review draft");
    expect(planningSession).toContain("Remove the Loom source");
    expect(planningSession).toContain('className="planning-document-line"');
    expect(planningStyles).toContain(".planning-document-line::before");
    expect(planningStyles).toContain(".planning-review:focus");
    expect(planningSession).toContain("Your daily commitments are on the record.");
    expect(planningSession).toContain("planning-confirmation-title");
    expect(planningSession).toContain("queued locally");
    expect(planningSave).toContain("Your plan was not saved.");
    expect(planningSession).toContain("planning-clarification-");
    expect(planningSession).toContain("clarificationAnswers");
    expect(app).toContain("clarification_answers");
    expect(app).toContain("confirm: active");
    expect(planningStyles).toContain(".planning-session");
  });

  it("keeps the task drawer open while a subtask completion refreshes", () => {
    expect(taskSurfaces).toContain("onToggle={() => { onSubtaskMenu(null); onMoveMenu(null); onToggleSubtask(subtask); }}");
    expect(taskSurfaces).not.toContain("onToggle={() => { onClose(); onToggleSubtask(subtask); }}");
  });

  it("keeps planning deadlines above the server model budgets", () => {
    expect(app).toContain("signal: AbortSignal.timeout(PLAN_INTERPRET_TIMEOUT_MS)");
    expect(app).toContain("signal: AbortSignal.timeout(PLAN_REFINE_TIMEOUT_MS)");
    expect(avatarApp.match(/AbortSignal\.timeout\(PLAN_INTERPRET_TIMEOUT_MS\)/g)?.length).toBe(2);
  });

  it("treats keyboard and readable secondary text as part of the polish", () => {
    expect(app).toContain("moveMenuFocus");
    expect(taskSurfaces).toContain("function moveMenuFocus");
    expect(app).toContain("useModalScrollLock(modalOpen)");
    expect(app).toContain("overlayScrollLockActive(employeeWorkspaceBranch");
    // The global overlay layer mounts from both workspace branches, so every
    // flag the lock counts has a rendered owner wherever the shell is.
    expect(app.match(/renderGlobalOverlays\(\)/g)?.length ?? 0).toBeGreaterThanOrEqual(2);
    expect(modalScrollLock).toContain('target.documentElement.classList.add("modal-open")');
    expect(modalScrollLock).toContain('target.body.classList.add("modal-open")');
    expect(styles).toContain("html.modal-open");
    expect(styles).toContain("z-index: 1100;");
    expect(styles).toContain(".notification-flyouts::-webkit-scrollbar");
    expect(styles).toContain(".notification-list");
    expect(styles).toContain("box-shadow: none;");
    expect(app).toContain('event.key === "Escape"');
    expect(app).toContain('event.key !== "Tab"');
    expect(styles).toContain("Finishing-quality accessibility and legibility floor");
    expect(styles).toContain('[role="menuitem"]):focus-visible');
    expect(insightChartStyles).toContain("Chart labels must remain readable at native Windows scaling");
  });

  it("gives Windows one custom caption bar, a clean quit, and no browser context menu", () => {
    expect(app).toContain("<AppMenuBar");
    expect(app).toContain("installContextMenuSuppression");
    expect(app).toContain("window-chrome-frame");
    expect(appEntry).toContain('import "../window-chrome.css"');
    expect(avatarEntryStyles).toContain('@import "../window-chrome.css"');
    expect(windowChrome).toContain("SIDEBAR_TOGGLE_EVENT");
    expect(sidebar).toContain("SIDEBAR_TOGGLE_EVENT");
    expect(appMenuBar).toContain("Quit Work OS");
    expect(appMenuBar).toContain('role="menuitem"');
    // macOS draws its own 12px lights; their inset keeps them centred in the bar.
    // The caption's own colour fades over the page on every route, reduced motion included.
    expect(windowChromeStyles).toMatch(/\.window-chrome-content::before \{[^}]*position: sticky;[^}]*background: linear-gradient\(to bottom, var\(--wc-bar\)/);
    expect(windowChromeStyles).toMatch(/\.window-chrome-content \.workspace \{\s*isolation: isolate;/);
    const barHeight = Number(windowChromeStyles.match(/--window-chrome-height: ([1-9]\d*)px/)?.[1]);
    const lights = JSON.parse(tauriConfig).app.windows.find((item: { label: string }) => item.label === "main").trafficLightPosition;
    expect(barHeight).toBe(40);
    expect(lights.y).toBe((barHeight - 12) / 2);
    expect(tauriLib).toContain("fn quit_app");
    expect(tauriLib).toContain("set_decorations(false)");
    expect(tauriLib).toContain("quit_app,");
    expect(defaultCapability).toContain("core:window:allow-minimize");
    expect(defaultCapability).toContain("core:window:allow-toggle-maximize");
    expect(defaultCapability).toContain("core:window:allow-close");
    expect(defaultCapability).toContain("core:window:allow-start-dragging");
    expect(appCommands).toContain('"quit_app"');
  });

  it("paints the boot theme and follows it in the floating window", () => {
    expect(mainEntry).toContain("applyBootTheme");
    expect(appEntry).toContain('import "../theme.css"');
    expect(appEntry).toContain('import "../theme-prompt.css"');
    expect(avatarEntryStyles).toContain('@import "../theme.css"');
    expect(avatarEntryStyles).toContain('@import "../theme-prompt.css"');
    expect(avatarApp).toContain("watchSystemTheme");
    expect(avatarApp).toContain("APPEARANCE_EVENT");
  });

  it("ships one soft ash material, one prompt, and one appearance group", () => {
    expect(themeStyles).toContain(':root[data-theme="dark"]');
    expect(themeStyles).toContain("--canvas: #242527");
    expect(themeStyles).toContain("--paper: #303133");
    expect(app).toContain("<ThemePrompt");
    expect(app).toContain("themePromptSeen");
    expect(app).toContain("watchSystemTheme");
    expect(app).toContain("blocked: activeOverlaysOpen || themePromptOpen || !themeSettingsLoaded");
    expect(app).toContain("const otherOverlaysOpen = activeOverlaysOpen || openPageGuide !== null");
    expect(app).toContain("if (!themePromptSaving) dismissThemePrompt()");
    expect(app).toContain("themeRequestRef.current !== request");
    expect(app).toContain("if (themePromptSaving) return");
    expect(app).toContain("if (themePromptOpen || !themePromptSeen || lateClockIn) return");
    expect(app).toContain("themeSettingsLoaded");
    expect(app).toContain("confirmedThemeRef.current = next");
    expect(app).toContain("const confirmed = confirmedThemeRef.current");
    expect(vaultSource).toContain("settings.apiBase === undefined && typeof current?.apiBase");
    expect(vaultSource).toContain("settingsWriteQueue");
    expect(vaultSource).toContain("const recovery = settingsWriteQueue.then");
    expect(app).toContain("const activeOverlaysOpen");
    expect(app).toContain("theme: confirmedThemeRef.current");
    expect(themePrompt).toContain("if (saving) return");
    expect(themePrompt).toContain("How should Work OS look?");
    expect(appearanceSettings).toContain("Appearance");
    expect(appearanceSettings).toContain('label="Theme"');
    expect(vaultSource).toContain("themePromptSeen");
    expect(vaultSource).toContain("theme: ThemePreference");
  });

  it("mirrors the menu into the macOS menu bar and names admin mode", () => {
    expect(app).toContain("<NativeAppMenu");
    expect(app).toContain('"Admin mode"');
    expect(appMenuBar).toContain("wc-traffic");
    expect(tauriLib).toContain("app_menu::sync_app_menu");
    expect(tauriLib).toContain("app_menu::handle_menu_event");
    expect(appCommands).toContain('"sync_app_menu"');
    expect(tauriConfig).toContain('"titleBarStyle": "Overlay"');
    expect(tauriConfig).toContain('"hiddenTitle": true');
  });

  it("keeps the Tasks page layout flat, single-headed, and wrap-proof", () => {
    // The shell masthead owns the page title and date; the workspace must not
    // repeat a context label, queue heading, or secondary sort surface.
    expect(app).toContain("TaskDateNavigator");
    expect(app).not.toContain('className="tasks-heading-context"');
    expect(app).not.toContain(">Task queue<");
    expect(app).not.toContain('<h1>{historical ? "Workday history" : "Tasks"}</h1>');
    expect(workspaceStyles).not.toContain(".tasks-heading-context");
    expect(workspaceStyles).not.toContain(".tasks-heading-row h1");
    expect(styles).not.toContain(".tasks-page");
    expect(styles).not.toContain(".task-view-tabs");
    expect(styles).not.toContain(".tasks-workspace .page-intro");
    // The list panel borrows the dashboard queue's header: views on the left,
    // compact search/date/Add task on the right, and the sort row below.
    expect(app).toContain('className="task-list-header"');
    expect(app).toContain('className="task-list-tabs"');
    expect(dashboardStyles).toMatch(/\.task-list-header \{[\s\S]*?display: flex;/);
    expect(dashboardStyles).toMatch(/\.task-list-header \{[\s\S]*?flex-wrap: wrap;/);
    expect(dashboardStyles).toMatch(/\.task-list-tabs \{[\s\S]*?flex-wrap: nowrap/);
    expect(dashboardStyles).toContain(".task-list-tabs { width: 100%; flex-wrap: wrap; }");
    expect(dashboardStyles).toMatch(/\.task-list-controls \{[\s\S]*?justify-content: flex-end;/);
    const finderStyles = readText(resolve(root, "src/task-finder.css"));
    expect(finderStyles).toContain(".task-list-controls .task-toolbar-icon");
    expect(finderStyles).toContain(".task-toolbar-icon.is-primary");
    expect(finderStyles).toContain(".task-finder-dialog[open]::backdrop");
    expect(finderStyles).toContain("task-finder-backdrop-out");
    expect(dashboardStyles).not.toContain(".tasks-column-sort .sort-header-action");
    // The list's column labels read as words, not shouted labels.
    expect(dashboardStyles).toMatch(/\.tasks-column-sort \.sort-header-cell button \{[^}]*text-transform: none;/);
    expect(dashboardStyles).toContain(".task-list-panel { padding: 0;");
    // The peer-view tablist delegates its index math to the tested helper.
    expect(app).toContain("taskViewTabIndex(index, event.key, chipCounts.length)");
    expect(app).toContain("requestAnimationFrame(() => taskTabRefs.current[next]?.focus())");
    // Status labels center inside their pill instead of hugging the top edge.
    expect(dashboardStyles).toContain(".task-state { display: inline-flex; align-items: center; justify-content: center;");
    expect(dashboardStyles).toMatch(/\.task-agenda-strip \{[\s\S]*?grid-template-columns: minmax\(0, 1fr\) auto auto;/);
    expect(dashboardStyles).toMatch(/\.agenda-strip-focus \{[\s\S]*?min-width: 0;/);
    // The strip states the focus, plan progress and the carry action. The counts
    // it used to restate here already lead the panel tabs.
    expect(dashboardStyles).not.toContain(".task-focus-stats");
    expect(dashboardStyles).toMatch(/grid-template-areas:[\s\S]*?"focus focus"[\s\S]*?"carry trigger"/);
    // The title keeps its own line; "On today’s plan" reads in the metadata line.
    expect(workspaceStyles).toMatch(/\.task-row-line\.primary-line \{[\s\S]*?flex-wrap: nowrap;/);
    expect(workspaceStyles).toMatch(/\.task-row-line\.primary-line > h3 \{[\s\S]*?min-width: 0;/);
    expect(workspaceStyles).not.toContain(".surfaced-tag");
    // Completion keeps the title line it belongs to; the trailing cluster
    // centres in the row. It used to pin to the top with the completion control,
    // which left a three-line row with its date, status pill and menu stranded
    // above ~60px of dead space.
    expect(workspaceStyles).toContain(".task-records .workspace-task > .task-check { grid-column: 1; align-self: start;");
    expect(workspaceStyles).toContain(".task-records .workspace-task > .task-state { grid-column: 5; justify-self: start; align-self: center;");
    expect(workspaceStyles).toContain(".task-records .workspace-task > .workspace-task-menu { grid-column: 6; justify-self: end; align-self: center;");
    expect(workspaceStyles).not.toContain("align-self: start; margin-top: 1px; }");
    // The due date centers against its status pill (both 22px boxes).
    expect(workspaceStyles).toContain(".task-records .workspace-task > .task-due { grid-column: 4; display: inline-flex; align-items: center;");
    // One frame: the panel is the card, and in-row chips match the meta line.
    expect(workspaceStyles).toMatch(/\.task-records\.evidence-list \{[\s\S]*?border: 0;/);
    expect(workspaceStyles).toContain(".task-row-line.secondary-line .task-assignee-tags > span");
    // The dock matches the content column and never traps a focused row.
    // Clearance is scroll-margin on the scroll targets, not scroll-padding on
    // the scroller: scroll-padding-bottom also drives the browser's caret-reveal
    // scroll for the pinned composer, which nudged the page on every keystroke.
    expect(workspaceStyles).toMatch(/\.stage\.has-dock :not\(\.progress-dock\):not\(\.progress-dock \*\) \{[\s\S]{0,40}?scroll-margin-bottom: 140px;/);
    expect(workspaceStyles).not.toContain("scroll-padding-bottom: 140px;");
    expect(workspaceStyles).toContain("width: min(calc(100% - 48px), 1024px);");
  });

  it("keeps the settings page calm, editorial, and control-consistent", () => {
    expect(app).toContain('className="page settings-page settings-workspace-page"');
    expect(app).toContain("<SettingsSidebar");
    expect(app).toContain("<SettingsContent");
    expect(app).not.toContain('className="settings-lead"');
    expect(app).not.toContain("Your companion, your boundaries.");
    // The groups themselves live in the shared personal-settings component,
    // rendered by both the employee page and the administration shell.
    expect(settingsSections).toContain('className="settings-group"');
    expect(settingsSections).toContain('className="settings-group danger"');
    // Five switches: start with Windows, sound feedback, automatic update
    // checks, the hold-to-talk shortcut, and automatic page guides. Each one
    // is a real registration, not a stored wish, so none of them can be a bare
    // checkbox.
    expect((settingsSections.match(/<SettingsSwitch/g) ?? []).length).toBe(5);
    expect((app.match(/<SettingsSwitch/g) ?? []).length).toBe(0);
    expect(settingsSections).toContain('label="Sound feedback"');
    expect(settingsSections).toContain('aria-label="Preview sound feedback"');
    expect(settingsSections).toContain('title="Hold-to-talk (Ctrl + M)"');
    expect(settingsSections).toContain('title="Show page guides automatically"');
    expect(settingsSections).toContain('from "./SettingsSwitch"');
    expect(readFileSync(resolve(root, "src/SettingsSwitch.tsx"), "utf8")).toContain("export function SettingsSwitch");
    const settingSource = readFileSync(resolve(root, "src/Setting.tsx"), "utf8");
    expect(settingSource).toContain('className="setting-copy"');
    expect(settingSource).toContain('className="setting-action"');
    for (const source of [app, settingsSections]) {
      expect(source).not.toContain('<input type="checkbox" checked={autoStart}');
      expect(source).not.toContain('<input type="checkbox" checked={autoCheckUpdates}');
      expect(source).not.toContain('<input type="checkbox" checked={voiceHotkeyEnabled}');
    }
    expect(settingsSections).toContain('className="status-chip"');
    expect(app).toContain("Sign out of Work OS?");
    expect(styles).toContain(".settings-page");
    expect(styles).toContain(".settings-lead");
    expect(settingsWorkspaceStyles).toContain(".settings-sidebar");
    expect(settingsWorkspaceStyles).toContain(".settings-sidebar-nav");
    expect(settingsWorkspaceStyles).toContain(".settings-content-page");
    expect(styles).toMatch(/\.settings-group \{[\s\S]*?grid-template-columns: minmax\(128px, 164px\) minmax\(0, 1fr\);/);
    expect(styles).toMatch(/\.settings-group-head h3 \{[\s\S]*?font: 750 13px\/1\.25/);
    expect(styles).toMatch(/\.settings-panel \{[\s\S]*?grid-template-columns: minmax\(0, 1fr\);/);
    expect(styles).toMatch(/\.setting \{[\s\S]*?grid-template-columns: minmax\(0, 1fr\) auto;[\s\S]*?min-height: 64px;[\s\S]*?border-top: 1px solid/);
    expect(styles).toContain(".setting:first-child { border-top: 0; }");
    expect(styles).toContain(".setting-copy");
    expect(styles).toContain(".setting-action");
    expect(styles).toContain(".setting-controls");
    const updateRowStart = settingsSections.indexOf('<Setting title="Desktop updates"');
    const controlStart = settingsSections.indexOf('className="setting-controls"', updateRowStart);
    const updateRow = settingsSections.slice(controlStart, settingsSections.indexOf("</Setting>", controlStart));
    expect(updateRow).toContain("onCheckForUpdates");
    expect(updateRow).toContain("props.onOpenWhatsNew(props.installedVersion!)");
    expect(styles).toContain(".settings-switch-track");
    expect(styles).toContain(".status-chip.attention");
    expect(styles).toContain(".settings-group.danger");
    expect(styles).not.toContain(".settings-panel .status-dot");
    const memoryIndex = settingsSections.indexOf("<MemorySummary");
    const suggestionsIndex = settingsSections.indexOf("<SuggestionReview />");
    const diagnosticsIndex = settingsSections.indexOf('aria-labelledby="settings-diagnostics-title"');
    expect(memoryIndex).toBeGreaterThan(-1);
    expect(suggestionsIndex).toBeGreaterThan(memoryIndex);
    expect(suggestionsIndex).toBeLessThan(diagnosticsIndex);
    expect(styles).toMatch(/@media \(max-width: 850px\) \{[\s\S]*?\.settings-group \{[\s\S]*?grid-template-columns: minmax\(0, 1fr\);/);
    expect(styles).toMatch(/@media \(max-width: 640px\) \{[\s\S]*?\.setting \{[\s\S]*?grid-template-columns: minmax\(0, 1fr\);/);
  });

  it("keeps memory as a settings summary band with a two-tab management modal", () => {
    // The settings surface stays a flat band; the facts live in the modal, and
    // the three classes keep their own separated sections inside its tabs.
    expect(memoryPanel).not.toContain("settings-panel");
    expect(memoryPanel).toContain('className="memory-summary"');
    expect(memoryPanel).toContain('className="memory-section review"');
    expect(memoryPanel).toContain('className="memory-section facts"');
    expect(memoryPanel).toContain('className="memory-section activity"');
    expect(memoryPanel).toContain('role="tablist"');
    expect(memoryPanel).toContain("memoryDateLabel");
    expect(memoryPanel).toContain("formatWorkOsDate");
    expect(memoryStyles).toContain(".memory-summary {");
    expect(memoryStyles).toContain(".memory-summary-view");
    expect(memoryStyles).toContain(".memory-modal-panel");
    expect(memoryStyles).toContain(".memory-tabs");
    expect(memoryStyles).toContain(".memory-cards");
    expect(memoryStyles).toContain(".memory-rows.feed");
    expect(memoryStyles).toContain(".memory-provenance");
    expect(memoryStyles).toMatch(/@media \(max-width: 1024px\) \{[\s\S]*?\.memory-cards \{[\s\S]*?grid-template-columns: minmax\(0, 1fr\);/);
  });

  it("keeps the dock Focus panel on the shared scroll region and edge fade", () => {
    const conversationStyles = readText(resolve(root, "src/chat/conversation.css"));
    expect(app).toContain('className="conversation-scroll-region"><div className="goal-composer-panel"');
    expect(conversationStyles).toContain(".conversation-scroll-region > .goal-composer-panel");
  });

  it("anchors the floating chat fade to the composer and disables scroll anchoring", () => {
    const conversationStyles = readText(resolve(root, "src/chat/conversation.css"));
    expect(conversationStyles).toMatch(/\.conversation-surface-floating\s+\.avatar-chat\s*\{[^}]*overflow-anchor:\s*none/s);
    expect(conversationStyles).toMatch(/\.conversation-surface-floating\s+\.conversation-scroll-region\s*>\s*\.avatar-chat\s*\{[^}]*mask-image:\s*none/s);
    expect(conversationStyles).toMatch(/\.conversation-surface-floating\s+\.conversation-scroll-region::after\s*\{[^}]*backdrop-filter:\s*blur/s);
  });

  it("keeps the closed Otto launcher a compact corner card at every width", () => {
    const conversationStyles = readText(resolve(root, "src/chat/conversation.css"));
    // §7.2: the closed in-app state is a compact launcher fixed to the
    // lower-right viewport corner that never consumes task-list space. One
    // element hosts both states, so a breakpoint that widens the dock for the
    // open sheet must not hand that width to the launcher: at ≤700px the closed
    // dock was given the sheet's full viewport width, and the launcher stretched
    // across the window as a wide bottom bar over the task list.
    const narrowIndex = conversationStyles.indexOf("@media (max-width: 700px)");
    expect(narrowIndex).toBeGreaterThan(-1);
    const narrowBlock = conversationStyles.slice(
      narrowIndex,
      conversationStyles.indexOf("@media (prefers-reduced-motion", narrowIndex),
    );
    // Only the open sheet is sized here; the closed launcher is sized once, for
    // every small window, and never by the viewport.
    expect(narrowBlock).not.toMatch(/\.progress-dock\s*\{/);
    expect(conversationStyles).toMatch(/\.progress-dock:not\(\.open\) \{ width: var\(--launcher-size\); \}/);
    // The open sheet is still the state that fills the narrow viewport.
    expect(narrowBlock).toMatch(/\.progress-dock\.open\s*\{[^}]*right:\s*10px;[^}]*left:\s*10px;[^}]*width:\s*auto;/s);
  });

  it("keeps the action receipt a compact toggle row", () => {
    const conversationStyles = readText(resolve(root, "src/chat/conversation.css"));
    const toolSurfaceStyles = readText(resolve(root, "src/chat/tool-surfaces.css"));
    // The receipt head adds no padding or height of its own; the toggle owns
    // the whole row, so the card collapses to one compact line.
    expect(conversationStyles).toMatch(/\.conversation-surface \.approval-results > header\s*\{[^}]*min-height:\s*0;[^}]*padding:\s*0;/s);
    expect(conversationStyles).not.toMatch(/\.approval-results > header[^}]*padding:\s*11px 14px/);
    expect(toolSurfaceStyles).toMatch(/\.approval-results-toggle\s*\{[^}]*min-height:\s*44px;[^}]*padding:\s*7px 12px;/s);
    expect(toolSurfaceStyles).toMatch(/\.approval-results-chevron\s*\{[^}]*width:\s*24px;[^}]*height:\s*24px;[^}]*border:\s*1px solid transparent;/s);
  });

  it("keeps chat focus calm and the active tab quiet", () => {
    const conversationStyles = readText(resolve(root, "src/chat/conversation.css"));
    const chatStyles = readText(resolve(root, "src/chat/chat.css"));
    // One focus color for the chat surfaces; the bright signal lime stays for
    // actions, progress, and confirmed states.
    expect(conversationStyles).toContain("--conversation-focus: #4a7d22;");
    expect(chatStyles).toContain("--color-focus: #4a7d22;");
    // Neither composer's focus ring is the acid-lime halo.
    expect(conversationStyles).not.toMatch(/progress-input-shell:focus-within[^}]*213, 255, 84/);
    expect(conversationStyles).not.toMatch(/chat-composer:focus-within[^}]*213, 255, 84/);
    // The active tab is a quiet inset surface, not an ink pill.
    expect(conversationStyles).not.toMatch(/chat-tab\[aria-selected="true"\][^}]*background: var\(--conversation-ink\)/);
    // The chat type scale carries no fractional sizes.
    for (const css of [conversationStyles, chatStyles]) expect(css).not.toMatch(/font(-size)?:\s*[^;{}]*\d+\.5px/);
  });

  it("bounds floating task cards and lets thread scrolling continue past the task list", () => {
    const conversationStyles = readText(resolve(root, "src/chat/conversation.css"));
    const chatStyles = readText(resolve(root, "src/chat/chat.css"));
    expect(conversationStyles).toMatch(/\.conversation-surface-floating\s+\[data-workos-tool-surface="task-selection"\]\.chat-task-card\s*\{[^}]*max-height:\s*min\(360px,\s*calc\(100dvh\s*-\s*320px\)\)[^}]*overflow:\s*clip/s);
    expect(conversationStyles).toMatch(/\.conversation-surface-floating\s+\[data-workos-tool-surface="task-selection"\]\s+\.chat-task-body\s*\{[^}]*min-height:\s*0[^}]*overflow:\s*visible/s);
    expect(conversationStyles).toMatch(/\.conversation-surface-floating\s+\[data-workos-tool-surface="task-selection"\]\s+\.chat-task-footer\s*\{[^}]*flex:\s*0\s+0\s+auto/s);
    expect(conversationStyles).toMatch(/\.conversation-surface-floating\s+\[data-workos-tool-surface="task-selection"\]\s+\.chat-task-list\s*\{[^}]*overscroll-behavior-y:\s*auto/s);
    expect(chatStyles).toMatch(/\.chat-task-check\s*\{[^}]*position:\s*relative/s);
  });

  it("lets the page wheel move past clipped panels and tool lists", () => {
    const adminToolStyles = readText(resolve(root, "src/adminOtto/admin-tool-cards.css"));
    // A universal `overscroll-behavior: contain` also applies to decorative
    // `overflow: hidden` cards. Chromium treats those as scroll containers
    // even with no range, so the wheel dies over a table or panel.
    expect(styles).not.toMatch(/\*\s*\{[^}]*overscroll-behavior:\s*contain/s);
    expect(styles).toMatch(/html\s*\{[^}]*overscroll-behavior:\s*none/s);
    expect(styles).toMatch(/body\s*\{[^}]*overscroll-behavior:\s*none/s);
    // Tool lists are nested reading surfaces: once their own range is spent,
    // the wheel keeps moving the conversation behind them.
    expect(adminToolStyles).toMatch(/\.admin-tool-rows\s*\{[^}]*overscroll-behavior-y:\s*auto/s);
    expect(workspaceStyles).toMatch(/\.task-selection-scroll\s*\{[^}]*overscroll-behavior-y:\s*auto/s);
  });

  it("keeps streamed floating chat replies visible while the reader is near the tail", () => {
    expect(avatarApp).toContain("new ResizeObserver");
    expect(avatarApp).toContain("observer.observe(newestTurn)");
    expect(avatarApp).toContain("thresholdPx: 96");
    expect(avatarApp).toContain("let previousScrollHeight = el.scrollHeight");
    expect(avatarApp).toContain("scrollHeight: previousScrollHeight");
    expect(avatarApp).toMatch(/\}, \[avatarTab, chat\.length, thinking\]\);/);
    expect(avatarApp).toContain('behavior: "instant"');
  });

  it("animates plan-view changes and the recorded confirmation without motion overrides", () => {
    const confirmationStyles = readText(resolve(root, "src/checked-moment.css"));
    expect(planningStyles).toContain(".planning-session-body.is-compose");
    expect(planningStyles).toContain(".planning-session-body.is-review");
    expect(planningStyles).toContain("planning-compose-enter");
    expect(planningStyles).toContain("planning-review-enter");
    expect(planningStyles).toMatch(/prefers-reduced-motion:\s*reduce[\s\S]*?\.planning-session-body/);
    expect(confirmationStyles).toContain(".planning-confirmation-backdrop .checked-confirmation");
    expect(confirmationStyles).toContain("planning-recorded-enter");
  });

  it("keeps the insights chart kit truthful, accessible, and motion-safe", () => {
    expect(insightsView).toContain("TrendChart");
    expect(insightsView).toContain("DailyRhythmStrip");
    expect(insightsView).not.toContain('className="panel insight-flow"');
    expect(insightsView).toContain("HeatmapGrid");
    expect(insightCharts).toContain("OnTimeBar");
    expect(insightCharts).toContain("DeltaBadge");
    expect(insightsView).toContain("UpdateKindChart");
    expect(insightsView).toContain("ConsistencyChips");
    expect(insightCharts).toContain("BarBreakdown");
    expect(insightsView).toContain("ActivityDonut");
    expect(insightsView).toContain("TrackedBars");
    expect(insightsView).toContain("ScrollFadeRegion");
    expect(insightCharts).toContain('role="img"');
    expect(insightCharts).toContain("aria-label");
    expect(insightCharts).toContain("No completed tasks with due dates");
    expect(insightsView).toContain("Undated work is never classified either way");
    expect(insightChartStyles).toContain("prefers-reduced-motion");
    expect(insightChartStyles).toContain(".trend-chart-table");
    expect(insightChartStyles).toContain(".activity-donut");
    expect(insightChartStyles).toContain(".daily-rhythm-line");
    expect(insightChartStyles).toContain(".heatmap-cell.bucket-4");
    expect(insightMath).toContain('completed: "Tasks completed"');
    expect(insightMath).toContain('label: "Blockers"');
  });

  it("keeps every chart flat, split, and bounded instead of vertically scrolled", () => {
    expect(insightChartStyles).toContain(".heatmap-scroll");
    expect(insightChartStyles).toMatch(/\.heatmap-scroll \{[\s\S]*overflow-y: clip/);
    expect(insightChartStyles).toContain(".scroll-fade-region");
    expect(insightChartStyles).toContain(".insight-activity-inline");
    expect(insightChartStyles).toContain(".activity-donut");
    expect(insightChartStyles).toContain(".insight-table-wrap td::before");
    expect(insightChartStyles).toContain("grid-template-columns: minmax(0, 1fr);");
    expect(insightChartStyles).not.toContain("grid-template-columns: repeat(7, minmax(76px, 1fr));");
    expect(sidebarStyles).toMatch(/@media \(max-width: 560px\) \{[\s\S]*?\.workspace,[\s\S]*?display: flex;[\s\S]*?flex-direction: column;[\s\S]*?\.sidebar-nav,[\s\S]*?position: fixed;/);
    expect(insightChartStyles).toContain(".scroll-fade-strip.top");
    expect(insightChartStyles).toContain("max-height: min(56vh, 460px) !important;");
    expect(insightChartStyles).toMatch(/\.insight-table-wrap \.scroll-fade-region\.is-scrollable\s*\{\s*overscroll-behavior-y: auto;/);
    expect(insightChartStyles).toContain("border-spacing: 0;");
    expect(insightChartStyles).toContain("print-color-adjust: exact;");
    expect(insightChartStyles).toMatch(/\.trend-bar,[\s\S]*?\.daily-rhythm-outcomes \{[\s\S]*?animation: none !important;[\s\S]*?opacity: 1;/);
    expect(insightChartStyles).toContain(".insights-page .card-title > small");
    expect(insightCharts).toContain("useScrollEdges");
    expect(insightCharts).toContain("trendLineSegments");
    expect(insightCharts).toContain("trendAxis");
    expect(insightCharts).toContain("heatmapColumns");
    expect(insightCharts).toContain("sharePercent");
    expect(insightsView).toContain("maxHeight={240}");
    expect(insightsView).toContain('className="ip-evidence-activity"');
    expect(readFileSync(resolve(root, "src/ScrollFadeRegion.tsx"), "utf8")).toContain('role="region"');
  });

  it("switches between administration and the signed-in admin's own workday", () => {
    // Its own chunk, held behind Paper Trail while it arrives and warmed for administrators.
    const adminCode = readFileSync(resolve(root, "src/adminWorkspaceCode.ts"), "utf8");
    expect(adminCode).toContain('request = import("./admin/AdminWorkspace");');
    expect(app).not.toMatch(/^import (?!type )[^;]*from "\.\/admin\/AdminWorkspace"/m);
    expect(app).toContain('landing === "admin" && !adminWorkspaceReady ? "admin_loading" : landing');
    expect(app).toContain("if (canAdminister) void loadAdminWorkspace()");
    expect(app).not.toContain("Loading administration…");
    expect(app).toContain("work-os.workspace-mode");
    expect(app).toContain('switchLabel="Switch to admin view"');
    expect(app).toContain("Administration");
    expect(adminWorkspace).toContain("Switch to employee view");
    expect(adminWorkspace).toContain('session.role === "admin"');
    expect(adminData).toContain('["work-os", "admin"');
    // Administration reads never enter the on-disk employee cache.
    expect(queryClientSource).toContain('key[1] !== "admin"');
  });

  it("mounts the account's own notifications entry once in the administration shell", () => {
    // The same component as the employee masthead, wired by the shell: data
    // and handoffs in App, rendering in the workspace. Recap and EOD rows
    // resolve in the employee workspace, so they switch there first.
    expect(adminWorkspace).toContain('import { NotificationsBell } from "../NotificationsBell"');
    expect(adminWorkspace).toContain("<NotificationsBell {...notifications} placement={placement} />");
    expect(adminWorkspace).toContain('notifications={notificationsBell("rail")}');
    expect(adminWorkspace).toContain('{railReplaced ? notificationsBell("masthead") : null}');
    expect(adminWorkspace).toContain("notifications?: AdminNotifications");
    expect(app).toContain("openRecapInEmployeeView");
    expect(app).toContain("openEodDayInEmployeeView");
    expect(app).toContain("openOverdueInEmployeeView");
    expect(adminShellSource).toContain("adminShellNotificationStateFor");
    expect(app).toContain("seedAdminShellNotifications");
  });

  it("ports the changelog and profile entry points into the administration shell", () => {
    // Profile: the admin masthead's avatar is the employee control's exact
    // contract — same label, same title, same globally rendered modal.
    expect(adminWorkspace).toContain('import { ProfileAvatar } from "../ProfileSettings"');
    expect(adminWorkspace).toContain('aria-label={`Profile for ${profile.name}`}');
    expect(adminWorkspace).toContain('title="Open profile settings"');
    expect(adminWorkspace).toContain("<ProfileAvatar name={profile.name} avatarUrl={profile.avatarUrl} />");
    expect(app).toMatch(/profile=\{visibleOnboarding\s+\? \{ name: visibleOnboarding\.profile\.displayName, avatarUrl: visibleOnboarding\.profile\.avatarUrl, onOpen: openProfileFromAdmin \}\s+: adminOttoContextQuery\.data\?\.displayName/);
    // Changelog: one administration-only workspace-menu item. The employee
    // rail reaches the changelog from Settings and never receives this.
    expect(sidebar).toContain("What's new");
    expect(sidebar).toContain("anchor.focus(); onClose(); onWhatsNew()");
    expect(sidebar).toContain("{onWhatsNew ? (");
    expect(adminWorkspace).toContain("onWhatsNew={onOpenWhatsNew}");
    expect(app).toContain("onOpenWhatsNew={openChangelogFromAdmin}");
    expect((app.match(/onOpenWhatsNew=\{openChangelogFromAdmin\}/g) ?? []).length).toBe(1);
    // The menu names the running build when the desktop reports one; offline
    // and in the browser preview it opens the newest logged release instead of
    // an empty modal.
    expect(app).toContain("installedVersionRaw ?? changelogHistory(CHANGELOG_RAW)[0]?.version");
    // Both handlers close the bell panel first: in administration that panel
    // owns the layer above the receipt stack while open, so it could otherwise
    // float above the modal scrim.
    expect((app.match(/setNotificationsOpen\(false\);\n    (?:navigateAdmin\("settings", \{ settingsPage: "profile" \}\)|setWhatsNew\()/g) ?? []).length).toBe(2);
  });

  it("leads the administration settings with the account's own settings", () => {
    // One shared component renders the personal groups on both surfaces, so
    // they can never drift: the employee Settings page and the administration
    // shell's Settings section mount the same component shape.
    expect(personalSettings).toContain("export function PersonalSettings");
    expect(settingsSections).toContain('import type { PersonalSettingsProps } from "./PersonalSettings"');
    expect(app).toContain('import { SettingsContent } from "./SettingsContent"');
    expect(app).toContain('const settingsPropsFor = (surface: "employee" | "admin")');
    expect(app).toContain('settingsPropsFor("employee")');
    expect(app).toContain('personalSettingsProps={settingsPropsFor("admin")}');
    expect(adminWorkspace).toContain("personalSettings?: ReactNode");
    expect(adminWorkspace).toContain("<SettingsPage personalSettings={personalSettings} />");
    // The tour replay follows the surface it was rendered on.
    expect(app).toContain("onReplayTour: () => setTourScope(surface)");
    // The profile row and the changelog action use the administration openers
    // while that surface is on screen.
    expect(app).toContain('onOpenProfile: surface === "admin" ? openProfileFromAdmin : () => setProfileOpen(true)');
    expect(app).toContain('onOpenWhatsNew: surface === "admin" ? openChangelogFromAdmin : (version: string) => setWhatsNew({ version })');
  });

  it("opens the administration Settings from the settings shortcut there", () => {
    // Ctrl+, opens Settings of whichever workspace is on screen: the employee
    // page, or the administration section.
    const start = app.indexOf("const onSettingsHotkey");
    const end = app.indexOf('window.addEventListener("keydown", onSettingsHotkey)', start);
    expect(start).toBeGreaterThan(-1);
    expect(end).toBeGreaterThan(start);
    const handler = app.slice(start, end);
    expect(handler).toContain("adminWorkspaceBranch");
    expect(handler).toContain('navigateAdmin("settings")');
    expect(handler).toContain('setView("settings")');
  });

  it("uses the Press Insights hierarchy with progressive disclosure", () => {
    expect(insightsView).toContain('className="ip-ticket"');
    expect(insightsView).toContain('className="ip-plan"');
    expect(insightsView).toContain("<PlanReliability rows={reliabilityRows} />");
    expect(insightsView).toContain("<FlowStages slices={flow}");
    expect(insightsView).toContain("Carry-over at close");
    expect(insightsView).toContain('className="ip-record"');
    expect(insightsView).toContain('<details className="ip-fold">');
    expect(insightsView).toContain("comparablePeriod(data)");
    expect(insightsView).toContain("HeatmapGrid");
    expect(insightPressStyles).toContain(".ip-ticket");
    expect(insightPressStyles).toContain(".ip-seal");
    expect(insightPressStyles).toContain(".ip-modal-scroll");
    expect(insightPressStyles).toContain("scrollbar-gutter: stable both-edges");
    expect(insightPressStyles).toContain("prefers-reduced-motion: reduce");
    expect(insightPressStyles).toContain("@media (max-width: 380px)");
    expect(insightDashboardStyles).toContain(".insight-kpi-strip");
    expect(insightDashboardStyles).toContain(".ratio-track");
    expect(insightDashboardStyles).toContain(".flow-stage-plot");
    expect(insightChartStyles).toContain(".delta-badge-wrap");
    expect(insightChartStyles).toContain(".daily-rhythm-strip");
    expect(insightChartStyles).toContain(".insight-detail-disclosure");
  });

  it("renders the grounded synthesis as bold-labelled short paragraphs with an evidence fallback", () => {
    const synthesisCard = readFileSync(resolve(root, "src/InsightSynthesis.tsx"), "utf8");
    expect(insightsView).toContain("<InsightSynthesisCard state={synthesis} onSynthesize={synthesize} />");
    expect(synthesisCard).toContain('<ChatMarkdown text={state.text} />');
    expect(synthesisCard).toContain('state.mode === "evidence"');
    expect(synthesisCard).toContain("showing the exact fact record instead");
    expect(synthesisCard).toContain("Every figure is checked against the record");
    expect(synthesisCard).not.toContain("Selects only from the verified facts below");
  });

  it("states the carry count in words and paces the focus pan", async () => {
    // The count used to hide its meaning until hover. It is always in words now.
    expect(dashboardStyles).not.toContain(".carry-count");
    expect(app).toContain("{carryOver.length} unfinished from earlier days");
    // The pan runs at one constant rate for every clipped length. The retired
    // 2.6s floor made short lines crawl and the 7s cap made long ones dash;
    // 100px/s reveals 20px in 200ms, 100px in 1s, and the 496px measured
    // ordinary maximum in 4.96s. The only bound is the old 7s ceiling, past
    // the measured ordinary range.
    const { panDurationMs, PAN_PX_PER_SECOND, PAN_MAX_MS, PAN_MAX_OVERFLOW_PX } = await import("./OverflowPan");
    expect(PAN_PX_PER_SECOND).toBe(100);
    expect(panDurationMs(0)).toBe(0);
    expect(panDurationMs(20)).toBe(200);
    expect(panDurationMs(20)).toBeLessThan(500);
    // Same rate, not a floor or a cap, across the ordinary range.
    for (const overflow of [20, 117, 315, 496, PAN_MAX_OVERFLOW_PX - 1]) {
      expect(panDurationMs(overflow) / overflow).toBeCloseTo(10, 5);
    }
    const oldDurationMs = (overflow: number) => Math.min(7000, Math.max(2600, Math.round((overflow / 45) * 1000)));
    for (const overflow of [1, 20, 40, 80, 117, 150, 315, 400, 496, 700, 800, 1200, 2000, 5000]) {
      expect(panDurationMs(overflow)).toBeLessThanOrEqual(oldDurationMs(overflow));
    }
    // The residual bound only engages past the measured ordinary range and
    // never runs longer than the old 7s ceiling.
    expect(PAN_MAX_OVERFLOW_PX).toBe(700);
    expect(panDurationMs(496)).toBe(4960);
    expect(panDurationMs(701)).toBe(PAN_MAX_MS);
    expect(panDurationMs(2581)).toBe(PAN_MAX_MS);
    // The CSS keeps its linear easing and 120ms delay, and its fallback is the
    // component's ceiling rather than the retired 2.6s floor.
    expect(dashboardStyles).toContain("var(--focus-pan-duration, 7000ms) linear 120ms");
    expect(dashboardStyles).toContain("var(--focus-pan-duration");
    expect(readText(resolve(root, "src/OverflowPan.tsx"))).toContain("--focus-pan-duration");
    // Task descriptions use the fade-only mode: clipped, but never in motion.
    expect(dashboardStyles).toContain(".overflow-pan.is-overflowing:not(.is-static):hover");
    expect(readText(resolve(root, "src/OverflowPan.tsx"))).not.toContain("Math.max(2600");
  });

  it("keeps the active day to one attendance band, one focus line, and the queue", () => {
    // The 132px ring and the timeline bar encoded the same window percentage
    // twice, and the focus card restated the summary card's completed/open
    // counts. The band keeps the bar as its one instrument, the focus card's
    // duplicate flow legend is gone, and the four counts have a single owner.
    expect(dashboardStyles).toContain(".workday-band {");
    expect(dashboardStyles).toContain(".day-focus-strip {");
    expect(dashboardStyles).not.toContain(".active-progress-orb");
    expect(dashboardStyles).not.toContain(".active-summary-facts");
    expect(dashboardSurface).toContain('<section className="workday-band"');
    expect(dashboardSurface).toContain('className="day-focus-strip"');
    expect(dashboardSurface).not.toContain("Workday at a glance");
    expect(dashboardSurface).not.toContain("Keep the queue moving.");
    // One count per fact on the active surface, not a flow legend and a facts
    // row that disagree about which numbers the day is made of.
    expect(dashboardSurface).not.toContain("active-focus-panel");
    expect(dashboardSurface).toContain('aria-label="Workday counts"');
  });
});

describe("floating Otto view switch", () => {
  it("adopts the owner view and renders the shared admin surface", () => {
    expect(avatarApp).toContain("OTTO_VIEW_STATE_EVENT");
    expect(avatarApp).toContain("OTTO_VIEW_REQUEST_EVENT");
    expect(avatarApp).toContain("CompanionViewSwitch");
    expect(avatarApp).toContain("<AdminOttoChat");
    expect(avatarApp).toContain('surface="floating"');
    expect(avatarApp).toContain("OTTO_RECORD_NAV_EVENT");
    expect(avatarApp).toContain("mode={workspaceView}");
    expect(avatarApp).toContain("animateAttire");
    expect(avatarApp).toContain("adminPendingVoiceStartRef");
    expect(avatarApp).toContain("avatarViewFenceRef.current.capture()");
    expect(avatarApp).toContain("if (!fence.isCurrent()) return;");
    expect(avatarApp).toContain("adminAudioRef.current?.stop()");
    expect(avatarApp).toContain("const AVATAR_EXPANDED = { width: 400, height: 620 };");
  });

  it("keeps the in-app admin header and assistant marks on the same mode", () => {
    expect(app).toContain("const chatViewSwitch = viewState ? <CompanionViewSwitch");
    expect(app).toContain("headerLeading={chatViewSwitch}");
    expect(app).toContain('headerLeading={viewState?.role === "admin" ? chatViewSwitch : undefined}');
    expect(adminOttoChat).toContain('mascotMode="admin"');
    expect(avatarApp).toContain("adminConversationGeneration");
    expect(avatarApp).toContain("adminConversationRevision");
    expect(avatarApp).toContain("adminRecoveryBoundaryRef");
    expect(app).toContain("conversationState?.generation ?? 1");
  });
});
