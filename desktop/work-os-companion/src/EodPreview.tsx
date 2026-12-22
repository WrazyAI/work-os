import EodStudies from "./EodStudies";
import EodLetterPreview, { isEodLetterPreview } from "./EodLetterPreview";
import { useEffect, useRef, useState } from "react";
import { ArrowLeft, Bell, FileCheck2, RefreshCw } from "lucide-react";
import { EodComposer, EodLoadingState, EodShiftOpenNotice } from "./taskSurfaces";
import { EodStructuredComposer } from "./EodStructuredComposer";
import { eodCompositionSignature, normalizeEodStructuredReport, type EodStructuredReport } from "./eodStructured";
import { CheckedMoment } from "./CheckedMoment";
import SidebarNav from "./SidebarNav";
import { EodSubmittedReport } from "./EodSubmittedReport";
import { EodScreenshotPanel } from "./ScreenshotGallery";
import { EOD_SHIFT_OPEN_PREFIX, EOD_SHIFT_OPEN_SUFFIX } from "@wrazy/work-os-shared/shift-gate";
import type { EodScreenshotGallery } from "./types";

const draft = [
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
  "## Plan check",
  "- Reconcile September settlements — completed in the task record; the plan still shows it open.",
  "",
  "## Evidence",
  "- 6 work deliverables · 2 recorded recaps.",
  "- GitHub, provider-recorded — performed 53 pushes (83 commits) · 3 pull requests; triggered 105 workflow runs.",
  "",
  "Activity context is descriptive; recorded GitHub activity is a provider fact and still does not prove attendance, productivity, or task completion.",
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
  "### Other tasks (2)",
  "- Choose a walking route — Personal task",
  "- David Zahemen Yeboah09/12/2026 — Administrative record",
  "",
  "### Activity context (2)",
  "- 2:00–2:30 PM — Confirmed: Work OS retry screen and preview failure",
  "  The interval moved between Work OS and a local preview that would not load.",
  "- 4:00–4:30 PM — Updated by you: Companion approvals and controls",
  "  The interval shows the approvals flow and a task panel.",
].join("\n");

const structuredPreviewReport: EodStructuredReport = (() => {
  const completed = [
    "Reconciled September settlements",
    "Shipped the handoff checklist",
    "Refined companion approvals and controls",
  ];
  const inProgress = ["Work OS retry screen and preview failure"];
  const next = ["Update the intake checklist"];
  return {
    version: 1,
    summary: "Completed 3 tasks in Payments and Work OS. On GitHub, worked on 1 pull request and pushed 83 commits. Finished the settlement reconciliation and handoff checklist, with the companion approvals flow still in review; tomorrow starts with the intake checklist.",
    summaryLead: "Completed 3 tasks in Payments and Work OS. On GitHub, worked on 1 pull request and pushed 83 commits.",
    summaryGeneratedAt: "2026-09-14T17:01:00.000Z",
    summarySource: "otto",
    summarySignature: eodCompositionSignature({ completed, inProgress, next }),
    completed,
    inProgress,
    next,
    suggestions: {
      completed: ["Verified the EOD refinement flow", "Reviewed the intake checklist", "Confirmed the settlement handoff", "Updated the release notes", "Checked the companion Nightly queue"],
      inProgress: ["Companion approvals and controls", "Review the retry screen copy", "Confirm the payroll audit list", "Tidy the dossier handoff"],
      next: ["Confirm the settlement handoff", "Review the intake checklist", "Finish the release notes", "Check the Nightly queue"],
    },
    evidence: [
      {
        source: "tasks",
        label: "Tasks",
        items: [
          { id: "preview-task-1", title: "Reconcile September settlements", summary: null, meta: "Payments · completed by you", url: null, at: "2026-09-14T15:30:00.000Z", kind: "completed" },
          { id: "preview-task-2", title: "Ship the handoff checklist", summary: null, meta: "Payments · completed by you", url: null, at: "2026-09-14T16:10:00.000Z", kind: "completed" },
        ],
      },
      {
        source: "github",
        label: "GitHub",
        items: [
          { id: "preview-gh-1", title: "Pull request #482 · Reconcile Q4 supplier ledger", summary: null, meta: "Performed by you · work-os", url: "https://github.com/WrazyAI/work-os/pull/482", at: "2026-09-14T16:12:00.000Z", kind: "performed" },
        ],
      },
      {
        source: "worktivity",
        label: "Worktivity",
        items: [
          { id: "preview-recap-1", title: "Settlement reconciliation and handoff", summary: "Frames show the ledger and the handoff note.", meta: "2:00–3:30 PM · employee confirmed", url: null, at: "2026-09-14T15:30:00.000Z", kind: "recap" },
        ],
      },
      {
        source: "loom",
        label: "Loom",
        items: [
          { id: "preview-loom-1", title: "Settlement walkthrough", summary: "Walked through the reconciliation and the open edge cases.", meta: "Recording · 5:26", url: "https://www.loom.com/share/6f2a9c4b8e1d4f5a6b7c8d9e0f1a2b3c", at: "2026-09-14T17:02:00.000Z", kind: "recording" },
        ],
      },
    ],
    loomUrl: "https://www.loom.com/share/2f3959cb20de4ec794dde08f1e478d42",
    preparedAt: "2026-09-14T16:50:00.000Z",
    source: "scheduled",
  };
})();

