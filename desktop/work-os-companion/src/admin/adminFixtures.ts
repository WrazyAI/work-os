import type { InfiniteData, QueryClient } from "@tanstack/react-query";
import { taskCapabilities } from "@wrazy/work-os-shared/task-permissions";
import { adminKeys, ADMIN_STALE_MS, isoDaysAgo, normalizeAdminTaskList, todayIso } from "./data";
import { evidenceKind, evidenceKindBucket } from "@wrazy/work-os-shared/evidence-kinds";
import { formatConcernDate } from "@wrazy/work-os-shared/admin-concerns";
import { workOsKeys } from "../queryClient";
import type { ReadyRecapSummary } from "../NotificationsBell";
import type { ActivityInterval, ActivityIntervalsData, MemoryView, OutstandingEodDay, OutstandingEodsData, PendingSuggestion } from "../types";
import type {
  AdminConcernList,
  AdminConcernRow,
  AdminConcernSummary,
  AdminInsights,
  AdminInsightRange,
  AdminInsightTotals,
  AdminOverview,
  AdminTimeSeriesPoint,
  ConnectionsResponse,
  EvidenceResponse,
  EvidenceRow,
  EvidenceSummary,
  GhlIntegrationActorsResponse,
  GhlIntegrationStatusResponse,
  GhlIntegrationUsersResponse,
  GithubIntegrationActorsResponse,
  GithubIntegrationReposResponse,
  OrganizationResponse,
  PeopleResponse,
  PersonDetailResponse,
  PersonEngagementResponse,
  PromptEngagementSummary,
  ReportsResponse,
  SessionResponse,
  SystemStatusResponse,
} from "./types";

/** Deterministic fixtures for the dev-only `?preview-admin` harness. The data
 * is synthetic but shaped exactly like the API responses, so the rendered
 * states, empty states, and interactions can be verified without a live org.
 * `state=sparse` deliberately serves partial payloads — the collections and
 * embeds a live response can omit — so the normalizers and empty states are
 * exercised against the shapes the workspace actually returns. */

export const PEOPLE = [
  { id: "p-1", name: "Amara Okafor", role: "Design", email: "amara@example.com" },
  { id: "p-2", name: "Ben Sato", role: "Engineering", email: "ben@example.com" },
  { id: "p-3", name: "Chloe Marin", role: "Engineering", email: "chloe@example.com" },
  { id: "p-4", name: "Daniel Osei", role: "Operations", email: "daniel@example.com" },
  { id: "p-5", name: "Elif Kaya", role: "Design", email: "elif@example.com" },
  { id: "p-6", name: "Farid Haddad", role: "Engineering", email: "farid@example.com" },
  { id: "p-7", name: "Grace Lin", role: "Customer", email: "grace@example.com" },
  { id: "p-8", name: "Hugo Berg", role: "Engineering", email: "hugo@example.com" },
] as const;

// The preview is a working record, not a historical snapshot: its fourteen-day
// window follows the machine's current day so "today" measures, recaps, and
// report links exercise the same paths a live drawer does. Weekend days are
// skipped so the trend charts match the API's working-day series.
const DATES = (() => {
  const dates: string[] = [];
  for (let offset = 0; dates.length < 14; offset += 1) {
    const date = isoDaysAgo(offset);
    const weekday = new Date(`${date}T12:00:00Z`).getUTCDay();
    if (weekday === 0 || weekday === 6) continue;
    dates.unshift(date);
  }
  return dates;
})();

/** A deterministic, self-contained frame used by the admin fixture. It is a
 * data URI so rendered QA never fetches an external image or needs a session. */
const PREVIEW_SHOT_URL = `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="480" height="300"><rect width="480" height="300" fill="#1d211c"/><rect x="20" y="20" width="440" height="260" rx="10" fill="#f7f7f2"/><rect x="20" y="20" width="440" height="34" rx="10" fill="#e7e9e2"/><circle cx="38" cy="37" r="4" fill="#c94e43"/><circle cx="52" cy="37" r="4" fill="#c88918"/><circle cx="66" cy="37" r="4" fill="#5e9d27"/><text x="88" y="42" font-family="sans-serif" font-size="11" fill="#304033">app.wrazyhq.com/work-os/review</text><text x="40" y="86" font-family="sans-serif" font-size="16" font-weight="700" fill="#182018">Billing retry suite</text><rect x="40" y="104" width="210" height="9" rx="4" fill="#d9ded5"/><rect x="40" y="122" width="300" height="9" rx="4" fill="#d9ded5"/><rect x="40" y="150" width="180" height="9" rx="4" fill="#d9ded5"/><rect x="40" y="168" width="260" height="9" rx="4" fill="#d9ded5"/><rect x="40" y="204" width="120" height="26" rx="6" fill="#a8f15b"/><text x="56" y="221" font-family="sans-serif" font-size="11" font-weight="700" fill="#182018">Run tests</text></svg>`)}`;
const PREVIEW_TEXT_URL = `data:text/plain,${encodeURIComponent("Retry verification\n\nStaging retries completed after backoff.\n")}`;

export const PREVIEW_ATTACHMENTS = [
  {
    id: "evidence-t-1-image",
    title: "Retry handling for failed billing webhooks — completion evidence",
    note: "The retry dashboard after the staging run.",
    fileName: "retry-dashboard.png",
    contentType: "image/png",
    sizeBytes: 28_400,
    createdAt: `${DATES[DATES.length - 1]}T08:36:00.000Z`,
    url: PREVIEW_SHOT_URL,
  },
  {
    id: "evidence-t-1-file",
    title: "Retry handling for failed billing webhooks — completion evidence",
    note: "Retry logs from the staging verification.",
    fileName: "retry-verification.txt",
    contentType: "text/plain",
    sizeBytes: 2_048,
    createdAt: `${DATES[DATES.length - 1]}T08:34:00.000Z`,
    url: PREVIEW_TEXT_URL,
  },
] as const;

function timeSeries(): AdminTimeSeriesPoint[] {
  return DATES.map((date, index) => {
    const people = PEOPLE.map((person, personIndex) => ({
      personId: person.id,
      name: person.name,
      minutes: ((index * 37 + personIndex * 61) % 260) + (personIndex % 2 === 0 ? 60 : 0),
    })).filter((person, personIndex) => (index + personIndex) % 4 !== 0);
    return { date, totalMinutes: people.reduce((sum, person) => sum + person.minutes, 0), people };
  });
}

function overview(): AdminOverview {
  const people: AdminOverview["people"] = PEOPLE.map((person, index) => ({
    personId: person.id,
    displayName: person.name,
    email: person.email,
    roleProfile: person.role,
    timezone: "Europe/Berlin",
    schedule: { start: "09:00", end: "17:30", daysOfWeek: [1, 2, 3, 4, 5], timezone: "Europe/Berlin" },
    attendance: {
      state: (["active", "active", "paused", "active", "off_shift", "off_shift", "unknown", "active"] as const)[index],
      source: index === 6 ? "none" : "worktivity",
      observedAt: `${DATES[DATES.length - 1]}T09:${String(30 + index).padStart(2, "0")}:00.000Z`,
      freshness: index === 6 ? "unknown" : index === 5 ? "stale" : "fresh",
      clockedInAt: index === 6 ? null : `${DATES[DATES.length - 1]}T07:5${index % 10}:00.000Z`,
      clockedOutAt: null,
    },
    session: index === 6 ? null : { state: index === 2 ? "paused" : "active", clockedInAt: `${DATES[DATES.length - 1]}T07:55:00.000Z`, pausedSeconds: index * 120, observedSeconds: 5400 + index * 900, correctionStatus: index === 5 ? "needs_correction" : "ok" },
    updatesToday: index % 4 === 0 ? 3 : index % 3,
    substantiveUpdatesToday: index % 4 === 0 ? 2 : index % 2,
    recapsToday: 3,
    recapsReviewedToday: 2,
    lastRecapAt: `${DATES[DATES.length - 1]}T09:${String(10 + index).padStart(2, "0")}:00.000Z`,
    evidenceToday: (index * 5) % 7,
    tasksCompletedToday: index % 3 === 0 ? 2 : index % 2,
    lastUpdateAt: `${DATES[DATES.length - 1]}T08:${String(10 + index * 3).padStart(2, "0")}:00.000Z`,
    lastUpdateKind: index % 2 === 0 ? "progress" : "completion_claim",
    eodToday: index === 1 ? "pending_review" : index === 2 ? "approved" : null,
    eodOutstanding: index === 4 || index === 5 ? { days: 2, latest: null } : null,
  }));
  return {
    date: DATES[DATES.length - 1],
    generatedAt: `${DATES[DATES.length - 1]}T09:42:00.000Z`,
    counts: {
      people: PEOPLE.length,
      // The server counts a paused person here too.
      onShift: 5,
      paused: 1,
      offShift: 2,
      unknown: 1,
      updatesToday: 11,
      substantiveUpdatesToday: 7,
      recapsToday: people.reduce((sum, person) => sum + person.recapsToday, 0),
      recapsReviewedToday: people.reduce((sum, person) => sum + person.recapsReviewedToday, 0),
      tasksCompletedToday: 6,
      tasksOpen: 43,
      tasksOverdue: 5,
      evidenceToday: 24,
      evidenceActivityToday: 21,
      evidenceOutputToday: 3,
      reportsDraftedToday: 1,
      reportsSubmittedToday: 3,
      reportsPendingReview: 2,
      pendingReviewOldestAt: `${DATES[DATES.length - 1]}T02:15:00.000Z`,
      eodOutstandingPeople: 2,
      eodOutstandingDays: 3,
      disputedEvidence: 1,
    },
    people,
    recentActivity: [
      { id: "a-1", kind: "task_completed", at: `${DATES[DATES.length - 1]}T09:12:00.000Z`, personId: "p-2", personName: "Ben Sato", title: "Shipped the billing webhook retry", detail: "Task completed", provenance: "nifty" },
      { id: "a-2", kind: "update", at: `${DATES[DATES.length - 1]}T09:05:00.000Z`, personId: "p-1", personName: "Amara Okafor", title: "Progress update", detail: "Drafted the settings information architecture", provenance: "employee" },
      { id: "a-3", kind: "evidence", at: `${DATES[DATES.length - 1]}T08:58:00.000Z`, personId: "p-3", personName: "Chloe Marin", title: "Pull request opened", detail: "wrazy/agent-os #482", provenance: "github" },
      { id: "a-4", kind: "eod_submitted", at: `${DATES[DATES.length - 1]}T08:40:00.000Z`, personId: "p-2", personName: "Ben Sato", title: "EOD report submitted", detail: "Awaiting review", provenance: "employee" },
      { id: "a-5", kind: "recap", at: `${DATES[DATES.length - 1]}T08:15:00.000Z`, personId: "p-4", personName: "Daniel Osei", title: "Activity recap confirmed", detail: "10:00–11:00 window", provenance: "worktivity" },
      { id: "a-6", kind: "update", at: `${DATES[DATES.length - 1]}T07:50:00.000Z`, personId: "p-6", personName: "Farid Haddad", title: "Blocker raised", detail: "Waiting on staging credentials", provenance: "employee" },
    ],
    attention: [
      { code: "reports_pending_review", severity: "warn", count: 2, message: "2 EOD reports are waiting for review.", href: "/work-os/admin/review" },
      { code: "eod_outstanding", severity: "warn", count: 3, message: "3 workdays still have an unsubmitted EOD report.", href: "/work-os/admin/review" },
      { code: "tasks_overdue", severity: "info", count: 5, message: "5 open tasks are past their due date.", href: "/work-os/admin/tasks" },
      { code: "evidence_disputed", severity: "error", count: 1, message: "1 evidence item is disputed and needs a decision.", href: "/work-os/admin/evidence" },
    ],
    series: DATES.map((date, index) => ({ date, completed: (index * 3) % 7, updates: 4 + ((index * 5) % 9), recaps: 2 + ((index * 4) % 7), evidence: 12 + ((index * 7) % 18) })),
    timeSeries: timeSeries(),
    freshness: {
      niftySyncedAt: `${DATES[DATES.length - 1]}T09:35:00.000Z`,
      niftyTasksToday: 6,
      worktivityObservedAt: `${DATES[DATES.length - 1]}T09:40:00.000Z`,
      githubLastEventAt: `${DATES[DATES.length - 1]}T08:58:00.000Z`,
      githubEventsToday: 4,
      lastPlanAt: `${DATES[DATES.length - 1]}T07:20:00.000Z`,
      lastReportSubmittedAt: `${DATES[DATES.length - 1]}T08:40:00.000Z`,
    },
  };
}

/** The overview record the notification preview reads. It mirrors the record
 * seeded for the page, so the Admin tab and the Overview never disagree in a
 * rendered check. Sparse deliberately reuses the empty record: the panel must
 * render honest zeros rather than invent decisions the partial payload omits. */
export function adminPreviewOverview(state: "dense" | "empty" | "sparse"): AdminOverview {
  if (state !== "dense") {
    return {
      ...overview(),
      counts: { people: 1, onShift: 0, paused: 0, offShift: 0, unknown: 1, updatesToday: 0, substantiveUpdatesToday: 0, recapsToday: 0, recapsReviewedToday: 0, tasksCompletedToday: 0, tasksOpen: 0, tasksOverdue: 0, evidenceToday: 0, evidenceActivityToday: 0, evidenceOutputToday: 0, reportsDraftedToday: 0, reportsSubmittedToday: 0, reportsPendingReview: 0, pendingReviewOldestAt: null, eodOutstandingPeople: 0, eodOutstandingDays: 0, disputedEvidence: 0 },
      people: [],
      recentActivity: [],
      attention: [],
      series: DATES.map((date) => ({ date, completed: 0, updates: 0, recaps: 0, evidence: 0 })),
      timeSeries: DATES.map((date) => ({ date, totalMinutes: 0, people: [] })),
    };
  }
  return overview();
}

const CONCERN_PEOPLE = [
  { id: "p-1", name: "Amara Okafor", email: "amara@example.com" },
  { id: "p-2", name: "Ben Sato", email: "ben@example.com" },
] as const;

function previewSchedule(date: string) {
  return {
    startsAt: `${date}T09:00:00.000Z`,
    endsAt: `${date}T17:00:00.000Z`,
    timezone: "Europe/Berlin",
    scheduleId: "schedule-preview",
  };
}

function previewConcern(overrides: Partial<AdminConcernRow> & Pick<AdminConcernRow, "id" | "personId" | "kind" | "status" | "concernDate" | "label" | "title" | "detail" | "occurredAt">): AdminConcernRow {
  const person = CONCERN_PEOPLE.find((entry) => entry.id === overrides.personId) ?? CONCERN_PEOPLE[0];
  return {
    personName: person.name,
    personEmail: person.email,
    kindLabel: "Concern",
    severity: "warn",
    tone: "watch",
    timezone: "Europe/Berlin",
    detectedAt: overrides.occurredAt,
    conditionClearedAt: null,
    evidence: {},
    resolvedAt: null,
    resolvedByName: null,
    resolution: null,
    resolutionNote: null,
    supersededById: null,
    ...overrides,
  };
}

function previewPendingConcerns(): AdminConcernRow[] {
  const today = DATES[DATES.length - 1]!;
  const previous = DATES[DATES.length - 2]!;
  return [
    previewConcern({
      id: "concern-preview-inactivity",
      personId: "p-1",
      kind: "inactivity",
      kindLabel: "Inactivity",
      status: "pending",
      concernDate: today,
      label: "22 minutes without activity",
      title: "Amara has been inactive for 22 minutes",
      detail: "Last Worktivity sample at 9:20 AM. 22 minutes without activity.",
      occurredAt: `${today}T09:42:00.000Z`,
      evidence: {
        session: { id: "session-preview-1", state: "active", clockedInAt: `${today}T09:00:00.000Z`, clockedOutAt: null },
        attendance: { status: "working", observedAt: `${today}T09:20:00.000Z` },
        quietMinutes: 22,
      },
    }),
    previewConcern({
      id: "concern-preview-two-hours",
      personId: "p-2",
      kind: "no_clock_in_2h",
      kindLabel: "No clock-in after 2 hours",
      severity: "error",
      tone: "alert",
      status: "pending",
      concernDate: today,
      label: "No clock-in after 2 hours",
      title: "Ben is 2 hours late",
      detail: "Scheduled 9:00–5:00. No clock-in recorded after 2 hours.",
      occurredAt: `${today}T11:00:00.000Z`,
      evidence: { schedule: previewSchedule(today), session: null, lateMinutes: 120 },
    }),
    previewConcern({
      id: "concern-preview-eod",
      personId: "p-1",
      kind: "eod_missing",
      kindLabel: "Missing EOD",
      status: "pending",
      concernDate: previous,
      label: "EOD not submitted",
      title: `Amara didn't submit EOD for ${formatConcernDate(previous)}`,
      detail: `EOD for ${formatConcernDate(previous)} is still a draft.`,
      occurredAt: `${today}T09:00:00.000Z`,
      evidence: {
        schedule: previewSchedule(previous),
        session: { id: "session-preview-0", state: "clocked_out", clockedInAt: `${previous}T09:00:00.000Z`, clockedOutAt: `${previous}T17:00:00.000Z` },
        report: { id: null, date: previous, status: "draft", submittedAt: null },
        priorWorkday: previous,
      },
    }),
  ];
}

