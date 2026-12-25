import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { ArrowLeft, ArrowLeftRight, CircleCheck, CircleHelp, MessageCircle, RefreshCw, ShieldAlert } from "lucide-react";
import { concernButtonLabel, concernCountLabel, concernTone } from "@wrazy/work-os-shared/admin-concerns";
import { useIsFetching, useQueryClient } from "@tanstack/react-query";
import SidebarNav, { type SidebarCount } from "../SidebarNav";
import { NotificationsBell } from "../NotificationsBell";
import { ProfileAvatar } from "../ProfileSettings";
import { FadeArc } from "../LoadingUi";
import { adminSectionQueryMatches } from "./adminRefresh";
import { adminSidebarCounts } from "./adminNotificationModel";
import OverviewPage from "./OverviewPage";
import PeoplePage from "./PeoplePage";
import TasksPage from "./TasksPage";
import ReviewPage from "./ReviewPage";
import PayrollPage from "./payroll/PayrollPage";
import InsightsPage from "./InsightsPage";
import EvidencePage from "./EvidencePage";
import SettingsPage from "./SettingsPage";
import { AdminSettingsContent, adminSettingsPages, type AdminSettingsPageId } from "../AdminSettingsWorkspace";
import { SettingsSidebar } from "../SettingsSidebar";
import { useSettingsScopeMemory } from "../settingsNavigation";
import type { PersonalSettingsProps } from "../PersonalSettings";
import { AdminCard, Notice } from "./ui";
import { forget, isLinked, KeepPlace, newAdminMemory, type AdminMemory } from "./sectionMemory";
import { TaskRecordViewProvider, type TaskRecordView } from "./TaskRecordView";
import { keepPageWhile } from "../closeToHome";
import type { GuideView } from "../guideState";
import type { AdminConcernSummary, AdminSection, AdminSectionFocus, SessionResponse } from "./types";
import "../insight-dashboard.css";
import "./admin.css";

export const ADMIN_SECTIONS: Record<AdminSection, { title: string }> = {
  overview: { title: "Overview" },
  people: { title: "People" },
  tasks: { title: "Tasks & Recaps" },
  review: { title: "EOD Review" },
  payroll: { title: "Payroll" },
  insights: { title: "Insights" },
  evidence: { title: "Evidence" },
  settings: { title: "Settings" },
};

type Focus = AdminSectionFocus;

function taskRecordViewFromFocus(focus: AdminSectionFocus): TaskRecordView {
  return focus.taskRecordView === "recaps" || focus.recapId ? "recaps" : "tasks";
}

/** A link starts its section over. Tasks and Recaps are one page with two records. */
function startOver(memory: AdminMemory, section: AdminSection, focus: AdminSectionFocus) {
  if (section === "settings" || !isLinked(focus)) return;
  if (section === "tasks") forget(memory.tasks, memory.recaps);
  else forget(section === "people" && focus.peopleView === "concerns" ? memory.concerns : memory[section]);
}

/** The notification center's data and row actions, owned by the shell exactly as the
 * employee workspace owns them (see `NotificationsBell`): the app wires the
 * queries and the cross-workspace handoffs, the workspace renders the panel. */
export type AdminNotifications = Parameters<typeof NotificationsBell>[0];

/** The signed-in admin's own profile, the same record and modal the employee
 * masthead's avatar opens. The shell owns the modal; the workspace renders the
 * control and calls `onOpen`. */
export type AdminProfileEntry = {
  name: string;
  avatarUrl?: string | null;
  onOpen: () => void;
};

/** The desktop administration workspace.
 *
 * One signed-in account, two workspaces: this shell reads the organization's
 * record and never changes the signed-in admin's own employee state. The
 * switch back to the personal workday is a view change, not a role change.
 * The rail carries the same notifications entry the employee workspace
 * mounts: its Employee tab is the account's own notifications, its Admin tab
 * the workspace decision queue, and the app supplies both records alongside
 * the account's own profile avatar.
 *
 * The current section is a prop rather than local state: the app's page-guide
 * seam keys its first-visit flags by section, and the workspace tour drives
 * the section for real, so both need one source of truth for where the
 * workspace is. The guide itself is the same modal the employee workspace
 * uses; administration never owns a second copy of its state. */