const shot = (hue: number, label: string) => `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200"><rect width="320" height="200" fill="hsl(${hue} 28% 24%)"/><rect x="12" y="14" width="296" height="172" rx="8" fill="hsl(${hue} 32% 38%)"/><text x="24" y="42" fill="rgba(255,255,255,.86)" font-family="sans-serif" font-size="15">${label}</text></svg>`)}`;

const FRAMES = [
  { summaryId: "preview-shot-1", capturedAt: "2026-09-14T14:02:00.000Z", visibleApp: "Google Chrome", summary: "A GitHub repository page for the work-os project is visible.", confidence: 0.99 },
  { summaryId: "preview-shot-2", capturedAt: "2026-09-14T14:48:00.000Z", visibleApp: "VS Code", summary: "An editor shows the EOD composer component with tests open beside it.", confidence: 0.97 },
  { summaryId: "preview-shot-3", capturedAt: "2026-09-14T15:21:00.000Z", visibleApp: "Windows Terminal Host", summary: "A terminal window shows a passing test run.", confidence: 0.98 },
  { summaryId: "preview-shot-4", capturedAt: "2026-09-14T16:05:00.000Z", visibleApp: "Google Chrome", summary: "A pull request review page shows an approved check suite.", confidence: 0.96 },
  { summaryId: "preview-shot-5", capturedAt: "2026-09-14T16:44:00.000Z", visibleApp: "VS Code", summary: "A diff view shows stylesheet changes for the screenshot gallery.", confidence: 0.95 },
  { summaryId: "preview-shot-6", capturedAt: "2026-09-14T17:12:00.000Z", visibleApp: "Work OS", summary: "A task board shows the in-progress workstream for the day.", confidence: 0.93 },
  { summaryId: "preview-shot-7", capturedAt: "2026-09-14T17:55:00.000Z", visibleApp: "Google Chrome", summary: "A dashboard page shows the deployment status as healthy.", confidence: 0.94 },
  { summaryId: "preview-shot-8", capturedAt: "2026-09-14T18:21:26.068Z", visibleApp: "Windows Terminal Host", summary: "A dark terminal window is visible in front of a browser showing test output.", confidence: 0.98 },
  { summaryId: "preview-shot-9", capturedAt: "2026-09-14T18:30:27.095Z", visibleApp: "Google Chrome", summary: "A browser window visibly shows a GitHub repository page for the work-os project.", confidence: 0.99 },
];

const SCREENSHOT_GALLERY: EodScreenshotGallery = {
  processed: 9,
  excludedPolicy: 0,
  excludedSensitive: 69,
  unavailable: 0,
  pending: 0,
  total: 9,
  viewable: FRAMES,
};

const SCREENSHOT_CONTEXT = {
  processed: 9,
  excluded: 69,
  failed: 0,
  pending: 0,
  hours: [
    { hourStart: 14, label: "2–3 PM", summary: "Repository review and component work in Chrome and VS Code.", frameCount: 2, summaryId: "preview-shot-2", visibleApp: "VS Code", synthesized: true },
    { hourStart: 16, label: "4–5 PM", summary: "Pull request checks and stylesheet changes across Chrome and VS Code.", frameCount: 2, summaryId: "preview-shot-5", visibleApp: "VS Code", synthesized: true },
    { hourStart: 18, label: "6–7 PM", summary: "Terminal test output and the repository page in the browser.", frameCount: 2, summaryId: "preview-shot-9", visibleApp: "Google Chrome", synthesized: true },
  ],
};

const PENDING_GALLERY: EodScreenshotGallery = {
  processed: 3,
  excludedPolicy: 0,
  excludedSensitive: 0,
  unavailable: 0,
  pending: 6,
  total: 9,
  viewable: FRAMES.slice(0, 3),
};

const PENDING_CONTEXT = {
  processed: 3,
  excluded: 0,
  failed: 0,
  pending: 6,
  hours: [
    { hourStart: 14, label: "2–3 PM", summary: "Repository review in Chrome and VS Code.", frameCount: 2, summaryId: "preview-shot-2", visibleApp: "VS Code", synthesized: true },
  ],
};

const RESOLVE_SRC = (summaryId: string, size: "thumb" | "preview" | "full") => {
  const index = FRAMES.findIndex((frame) => frame.summaryId === summaryId);
  return index < 0 ? null : shot(190 + index * 14, size === "preview" ? `Preview ${index + 1}` : `Frame ${index + 1}`);
};

/** Layout stress fixture: many frames with long, unbroken summaries so the
 * accordion, rows, and carousel are exercised at their widest. */
const STRESS_SUMMARY = "A desktop screenshot visibly shows several overlapping developer windows with a browser-based review interface, a terminal containing long localhost output, and a task panel; the specific application identity and task state are unclear because much of the on-screen text is small and partially obscured by other windows.";
const STRESS_FRAMES = Array.from({ length: 24 }, (_, index) => ({
  summaryId: `stress-shot-${index + 1}`,
  capturedAt: `2026-09-14T${String(8 + Math.floor(index / 3)).padStart(2, "0")}:${String((index % 3) * 19).padStart(2, "0")}:00.000Z`,
  visibleApp: ["Google Chrome", "VS Code", "Windows Terminal Host", "OpenCode Desktop"][index % 4]!,
  summary: `${STRESS_SUMMARY} Frame ${index + 1}.`,
  confidence: 0.95,
}));
const STRESS_GALLERY: EodScreenshotGallery = {
  processed: 24,
  excludedPolicy: 0,
  excludedSensitive: 117,
  unavailable: 0,
  pending: 0,
  total: 24,
  viewable: STRESS_FRAMES,
};
const STRESS_CONTEXT = {
  processed: 24,
  excluded: 117,
  failed: 0,
  pending: 0,
  hours: Array.from({ length: 8 }, (_, index) => ({
    hourStart: 8 + index,
    label: `${8 + index > 12 ? 8 + index - 12 : 8 + index} ${8 + index < 12 ? "AM" : "PM"}–${9 + index > 12 ? 9 + index - 12 : 9 + index} ${9 + index < 12 ? "AM" : "PM"}`,
    summary: STRESS_SUMMARY,
    frameCount: 3,
    summaryId: `stress-shot-${index * 3 + 1}`,
    visibleApp: ["Google Chrome", "VS Code", "Windows Terminal Host", "OpenCode Desktop"][index % 4]!,
    synthesized: false,
  })),
};
const STRESS_RESOLVE_SRC = (summaryId: string, size: "thumb" | "preview" | "full") => {
  const index = STRESS_FRAMES.findIndex((frame) => frame.summaryId === summaryId);
  return index < 0 ? null : shot(150 + index * 7, size === "preview" ? `Stress ${index + 1}` : `Frame ${index + 1}`);
};

const structuredPreviewMarkdown = [
  "# EOD Report: Preview Employee — September 14, 2026",
  "",
  "Role profile: Product engineer",
  "Goal: Ship the settlement handoff and leave the record ready for review",
  "",
  "## Summary",
  "A day of finished threads. The settlement reconciliation and handoff checklist are closed, the companion approvals flow is in review, and tomorrow starts with the intake checklist.",
  "",
  "## Completed today",
  "- Reconcile September settlements [Payments · 3:30 PM]",
  "- Ship the handoff checklist [Payments · 4:10 PM]",
  "- Refine companion approvals and controls [Work OS · 4:46 PM]",
  "",
  "## In progress",
  "- Work OS retry screen and preview failure",
  "",
  "## Next",
  "- Update the intake checklist [Work OS]",
  "",
  "## Full record",
  "",
  "### Work completed (3)",
  "- Reconcile September settlements [Payments · 3:30 PM]",
  "- Ship the handoff checklist [Payments · 4:10 PM]",
  "- Refine companion approvals and controls [Work OS · 4:46 PM]",
  "",
  "### Other tasks (1)",
  "- Choose a walking route — Personal task",
  "",
  "### Activity context (1)",
  "- 2:00–3:30 PM — Confirmed: Settlement reconciliation and handoff",
].join("\n");

function StructuredEodPreview({ initialSubmitted, fresh, blank, failSummary, theme, returned, guide, saveConflict, submitError, shiftOpen }: {
  initialSubmitted: boolean; fresh: boolean; blank: boolean; failSummary: boolean;
  theme: string | null; returned: boolean; guide: string | null; saveConflict: boolean; submitError: boolean; shiftOpen: boolean;
}) {
  const [submitted, setSubmitted] = useState<EodStructuredReport | null>(initialSubmitted ? structuredPreviewReport : null);
  const failOnce = useRef(failSummary);
  const failSaveOnce = useRef(saveConflict);
  const failSubmitOnce = useRef(submitError);
  const previewRoot = useRef<HTMLDivElement>(null);
  const [report, setReport] = useState<EodStructuredReport>(() => fresh ? {
    ...structuredPreviewReport,
    ...(blank ? { completed: [], inProgress: [], next: [] } : {}),
    loomUrl: null,
    summary: "", summaryGeneratedAt: null, summarySource: null, summarySignature: null,
  } : structuredPreviewReport);

  useEffect(() => {
    if (theme !== "dark" && theme !== "light") return;
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.themePreference = theme;
  }, [theme]);

  useEffect(() => {
    if (!guide) return;
    const timers: number[] = [];
    const intervals: number[] = [];
    const click = (selector: string) => previewRoot.current?.querySelector<HTMLButtonElement>(selector)?.click();
    if (guide === "suggestions") timers.push(window.setTimeout(() => click(".eod-desk-suggest-toggle"), 80));
    if (guide === "evidence") timers.push(window.setTimeout(() => click(".eod-evidence-launcher"), 80));
    if (guide === "loom") timers.push(window.setTimeout(() => click(".eod-loom-launcher"), 80));
    if (guide === "save-error") {
      timers.push(window.setTimeout(() => {
        const field = previewRoot.current?.querySelector<HTMLTextAreaElement>('textarea[aria-label="Completed line 1"]');
        if (!field) return;
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
        setter?.call(field, `${field.value} — revised`.trim());
        field.dispatchEvent(new Event("input", { bubbles: true }));
      }, 120));
    }
    if (guide === "review" || guide === "confirm") {
      timers.push(window.setTimeout(() => click(".eod-guided-steps li:last-child button"), 80));
      if (guide === "confirm") {
        let clicked = false;
        intervals.push(window.setInterval(() => {
          if (clicked) return;
          const submit = previewRoot.current?.querySelector<HTMLButtonElement>(".eod-guided-submit");
          if (!submit || submit.disabled) return;
          clicked = true;
          submit.click();
          window.clearInterval(intervals[intervals.length - 1]);
        }, 100));
      }
    }
    return () => {
      timers.forEach((timer) => window.clearTimeout(timer));
      intervals.forEach((timer) => window.clearInterval(timer));
    };
  }, [guide]);

  return <div ref={previewRoot} className="workspace paper-eod preview-workspace">
    <SidebarNav
      activeView="review"
      initiallyCollapsed
      onNewChat={() => undefined}
      counts={{ tasks: { count: 0, label: "No pending tasks" }, review: { count: 0, label: "No outstanding EODs" } }}
      onNavigate={(next) => {
        if (next === "review") window.location.search = "?preview-eod=structured";
        else if (next === "day") window.location.search = "?preview-today";
        else if (next === "tasks") window.location.search = "?preview-tasks";
        else if (next === "insights") window.location.search = "?preview-insights";
        else if (next === "settings") window.location.search = "?preview-settings-workspace";
      }}
    />
    <div className="stage"><header className="masthead"><div><p>September 14</p><h1>EOD review</h1></div><div className="mast-actions"><button className="icon" type="button" aria-label="Notifications"><Bell size={17} aria-hidden /></button><button className="icon" type="button" aria-label="Refresh this page"><RefreshCw size={17} aria-hidden /></button><button className="avatar" type="button" aria-label="Profile for Preview Employee">PE</button></div></header><main className="page">
    {submitted ? <EodSubmittedReport
      status="submitted"
      date="2026-09-14"
      markdown={structuredPreviewMarkdown}
      report={{ structured_report: submitted, markdown: structuredPreviewMarkdown }}
      focusReceipt={!initialSubmitted}
      onAllEods={() => setSubmitted(null)}
      onToday={() => setSubmitted(null)}
    /> : <EodStructuredComposer
      reportId="preview-structured-eod"
      structured={report}
      reportDate="2026-09-14"
      dayLabel="today"
      authorName="Preview Employee"
      returnedFeedback={returned ? { managerNotes: "Add the staging plan before resubmitting.", reviewedAt: "2026-09-10T09:10:00.000Z" } : null}
      loomEnabled
      shiftOpen={shiftOpen}
      onOpenDashboard={() => undefined}
      screenshots={(portalTarget) => <details className="eod-screenshot-context">
        <summary>{SCREENSHOT_GALLERY.processed} screenshot samples</summary>
        <div className="eod-screenshot-body"><p>Sampled activity context only.</p><EodScreenshotPanel context={SCREENSHOT_CONTEXT} gallery={SCREENSHOT_GALLERY} resolveSrc={RESOLVE_SRC} portalTarget={portalTarget} /></div>
      </details>}
      onSave={async (input) => {
        await new Promise((resolve) => window.setTimeout(resolve, 220));
        if (failSaveOnce.current) {
          failSaveOnce.current = false;
          throw Object.assign(new Error("The report changed while it was being saved. Reload it before editing again."), { status: 409 });
        }
        // Hand the stored copy back, as the production workspace does.
        setReport((current) => normalizeEodStructuredReport({ ...current, ...input }));
        return "saved";
      }}
      onWriteSummary={async (input, onChunk, signal) => {
        await new Promise((resolve) => window.setTimeout(resolve, 500));
        if (failOnce.current) {
          failOnce.current = false;
          throw new Error("The summary could not be written. Try again.");
        }
        const text = `Completed: ${(input.completed as string[]).join("; ")}. In progress: ${(input.inProgress as string[]).join("; ")}. Next: ${(input.next as string[]).join("; ")}.`;
        for (const chunk of text.match(/.{1,20}/g) ?? []) {
          if (signal.aborted) break;
          onChunk(chunk);
          await new Promise((resolve) => window.setTimeout(resolve, 24));
        }
        return { source: "assembled" as const };
      }}
      onSubmit={async (input) => {
        await new Promise((resolve) => window.setTimeout(resolve, 260));
        if (failSubmitOnce.current) {
          failSubmitOnce.current = false;
          throw new Error("The report could not be submitted. Check your connection and try again.");
        }
        setSubmitted(normalizeEodStructuredReport({ ...report, ...input }));
        return "saved";
      }}
      onRedraft={() => undefined}
      onDelete={() => undefined}
      onReload={() => new Promise((resolve) => window.setTimeout(resolve, 400))}
      onShowAllEods={() => undefined}
    />}
  </main></div></div>;
}

export default function EodPreview() {
  const params = new URLSearchParams(window.location.search);
  if (params.has("paper")) return <EodStudies />;
  if (isEodLetterPreview(params.get("preview-eod"))) return <EodLetterPreview
    key={`${params.get("preview-eod")}:${params.get("guide") ?? ""}:${params.get("theme") ?? ""}`}
    state={params.get("preview-eod") ?? "letter"}
    guide={params.get("guide")}
    theme={params.get("theme")}
  />;
  const structuredPreview = params.get("preview-eod") === "structured" || params.get("preview-eod") === "structured-submitted" || params.get("preview-eod") === "structured-fresh";
  const structuredFresh = params.get("preview-eod") === "structured-fresh";
  if (structuredPreview) return <StructuredEodPreview key={`${params.get("preview-eod")}:${params.get("guide") ?? ""}:${params.get("theme") ?? ""}:${params.has("returned") ? "returned" : ""}`} initialSubmitted={params.get("preview-eod") === "structured-submitted"} fresh={structuredFresh || params.has("blank") || params.has("summary-error")} blank={params.has("blank")} failSummary={params.has("summary-error")} theme={params.get("theme")} returned={params.has("returned")} guide={params.get("guide")} saveConflict={params.has("save-conflict")} submitError={params.has("submit-error")} shiftOpen={params.has("shift-open")} />;
  return <LegacyEodPreview params={params} />;
}

function LegacyEodPreview({ params }: { params: URLSearchParams }) {
  const refiningPreview = params.has("refining");
  /* The two states the EOD composer owns beyond the draft itself: an open
     shift (the draft cannot be rebuilt) and the destructive delete action. */
  const shiftOpenPreview = params.has("shift-open");
  const deletePreview = params.has("delete");
  /* The landing state: the day has not ended, so there is no draft to write
     yet and the page offers the clock-out instead. */
  const startPreview = params.has("start");
  const shotsPreview = params.has("shots");
  const stressPreview = params.has("shots-stress");
  const pendingPreview = params.has("shots-pending");
  const [draftedAnyway, setDraftedAnyway] = useState(false);
  const waitingPreview = pendingPreview && !draftedAnyway;
  const loomPreview = params.has("loom");
  const loadingPreview = params.has("loading");
  const recordedStatus = params.has("approved") ? "approved" : params.has("submitted") ? "submitted" : null;
  const [recordedOpen, setRecordedOpen] = useState(Boolean(recordedStatus));
  const [markdown, setMarkdown] = useState(draft);
  const [submitted, setSubmitted] = useState(false);
  if (recordedStatus && recordedOpen) return <div className="workspace preview-workspace"><section className="stage"><header className="masthead"><div><p>September 14</p><h1>EOD review</h1></div></header><main className="page">
    <EodSubmittedReport status={recordedStatus} markdown={params.has("no-content") ? null : markdown} date="2026-09-14" onAllEods={() => setRecordedOpen(false)} onToday={() => setRecordedOpen(false)} />
  </main></section></div>;
  if (recordedStatus) return <div className="workspace preview-workspace"><section className="stage"><header className="masthead"><div><p>September 14</p><h1>EOD review</h1></div></header><main className="page">
    <section className="panel eod-start">
      <header className="eod-start-head"><FileCheck2 size={20} /><div><h2>Your EODs</h2><p>Read your submitted report or finish an earlier day’s EOD.</p></div></header>
      <div className="eod-start-earlier"><ul><li><button type="button" onClick={() => setRecordedOpen(true)}><span className="eod-start-earlier-main"><strong>September 14</strong><small>Read submitted report</small></span><span className={`eod-pill ${recordedStatus}`}>{recordedStatus === "approved" ? "Approved" : "Submitted"}</span></button></li></ul></div>
    </section>
  </main></section></div>;
  if (loadingPreview) return <div className="workspace preview-workspace"><section className="stage"><header className="masthead"><div><p>September 2</p><h1>EOD review</h1></div></header><main className="page">
    <EodLoadingState title="Preparing Worktivity analysis…" detail="Checking today’s screenshots." progress="23 of 117 frames analyzed — 40 still analyzing." onDraftAnyway={() => undefined} />
  </main></section></div>;
  // The pending fixture keeps the preparing state visible until the employee
  // takes the Draft Anyway escape hatch, matching the live flow.
  if (waitingPreview) return <div className="workspace preview-workspace"><section className="stage"><header className="masthead"><div><p>September 2</p><h1>EOD review</h1></div></header><main className="page">
    <EodLoadingState
      title="Preparing Worktivity analysis…"
      detail="Checking today’s screenshots."
      progress="3 of 9 frames analyzed — 6 still analyzing."
      onDraftAnyway={() => setDraftedAnyway(true)}
    />
  </main></section></div>;
  // The landing state with an open shift: no draft can be written yet, so the
  // page offers the clock-out on the dashboard instead.
  if (startPreview) return <div className="workspace preview-workspace"><section className="stage"><header className="masthead"><div><p>September 2</p><h1>EOD review</h1></div></header><main className="page">
    <section className="panel eod-start">
      <header className="eod-start-head">
        <FileCheck2 size={20} />
        <div>
          <h2>Prepare today’s EOD</h2>
          <p>Build the report from today’s recorded work, review every line, then submit it. Drafting does not submit anything.</p>
        </div>
      </header>
      <EodShiftOpenNotice prefix={EOD_SHIFT_OPEN_PREFIX} suffix={EOD_SHIFT_OPEN_SUFFIX.companion} onClockOut={() => undefined} />
      <div className="eod-start-actions" />
    </section>
  </main></section></div>;
  return <div className="workspace preview-workspace"><section className="stage"><header className="masthead"><div><p>September 2</p><h1>EOD review</h1></div></header><main className="page">
    {submitted ? <section className="panel eod-submitted" role="status">
      <div className="eod-submitted-head"><button type="button" className="quiet-action" onClick={() => setSubmitted(false)}><ArrowLeft size={14} aria-hidden="true" /> All EODs</button></div>
      <CheckedMoment />
      <strong>EOD submitted</strong>
      <p>Your report is with your manager. You are done for today.</p>
    </section> : <EodComposer initialMarkdown={markdown} source="ai" redrafting={refiningPreview} busy={false} screenshotContext={pendingPreview ? PENDING_CONTEXT : stressPreview ? STRESS_CONTEXT : shotsPreview ? SCREENSHOT_CONTEXT : null} screenshotGallery={pendingPreview ? PENDING_GALLERY : stressPreview ? STRESS_GALLERY : shotsPreview ? SCREENSHOT_GALLERY : null} screenshotResolveSrc={stressPreview ? STRESS_RESOLVE_SRC : shotsPreview ? RESOLVE_SRC : undefined} screenshotSyncUnavailable={params.has("shots-unavailable")} loomEnabled={loomPreview} onLoomPreview={async () => ({ title: "Settlement walkthrough", durationSeconds: 326, createdLocalDate: "2026-09-14", verdict: "same_day", usableForDay: true, metadataAvailable: true })} onLoomDraft={async () => ({ ok: true })} onRedraft={() => setMarkdown(draft)} onDelete={deletePreview ? () => undefined : undefined} shiftOpen={shiftOpenPreview} onOpenDashboard={shiftOpenPreview ? () => undefined : undefined} onRefine={async (_current, feedback, annotations) => { setMarkdown(`${draft}\n\n## Notes\n- Refined from employee feedback: ${feedback || "(none)"}${annotations.length ? ` (+ ${annotations.length} notes)` : ""}`); return true; }} onSubmit={(final) => { setMarkdown(final); setSubmitted(true); }} />}
  </main></section></div>;
}
