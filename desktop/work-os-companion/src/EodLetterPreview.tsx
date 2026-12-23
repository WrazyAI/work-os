import { ANALYSIS_NOTES, dayLoadNotes, reportDayFailure } from "./eodLoadingProgress";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Bell, RefreshCw } from "lucide-react";
import SidebarNav from "./SidebarNav";
import { EodLetterArchive } from "./EodLetterArchive";
import { EodLetterComposer } from "./EodLetterComposer";
import { EodSubmitReceipt } from "./EodSubmitReceipt";
import { EodSubmittedReport } from "./EodSubmittedReport";
import { Empty } from "./SharedUi";
import { EodScreenshotPanel } from "./ScreenshotGallery";
import { EodComposer, EodLoadingState, TaskRemovalConfirmation } from "./taskSurfaces";
import { formatWorkOsDate } from "./dateFormat";
import { cleanEodLines, eodCompositionSignature, normalizeEodStructuredReport, type EodCompositionInput, type EodStructuredReport } from "./eodStructured";
import type { EodReportHistoryRow, EodScreenshotGallery, EodScreenshotHour, OutstandingEodDay } from "./types";

const TODAY = "2026-09-14";

const filledLines: Pick<EodStructuredReport, "completed" | "inProgress" | "next"> = {
  completed: [
    "Reconciled September settlements",
    "Shipped the handoff checklist",
    "Refined approval controls in Work OS",
  ],
  inProgress: ["Testing the retry flow for failed previews"],
  next: ["Update the intake checklist"],
};

const evidence = [
  {
    source: "tasks",
    label: "Tasks",
    items: [
      { id: "t-1", title: "Reconcile September settlements", summary: null, meta: "Payments · completed by you", url: null, at: "2026-09-14T15:30:00.000Z", kind: "completed" },
      { id: "t-2", title: "Ship the handoff checklist", summary: null, meta: "Payments · completed by you", url: null, at: "2026-09-14T16:10:00.000Z", kind: "completed" },
      { id: "t-3", title: "Refine companion approvals and controls", summary: null, meta: "Work OS · completed by you", url: null, at: "2026-09-14T16:46:00.000Z", kind: "completed" },
    ],
  },
  {
    source: "worktivity",
    label: "Worktivity",
    items: [
      { id: "w-1", title: "Settlement reconciliation and handoff", summary: "Frames show the ledger and the handoff note.", meta: "2:00–2:30 PM · employee confirmed", url: null, at: "2026-09-14T14:30:00.000Z", kind: "recap" },
      { id: "w-2", title: "Companion approvals and controls", summary: "Frames show the approvals flow and a task panel.", meta: "4:00–4:30 PM · employee amended", url: null, at: "2026-09-14T16:30:00.000Z", kind: "recap" },
      { id: "w-3", title: "Retry screen copy review", summary: "Frames show the retry error copy and the preview panel.", meta: "3:10–3:40 PM · employee confirmed", url: null, at: "2026-09-14T15:40:00.000Z", kind: "recap" },
      { id: "w-4", title: "Release notes pass", summary: "Frames show the release notes draft and checklist.", meta: "4:50–5:20 PM · employee confirmed", url: null, at: "2026-09-14T17:20:00.000Z", kind: "recap" },
    ],
  },
  {
    source: "github",
    label: "GitHub",
    items: [
      { id: "g-1", title: "Pull request #482 · Refine approval controls", summary: null, meta: "Performed by you · work-os · 4:12 PM", url: "https://github.com/WrazyAI/work-os/pull/482", at: "2026-09-14T16:12:00.000Z", kind: "performed" },
    ],
  },
];

function makeStructured(overrides: Partial<EodStructuredReport> = {}): EodStructuredReport {
  return normalizeEodStructuredReport({
    version: 1,
    summary: "",
    summaryGeneratedAt: null,
    summarySource: null,
    summarySignature: null,
    ...filledLines,
    suggestions: {
      completed: ["Verified the EOD refinement flow", "Reviewed the intake checklist", "Confirmed the settlement handoff", "Updated the release notes", "Checked the companion Nightly queue"],
      inProgress: ["Companion approvals and controls", "Review the retry screen copy", "Confirm the payroll audit list", "Tidy the dossier handoff"],
      next: ["Confirm the settlement handoff", "Review the intake checklist", "Finish the release notes", "Check the Nightly queue"],
    },
    evidence,
    loomUrl: null,
    preparedAt: "2026-09-14T16:50:00.000Z",
    source: "scheduled",
    ...overrides,
  });
}

