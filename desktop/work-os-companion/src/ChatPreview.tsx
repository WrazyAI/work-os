import { useMemo, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { SquarePen, X } from "lucide-react";
import { ProgressComposer, AttendanceConfirmation } from "./App";
import { CompanionViewSwitch } from "./adminOtto/CompanionViewSwitch";
import { PlanningSession, type PlanningInterpretation } from "./PlanningSession";
import { workOsKeys } from "./queryClient";
import type { ActivityInterval } from "./types";
import type { RecapNextStepsMoment } from "./RecapNextStepsCard";
import { ChatTabs, ChatTurn, ChatWelcome, ConversationSurface, WorkOsPromptBar, workOsChatCommands } from "./WorkOsChat";
import { AvatarThinking } from "./AvatarThinking";
import { NavigateButton } from "./NavigateButton";
import { ApprovalFlow, ApprovalResults } from "./ApprovalFlow";
import { TaskSelectionCard } from "./TaskSelectionCard";
import { NotificationFlyouts } from "./NotificationFlyouts";
import { WhatsNewModal } from "./WhatsNewModal";
import { displayUpdateVersion } from "./updater";
import { changelogHistory, updateInstalledCopy } from "./whatsNew";
import CHANGELOG_RAW from "../CHANGELOG.md?raw";
import { MascotPet } from "./MascotPet";
import { MascotMark } from "./chat/MascotMark";
import { MASCOT } from "./mascot";
import type { ProposedOperation, ToolCallResult } from "./interpretation";
import type { WorkOsConversationTurn } from "./vault";
import { TaskBatchCard } from "./TaskBatchCard";
import { VOICE_FAILURE_COPY, type VoiceInput, type VoiceState } from "./chat/voiceInput";

/** DEV-only visual review surface for the shared chat language
 * (design §25.11): the real in-app ProgressComposer plus a faithful
 * avatar-panel replica built from the same ChatTabs/WorkOsPromptBar
 * primitives. Never shipped; see main.tsx preview routes. */
export default function ChatPreview() {
  const params = new URLSearchParams(window.location.search);
  const isolate = params.get("isolate");
  if (isolate === "avatar") {
    return (
      <div style={{ width: "100vw", height: "100vh", overflow: "hidden" }}>
        <AvatarSection standalone />
      </div>
    );
  }
  if (isolate === "inapp") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 32, maxWidth: 860, padding: 24 }}>
        <InAppSection />
      </div>
    );
  }
  if (isolate === "tools") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 32, maxWidth: 860, padding: 24 }}>
        <InAppToolsSection />
      </div>
    );
  }
  if (isolate === "recovery") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 32, maxWidth: 860, padding: 24 }}>
        <CreateRecoverySection />
      </div>
    );
  }
  if (isolate === "whatsnew") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 32, maxWidth: 860, padding: 24 }}>
        <WhatsNewSection />
      </div>
    );
  }
  if (isolate === "batch") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 32, maxWidth: 860, padding: 24 }}>
        <BatchSection />
      </div>
    );
  }
  if (isolate === "voice") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 24, maxWidth: 860, padding: 24 }}>
        <VoiceSection width={Number(params.get("width")) || 760} only={params.get("state")} />
      </div>
    );
  }
  if (isolate === "attendance") {
    return <AttendanceSection kind={params.get("kind") === "exception" ? "exception" : "late"} />;
  }
/** DEV-only: the shared clock-in confirmation in its late-start and exception
 * variants. The late variant must warn and offer the action without a reason
 * field; the exception variant keeps its required reason. */
function AttendanceSection({ kind }: { kind: "late" | "exception" }) {
  const [reason, setReason] = useState("");
  return <div style={{ minHeight: "100vh", background: "#eef1eb" }}>
    <AttendanceConfirmation
      title={kind === "late" ? "Clock in late?" : "Confirm exception start"}
      description={kind === "late"
        ? "Your clock-in is after the scheduled start. You can still clock in; Work OS will note the late start."
        : "No scheduled shift can be started right now. Add a reason, and Work OS will start an exception session for today."}
      confirmLabel={kind === "late" ? "Clock in anyway" : "Confirm clock-in"}
      busy={false}
      reason={kind === "exception" ? {
        label: "Reason for the exception",
        value: reason,
        required: true,
        placeholder: "What happened, and what are you starting on?",
        onChange: setReason,
      } : undefined}
      onCancel={() => undefined}
      onConfirm={() => undefined}
    />
  </div>;
}

/** DEV-only: a persisted conversation that contains a stored double-save (the
 * live turn and its persisted twin), used to verify that history renders one
 * turn with its card and that the duplicate heals at render. */
