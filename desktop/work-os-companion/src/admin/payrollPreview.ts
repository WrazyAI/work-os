import type {
  PayrollAuditRow, PayrollDayResult, PayrollFinding, PayrollReview, PayrollReviewStatus, PayrollTotals,
} from "@wrazy/work-os-shared/payroll/contracts";
import { payrollCorrectionOption } from "@wrazy/work-os-shared/payroll/corrections";
import {
  addPayrollDays, currentPayrollWindowForDate, payrollIsStandardWindow, payrollPayDateForThrough, payrollStandardWindow, payrollWeeks, payrollWindowDayCount,
} from "@wrazy/work-os-shared/payroll/window";
import { setDebugSession } from "../api";
import { PEOPLE } from "./adminFixtures";
import { todayIso } from "./data";

/** The scripted backend behind `?preview-admin&section=payroll`.
 *
 * The shipped page runs against it unchanged: the same requests, paging,
 * totals, revision checks, refusals and background runs as the real API, held
 * in memory and discarded on reload. Every person, hour and finding is
 * invented. Development only; no request leaves the page. */

const SCENARIOS = {
  dense: "Two pay periods for a small team, in every status",
  large: "Several pages of history",
  sparse: "One audit",
  empty: "Nothing recorded",
  loading: "Reads that never answer",
  error: "Reads fail past the automatic retry, then recover on Retry",
  readonly: "The server refuses every write",
  legacy: "A server that does not report the approved total",
  rebuilding: "The first audit is building a new revision",
} as const;
export type PayrollScenario = keyof typeof SCENARIOS;

export function payrollScenario(value: string | null): PayrollScenario {
  return value !== null && Object.hasOwn(SCENARIOS, value) ? value as PayrollScenario : "dense";
}

interface PreviewRequest { method: string; path: string; status: number; body?: unknown }
declare global { interface Window { __payrollRequests?: PreviewRequest[]; __payrollFail?: string } }

const ORG = "org-preview";
const ZONE = "America/New_York";
const ROSTER_PAGE = 4;
const TEAM = [
  ...PEOPLE.map(({ id, name }) => ({ id, name })),
  { id: "p-9", name: "Maximiliana Wolfeschlegelstein-Featherstonehaugh" },
  { id: "p-10", name: "Nora Ellis" },
];
const WORK = [
  ["Release checks", "Checked the staging sequence and documented a rollback path.", "Confirm the release owner."],
  ["Customer support", "Reviewed support requests and assigned the incoming queue.", "Follow up on two outstanding tickets."],
  ["Design system", "Reviewed contrast and updated the component library.", "Check keyboard navigation in the picker."],
];

type Record_ = { review: PayrollReview; name: string; days: PayrollDayResult[]; findings: PayrollFinding[]; deleted: boolean; steps: number };
const zero = (): PayrollTotals => ({ recorded: 0, eligibleTracked: 0, outside: 0, break: 0, inactivity: 0, held: 0, manualExcluded: 0, recommended: 0, approved: 0 });
const sum = (days: PayrollDayResult[]) => days.reduce((all, { minutes }) => {
  for (const key of Object.keys(all) as (keyof PayrollTotals)[]) all[key] += minutes[key];
  return all;
}, zero());
const at = (date: string, minutes: number) => Date.parse(`${date}T05:00:00Z`) + minutes * 60_000;

