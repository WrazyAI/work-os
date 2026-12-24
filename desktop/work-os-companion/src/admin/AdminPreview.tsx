import { TaskPreview } from "./TaskPreview";
import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { setDebugSession } from "../api";
import { portraitFixtureTransport } from "../portraitFixtures";
import { WorkOsPortraits } from "../portraits";
import { useNotifications } from "../NotificationFlyouts";
import { concernPreviewSummary, concernScenario, installConcernsPreview } from "./concernsPreview";
import AdminWorkspace, { type AdminNotifications } from "./AdminWorkspace";
import { AdminOttoChat } from "../adminOtto/AdminOttoChat";
import { AdminOttoSettings } from "../adminOtto/AdminOttoSettings";
import { adminPreviewConcernSummary, adminPreviewNotifications, adminPreviewOverview, seedAdminFixtures } from "./adminFixtures";
import { adminKeys, todayIso } from "./data";
import type { AdminConcernSummary, AdminSection, AdminSectionFocus, SessionResponse } from "./types";
import type { AdminOttoPendingAction, AdminRead } from "@wrazy/work-os-shared/admin-otto/contracts";
import { ADMIN_FIXTURE_TRANSPORT, ADMIN_OTTO_FOLLOW_SCENARIOS, FIXTURE_ACTIONS, adminFixtureSpeak, createAdminOttoFollowFixture, fixtureInboxPage, FIXTURE_CONFIRMED_RECAP, FIXTURE_REVIEWED_RECAP } from "../adminOtto/fixtures";
import type { AdminOttoFollowFixtureScenario } from "../adminOtto/fixtures";
import { AdminOttoSpeechChangedError } from "../adminOtto/api";
import { createLocalAudioBus, createOttoAudioBroker, createOttoAudioRequester, installOttoAudioRequester } from "../adminOtto/audioOwner";
import { useAdminOttoRecapAudio } from "../adminOtto/useAdminOttoRecapAudio";
import { parseAdminRecordHref } from "../adminOtto/recordLinks";
import { useOverviewPreview } from "./OverviewPreview";
import { seedOverviewRecords } from "./overviewPreviewData";
import { dispatchScenario, installDispatchPreview, previewConcerns, previewOverview } from "./dispatchPreview";
import { daybookReports, daybookScenario, installDaybookPreview } from "./daybookPreview";
import { docketScenario, installDocketPreview } from "./docketPreview";
import { insightsScenario, installInsightsPreview } from "./insights/insightsPreview";
import { installPayrollPreview, payrollScenario } from "./payrollPreview";
import { evidenceScenario, installEvidencePreview } from "./evidencePreview";
import { seedPayrollPreview } from "./payroll/preview";

const PREVIEW_SESSION: SessionResponse = {
  organizationId: "org-preview",
  role: "admin",
  personId: "p-admin",
  userId: "user-preview",
  featureFlags: { employee_companion: true, desktop_companion: true },
};

const SECTIONS: AdminSection[] = ["overview", "people", "tasks", "review", "payroll", "insights", "evidence", "settings"];
const SCOPE = { userId: PREVIEW_SESSION.userId, organizationId: PREVIEW_SESSION.organizationId, mode: "admin" as const };
/** The fixture New chat is a real action: it answers locally, so rendered QA
 * never sends a request or needs a live admin account. */
export const PREVIEW_ADMIN_OTTO_TRANSPORT = ADMIN_FIXTURE_TRANSPORT;

/** Dev-only rendered-QA fixture for the administration workspace: the real
 * shell and pages driven by seeded API-shaped fixtures. Deep-link a section or
 * a fixture state: `?preview-admin&section=insights&state=empty`,
 * `payroll=rebuilding` for an in-progress payroll draft, or `state=sparse` for
 * the deliberately partial payloads the data seam must normalize. Use
 * `state=loading&api=stub` with intercepted GETs to exercise
 * the pages' real pending branches without seeded cache data.
 * With `&api=stub`, a fabricated desktop session is registered so
 * write flows (review decisions, toggles, screenshot reasons) reach the API
 * layer, where rendered QA can stub the response; without it, writes stay
 * honestly "not connected" and no request leaves the preview. This page mounts
 * the workspace alone, so shell-level surfaces cannot be exercised here; boot
 * the real shell with `?admin-shell[&overlay=whats-new|profile|guide|memory&otto=chat]`
 * instead (see `src/adminShell.ts`). */