function HistorySection() {
  const operation = { op: "display_pending_tasks" as const, statement: "Show pending.", limit: 5, enabled: false };
  const toolResults = [{
    op: operation,
    status: "recorded" as const,
    message: "Pending tasks loaded.",
    data: { provider_result: { view: "pending" as const, tasks: [
      { id: "t-overdue", title: "Repair provider sync", state: "overdue", due_date: "2026-09-06" },
      { id: "t-today", title: "Ship the avatar review flow", state: "pending", due_date: "2026-09-07" },
    ] } },
  }];
  const assistantTurn = {
    id: "a-history-1",
    role: "assistant" as const,
    text: "Review the selected task completions before anything changes.",
    meta: "tasks shown",
    createdAt: "2026-09-17T18:20:00.000Z",
    operations: [operation],
    toolResults,
  };
  // The recorded-completion shape from production: the filed result carries
  // the proposal row, whose provider_result is jsonb `{}`. It must render the
  // action result alone — never an empty "No pending tasks" card (design §25.9).
  const completionOp = { op: "complete_task" as const, statement: "Employee confirmed completion of Repair provider sync.", taskId: "t-overdue", taskTitle: "Repair provider sync", proposalId: "p-history-1", enabled: false };
  const completionTurn = {
    id: "a-history-3",
    role: "assistant" as const,
    text: "I found the matching task and can propose checking it off for your approval.",
    meta: "1 proposed update",
    createdAt: "2026-09-17T18:21:00.000Z",
    operations: [completionOp],
    toolResults: [{
      op: completionOp,
      status: "recorded" as const,
      message: "Recorded. Provider confirmation follows the normal sync state.",
      data: { provider_result: {}, outcome: "applied" },
    }],
  };
  const composer = {
    input: "", open: true, panel: "update" as const, receipt: null, pending: "", busy: false,
    required: false, goal: "", goalProvenance: null, goalSuggestion: null, saveState: "saved" as const,
    onInput: noop, onOpen: noop, onOpenGoal: noop, onClose: noop, onSubmit: noop,
    onClassify: noop, onApplyGoal: noop,
  };
  return (
    <section aria-label="Persisted history preview" style={{ display: "grid", gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 14 }}>Persisted history with a stored double-save</h2>
      <ProgressComposer
        {...composer}
        history={[
          { id: "u-history-1", role: "user", text: "Can u show me a list of incomplete tasks from my todos?", createdAt: "2026-09-17T18:19:00.000Z" },
          assistantTurn,
          { ...assistantTurn, id: "a-history-2" },
          completionTurn,
        ]}
      />
    </section>
  );
}

  if (isolate === "avatar") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 32, maxWidth: 860, padding: 24 }}>
        <AvatarSection />
      </div>
    );
  }
  if (isolate === "history") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 32, maxWidth: 860, padding: 24 }}>
        <HistorySection />
      </div>
    );
  }
  if (isolate === "composer") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 32, maxWidth: 860, padding: 24 }}>
        <InAppSection />
      </div>
    );
  }
  if (isolate === "tools") {
    return (
      <div style={{ display: "flex", flexDirection: "column", gap: 32, maxWidth: 860, padding: 24 }}>
        <InAppToolsSection />
      </div>
    );
  }
  if (isolate === "orb") {
    return (
      <div style={{ minHeight: 300, padding: 28, background: "#dde3d8" }}>
        <div className="avatar-compact">
          {params.has("prompt") ? <button className="avatar-prompt-bubble"><strong>Quick check-in</strong><span>What changed since your last update?</span></button> : null}
          <span className="avatar-drag-surface" aria-hidden="true">•••</span>
          <button className="avatar-hide" aria-label="Hide companion" title="Hide companion"><X size={13} /></button>
          <button className="avatar-orb" aria-label={`Open ${MASCOT.name} companion`}>
            <MascotPet isolated agent={params.has("prompt") ? "needs-input" : "idle"} workday={params.has("prompt") ? "check-in-due" : "active"} className="avatar-pet" artClassName="avatar-pet-art" />
            <span className="avatar-badge" />
          </button>
          <span className="avatar-day-time" data-progress={55}>
            <i className="avatar-day-time-fill" style={{ clipPath: "inset(0 45% 0 0)" }} />
            <span className="avatar-day-time-label">3h 12m elapsed</span>
          </span>
        </div>
      </div>
    );
  }
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 32, maxWidth: 860, padding: 24 }}>
      <InAppSection />
      <InAppToolsSection />
      <AvatarSection />
    </div>
  );
}

/** DEV-only fixture: the post-approval next-steps moment inside the real
 * in-app Recaps sheet, including live accept/edit/skip/dismiss behavior. */
function previewNextStepsMoment(status: RecapNextStepsMoment["status"]): RecapNextStepsMoment {
  const ready = status === "ready" || status === "done";
  return {
    intervalId: "preview-interval-1",
    label: PREVIEW_INTERVALS[0]?.label ?? null,
    status,
    items: ready ? [
      {
        proposalId: "preview-step-1",
        operation: "complete_task",
        status: "pending",
        title: "Finish the rollout checklist",
        rationale: "The recap shows each checklist item was reviewed and verified.",
        taskId: "preview-task-1",
        editable: false,
      },
      {
        proposalId: "preview-step-2",
        operation: "create_task",
        status: "pending",
        title: "Verify the checkout test and confirm payment settings",
        rationale: "The recap notes the checkout flow was opened but does not show a completed test, so confirming the payment settings is still a concrete follow-up.",
        taskId: null,
        editable: true,
      },
    ] : [],
    states: {},
    failures: {},
    error: status === "failed" ? "The model timed out while drafting next steps." : null,
  };
}

/** Deterministic recap so the Focus tab's embedded interval stream renders
 * without a backend in the preview and TestSprite fixtures. */
const PREVIEW_INTERVALS: ActivityInterval[] = [{
  id: "preview-interval-1",
  windowStart: "2026-09-28T14:17:00.000Z",
  windowEnd: "2026-09-28T15:17:00.000Z",
  label: "2:17–3:17 PM",
  promptKind: "hourly_fallback",
  generationStatus: "ready",
  reviewStatus: "inferred",
  headline: "Implementation and verification in the Work OS codebase",
  detail: "Worked in VS Code with terminal verification, then inspected the companion UI in the browser.",
  employeeFeedback: null,
  failureReason: null,
  generatedAt: "2026-09-28T15:18:00.000Z",
  reviewedAt: null,
  evidenceExpired: false,
  evidenceCount: 2,
  evidence: [
    { summaryId: "preview-frame-1", capturedAt: "2026-09-28T14:20:00.000Z", visibleApp: "VS Code", frameSummary: "Editing the focus stream.", usedInModel: true, rawImageShown: true, selectionReason: "first+raw", retained: true },
    { summaryId: "preview-frame-2", capturedAt: "2026-09-28T15:10:00.000Z", visibleApp: "Google Chrome", frameSummary: "Checking the companion Tasks tab.", usedInModel: true, rawImageShown: false, selectionReason: "last", retained: true },
  ],
}];