function previewResolvedConcerns(): AdminConcernRow[] {
  const previous = DATES[DATES.length - 3]!;
  return [
    previewConcern({
      id: "concern-preview-late",
      personId: "p-2",
      kind: "late_clock_in",
      kindLabel: "Late clock-in",
      status: "resolved",
      concernDate: previous,
      label: "Clocked in 42 minutes late",
      title: "Ben clocked in 42 minutes late",
      detail: "Scheduled 9:00–5:00. Clocked in at 9:42 (42 minutes late).",
      occurredAt: `${previous}T09:42:00.000Z`,
      resolvedAt: `${previous}T10:10:00.000Z`,
      resolvedByName: "Hugo Berg",
      resolution: "admin_resolved",
      evidence: {
        schedule: previewSchedule(previous),
        session: { id: "session-preview-2", state: "clocked_out", clockedInAt: `${previous}T09:42:00.000Z`, clockedOutAt: `${previous}T17:00:00.000Z` },
        lateMinutes: 42,
      },
    }),
    previewConcern({
      id: "concern-preview-recap",
      personId: "p-1",
      kind: "no_recap",
      kindLabel: "No recap review",
      status: "resolved",
      concernDate: previous,
      label: "No recaps reviewed",
      title: "Amara didn't review any recaps",
      detail: "3 recaps ready; 0 reviewed.",
      occurredAt: `${previous}T19:00:00.000Z`,
      resolvedAt: `${previous}T19:30:00.000Z`,
      resolvedByName: "Hugo Berg",
      resolution: "admin_resolved",
      evidence: {
        schedule: previewSchedule(previous),
        session: { id: "session-preview-3", state: "clocked_out", clockedInAt: `${previous}T09:00:00.000Z`, clockedOutAt: `${previous}T17:00:00.000Z` },
        readyRecaps: 3,
        reviewedRecaps: 0,
      },
    }),
  ];
}

function previewPendingByKind(pending: AdminConcernRow[]) {
  return {
    late_clock_in: pending.filter((row) => row.kind === "late_clock_in").length,
    no_clock_in_2h: pending.filter((row) => row.kind === "no_clock_in_2h").length,
    no_clock_in: pending.filter((row) => row.kind === "no_clock_in").length,
    inactivity: pending.filter((row) => row.kind === "inactivity").length,
    no_recap: pending.filter((row) => row.kind === "no_recap").length,
    eod_missing: pending.filter((row) => row.kind === "eod_missing").length,
  };
}

/** The masthead/rail count and the aggregate bell row for the preview. */
export function adminPreviewConcernSummary(state: "dense" | "empty" | "sparse"): AdminConcernSummary {
  if (state !== "dense") {
    return {
      generatedAt: new Date().toISOString(),
      counts: { pending: 0, pendingPeople: 0, resolvedLast30: 0 },
      pendingByKind: { late_clock_in: 0, no_clock_in_2h: 0, no_clock_in: 0, inactivity: 0, no_recap: 0, eod_missing: 0 },
      oldestPendingAt: null,
      latestPendingAt: null,
      acknowledgedAt: null,
      unread: 0,
      latest: null,
      notification: null,
    };
  }
  const pending = previewPendingConcerns();
  const latest = pending[1] ?? pending[0] ?? null;
  return {
    generatedAt: new Date().toISOString(),
    counts: { pending: pending.length, pendingPeople: 2, resolvedLast30: 2 },
    pendingByKind: previewPendingByKind(pending),
    oldestPendingAt: pending[2]?.occurredAt ?? null,
    latestPendingAt: latest?.occurredAt ?? null,
    acknowledgedAt: null,
    unread: pending.length,
    latest,
    notification: {
      title: "3 unresolved employee concerns",
      body: "2 teammates · 1 inactivity gap · 1 2-hour late clock-in · 1 missing EOD",
    },
  };
}

/** The People ledger's default pending/resolved reads for the preview. */
export function adminPreviewConcerns(state: "dense" | "empty" | "sparse", status: "pending" | "resolved"): AdminConcernList {
  const concerns = state === "dense"
    ? status === "pending" ? previewPendingConcerns() : previewResolvedConcerns()
    : [];
  const pending = state === "dense" ? previewPendingConcerns() : [];
  return {
    generatedAt: new Date().toISOString(),
    status,
    from: status === "resolved" ? isoDaysAgo(29) : null,
    to: status === "resolved" ? todayIso() : null,
    counts: {
      pending: pending.length,
      pendingPeople: pending.length ? 2 : 0,
      resolved: state === "dense" ? 2 : 0,
      filtered: concerns.length,
    },
    pendingByKind: previewPendingByKind(pending),
    concerns,
    truncated: false,
  };
}

function peopleResponse(): PeopleResponse {
  return {
    people: PEOPLE.map((person, index) => ({
      id: person.id,
      display_name: person.name,
      email: person.email,
      role_profile_id: index === 5 ? null : `role-${person.role.toLowerCase()}`,
      role_profile: index === 5 ? null : { id: `role-${person.role.toLowerCase()}`, name: person.role },
      active: index !== 5,
      excluded_from_concerns: person.id === "p-8",
      nifty_member_id: index === 5 ? null : `nifty-${person.id}`,
      worktivity_employee_id: index === 5 ? null : `wt-${person.id}`,
    })),
    roleProfiles: [
      { id: "role-design", name: "Design" },
      { id: "role-engineering", name: "Engineering" },
      { id: "role-operations", name: "Operations" },
      { id: "role-customer", name: "Customer" },
    ],
  };
}