function analyze(id: string, personId: string, from: string, through: string, seed: number, clean: boolean) {
  const scope = { organizationId: ORG, personId };
  const findings: PayrollFinding[] = [];
  const add = (date: string, over: Partial<PayrollFinding> & Pick<PayrollFinding, "kind" | "reason">, start: number, minutes: number) => {
    const key = `${over.kind}:${date}:${start}`;
    findings.push({
      id: `${id}-${key}`, key, scope, dayId: `${id}-${date}`, date, status: "auto_excluded", effect: "exclude",
      span: { startMs: at(date, start), endMs: at(date, start + minutes) }, durationMs: minutes * 60_000, minutes,
      sourceHash: key, blocksApproval: false, requiredAction: "none", citations: [{ type: "interval", id: `recap-${date}`, revision: 2 }], ...over,
    });
  };
  const days: PayrollDayResult[] = [];
  for (let offset = 0; offset < payrollWindowDayCount(from, through); offset += 1) {
    const date = addPayrollDays(from, offset);
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    // Weekends have no record, except one Saturday shift; one weekday is missing.
    if (weekday === 0 || (weekday === 6 && offset !== (seed % 2 ? 5 : 12)) || offset === 8 + seed % 5) continue;
    const absent = offset === 3 && seed % 3 === 0;
    const recorded = absent ? 0 : weekday === 6 ? 135 : offset === 9 ? 640 : 380 + (seed * 43 + offset * 67) % 130;
    const breakMinutes = absent || weekday === 6 ? 0 : 30;
    const inactivity = !absent && (offset + seed) % 4 === 0 ? 6 : 0;
    const outside = offset === 1 ? 5 : 0;
    const held = !clean && offset === 2 ? 42 : 0;
    const start = 8 * 60 + (offset * 7) % 25;
    if (breakMinutes) add(date, { kind: "break", reason: "Break time is unpaid and excluded once." }, 12 * 60 + 30, 30);
    if (inactivity) add(date, { kind: "inactivity", reason: "Continuous verified zero activity for 3 minutes or more is excluded from pay.",
      frameSummaryIds: [`90000000-0000-4000-8000-${date.replaceAll("-", "")}0001`, `90000000-0000-4000-8000-${date.replaceAll("-", "")}0002`] }, 14 * 60 + 5, 6);
    if (outside) add(date, { kind: "outside_window", reason: "Recorded time began before the scheduled shift." }, start - 5, 5);
    if (held) add(date, { kind: "possible_work", status: "needs_review", effect: "hold", requiredAction: "decide", blocksApproval: true,
      reason: "Recorded time has no matching activity, but a recap describes a client call. Decide whether it is payable.",
      frameSummaryIds: [`90000000-0000-4000-8000-${date.replaceAll("-", "")}0003`] }, 16 * 60 + 10, held);
    if (!clean && offset === 4) add(date, { kind: "unverified_gap", status: "needs_review", effect: "acknowledge", requiredAction: "acknowledge",
      reason: "Tracked time has no valid activity coverage for 17 minutes and stays payable after acknowledgement." }, 10 * 60 + 14, 17);
    const structural = !clean && absent;
    if (structural) add(date, { kind: "no_session", status: "needs_correction", effect: "acknowledge", requiredAction: "correct", blocksApproval: true,
      span: null, durationMs: 0, reason: "The schedule expects a shift, but no session was recorded." }, 0, 0);
    if (!clean && offset === 10) add(date, { kind: "low_evidence", status: "needs_review", effect: "acknowledge", requiredAction: "acknowledge",
      reason: "More than 20% of this day's tracked time is unverified." }, 13 * 60, 40);
    const recommended = recorded - breakMinutes - inactivity - outside - held;
    days.push({
      id: `${id}-${date}`, scope, date, week: offset < 7 ? 1 : 2, partition: [],
      exactMs: { payable: recommended * 60_000, break: breakMinutes * 60_000, inactivity: inactivity * 60_000, held: held * 60_000, manual: 0, outside: outside * 60_000 },
      minutes: { ...zero(), recorded, eligibleTracked: recorded - outside, outside, break: breakMinutes, inactivity, held, recommended },
      findings: [], blockers: structural ? ["No session was recorded for a scheduled shift"] : [], sourceHash: `${id}-${date}`, decisionKeys: [],
      evidence: { scheduleSource: "employee_schedule", sampledFrames: absent ? 0 : 3 + offset % 3,
        sessions: absent ? [] : [{ recorded: { startMs: at(date, start), endMs: at(date, start + recorded) }, eligible: null }] },
    });
  }
  return { days, findings };
}

