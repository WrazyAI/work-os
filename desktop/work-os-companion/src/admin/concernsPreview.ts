import { concernDetail, concernLabel, concernTitle, CONCERN_KINDS, CONCERN_LABELS, type ConcernEvidence, type ConcernKind } from "@wrazy/work-os-shared/admin-concerns";
import { setDebugSession } from "../api";
import { PEOPLE } from "./adminFixtures";
import { todayIso } from "./data";
import { shiftDay } from "./docketDates";
import type { AdminConcernRow, AdminConcernSummary } from "./types";

/** The scripted backend behind `?preview-admin&section=people&people-view=concerns`.
 *
 * The shipped page runs against it unchanged: the same filters, counts, writes
 * and failures as the real API, held in memory and discarded on reload.
 * Development only. */

const SCENARIOS = {
  dense: "Every kind of concern, over two weeks",
  sparse: "One concern",
  large: "More concerns than one read returns",
  empty: "Nothing recorded",
  loading: "Reads that never answer",
  error: "The first read fails, with its automatic retry",
  stale: "Every read after the first fails",
  readonly: "The server refuses every write",
} as const;
export type ConcernScenario = keyof typeof SCENARIOS;

export function concernScenario(value: string | null): ConcernScenario {
  return value !== null && Object.hasOwn(SCENARIOS, value) ? value as ConcernScenario : "dense";
}

const ZONE = "Europe/Berlin";

function build(today: string, index: number, resolved: boolean): AdminConcernRow {
  const kind = CONCERN_KINDS[[3, 1, 5, 0, 4, 2, 3][index % 7]!]!;
  const person = PEOPLE[[0, 1, 0, 3, 5, 2, 1][index % 7]!]!;
  const day = shiftDay(today, -Math.floor(index / 2) - (resolved ? 4 : 0));
  const at = (clock: string, date = day) => `${date}T${clock}:00.000Z`;
  const schedule = { startsAt: at("08:00"), endsAt: at("16:00"), timezone: ZONE, scheduleId: "schedule-preview" };
  const session = (clockedInAt: string, clockedOutAt: string | null) => ({ id: `session-${index}`, state: clockedOutAt ? "clocked_out" : "active", clockedInAt, clockedOutAt });
  const quiet = [22, 157, 70][index % 3]!;
  const facts: Record<ConcernKind, { evidence: ConcernEvidence; occurredAt: string }> = {
    // The attendance sync stores no schedule with an inactivity gap.
    inactivity: { evidence: { schedule: index % 2 ? schedule : null, session: session(at("07:58"), null), attendance: { status: "working", observedAt: at("11:25") }, quietMinutes: quiet }, occurredAt: at("11:40") },
    no_clock_in_2h: { evidence: { schedule, session: index % 2 ? null : session(at("12:39"), at("16:10")), lateMinutes: index % 2 ? 120 : 279 }, occurredAt: at("10:00") },
    late_clock_in: { evidence: { schedule, session: session(at("08:42"), at("16:00")), lateMinutes: 42 }, occurredAt: at("08:42") },
    no_clock_in: { evidence: { schedule, session: null, lateMinutes: null }, occurredAt: at("16:00") },
    no_recap: { evidence: { schedule, session: session(at("08:00"), at("16:00")), readyRecaps: 6, reviewedRecaps: 0 }, occurredAt: at("18:00") },
    eod_missing: { evidence: { schedule, session: session(at("08:00"), at("16:00")), report: { id: null, date: day, status: index % 2 ? "draft" : null, submittedAt: null }, priorWorkday: day }, occurredAt: at("08:00", shiftDay(day, 1)) },
  };
  const { evidence, occurredAt } = facts[kind];
  return {
    id: `${resolved ? "resolved" : "pending"}-${index}`,
    personId: person.id, personName: person.name, personEmail: person.email,
    kind, kindLabel: CONCERN_LABELS[kind].label, severity: CONCERN_LABELS[kind].severity,
    tone: CONCERN_LABELS[kind].severity === "error" ? "alert" : "watch",
    status: resolved ? "resolved" : "pending",
    concernDate: day, timezone: ZONE, occurredAt, detectedAt: occurredAt,
    conditionClearedAt: kind === "inactivity" && index ? at("14:05") : null,
    label: concernLabel(kind, evidence), title: concernTitle(person.name, kind, evidence, day), detail: concernDetail(kind, evidence, day),
    evidence: evidence as Record<string, unknown>,
    resolvedAt: resolved ? at("18:30") : null,
    resolvedByName: resolved && index % 3 ? "Hugo Berg" : null,
    resolution: resolved ? index % 3 ? "admin_resolved" : "superseded" : null,
    resolutionNote: resolved && index === 1 ? "Agreed a later start with the client." : null,
    supersededById: null,
  };
}

