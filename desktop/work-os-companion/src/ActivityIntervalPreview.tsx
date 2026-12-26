import { useEffect, useMemo, useState } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { ActivityIntervalCard } from "./ActivityIntervalCard";
import { ActivityIntervalList } from "./ActivityIntervalList";
import type { RecapNextStepsToastState } from "./RecapNextStepsToast";
import type { SaveRecap } from "./RecapSaveFeedback";
import { workOsKeys } from "./queryClient";
import type { ActivityInterval, ActivityIntervalEvidence } from "./types";

/** DEV-only visual review surface for Activity Interval Reviews (design §9.1).
 * Renders the real Tasks-tab stream with deterministic fixture data, inline
 * thumbnail sources, and a local decision handler so confirm/amend can be
 * exercised without the API. Never shipped; see main.tsx preview routes. */

const DATE = "2026-09-28";

const shot = (label: string) => `data:image/svg+xml;utf8,${encodeURIComponent(
  `<svg xmlns="http://www.w3.org/2000/svg" width="160" height="100"><rect width="160" height="100" fill="#182018"/><text x="12" y="56" fill="#a8f15b" font-family="monospace" font-size="13">${label}</text></svg>`,
)}`;

const evidence: ActivityIntervalEvidence[] = [
  { summaryId: "frame-1", capturedAt: "2026-09-28T14:20:00.000Z", visibleApp: "VS Code", frameSummary: "Editing the activity interval engine in the repository.", usedInModel: true, rawImageShown: true, selectionReason: "first+raw", retained: true },
  { summaryId: "frame-2", capturedAt: "2026-09-28T14:41:00.000Z", visibleApp: "Windows Terminal", frameSummary: "Test output passing in the terminal.", usedInModel: true, rawImageShown: false, selectionReason: "app_transition", retained: true },
  { summaryId: "frame-3", capturedAt: "2026-09-28T15:02:00.000Z", visibleApp: "Google Chrome", frameSummary: "Companion Tasks tab open in the browser.", usedInModel: true, rawImageShown: false, selectionReason: "app_transition", retained: true },
  { summaryId: "frame-4", capturedAt: "2026-09-28T15:14:00.000Z", visibleApp: "VS Code", frameSummary: "Reviewing the diff before commit.", usedInModel: true, rawImageShown: true, selectionReason: "last+raw", retained: true },
];

const base = {
  promptKind: "hourly_fallback" as const,
  generationStatus: "ready" as const,
  generatedAt: "2026-09-28T15:18:00.000Z",
  failureReason: null,
};