function personDetail(personId: string): PersonDetailResponse {
  const person = PEOPLE.find((entry) => entry.id === personId) ?? PEOPLE[0];
  return {
    person: {
      id: person.id,
      display_name: person.name,
      email: person.email,
      role_profile_id: `role-${person.role.toLowerCase()}`,
      role_profile: { id: `role-${person.role.toLowerCase()}`, name: person.role },
      nifty_member_id: `nifty-${person.id}`,
      worktivity_employee_id: `wt-${person.id}`,
      active: true,
      excluded_from_concerns: person.id === "p-8",
      concerns_excluded_at: person.id === "p-8" ? "2026-12-10T12:00:00.000Z" : null,
      concerns_excluded_by_name: person.id === "p-8" ? "Amara Okafor" : null,
    },
    teams: [{ team_id: "team-1", is_manager: personId === "p-2", team: { id: "team-1", name: "Product", active: true } }],
    schedules: [{ start: "09:00", end: "17:30", timezone: "Europe/Berlin", effective_from: DATES[0] }],
    exceptions: [{ date: DATES[3], kind: "adjusted" }],
    sessions: DATES.slice(-5).reverse().map((date, index) => ({ shift_date: date, state: "closed", observed_seconds: 21600 + index * 600, updates: 2 + (index % 3) })),
    recapDays: DATES.slice(-5).reverse().map((date, index) => ({
      date,
      total: [3, 2, 1, 0, 2][index] ?? 0,
      reviewed: [2, 1, 0, 0, 1][index] ?? 0,
    })),
    // The drawer and the Review queue read the same fixture reports, so every
    // report row can open the record the queue serves.
    reports: reportsResponse("").reports.filter((report) => report.person?.id === personId).slice(0, 6),
    // `work_check_ins` shape: the live column is `input_text`, with the kind,
    // substance flag, and workday beside it.
    updates: Array.from({ length: 4 }, (_, index) => ({
      id: `chk-${personId}-${index}`,
      shift_date: DATES[DATES.length - 1],
      kind: "check_in",
      substantive: [true, true, true, false][index],
      input_text: ["Drafted the settings IA", "Reviewed the billing retries", "Paired on the migration script", "Blocked on staging credentials"][index],
      update_kind: ["progress", "completion_claim", "progress", "blocked"][index],
      occurred_at: `${DATES[DATES.length - 1]}T0${8 - index}:10:00.000Z`,
    })),
    intervals: [
      {
        id: `int-${personId}-1`,
        local_date: DATES[DATES.length - 1],
        window_start: `${DATES[DATES.length - 1]}T08:00:00.000Z`,
        window_end: `${DATES[DATES.length - 1]}T09:00:00.000Z`,
        prompt_kind: "follow_up",
        generation_status: "ready",
        review_status: "confirmed",
        headline: "Reviewed the settings IA and consolidated the mapping states.",
        ai_detail: "The interval covered the settings layout, mapping copy, and the first pass at the empty state.",
        final_detail: null,
        employee_feedback: null,
        timezone: "Europe/Berlin",
      },
      {
        id: `int-${personId}-2`,
        local_date: DATES[DATES.length - 1],
        window_start: `${DATES[DATES.length - 1]}T07:00:00.000Z`,
        window_end: `${DATES[DATES.length - 1]}T08:00:00.000Z`,
        prompt_kind: "hourly_fallback",
        generation_status: "ready",
        review_status: "inferred",
        headline: "Worked through the provider mapping review and the schedule exception copy.",
        ai_detail: "Observed the mapping review, the schedule exception note, and the workspace roster.",
        final_detail: null,
        employee_feedback: null,
        timezone: "Europe/Berlin",
      },
      {
        id: `int-${personId}-3`,
        local_date: DATES[DATES.length - 1],
        window_start: `${DATES[DATES.length - 1]}T06:00:00.000Z`,
        window_end: `${DATES[DATES.length - 1]}T07:00:00.000Z`,
        prompt_kind: "follow_up",
        generation_status: "ready",
        review_status: "amended",
        headline: "Confirmed the Worktivity employee mapping and the role profile.",
        ai_detail: "The interval covered the mapping form and the role profile selector.",
        final_detail: "Confirmed the mapping and added the missing team note.",
        employee_feedback: "The team note was missing.",
        timezone: "Europe/Berlin",
      },
    ],
    evidenceSummary: { total: 42, activity: 37, output: 5, ghl: 3, disputed: personId === "p-5" ? 1 : 0 },
  };
}

function promptSummary(overrides: Partial<PromptEngagementSummary>): PromptEngagementSummary {
  return {
    claimed: 0, shown: 0, fired: 0, failed: 0, permissionDenied: 0,
    clicked: 0, dismissed: 0, snoozed: 0, completed: 0,
    firstFiredAt: null, lastFiredAt: null, events: [],
    ...overrides,
  };
}

/** Delivery and presence for the drawer's seven-day record. The counts are
 * deliberately plausible rather than round: the section exists to show where a
 * prompt stopped, not to decorate the drawer with perfect adoption. */
function personEngagement(personId: string): PersonEngagementResponse {
  const today = DATES[DATES.length - 1];
  const at = (hour: number, minute: number) => `${today}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00.000Z`;
  const lastRecap = at(16, 2);
  const lastEod = at(17, 4);
  const lastPlan = at(9, 12);
  return {
    personId,
    from: isoDaysAgo(6),
    to: todayIso(),
    prompts: {
      recap: promptSummary({ shown: 8, fired: 7, clicked: 5, completed: 3, firstFiredAt: at(10, 15), lastFiredAt: lastRecap, events: [{ eventType: "prompt.fired", occurredAt: lastRecap, surface: "desktop_toast", promptKey: null, subjectId: null, subjectKind: "recap", metadata: {} }] }),
      eod: promptSummary({ shown: 4, fired: 4, clicked: 3, completed: 2, firstFiredAt: at(16, 30), lastFiredAt: lastEod, events: [{ eventType: "prompt.fired", occurredAt: lastEod, surface: "desktop_toast", promptKey: null, subjectId: null, subjectKind: "eod", metadata: {} }] }),
      sod: promptSummary({ shown: 5, fired: 5, clicked: 4, completed: 5, firstFiredAt: at(8, 55), lastFiredAt: lastPlan, events: [{ eventType: "prompt.fired", occurredAt: lastPlan, surface: "desktop_toast", promptKey: null, subjectId: null, subjectKind: "sod", metadata: {} }] }),
    },
    bell: {
      opens: 4,
      lastOpenedAt: at(13, 20),
      tabViews: { employee: 3, admin: 1 },
      itemClicks: 2,
      reads: 6,
      clickedReads: 2,
      events: [],
    },
    mascot: {
      openNow: true,
      opens: 3,
      visibleSeconds: 5_400,
      lastSeenAt: at(16, 10),
      sessions: [1, 2, 3].map((session) => ({
        deviceId: `device-${personId}-${session}`,
        openedAt: at(8 + session, 0),
        lastSeenAt: at(8 + session, 30),
        closedAt: session < 3 ? at(9 + session, 0) : null,
        closeReason: session < 3 ? "quit" : null,
      })),
    },
    morningPlan: {
      confirmedDays: 5,
      categories: { employee: 2, ai_draft: 2, ai_accepted: 1, ai_inferred: 0, mixed: 0, none: 0, legacy_unknown: 0 },
      days: [0, 1, 2, 3, 4].map((offset) => ({
        date: DATES[DATES.length - 1 - offset],
        origin: offset < 2 ? "employee" : offset < 4 ? "ai_draft" : "accepted_suggestion",
        provenance: offset < 2 ? "employee" : offset < 4 ? "ai_draft" : "accepted_suggestion",
        category: offset < 2 ? "employee" as const : offset < 4 ? "ai_draft" as const : "ai_accepted" as const,
        confirmedAt: at(9, 10),
      })),
    },
  };
}

export function reportsResponse(status: string): ReportsResponse {
  const all = [
    { id: "r-1", person: "p-2", date: DATES[DATES.length - 1], status: "pending_review", title: "EOD · Platform reliability" },
    { id: "r-2", person: "p-1", date: DATES[DATES.length - 1], status: "pending_review", title: "EOD · Settings IA" },
    { id: "r-3", person: "p-3", date: DATES[DATES.length - 2], status: "approved", title: "EOD · Webhook retries" },
    { id: "r-4", person: "p-6", date: DATES[DATES.length - 2], status: "rejected", title: "EOD · Staging access" },
    { id: "r-5", person: "p-4", date: DATES[DATES.length - 3], status: "draft", title: "EOD · Vendor review" },
    { id: "r-6", person: "p-8", date: DATES[DATES.length - 3], status: "approved", title: "EOD · Search indexing" },
    { id: "r-7", person: "p-1", date: DATES[DATES.length - 2], status: "approved", title: "EOD · Settings IA follow-up" },
    { id: "r-8", person: "p-1", date: DATES[DATES.length - 3], status: "rejected", title: "EOD · Settings copy review" },
    { id: "r-9", person: "p-1", date: DATES[DATES.length - 4], status: "draft", title: "EOD · Mapping cleanup" },
  ] as const;
  const rows = (status ? all.filter((row) => row.status === status) : all).map((row) => {
    const person = PEOPLE.find((entry) => entry.id === row.person)!;
    const markdown = [
      `# ${row.title}`,
      `Role profile: ${person.role}`,
      "Goal: keep the week's outcomes moving",
      "Goal source: Employee",
      "Session: 9:00 AM – 5:00 PM",
      "",
      "## Summary",
      "Completed 4 work tasks today, including the billing retry handoff and the settings review.",
      "",
      "## Completed today",
      `- ${["Shipped retry handling for failed billing webhooks", "Confirmed the settings information architecture", "Resolved the flaky upload test"][row.id.length % 3]} [Billing · 3:30 PM]`,
      "- Reviewed two pull requests and left substantive comments [Engineering · 4:10 PM]",
      "",
      "## In progress",
      "- 10:00–11:00 — Confirmed: Worked through the webhook retry test suite and left review comments.",
      "",
      "## Evidence",
      "- 4 work deliverables · 1 recorded recap.",
      "",
      "Activity context is descriptive and never proves attendance, productivity, or task completion.",
      "",
      "## Full record",
      "",
      "### Work completed (2)",
      `- ${["Shipped retry handling for failed billing webhooks", "Confirmed the settings information architecture", "Resolved the flaky upload test"][row.id.length % 3]} [Billing · 3:30 PM]`,
      "- Reviewed two pull requests and left substantive comments [Engineering · 4:10 PM]",
      "",
      "### Other tasks (1)",
      "- Align the staging checklist — Personal task",
      "",
      "### Activity context (1)",
      "- 10:00–11:00 — Confirmed: Worked through the webhook retry test suite and left review comments.",
      "  The window shows one drafting block and one review pass; the record does not establish completion.",
    ].join("\n");
    return {
      id: row.id,
      person_id: row.person,
      report_date: row.date,
      status: row.status,
      title: row.title,
      markdown,
      submitted_markdown: row.status === "draft" ? null : markdown,
      metrics: { completed: 4, progressed: 2, deferred: 1, carried: 3, unplanned: 1 },
      structured_report: row.status === "draft" ? null : {
        version: 1,
        summary: "Completed 4 work tasks today, including the billing retry handoff and the settings review.",
        summarySource: "otto",
        completed: [
          "Shipped retry handling for failed billing webhooks",
          "Confirmed the settings information architecture",
          "Reviewed two pull requests and left substantive comments",
        ],
        inProgress: ["Flaky upload test — one failure left to isolate"],
        next: ["Confirm the staging handoff"],
        suggestions: { completed: [], inProgress: [], next: [] },
        evidence: [
          {
            source: "tasks",
            label: "Tasks",
            items: [
              { id: `${row.id}-task-1`, title: "Shipped retry handling for failed billing webhooks", summary: null, meta: "Billing · marked complete", url: null, at: `${row.date}T15:30:00.000Z`, kind: "completed" },
              { id: `${row.id}-task-2`, title: "Reviewed two pull requests", summary: null, meta: "Engineering · marked complete", url: null, at: `${row.date}T16:10:00.000Z`, kind: "completed" },
            ],
          },
          {
            source: "github",
            label: "GitHub",
            items: [
              { id: `${row.id}-gh-1`, title: "Pull request #482 · Retry billing webhooks", summary: null, meta: "Performed by the employee · work-os", url: "https://github.com/WrazyAI/work-os/pull/482", at: `${row.date}T16:12:00.000Z`, kind: "performed" },
            ],
          },
          {
            source: "worktivity",
            label: "Worktivity",
            items: [
              { id: `${row.id}-recap-1`, title: "Staging retry checks", summary: "Observed the staging dashboard and retry logs during the check-in.", meta: "Activity context · employee confirmed", url: null, at: `${row.date}T16:30:00.000Z`, kind: "recap" },
            ],
          },
        ],
        loomUrl: null,
        preparedAt: `${row.date}T08:00:00.000Z`,
        source: "scheduled",
      },
      loom_url: null,
      manager_notes: row.status === "rejected" ? "Add the staging plan before resubmitting." : null,
      submitted_at: row.status === "draft" ? null : `${row.date}T08:40:00.000Z`,
      reviewed_at: row.status === "approved" || row.status === "rejected" ? `${row.date}T09:10:00.000Z` : null,
      created_at: `${row.date}T08:00:00.000Z`,
      person: { id: person.id, display_name: person.name, email: person.email },
      versions: [{ id: `${row.id}-v1`, version_kind: "generated", created_at: `${row.date}T08:00:00.000Z` }],
    };
  });
  const counts = { draft: 0, pending_review: 0, approved: 0, rejected: 0, total: rows.length };
  for (const row of rows) {
    if (row.status === "draft") counts.draft += 1;
    else if (row.status === "pending_review") counts.pending_review += 1;
    else if (row.status === "approved") counts.approved += 1;
    else if (row.status === "rejected") counts.rejected += 1;
  }
  return { reports: rows, counts };
}

