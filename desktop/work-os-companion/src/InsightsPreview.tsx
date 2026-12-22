import { useEffect, useMemo, useState } from "react";
import { Moon, Sun } from "lucide-react";
import { applyAppearance, type TextSize, type ThemePreference } from "./appearance";
import { PersonalInsights, type InsightDialogState } from "./InsightsView";
import SidebarNav from "./SidebarNav";
import { applyDayScenario, DEFAULT_DEBUG_SCENARIO, insightsFixture } from "./scenarios";
import type { DayData, InsightDay, InsightUpdateKinds, InsightsData } from "./types";
import { insightPlanTotals, type InsightMetricKey } from "./insights";

type Range = InsightsData["range"];
type PreviewState = "dense" | "empty" | "loading" | "error" | "stale";

const NUMERIC_KEYS = [
  "observedSeconds", "pausedSeconds", "planned", "plannedCompleted", "carryOver", "overdue", "updates",
  "outputEvidence", "activityContext", "trackedMinutes", "tasksCompleted", "tasksOpen", "completed",
  "progressed", "deferred", "carried", "unplanned", "outcomesOnTime", "outcomesLate", "sessionCorrections",
] as const;

function totalsOf(days: InsightDay[]): InsightsData["totals"] {
  return Object.fromEntries(NUMERIC_KEYS.map((key) => [key, days.reduce((sum, day) => sum + Number(day[key] ?? 0), 0)])) as unknown as InsightsData["totals"];
}

function updateKindsOf(days: InsightDay[]): InsightUpdateKinds {
  return days.reduce<InsightUpdateKinds>((sum, day) => {
    const kinds = day.updatesByKind;
    if (!kinds) return sum;
    return {
      progress: sum.progress + kinds.progress,
      starting: sum.starting + kinds.starting,
      completionClaim: sum.completionClaim + kinds.completionClaim,
      blocked: sum.blocked + kinds.blocked,
      priorityChange: sum.priorityChange + kinds.priorityChange,
      unplannedWork: sum.unplannedWork + kinds.unplannedWork,
    };
  }, { progress: 0, starting: 0, completionClaim: 0, blocked: 0, priorityChange: 0, unplannedWork: 0 });
}

function consistencyOf(days: InsightDay[], totals: InsightsData["totals"]): InsightsData["consistency"] {
  let currentStreak = 0;
  for (let index = days.length - 1; index >= 0; index -= 1) {
    const day = days[index]!;
    if (Number(day.tasksCompleted ?? 0) > 0 || Number(day.updates ?? 0) > 0) currentStreak += 1;
    else break;
  }
  const best = days.reduce<{ date: string; tasksCompleted: number } | null>((winner, day) =>
    !winner || day.tasksCompleted > winner.tasksCompleted ? { date: day.date, tasksCompleted: day.tasksCompleted } : winner, null);
  return {
    dayCount: days.length,
    daysWithGoal: days.filter((day) => Boolean(day.goal?.text?.trim())).length,
    daysWithUpdate: days.filter((day) => Number(day.updates ?? 0) > 0).length,
    daysWithCompletion: days.filter((day) => Number(day.tasksCompleted ?? 0) > 0).length,
    currentStreak,
    commitmentRate: totals.planned > 0 ? Math.round((totals.plannedCompleted / totals.planned) * 100) : null,
    bestDay: best && best.tasksCompleted > 0 ? best : null,
  };
}

function zeroDay(day: InsightDay): InsightDay {
  return {
    ...day,
    observedSeconds: 0,
    pausedSeconds: 0,
    pauseRatio: 0,
    planned: 0,
    plannedCompleted: 0,
    carryOver: 0,
    overdue: 0,
    updates: 0,
    updatesByKind: undefined,
    outputEvidence: 0,
    activityContext: 0,
    trackedMinutes: 0,
    topApps: [],
    tasksCompleted: 0,
    tasksOpen: 0,
    completed: 0,
    progressed: 0,
    deferred: 0,
    carried: 0,
    unplanned: 0,
    outcomesOnTime: 0,
    outcomesLate: 0,
    sessionCorrections: 0,
    goal: undefined,
    goalSet: false,
    references: [],
    planStatus: "none",
    planAdherence: { selected: 0, selectedCompleted: 0, deferred: 0, removalProposed: 0 },
    completedOutsidePlan: null,
    sessionQuality: { status: "valid", message: null },
  };
}