function InAppSection() {
  const [requestedWorkspace, setRequestedWorkspace] = useState<string | null>(null);
  const params = new URLSearchParams(window.location.search);
  const showViewSwitch = params.has("view-switch");
  const focusParam = params.get("focus");
  const empty = params.has("empty");
  const nextStepsParam = params.get("next-steps");
  const activityDate = focusParam ? "2026-09-28" : null;
  const nextStepsTurnId = activityDate && nextStepsParam ? "preview-next-steps-turn" : null;
  // Seed before the stream mounts so its first render reads the fixture instead
  // of racing a real (unauthenticated) fetch into the error state. The stream
  // reads an infinite query, so the fixture carries its paged shape with one
  // older page still available, making the Load more edge reviewable.
  const fixtureClient = useMemo(() => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    if (activityDate) {
      const last = PREVIEW_INTERVALS[PREVIEW_INTERVALS.length - 1];
      const pages = {
        pages: [{
          date: activityDate,
          intervals: PREVIEW_INTERVALS,
          nextCursor: last ? `${last.windowEnd}|${last.id}` : null,
          total: PREVIEW_INTERVALS.length + 3,
        }],
        pageParams: [null],
      };
      client.setQueryData(workOsKeys.activityIntervals(activityDate), pages, { updatedAt: Date.now() });
      const unapproved = PREVIEW_INTERVALS.filter((interval) => interval.generationStatus === "ready" && interval.reviewStatus === "inferred");
      client.setQueryData([...workOsKeys.activityIntervals(activityDate), "inferred"], {
        pages: [{ date: activityDate, intervals: unapproved, nextCursor: null, total: unapproved.length }],
        pageParams: [null],
      }, { updatedAt: Date.now() });
    }
    return client;
  }, [activityDate]);
  const [input, setInput] = useState("");
  const [open, setOpen] = useState(() => !params.has("collapsed"));
  const [panel, setPanel] = useState<"update" | "goal">(focusParam ? "goal" : "update");
  const [goal, setGoal] = useState(focusParam === "empty" ? "" : "Ship a clear, dependable workday experience.");
  const [planningOpen, setPlanningOpen] = useState(false);
  const [planningSeed, setPlanningSeed] = useState<string | null>(null);
  // Offline stub so the first-goal handoff can be exercised without a backend.
  const previewInterpretation: PlanningInterpretation = {
    buildId: "preview-plan-build",
    rawIntent: planningSeed ?? goal,
    summary: "Ship the focus card and verify the Apply flow.",
    commitments: [{
      clientId: "preview-commitment-1",
      title: "Add the focus goal card",
      objective: "The dock Focus panel shows a goal card with an edit affordance once a goal is set.",
      successCriteria: ["The card renders with a pen action", "Apply saves the goal text only"],
      sourceRefs: [{ provider: "employee", type: "intent", id: "raw_intent", label: "Employee planning input" }],
      confidence: 0.9,
    }],
    clarifications: [],
    readiness: "ready",
  };
  const goalSuggestion = focusParam === "empty"
    ? { text: "From today’s tasks: ship the focus card and verify the flow.", taskIds: ["preview-task-1"] }
    : null;
  const [history, setHistory] = useState<WorkOsConversationTurn[]>(() => {
    if (empty) return [];
    // Relative times so the preview always demonstrates the session divider:
    // the opening marker plus a pause longer than twenty minutes.
    const base = Date.now() - 3 * 60 * 60 * 1000;
    const turns: WorkOsConversationTurn[] = [
      { id: "preview-1", role: "user", text: "Finished the chat revamp draft and started verification.", createdAt: new Date(base).toISOString() },
      { id: "preview-2", role: "assistant", text: "Nice — share what is left and I will turn it into records.", meta: "recorded", createdAt: new Date(base + 60_000).toISOString() },
      { id: "preview-3", role: "user", text: "Picking this back up after the review call.", createdAt: new Date(base + 2 * 60 * 60 * 1000).toISOString() },
      { id: "preview-4", role: "assistant", text: "Welcome back — I kept your place.", createdAt: new Date(base + 2 * 60 * 60 * 1000 + 60_000).toISOString() },
    ];
    if (!nextStepsTurnId || !nextStepsParam) return turns;
    const status = nextStepsParam === "failed" ? "failed" : nextStepsParam === "empty" ? "empty" : "ready";
    return [...turns, {
      id: nextStepsTurnId,
      role: "assistant",
      text: "Recap confirmed — while it's fresh, here's what could come next:",
      createdAt: new Date().toISOString(),
      nextSteps: previewNextStepsMoment(status),
    }];
  });
  const [recapToastEntryId, setRecapToastEntryId] = useState<string | null>(nextStepsTurnId);
  const [pending, setPending] = useState("");
  const [receipt, setReceipt] = useState<{
    text: string;
    message: string;
    kind: "material_progress" | "completion_claim" | "blocked" | "priority_change" | "new_task";
    createdAt: string;
  } | null>(null);
  return (
    <QueryClientProvider client={fixtureClient}>
    <section aria-label="In-app composer preview" style={{ display: "grid", gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 14 }}>In-app launcher</h2>
      {showViewSwitch ? <p role="status">{requestedWorkspace ? `Requested ${requestedWorkspace} workspace.` : "No workspace switch requested."}</p> : null}
      {/* Stand-in for the page content that remains in normal flow while the
          viewport-anchored launcher waits in the lower corner. */}
      <div aria-hidden="true" style={{ height: 200 }} />
      <ProgressComposer
        headerLeading={showViewSwitch ? <CompanionViewSwitch
          mode="employee"
          employeeAvailable
          adminAvailable
          // No live workspace owner here: report the request, not a switch.
          onSwitch={setRequestedWorkspace}
        /> : undefined}
        displayName="David Zahemen"
        input={input}
        open={open}
        panel={panel}
        pending={pending}
        receipt={receipt}
        history={history}
        onClearChat={() => {
          setHistory([]);
          setPending("");
          setReceipt(null);
        }}
        busy={false}
        required={false}
        goal={goal}
        goalProvenance="employee"
        goalSuggestion={goalSuggestion}
        saveState="saved"
        activityDate={activityDate}
        activityTimezone="UTC"
        recapNextStepsEntryId={recapToastEntryId}
        onDecideNextStep={(turnId, item, decision, edits) => setHistory((current) => current.map((turn) => {
          if (turn.id !== turnId || !turn.nextSteps) return turn;
          const state = decision === "skip" ? "skipped" as const : "applied" as const;
          const states = { ...turn.nextSteps.states, [item.proposalId]: state };
          const settled = turn.nextSteps.items.every((entry) => states[entry.proposalId] === "applied" || states[entry.proposalId] === "skipped");
          const nextSteps: RecapNextStepsMoment = {
            ...turn.nextSteps,
            items: turn.nextSteps.items.map((entry) => entry.proposalId === item.proposalId && edits?.name ? { ...entry, title: edits.name } : entry),
            states,
            status: settled ? "done" : turn.nextSteps.status,
          };
          return { ...turn, nextSteps };
        }))}
        onDismissRecapNextSteps={() => setRecapToastEntryId(null)}
        onRetryRecapNextSteps={() => setHistory((current) => current.map((turn) => turn.id === nextStepsTurnId ? { ...turn, nextSteps: previewNextStepsMoment("ready") } : turn))}
        onInput={setInput}
        onOpen={() => {
          setPanel("update");
          setOpen(true);
        }}
        onOpenGoal={() => setPanel("goal")}
        onClose={() => setOpen(false)}
        onSubmit={() => {
          const text = input.trim();
          if (!text) return;
          setHistory((current) => [...current, { id: `preview-${Date.now()}`, role: "user", text, createdAt: new Date().toISOString() }]);
          setPending(text);
          setReceipt(null);
          setInput("");
        }}
        onClassify={(kind) => {
          setReceipt({ text: pending, kind, message: `Recorded “${pending}” as ${kind.replaceAll("_", " ")} for today.`, createdAt: new Date().toISOString() });
          setPending("");
        }}
        onApplyGoal={(value) => {
          const firstGoal = !goal.trim();
          setGoal(value);
          if (firstGoal && value) {
            setPlanningSeed(value);
            setPlanningOpen(true);
          }
        }}
      />
      <PlanningSession
        open={planningOpen}
        plan={null}
        active={false}
        busy={false}
        seedInput={planningSeed ?? undefined}
        onClose={() => setPlanningOpen(false)}
        onInterpret={async () => previewInterpretation}
        onRefine={async () => previewInterpretation}
        onConfirm={async () => "saved" as const}
        loomEnabled={false}
      />
    </section>
    </QueryClientProvider>
  );
}