const fixtures: ActivityInterval[] = [
  {
    ...base,
    id: "fixture-inferred",
    windowStart: "2026-09-28T14:17:00.000Z",
    windowEnd: "2026-09-28T15:17:00.000Z",
    label: "2:17–3:17 PM",
    reviewStatus: "inferred",
    headline: "Implementation and verification in the Work OS codebase",
    detail: "Worked in VS Code with terminal verification, then inspected the companion UI in the browser.",
    activities: [
      "2:20–2:41 PM — VS Code: editing the activity interval engine.",
      "2:41–3:02 PM — Terminal: running the recap tests.",
      "3:02–3:14 PM — Chrome: inspecting the companion Tasks stream.",
    ],
    workflow: ["implementation", "verification", "UI inspection"],
    uncertainties: ["whether the change was pushed", "whether the test run finished"],
    recordedActivity: [
      { description: "Pushed 3 commits to WrazyAI/work-os", relation: "performed", url: "https://github.com/WrazyAI/work-os/compare/abc123" },
      { description: "Pull request #42 (Recorded in GitHub on the recap card) merged", relation: "performed", url: "https://github.com/WrazyAI/work-os/pull/42" },
      { description: "CI for your commit on main: Work OS CI", relation: "triggered", url: "https://github.com/WrazyAI/work-os/actions/runs/1" },
    ],
    employeeFeedback: null,
    reviewedAt: null,
    evidenceExpired: false,
    evidenceCount: 4,
    evidence,
    coverage: { framesRecorded: 28, framesAnalyzed: 8 },
  },
  {
    ...base,
    id: "fixture-confirmed",
    windowStart: "2026-09-28T13:17:00.000Z",
    windowEnd: "2026-09-28T14:17:00.000Z",
    label: "1:17–2:17 PM",
    reviewStatus: "confirmed",
    headline: "Repository review and issue triage",
    detail: "Reviewed open pull requests and triaged the incoming issue list in the browser.",
    employeeFeedback: null,
    reviewedAt: "2026-09-28T14:20:00.000Z",
    evidenceExpired: false,
    evidenceCount: 3,
    evidence: evidence.slice(0, 3),
  },
  {
    ...base,
    id: "fixture-amended",
    windowStart: "2026-09-28T12:17:00.000Z",
    windowEnd: "2026-09-28T13:17:00.000Z",
    label: "12:17–1:17 PM",
    reviewStatus: "amended",
    headline: "Pairing session on the activity recap copy",
    detail: "Worked through the recap wording in the editor with a teammate.",
    employeeFeedback: "Also reviewed the deploy logs for the earlier release.",
    reviewedAt: "2026-09-28T13:25:00.000Z",
    evidenceExpired: false,
    evidenceCount: 2,
    evidence: evidence.slice(0, 2),
  },
  {
    ...base,
    id: "fixture-expired",
    windowStart: "2026-09-28T11:17:00.000Z",
    windowEnd: "2026-09-28T12:17:00.000Z",
    label: "11:17 AM–12:17 PM",
    reviewStatus: "inferred",
    headline: "Morning planning and inbox review",
    detail: "Planned the day and worked through the inbox. The screenshots for this interval have left retention.",
    employeeFeedback: null,
    reviewedAt: null,
    evidenceExpired: true,
    evidenceCount: 2,
    evidence: evidence.slice(0, 2).map((entry) => ({ ...entry, retained: false })),
  },
  {
    ...base,
    id: "fixture-unavailable",
    windowStart: "2026-09-28T10:17:00.000Z",
    windowEnd: "2026-09-28T11:17:00.000Z",
    label: "10:17–11:17 AM",
    generationStatus: "unavailable",
    reviewStatus: "inferred",
    headline: null,
    detail: null,
    employeeFeedback: null,
    reviewedAt: null,
    failureReason: "no_usable_frames",
    evidenceExpired: false,
    evidenceCount: 0,
    evidence: [],
  },
];