function summaryFor(rows: EvidenceRow[]): EvidenceSummary {
  const sources = new Map<string, number>();
  const days = new Map<string, number>();
  const kinds = new Map<ReturnType<typeof evidenceKind>, number>();
  const people = new Set<string>();
  const peopleByBucket = new Map<string, Set<string>>();
  const coverage = new Map<string, Map<string, { count: number; emails: number }>>();
  for (const row of rows) {
    const source = row.source || "unknown";
    const day = String(row.evidence_date ?? "").slice(0, 10);
    const kind = evidenceKind(source, row.title);
    sources.set(source, (sources.get(source) ?? 0) + 1);
    kinds.set(kind, (kinds.get(kind) ?? 0) + 1);
    if (day) days.set(day, (days.get(day) ?? 0) + 1);
    if (row.person_id) {
      people.add(row.person_id);
      const bucket = evidenceKindBucket(kind);
      const bucketPeople = peopleByBucket.get(bucket) ?? new Set<string>();
      bucketPeople.add(row.person_id);
      peopleByBucket.set(bucket, bucketPeople);
    }
    if (!day) continue;
    const personKey = row.person_id ?? "__none__";
    const dayCounts = coverage.get(personKey) ?? new Map<string, { count: number; emails: number }>();
    const current = dayCounts.get(day) ?? { count: 0, emails: 0 };
    current.count += 1;
    if (kind === "email") current.emails += 1;
    dayCounts.set(day, current);
    coverage.set(personKey, dayCounts);
  }
  return {
    sources: [...sources.entries()].map(([source, count]) => ({ source, count })).sort((left, right) => right.count - left.count),
    days: [...days.entries()].map(([date, count]) => ({ date, count })).sort((left, right) => left.date.localeCompare(right.date)),
    kinds: [...kinds.entries()].map(([kind, count]) => ({ kind, count })).sort((left, right) => right.count - left.count),
    peopleCount: people.size,
    peopleByBucket: {
      calls: peopleByBucket.get("calls")?.size ?? 0,
      emails: peopleByBucket.get("emails")?.size ?? 0,
      texts: peopleByBucket.get("texts")?.size ?? 0,
      work: peopleByBucket.get("work")?.size ?? 0,
      context: peopleByBucket.get("context")?.size ?? 0,
    },
    coverage: {
      people: [...coverage.entries()].map(([personKey, dayCounts]) => ({
        personId: personKey === "__none__" ? null : personKey,
        days: [...dayCounts.entries()].map(([date, counts]) => ({ date, count: counts.count, emails: counts.emails })).sort((left, right) => left.date.localeCompare(right.date)),
      })),
    },
  };
}

function evidenceResponse(): EvidenceResponse {
  const today = DATES[DATES.length - 1];
  const yesterday = DATES[DATES.length - 2];
  const statuses = ["completed", "completed", "no-answer", "completed", "busy", "completed", "completed", "failed"];
  const rows: Array<Record<string, any>> = [];
  for (let index = 0; index < 18; index += 1) {
    const hour = 9 + Math.floor(index / 3);
    const minute = (index % 3) * 17 + 4;
    const status = statuses[index % statuses.length];
    rows.push({
      id: `e-ghl-call-${index}`,
      person: "p-1",
      date: today,
      source: "ghl",
      title: "Call outbound",
      summary: `Call outbound with status ${status}.`,
      recorded_at: `${today}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00.000Z`,
      created_at: `${today}T18:20:00.000Z`,
      durationSeconds: status === "completed" ? 60 + index * 13 : null,
      ghl: { eventId: `e-ghl-call-${index}`, relation: "performed", actorLabel: "Amara Okafor", assigneeLabels: [], contentAvailability: "metadata_only", coverage: "recorded_action" },
    });
  }
  rows.push(
    {
      id: "e-ghl-email", person: "p-1", date: today, source: "ghl", title: "Email sent", summary: "Email sent recorded by GHL.",
      recorded_at: `${today}T13:05:00.000Z`, created_at: `${today}T18:05:00.000Z`,
      ghl: { eventId: "e-ghl-email", relation: "performed", actorLabel: "Amara Okafor", assigneeLabels: [], contentAvailability: "on_demand", coverage: "recorded_action" },
    },
    {
      id: "e-ghl-inbound-1", person: null, date: today, source: "ghl", title: "Call inbound", summary: "Call inbound with status no-answer.",
      recorded_at: `${today}T10:12:00.000Z`, created_at: `${today}T18:20:00.000Z`,
      ghl: { eventId: "e-ghl-inbound-1", relation: "unknown", actorLabel: "Actor unknown", assigneeLabels: [], contentAvailability: "metadata_only", coverage: "recorded_action" },
    },
    {
      id: "e-ghl-inbound-2", person: null, date: today, source: "ghl", title: "Call inbound", summary: "Call inbound with status voicemail.",
      recorded_at: `${today}T14:20:00.000Z`, created_at: `${today}T18:20:00.000Z`,
      ghl: { eventId: "e-ghl-inbound-2", relation: "unknown", actorLabel: "Actor unknown", assigneeLabels: [], contentAvailability: "metadata_only", coverage: "recorded_action" },
    },
    {
      id: "e-ghl-text", person: null, date: today, source: "ghl", title: "Text message sent", summary: "Text message sent recorded by GHL.",
      recorded_at: `${today}T15:10:00.000Z`, created_at: `${today}T18:20:00.000Z`,
      ghl: { eventId: "e-ghl-text", relation: "automation", actorLabel: "Automation — not the employee", assigneeLabels: [], contentAvailability: "metadata_only", coverage: "recorded_action" },
    },
    {
      id: "e-ghl-opportunity", person: null, date: today, source: "ghl", title: "Opportunity Saifo Towing — Green Light (open)", summary: "Opportunity Saifo Towing in Google Ads Checkup/Green Light; value $2,500; status open.",
      recorded_at: `${today}T11:20:00.000Z`, created_at: `${today}T18:20:00.000Z`,
      ghl: { eventId: "e-ghl-opportunity", relation: "assigned_only", actorLabel: "Assigned contact only — actor unknown", assigneeLabels: ["Ben Sato"], contentAvailability: "metadata_only", coverage: "contextual_snapshot", pipelineName: "Google Ads Checkup", stageName: "Green Light", value: 2500, forecastProbability: 60, forecastExpectedCloseDate: "2026-12-31" },
    },
    { id: "e-github-1", person: "p-3", date: today, source: "github", title: "Pull request merged", summary: "wrazy/agent-os #480 — billing webhook retries", recorded_at: `${today}T08:58:00.000Z` },
    { id: "e-github-2", person: "p-3", date: today, source: "github", title: "Workflow run passed", summary: "wrazy/agent-os main · lint and tests", recorded_at: `${today}T09:20:00.000Z` },
    { id: "e-github-3", person: "p-3", date: yesterday, source: "github", title: "Pushed 1 commit to main", summary: "wrazy/agent-os · 8ad4c21 Keep the retry path", recorded_at: `${yesterday}T16:40:00.000Z` },
    { id: "e-worktivity-1", person: "p-2", date: today, source: "worktivity", title: "Observed design session", summary: "Figma and Notion in one drafting block", recorded_at: `${today}T10:40:00.000Z`, shot: true },
    { id: "e-worktivity-2", person: "p-4", date: yesterday, source: "worktivity", title: "Observed research block", summary: "A long browsing block; flagged for review", recorded_at: `${yesterday}T14:15:00.000Z`, disputed: true, shot: true },
    { id: "e-loom-1", person: "p-2", date: yesterday, source: "loom", title: "Billing retry walkthrough", summary: "A short walkthrough of the retry path and the remaining approval.", recorded_at: `${yesterday}T11:00:00.000Z`, url: "https://www.loom.com/share/912e89a68ccc42c5ab5096fec7cd63d6" },
  );
  const evidence = rows.map((row) => {
    const person = row.person ? PEOPLE.find((entry) => entry.id === row.person) ?? null : null;
    const recordedAt = String(row.recorded_at ?? `${row.date}T09:30:00.000Z`);
    const mirroredAt = String(row.created_at ?? recordedAt);
    return {
      id: row.id,
      person_id: row.person ?? null,
      task_id: null,
      evidence_date: row.date,
      source: row.source,
      title: row.title,
      summary: row.summary,
      url: row.url ?? (row.source === "github" ? "https://github.com/wrazy/agent-os/pull/480" : null),
      metrics: null,
      created_at: mirroredAt,
      recorded_at: recordedAt,
      person: person ? { id: person.id, display_name: person.name } : null,
      ghl: row.ghl ?? null,
      event: {
        correction_status: row.disputed ? "disputed" : "none",
        evidence_class: row.source === "worktivity" ? "activity" : "output",
        metadata: row.ghl ? { ghl: { ...row.ghl, durationSeconds: row.durationSeconds ?? null } } : {},
        screenshot: row.shot ? { id: `${row.id}-shot`, processing_status: "ready", summary: "Editor and design tools with a task document open", confidence: 0.72, storage_path: "preview", previewUrl: PREVIEW_SHOT_URL, deleted_at: null } : null,
      },
    } satisfies EvidenceRow;
  });
  return { evidence, summary: summaryFor(evidence) };
}

export function previewTaskKey(date = todayIso()) {
  const filters = { filter: "open", personId: "", projectId: "", limit: "100", completed: "false", date };
  return adminKeys.tasks(filters);
}

export function seedAdminTaskPage(queryClient: QueryClient, page: unknown, date = todayIso()) {
  queryClient.setQueryData(previewTaskKey(date), { pages: [normalizeAdminTaskList(page)], pageParams: [0] });
}