const noop = () => undefined;

/** Dev-only fixture for the uncertain-create recovery: the server flags an
 * unresolved task create and the result offers the clear-and-retry action. */
function CreateRecoverySection() {
  const [requested, setRequested] = useState<string | null>(null);
  const results: ToolCallResult[] = [
    {
      op: { op: "create_task", statement: "Add “Prepare companion handoff” to today.", taskTitle: "Prepare companion handoff", proposalId: "preview-create-unresolved", enabled: false },
      status: "failed",
      message: "A previous attempt may have created this task earlier but it is not listed yet. Retry to adopt it if it exists, or confirm nothing was created to clear the recorded attempt and file it once.",
      retryable: true,
      createResolution: "no_task_created",
    },
    {
      op: { op: "complete_task", statement: "Mark done: Repair provider sync", taskTitle: "Repair provider sync", proposalId: "preview-complete-retry", enabled: false },
      status: "failed",
      message: "Not filed. The server still shows this proposal as pending, so it is safe to retry.",
      retryable: true,
    },
  ];
  return (
    <section aria-label="Uncertain create recovery preview" style={{ display: "grid", gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 14 }}>Uncertain task create</h2>
      <ApprovalResults
        results={results}
        onRetry={(result) => setRequested(`${result.createResolution ? "Clear-and-retry" : "Retry"} requested for ${result.op.taskTitle ?? "update"}.`)}
      />
      {requested ? <p role="status" style={{ margin: 0, fontSize: 13 }}>{requested}</p> : null}
    </section>
  );
}

/** DEV-only review surface for the post-install announcement (design §19.8):
 * the success flyout plus the changelog modal it opens. */
function WhatsNewSection() {
  const [open, setOpen] = useState(false);
  const [requested, setRequested] = useState<string | null>(null);
  // The newest logged release stands in for the installed build, so the modal
  // previews real notes and the history's installed tag.
  const version = changelogHistory(CHANGELOG_RAW)[0]?.version ?? "0.0.0";
  const history = changelogHistory(CHANGELOG_RAW, version);
  const bullets = history[0]?.bullets ?? [];
  const copy = updateInstalledCopy(version);
  return (
    <section aria-label="Post-update announcement preview" style={{ display: "grid", gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 14 }}>Post-update announcement</h2>
      <NotificationFlyouts
        notifications={[{
          id: "whatsnew",
          tone: "success",
          title: copy.title,
          message: copy.message,
          persistence: "persistent",
          persistenceKey: "preview-whatsnew",
          actions: [
            { label: copy.changelogLabel, kind: "primary", onClick: () => { setRequested(`Changelog opened for ${displayUpdateVersion(version)}.`); setOpen(true); } },
            { label: copy.dismissLabel, kind: "quiet", onClick: () => setRequested("Announcement dismissed.") },
          ],
        }]}
        onDismiss={() => undefined}
      />
      {open && <WhatsNewModal
        displayVersion={displayUpdateVersion(version)}
        bullets={bullets}
        history={history}
        onClose={() => setOpen(false)}
      />}
      {requested ? <p role="status" style={{ margin: 0, fontSize: 13 }}>{requested}</p> : null}
    </section>
  );
}