const open = (finding: PayrollFinding) => finding.kind !== "low_evidence" && (finding.status === "needs_review" || finding.status === "needs_correction");

function build(index: number, person: typeof TEAM[number], window: { from: string; through: string }, status: PayrollReviewStatus, used = false): Record_ {
  const id = `audit-${index + 1}`;
  const payDate = payrollPayDateForThrough(window.through);
  const analyzed = status !== "failed" && status !== "analyzing";
  const { days, findings } = analyzed ? analyze(id, person.id, window.from, window.through, index, status !== "needs_review") : { days: [], findings: [] };
  const weeks = payrollWeeks(window.from, window.through);
  const [title, summary, item] = WORK[index % WORK.length]!;
  const cite = [{ type: "interval" as const, id: `recap-${window.from}`, revision: 2 }];
  const scope = { organizationId: ORG, personId: person.id };
  const run = analyzed ? null : {
    id: `run-${id}`, reviewId: id, scope, targetRevision: 1, asOf: `${payDate}T12:00:00Z`, rowVersion: "1",
    progress: {
      phase: "evidence" as const, message: status === "failed" ? "The time-tracking read was incomplete." : "Reading activity evidence.",
      days: 11, daysDone: status === "failed" ? 6 : 3, framesClassified: 0, framesReused: 0, findings: 0, remaining: 4,
      status: status === "failed" ? "failed" as const : "running" as const, nextAttemptAt: null,
    },
  };
  const review: PayrollReview = {
    id, scope, period: { ...window, payDate, timezone: ZONE, weeks }, status: status === "analyzing" ? "draft" : status,
    token: { rowVersion: "1", analysisRevision: analyzed ? 1 + index % 2 : 0, sourceHash: `source-${id}` },
    totals: sum(days), blockers: [], run, approval: null, retentionExpiresAt: `${addPayrollDays(payDate, 30)}T00:00:00Z`,
    firstExportAt: null, evidenceChangedSinceApproval: false, providerVerifiedAt: analyzed ? `${window.through}T21:20:00Z` : null,
    recapStats: { employeeReviewed: 31, autoApproved: 4, pending: 0 }, usage: null,
    briefs: analyzed ? [
      { week: 1, status: "ready", title: title!, summary: summary!, summaryCitations: cite, themes: [{ heading: title!, detail: summary!, citations: cite }],
        openItems: [{ text: item!, citations: cite }], gaps: ["One capture window had incomplete coverage."], sourceHash: "week-1" },
      index % 3 === 1
        ? { week: 2, status: "failed", title: "", summary: "", summaryCitations: [], themes: [], openItems: [], gaps: [], sourceHash: "week-2" }
        : { week: 2, status: "ready", title: "Handoff and follow-through", summary: "Prepared the handoff and documented the remaining risks.", summaryCitations: cite,
          themes: [], openItems: [], gaps: [], sourceHash: "week-2" },
    ] : [],
    apps: analyzed ? { complete: index % 2 === 0, coverage: [], enumLabels: {}, items: [["Google Chrome", 1120], ["Visual Studio Code", 860], ["Slack", 410],
      ["Figma", 330], ["Terminal", 260], ["Notion", 210], ["Zoom", 180], ["Google Sheets", 120], ["Preview", 60], ["Finder", 24]]
      .map(([name, minutes]) => ({ name: String(name), durationMs: Number(minutes) * 60_000, productivityCode: null })) } : null,
    sourceLabels: { [`interval:recap-${window.from}`]: { type: "interval", id: `recap-${window.from}`, revision: 2, label: "Recap · morning", title: title!, subtitle: null, status: "Employee confirmed" } },
  };
  const record: Record_ = { review, name: person.name, days, findings, deleted: false, steps: 0 };
  if (status === "approved") approve(record);
  if (status === "stale") review.evidenceChangedSinceApproval = true;
  if (used) review.usage = { status: "used", attestedAt: `${payDate}T15:00:00Z`, attestedBy: "admin", note: null, analysisRevision: review.token.analysisRevision };
  return record;
}