export type PreviewFrame = {
  page: React.ReactNode;
  overview: ReturnType<typeof adminPreviewOverview>;
  section: AdminSection;
  navigate: (section: AdminSection, target?: AdminSectionFocus) => void;
  chat: () => void;
};
export default function AdminPreview({frame}: {frame?: (props: PreviewFrame) => React.ReactElement} = {}) {
  const queryClient = useQueryClient();
  const notificationsApi = useNotifications();
  const shellPreview = !!frame;
  const params = useMemo(() => {
    const query = new URLSearchParams(window.location.search);
    if (shellPreview) {
      query.set("triage", "");
      query.delete("api");
    }
    return query;
  }, [shellPreview]);
  const toastFixture = params.get("toasts");
  const requested = params.get("section");
  const requestedPeopleView = params.get("people-view") === "concerns" ? "concerns" : undefined;
  const initialSection = SECTIONS.find((value) => value === requested) ?? "overview";
  const queue = params.has("queue");
  const [concernsResolved, setConcernsResolved] = useState(0);
  const [requestedState, setRequestedState] = useState(params.get("state"));
  const [revision, setRevision] = useState(0);
  const [taskNavigation, setTaskNavigation] = useState(0);
  const docketPage = initialSection === "tasks" && !queue && !shellPreview && params.get("api") !== "stub";
  /* `&section=review` renders the shipped Daybook over a scripted backend (see
     daybookPreview.ts). */
  const daybook = initialSection === "review" && !shellPreview && params.get("api") !== "stub" ? daybookScenario(params.get("state")) : null;
  /* `&section=insights` renders the shipped Insights over a scripted backend
     whose totals and records are counted from the same rows (see
     insights/insightsPreview.ts). */
  const signal = initialSection === "insights" && !shellPreview && params.get("api") !== "stub" ? insightsScenario(params.get("state")) : null;
  const payrollRebuilding = params.get("payroll") === "rebuilding";
  /* `&section=payroll` renders the shipped Register over a scripted backend
     (see payrollPreview.ts). */
  const payroll = initialSection === "payroll" && !shellPreview && params.get("api") !== "stub"
    ? payrollScenario(payrollRebuilding ? "rebuilding" : params.get("state")) : null;
  /* `&section=evidence` renders the shipped Casefile over a scripted backend
     (see evidencePreview.ts). */
  const casefile = initialSection === "evidence" && !shellPreview && params.get("api") !== "stub" ? evidenceScenario(params.get("state")) : null;
  /* `&section=people&people-view=concerns` renders the shipped Concerns over a
     scripted backend (see concernsPreview.ts). */
  const concerns = initialSection === "people" && requestedPeopleView && !shellPreview && params.get("api") !== "stub" ? concernScenario(params.get("state")) : null;
  const dark = (initialSection === "people" || queue || daybook || payroll || casefile || signal || docketPage) && params.get("theme") === "dark";
  useEffect(() => {
    if (!dark) return;
    const root = document.documentElement;
    const previous = root.dataset.theme;
    root.dataset.theme = "dark";
    return () => {
      if (previous) root.dataset.theme = previous;
      else {
        delete root.dataset.theme;
      }
    };
  }, [dark]);
  function refreshTasks() {
    setRequestedState(value => value === "loading" || value === "error" ? "dense" : value);
    setRevision(value => value + 1);
  }
  const state = requestedState === "empty" ? "empty" : requestedState === "sparse" ? "sparse" : "dense";
  const ottoState = params.get("otto") ?? "";
  const requestedSettings = params.get("settings");
  const settingsState: AdminOttoFollowFixtureScenario = ADMIN_OTTO_FOLLOW_SCENARIOS.find((state) => state === requestedSettings) ?? "all";
  const settingsAccount = params.get("settings-account") === "two" ? "two" : "one";
  const [followFixture] = useState(() => createAdminOttoFollowFixture({
    account: settingsAccount,
    scenario: settingsState,
    persist: true,
    reset: params.get("settings-reset") === "1",
  }));
  const [followScope] = useState(() => ({
    ...SCOPE,
    userId: settingsAccount === "two" ? "user-preview-two" : SCOPE.userId,
  }));
  const stubApi = params.get("api") === "stub";
  const [section, setSection] = useState<AdminSection>(initialSection);
  const [focus, setFocus] = useState<AdminSectionFocus>(() => {
    const reportId = params.get("report")?.trim();
    const recapId = params.get("recap");
    const personId = params.get("person")?.trim();
    if (initialSection === "people") return { peopleView: requestedPeopleView, ...(personId ? { personId } : {}) };
    if (requestedPeopleView) return { peopleView: requestedPeopleView };
    if (initialSection === "tasks" && (recapId || params.get("view") === "recaps")) {
      return { taskRecordView: "recaps", ...(recapId ? { recapId } : {}) };
    }
    if (initialSection === "evidence") return {
      ...(personId ? { personId } : {}),
      ...(params.get("source") ? { evidenceSource: params.get("source")! } : {}),
      ...(params.has("disputed") ? { evidenceCorrection: "disputed" as const } : {}),
      ...(params.get("date") ? { evidenceDate: params.get("date")! } : {}),
      ...(params.get("view") === "recaps" ? { evidenceTab: "recaps" as const } : {}),
    };
    if (initialSection === "insights" && personId) return { personId };
    if (initialSection !== "review") return {};
    return {
      ...(reportId ? { reportId } : {}),
      ...(personId ? { personId } : {}),
    };
  });
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const [ottoOpen, setOttoOpen] = useState(!!ottoState);
  const [ottoTab, setOttoTab] = useState<"chat" | "recaps">(ottoState && ottoState !== "chat" && ottoState !== "evidence" ? "recaps" : "chat");
  const [ottoTabRequest, setOttoTabRequest] = useState<{ tab: "chat" | "recaps"; token: number }>({ tab: "chat", token: 0 });
  const [ottoConversation, setOttoConversation] = useState<string | null>(null);
  const [ottoDraft, setOttoDraft] = useState("");
  const [ottoResetToken, setOttoResetToken] = useState(0);
  const [fixtureActions, setFixtureActions] = useState<AdminOttoPendingAction[]>(() => FIXTURE_ACTIONS.map((action) => ({ ...action })));
  const fixtureWorkflow = {
    id: "admin-fixture-workflow",
    steps: fixtureActions.map((pendingAction, index) => ({ index, label: pendingAction.display?.title ?? pendingAction.summary, status: "ready" as const, pendingAction })),
  };
  const inboxFixture = async (input: { cursor?: string; limit?: number } = {}) => {
    if (ottoState === "loading") return new Promise<never>(() => undefined);
    if (ottoState === "error") throw new Error("The reviewed-recap inbox could not be reached.");
    if (ottoState === "slow") await new Promise((resolve) => setTimeout(resolve, 1_800));
    const empty = ottoState === "empty" || state === "empty";
    return fixtureInboxPage({
      count: empty ? 0 : 2,
      total: empty ? 0 : ottoState === "multiple" ? 25 : 2,
      nextCursor: empty || ottoState !== "multiple" || input.cursor ? null : "fixture-next-page",
      unread: empty ? 0 : 2,
      offset: input.cursor ? 2 : 0,
    });
  };
  useEffect(() => {
    if (toastFixture !== "stack") return;
    notificationsApi.persistent(
      "preview-update",
      "Version 0.5.30 is ready to download now, or later from Settings.",
      "Update 0.5.30 is ready",
      "info",
      {
        actions: [
          { label: "Download update", kind: "primary", onClick: () => undefined },
          { label: "Later", kind: "quiet", onClick: () => notificationsApi.clearPersistent("preview-update") },
        ],
      },
    );
    notificationsApi.persistent(
      "preview-recap",
      "1 recap is waiting in the administration inbox.",
      "Reviewed recap ready",
      "info",
      {
        icon: "otto",
        actions: [
          { label: "Listen", kind: "primary", onClick: () => undefined },
          { label: "View recaps", kind: "quiet", onClick: () => undefined },
        ],
      },
    );
    notificationsApi.success("The workspace confirmed the task update.", "Task updated");
    return () => {
      notificationsApi.clearPersistent("preview-update");
      notificationsApi.clearPersistent("preview-recap");
    };
  }, [notificationsApi, toastFixture]);

  const fixtureTransport = {
    ...ADMIN_FIXTURE_TRANSPORT,
    send: ottoState === "evidence"
      ? async (input: { conversationId: string | null; text: string }) => {
        const source = /\bworktivity\b/i.test(input.text) ? "worktivity" : /\bghl\b/i.test(input.text) ? "ghl" : "github";
        const person = { id: "fixture-david", displayName: "Synthetic David", active: true, timezone: "UTC" };
        const empty = source === "ghl";
        const result: AdminRead = {
          kind: "records", evidenceSource: source, people: [person],
          windows: [{ personId: person.id, from: "2026-11-13", through: "2026-11-19", timezone: "UTC" }],
          page: {
            items: empty ? [] : [{ id: `fixture-${source}`, personId: person.id, source,
              localDate: "2026-11-17", occurredAt: "2026-11-17T17:00:00Z", recordUrl: "",
              text: source === "worktivity" ? "Worktivity attendance snapshot: off shift" : "Performed: Pushed to the sample repository" }],
            total: empty ? 0 : 1, asOf: "2026-11-19T15:00:00Z", nextCursor: null,
            coverage: [source === "worktivity" ? "Latest retained attendance observation per local day." : "Retained provider evidence only."],
          },
        };
        return { conversationId: input.conversationId ?? "admin-fixture-evidence", turnId: crypto.randomUUID(),
          reply: "Here is the retained evidence for Synthetic David.", result, contextVersion: 1 };
      }
      : ottoState === "cards" || ottoState === "partial"
      ? async (input: { conversationId: string | null; text: string }) => ({
          conversationId: input.conversationId ?? "admin-fixture-conversation",
          turnId: `admin-fixture-cards-${input.text.length}`,
          reply: ottoState === "partial" ? "Example Task 1 was created. Example Task 2 still needs attention." : "Both tasks are ready to review.",
          result: null,
          workflow: { ...fixtureWorkflow, steps: ottoState === "partial"
            ? [{ ...fixtureWorkflow.steps[0], status: "recorded" as const, pendingAction: { ...fixtureWorkflow.steps[0].pendingAction!, status: "recorded" as const }, message: "Task created" },
              { ...fixtureWorkflow.steps[1], pendingAction: { ...fixtureWorkflow.steps[1].pendingAction!, status: "unknown" as const } }]
            : fixtureWorkflow.steps },
          contextVersion: 1,
        })
      : ottoState === "mixed"
        ? async (input: { conversationId: string | null; text: string }) => ({
            conversationId: input.conversationId ?? "admin-fixture-conversation",
            turnId: "admin-fixture-mixed",
            reply: "I found the team's open tasks and prepared one change.",
            result: null,
            workflow: { id: "admin-fixture-mixed", steps: [
              { index: 0, label: "Tasks", status: "recorded" as const, result: { kind: "tasks" as const, page: { items: [{ id: "fixture-task", title: "Review onboarding copy", assignees: [FIXTURE_REVIEWED_RECAP.person], parentId: null, createdDate: "2026-10-20", effectiveDueDate: "2026-11-05", status: "open" as const, recordUrl: `/work-os/admin/tasks?task=fixture-task` }], nextCursor: null, total: 1, asOf: "2026-11-04T12:00:00Z", coverage: ["Open tasks"] }, people: [FIXTURE_REVIEWED_RECAP.person] } },
              { index: 1, label: "Example Task 1", status: "ready" as const, pendingAction: fixtureActions[0] },
            ] },
            contextVersion: 1,
          })
        : ADMIN_FIXTURE_TRANSPORT.send,
    confirm: async (action: AdminOttoPendingAction) => {
      const next: AdminOttoPendingAction = { ...action, status: "recorded", recordUrl: "/work-os/admin/tasks?task=fixture-task" };
      setFixtureActions((current) => current.map((entry) => entry.previewId === action.previewId ? { ...entry, status: "recorded" } : entry));
      return next;
    },
    status: async (action: AdminOttoPendingAction) => action,
    inbox: inboxFixture,
  };
  const staleOnce = useRef(true);
  const fixtureSpeak = ottoState === "stale"
    ? async (input: { intervalId: string; reviewKey: string; voice?: string }) => {
        if (staleOnce.current) {
          staleOnce.current = false;
          throw new AdminOttoSpeechChangedError("This recap changed.", FIXTURE_CONFIRMED_RECAP);
        }
        return adminFixtureSpeak(input);
      }
    : adminFixtureSpeak;
  const audio = useAdminOttoRecapAudio({
    scope: SCOPE,
    epoch: 1,
    voice: "Kore",
    enabled: true,
    speak: fixtureSpeak,
    onListened: async () => undefined,
  });
  // The standalone page has no App shell to install the main broker, so it
  // installs the same local requester/broker pair. Audio is still the shipped
  // synthetic sample; nothing reaches a provider.
  useEffect(() => {
    const local = createLocalAudioBus();
    const broker = createOttoAudioBroker({ local });
    const requester = createOttoAudioRequester({ windowId: "main", bus: local });
    void broker.start();
    const uninstall = installOttoAudioRequester(requester);
    return () => {
      uninstall();
      requester.dispose();
      void broker.stop();
    };
  }, []);
  // The Admin tab resolves inside this preview; the Employee rows belong to
  // the employee workspace, which this page does not mount, so those actions
  // only close the panel and stay honest no-ops here.
  const openRecaps = () => {
    setOttoTab("recaps");
    setOttoTabRequest((current) => ({ tab: "recaps", token: current.token + 1 }));
    setOttoOpen(true);
  };
  const prototype = useOverviewPreview(params, openRecaps);
  /* `?preview-admin&section=overview` renders the shipped Dispatch page over a
     scripted backend (see dispatchPreview.ts). The earlier studies stay behind
     `&original`, `&triage` and `&paper=`. */
  const desk = !prototype && !stubApi && !shellPreview && initialSection === "overview" ? dispatchScenario(params.get("state")) : null;
  const deskRecord = useMemo(() => desk ? previewOverview(desk) : null, [desk]);
  /* `&section=tasks` does the same for Tasks & Recaps (see docketPreview.ts).
     The earlier study stays behind `&queue`. */
  const docket = desk || docketPage ? docketScenario(docketPage ? params.get("state") : null) : null;
  // Install while rendering, before the page's first read; the effect owns removal.
  const deskBackend = useRef<(() => void) | null>(null);
  const install = () => {
    const removers = [desk ? installDispatchPreview(desk) : null, docket ? installDocketPreview(docket) : null, daybook ? installDaybookPreview(daybook) : null,
      payroll ? installPayrollPreview(payroll) : null, casefile ? installEvidencePreview(casefile) : null, signal ? installInsightsPreview(signal) : null, concerns ? installConcernsPreview(concerns, () => setConcernsResolved((count) => count + 1)) : null];
    return () => { for (const remove of removers.reverse()) remove?.(); };
  };
  if ((desk || docket || daybook || payroll || casefile || signal || concerns) && !deskBackend.current) deskBackend.current = install();
  useEffect(() => {
    if ((desk || docket || daybook || payroll || casefile || signal || concerns) && !deskBackend.current) deskBackend.current = install();
    return () => { deskBackend.current?.(); deskBackend.current = null; };
  }, [desk, docket, daybook, payroll, casefile, signal, concerns]);
  /** Reports answer from the scripted backend, never from a seed. */
  const releaseDaybookReads = () => {
    if (!daybook) return;
    for (const key of ["reports", "report-evidence", "report-intervals"]) queryClient.removeQueries({ queryKey: ["work-os", "admin", key] });
  };
  /** Tasks and recaps answer from the scripted backend, never from a seed. */
  const releaseDocketReads = () => {
    if (!docket) return;
    for (const key of ["tasks", "task", "people", "projects", "intervals"]) queryClient.removeQueries({ queryKey: ["work-os", "admin", key] });
  };
  /** Evidence answers from the scripted backend, never from a seed. */
  const releaseEvidenceReads = () => {
    if (!casefile) return;
    for (const key of ["evidence", "intervals", "people", "connections", "github", "ghl"]) queryClient.removeQueries({ queryKey: ["work-os", "admin", key] });
  };
  /** Insights and the records it opens answer from the scripted backend. */
  const releaseSignalReads = () => {
    if (!signal) return;
    for (const key of ["insights", "reports", "evidence", "tasks", "task", "people", "person"]) queryClient.removeQueries({ queryKey: ["work-os", "admin", key] });
  };
  function navigate(next: AdminSection, target?: AdminSectionFocus) {
    // The preview has no connected session. Re-prime the seeded reads before
    // entering another section, even after a long pause on the Overview.
    if (prototype?.snapshot && next !== section) {
      seedAdminFixtures(queryClient, state, initialSection === "people");
      seedOverviewRecords(queryClient, prototype.snapshot);
    }
    if (deskRecord && next !== section) {
      const kept = queryClient.getQueryData(adminKeys.overview(todayIso()));
      seedAdminFixtures(queryClient, state);
      seedOverviewRecords(queryClient, deskRecord);
      queryClient.setQueryData(adminKeys.overview(todayIso()), kept);
      releaseDocketReads();
    }
    if (daybook && next !== section && next !== "review") {
      seedAdminFixtures(queryClient, state);
      releaseDaybookReads();
    }
    if (casefile && next !== section && next !== "evidence") seedAdminFixtures(queryClient, state);
    if (casefile && next !== section) releaseEvidenceReads();
    if (signal && next !== section && next !== "insights") {
      const kept = queryClient.getQueriesData({ queryKey: ["work-os", "admin", "insights"] });
      seedAdminFixtures(queryClient, state);
      releaseSignalReads();
      for (const [key, value] of kept) if (value !== undefined) queryClient.setQueryData(key, value);
    }
    setSection(next);
    setFocus(target ?? {});
    if (queue && next === "tasks") setTaskNavigation(value => value + 1);
  }
  const previewActive = Boolean(prototype);
  const previousSection = useRef(section);
  useEffect(() => {
    if (!previewActive || previousSection.current === section) return;
    previousSection.current = section;
    // A section link removes its trigger. Let a newly opened drawer keep
    // focus, otherwise resume keyboard navigation at the destination.
    if (document.activeElement === document.body) document.getElementById("work-os-main")?.focus();
  }, [previewActive, section]);
  const overview = adminPreviewOverview(state);
  const pendingReports = useMemo(() => daybook ? daybookReports(daybook).filter(row => row.status === "pending_review").length : null, [daybook]);
  if (pendingReports !== null) overview.counts.reportsPendingReview = pendingReports;
  const notifications: AdminNotifications = {
    ...adminPreviewNotifications(state),
    loading: false,
    error: null,
    open: notificationsOpen,
    onToggle: () => setNotificationsOpen((current) => !current),
    onClose: () => setNotificationsOpen(false),
    onSelect: () => setNotificationsOpen(false),
    onOpenMemory: () => setNotificationsOpen(false),
    onOpenRecap: () => setNotificationsOpen(false),
    onOpenOverdue: () => setNotificationsOpen(false),
    onRetry: () => undefined,
    defaultTab: "admin",
    admin: {
      overview: prototype ? prototype.snapshot : deskRecord ?? overview,
      loading: prototype?.loading ?? false,
      error: prototype?.error ?? null,
      concerns: desk ? previewConcerns(desk) : adminPreviewConcernSummary(state),
      concernsLoading: false,
      concernsError: null,
      onRetryConcerns: () => undefined,
      onAcknowledgeConcerns: () => {
        const current = queryClient.getQueryData<AdminConcernSummary>(adminKeys.concernSummary());
        if (!current) return;
        queryClient.setQueryData(adminKeys.concernSummary(), {
          ...current,
          unread: 0,
          acknowledgedAt: new Date().toISOString(),
        });
      },
      onRetry: prototype?.refresh ?? (() => undefined),
      onNavigate: (next, nextFocus) => {
        navigate(next, nextFocus);
        setNotificationsOpen(false);
      },
    },
  };
  const previewSnapshot = prototype?.snapshot;
  useMemo(() => {
    if (requestedState === "loading" && !params.has("triage") && !params.has("paper") && !docketPage && !daybook && !payroll && !casefile && !signal && !concerns) return;
    seedAdminFixtures(queryClient, state, initialSection === "people");
    if (deskRecord) {
      seedOverviewRecords(queryClient, deskRecord);
      // The page must earn its own snapshot from the scripted backend.
      queryClient.removeQueries({ queryKey: ["work-os", "admin", "overview"] });
    }
    releaseDocketReads();
    releaseDaybookReads();
    releaseEvidenceReads();
    releaseSignalReads();
    if (concerns) queryClient.removeQueries({ queryKey: ["work-os", "admin", "concerns", "list"] });
    if (previewSnapshot) seedOverviewRecords(queryClient, previewSnapshot);
    if (!payroll) seedPayrollPreview(queryClient, PREVIEW_SESSION, state === "empty", { rebuilding: payrollRebuilding });
  }, [payrollRebuilding, queryClient, requestedState, revision, state, params, previewSnapshot, deskRecord]);
  useEffect(() => {
    if (!stubApi) return;
    setDebugSession({
      token: "preview-local",
      expiresAt: new Date(Date.now() + 3_600_000).toISOString(),
      organizationId: "org-preview",
      apiBase: "",
    });
    return () => setDebugSession(null);
  }, [stubApi]);
  const startChat = () => { setOttoConversation(null); setOttoDraft(""); setOttoResetToken((value) => value + 1); setOttoTab("chat"); setOttoTabRequest((current) => ({ tab: "chat", token: current.token + 1 })); setOttoOpen(true); };
  const page = (
    <>
      <AdminWorkspace
        overviewPreview={prototype && { content: prototype.render(navigate), refresh: prototype.refresh, busy: prototype.busy }}
        taskPreview={queue ? { refresh: refreshTasks, page: <TaskPreview
          key={taskNavigation} state={requestedState} retry={refreshTasks} initialId={focus.taskId ?? (taskNavigation ? null : params.get("task"))}
          initialView={focus.taskView ?? (taskNavigation ? null : params.get("view"))} initialPerson={focus.personId}
          initialRecapId={focus.taskRecordView === "recaps" ? focus.recapId ?? null : null}
          openEvidence={personId => navigate("evidence", { personId, evidenceSource: "ghl" })}
        /> } : undefined}
        writesDisabled={!!daybook || !!signal}
        session={PREVIEW_SESSION}
        notifications={notifications}
        concernSummary={desk ? desk === "loading" ? null : previewConcerns(desk) : concerns ? concernPreviewSummary(concerns, concernsResolved, adminPreviewConcernSummary("dense")) : adminPreviewConcernSummary(state)}
        section={section}
        focus={focus}
        onNavigate={navigate}
        onSwitchToEmployee={prototype || queue || daybook || signal ? undefined : () => undefined}
        onNewChat={startChat}
        onOpenOtto={() => { setOttoTab("chat"); setOttoTabRequest((current) => ({ tab: "chat", token: current.token + 1 })); setOttoOpen(true); }}
        onOpenRecaps={openRecaps}
        onSignOut={() => undefined}
        personalSettings={(
          <AdminOttoSettings
            key={`preview-follows:${followScope.userId}`}
            scope={followScope}
            transport={followFixture.transport}
          />
        )}
      />
      {ottoOpen ? (
        <AdminOttoChat
          scope={SCOPE}
          conversationId={ottoConversation}
          initialTab={ottoTab}
          tabRequest={ottoTabRequest}
          initialRecap={ottoState === "single" ? FIXTURE_REVIEWED_RECAP : null}
          initialDraft={ottoDraft}
          resetToken={ottoResetToken}
          onRecoveryChange={(recovery) => setOttoDraft(recovery.draft)}
          initialInbox={ottoState === "loading" || ottoState === "error" ? null : fixtureInboxPage({
            count: ottoState === "empty" || state === "empty" ? 0 : 2,
            total: ottoState === "empty" || state === "empty" ? 0 : ottoState === "multiple" ? 25 : 2,
            nextCursor: ottoState === "multiple" ? "fixture-next-page" : null,
            unread: ottoState === "empty" || state === "empty" ? 0 : 2,
          })}
          arrival={ottoState === "single"
            ? { count: 1, unread: 1, eventIds: [FIXTURE_REVIEWED_RECAP.eventId], recap: FIXTURE_REVIEWED_RECAP }
            : ottoState === "multiple"
              ? { count: 3, unread: 3, eventIds: [], recap: null }
              : null}
          playback={audio.playback}
          recapUpdates={audio.recapUpdates}
          onListen={(recap) => void audio.listen(recap)}
          onStopListening={audio.stop}
          onOpenRecord={(url) => {
            const target = parseAdminRecordHref(url);
            if (!target) return;
            navigate(target.section, target.focus);
            setOttoOpen(false);
          }}
          transcriptionEnabled
          transcribe={async () => ({ text: "This preview has no microphone transcription; the draft was not sent." })}
          transport={{
            ...fixtureTransport,
            inbox: inboxFixture,
          }}
          onConversation={setOttoConversation}
          onClose={() => setOttoOpen(false)}
        />
      ) : null}
    </>
  );
  return (
    <WorkOsPortraits scope={SCOPE} transport={portraitFixtureTransport}>
      {frame ? frame({ page, section, navigate, chat: startChat, overview: prototype?.snapshot ?? overview }) : page}
    </WorkOsPortraits>
  );
}