function InAppToolsSection() {
  const operations = [
    { op: "complete_task" as const, statement: "Employee confirmed completion of Repair provider sync.", taskId: "t-overdue", taskTitle: "Repair provider sync", proposalId: "p-1", enabled: true },
    { op: "complete_task" as const, statement: "Employee confirmed completion of Ship the avatar review flow.", taskId: "t-today", taskTitle: "Ship the avatar review flow", proposalId: "p-2", enabled: true },
    { op: "display_pending_tasks" as const, statement: "Show pending.", limit: 5, enabled: false },
  ];
  const composer = {
    input: "", open: true, panel: "update" as const, receipt: null, history: [], busy: false,
    required: false, goal: "", goalProvenance: null, goalSuggestion: null, saveState: "saved" as const,
    onInput: noop, onOpen: noop, onOpenGoal: noop, onClose: noop, onSubmit: noop,
    onClassify: noop, onApplyGoal: noop,
  };
  return (
    <section aria-label="In-app tool surfaces preview" style={{ display: "grid", gap: 12 }}>
      <h2 style={{ margin: 0, fontSize: 14 }}>In-app thinking trace</h2>
      <ProgressComposer
        {...composer}
        pending="Show my pending tasks and finish the sync repair"
        interpretation={{ status: "loading", operations: [], taskOptions: [] }}
        thinking={{ stages: [{ label: "Sending your update" }, { label: "Filing proposals" }], active: 1, startedAt: Date.now() - 2400 }}
      />
      <h2 style={{ margin: 0, fontSize: 14 }}>In-app sending state</h2>
      <ProgressComposer
        {...composer}
        pending="Send this before the trace starts"
        interpretation={{ status: "loading", operations: [], taskOptions: [] }}
      />
      <h2 style={{ margin: 0, fontSize: 14 }}>In-app tool cards</h2>
      <ProgressComposer
        {...composer}
        pending="Review the selected task completions before anything changes."
        interpretation={{
          status: "ready",
          operations,
          taskOptions: [],
          reply: "Review the selected task completions before anything changes.",
          results: [{
            op: operations[2]!, status: "recorded", message: "Pending tasks loaded.",
            data: { provider_result: { view: "pending", tasks: [
              { id: "t-9", title: "Document release evidence", description: "Capture the screenshots and validation states.", due_date: null, project_name: "Work OS", state: "pending" },
              { id: "t-10", title: "Repair provider sync", description: "Verify the task readback before release.", due_date: "2026-09-06", project_name: "Platform", state: "overdue" },
              { id: "t-11", title: "Prepare companion handoff", due_date: "2026-09-11", project_name: "Desktop", state: "pending" },
            ] } },
          }],
        }}
        toolContext={{ shiftDate: "2026-09-07", personId: null, promptKind: "optional" }}
      />
      <h2 style={{ margin: 0, fontSize: 14 }}>In-app filing outcomes</h2>
      <ProgressComposer
        {...composer}
        pending="File these two completions"
        interpretation={{
          status: "ready",
          operations: [
            { op: "complete_task" as const, statement: "Employee confirmed completion of Repair provider sync.", taskId: "t-overdue", taskTitle: "Repair provider sync", enabled: false, failure: "That task is no longer in your task list. Refresh and try again." },
            { op: "complete_task" as const, statement: "Employee confirmed completion of Ship the avatar review flow.", taskId: "t-today", taskTitle: "Ship the avatar review flow", enabled: false, failure: "That task is not assigned to you." },
          ],
          taskOptions: [],
          reply: "I could not file either completion.",
        }}
      />
      <ProgressComposer
        {...composer}
        pending="File the completions I selected"
        interpretation={{
          status: "ready",
          operations: [
            { op: "complete_task" as const, statement: "Employee confirmed completion of Repair provider sync.", taskId: "t-overdue", taskTitle: "Repair provider sync", proposalId: "p-partial", enabled: true },
            { op: "complete_task" as const, statement: "Employee confirmed completion of Document release evidence.", taskId: "t-11", taskTitle: "Document release evidence", enabled: false, failure: "That task is no longer in your task list. Refresh and try again." },
          ],
          taskOptions: [],
          reply: "One completion is ready for review; the other task left your list.",
        }}
      />
    </section>
  );
}

const AVATAR_TASKS = [
  {
    id: "t-overdue",
    title: "Repair provider sync",
    dueDate: "2026-09-06",
    state: "overdue" as const,
    subtaskTotal: 3,
    subtaskCompleted: 1,
    subtasks: [
      { id: "t-overdue-1", title: "Reproduce the stale mirror", completed: true },
      { id: "t-overdue-2", title: "Patch the provider refresh", completed: false },
      { id: "t-overdue-3", title: "Verify with a second device", completed: false },
    ],
  },
  { id: "t-today", title: "Ship the avatar review flow", dueDate: "2026-09-07", state: "pending" as const },
  { id: "t-open", title: "Document release evidence", dueDate: null, state: "pending" as const },
];