export function seedAdminFixtures(queryClient: QueryClient, state: "dense" | "empty" | "sparse", directory = false) {
  const today = todayIso();
  const evidenceFrom = isoDaysAgo(13);
  const reportFrom = isoDaysAgo(30);
  // The personal settings' suggestions read mounts inside the administration
  // shell's Settings section; seed it empty so the fixture boot never shows a
  // failure the harness has no backend to answer.
  queryClient.setQueryData(workOsKeys.suggestions(), [] satisfies PendingSuggestion[]);
  queryClient.setQueryData(adminKeys.concernSummary(), adminPreviewConcernSummary(state));
  queryClient.setQueryData(adminKeys.concerns({ status: "pending", limit: "500" }), adminPreviewConcerns(state, "pending"));
  queryClient.setQueryData(
    adminKeys.concerns({ status: "resolved", from: isoDaysAgo(29), to: today, limit: "500" }),
    adminPreviewConcerns(state, "resolved"),
  );
  // Record headers read a bounded person or person-day count. Seed the same
  // scoped read so the fixture's EOD report and person drawers show their flag
  // rather than an honest empty state that belongs to an unseeded query.
  const scopedPending = state === "dense" ? previewPendingConcerns() : [];
  const scopedSource = adminPreviewConcerns(state, "pending");
  const scopedList = (rows: AdminConcernRow[]) => ({
    ...scopedSource,
    counts: { ...scopedSource.counts, filtered: rows.length },
    concerns: rows.slice(0, 1),
    truncated: rows.length > 1,
  });
  for (const personId of new Set(scopedPending.map((row) => row.personId))) {
    const rows = scopedPending.filter((row) => row.personId === personId);
    queryClient.setQueryData(adminKeys.concerns({ status: "pending", personId, limit: "1" }), scopedList(rows));
    queryClient.setQueryData(adminKeys.concerns({ status: "pending", personId, limit: "500" }), {
      ...scopedSource,
      counts: { ...scopedSource.counts, filtered: rows.length },
      concerns: rows,
      truncated: false,
    });
  }
  for (const row of scopedPending) {
    const rows = scopedPending.filter((entry) => entry.personId === row.personId && entry.concernDate === row.concernDate);
    queryClient.setQueryData(
      adminKeys.concerns({ status: "pending", personId: row.personId, from: row.concernDate, to: row.concernDate, limit: "1" }),
      scopedList(rows),
    );
  }
  if (state === "sparse") {
    seedSparseFixtures(queryClient, today);
    return;
  }
  if (state === "empty") {
    queryClient.setQueryData(adminKeys.overview(today), adminPreviewOverview("empty"));
    queryClient.setQueryData(adminKeys.people(), { people: [], roleProfiles: [] } satisfies PeopleResponse);
    seedAdminTaskPage(queryClient, { tasks: [], nextOffset: null, summary: { open: 0, overdue: 0, completedWeek: 0 } }, today);
    queryClient.setQueryData(adminKeys.reports({ status: "pending_review", personId: "", from: reportFrom, to: today }), { reports: [], counts: { draft: 0, pending_review: 0, approved: 0, rejected: 0, total: 0 } } satisfies ReportsResponse);
    const emptyEvidence = { evidence: [], summary: summaryFor([]) } satisfies EvidenceResponse;
    queryClient.setQueryData(adminKeys.evidence({ personId: "", unattributed: "", source: "", from: evidenceFrom, to: today, correction: "", q: "", kind: "all", summary: "1", limit: "500" }), emptyEvidence);
    queryClient.setQueryData(adminKeys.evidence({ from: evidenceFrom, to: today, limit: "1", summary: "1", pulse: "1" }), emptyEvidence);
    queryClient.setQueryData(adminKeys.evidence({ from: evidenceFrom, to: today, limit: "1", summary: "1", coverage: "1" }), emptyEvidence);
    // Insights needs its own honest empty record; without it the page shows a
    // load error instead of the empty state every other section renders.
    for (const range of ["7d", "30d", "90d"] as const) queryClient.setQueryData(adminKeys.insights(range, ""), emptyInsights(range, today));
    return;
  }

  const snapshot = overview();
  const roster = peopleResponse();
  queryClient.setQueryData(adminKeys.people(), roster);
  for (const person of PEOPLE) {
    const detail = personDetail(person.id);
    if (directory) {
      const profile = roster.people.find(entry => entry.id === person.id)!;
      Object.assign(detail.person, profile);
      const row = snapshot.people.find(entry => entry.personId === person.id)!;
      row.roleProfile = profile.role_profile?.name ?? null;
      row.eodToday = detail.reports.find(report => report.report_date === today)?.status ?? null;
      const tasks = Array.from({ length: row.tasksCompletedToday }, (_, index) => ({
        id: `done-${person.id}-${index}`, completed: true, updated_at: row.lastUpdateAt,
        title: index ? "Review release checklist" : "Confirm workspace settings",
        assignees: [{ personId: person.id, displayName: person.name }], assignee_person_ids: [person.id],
      }));
      const filters = { filter: "completed", personId: person.id, projectId: "", limit: "100", completed: "true", date: today };
      queryClient.setQueryData(adminKeys.tasks(filters), { pages: [{ tasks, nextOffset: null }], pageParams: [0] });
      for (const task of tasks) queryClient.setQueryData(adminKeys.taskDetails(task.id), { task, subtasks: [], assignee_ghl: [] });
    }
    queryClient.setQueryData(adminKeys.person(person.id), detail);
    queryClient.setQueryData(adminKeys.engagement(person.id, isoDaysAgo(6), today), personEngagement(person.id));
  }
  queryClient.setQueryData(adminKeys.overview(today), snapshot);
  const insightsFor = (range: "7d" | "30d" | "90d"): AdminInsights => {
    const totals = { outcomesCompleted: 34, outcomesOnTime: 24, outcomesLate: 3, updates: 61, substantiveUpdates: 44, eodSubmitted: 21, eodApproved: 17, eodRejected: 2, planned: 48, plannedCompleted: 41, trackedMinutes: 9120, evidenceOutput: 38, evidenceActivity: 214, sessionsNeedingCorrection: 1, activePeople: 7 };
    const previous = { ...totals, outcomesCompleted: 28, outcomesOnTime: 19, updates: 52, substantiveUpdates: 36, eodSubmitted: 18, trackedMinutes: 8340, outcomesLate: 4, plannedCompleted: 33, planned: 46, sessionsNeedingCorrection: 2 };
    const windowDates = range === "7d" ? DATES.slice(-5) : DATES;
    const windowTimeSeries = timeSeries().filter((point) => windowDates.includes(point.date));
    const observedMinutes = new Map(windowTimeSeries.flatMap((point) => point.people.map((person) => [`${person.personId}:${point.date}`, person.minutes] as const)));
    return {
      range,
      from: windowDates[0],
      through: today,
      totals,
      previous,
      people: PEOPLE.map((person, index) => ({
        personId: person.id,
        displayName: person.name,
        roleProfile: person.role,
        outcomesCompleted: 7 - (index % 4),
        outcomesLate: index % 3,
        updates: 9 - (index % 3),
        substantiveUpdates: 7 - (index % 4),
        eodSubmitted: 3 - (index % 2),
        eodApproved: 2,
        eodRejected: index % 4 === 0 ? 1 : 0,
        planned: 7,
        plannedCompleted: 6 - (index % 2),
        commitmentRate: 86 - index * 3,
        trackedMinutes: 1500 - index * 90,
        evidenceOutput: 6 - (index % 3),
        evidenceActivity: 34 - index * 2,
        sessionsNeedingCorrection: index === 5 ? 1 : 0,
        lastActivityAt: `${today}T09:${String(40 - index).padStart(2, "0")}:00.000Z`,
      })),
      series: windowDates.map((date, index) => ({ date, outcomesCompleted: (index * 2) % 5, updates: 3 + (index % 6), eodSubmitted: index % 4 === 0 ? 1 : 0, trackedMinutes: 500 + (index * 90) % 700 })),
      timeSeries: windowTimeSeries,
      peopleSeries: PEOPLE.map((person, personIndex) => ({
        personId: person.id,
        days: windowDates.map((date, dayIndex) => ({
          date,
          outcomesCompleted: (dayIndex * 3 + personIndex) % 5 === 0 ? 1 : 0,
          updates: (dayIndex + personIndex * 2) % 3 === 0 ? 1 : 0,
          substantiveUpdates: (dayIndex + personIndex) % 4 === 0 ? 1 : 0,
          eodSubmitted: dayIndex % 4 === personIndex % 4 ? 1 : 0,
          observedMinutes: observedMinutes.get(`${person.id}:${date}`) ?? 0,
          evidenceOutput: (dayIndex + personIndex) % 5 === 0 ? 2 : (dayIndex + personIndex) % 3 === 0 ? 1 : 0,
          evidenceActivity: (dayIndex * 2 + personIndex) % 4 === 0 ? 3 : 1,
        })),
      })),
      updateKinds: [
        { kind: "progress", count: 28 },
        { kind: "completion_claim", count: 15 },
        { kind: "blocked", count: 7 },
        { kind: "priority_change", count: 6 },
        { kind: "unplanned_work", count: 5 },
      ],
      topApps: [
        { name: "Visual Studio Code", minutes: 2240 },
        { name: "Figma", minutes: 980 },
        { name: "GitHub", minutes: 640 },
        { name: "Slack", minutes: 310 },
        { name: "Notion", minutes: 240 },
      ],
      overdueOpen: 5,
      notes: {
        summary: `The workspace recorded 34 completed tasks and 61 updates in ${windowDates[0]} to ${today}. Activity context is descriptive and never a score.`,
        wins: [
          "34 completed tasks in this range, up from 28 in the equal earlier period.",
          "44 substantive progress updates recorded.",
          "85% of planned commitments were completed (41 of 48).",
          "21 EOD reports submitted for review.",
        ],
        attention: [
          "3 completed tasks landed after the recorded due date.",
          "3 workdays in the last seven days still have an unsubmitted EOD report.",
          "5 open tasks are past their due date.",
        ],
        nextFocus: ["Review outstanding EOD reports and follow up with the teammate.", "Rebalance or close the overdue backlog."],
      },
      freshness: { generatedAt: `${today}T09:42:00.000Z` },
    };
  };
  const scopedInsights = (base: AdminInsights, person: typeof PEOPLE[number]): AdminInsights => {
    const row = base.people.find((entry) => entry.personId === person.id);
    if (!row) return base;
    const personSeries = base.peopleSeries.find((entry) => entry.personId === person.id) ?? { personId: person.id, days: [] };
    const dayByDate = new Map(personSeries.days.map((day) => [day.date, day]));
    const series = base.series.map((point) => {
      const day = dayByDate.get(point.date);
      return {
        date: point.date,
        outcomesCompleted: day?.outcomesCompleted ?? 0,
        updates: day?.updates ?? 0,
        eodSubmitted: day?.eodSubmitted ?? 0,
        trackedMinutes: 0,
      };
    });
    const timeSeries = base.timeSeries.map((point) => {
      const personPoint = point.people.find((entry) => entry.personId === person.id);
      return { date: point.date, totalMinutes: personPoint?.minutes ?? 0, people: personPoint ? [personPoint] : [] };
    });
    const totals = {
      ...base.totals,
      outcomesCompleted: row.outcomesCompleted,
      outcomesOnTime: row.outcomesCompleted - row.outcomesLate,
      outcomesLate: row.outcomesLate,
      updates: row.updates,
      substantiveUpdates: row.substantiveUpdates,
      eodSubmitted: row.eodSubmitted,
      eodApproved: row.eodApproved,
      eodRejected: row.eodRejected,
      planned: row.planned,
      plannedCompleted: row.plannedCompleted,
      trackedMinutes: row.trackedMinutes,
      evidenceOutput: row.evidenceOutput,
      evidenceActivity: row.evidenceActivity,
      sessionsNeedingCorrection: row.sessionsNeedingCorrection,
      activePeople: row.outcomesCompleted > 0 || row.updates > 0 || row.trackedMinutes > 0 || row.eodSubmitted > 0 ? 1 : 0,
    };
    const previous = {
      ...base.previous,
      outcomesCompleted: Math.max(0, row.outcomesCompleted - 1),
      outcomesOnTime: Math.max(0, row.outcomesCompleted - 1 - base.previous.outcomesLate),
      updates: Math.max(0, row.updates - 2),
      eodSubmitted: Math.max(0, row.eodSubmitted - 1),
      trackedMinutes: Math.max(0, row.trackedMinutes - 60),
    };
    const commitment = row.planned ? Math.round((row.plannedCompleted / row.planned) * 100) : null;
    const wins = [
      row.outcomesCompleted ? `${row.outcomesCompleted} completed tasks in this range.` : null,
      row.updates ? `${row.updates} progress updates recorded.` : null,
      commitment !== null ? `${commitment}% of planned commitments were completed (${row.plannedCompleted} of ${row.planned}).` : null,
      row.eodSubmitted ? `${row.eodSubmitted} EOD reports submitted for review.` : null,
    ].filter((line): line is string => Boolean(line));
    const attention = [
      row.outcomesLate ? `${row.outcomesLate} completed tasks landed after the recorded due date.` : null,
      row.sessionsNeedingCorrection ? `${row.sessionsNeedingCorrection} sessions still need a correction.` : null,
      row.eodSubmitted === 0 ? "No EOD reports were submitted in this range." : null,
    ].filter((line): line is string => Boolean(line));
    return {
      ...base,
      totals,
      previous,
      series,
      timeSeries,
      peopleSeries: [personSeries],
      overdueOpen: null,
      notes: {
        summary: `${person.name} recorded ${row.outcomesCompleted} completed tasks and ${row.updates} updates in ${base.from} to ${base.through}. Activity context is descriptive and never a score.`,
        wins,
        attention,
        nextFocus: ["Review the person's record and confirm the week's completed tasks."],
      },
    };
  };
  for (const range of ["7d", "30d", "90d"] as const) {
    const base = insightsFor(range);
    queryClient.setQueryData(adminKeys.insights(range, ""), base);
    for (const person of PEOPLE) {
      queryClient.setQueryData(adminKeys.insights(range, person.id), scopedInsights(base, person));
    }
  }
  for (const status of ["pending_review", "draft", "rejected", "approved", "all"]) {
    queryClient.setQueryData(adminKeys.reports({ status: status === "all" ? "" : status, personId: "", from: reportFrom, to: today }), reportsResponse(status === "all" ? "" : status));
  }
  queryClient.setQueryData(adminKeys.reports({ status: "", personId: "", from: isoDaysAgo(365), to: today }), reportsResponse(""));
  const reportDate = DATES[DATES.length - 1];
  const reportEvidence = evidenceResponse();
  const evidencePageFilters = (overrides: Record<string, string> = {}) => ({
    personId: "", unattributed: "", source: "", from: evidenceFrom, to: today,
    correction: "", q: "", kind: "all", summary: "1", limit: "500", ...overrides,
  });
  const evidenceForPerson = (personId: string) => {
    const evidence = reportEvidence.evidence.filter((item) => item.person_id === personId);
    return { ...reportEvidence, evidence, summary: summaryFor(evidence) };
  };
  queryClient.setQueryData(adminKeys.reportEvidence("p-2", reportDate), evidenceForPerson("p-2"));
  queryClient.setQueryData(adminKeys.reportEvidence("p-1", reportDate), evidenceForPerson("p-1"));
  // The person drawer's report links open the year-wide filtered queue so a
  // record the drawer listed can never fall outside the Review page's default
  // thirty-day window.
  for (const person of PEOPLE) {
    const reports = reportsResponse("").reports.filter((report) => report.person?.id === person.id);
    const counts = reports.reduce((total, report) => {
      total[report.status] += 1;
      total.total += 1;
      return total;
    }, { draft: 0, pending_review: 0, approved: 0, rejected: 0, total: 0 });
    queryClient.setQueryData(adminKeys.reports({ status: "", personId: person.id, from: isoDaysAgo(365), to: today }), { reports, counts });
  }
  const seedIntervals = [
    {
      id: "11111111-1111-4111-8111-111111111111", person: "p-2", label: "10:00–11:00", reviewStatus: "amended", reviewSource: "employee" as const,
      headline: "Worked through the webhook retry test suite and left review comments.",
      detail: "The window shows one drafting block and one review pass; the record does not establish completion.",
      activities: ["10:12 AM Read the webhook retry test suite", "10:45 AM Left review comments on the pull request"],
      workflow: ["Draft tests", "Review changes"], uncertainties: ["Whether the retry was deployed"],
      employeeFeedback: "The review comments were left on the earlier revision.",
      evidenceCount: 2,
      evidence: [
        { summaryId: "s-1", capturedAt: `${reportDate}T10:18:00.000Z`, visibleApp: "VS Code", frameSummary: "Webhook retry test open in the editor.", usedInModel: true, rawImageShown: false, selectionReason: null, retained: true },
        { summaryId: "s-2", capturedAt: `${reportDate}T10:42:00.000Z`, visibleApp: "GitHub", frameSummary: "Pull request files view with two review comments.", usedInModel: true, rawImageShown: false, selectionReason: null, retained: true },
      ],
      coverage: { framesRecorded: 5, framesAnalyzed: 3 },
      recordedActivity: [
        { description: "Pushed 2 commits to wrazy/agent-os", relation: "performed" as const, url: "https://github.com/WrazyAI/work-os", source: "github" as const },
        { description: "CI run on wrazy/agent-os passed", relation: "triggered" as const, url: null, source: "github" as const },
      ],
    },
    {
      id: "i-2", person: "p-1", label: "11:00–12:00", reviewStatus: "inferred", reviewSource: null,
      headline: "Drafted the settings IA in Figma with a Notion outline open.",
      detail: "The window shows the settings layout, mapping copy, and the first pass at the empty state.",
      activities: ["11:14 AM Moved the workspace status block in Figma", "11:36 AM Drafted the Notion outline"],
      workflow: [], uncertainties: [], evidenceCount: 1,
      evidence: [{ summaryId: "s-3", capturedAt: `${reportDate}T11:14:00.000Z`, visibleApp: "Figma", frameSummary: "Settings information architecture frame.", usedInModel: true, rawImageShown: false, selectionReason: null, retained: true }],
      coverage: { framesRecorded: 4, framesAnalyzed: 2 }, recordedActivity: [],
    },
    {
      id: "i-3", person: "p-2", label: "9:00–10:00", reviewStatus: "amended", reviewSource: "employee" as const,
      headline: "Matched the billing contact fields with the CRM export.",
      detail: "Screenshots show the CRM export, a mapping spreadsheet, and a short Slack thread.",
      activities: ["9:08 AM Compared CRM columns with the mapping sheet", "9:42 AM Posted the mapping question in Slack"],
      workflow: ["Compare export", "Note mapping gaps"], uncertainties: [], evidenceCount: 1,
      evidence: [{ summaryId: "s-4", capturedAt: `${reportDate}T09:08:00.000Z`, visibleApp: "Chrome", frameSummary: "Mapping spreadsheet with three highlighted fields.", usedInModel: true, rawImageShown: false, selectionReason: null, retained: true }],
      coverage: { framesRecorded: 6, framesAnalyzed: 4 },
      recordedActivity: [{ description: "Logged call with billing operations", relation: "performed" as const, url: null, source: "ghl" as const }],
      employeeFeedback: "The export was partial; two fields were still missing.",
    },
    {
      id: "i-4", person: "p-1", label: "9:00–10:00", reviewStatus: "confirmed", reviewSource: "payroll_auto" as const,
      headline: "Prepared the payout runbook updates.", detail: "Screenshots show the payout runbook and the incident checklist.",
      activities: ["9:12 AM Reviewed the payout retry section"], workflow: [], uncertainties: [], evidenceCount: 1,
      evidence: [{ summaryId: "s-5", capturedAt: `${reportDate}T09:12:00.000Z`, visibleApp: "Chrome", frameSummary: "Payout runbook with the retry section highlighted.", usedInModel: true, rawImageShown: false, selectionReason: null, retained: true }],
      coverage: { framesRecorded: 4, framesAnalyzed: 2 }, recordedActivity: [],
    },
  ];
  const intervalRows = seedIntervals.map((entry) => ({
    ...entry,
    windowStart: `${reportDate}T10:00:00.000Z`,
    windowEnd: `${reportDate}T11:00:00.000Z`,
    localDate: reportDate,
    timezone: "Europe/Berlin",
    promptKind: "follow_up" as const,
    generationStatus: "ready",
    reviewVersion: entry.reviewStatus === "inferred" ? 0 : 1,
    revision: 1,
    payrollDate: entry.reviewSource === "payroll_auto" ? "2026-10-02" : null,
    employeeFeedback: "employeeFeedback" in entry ? entry.employeeFeedback ?? null : null,
    failureReason: null,
    generatedAt: `${reportDate}T11:05:00.000Z`,
    reviewedAt: entry.reviewStatus === "inferred" ? null : `${reportDate}T11:10:00.000Z`,
    evidenceExpired: false,
    personId: entry.person,
    personName: PEOPLE.find((person) => person.id === entry.person)?.name ?? null,
  }));
  queryClient.setQueryData(adminKeys.reportIntervals("p-2", reportDate), { intervals: intervalRows.filter((entry) => entry.personId === "p-2") });
  queryClient.setQueryData(adminKeys.reportIntervals("p-1", reportDate), { intervals: intervalRows.filter((entry) => entry.personId === "p-1") });
  for (const kind of ["all", "calls", "emails", "texts", "work", "context"]) {
    const rows = kind === "all"
      ? reportEvidence.evidence
      : reportEvidence.evidence.filter((row) => evidenceKindBucket(evidenceKind(row.source, row.title)) === kind);
    queryClient.setQueryData(adminKeys.evidence(evidencePageFilters({ kind })), { evidence: rows, summary: reportEvidence.summary });
  }
  queryClient.setQueryData(adminKeys.evidence({ from: evidenceFrom, to: today, limit: "1", summary: "1", pulse: "1" }), reportEvidence);
  queryClient.setQueryData(adminKeys.evidence({ from: evidenceFrom, to: today, limit: "1", summary: "1", coverage: "1" }), reportEvidence);
  const evidencePeople = directory ? PEOPLE.map(person => person.id) : ["p-1", "p-2"];
  for (const personId of evidencePeople) {
    queryClient.setQueryData(adminKeys.evidence(evidencePageFilters({ personId })), evidenceForPerson(personId));
    queryClient.setQueryData(adminKeys.intervals({ personId, from: evidenceFrom, to: today, limit: "60" }), {
      intervals: intervalRows.filter((entry) => entry.personId === personId),
    });
  }
  // The rendered fixture must exercise the GHL filter, including the deep link
  // from a person panel. Seed the filtered query keys with the matching rows.
  for (const personId of ["", ...evidencePeople]) {
    const base = personId ? evidenceForPerson(personId) : reportEvidence;
    const rows = base.evidence.filter((row) => row.source === "ghl");
    queryClient.setQueryData(
      adminKeys.evidence(evidencePageFilters({ personId, source: "ghl" })),
      { evidence: rows, summary: summaryFor(rows) } satisfies EvidenceResponse,
    );
  }
  const uncredited = reportEvidence.evidence.filter((row) => !row.person_id);
  queryClient.setQueryData(adminKeys.evidence(evidencePageFilters({ unattributed: "1" })), { evidence: uncredited, summary: summaryFor(uncredited) });
  const p1Today = reportEvidence.evidence.filter((row) => row.person_id === "p-1" && row.evidence_date === today);
  const uncreditedToday = uncredited.filter((row) => row.evidence_date === today);
  queryClient.setQueryData(adminKeys.evidence({ personId: "p-1", date: today, limit: "500", summary: "1" }), { evidence: p1Today, summary: summaryFor(p1Today) });
  queryClient.setQueryData(adminKeys.evidence({ unattributed: "1", date: today, limit: "500", summary: "1" }), { evidence: uncreditedToday, summary: summaryFor(uncreditedToday) });
  queryClient.setQueryData(adminKeys.evidence(evidencePageFilters({ personId: "p-1", from: today, to: today })), { evidence: p1Today, summary: summaryFor(p1Today) });
  queryClient.setQueryData(adminKeys.evidence(evidencePageFilters({ unattributed: "1", from: today, to: today })), { evidence: uncreditedToday, summary: summaryFor(uncreditedToday) });
  const emailSearch = reportEvidence.evidence.filter((row) => `${row.title} ${row.summary}`.toLowerCase().includes("email"));
  queryClient.setQueryData(adminKeys.evidence(evidencePageFilters({ q: "Email" })), { evidence: emailSearch, summary: summaryFor(emailSearch) });
  queryClient.setQueryData(adminKeys.intervals({ personId: "", from: evidenceFrom, to: today, limit: "60" }), {
    intervals: intervalRows,
  });
  // The Tasks & Recaps ledger reads the wider 30-day range by default.
  queryClient.setQueryData(adminKeys.intervals({ from: isoDaysAgo(29), to: today, limit: "200" }), {
    intervals: intervalRows,
  });
  queryClient.setQueryData(adminKeys.githubActors(), {
    actors: [{ key: "gh-1", id: "66123", login: "chloe-m", events: 12, firstSeen: `${DATES[2]}T10:00:00.000Z`, lastSeen: `${today}T08:58:00.000Z`, titles: ["chore: bump runners"], suggestion: null }],
    people: PEOPLE.map((person) => ({ id: person.id, displayName: person.name, githubUsername: person.id === "p-3" ? "chloe-m" : null })),
    totals: { unattributedEvents: 12, lastEventAt: `${today}T08:58:00.000Z` },
    configuration: { webhookReceiverReady: true, repositoryManagementReady: true },
  } satisfies GithubIntegrationActorsResponse);
  queryClient.setQueryData(adminKeys.githubRepos(), {
    connection: { id: "conn-1", workspace: "wrazy" },
    organization: "wrazy",
    repos: [
      { full_name: "wrazy/agent-os", private: true, default_branch: "main", pushed_at: `${today}T08:58:00.000Z` },
      { full_name: "wrazy/work-os", private: true, default_branch: "main", pushed_at: `${DATES[12]}T16:20:00.000Z` },
    ],
    connectedRepos: [{ full_name: "wrazy/agent-os", hook_id: "1", created_at: `${DATES[4]}T10:00:00.000Z` }],
    webhookUrl: "https://app.wrazyhq.com/api/work-os/integrations/github/webhook",
    configuration: { repositoryManagementReady: true, webhookReceiverReady: true },
  } satisfies GithubIntegrationReposResponse);
  queryClient.setQueryData(adminKeys.connections(), {
    connections: [
      { id: "conn-1", provider: "github", active: true, external_workspace_id: "wrazy" },
      { id: "conn-ghl", provider: "ghl", active: true, external_workspace_id: "kIBcQo8BT0retpfdsHc7" },
    ],
    accounts: [
      ...PEOPLE.slice(0, 3).map((person) => ({ id: `acct-${person.id}`, provider: "github", person_id: person.id })),
      { id: "acct-ghl-1", provider: "ghl", person_id: "p-1", verified: true },
    ],
  } satisfies ConnectionsResponse);
  queryClient.setQueryData(adminKeys.ghlActors(), {
    actors: [
      { actorId: "u-ghl-199", events: 14, lastSeen: `${today}T13:22:00.000Z`, relation: "unknown", titles: ["Call outbound", "Text message sent", "Contact note added"], mappedPersonId: null, mappedVerified: false },
      { actorId: "u-ghl-204", events: 3, lastSeen: `${today}T11:05:00.000Z`, relation: "unknown", titles: ["Email sent"], mappedPersonId: null, mappedVerified: false },
    ],
  } satisfies GhlIntegrationActorsResponse);
  queryClient.setQueryData(adminKeys.ghlUsers(), {
    users: [
      { id: "u-ghl-199", name: "Marcus Reed", email: "marcus@example.com", phone: null },
      { id: "u-ghl-204", name: "Nina Patel", email: "nina@example.com", phone: null },
    ],
  } satisfies GhlIntegrationUsersResponse);
  queryClient.setQueryData(adminKeys.ghlStatus(), {
    mode: "pit_polling",
    state: "ready",
    lastSyncedAt: `${today}T13:40:00.000Z`,
    nextDueAt: null,
    coverage: [{ kind: "call", state: "complete" }, { kind: "email", state: "complete" }, { kind: "opportunity", state: "partial" }],
  } satisfies GhlIntegrationStatusResponse);
  queryClient.setQueryData(adminKeys.blueprints(), { blueprints: [{ id: "bp-1", name: "Client onboarding", kind: "template", updated_at: `${DATES[6]}T10:00:00.000Z` }] });
  queryClient.setQueryData(adminKeys.status(), { schema: { ready: true, migration: "0021" } } satisfies SystemStatusResponse);
  queryClient.setQueryData(adminKeys.organization(), {
    organization: { id: "org-preview", name: "Wrazy Internal", slug: "wrazy", feature_flags: { employee_companion: true, desktop_companion: true, screenshot_summaries: true, github_evidence: true, ghl_evidence: false, seo_mission_control: false, voice_input: true }, created_at: `${DATES[0]}T10:00:00.000Z` },
    memberships: PEOPLE.slice(0, 3).map((person, index) => ({ id: `mem-${index}`, user_id: `user-${index}`, person_id: person.id, role: index === 0 ? "admin" : index === 1 ? "manager" : "employee", active: true, feature_flags: null, person: { id: person.id, display_name: person.name, email: person.email } })),
    teams: [{ id: "team-1", name: "Product" }, { id: "team-2", name: "Platform" }],
    teamMembers: [
      { team_id: "team-1", person_id: "p-1", is_manager: false },
      { team_id: "team-1", person_id: "p-2", is_manager: true },
      { team_id: "team-2", person_id: "p-3", is_manager: true },
    ],
  } satisfies OrganizationResponse);
  // The dense record exercises the task-date rules: created stamps in both the
  // provider and local shapes, one task with no created date (both cells keep
  // their dash), and two tasks with no recorded due date — one created
  // recently (its effective due date is created + 1 day) and one created days
  // ago (that default has already passed, so the row reads Overdue).
  const taskCreated: Array<{ created_at?: string; provider_created_at?: string }> = [
    { provider_created_at: "2026-09-28T09:15:00.000Z" },
    { created_at: "2026-10-01T10:20:00.000Z" },
    { provider_created_at: "2026-10-05T08:05:00.000Z" },
    { created_at: `${isoDaysAgo(4)}T09:00:00.000Z` },
    { provider_created_at: "2026-10-07T12:00:00.000Z" },
    { created_at: "2026-10-08T09:30:00.000Z" },
    { provider_created_at: "2026-10-09T14:10:00.000Z" },
    {},
    { provider_created_at: `${isoDaysAgo(1)}T08:30:00.000Z` },
    { created_at: `${isoDaysAgo(2)}T11:00:00.000Z` },
  ];
  seedAdminTaskPage(queryClient, {
    tasks: Array.from({ length: 10 }, (_, index) => {
      const row = {
        id: `t-${index + 1}`,
        title: [
          "Retry handling for failed billing webhooks",
          "Settings information architecture",
          "Search indexing backfill",
          "Vendor comparison matrix",
          "Migration dry-run script",
          "Design review for the admin surface",
          "Accessibility pass on the composer",
          "Deployment runbook for staging",
          "Quarterly retention policy review",
          // The one future-dated, in-progress task: the happy path the status
          // control and the preview are meant to demonstrate.
          "Plan the next release train",
        ][index],
        completed: false,
        due_date: index === 3 || index === 8
          ? null
          : index === 9
            ? isoDaysAgo(-4)
            : new Date(Date.UTC(2026, 9, 12 + (index % 6))).toISOString().slice(0, 10),
        ...taskCreated[index],
        priority: ["high", "medium", "low"][index % 3],
        // Every fourth fixture task is underway, plus the future-dated happy
        // path, so the record exercises the stored workflow status beside the
        // derived Overdue reading.
        workflow_status: index === 9 || index % 4 === 0 ? "in_progress" : "pending",
        description: index === 0 ? "Add bounded retries with backoff for failed billing webhook deliveries." : null,
        labels: index % 2 === 0 ? ["platform"] : [],
        project: index % 3 === 0 ? { id: "proj-1", name: "Platform" } : index % 3 === 1 ? { id: "proj-2", name: "Product" } : { id: "proj-3", name: "Operations" },
        assignee_person_ids: [PEOPLE[index % PEOPLE.length].id],
        assigned_by_person_id: index === 0 ? "p-2" : "p-1",
        assignees: [{ personId: PEOPLE[index % PEOPLE.length].id, displayName: PEOPLE[index % PEOPLE.length].name }],
        updated_at: `${DATES[DATES.length - 1]}T08:${String(40 - index).padStart(2, "0")}:00.000Z`,
        completion_evidence: index === 0 ? PREVIEW_ATTACHMENTS : [],
      };
      // The API attaches capabilities to every administration read; computing
      // them here with the same pure helper keeps the fixture's menu truthful.
      return { ...row, capabilities: taskCapabilities(row, { role: "admin", personId: "p-1" }, today) };
    }),
    nextOffset: null,
    summary: { open: 43, overdue: 5, completedWeek: 17 },
  }, today);
  const detailTask = {
    id: "t-1",
    title: "Retry handling for failed billing webhooks",
    completed: false,
    due_date: `${today}`,
    priority: "high",
    description: "Add bounded retries with backoff for failed billing webhook deliveries.",
    updated_at: `${today}T08:40:00.000Z`,
    project: { id: "proj-1", name: "Platform" },
    workflow_status: "pending",
    assignee_person_ids: ["p-1"],
    assigned_by_person_id: "p-2",
    completion_evidence: PREVIEW_ATTACHMENTS,
  };
  queryClient.setQueryData(adminKeys.taskDetails("t-1"), {
    task: { ...detailTask, capabilities: taskCapabilities(detailTask, { role: "admin", personId: "p-1" }, today) },
    subtasks: [
      { id: "s-1", title: "Exponential backoff for 5xx responses", completed: true },
      { id: "s-2", title: "Dead-letter queue for exhausted retries", completed: false },
    ],
    assignee_ghl: [{ personId: "p-1", displayName: "Amara Okafor", performed: 3, lastAt: `${today}T09:00:00.000Z` }],
  });
  queryClient.setQueryData(adminKeys.projects(), { projects: [{ id: "proj-1", name: "Platform" }, { id: "proj-2", name: "Product" }, { id: "proj-3", name: "Operations" }] });
  void ADMIN_STALE_MS;
}