function refreshFixture(fixture: InsightsData, days: InsightDay[]): InsightsData {
  const totals = totalsOf(days);
  const comparison = fixture.comparison
    ? { ...fixture.comparison, range: fixture.range, days: fixture.range === "day" ? fixture.comparison.days.slice(-1) : fixture.comparison.days }
    : undefined;
  if (comparison) {
    if (fixture.range === "day" && comparison.days.length) {
      comparison.from = comparison.days[0]!.date;
      comparison.through = comparison.days[0]!.date;
    }
    comparison.totals = totalsOf(comparison.days);
  }
  return {
    ...fixture,
    days,
    from: days[0]?.date ?? fixture.from,
    through: days.at(-1)?.date ?? fixture.through,
    totals,
    updateKinds: updateKindsOf(days),
    consistency: consistencyOf(days, totals),
    comparison,
    brief: {
      ...fixture.brief,
      nextFocus: fixture.brief.nextFocus.length ? fixture.brief.nextFocus : ["Follow up on the remaining task in this period's record."],
    },
  };
}

/** Deterministic preview fixture covering every daily plan state, unplanned
 * completion, a correction, app time and a comparison period. It is dev-only;
 * production always renders the authenticated InsightsData payload. */
function pressPreviewFixture(day: DayData, range: Range, through: string, state: PreviewState, long = false, options: { comparison?: string; tracking?: string; sources?: string } = {}): InsightsData {
  const base = insightsFixture(day, range, through);
  if (state === "empty") {
    const days = base.days.map(zeroDay);
    const totals = totalsOf(days);
    return {
      ...base,
      days,
      totals,
      updateKinds: { progress: 0, starting: 0, completionClaim: 0, blocked: 0, priorityChange: 0, unplannedWork: 0 },
      consistency: base.consistency ? { ...base.consistency, daysWithGoal: 0, daysWithUpdate: 0, daysWithCompletion: 0, currentStreak: 0, commitmentRate: null, bestDay: null } : undefined,
      comparison: base.comparison ? { ...base.comparison, days: base.comparison.days.map(zeroDay), totals: totalsOf(base.comparison.days.map(zeroDay)) } : base.comparison,
      evidenceSources: base.evidenceSources?.map((source) => ({ ...source, evidenceCount: 0 })),
      brief: { generated: false, summary: "No work recorded in this range.", wins: [], attention: [], nextFocus: [], referenceIds: [] },
      freshness: { ...base.freshness, stale: false, staleAt: null, error: null },
    };
  }
  const sourceDays = base.days.map((item) => ({ ...item }));
  // `planned` here counts plan items; the day totals are derived from it below.
  const cases: Array<Partial<InsightDay>> = [
    { planStatus: "confirmed", planned: 3, plannedCompleted: 3, tasksCompleted: 3, observedSeconds: 22800, pausedSeconds: 1200, updates: 3, goal: { text: "Ship the checkout review", provenance: "employee" }, goalSet: true, outcomesOnTime: 2, outcomesLate: 1, sessionQuality: { status: "valid", message: null } },
    { planStatus: "confirmed", planned: 3, plannedCompleted: 1, tasksCompleted: 2, observedSeconds: 14400, pausedSeconds: 600, updates: 2, goal: { text: "Finish the checkout revisions", provenance: "employee" }, goalSet: true, outcomesOnTime: 1, outcomesLate: 1, sessionQuality: { status: "valid", message: null } },
    { planStatus: "confirmed", planned: 4, plannedCompleted: 0, tasksCompleted: 1, observedSeconds: 7200, pausedSeconds: 900, updates: 1, goal: { text: "Unblock the client portal", provenance: "ai_draft" }, goalSet: true, outcomesOnTime: 0, outcomesLate: 1, sessionQuality: { status: "needs_correction", message: "Session end was not observed.", sessionId: "preview-session-17", clockedInAt: "2026-09-17T14:00:00.000Z" }, sessionCorrections: 1 },
    { planStatus: "none", planned: 0, plannedCompleted: 0, tasksCompleted: 2, observedSeconds: 9600, pausedSeconds: 300, updates: 2, goal: { text: null, provenance: null }, goalSet: false, outcomesOnTime: 1, outcomesLate: 0, sessionQuality: { status: "valid", message: null } },
    { planStatus: "draft", planned: 0, plannedCompleted: 0, tasksCompleted: 2, observedSeconds: 6000, pausedSeconds: 600, updates: 1, goal: { text: "Draft the release notes", provenance: "suggested" }, goalSet: true, outcomesOnTime: 1, outcomesLate: 0, sessionQuality: { status: "valid", message: null } },
    { planStatus: "closed", planned: 2, plannedCompleted: 2, tasksCompleted: 2, observedSeconds: 18000, pausedSeconds: 1200, updates: 3, goal: { text: "Close the weekly report", provenance: "employee" }, goalSet: true, outcomesOnTime: 2, outcomesLate: 0, sessionQuality: { status: "valid", message: null } },
    { planStatus: "confirmed", planned: 3, plannedCompleted: 1, tasksCompleted: 2, observedSeconds: 12000, pausedSeconds: 900, updates: 4, goal: { text: "Finish the checkout revisions", provenance: "employee" }, goalSet: true, outcomesOnTime: 1, outcomesLate: 1, sessionQuality: { status: "valid", message: null }, sessionCorrections: 0 },
  ];
  const count = sourceDays.length;
  const start = Math.max(0, count - cases.length);
  for (let index = start; index < count; index += 1) {
    // Anchored to the last case, so a single day matches the same day in 7 days.
    const offset = cases.length - count + index;
    const next = { ...sourceDays[index]!, ...cases[offset]! } as InsightDay;
    const outside = next.tasksCompleted - next.plannedCompleted;
    next.planAdherence = { selected: next.planned, selectedCompleted: next.plannedCompleted, deferred: next.planStatus === "closed" ? 1 : 0, removalProposed: 0 };
    next.completedOutsidePlan = next.planStatus === "none" ? null : outside;
    next.planned += outside;
    next.plannedCompleted = next.tasksCompleted;
    next.deferred = next.planStatus === "closed" ? 1 : 0;
    next.carried = offset % 3 === 1 ? 2 : 0;
    next.carryOver = next.carried;
    next.overdue = offset % 4 === 2 ? 1 : 0;
    next.unplanned = offset === 4 ? 1 : 0;
    next.progressed = Math.max(0, (next.updates ?? 0) - 1);
    next.updatesByKind = {
      progress: Math.max(0, (next.updates ?? 0) - 1),
      starting: offset % 3 === 0 ? 1 : 0,
      completionClaim: 0,
      blocked: offset === 2 ? 1 : 0,
      priorityChange: offset === 4 ? 1 : 0,
      unplannedWork: offset === 5 ? 1 : 0,
    };
    next.outputEvidence = offset % 2 === 0 ? 2 : 1;
    next.activityContext = 1;
    next.trackedMinutes = 180 - offset * 12;
    next.topApps = [
      { name: "Figma", minutes: Math.max(10, 80 - offset * 6) },
      { name: "Chrome", minutes: Math.max(8, 60 - offset * 5) },
      { name: "Slack", minutes: 25 },
    ];
    next.references = [
      ...(next.goal?.text ? [{ type: "plan" as const, id: `preview-plan-${next.date}`, date: next.date, label: `Plan · ${next.goal.text}`, target: next.date }] : []),
      ...Array.from({ length: Math.min(3, next.tasksCompleted) }, (_, taskIndex) => ({
        type: "task" as const,
        id: `preview-task-${next.date}-${taskIndex}`,
        date: next.date,
        label: ["Close the checkout review", "Verify the portal handoff", "Update the reporting notes"][(taskIndex + offset) % 3]!,
        target: `preview-task-${taskIndex}`,
        completed: true,
      })),
      ...(next.planAdherence.selected > next.planAdherence.selectedCompleted ? [{ type: "task" as const, id: `preview-open-${next.date}`, date: next.date, label: "Confirm the launch checklist", target: "preview-task-open", completed: false }] : []),
      ...Array.from({ length: Math.min(2, next.updates ?? 0) }, (_, noteIndex) => ({
        type: "check_in" as const,
        id: `preview-checkin-${next.date}-${noteIndex}`,
        date: next.date,
        label: noteIndex ? "Shared a progress note with the team" : "Reviewed the open checkout issues",
        target: "inline",
      })),
      ...(next.outputEvidence ? [{ type: "evidence" as const, id: `preview-evidence-${next.date}`, date: next.date, label: "Checkout review notes", target: "inline" }] : []),
    ];
    sourceDays[index] = next;
  }
  if (long && sourceDays.length) {
    const last = sourceDays[sourceDays.length - 1]!;
    last.goal = { text: "Finalize the enterprise client onboarding handoff, reconcile the cross-functional launch checklist, and prepare the accessibility review notes for the design system working group.", provenance: "employee" };
    last.goalSet = true;
    last.planStatus = "confirmed";
    last.planned = 15;
    last.plannedCompleted = 14;
    last.completedOutsidePlan = 3;
    last.planAdherence = { selected: 12, selectedCompleted: 11, deferred: 0, removalProposed: 0 };
    last.tasksCompleted = 14;
    last.observedSeconds = 359999;
    last.trackedMinutes = 540;
    last.topApps = [
      { name: "Enterprise Resource Planning — Finance & Operations Workspace", minutes: 240 },
      { name: "Customer Relationship Management", minutes: 180 },
      { name: "Design system documentation and component review", minutes: 120 },
    ];
    last.references = last.references.map((reference, index) => index === 0
      ? { ...reference, label: "Complete the cross-functional onboarding documentation, accessibility review, and launch handoff checklist for the enterprise client portal" }
      : reference);
  }
  const days = range === "day" ? sourceDays.slice(-1) : sourceDays;
  let fixture = refreshFixture(base, days);
  if (options.comparison === "missing") {
    fixture = { ...fixture, comparison: undefined };
  } else if (options.comparison === "zero" && fixture.comparison) {
    const zeroDays = fixture.comparison.days.map(zeroDay);
    fixture = { ...fixture, comparison: { ...fixture.comparison, days: zeroDays, totals: totalsOf(zeroDays) } };
  }
  if (options.tracking === "missing") {
    fixture = {
      ...fixture,
      days: fixture.days.map((day) => ({ ...day, activityContext: 0, trackedMinutes: 0, topApps: [] })),
      totals: { ...fixture.totals, trackedMinutes: 0 },
    };
  }
  if (options.sources === "missing") {
    fixture = { ...fixture, evidenceSources: undefined };
  }
  fixture = {
    ...fixture,
    freshness: state === "stale"
      ? { ...fixture.freshness, stale: true, staleAt: new Date().toISOString(), error: "Preview stale cache" }
      : { ...fixture.freshness, stale: false, staleAt: null, error: null },
  };
  return fixture;
}