function AvatarSection({ standalone = false }: { standalone?: boolean }) {
  const [tab, setTab] = useState<"chat" | "tasks">("chat");
  const [input, setInput] = useState("");
  const [entries, setEntries] = useState<Array<{ id: string; text: string }>>([]);
  const empty = new URLSearchParams(window.location.search).has("empty");
  const working = new URLSearchParams(window.location.search).has("working");
  return (
    <section aria-label="Avatar panel preview" style={{ display: "grid", gap: standalone ? 0 : 12, width: standalone ? "100%" : undefined, height: standalone ? "100%" : undefined }}>
      {!standalone && <h2 style={{ margin: 0, fontSize: 14 }}>Floating companion panel</h2>}
      <ConversationSurface surface="floating" ariaLabel={`${MASCOT.name} companion preview`} className="avatar-panel" style={{ width: "min(400px, 100%)", height: 620 }}>
        <header className="avatar-head">
          <div className="avatar-head-row">
            <div className="avatar-drag-zone">
              <div className="avatar-title">
                <span className="avatar-head-mark avatar-otto-mark" aria-hidden="true"><MascotMark pose="focus" /></span>
                <div className="avatar-head-copy">
                  <strong title="On shift · September 7">
                    <span className="avatar-head-shift">On shift · 2h 14m</span>
                  </strong>
                </div>
              </div>
            </div>
            <div className="avatar-nav">
              <ChatTabs
                tabs={[
                  { id: "chat", label: "Chat" },
                  { id: "tasks", label: "Recaps", count: AVATAR_TASKS.length },
                ]}
                active={tab}
                onSelect={(id) => setTab(id as "chat" | "tasks")}
                ariaLabel="Companion view"
              />
            </div>
            <div className="avatar-head-actions">
              <button className="avatar-icon" aria-label="New conversation" title="New conversation">
                <SquarePen size={15} aria-hidden="true" />
              </button>
              <button className="avatar-icon" aria-label="Collapse companion" title="Collapse companion">
                <X size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        </header>
         <div className="conversation-scroll-region">
         {tab === "tasks" ? (
           <div className="avatar-chat">
            <TaskSelectionCard
              title="Open tasks"
              tasks={AVATAR_TASKS}
              onMarkSelectedDone={() => undefined}
              emptyTitle="No open tasks"
              emptyMessage="Tasks waiting to be completed will appear here."
            />
          </div>
        ) : (
          <div className="avatar-chat workos-thread">
            {empty ? <ChatWelcome displayName="David Zahemen" seed="floating:2026-09-07" /> : <>
              <section className="avatar-context check_in" aria-label="Check-in due">
                <strong>Check-in due</strong>
                <small>Your last recorded update was at 3:06 PM. What's changed since then?</small>
              </section>
              <ChatTurn role="assistant" text="Share an update, or tell me to create, complete, or block tasks." />
              <ChatTurn role="user" text="Show my pending tasks" />
              <ChatTurn role="assistant" text="Here are your open tasks. Viewing never needs approval.">
                  <TaskSelectionCard
                    title="Pending tasks"
                    tasks={AVATAR_TASKS}
                    onMarkSelectedDone={() => undefined}
                    maxHeight={250}
                    emptyTitle="No pending tasks"
                    emptyMessage="Tasks waiting to be completed will appear here."
                  />
                  <div className="chat-operations">
                    <ApprovalFlow
                      operations={[
                        { op: "complete_task", statement: "Finished the sync repair.", taskId: "t-overdue", taskTitle: "Repair provider sync", proposalId: "preview-approval-1", enabled: true },
                        { op: "record_progress", statement: "Documented release evidence.", taskId: "t-open", taskTitle: "Document release evidence", proposalId: "preview-approval-2", enabled: true },
                      ]}
                      context={{ shiftDate: "2026-09-07", personId: null, promptKind: "optional" }}
                      onSubmit={() => undefined}
                    />
                    <NavigateButton page="review" statement="Your EOD draft is due at 8 PM." onNavigate={() => undefined} />
                  </div>
              </ChatTurn>
              {entries.map((entry) => (
                <ChatTurn key={entry.id} role="user" text={entry.text} />
              ))}
              {working && (
                <ChatTurn role="assistant" variant="tool">
                  <AvatarThinking
                    stages={[{ label: "Reading today's context" }, { label: "Matching your tasks", detail: "3 open" }, { label: "Drafting proposals" }]}
                    active={1}
                    startedAt={Date.now() - 1800}
                    activeLabel="Thinking"
                  />
                </ChatTurn>
              )}
            </>}
          </div>
         )}
         </div>
         <footer className="avatar-composer-v2 px-2.5 pb-2.5 pt-2">
          <WorkOsPromptBar
            value={input}
            onChange={setInput}
            onSend={() => {
              const text = input.trim();
              if (!text) return;
              setEntries((current) => [...current, { id: `preview-${current.length}`, text }]);
              setInput("");
            }}
            placeholder="Share an update or instruct the assistant…"
            ariaLabel="Share an update or instruct the assistant"
            canSend={!!input.trim()}
            commands={workOsChatCommands({ eod: () => undefined }).map((command) =>
              command.key === "focus" ? { ...command, insert: "Focus: " } : command,
            )}
            sendLabel="Send update"
          />
        </footer>
      </ConversationSurface>
    </section>
  );
}

/** DEV-only: the grouped batch card in all three states — awaiting a decision,
 * after a partial failure, and after every item filed. Used for the visual and
 * interaction review of the multi-task tools (design §25.10.2). */