/* --- Sparse state -------------------------------------------------------- */

/** The empty insights record: zero totals, no people, and the brief the record
 * builder writes when nothing was recorded in the range. */
function emptyInsights(range: AdminInsightRange, today: string): AdminInsights {
  const totals: AdminInsightTotals = {
    outcomesCompleted: 0, outcomesLate: 0, updates: 0, substantiveUpdates: 0, eodSubmitted: 0, eodApproved: 0, eodRejected: 0,
    planned: 0, plannedCompleted: 0, trackedMinutes: 0, evidenceOutput: 0, evidenceActivity: 0, sessionsNeedingCorrection: 0, activePeople: 0,
  };
  return {
    range,
    from: DATES[0],
    through: today,
    totals,
    previous: { ...totals },
    people: [],
    series: DATES.map((date) => ({ date, outcomesCompleted: 0, updates: 0, eodSubmitted: 0, trackedMinutes: 0 })),
    timeSeries: DATES.map((date) => ({ date, totalMinutes: 0, people: [] })),
    peopleSeries: [],
    updateKinds: [],
    topApps: [],
    overdueOpen: 0,
    notes: {
      summary: `No completed tasks or updates were recorded in ${DATES[0]} to ${today}.`,
      wins: [],
      attention: ["No completed tasks were recorded in this range."],
      nextFocus: ["Keep the review queue clear and confirm the week's completed tasks."],
    },
    freshness: { generatedAt: `${DATES[DATES.length - 1]}T09:42:00.000Z` },
  };
}

