import { setDebugSession } from "./api";
import type { ActivityInterval, RecapEvidenceData, RecordedEvidence, RecordedEvidenceSource } from "./types";

/** A person's own recaps, scripted in memory for the page's tests and the
 * development preview: real requests, paging, reviews and failures. */
export type EmployeeRecapsScenario = "dense" | "empty" | "loading" | "error" | "evidence-failed" | "ghl-failed" | "ghl-off" | "save-failed";

export const PREVIEW_TODAY = "2026-12-23";
export const BUSY_RECAP_ID = "recap-1";
/** Older than any range the page offers; only a link can open it. */
export const OLD_RECAP_ID = "recap-old";
export const FRESH_EVENTS = 26;

const READY: RecordedEvidenceSource = { state: "ready", capped: false };
const HEADLINES = [
  "Followed up with leads who asked for a quote and logged each call",
  "Rewrote the onboarding form and checked it on a phone",
  "Reviewed the payment link copy with the team",
  "Fixed the calendar embed on the booking page",
];

function recap(index: number, day: string, hour: number, id = `recap-${index + 1}`): ActivityInterval {
  const start = `${day}T${String(hour).padStart(2, "0")}:00:00.000Z`;
  const waiting = index % 3 === 0;
  return {
    id,
    windowStart: start,
    windowEnd: `${day}T${String(hour + 1).padStart(2, "0")}:00:00.000Z`,
    label: `${hour % 12 || 12}–${(hour + 1) % 12 || 12} ${hour >= 11 ? "PM" : "AM"}`,
    localDate: day,
    timezone: "UTC",
    promptKind: "hourly_fallback",
    generationStatus: "ready",
    revision: 1,
    reviewVersion: 0,
    reviewStatus: waiting ? "inferred" : index % 3 === 1 ? "confirmed" : "amended",
    reviewSource: waiting ? null : "employee",
    headline: HEADLINES[index % HEADLINES.length]!,
    detail: "Most of the hour went into the client pipeline, with a short break in the middle.",
    activities: ["Opened the pipeline and sorted the new leads", "Called back everyone who asked for a price"],
    workflow: ["Sort leads", "Call back", "Log the outcome"],
    uncertainties: index === 0 ? ["Whether the last call ended in a booking"] : [],
    recordedActivity: [],
    employeeFeedback: !waiting && index % 3 === 2 ? "I also updated the shared price list." : null,
    failureReason: null,
    generatedAt: `${day}T${String(hour + 1).padStart(2, "0")}:01:00.000Z`,
    reviewedAt: waiting ? null : `${day}T${String(hour + 1).padStart(2, "0")}:10:00.000Z`,
    evidenceExpired: false,
    evidenceCount: 0,
    evidence: [],
    coverage: { framesRecorded: 12, framesAnalyzed: 8 },
  } as ActivityInterval;
}

function recorded(row: ActivityInterval): RecordedEvidence[] {
  const at = (minute: number) => row.windowStart.replace(":00:00.000Z", `:${String(minute).padStart(2, "0")}:00.000Z`);
  if (row.id !== BUSY_RECAP_ID) return [
    { eventId: `${row.id}-gh`, source: "github", relation: "performed", description: "Pushed 2 commits to booking-page", url: "https://github.com/example/booking-page/commits", at: at(12), used: true },
  ];
  return [
    { eventId: "gh-1", source: "github", relation: "performed", description: "Opened pull request #482: Shorter quote form", url: "https://github.com/example/site/pull/482", at: at(6), used: true },
    { eventId: "gh-2", source: "github", relation: "triggered", description: "Checks passed on pull request #482", url: "https://github.com/example/site/pull/482/checks", at: at(11), used: false },
    ...Array.from({ length: FRESH_EVENTS }, (_, index): RecordedEvidence => ({
      eventId: `ghl-${index + 1}`,
      source: "ghl",
      relation: "performed",
      description: index % 5 === 4 ? `Sent a text to lead ${index + 1}` : `Called lead ${index + 1}`,
      url: null,
      at: at(2 + index * 2),
      used: index === 20,
    })),
  ];
}

export function installEmployeeRecapsPreview(scenario: EmployeeRecapsScenario): { decisions: Array<Record<string, unknown>>; heal: () => void; uninstall: () => void } {
  const passthrough = window.fetch;
  const decisions: Array<Record<string, unknown>> = [];
  let healed = false;
  const day = (back: number) => new Date(Date.parse(`${PREVIEW_TODAY}T00:00:00.000Z`) - back * 86_400_000).toISOString().slice(0, 10);
  let rows = scenario === "empty" ? [] : Array.from({ length: 130 }, (_, index) => recap(index, day(Math.floor(index / 6)), 17 - (index % 6)));
  let old = recap(3, day(60), 9, OLD_RECAP_ID);
  setDebugSession({ token: "preview-local", expiresAt: new Date(Date.now() + 86_400_000).toISOString(), organizationId: "org-preview", apiBase: location.origin });
  const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

  window.fetch = async (input, init) => {
    const url = new URL(typeof input === "string" ? input : input instanceof URL ? input.href : input.url, window.location.origin);
    const path = /^\/api\/work-os\/me\/activity-intervals(?:\/([^/]+)\/(evidence|decision))?$/.exec(url.pathname);
    if (!path) return passthrough(input, init);
    const [, id, part] = path;
    if (!id) {
      if (scenario === "loading") return new Promise<Response>(() => undefined);
      if (scenario === "error" && !healed) return json({ error: "Recaps could not be loaded." }, 400);
      const from = day(Number(url.searchParams.get("days") ?? 30) - 1);
      const inRange = rows.filter((row) => row.localDate! >= from);
      const offset = Number(url.searchParams.get("cursor") ?? 0);
      const limit = Number(url.searchParams.get("limit") ?? 12);
      return json({ date: PREVIEW_TODAY, intervals: inRange.slice(offset, offset + limit), nextCursor: offset + limit < inRange.length ? String(offset + limit) : null, total: inRange.length });
    }
    const row = id === OLD_RECAP_ID ? old : rows.find((entry) => entry.id === id);
    if (!row) return json({ error: "Recap not found." }, 404);
    if (part === "evidence") {
      if (scenario === "evidence-failed" && !healed) return json({ error: "Evidence could not be loaded." }, 400);
      const ghl: RecordedEvidenceSource = healed ? READY : scenario === "ghl-failed" ? { state: "failed", capped: false } : scenario === "ghl-off" ? { state: "off", capped: false } : READY;
      return json({ interval: row, recorded: recorded(row).filter((entry) => entry.source === "github" || ghl.state === "ready"), sources: { github: READY, ghl } } satisfies RecapEvidenceData);
    }
    const body = JSON.parse(String(init?.body ?? "{}")) as Record<string, unknown>;
    decisions.push({ id, ...body });
    if (scenario === "save-failed" && !healed) return json({ error: "This recap changed. Read it again before you answer." }, 409);
    const saved = { ...row, reviewStatus: body.action === "confirm" ? "confirmed" : "amended", reviewSource: "employee", reviewVersion: (row.reviewVersion ?? 0) + 1, employeeFeedback: typeof body.feedback === "string" ? body.feedback : null, reviewedAt: new Date().toISOString() } as ActivityInterval;
    rows = rows.map((entry) => (entry.id === id ? saved : entry));
    if (id === OLD_RECAP_ID) old = saved;
    return json({ interval: saved });
  };
  return { decisions, heal: () => { healed = true; }, uninstall: () => { window.fetch = passthrough; setDebugSession(null); } };
}