function BatchSection() {
  const [liveResult, setLiveResult] = useState<ToolCallResult | undefined>();
  const [liveMessage, setLiveMessage] = useState("");
  const context = { shiftDate: "2026-09-18", personId: "person-1", promptKind: "optional" };
  const addBatch = {
    op: "multi_task_add" as const,
    statement: "Add the launch checklist.",
    enabled: true,
    batchId: "batch-preview-add",
    tasks: [
      {
        clientId: "t1",
        title: "Draft the launch plan",
        description: "Cover scope, owners, and the rollout order.",
        subtasks: [
          { clientId: "s1", title: "Collect inputs from each team" },
          { clientId: "s2", title: "Circulate the draft for review", description: "Two working days ahead." },
        ],
      },
      { clientId: "t2", taskId: "t-1", displayTitle: "Ship the debug window fixture", subtasks: [{ clientId: "s3", title: "Verify the debug window fixture" }] },
    ],
  };
  const editBatch = {
    op: "multi_task_edit" as const,
    statement: "Move the release work on.",
    enabled: true,
    batchId: "batch-preview-edit",
    tasks: [
      { clientId: "t1", taskId: "t-1", title: "Ship the debugger fix (final)", taskGroupId: "col-done", fromStatus: "In review", toStatus: "Done", subtasks: [] },
      { clientId: "t2", taskId: "t-2", completed: true, subtasks: [] },
      { clientId: "t3", taskId: "t-3", title: "Package the Windows installer", subtasks: [] },
    ],
  };
  const partial = {
    op: addBatch,
    status: "failed" as const,
    message: "3 of 4 changes were filed. 1 still needs attention.",
    retryable: true,
    data: {
      batch: {
        results: [
          { proposal_id: "p1", client_id: "t1", parent_client_id: null, operation: "create_task", status: "applied", outcome: "applied", message: "Recorded." },
          { proposal_id: "p2", client_id: "s1", parent_client_id: "t1", operation: "add_subtask", status: "applied", outcome: "applied", message: "Recorded." },
          { proposal_id: "p3", client_id: "s2", parent_client_id: "t1", operation: "add_subtask", status: "applied", outcome: "applied", message: "Recorded." },
          { proposal_id: "p4", client_id: "s3", parent_client_id: "t-1", operation: "add_subtask", status: "failed", outcome: "failed", message: "The task changed after this proposal was drafted. Create a new proposal from the current task state." },
        ],
      },
    },
  };
  const archiveBatch = {
    op: "multi_task_archive" as const,
    statement: "Archive the finished release work.",
    enabled: true,
    batchId: "batch-preview-archive",
    tasks: [
      { clientId: "t1", taskId: "t-1", subtasks: [] },
      { clientId: "t2", taskId: "t-2", subtasks: [] },
    ],
  };
  const logBatch = {
    op: "multi_task_log" as const,
    statement: "Note progress on two tasks.",
    enabled: true,
    batchId: "batch-preview-log",
    tasks: [
      { clientId: "t1", taskId: "t-1", description: "Shipped the batch schema and the grouped card.", subtasks: [] },
      { clientId: "t2", taskId: "t-2", description: "Paired on the review and closed the feedback.", subtasks: [] },
    ],
  };
  const importBatch = {
    op: "plan_import" as const,
    statement: "Import the SEO onboarding plan for Acme.",
    enabled: true,
    batchId: "batch-preview-import",
    planImport: { blueprintId: "bp-1", clientName: "Acme", startDate: "2026-09-22" },
  };
  const skipped = {
    op: addBatch,
    status: "denied" as const,
    message: "Skipped. Nothing from this batch was recorded.",
    data: {
      batch: {
        results: [
          { proposal_id: "r1", client_id: "t1", parent_client_id: null, operation: "create_task", status: "rejected", outcome: "rejected", message: "Rejected." },
          { proposal_id: "r2", client_id: "s1", parent_client_id: "t1", operation: "add_subtask", status: "skipped", outcome: null, message: "Its task was not created, so this step was left alone." },
        ],
      },
    },
  };
  const settlePreview = (operation: ProposedOperation, status: "recorded" | "denied") => {
    const skippedParent = status === "denied";
    const items = (operation.tasks ?? []).flatMap((task) => [
      ...(operation.op === "multi_task_add" && task.taskId ? [] : [{
        proposal_id: `${task.clientId}-proposal`,
        client_id: task.clientId,
        parent_client_id: null,
        operation: operation.op === "multi_task_add" ? "create_task" : "update_task",
        status: skippedParent ? "rejected" : "applied",
        outcome: skippedParent ? "rejected" : "applied",
        message: skippedParent ? "Rejected." : "Recorded.",
      }]),
      ...task.subtasks.map((subtask) => ({
        proposal_id: `${subtask.clientId}-proposal`,
        client_id: subtask.clientId,
        parent_client_id: task.clientId,
        operation: "add_subtask",
        status: skippedParent ? "skipped" : "applied",
        outcome: skippedParent ? null : "applied",
        message: skippedParent ? "Its task was not created, so this step was left alone." : "Recorded.",
      })),
    ]);
    setLiveResult({
      op: operation,
      status,
      message: skippedParent ? "Skipped. Nothing from this batch was recorded." : `Filed ${items.length} changes.`,
      data: { batch: { results: items } },
    });
    setLiveMessage(skippedParent ? "The batch was skipped." : "The batch was filed and is now a receipt.");
  };
  const filed = {
    op: editBatch,
    status: "recorded" as const,
    message: "Filed 3 changes.",
    data: {
      batch: {
        results: [
          { proposal_id: "q1", client_id: "t1", parent_client_id: null, operation: "update_task", status: "applied", outcome: "applied", message: "Recorded." },
          { proposal_id: "q2", client_id: "t2", parent_client_id: null, operation: "complete_task", status: "applied", outcome: "applied", message: "Recorded." },
          { proposal_id: "q3", client_id: "t3", parent_client_id: null, operation: "update_task", status: "applied", outcome: "applied", message: "Recorded." },
        ],
      },
    },
  };
  return <>
    <section aria-label="Interactive batch card"><strong style={{ fontSize: 12 }}>Interactive batch card</strong>
      <TaskBatchCard operation={addBatch} result={liveResult} context={context} onApprove={(operation) => settlePreview(operation, "recorded")} onSkip={(operation) => settlePreview(operation, "denied")} onRetry={() => undefined} />
      {liveMessage ? <p role="status" style={{ margin: 0, fontSize: 12 }}>{liveMessage}</p> : null}
    </section>
    <section><strong style={{ fontSize: 12 }}>Awaiting a decision</strong>
      <TaskBatchCard operation={addBatch} context={context} onApprove={() => undefined} onSkip={() => undefined} onRetry={() => undefined} />
    </section>
    <section><strong style={{ fontSize: 12 }}>Edits, after a partial failure</strong>
      <TaskBatchCard operation={addBatch} result={partial} context={context} onApprove={() => undefined} onSkip={() => undefined} onRetry={() => undefined} />
    </section>
    <section><strong style={{ fontSize: 12 }}>An edit batch</strong>
      <TaskBatchCard operation={editBatch} context={context} onApprove={() => undefined} onSkip={() => undefined} onRetry={() => undefined} />
    </section>
    <section><strong style={{ fontSize: 12 }}>Filed</strong>
      <TaskBatchCard operation={editBatch} result={filed} context={context} onApprove={() => undefined} onSkip={() => undefined} onRetry={() => undefined} />
    </section>
    <section><strong style={{ fontSize: 12 }}>Archiving (danger tone)</strong>
      <TaskBatchCard operation={archiveBatch} context={context} onApprove={() => undefined} onSkip={() => undefined} onRetry={() => undefined} />
    </section>
    <section><strong style={{ fontSize: 12 }}>Progress notes</strong>
      <TaskBatchCard operation={logBatch} context={context} onApprove={() => undefined} onSkip={() => undefined} onRetry={() => undefined} />
    </section>
    <section><strong style={{ fontSize: 12 }}>Plan import</strong>
      <TaskBatchCard operation={importBatch} context={context} onApprove={() => undefined} onSkip={() => undefined} onRetry={() => undefined} />
    </section>
    <section><strong style={{ fontSize: 12 }}>Skipped</strong>
      <TaskBatchCard operation={addBatch} result={skipped} context={context} onApprove={() => undefined} onSkip={() => undefined} onRetry={() => undefined} />
    </section>
  </>;
}