/** Deliberately partial payloads for the same query keys as `dense`. The
 * collections and embeds a live response can omit are left out here, so the
 * normalizers at the data seam turn them into the honest empty states the
 * pages already render. */
function seedSparseFixtures(queryClient: QueryClient, today: string) {
  const evidenceFrom = isoDaysAgo(13);
  const reportFrom = isoDaysAgo(30);
  const yesterday = DATES[DATES.length - 2];

  // Overview: attention, recentActivity, series, timeSeries, and freshness are
  // absent; counts are partial; person rows carry no roleProfile, schedule,
  // session, or outstanding EOD.
  queryClient.setQueryData(adminKeys.overview(today), {
    date: today,
    generatedAt: `${DATES[DATES.length - 1]}T09:42:00.000Z`,
    counts: { people: 2, onShift: 1, unknown: 1, updatesToday: 3, tasksCompletedToday: 1 },
    people: [
      {
        personId: "p-1",
        displayName: "Amara Okafor",
        email: "amara@example.com",
        attendance: { state: "active", source: "worktivity", observedAt: `${today}T08:10:00.000Z`, freshness: "fresh", clockedInAt: null, clockedOutAt: null },
        updatesToday: 2,
        substantiveUpdatesToday: 1,
        evidenceToday: 1,
        tasksCompletedToday: 0,
        lastUpdateAt: `${today}T08:10:00.000Z`,
      },
      { personId: "p-2", displayName: "Ben Sato", attendance: { state: "unknown", source: "none" } },
    ],
  });

  // People: rows without role_profile or worktivity/nifty mappings; the
  // role-profile collection is absent.
  queryClient.setQueryData(adminKeys.people(), {
    people: [
      { id: "p-1", display_name: "Amara Okafor", email: "amara@example.com", active: true },
      { id: "p-2", display_name: "Ben Sato", role_profile_id: null, active: false },
    ],
  });

  // Person detail: no teams, schedules, exceptions, sessions, reports,
  // updates, intervals, or evidence summary.
  queryClient.setQueryData(adminKeys.person("p-1"), {
    person: { id: "p-1", display_name: "Amara Okafor", email: "amara@example.com", active: true },
  });
  queryClient.setQueryData(adminKeys.person("p-2"), {
    person: { id: "p-2", display_name: "Ben Sato" },
  });

  // Engagement: a partial read exercises the normalizer's zero and dash path
  // instead of assuming every summary and collection is present.
  queryClient.setQueryData(adminKeys.engagement("p-1", isoDaysAgo(6), today), {
    personId: "p-1",
    bell: { opens: 1 },
  });
  queryClient.setQueryData(adminKeys.engagement("p-2", isoDaysAgo(6), today), {
    personId: "p-2",
    prompts: { recap: { shown: 2, clicked: 1, completed: 1 } },
  });

  // Insights: no series, timeSeries, updateKinds, topApps, notes, or freshness;
  // partial totals and a partial person row.
  for (const range of ["7d", "30d", "90d"] as const) {
    queryClient.setQueryData(adminKeys.insights(range, ""), {
      range,
      from: DATES[0],
      through: today,
      totals: { outcomesCompleted: 3, updates: 2 },
      previous: { outcomesCompleted: 2 },
      people: [{ personId: "p-1", displayName: "Amara Okafor", outcomesCompleted: 3, updates: 2 }],
    });
  }

  // Reports: rows without versions, person, or metrics; one keeps person_id so
  // its drawer still loads the day's sourced evidence and recaps.
  queryClient.setQueryData(adminKeys.reports({ status: "pending_review", personId: "", from: reportFrom, to: today }), {
    reports: [
      {
        id: "r-s1",
        person_id: "p-2",
        report_date: today,
        status: "pending_review",
        title: "EOD · Platform reliability",
        markdown: ["# EOD · Platform reliability", "", "## Completed work", "- Shipped retry handling for failed billing webhooks"].join("\n"),
      },
      { id: "r-s2", person_id: null, report_date: yesterday, status: "approved" },
    ],
    counts: { draft: 0, pending_review: 1, approved: 1, rejected: 0, total: 2 },
  });
  for (const status of ["draft", "rejected", "approved", "all"]) {
    queryClient.setQueryData(
      adminKeys.reports({ status: status === "all" ? "" : status, personId: "", from: reportFrom, to: today }),
      { reports: [], counts: { draft: 0, pending_review: 0, approved: 0, rejected: 0, total: 0 } },
    );
  }
  queryClient.setQueryData(adminKeys.reportEvidence("p-2", today), {
    evidence: [
      { id: "e-s1", evidence_date: today, source: "github" },
      { id: "e-s2", evidence_date: today, source: "worktivity" },
    ],
  });
  queryClient.setQueryData(adminKeys.reportIntervals("p-2", today), {
    intervals: [{ id: "i-s1", reviewStatus: "inferred" }],
  });

  // Evidence: rows without person, event, or screenshot; the summary still
  // covers the pulse and coverage keys the record view mounts.
  const sparseEvidenceRows = [
    { id: "e-s1", evidence_date: today, source: "github", title: "Pull request opened", person_id: "p-2" },
    { id: "e-s2", evidence_date: yesterday, source: "worktivity", title: "Worktivity screenshot context", person_id: null },
  ] as EvidenceRow[];
  const sparseEvidence = { evidence: sparseEvidenceRows, summary: summaryFor(sparseEvidenceRows) } satisfies EvidenceResponse;
  queryClient.setQueryData(adminKeys.evidence({ personId: "", unattributed: "", source: "", from: evidenceFrom, to: today, correction: "", q: "", kind: "all", summary: "1", limit: "500" }), sparseEvidence);
  queryClient.setQueryData(adminKeys.evidence({ from: evidenceFrom, to: today, limit: "1", summary: "1", pulse: "1" }), sparseEvidence);
  queryClient.setQueryData(adminKeys.evidence({ from: evidenceFrom, to: today, limit: "1", summary: "1", coverage: "1" }), sparseEvidence);
  queryClient.setQueryData(adminKeys.intervals({ personId: "", from: evidenceFrom, to: today, limit: "60" }), {
    intervals: [
      { id: "i-s2", reviewStatus: "confirmed", personName: "Ben Sato" },
      { id: "i-s3" },
    ],
  });
  queryClient.setQueryData(adminKeys.githubActors(), {});
  queryClient.setQueryData(adminKeys.githubRepos(), { connection: null, organization: null });
  queryClient.setQueryData(adminKeys.ghlActors(), {});
  queryClient.setQueryData(adminKeys.ghlUsers(), {});
  queryClient.setQueryData(adminKeys.ghlStatus(), {});
  // Connections without accounts.
  queryClient.setQueryData(adminKeys.connections(), {
    connections: [{ id: "conn-1", provider: "github", active: true, external_workspace_id: "wrazy" }],
  });

  // Tasks: rows without project, assignees, labels, or due dates; no summary.
  seedAdminTaskPage(queryClient, {
    tasks: [
      { id: "t-s1", name: "Retry handling for failed billing webhooks" },
      { id: "t-s2", title: "Design review for the admin surface", completed: false },
    ],
  }, today);
  queryClient.setQueryData(adminKeys.taskDetails("t-s1"), {
    task: { id: "t-s1", title: "Retry handling for failed billing webhooks", completed: false },
  });
  queryClient.setQueryData(adminKeys.projects(), { projects: [{ id: "proj-1", name: "Platform" }] });

  // Settings: organization without slug, feature flags, memberships, teams, or
  // team members; no blueprints.
  queryClient.setQueryData(adminKeys.organization(), {
    organization: { id: "org-preview", name: "Wrazy Internal" },
  });
  queryClient.setQueryData(adminKeys.blueprints(), {});
  queryClient.setQueryData(adminKeys.status(), { schema: { ready: true, migration: "0021" } } satisfies SystemStatusResponse);
}