function approve(record: Record_) {
  const { review } = record;
  for (const day of record.days) day.minutes.approved = day.minutes.recommended;
  review.totals = sum(record.days);
  review.status = "approved";
  review.approval = {
    id: `approval-${review.id}`, reviewId: review.id, scope: review.scope, revision: review.token.analysisRevision, period: review.period,
    approvedAt: `${review.period.payDate}T14:05:00Z`, approvedBy: "admin", note: null, totals: review.totals,
    days: record.days.map((day) => ({ date: day.date, minutes: day.minutes, status: "resolved" })), briefs: review.briefs,
    snapshotHash: `7f3a9c21d4e8${review.id}`, schemaVersion: "payroll-approval-v1", identity: { displayName: record.name }, findings: [],
  };
}

function records(scenario: PayrollScenario, today: string): Record_[] {
  if (scenario === "empty") return [];
  const latest = payrollStandardWindow(currentPayrollWindowForDate(today).from);
  const earlier = (window: { from: string }) => payrollStandardWindow(window.from);
  const states: PayrollReviewStatus[] = ["needs_review", "approved", "failed", "ready", "needs_review", "analyzing", "approved", "ready", "needs_review", "approved"];
  if (scenario === "sparse") return [build(0, TEAM[0]!, latest, "needs_review")];
  const list = states.map((status, index) => build(index, TEAM[index]!, latest, status, index === 1));
  const older: PayrollReviewStatus[] = ["approved", "approved", "stale", "approved", "reopened"];
  const count = scenario === "large" ? 118 : older.length;
  let window = earlier(latest);
  for (let index = 0; index < count; index += 1) {
    if (index && index % TEAM.length === 0) window = earlier(window);
    list.push(build(states.length + index, TEAM[index % TEAM.length]!, window, older[index % older.length]!));
  }
  if (scenario === "rebuilding") {
    const { review } = list[0]!;
    review.run = { id: "run-rebuild", reviewId: review.id, scope: review.scope, targetRevision: review.token.analysisRevision + 1, asOf: `${today}T12:00:00Z`, rowVersion: "1",
      progress: { phase: "days", message: "Calculating daily hours.", days: 11, daysDone: 4, framesClassified: 12, framesReused: 5, findings: 0, remaining: 6, status: "running", nextAttemptAt: null } };
  }
  return list;
}

const active = (review: PayrollReview) => review.run?.progress.status === "queued" || review.run?.progress.status === "running";
const row = ({ review, name }: Record_): PayrollAuditRow => ({
  reviewId: review.id, personId: review.scope.personId, displayName: name, active: review.scope.personId !== "p-8", status: review.status,
  payDate: review.period.payDate, window: { from: review.period.from, through: review.period.through },
  analysisStatus: review.run?.progress.status ?? "done", analysisRevision: review.token.analysisRevision, totals: review.totals,
  canDelete: review.status !== "approved" && !review.approval && review.usage?.status !== "used",
});