function parseInitial(params: URLSearchParams) {
  const range = (["day", "7d", "30d"] as const).find((value) => value === params.get("range")) ?? "7d";
  const state = (["dense", "empty", "loading", "error", "stale"] as const).find((value) => value === params.get("state")) ?? "dense";
  const metric = (["tasks", "session", "checkins"] as const).find((value) => value === params.get("metric")) ?? "tasks";
  const dialogValue = params.get("dialog");
  const dialog = dialogValue === "day" || dialogValue === "daily" || dialogValue === "compare" || dialogValue === "appTime" ? dialogValue : null;
  return {
    range,
    state,
    metric,
    dialog,
    date: params.get("date") ?? undefined,
    through: params.get("through") ?? undefined,
    theme: params.get("theme") === "dark" ? "dark" : "light",
    text: params.get("text") === "medium" ? "medium" : "small",
    synthesis: params.get("synthesis") ?? "prose",
    controls: params.has("controls"),
    folds: params.get("folds") ?? "",
    long: params.get("long") === "1",
    comparison: params.get("comparison") ?? "",
    tracking: params.get("tracking") ?? "",
    sources: params.get("sources") ?? "",
  } as const;
}

/** Dev-only rendered-QA harness for the production Press Insights components.
 * `?preview-insights` renders clean production components with the deterministic
 * fixture; add `&controls=1` for state switches, or use the gallery route. */