const pendingRows = (scenario: ConcernScenario) => ({ empty: 0, sparse: 1, large: 620 } as Record<string, number>)[scenario] ?? 13;

/** The masthead count that matches the scripted record. */
export function concernPreviewSummary(scenario: ConcernScenario, resolved: number, base: AdminConcernSummary): AdminConcernSummary {
  return { ...base, counts: { ...base.counts, pending: pendingRows(scenario) - resolved } };
}

export function installConcernsPreview(scenario: ConcernScenario, onResolved: () => void) {
  const passthrough = window.fetch;
  const today = todayIso();
  const decided = scenario === "empty" || scenario === "sparse" ? 0 : 9;
  const rows = [...Array.from({ length: pendingRows(scenario) }, (_, index) => build(today, index, false)), ...Array.from({ length: decided }, (_, index) => build(today, index, true))];
  let reads = 0;
  setDebugSession({ token: "preview-local", expiresAt: new Date(Date.now() + 86_400_000).toISOString(), organizationId: "org-preview", apiBase: location.origin });

  const read = (query: URLSearchParams) => {
    const status = query.get("status") === "resolved" ? "resolved" : "pending";
    const inRange = (row: AdminConcernRow) => (!query.get("from") || row.concernDate >= query.get("from")!) && (!query.get("to") || row.concernDate <= query.get("to")!);
    const needle = query.get("q")?.toLowerCase();
    const matches = rows.filter((row) => row.status === status && inRange(row)
      && (!query.get("personId") || row.personId === query.get("personId")) && (!query.get("kind") || row.kind === query.get("kind"))
      && (!needle || `${row.personName} ${row.personEmail}`.toLowerCase().includes(needle)));
    const pending = rows.filter((row) => row.status === "pending");
    const concerns = matches.slice(0, Number(query.get("limit") ?? 200));
    return {
      generatedAt: new Date().toISOString(), status, from: query.get("from"), to: query.get("to"),
      counts: { pending: pending.length, pendingPeople: new Set(pending.map((row) => row.personId)).size, resolved: rows.filter((row) => row.status === "resolved" && (status === "pending" || inRange(row))).length, filtered: matches.length },
      pendingByKind: Object.fromEntries(CONCERN_KINDS.map((kind) => [kind, pending.filter((row) => row.kind === kind).length])),
      concerns, truncated: matches.length > concerns.length,
    };
  };

  window.fetch = async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input), location.href);
    const resolving = /^\/api\/work-os\/admin\/concerns\/([^/]+)\/resolve$/.exec(url.pathname);
    if (!resolving && url.pathname !== "/api/work-os/admin/concerns") return passthrough(input, init);
    let answer: { status: number; body: unknown };
    if (resolving) {
      const row = rows.find((entry) => entry.id === decodeURIComponent(resolving[1]!));
      if (scenario === "readonly" || !row) answer = { status: scenario === "readonly" ? 403 : 404, body: { error: "This concern cannot be changed." } };
      else {
        Object.assign(row, { status: "resolved", resolution: "admin_resolved", resolvedAt: new Date().toISOString(), resolvedByName: "Preview Admin" });
        onResolved();
        answer = { status: 200, body: { concern: row } };
      }
    } else {
      if (scenario === "loading") return new Promise<Response>(() => undefined);
      reads += 1;
      answer = (scenario === "error" && reads <= 2) || (scenario === "stale" && reads > 1) ? { status: 503, body: { error: "The record did not answer." } } : { status: 200, body: read(url.searchParams) };
    }
    await new Promise((resolve) => window.setTimeout(resolve, 180));
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "Content-Type": "application/json" } });
  };
  return () => {
    window.fetch = passthrough;
    setDebugSession(null);
  };
}