export default function AdminWorkspace({ overviewPreview, taskPreview, writesDisabled, session, notifications, profile, concernSummary, onOpenWhatsNew, section, focus, onNavigate, onPageChange, onSwitchToEmployee, onNewChat, onOpenOtto, onOpenRecaps, ottoNotice, onSignOut, guideView, onOpenGuide, personalSettings, personalSettingsProps, settingsCounts, requestNavigation }: {
  overviewPreview?: { content: ReactNode; refresh: () => void; busy: boolean };
  taskPreview?: { page: ReactNode; refresh: () => void };
  /** The development preview keeps people records read-only. */
  writesDisabled?: boolean;
  session: SessionResponse;
  /** Absent (or a session with no mapped personal workday) renders no bell:
   * there is no employee record for it to report. */
  notifications?: AdminNotifications | null;
  /** The administrator's live concern count. It drives the People masthead
   * entry and the rail badge; absent means the read is not available yet. */
  concernSummary?: AdminConcernSummary | null;
  /** Absent renders no avatar: the page-fixture preview mounts the workspace
   * without the account's profile record (see AdminPreview). */
  profile?: AdminProfileEntry | null;
  /** Administration-only changelog entry: the workspace menu wears one
   * "What's new" item when the shell supplies this. */
  onOpenWhatsNew?: (() => void) | undefined;
  section: AdminSection;
  focus: AdminSectionFocus;
  onNavigate: (section: AdminSection, focus?: AdminSectionFocus) => void;
  /** Reports the page and the tab on screen, so the shell can reopen there. */
  onPageChange?: ((section: AdminSection, tab: AdminSectionFocus) => void) | undefined;
  /** Absent when this administrator has no mapped personal workday. */
  onSwitchToEmployee?: (() => void) | undefined;
  /** The administration New chat entry. It starts the shared admin Otto
   * thread; it is never a dead sidebar control. */
  onNewChat?: (() => void) | undefined;
  /** The masthead's Ask Otto entry. It resumes the shared conversation when
   * one is retained; it is not a second New chat. Falls back to the New chat
   * callback for hosts that predate the split. */
  onOpenOtto?: (() => void) | undefined;
  /** Opens Admin Otto on its Recaps tab: the Overview's recap measure and the
   * EOD report's See all recaps both lead to the recaps they name. */
  onOpenRecaps: () => void;
  /** A truthful blocked/loading line for the admin Otto context. */
  ottoNotice?: string | null;
  onSignOut: () => void;
  /** The page guide for the current section, and how to reopen it. */
  guideView?: GuideView | null;
  onOpenGuide?: (view: GuideView) => void;
  /** The signed-in account's own settings, rendered at the top of the
   * administration Settings page (see SettingsPage). */
  personalSettings?: ReactNode;
  /** Settings props for the administration settings takeover. */
  personalSettingsProps?: PersonalSettingsProps;
  /** Pending work beside a settings page, such as memories awaiting review. */
  settingsCounts?: Partial<Record<AdminSettingsPageId, SidebarCount>>;
  /** The shell's navigation fence: a dirty personal settings page must resolve
   * its draft before an administrator leaves it. */
  requestNavigation?: ((run: () => void) => void) | undefined;
}) {
  const [settingsPage, setSettingsPage] = useState<AdminSettingsPageId>((focus.settingsPage as AdminSettingsPageId | undefined) ?? "workspace-status");
  // Where the reader left each section, and their unsent review notes. Another
  // account, organization or role starts with nothing remembered.
  const account = `${session.organizationId}:${session.userId}:${session.role}`;
  const memory = useMemo(newAdminMemory, [account]); // eslint-disable-line react-hooks/exhaustive-deps -- the account is what it belongs to
  // Every link remounts its section even when it repeats the same target, so
  // Otto's View in App cannot inherit a locally switched tab or another
  // selected recap, and a filtered link always applies its filters.
  const [visit, setVisit] = useState(() => { startOver(memory, section, focus); return { focus, memory, revision: 0 }; });
  // Closing the window can change workspace, which would drop these with it.
  useEffect(() => keepPageWhile(() => [...memory.notes.values()].some((note) => note.text.trim() !== "" || (note.edited && note.version.trim() !== ""))), [memory]);
  const [insightsTrip, setInsightsTrip] = useState<AdminSectionFocus | null>(null);
  const [taskRecordView, setTaskRecordView] = useState<TaskRecordView>(() => taskRecordViewFromFocus(focus));
  const linked = isLinked(focus);
  if (visit.focus !== focus || visit.memory !== memory) {
    startOver(memory, section, focus);
    setVisit({ focus, memory, revision: visit.revision + 1 });
    if (visit.memory !== memory || (section === "tasks" && linked)) setTaskRecordView(taskRecordViewFromFocus(focus));
  }
  // Without a link, People opens on whichever of its two pages was left.
  const peopleView = focus.peopleView ?? (linked ? "roster" : memory.peopleView);
  useEffect(() => { if (section === "people") memory.peopleView = peopleView; }, [memory, peopleView, section]);
  useEffect(() => {
    onPageChange?.(section, { peopleView, taskRecordView, settingsPage });
  }, [onPageChange, section, peopleView, taskRecordView, settingsPage]);
  const visitKey = linked ? `link-${visit.revision}` : "kept";
  const place = section === "settings" ? null
    : section === "people" && peopleView === "concerns" ? memory.concerns
      : section === "tasks" && taskRecordView === "recaps" ? memory.recaps
        : memory[section];
  const lastNonSettingsSection = useRef<AdminSection>("overview");
  useEffect(() => {
    if (section !== "settings") lastNonSettingsSection.current = section;
  }, [section]);
  useEffect(() => {
    if (section !== "settings" || !focus.settingsPage) return;
    setSettingsPage(focus.settingsPage as AdminSettingsPageId);
  }, [focus.settingsPage, section]);
  const settingsPages = useMemo(
    () => adminSettingsPages(!!personalSettingsProps?.hasPersonalRecord, !!personalSettingsProps?.adminOttoSettings),
    [personalSettingsProps?.adminOttoSettings, personalSettingsProps?.hasPersonalRecord],
  );
  const activeSettingsPage = settingsPages.some((page) => page.id === settingsPage)
    ? settingsPage
    : settingsPages[0]?.id ?? "workspace-status";
  const { pageForScope } = useSettingsScopeMemory(settingsPages, activeSettingsPage);
  const navigate = (next: AdminSection, nextFocus?: Focus) => {
    const run = () => {
      if (next !== "settings") lastNonSettingsSection.current = next;
      onNavigate(next, nextFocus);
    };
    if (requestNavigation) requestNavigation(run);
    else run();
  };
  const selectSettingsPage = (page: AdminSettingsPageId) => {
    if (page === activeSettingsPage) return;
    const run = () => setSettingsPage(page);
    if (requestNavigation) requestNavigation(run);
    else run();
  };
  const switchToEmployee = () => {
    if (!onSwitchToEmployee) return;
    if (requestNavigation) requestNavigation(onSwitchToEmployee);
    else onSwitchToEmployee();
  };
  // Ask Otto reopens the retained conversation. Only the explicit New chat
  // control (sidebar or sheet header) owns the durable discard.
  const openOtto = onOpenOtto ?? onNewChat;
  const meta = ADMIN_SECTIONS[section];
  const sidebarCounts = adminSidebarCounts(notifications?.admin?.overview);
  /* One notifications entry at a time: the rail owns it, and the masthead
   * carries it only while Settings replaces the rail with its own navigation. */
  const railReplaced = section === "settings" && !!personalSettingsProps;
  const notificationsBell = (placement: "rail" | "masthead") => session.personId && notifications
    ? <NotificationsBell {...notifications} placement={placement} /> : null;

  const queryClient = useQueryClient();
  /* The masthead refresh control mirrors the employee one (App.tsx): it
   * revalidates only the reads backing the current section — never a blanket
   * app refresh. The same control spins whenever that section's data is
   * fetching, because `useIsFetching` observes the live query cache: the
   * Overview 60s poll, invalidations after a write, focus revalidation, or
   * this button's own click all drive the same state. Settings keeps no
   * page refresh (design.md §16.1). */
  const fetching = useIsFetching({ predicate: (query) => adminSectionQueryMatches(section, query.queryKey) });

  const preview = import.meta.env.DEV && section === "overview" ? overviewPreview : undefined;

  const content = section === "overview"
    ? preview?.content ?? <OverviewPage onOpenSection={(next, focus) => navigate(next, focus)} onOpenPerson={(personId) => navigate("people", { personId })} onOpenRecaps={onOpenRecaps} memory={memory.overview} concerns={concernSummary} viewer={{ personId: session.personId ?? null, avatarUrl: profile?.avatarUrl ?? null }} />
    : section === "people"
      ? <PeoplePage
          key={`${visitKey}:${peopleView}`}
          memory={memory.people}
          concernsMemory={memory.concerns}
          initialPersonId={focus.personId}
          initialPersonName={focus.personName}
          initialView={peopleView}
          initialConcernId={focus.concernId}
          writesDisabled={writesDisabled}
          onOpenReport={(reportId) => navigate("review", { reportId, personId: focus.personId })}
          onOpenSection={(next, nextFocus) => navigate(next, nextFocus)}
          onOpenRecaps={onOpenRecaps}
        />
      : section === "tasks"
        ? (taskPreview?.page ?? <TasksPage
            key={visitKey}
            memory={memory.tasks}
            recapsMemory={memory.recaps}
            initialTaskId={focus.taskId}
            initialPersonId={focus.personId}
            // The overview's overdue figure and the Overdue view read one
            // server rule, so the link lands on exactly the tasks it counted.
            initialFilter={focus.taskSort === "overdue" ? "overdue" : focus.taskView}
            initialRecapId={focus.taskRecordView === "recaps" ? focus.recapId ?? null : null}
            initialRecapView={focus.taskRecordView === "recaps"}
            viewerPersonId={session.personId ?? ""}
            onOpenEvidence={(personId) => navigate("evidence", { personId, evidenceSource: "ghl" })}
          />)
        : section === "review"
          ? <ReviewPage
              key={visitKey}
              memory={memory.review}
              initialReportId={focus.reportId}
              initialPersonId={focus.personId}
              initialFrom={focus.reportsFrom}
              initialTo={focus.reportsTo}
              notes={memory.notes}
              onOpenEvidence={(personId) => navigate("evidence", { personId })}
              onOpenRecaps={onOpenRecaps}
              onOpenConcerns={(personId, personName) => navigate("people", { personId, personName: personName ?? undefined, peopleView: "concerns" })}
            />
          : section === "payroll"
            ? <PayrollPage key={visitKey} memory={memory.payroll} organizationId={session.organizationId} userId={session.userId} />
          : section === "insights"
            ? <InsightsPage key={visitKey} initialPersonId={focus.personId} memory={memory.insights} onOpenSection={(next, nextFocus = {}) => {
                setInsightsTrip(nextFocus);
                navigate(next, nextFocus);
              }} />
            : section === "evidence"
              ? <EvidencePage
                  key={visitKey}
                  memory={memory.evidence}
                  initialTab={focus.evidenceTab}
                  initialPersonId={focus.personId}
                  initialSource={focus.evidenceSource}
                  initialDisputed={focus.evidenceCorrection === "disputed"}
                  initialDate={focus.evidenceDate}
                  initialThrough={focus.evidenceThrough}
                  viewerPersonId={session.personId ?? ""}
                />
              : section === "settings" && personalSettingsProps
                ? <AdminSettingsContent
                    active={activeSettingsPage}
                    pages={settingsPages}
                    personalSettingsProps={personalSettingsProps}
                  />
                : <SettingsPage personalSettings={personalSettings} />;

  return (
    <TaskRecordViewProvider view={taskRecordView} onChange={setTaskRecordView}>
      <div className="workspace admin-workspace">
      <a className="skip-link" href="#work-os-main">Skip to content</a>
      {railReplaced && personalSettingsProps ? <SettingsSidebar<AdminSettingsPageId>
        active={activeSettingsPage}
        pages={settingsPages}
        role="admin"
        pageForScope={pageForScope}
        onSelect={selectSettingsPage}
        onBack={() => navigate(lastNonSettingsSection.current)}
        hasPersonalRecord={personalSettingsProps.hasPersonalRecord}
        displayName={profile?.name}
        avatarUrl={profile?.avatarUrl}
        counts={settingsCounts}
      /> : <SidebarNav
        mode={session.role === "admin" ? "admin" : "employee"}
        activeView="day"
        onNavigate={() => undefined}
        adminSection={section}
        // People's own entry leads back to the team while Concerns is open.
        onAdminNavigate={(next) => navigate(next, next === "people" && section === "people" ? { peopleView: "roster" } : undefined)}
        onNewChat={() => onNewChat?.()}
        onSwitchWorkspace={onSwitchToEmployee}
        switchLabel="Switch to employee view"
        concernCount={concernSummary?.counts.pending ?? 0}
        onOpenConcerns={() => navigate("people", { peopleView: "concerns" })}
        adminCounts={sidebarCounts}
        onWhatsNew={onOpenWhatsNew}
        onSignOut={onSignOut}
        notifications={notificationsBell("rail")}
        identity={profile ? { name: profile.name, avatarUrl: profile.avatarUrl, status: session.role === "admin" ? { label: "Admin mode", tone: "admin" } : null } : null}
      />}
      <div className="stage admin-stage">
        <header className="masthead admin-masthead">
          <div className="admin-masthead-copy">
            <div className="masthead-title-row">
              <h1>{meta.title}</h1>
              {session.role === "admin" && guideView && onOpenGuide ? (
                <button
                  type="button"
                  className="icon guide-launch"
                  title={`How ${meta.title} works`}
                  aria-label={`How ${meta.title} works`}
                  onClick={() => onOpenGuide(guideView)}
                >
                  <CircleHelp size={14} aria-hidden />
                </button>
              ) : null}
            </div>
          </div>
          <div className="mast-actions">
            {section !== "insights" && insightsTrip && insightsTrip === focus ? (
              <button type="button" className="admin-switch" onClick={() => { memory.insights.resume = true; navigate("insights"); }}>
                <ArrowLeft size={14} aria-hidden /> Back to Insights
              </button>
            ) : null}
            {section === "people" && concernSummary ? (
              <button
                type="button"
                className={`admin-switch admin-concerns-button is-${concernTone(concernSummary.counts.pending)}`}
                aria-label={`Open employee concerns, ${concernCountLabel(concernSummary.counts.pending)}`}
                onClick={() => navigate("people", { peopleView: "concerns" })}
              >
                {concernSummary.counts.pending > 0
                  ? <ShieldAlert size={14} aria-hidden />
                  : <CircleCheck size={14} aria-hidden />}
                {concernButtonLabel(concernSummary.counts.pending)}
              </button>
            ) : null}
            {openOtto ? (
              <button type="button" className="admin-switch admin-ask-otto" onClick={openOtto}>
                <MessageCircle size={14} aria-hidden /> Ask Otto
              </button>
            ) : null}
            {session.personId ? (
              onSwitchToEmployee ? (
                <button type="button" className="admin-switch" onClick={switchToEmployee} title="Switch to employee view">
                  <ArrowLeftRight size={14} aria-hidden /> <span className="admin-switch-label">Switch to employee view</span>
                </button>
              ) : null
            ) : (
              <span className="admin-quiet">No personal workday is mapped to this account</span>
            )}
            {railReplaced ? notificationsBell("masthead") : null}
            {session.role === "admin" && section !== "settings" ? (
              <button
                type="button"
                className="icon"
                title="Refresh this page"
                aria-label="Refresh this page"
                disabled={preview ? preview.busy : fetching > 0}
                onClick={preview?.refresh ?? (section === "tasks" && taskPreview ? taskPreview.refresh : () => void queryClient.refetchQueries({ predicate: (query) => adminSectionQueryMatches(section, query.queryKey), type: "active" }))}
              >
                {(preview ? preview.busy : fetching > 0) ? <FadeArc size={17} /> : <RefreshCw size={17} />}
              </button>
            ) : null}
            {profile ? (
              <button type="button" className="avatar" aria-label={`Profile for ${profile.name}`} title="Open profile settings" onClick={profile.onOpen}>
                <ProfileAvatar name={profile.name} avatarUrl={profile.avatarUrl} />
              </button>
            ) : null}
          </div>
        </header>
        <div id="work-os-main" className="skip-target" tabIndex={-1} />
        <main className="page admin-page">
          {ottoNotice ? <Notice tone="warn">{ottoNotice}</Notice> : null}
          {session.role === "admin" ? (
            <Fragment key={account}>
              <KeepPlace key={`${section}:${visitKey}:${peopleView}:${taskRecordView}`} slot={place} linked={linked} />
              {content}
            </Fragment>
          ) : (
            <AdminCard title="Administration requires an admin membership">
              <Notice tone="warn">This account is not an administrator of the workspace. Switch back to the employee view to continue.</Notice>
            </AdminCard>
          )}
        </main>
      </div>
    </div>
    </TaskRecordViewProvider>
  );
}