export default function InsightsPreview() {
  const params = new URLSearchParams(window.location.search);
  const initial = useMemo(() => parseInitial(params), []);
  const [range, setRange] = useState<Range>(initial.range);
  const [state, setState] = useState<PreviewState>(initial.state);
  const [metric, setMetric] = useState<InsightMetricKey>(initial.metric);
  const [dialog, setDialog] = useState<InsightDialogState>(initial.dialog ? { kind: initial.dialog, ...(initial.dialog === "day" && initial.date ? { date: initial.date } : {}) } : null);
  const [date, setDate] = useState<string | undefined>(initial.date);
  const [through, setThrough] = useState<string>(initial.through ?? "");
  const [theme, setTheme] = useState<ThemePreference>(initial.theme);
  const [text, setText] = useState<TextSize>(initial.text);
  const [synthesis, setSynthesis] = useState(initial.synthesis);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    applyAppearance({ textSize: text, mascotSize: "large", theme }, document.documentElement, theme === "dark");
  }, [text, theme]);

  const day = useMemo(() => applyDayScenario(null, {
    ...DEFAULT_DEBUG_SCENARIO,
    enabled: true,
    dayState: "clocked_in",
    emptyTasks: false,
    emptyEvidence: false,
  }) as DayData, []);
  const currentDate = day.shiftDate;
  const effectiveThrough = through || currentDate;
  const fixture = useMemo(
    () => pressPreviewFixture(day, range, effectiveThrough, state === "loading" || state === "error" ? "dense" : state, initial.long, {
      comparison: initial.comparison,
      tracking: initial.tracking,
      sources: initial.sources,
    }),
    [day, range, effectiveThrough, state, initial.long, initial.comparison, initial.tracking, initial.sources],
  );
  const data = state === "loading" || state === "error" ? null : fixture;

  const synthesizeRequest = async (_args: { range: Range; through: string }) => {
    await new Promise((resolve) => window.setTimeout(resolve, 420));
    if (synthesis === "failed") throw new Error("Preview synthesis failure");
    if (synthesis === "evidence") {
      return {
        synthesis: "**What went well**\n\nNo wins were selected from this record.\n\n**Needs attention**\n\nNothing was selected from this record.\n\n**Next focus**\n\nNo next focus was selected from this record.",
        mode: "evidence" as const,
      };
    }
    const totals = fixture.totals;
    const plan = insightPlanTotals(fixture.days);
    return {
      synthesis: `**What went well**\n\n${totals.tasksCompleted} tasks were completed in this range, with ${plan.completed} of ${plan.planned} planned tasks completed. Session time held at ${Math.floor(totals.observedSeconds / 3600)}h ${String(Math.round((totals.observedSeconds % 3600) / 60)).padStart(2, "0")}m.\n\n**Needs attention**\n\n${totals.outcomesLate} completed tasks landed after their due dates, and ${totals.updatesByKind?.blocked ?? fixture.updateKinds?.blocked ?? 0} ${(totals.updatesByKind?.blocked ?? fixture.updateKinds?.blocked ?? 0) === 1 ? "blocker was" : "blockers were"} reported through check-ins.\n\n**Next focus**\n\nReview the carried work and set the next action for the remaining plan items.`,
      mode: "ai" as const,
    };
  };

  const previewKey = `${state}:${metric}:${date ?? ""}:${dialog?.kind ?? ""}:${synthesis}:${initial.long ? "long" : ""}:${initial.comparison}:${initial.tracking}:${initial.sources}`;
  const controls = initial.controls;

  useEffect(() => {
    if (initial.folds !== "all") return;
    const frame = window.requestAnimationFrame(() => {
      document.querySelectorAll<HTMLDetailsElement>(".ip-fold").forEach((details) => { details.open = true; });
    });
    return () => window.cancelAnimationFrame(frame);
  }, [initial.folds, previewKey, data]);

  return <div className="workspace preview-workspace press-insights">
    <SidebarNav
      activeView="insights"
      initiallyCollapsed
      onNavigate={(view) => {
        if (view === "day") window.location.assign("?preview-today&preview-state=active");
        else if (view !== "insights") setNotice("This preview covers employee Insights only.");
      }}
      onNewChat={() => setNotice("This preview covers employee Insights only.")}
    />
    <div className="stage">
      <header className="masthead">
        <div>
          <p>Preview</p>
          <div className="masthead-title-row"><h1>Insights</h1></div>
        </div>
        <div className="mast-actions">
          <button type="button" className="icon" aria-label="Toggle preview theme" title="Toggle preview theme" onClick={() => setTheme(theme === "dark" ? "light" : "dark")}>
            {theme === "dark" ? <Sun size={16} aria-hidden="true" /> : <Moon size={16} aria-hidden="true" />}
          </button>
          <span className="avatar" aria-hidden="true">DZ</span>
        </div>
      </header>

      {controls ? (
        <nav className="preview-insights-controls" aria-label="Preview states">
          <div>
            <span>Range</span>
            {(["day", "7d", "30d"] as const).map((value) => <button key={value} type="button" aria-pressed={range === value} onClick={() => { setRange(value); setDialog(null); }}>{value === "day" ? "Today" : value === "7d" ? "7 days" : "30 days"}</button>)}
          </div>
          <div>
            <span>State</span>
            {(["dense", "empty", "loading", "error", "stale"] as const).map((value) => <button key={value} type="button" aria-pressed={state === value} onClick={() => { setState(value); setDialog(null); }}>{value}</button>)}
          </div>
          <div>
            <span>Metric</span>
            {(["tasks", "session", "checkins"] as const).map((value) => <button key={value} type="button" aria-pressed={metric === value} onClick={() => { setMetric(value); setDialog(null); }}>{value}</button>)}
          </div>
          <div>
            <span>Open</span>
            {([["day", "Day record"], ["daily", "Daily breakdown"], ["compare", "Compare"], ["appTime", "App time"]] as const).map(([value, label]) => <button key={value} type="button" aria-pressed={dialog?.kind === value} onClick={() => setDialog(dialog?.kind === value ? null : { kind: value })}>{label}</button>)}
          </div>
          <div>
            <span>Synthesis</span>
            {(["prose", "evidence", "failed"] as const).map((value) => <button key={value} type="button" aria-pressed={synthesis === value} onClick={() => { setSynthesis(value); setDialog(null); }}>{value}</button>)}
          </div>
          <div>
            <span>Theme</span>
            <button type="button" aria-pressed={theme === "light"} onClick={() => setTheme("light")}>light</button>
            <button type="button" aria-pressed={theme === "dark"} onClick={() => setTheme("dark")}>dark</button>
            <button type="button" aria-pressed={text === "small"} onClick={() => setText("small")}>text small</button>
            <button type="button" aria-pressed={text === "medium"} onClick={() => setText("medium")}>text medium</button>
          </div>
        </nav>
      ) : null}

      <PersonalInsights
        key={previewKey}
        data={data}
        loading={state === "loading"}
        range={range}
        onRange={(value) => { setRange(value); setDialog(null); }}
        onOpenToday={() => window.location.assign("?preview-today&preview-state=active")}
        onReference={(reference) => {
          if (reference.type === "task" || reference.type === "plan") {
            window.location.assign(reference.type === "task" ? "?preview-tasks&scenario=details" : "?preview-today&preview-state=active");
          } else {
            setNotice(`Inline ${reference.type === "check_in" ? "check-in" : "evidence"} record: ${reference.label}`);
          }
        }}
        onCorrect={(quality, dateLabel) => setNotice(`Preview session correction · ${dateLabel}${quality.message ? ` · ${quality.message}` : ""}`)}
        through={effectiveThrough}
        currentDate={currentDate}
        onThrough={(next) => { setThrough(next); setDate(undefined); }}
        onRetry={() => setState("dense")}
        refreshing={false}
        synthesizeRequest={synthesizeRequest}
        initialDate={date}
        initialMetric={metric}
        initialDialog={dialog}
      />
      {notice ? <div className="preview-insights-toast" role="status">{notice}<button type="button" onClick={() => setNotice("")}>Dismiss</button></div> : null}
    </div>
  </div>;
}