/** DEV-only review surface for the composer's voice states (design §8.8).
 * Renders the real ChatComposer in every capture state at one width, so a
 * reviewer sees the slot swap, the capture row, the receipt, and each failure
 * without needing a microphone. */
function VoiceSection({ width, only = null }: { width: number; only?: string | null }) {
  const [demo, setDemo] = useState<VoiceState>("idle");
  const stub = (state: VoiceState, overrides: Partial<VoiceInput> = {}): VoiceInput => ({
    state,
    level: state === "recording" ? 0.62 : 0,
    elapsedMs: state === "recording" ? 7_400 : 0,
    maxMs: 120_000,
    error: null,
    receipt: false,
    supported: true,
    dismissError: () => undefined,
    start: () => setDemo("recording"),
    stop: () => setDemo("idle"),
    cancel: () => setDemo("idle"),
    ...overrides,
  });
  /* Named fixtures so one state can be captured on its own: the app shell is
     viewport-anchored, so stacked composers overlap and only the top one is
     ever painted. */
  const fixtures: Record<string, { label: string; overrides: Partial<VoiceInput>; draft: string }> = {
    empty: { label: "Empty draft — record takes the send slot", overrides: { state: "idle" }, draft: "" },
    typed: { label: "Draft present — send returns", overrides: { state: "idle" }, draft: "Shipped the audit fix and picked up the next ticket." },
    requesting: { label: "Requesting the microphone", overrides: { state: "requesting" }, draft: "" },
    recording: { label: "Recording", overrides: { state: "recording" }, draft: "" },
    transcribing: { label: "Transcribing", overrides: { state: "transcribing" }, draft: "" },
    receipt: { label: "Transcribed receipt", overrides: { state: "idle", receipt: true }, draft: "Refined the onboarding copy for the pilot review." },
    permission: { label: "Permission denied", overrides: { state: "idle", error: VOICE_FAILURE_COPY.permission }, draft: "" },
    nospeech: { label: "No speech detected", overrides: { state: "idle", error: VOICE_FAILURE_COPY.transcribe }, draft: "" },
    unsupported: { label: "Capture unavailable (no microphone in this runtime)", overrides: { state: "idle", supported: false }, draft: "" },
  };
  if (only && fixtures[only]) {
    const fixture = fixtures[only];
    return (
      <section aria-label="Voice input preview" style={{ display: "grid", gap: 8, width: Math.min(width, 860) }}>
        <strong style={{ fontSize: 12 }}>{fixture.label}</strong>
        <ProgressComposer
          input={fixture.draft}
          open
          panel="update"
          pending=""
          receipt={null}
          busy={false}
          required={false}
          goal=""
          goalProvenance={null}
          goalSuggestion={null}
          saveState="saved"
          onInput={noop}
          onOpen={noop}
          onOpenGoal={noop}
          onClose={noop}
          onSubmit={noop}
          onClassify={noop}
          onApplyGoal={noop}
          voice={stub(fixture.overrides.state ?? "idle", fixture.overrides)}
        />
      </section>
    );
  }
  const rows: Array<[string, Partial<VoiceInput>, string]> = [
    ["Empty draft — record takes the send slot", { state: "idle" }, ""],
    ["Draft present — send returns", { state: "idle" }, "Shipped the audit fix and picked up the next ticket."],
    ["Requesting the microphone", { state: "requesting" }, ""],
    ["Recording", { state: "recording" }, ""],
    ["Transcribing", { state: "transcribing" }, ""],
    ["Transcribed receipt", { state: "idle", receipt: true }, "Refined the onboarding copy for the pilot review."],
    ["Permission denied", { state: "idle", error: VOICE_FAILURE_COPY.permission }, ""],
    ["No speech detected", { state: "idle", error: VOICE_FAILURE_COPY.transcribe }, ""],
    ["Capture unavailable (no microphone in this runtime)", { state: "idle", supported: false }, ""],
  ];
  return (
    <section aria-label="Voice input preview" style={{ display: "grid", gap: 18, width: Math.min(width, 860) }}>
      <h2 style={{ margin: 0, fontSize: 14 }}>Composer voice input (live stub: tap record or stop)</h2>
      <div style={{ display: "grid", gap: 8 }}>
        <strong style={{ fontSize: 12 }}>Interactive (stubbed recorder)</strong>
        <ProgressComposer
          input=""
          open
          panel="update"
          pending=""
          receipt={null}
          busy={false}
          required={false}
          goal=""
          goalProvenance={null}
          goalSuggestion={null}
          saveState="saved"
          onInput={noop}
          onOpen={noop}
          onOpenGoal={noop}
          onClose={noop}
          onSubmit={noop}
          onClassify={noop}
          onApplyGoal={noop}
          voice={stub(demo)}
        />
      </div>
      {rows.map(([label, overrides, draft]) => (
        <div key={label} style={{ display: "grid", gap: 8 }}>
          <strong style={{ fontSize: 12 }}>{label}</strong>
          <ProgressComposer
            input={draft}
            open
            panel="update"
            pending=""
            receipt={null}
            busy={false}
            required={false}
            goal=""
            goalProvenance={null}
            goalSuggestion={null}
            saveState="saved"
            onInput={noop}
            onOpen={noop}
            onOpenGoal={noop}
            onClose={noop}
            onSubmit={noop}
            onClassify={noop}
            onApplyGoal={noop}
            voice={stub(overrides.state ?? "idle", overrides)}
          />
        </div>
      ))}
    </section>
  );
}