export function installPayrollPreview(scenario: PayrollScenario) {
  const today = todayIso();
  const store = records(scenario, today);
  const reads = new Map<string, number>();
  const log: PreviewRequest[] = window.__payrollRequests = [];
  const passthrough = window.fetch;
  setDebugSession({ token: "preview-local", expiresAt: new Date(Date.now() + 86_400_000).toISOString(), organizationId: ORG, apiBase: window.location.origin });
  const ok = (body: unknown) => ({ status: 200, body });
  const refuse = (status: number, error: string, code?: string) => ({ status, body: { error, code } });
  const live = () => store.filter((entry) => !entry.deleted);
  const find = (id: string | undefined) => live().find((entry) => entry.review.id === id);
  const touch = ({ review }: Record_) => { review.token = { ...review.token, rowVersion: String(Number(review.token.rowVersion) + 1) }; };
  const settle = (record: Record_) => {
    record.review.totals = sum(record.days);
    record.review.status = record.findings.some(open) ? "needs_review" : "ready";
    touch(record);
  };

  const read = (url: URL) => {
    const params = url.searchParams;
    const [, , , , , , id, part] = url.pathname.split("/");
    if (!id && params.get("view") === "audits") {
      const name = params.get("q")?.toLowerCase() ?? "";
      const [from, through] = [params.get("from"), params.get("through")];
      const scope = live().map(row).filter((entry) => entry.displayName.toLowerCase().includes(name)
        && (!from || entry.window.through >= from) && (!through || entry.window.from <= through))
        // Newest window first, as the server lists them; a new audit may be for an older one.
        .sort((a, b) => b.payDate.localeCompare(a.payDate) || b.window.through.localeCompare(a.window.through) || b.window.from.localeCompare(a.window.from));
      const matching = scope.filter((entry) => !params.get("status") || entry.status === params.get("status"));
      const limit = Number(params.get("limit") ?? 50);
      const start = Number(params.get("cursor") ?? 0);
      const counts: Record<string, number> = {};
      for (const entry of scope) counts[entry.status] = (counts[entry.status] ?? 0) + 1;
      return ok({
        items: matching.slice(start, start + limit), total: matching.length, counts,
        nextCursor: start + limit < matching.length ? String(start + limit) : null,
        ...(scenario === "legacy" ? {} : { approvedMinutes: scope.reduce((all, entry) => all + (entry.status === "approved" ? entry.totals.approved : 0), 0) }),
      });
    }
    if (!id) {
      const payDate = params.get("payDate")!;
      const window = payrollStandardWindow(payDate);
      const start = Number(params.get("cursor") ?? 0);
      const people = TEAM.map((person) => {
        const own = live().find(({ review }) => review.scope.personId === person.id && review.period.from === window.from && review.period.through === window.through);
        return { personId: person.id, displayName: person.name, active: person.id !== "p-8", mapped: true, reviewId: own?.review.id ?? null,
          status: own?.review.status ?? "none", totals: own?.review.totals ?? zero(), workdays: own?.days.length ?? 0 };
      });
      return ok({ items: people.slice(start, start + ROSTER_PAGE), total: people.length, counts: {},
        nextCursor: start + ROSTER_PAGE < people.length ? String(start + ROSTER_PAGE) : null,
        period: { ...window, payDate, timezone: ZONE, weeks: payrollWeeks(window.from, window.through) } });
    }
    const record = find(decodeURIComponent(id));
    if (!record) return refuse(404, "Payroll review not found");
    if (!part) return ok(record.review);
    if (part === "days") return ok({ items: record.days, total: record.days.length, nextCursor: null });
    if (part === "findings") return ok({ items: record.findings, total: record.findings.length, nextCursor: null });
    const citation = { type: params.get("type"), id: params.get("id"), revision: Number(params.get("revision")) };
    return ok({ kind: "recap", citation, summary: record.review.sourceLabels?.[`${citation.type}:${citation.id}`] ?? { ...citation, label: "Recap", title: "Recap", subtitle: null, status: null }, recap: {
      id: citation.id, windowStart: `${record.review.period.from}T14:00:00Z`, windowEnd: `${record.review.period.from}T15:00:00Z`, label: "Morning", timezone: ZONE,
      generationStatus: "ready", reviewStatus: "confirmed", reviewSource: "employee", reviewVersion: citation.revision, payrollDate: record.review.period.from,
      headline: "Checked the staging sequence", detail: "Compared the release runbook with the staging order and recorded the rollback steps.",
      activities: ["Updated the runbook", "Reviewed the deployment log"], workflow: ["Runbook", "Staging", "Notes"], uncertainties: ["One window had no capture."],
      employeeFeedback: null, failureReason: null, reviewedAt: `${record.review.period.from}T16:00:00Z`, evidenceExpired: false,
      coverage: { framesRecorded: 8, framesAnalyzed: 6 }, evidence: [{ summaryId: null, capturedAt: `${record.review.period.from}T14:20:00Z`, visibleApp: "Google Docs", frameSummary: "Editing the release runbook.", usedInModel: true, retained: true }],
    } });
  };

  const write = (url: URL, body: Record<string, any>) => {
    const [, , , , , kind, id, action] = url.pathname.split("/");
    if (kind === "runs") {
      const record = live().find(({ review }) => review.run?.id === id);
      if (!record?.review.run || !active(record.review)) return refuse(409, "This payroll analysis already finished.");
      const { review } = record;
      const progress = review.run!.progress;
      if (body.action === "cancel") {
        if (body.rowVersion !== review.token.rowVersion) return refuse(409, "The payroll review changed. Reload it before cancelling.");
        review.run = { ...review.run!, progress: { ...progress, status: "canceled", message: "Canceled by an administrator." } };
        return ok(review.run);
      }
      record.steps += 1;
      const phases = ["recaps", "activity", "evidence", "classify", "days", "briefs"] as const;
      const phase = Math.max(record.steps, phases.indexOf(progress.phase as typeof phases[number]));
      if (phase < phases.length) {
        review.run = { ...review.run!, progress: { ...progress, status: "running", phase: phases[phase]!, daysDone: Math.min(progress.days, phase * 2 + 1), message: ["Reading recaps.", "Reading activity.", "Reading evidence.", "Classifying frames.", "Calculating daily hours.", "Writing weekly briefs."][phase]! } };
        return ok(review.run);
      }
      const seed = Number(review.id.split("-")[1]);
      const draft = build(seed - 1, { id: review.scope.personId, name: record.name }, review.period, "needs_review");
      Object.assign(record, { days: draft.days, findings: draft.findings, steps: 0 });
      Object.assign(review, { totals: draft.review.totals, briefs: draft.review.briefs, apps: draft.review.apps, sourceLabels: draft.review.sourceLabels,
        providerVerifiedAt: draft.review.providerVerifiedAt, status: "needs_review", evidenceChangedSinceApproval: false,
        blockers: payrollIsStandardWindow(review.period.payDate, review.period.from, review.period.through) ? [] : ["A partial window cannot be approved. Analyze the full pay period."],
        token: { ...review.token, analysisRevision: review.run!.targetRevision, sourceHash: `source-${review.id}-${review.run!.targetRevision}` },
        run: { ...review.run!, progress: { ...progress, phase: "done", status: "done", message: "Payroll draft ready." } } });
      touch(record);
      return ok(review.run);
    }
    if (!kind) {
      const { personId, payDate } = body;
      const window = body.from ? { from: String(body.from), through: String(body.through) } : payrollStandardWindow(payDate);
      const person = TEAM.find((entry) => entry.id === personId);
      if (!person) return refuse(400, "Payroll person not found");
      let record = store.find(({ review }) => review.scope.personId === personId && review.period.from === window.from && review.period.through === window.through);
      if (record?.review.status === "approved") return refuse(409, "Reopen the approved payroll review before analyzing it again.", "payroll_approved");
      if (record && !record.deleted && active(record.review)) return ok(record.review.run);
      if (!record) { record = build(store.length, person, window, "analyzing"); store.unshift(record); }
      record.deleted = false;
      record.steps = 0;
      const { review } = record;
      review.run = { id: `run-${review.id}-${Date.now()}`, reviewId: review.id, scope: review.scope, targetRevision: review.token.analysisRevision + 1, asOf: new Date().toISOString(), rowVersion: review.token.rowVersion,
        progress: { phase: "recaps", message: "Queued payroll analysis.", days: payrollWindowDayCount(window.from, window.through), daysDone: 0, framesClassified: 0, framesReused: 0, findings: 0, remaining: 0, status: "queued", nextAttemptAt: null } };
      return ok(review.run);
    }
    const record = find(decodeURIComponent(id ?? ""));
    if (!record) return refuse(404, "Payroll review not found");
    const { review } = record;
    if (action === "delete") {
      if (!row(record).canDelete) return refuse(409, "An approved or used audit cannot be deleted.");
      record.deleted = true;
      return ok({ reviewId: review.id, deletedAt: new Date().toISOString() });
    }
    if (body.rowVersion !== review.token.rowVersion || body.analysisRevision !== review.token.analysisRevision) return refuse(409, "The payroll review changed. Reload it.", "review_version_conflict");
    if (action === "usage") {
      review.usage = { status: body.status, attestedAt: new Date().toISOString(), attestedBy: "admin", note: null, analysisRevision: review.token.analysisRevision };
      touch(record);
      return ok(review);
    }
    if (action === "reopen") {
      if (!String(body.reason ?? "").trim()) return refuse(400, "A reason is required.");
      for (const day of record.days) day.minutes.approved = 0;
      Object.assign(review, { approval: null, totals: sum(record.days), status: "reopened" });
      touch(record);
      return ok(review);
    }
    if (review.approval || active(review)) return refuse(409, "This payroll review is read-only.");
    if (action === "approve") {
      if (review.status !== "ready" || review.blockers.length || review.totals.held) return refuse(409, "Resolve the remaining findings before approving.");
      approve(record);
      touch(record);
      return ok(review);
    }
    const finding = record.findings.find((entry) => entry.key === body.findingIds?.[0]);
    if (!finding || !open(finding)) return refuse(409, "This finding was already decided.");
    const minutes = record.days.find((day) => day.date === finding.date)!.minutes;
    const drop = body.action === "excluded" || (body.action === "corrected" && payrollCorrectionOption(finding.kind, body.correction)?.effect === "exclude");
    const taken = body.action === "corrected" ? minutes.recommended : finding.minutes;
    if (finding.effect === "hold") { minutes.held -= finding.minutes; minutes[drop ? "manualExcluded" : "recommended"] += finding.minutes; }
    else if (drop) { minutes.recommended -= taken; minutes.manualExcluded += taken; }
    finding.status = drop ? "resolved_excluded" : body.action === "acknowledged" ? "acknowledged" : "resolved_payable";
    for (const day of record.days) if (day.date === finding.date && body.action === "corrected") day.blockers = [];
    settle(record);
    return ok(review);
  };

  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request?.url ?? String(input), location.href);
    if (!/^\/api\/work-os\/admin\/payroll(\/|$)/.test(url.pathname)) return passthrough(input, init);
    const method = init?.method ?? request?.method ?? "GET";
    const body = method === "GET" ? undefined : JSON.parse(String(init?.body ?? "{}")) as Record<string, any>;
    let answer: { status: number; body: unknown };
    if (method === "GET") {
      const load = reads.get(url.pathname) ?? 0;
      reads.set(url.pathname, load + 1);
      if (scenario === "loading") return new Promise<Response>(() => undefined);
      await new Promise((resolve) => window.setTimeout(resolve, 180));
      answer = scenario === "error" && load < 2 ? refuse(503, "The payroll record did not answer.") : read(url);
    } else {
      await new Promise((resolve) => window.setTimeout(resolve, 260));
      answer = scenario === "readonly" || window.__payrollFail ? refuse(503, window.__payrollFail || "Payroll is not accepting changes right now.") : write(url, body!);
    }
    log.push({ method, path: url.pathname + url.search, status: answer.status, body });
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "Content-Type": "application/json" } });
  };
  return () => {
    window.fetch = passthrough;
    setDebugSession(null);
  };
}