const shot = (hue: number, label: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="hsl(${hue} 28% 24%)"/><rect x="12" y="14" width="296" height="172" rx="8" fill="hsl(${hue} 32% 38%)"/><text x="24" y="42" fill="rgba(255,255,255,.86)" font-family="sans-serif" font-size="15">${label}</text></svg>`)}`;

const frames = [
  { summaryId: "preview-frame-1", capturedAt: "2026-09-14T14:02:00.000Z", visibleApp: "Google Chrome", summary: "A GitHub repository page for the work-os project is visible.", confidence: 0.99 },
  { summaryId: "preview-frame-2", capturedAt: "2026-09-14T14:48:00.000Z", visibleApp: "VS Code", summary: "An editor shows the EOD composer component with tests open beside it.", confidence: 0.97 },
  { summaryId: "preview-frame-3", capturedAt: "2026-09-14T15:21:00.000Z", visibleApp: "Windows Terminal Host", summary: "A terminal window shows a passing test run.", confidence: 0.98 },
  { summaryId: "preview-frame-4", capturedAt: "2026-09-14T16:05:00.000Z", visibleApp: "Google Chrome", summary: "A pull request review page shows an approved check suite.", confidence: 0.96 },
  { summaryId: "preview-frame-5", capturedAt: "2026-09-14T16:44:00.000Z", visibleApp: "VS Code", summary: "A diff view shows stylesheet changes for the screenshot gallery.", confidence: 0.95 },
  { summaryId: "preview-frame-6", capturedAt: "2026-09-14T17:12:00.000Z", visibleApp: "Work OS", summary: "A task board shows the in-progress workstream for the day.", confidence: 0.93 },
];
const gallery: EodScreenshotGallery = {
  processed: 6,
  excludedPolicy: 0,
  excludedSensitive: 12,
  unavailable: 0,
  pending: 0,
  total: 6,
  viewable: frames,
};
const hours: EodScreenshotHour[] = [
  { hourStart: 14, label: "2–3 PM", summary: "Repository review and component work in Chrome and VS Code.", frameCount: 2, summaryId: "preview-frame-2", visibleApp: "VS Code", synthesized: true },
  { hourStart: 16, label: "4–5 PM", summary: "Pull request checks and stylesheet changes across Chrome and VS Code.", frameCount: 2, summaryId: "preview-frame-5", visibleApp: "VS Code", synthesized: true },
];
const resolveSrc = (summaryId: string, size: "thumb" | "preview" | "full") => {
  const index = frames.findIndex((frame) => frame.summaryId === summaryId);
  return index < 0 ? null : shot(190 + index * 14, size === "preview" ? `Preview ${index + 1}` : `Frame ${index + 1}`);
};

const historyRows: EodReportHistoryRow[] = [
  { id: "r-today", date: "2026-09-14", status: "pending_review", title: "EOD Report: Preview Employee — September 14, 2026", summary: "Reconciled September settlements, shipped the handoff checklist, and refined approval controls in Work OS.", summarySource: "otto", completed: 3, inProgress: 1, next: 1, submittedAt: "2026-09-14T17:00:00.000Z", reviewedAt: null, managerNotes: null, structured: true, hasLoom: false },
  { id: "r-approved", date: "2026-09-11", status: "approved", title: "EOD Report: Preview Employee — September 11, 2026", summary: "Closed the pricing review and confirmed the supplier ledger.", summarySource: "otto", completed: 3, inProgress: 1, next: 1, submittedAt: "2026-09-11T17:00:00.000Z", reviewedAt: "2026-09-12T09:10:00.000Z", managerNotes: "Clear and complete — thank you.", structured: true, hasLoom: true },
  { id: "r-returned", date: "2026-09-09", status: "rejected", title: "EOD Report: Preview Employee — September 9, 2026", summary: "Worked through the intake checklist and staging notes.", summarySource: "assembled", completed: 2, inProgress: 1, next: 1, submittedAt: "2026-09-09T17:00:00.000Z", reviewedAt: "2026-09-10T09:10:00.000Z", managerNotes: "Add the staging plan before resubmitting.", structured: true, hasLoom: false },
  { id: "r-draft", date: "2026-09-08", status: "draft", title: "EOD Report: Preview Employee — September 8, 2026", summary: "Started the supplier ledger pass.", summarySource: null, completed: 2, inProgress: 1, next: 1, submittedAt: null, reviewedAt: null, managerNotes: null, structured: false, hasLoom: false },
];
/** Enough reports to scroll, for checking that the side panel stays in view. */
const longHistoryRows: EodReportHistoryRow[] = Array.from({ length: 28 }, (_, index) => {
  const date = new Date(Date.UTC(2026, 8, 14 - index)).toISOString().slice(0, 10);
  return { ...historyRows[index % historyRows.length], id: `r-long-${date}`, date };
});
const outstandingDays: OutstandingEodDay[] = [
  { date: "2026-09-09", status: "changes_requested", reportId: "r-returned", observedMinutes: 306, completedTasks: 7, hasPlan: true },
  { date: "2026-09-08", status: "draft_unsubmitted", reportId: "r-draft", observedMinutes: 292, completedTasks: 4, hasPlan: true },
  { date: "2026-09-04", status: "no_draft", reportId: null, observedMinutes: 319, completedTasks: 3, hasPlan: true },
];

const legacyDraft = [
  "# EOD Report: Preview Employee — September 14, 2026",
  "",
  "Role profile: Product engineer",
  "Goal: Ship the settlement handoff and leave the record ready for review",
  "Goal source: Employee",
  "Session: 9:00 AM – 5:30 PM",
  "",
  "## Summary",
  "Completed 6 work tasks today, including the settlement handoff, the review queue, and the companion approvals flow. Recorded work also covered the Work OS retry screen.",
  "",
  "## Completed today",
  "- Reconcile September settlements [Payments · 3:30 PM]",
  "- Ship the handoff checklist [Payments · 4:10 PM]",
  "- Refine companion approvals and controls [Work OS · 4:46 PM]",
  "- Verify the EOD refinement flow [Work OS · 5:05 PM]",
  "- Review the intake checklist [Work OS · 5:06 PM]",
  "- Document the handoff [Payments · 5:07 PM]",
  "",
  "## In progress",
  "- 2:00–2:30 PM — Confirmed: Work OS retry screen and preview failure",
  "",
  "## Blocked",
  "- Awaiting the ops lead's sign-off.",
  "",
  "## Next",
  "- Update the intake checklist [Work OS]",
  "",
  "## Evidence",
  "- 6 work deliverables · 2 recorded recaps.",
  "",
  "## Full record",
  "",
  "### Work completed (6)",
  "- Reconcile September settlements [Payments · 3:30 PM]",
  "- Ship the handoff checklist [Payments · 4:10 PM]",
  "- Refine companion approvals and controls [Work OS · 4:46 PM]",
  "- Verify the EOD refinement flow [Work OS · 5:05 PM]",
  "- Review the intake checklist [Work OS · 5:06 PM]",
  "- Document the handoff [Payments · 5:07 PM]",
  "",
  "### Other tasks (1)",
  "- Choose a walking route — Personal task",
  "",
  "### Activity context (1)",
  "- 2:00–2:30 PM — Confirmed: Work OS retry screen and preview failure",
  "  The interval moved between Work OS and a local preview that would not load.",
].join("\n");

const structuredMarkdown = [
  "# EOD Report: Preview Employee — September 14, 2026",
  "",
  "## Summary",
  "Completed 3 tasks today, including the settlement reconciliation and the handoff checklist.",
  "",
  "## Completed today",
  "- Reconcile September settlements [Payments · 3:30 PM]",
  "- Ship the handoff checklist [Payments · 4:10 PM]",
  "- Refine companion approvals and controls [Work OS · 4:46 PM]",
  "",
  "## In progress",
  "- Testing the retry flow for failed previews",
  "",
  "## Next",
  "- Update the intake checklist",
  "",
  "## Full record",
  "",
  "### Other tasks (1)",
  "- Choose a walking route — Personal task",
].join("\n");

const stateList = new Set(["letter", "blank", "returned", "summary-error", "save-conflict", "submit-error", "submitted", "approved", "legacy", "submitted-legacy", "archive", "archive-long", "archive-empty", "archive-loading", "archive-error", "archive-waiting", "loading", "loading-day", "loading-day-retry", "day-error", "waiting", "gate", "shift-open", "queued"]);

export function isEodLetterPreview(value: string | null) {
  return value !== null && stateList.has(value);
}

export default function EodLetterPreview({ state, guide, theme }: { state: string; guide: string | null; theme: string | null }) {
  const [viewState, setViewState] = useState(state);
  const [submitted, setSubmitted] = useState(false);
  const [submittedStructured, setSubmittedStructured] = useState<EodStructuredReport | null>(null);
  const [submittedLegacy, setSubmittedLegacy] = useState(false);
  const [archiveSelectedDate, setArchiveSelectedDate] = useState<string | null>(null);
  const [selectedReport, setSelectedReport] = useState<EodReportHistoryRow | null>(null);
  const [showDelete, setShowDelete] = useState(false);
  const failSummary = useRef(state === "summary-error");
  const failSaveOnce = useRef(state === "save-conflict");
  const failSubmitOnce = useRef(state === "submit-error");
  const previewRoot = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const root = document.documentElement;
    if (theme === "dark" || theme === "light") {
      root.dataset.theme = theme;
      root.dataset.themePreference = theme;
    }
  }, [theme]);

  useEffect(() => {
    if (!guide) return;
    const timers: number[] = [];
    const intervals: number[] = [];
    const click = (selector: string) => previewRoot.current?.querySelector<HTMLButtonElement>(selector)?.click();
    if (guide === "suggestions") timers.push(window.setTimeout(() => click(".eod-letter-suggest-toggle"), 80));
    if (guide === "evidence") timers.push(window.setTimeout(() => click(".eod-letter-record-row"), 80));
    if (guide === "loom") timers.push(window.setTimeout(() => click(".eod-letter-record-row.is-loom"), 80));
    if (guide === "delete") timers.push(window.setTimeout(() => click(".eod-letter-delete"), 80));
    if (guide === "review") timers.push(window.setTimeout(() => click(".eod-letter-cta"), 80));
    if (guide === "save-error") {
      timers.push(window.setTimeout(() => {
        const field = previewRoot.current?.querySelector<HTMLTextAreaElement>('textarea[aria-label="Completed line 1"]');
        if (!field) return;
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
        setter?.call(field, `${field.value} — revised`.trim());
        field.dispatchEvent(new Event("input", { bubbles: true }));
      }, 120));
    }
    const openConfirmWhenReady = (submitAfter: boolean) => {
      timers.push(window.setTimeout(() => click(".eod-letter-cta"), 80));
      let clicked = false;
      const poll = window.setInterval(() => {
        if (clicked) return;
        const root = previewRoot.current;
        if (root?.querySelector(".eod-letter")?.getAttribute("data-view") !== "review") return;
        const cta = root.querySelector<HTMLButtonElement>(".eod-letter-cta");
        if (!cta || cta.disabled) return;
        clicked = true;
        cta.click();
        window.clearInterval(poll);
        if (submitAfter) {
          const sendPoll = window.setInterval(() => {
            const send = [...(root?.querySelectorAll<HTMLButtonElement>(".eod-letter-dialog button") ?? [])].find((button) => button.textContent?.includes("Send report"));
            if (!send || send.disabled) return;
            window.clearInterval(sendPoll);
            send.click();
          }, 60);
          intervals.push(sendPoll);
        }
      }, 80);
      intervals.push(poll);
    };
    if (guide === "confirm") openConfirmWhenReady(false);
    if (guide === "submit-error") openConfirmWhenReady(true);
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      intervals.forEach((timer) => window.clearInterval(timer));
    };
  }, [guide]);

  const date = TODAY;
  const structured = viewState === "blank"
    ? makeStructured({ completed: [], inProgress: [], next: [], summary: "" })
    : viewState === "returned"
      ? makeStructured({
        summary: "Reconciled September settlements and shipped the handoff checklist. The retry copy review is still in progress, with the intake checklist set for tomorrow.",
        summaryGeneratedAt: "2026-09-14T17:01:00.000Z",
        summarySource: "otto",
        summarySignature: eodCompositionSignature(filledLines),
      })
      : makeStructured();

  const isArchive = ["archive", "archive-long", "archive-empty", "archive-loading", "archive-error", "archive-waiting"].includes(viewState);
  const history = viewState === "archive-empty" ? { reports: [] }
    : viewState === "archive-loading" || viewState === "archive-error" ? null
      : { reports: viewState === "archive-long" ? longHistoryRows : historyRows };
  const outstanding = viewState === "archive-empty" ? [] : outstandingDays;

  const selectedStructured = selectedReport
    ? makeStructured({
      completed: selectedReport.status === "approved" ? ["Closed the pricing review", "Confirmed the supplier ledger"] : filledLines.completed,
      inProgress: selectedReport.status === "approved" ? ["Pricing model notes"] : filledLines.inProgress,
      next: selectedReport.status === "approved" ? ["Share the release notes"] : filledLines.next,
      summary: selectedReport.summary,
      summarySource: selectedReport.summarySource,
      summarySignature: eodCompositionSignature({
        completed: selectedReport.status === "approved" ? ["Closed the pricing review", "Confirmed the supplier ledger"] : filledLines.completed,
        inProgress: selectedReport.status === "approved" ? ["Pricing model notes"] : filledLines.inProgress,
        next: selectedReport.status === "approved" ? ["Share the release notes"] : filledLines.next,
      }),
      loomUrl: selectedReport.hasLoom ? "https://www.loom.com/share/6f2a9c4b8e1d4f5a6b7c8d9e0f1a2b3c" : null,
    })
    : null;

  const generatedStructured = submittedStructured ?? makeStructured({
    ...filledLines,
    summary: "Reconciled September settlements, shipped the handoff checklist, and refined approval controls in Work OS. The retry flow test remains in progress and updating the intake checklist starts tomorrow.",
    summaryGeneratedAt: "2026-09-14T17:01:00.000Z",
    summarySource: "otto",
    summarySignature: eodCompositionSignature(filledLines),
    loomUrl: "https://www.loom.com/share/6f2a9c4b8e1d4f5a6b7c8d9e0f1a2b3c",
  });

  const showReader = viewState === "submitted" || viewState === "approved" || submitted
    || selectedReport?.status === "pending_review" || selectedReport?.status === "approved";
  const approved = viewState === "approved" || selectedReport?.status === "approved";
  const readerReport = selectedReport && !submittedStructured
    ? {
      id: selectedReport.id,
      status: selectedReport.status,
      report_date: selectedReport.date,
      structured_report: selectedStructured,
      manager_notes: selectedReport.managerNotes,
      reviewed_at: selectedReport.reviewedAt,
      submitted_at: selectedReport.submittedAt,
      loom_url: selectedReport.hasLoom ? "https://www.loom.com/share/6f2a9c4b8e1d4f5a6b7c8d9e0f1a2b3c" : null,
    }
    : {
      id: "preview-submitted",
      status: approved ? "approved" : "pending_review",
      report_date: date,
      structured_report: generatedStructured,
      manager_notes: approved ? "Clear and complete — thank you." : null,
      reviewed_at: approved ? "2026-09-15T09:10:00.000Z" : null,
      submitted_at: "2026-09-14T17:00:00.000Z",
    };
  const readerDate = readerReport.report_date ?? date;
  const readerMarkdown = readerDate === date ? structuredMarkdown : structuredMarkdown.replace("September 14, 2026", "September 11, 2026");

  const goToday = () => {
    setSelectedReport(null);
    setSubmitted(false);
    setSubmittedStructured(null);
    setViewState("letter");
  };

  const shell = (content: ReactNode) => <div ref={previewRoot} className="workspace paper-eod preview-workspace">
    <SidebarNav
      activeView="review"
      initiallyCollapsed
      onNewChat={() => undefined}
      counts={{ tasks: { count: 0, label: "No pending tasks" }, review: { count: 0, label: "No outstanding EODs" } }}
      onNavigate={(next) => {
        if (next === "review") window.location.search = "?preview-eod=letter";
        else if (next === "day") window.location.search = "?preview-today";
        else if (next === "tasks") window.location.search = "?preview-tasks";
        else if (next === "insights") window.location.search = "?preview-insights";
        else if (next === "settings") window.location.search = "?preview-settings-workspace";
      }}
    />
    <div className="stage">
      <header className="masthead">
        <div>
          <p>{formatWorkOsDate(date)}</p>
          <div className="masthead-title-row"><h1>EOD review</h1></div>
        </div>
        <div className="mast-actions">
          <button className="icon" type="button" aria-label="Notifications"><Bell size={17} aria-hidden /></button>
          <button className="icon" type="button" aria-label="Refresh this page"><RefreshCw size={17} aria-hidden /></button>
          <button className="avatar" type="button" aria-label="Profile for Preview Employee">PE</button>
        </div>
      </header>
      <main className="page">{content}</main>
    </div>
  </div>;

  if (viewState === "submitted-legacy" || (viewState === "legacy" && submittedLegacy)) {
    return shell(<EodSubmittedReport
      status="submitted"
      markdown={legacyDraft}
      report={{ id: "legacy-submitted", status: "pending_review", submitted_at: "2026-09-14T17:00:00.000Z", submitted_markdown: legacyDraft }}
      date={date}
      authorName="Preview Employee"
      onAllEods={() => { setViewState("archive"); setSelectedReport(null); setSubmittedLegacy(false); }}
      onToday={goToday}
    />);
  }

  if (viewState === "legacy") {
    return shell(<EodComposer
      initialMarkdown={legacyDraft}
      source="deterministic"
      dayLabel="today"
      redrafting={false}
      busy={false}
      screenshotContext={{ processed: 6, excluded: 12, failed: 0, pending: 0, hours }}
      screenshotGallery={gallery}
      screenshotResolveSrc={resolveSrc}
      loomEnabled
      onLoomPreview={async () => ({ title: "Settlement walkthrough", durationSeconds: 326, createdLocalDate: "2026-09-14", verdict: "same_day", usableForDay: true, metadataAvailable: true })}
      onLoomDraft={async () => ({ ok: true })}
      onRedraft={() => undefined}
      onDelete={() => undefined}
      onRefine={async () => true}
      onSubmit={() => setSubmittedLegacy(true)}
    />);
  }

  if (showReader) {
    return shell(<EodSubmittedReport
      status={approved ? "approved" : "submitted"}
      markdown={readerMarkdown}
      report={readerReport}
      date={readerDate}
      authorName="Preview Employee"
      onAllEods={() => { setSelectedReport(null); setSubmitted(false); setSubmittedStructured(null); setViewState("archive"); }}
      onToday={goToday}
    />);
  }

  if (isArchive) {
    return shell(<EodLetterArchive
      todayDate={date}
      selectedDate={archiveSelectedDate}
      todayReportStatus={viewState === "archive-waiting" ? null : "pending_review"}
      history={history}
      historyLoading={viewState === "archive-loading"}
      historyError={viewState === "archive-error"}
      outstandingDays={outstanding}
      outstandingLoading={false}
      outstandingError={false}
      shiftOpen={viewState === "archive-waiting"}
      busy={false}
      redrafting={false}
      authorName="Preview Employee"
      onRetryHistory={() => setViewState("archive")}
      onRetryOutstanding={() => undefined}
      onSelectReport={(row) => {
        if (row.status === "rejected") {
          setSelectedReport(row);
          setViewState("returned");
        } else if (row.status === "pending_review" || row.status === "approved") {
          setSelectedReport(row);
          setViewState(row.status === "approved" ? "approved" : "submitted");
        } else {
          setSelectedReport(row);
          setViewState("letter");
        }
      }}
      onSelectOutstandingDay={(value) => setArchiveSelectedDate(value)}
      onSelectDate={(value) => setArchiveSelectedDate(value === date ? null : value)}
      onCreateDraft={goToday}
      onOpenToday={() => { setSelectedReport(historyRows[0]!); setViewState("submitted"); }}
      onOpenView={() => undefined}
      onOpenNotifications={() => undefined}
    />);
  }

  if (viewState === "loading") {
    return shell(<EodLoadingState title="Preparing Worktivity analysis…" detail="Checking today’s screenshots." progress="77 of 117 frames analyzed. Reading the next 6." meter={{ value: 77, max: 117 }} notes={ANALYSIS_NOTES} />);
  }
  if (viewState === "loading-day" || viewState === "loading-day-retry") {
    return shell(<EodLoadingState title="Loading that day…" detail="Fetching the recorded work for December 22." notes={dayLoadNotes(viewState === "loading-day-retry")} />);
  }
  if (viewState === "day-error") {
    return shell(<section className="panel"><Empty title="That day could not be loaded" body={reportDayFailure({ status: null })} /><div className="today-actions"><button type="button">Try again</button></div></section>);
  }
  if (viewState === "waiting") {
    return shell(<EodLoadingState title="Preparing Worktivity analysis…" detail="Checking today’s screenshots." progress="3 of 9 frames analyzed. Reading the last 6." meter={{ value: 3, max: 9 }} notes={ANALYSIS_NOTES} onDraftAnyway={() => undefined} />);
  }
  if (viewState === "gate") {
    return shell(<section className="panel eod-letter-state">
      <Empty title="No work activity recorded" body="Worktivity and the task record have no activity for this day yet. When there is work to describe, this report will be prepared here." />
      <div className="today-actions"><button type="button">Open Tasks</button><button type="button">Try again</button></div>
    </section>);
  }
  if (viewState === "queued") {
    return shell(<EodSubmitReceipt queued date={date} onAllEods={() => setViewState("archive")} />);
  }

  const showReturned = viewState === "returned" || selectedReport?.status === "rejected";
  const editorStructured = selectedStructured ?? structured;
  const editorDate = selectedReport?.date ?? date;
  return <>{shell(<EodLetterComposer
    reportId="preview-letter-eod"
    reportDate={editorDate}
    structured={editorStructured}
    dayLabel={selectedReport ? formatWorkOsDate(selectedReport.date, selectedReport.date) : "today"}
    authorName="Preview Employee"
    returnedFeedback={showReturned ? {
      managerNotes: selectedReport?.managerNotes ?? "Add the staging plan before resubmitting.",
      reviewedAt: selectedReport?.reviewedAt ?? "2026-09-10T09:10:00.000Z",
    } : null}
    shiftOpen={viewState === "shift-open"}
    onOpenDashboard={() => undefined}
    loomEnabled
    screenshots={(portalTarget) => <details className="eod-screenshot-context">
      <summary>{gallery.processed} screenshot samples analyzed for this day</summary>
      <div className="eod-screenshot-body">
        <p>Sampled activity context only. It does not prove task completion, effort, or output quality.</p>
        <EodScreenshotPanel context={{ processed: 6, hours }} gallery={gallery} resolveSrc={resolveSrc} portalTarget={portalTarget} />
      </div>
    </details>}
    onSave={async () => {
      await new Promise((resolve) => window.setTimeout(resolve, 240));
      if (failSaveOnce.current) {
        failSaveOnce.current = false;
        throw Object.assign(new Error("The report changed while it was being saved. Reload it before editing again."), { status: 409 });
      }
      return "saved";
    }}
    onWriteSummary={async (input: EodCompositionInput, onChunk, signal) => {
      await new Promise((resolve) => window.setTimeout(resolve, 360));
      if (failSummary.current) {
        failSummary.current = false;
        throw new Error("The summary could not be written. Try again.");
      }
      const completed = cleanEodLines(input.completed);
      const inProgress = cleanEodLines(input.inProgress);
      const next = cleanEodLines(input.next);
      const text = `Completed ${completed.length} ${completed.length === 1 ? "line" : "lines"}, including ${completed[0] ?? "the day's work"}. ${inProgress[0] ?? "Open work"} is still in progress, and tomorrow starts with ${next[0] ?? "the next step"}.`;
      for (const chunk of text.match(/.{1,24}/g) ?? []) {
        if (signal.aborted) break;
        onChunk(chunk);
        await new Promise((resolve) => window.setTimeout(resolve, 22));
      }
      return { source: "otto" as const };
    }}
    onSubmit={async (input) => {
      await new Promise((resolve) => window.setTimeout(resolve, 420));
      if (failSubmitOnce.current) {
        failSubmitOnce.current = false;
        throw new Error("The report could not be submitted. Check your connection and try again.");
      }
      const nextStructured = normalizeEodStructuredReport({ ...structured, ...input });
      setSubmittedStructured(nextStructured);
      setSelectedReport(null);
      setSubmitted(true);
      return "saved";
    }}
    onRedraft={() => undefined}
    onDelete={() => setShowDelete(true)}
    onReload={() => undefined}
    onShowAllEods={() => { setViewState("archive"); setSelectedReport(null); }}
  />)}{showDelete ? <TaskRemovalConfirmation
    mode="delete"
    scope="draft"
    title="EOD Report: Preview Employee — September 14, 2026"
    subtaskCount={0}
    busy={false}
    onCancel={() => setShowDelete(false)}
    onConfirm={() => setShowDelete(false)}
  /> : null}</>;
}