export default function ActivityIntervalPreview() {
  const params = new URLSearchParams(window.location.search);
  // ?more seeds an older page still available so the open edge (count line +
  // Load more) renders for review; clicking it exercises the real fetch path.
  const moreAvailable = params.has("more");
  const nextStepsPreview = params.get("next-steps");
  const [intervals, setIntervals] = useState(fixtures);
  const [editRequested, setEditRequested] = useState(false);
  const [nextSteps, setNextSteps] = useState<RecapNextStepsToastState | null>(null);
  // Seed the cache before the list mounts: a query with no data would start a
  // real fetch and its rejection could override the fixture. The stream reads
  // an infinite query, so the fixture carries its paged shape.
  const intervalPages = (current: ActivityInterval[]) => ({
    pages: [{
      date: DATE,
      intervals: current,
      nextCursor: moreAvailable ? `${current.at(-1)?.windowEnd ?? ""}|${current.at(-1)?.id ?? ""}` : null,
      total: moreAvailable ? 34 : current.length,
    }],
    pageParams: [null],
  });
  const client = useMemo(() => {
    const seeded = new QueryClient({ defaultOptions: { queries: { retry: false, staleTime: Infinity } } });
    seedIntervalPages(seeded, fixtures);
    return seeded;
  }, []); // eslint-disable-line react-hooks/exhaustive-deps -- ?more is read once per mount
  useEffect(() => {
    seedIntervalPages(client, intervals);
  }, [client, intervals]); // eslint-disable-line react-hooks/exhaustive-deps -- ?more is read once per mount

  function seedIntervalPages(seeded: QueryClient, current: ActivityInterval[]) {
    seeded.setQueryData(workOsKeys.activityIntervals(DATE), intervalPages(current));
    const unapproved = current.filter((interval) => interval.generationStatus === "ready" && interval.reviewStatus === "inferred");
    seeded.setQueryData([...workOsKeys.activityIntervals(DATE), "inferred"], intervalPages(unapproved));
  }

  const decide: SaveRecap = async (id, action, feedback) => {
    const prior = intervals.find((interval) => interval.id === id);
    if (!prior) return { saved: false };
    if (params.has("save-feedback")) await new Promise((resolve) => window.setTimeout(resolve, 1600));
    if (params.get("save-feedback") === "error") return { saved: false, error: "The recap could not be saved. Try again." };
    const saved: ActivityInterval = {
      ...prior,
      reviewStatus: action === "confirm" ? "confirmed" : "amended",
      employeeFeedback: action === "amend" ? (feedback ?? null) : prior.employeeFeedback,
      detail: action === "amend" && feedback ? `${prior.detail}\n\nEmployee addition: ${feedback}` : prior.detail,
      reviewedAt: "2026-09-28T15:30:00.000Z",
    };
    setIntervals((current) => current.map((interval) => interval.id === id ? saved : interval));
    if (nextStepsPreview) {
      const baseItems: NonNullable<RecapNextStepsToastState["moment"]["items"]> = [
        {
          proposalId: `${saved.id}-done`,
          operation: "complete_task",
          status: "pending",
          title: "Finish the rollout checklist",
          rationale: "The recap shows the checklist work was completed.",
          taskId: "task-rollout",
          editable: false,
        },
        {
          proposalId: `${saved.id}-new`,
          operation: "create_task",
          status: "pending",
          title: "Verify the rollout with the team",
          rationale: "The evidence shows a concrete follow-up was left open.",
          taskId: null,
          editable: true,
        },
      ];
      const build = (status: NonNullable<RecapNextStepsToastState["moment"]["status"]>): RecapNextStepsToastState => ({
        moment: {
          intervalId: saved.id,
          label: saved.label,
          status,
          items: status === "ready" || status === "done" ? baseItems : [],
          states: {},
          failures: {},
          error: status === "failed" ? "Next steps could not be drafted from this recap." : null,
        },
        onDecide: (item, decision) => setNextSteps((current) => current ? {
          ...current,
          moment: {
            ...current.moment,
            states: { ...current.moment.states, [item.proposalId]: decision === "skip" ? "skipped" : "applied" },
          },
        } : current),
        onRetry: () => setNextSteps(build("ready")),
        onDismiss: () => setNextSteps(null),
      });
      if (nextStepsPreview === "progress") {
        setNextSteps(build("drafting"));
        window.setTimeout(() => setNextSteps((current) => current ? build("ready") : current), 1400);
      } else if (nextStepsPreview === "ready") setNextSteps(build("ready"));
      else if (nextStepsPreview === "drafting") setNextSteps(build("drafting"));
      else if (nextStepsPreview === "failed") setNextSteps(build("failed"));
      else if (nextStepsPreview === "empty") setNextSteps(build("empty"));
    }
    return { saved: true, interval: saved };
  };

  const resolveSrc = (summaryId: string) => shot(summaryId.replace("frame-", "Frame "));

  return (
    <QueryClientProvider client={client}>
      <div className="avatar-window" style={{ width: "100%", maxWidth: 400, minHeight: "100vh", padding: 12, background: "var(--ui-ground)" }}>
        <ActivityIntervalCard
          interval={intervals[0]}
          timezone="UTC"
          onDecide={decide}
          onEdit={() => setEditRequested(true)}
          resolveSrc={resolveSrc}
        />
        {editRequested ? (
          <div className="avatar-recap-edit" style={{ marginTop: 8 }}>
            <span>Editing your recap</span>
            <button type="button" onClick={() => setEditRequested(false)}>Cancel</button>
          </div>
        ) : null}
        <ActivityIntervalList
          date={DATE}
          enabled
          timezone="UTC"
          onDecide={decide}
          decidingId={null}
          resolveSrc={resolveSrc}
          nextSteps={nextSteps}
          onViewInApp={(recap) => { location.search = `?preview-recaps${recap ? `&recap=${recap.id}` : ""}`; }}
        />
      </div>
    </QueryClientProvider>
  );
}