/* --- The account's own review notifications (the masthead bell) ----------
   The administration bell lists the signed-in admin's own notifications, read
   from the same owner-scoped employee queries the employee masthead uses. The
   `?admin-shell` harness seeds those keys so the badge, sections, and rows
   render from real query data; `?preview-admin` mounts the workspace alone and
   takes the same data as props. */

function notificationMemory(): MemoryView {
  const today = todayIso();
  return {
    facts: [
      { id: "mem-shell-1", content: "Prefers TypeScript for companion changes.", review_status: "candidate", fact_key: "prefers-typescript", local_date: today, occurred_at: `${today}T09:20:00.000Z` },
      { id: "mem-shell-2", content: "Keeps Friday afternoons for review work.", review_status: "candidate", fact_key: "friday-reviews", local_date: isoDaysAgo(2), occurred_at: `${isoDaysAgo(2)}T15:40:00.000Z` },
      { id: "mem-shell-3", content: "Owns the billing webhook retries.", review_status: "confirmed", fact_key: "owns-webhook-retries", local_date: isoDaysAgo(5), occurred_at: `${isoDaysAgo(5)}T11:00:00.000Z` },
    ],
    recent: [],
  };
}

function notificationRecap(shiftDate: string): ActivityInterval {
  return {
    id: `recap-shell-${shiftDate}`,
    windowStart: `${shiftDate}T10:00:00.000Z`,
    windowEnd: `${shiftDate}T11:00:00.000Z`,
    label: "10:00–11:00",
    promptKind: "follow_up",
    generationStatus: "ready",
    reviewStatus: "inferred",
    headline: "Worked through the webhook retry test suite and left review comments.",
    detail: "The window shows one drafting block and one review pass; the record does not establish completion.",
    employeeFeedback: null,
    failureReason: null,
    generatedAt: `${shiftDate}T11:05:00.000Z`,
    reviewedAt: null,
    evidenceExpired: false,
    evidenceCount: 5,
    evidence: [],
  };
}

function notificationDays(): OutstandingEodDay[] {
  return [
    { date: isoDaysAgo(1), status: "draft_unsubmitted", reportId: "shell-report-1", observedMinutes: 296, completedTasks: 4, hasPlan: true },
    { date: isoDaysAgo(4), status: "changes_requested", reportId: "shell-report-2", observedMinutes: 332, completedTasks: 6, hasPlan: true },
  ];
}

/** Seed the bell's owner-scoped reads for the `?admin-shell` harness: two
 * memory candidates, one ready undecided recap, and two outstanding EOD days
 * for `populated`; honest empty payloads for `empty`. The shift date keeps the
 * recap under the same activity-interval key the live query reads. */
export function seedAdminShellNotifications(queryClient: QueryClient, state: "populated" | "empty", shiftDate: string | null) {
  const empty = state === "empty";
  queryClient.setQueryData(workOsKeys.memory(), empty ? { facts: [], recent: [] } satisfies MemoryView : notificationMemory());
  if (shiftDate) {
    // The recap stream is an infinite query: the seeded cache must carry the
    // page container, not a single page, or the observer cannot read it.
    queryClient.setQueryData<InfiniteData<ActivityIntervalsData, string | null>>(workOsKeys.activityIntervals(shiftDate), empty
      ? { pages: [{ date: shiftDate, intervals: [], nextCursor: null, total: 0 }], pageParams: [null] }
      : { pages: [{ date: shiftDate, intervals: [notificationRecap(shiftDate)], nextCursor: null, total: 1 }], pageParams: [null] });
  }
  queryClient.setQueryData(workOsKeys.outstandingEods(), empty
    ? { from: isoDaysAgo(14), through: shiftDate ?? todayIso(), count: 0, days: [] } satisfies OutstandingEodsData
    : { from: isoDaysAgo(14), through: shiftDate ?? todayIso(), count: 2, days: notificationDays() } satisfies OutstandingEodsData);
}

/** The bell's rendered data for `?preview-admin`: populated, empty, or the
 * deliberately partial `sparse` day row the fallbacks must normalize. */
export function adminPreviewNotifications(state: "dense" | "empty" | "sparse"): {
  memoryCandidates: number;
  recap: ReadyRecapSummary | null;
  overdueTasks: number;
  days: OutstandingEodDay[];
} {
  if (state === "empty") return { memoryCandidates: 0, recap: null, overdueTasks: 0, days: [] };
  if (state === "sparse") {
    return {
      memoryCandidates: 1,
      recap: null,
      overdueTasks: 0,
      days: [{ date: isoDaysAgo(1), status: "no_draft", reportId: null, observedMinutes: 0, completedTasks: 0, hasPlan: false }],
    };
  }
  const memory = notificationMemory();
  const recap = notificationRecap(todayIso());
  return {
    memoryCandidates: memory.facts.filter((fact) => fact.review_status === "candidate").length,
    recap: { id: recap.id, label: recap.label },
    overdueTasks: 2,
    days: notificationDays(),
  };
}
