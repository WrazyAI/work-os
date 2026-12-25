import { evidenceKind, evidenceKindBucket } from "@wrazy/work-os-shared/evidence-kinds";
import { setDebugSession } from "../api";
import { PEOPLE } from "./adminFixtures";
import { isoDaysAgo, todayIso } from "./data";
import { shiftDay } from "./docketDates";

/** The scripted backend behind `?preview-admin&section=evidence`.
 *
 * The shipped page runs against it unchanged: the same filters, summaries,
 * screenshot rules, mappings and refusals as the real API, held in memory and
 * discarded on reload. Every person, record and frame is invented.
 * Development only; nothing here reaches a real record. */

const SCENARIOS = {
  dense: "Two busy weeks from every source",
  sparse: "One record with almost nothing in it",
  empty: "Nothing recorded and nothing connected",
  loading: "Reads that never answer",
  error: "The first reads fail, with their automatic retry",
  stale: "Every read after the first fails",
  readonly: "The server refuses every write",
  large: "Sixty people and more records than one read returns",
  long: "Very long text and unusual payloads",
  slow: "Every answer takes two seconds",
  manual: "GitHub repositories set up by hand",
} as const;
export type EvidenceScenario = keyof typeof SCENARIOS;

export function evidenceScenario(value: string | null): EvidenceScenario {
  return value !== null && Object.hasOwn(SCENARIOS, value) ? value as EvidenceScenario : "dense";
}

interface PreviewRequest { method: string; path: string; status: number; body?: unknown }
declare global { interface Window { __evidenceRequests?: PreviewRequest[] } }

type Row = Record<string, any>;

const stamp = (day: string, hour: number, minute: number) => {
  const at = new Date(`${day}T00:00:00`);
  at.setHours(hour, minute, 0, 0);
  return at.toISOString();
};

/* A printed test card, drawn here so no picture of anyone's screen exists. */
const FRAME = `<svg xmlns="http://www.w3.org/2000/svg" width="960" height="540"><rect width="960" height="540" fill="#e9e6da"/><rect x="60" y="54" width="840" height="432" rx="18" fill="#fffef7" stroke="#191b15" stroke-width="3"/><path d="M60 108h840" stroke="#191b15" stroke-width="3"/><g fill="#334ce1"><rect x="100" y="150" width="250" height="26" rx="6"/><rect x="100" y="196" width="420" height="14" rx="6" opacity=".4"/><rect x="100" y="224" width="380" height="14" rx="6" opacity=".4"/></g><rect x="590" y="150" width="270" height="200" rx="14" fill="#d5fb70"/><text x="480" y="440" font-family="sans-serif" font-size="24" text-anchor="middle" fill="#191b15">Synthetic frame for the preview</text></svg>`;

function people(scenario: EvidenceScenario) {
  const known = PEOPLE.map((person) => ({ id: person.id as string, name: person.name as string, role: person.role as string }));
  known.push({ id: "p-admin", name: "Kwame Asante", role: "Operations" });
  if (scenario === "long") known[1] = { ...known[1]!, name: "Maximiliana Konstantinopoulou-Featherstonehaugh", role: "Principal Integration Reliability and Customer Operations Lead" };
  if (scenario !== "large") return known;
  const first = ["Ada", "Bram", "Cleo", "Dov", "Esme", "Femi", "Gita", "Hana", "Ivo", "June", "Kofi", "Lena", "Milo"];
  const last = ["Abara", "Brandt", "Costa", "Demir"];
  return [...known, ...first.flatMap((given) => last.map((family) => ({ id: `p-x-${given}-${family}`, name: `${given} ${family}`, role: "Customer" })))];
}

/** The invented record, newest day first. */
function records(scenario: EvidenceScenario): Row[] {
  if (scenario === "empty") return [];
  const today = todayIso();
  const team = people(scenario);
  const rows: Row[] = [];
  const add = (row: Row & { person: string | null; day: string; at: [number, number] }) => {
    const { person, day, at, ...rest } = row;
    const who = person ? team.find((entry) => entry.id === person)! : null;
    rows.push({ id: `ev-${rows.length + 1}`, person_id: person, person: who && { id: who.id, display_name: who.name }, task_id: null, evidence_date: day, summary: "", url: null, metrics: null, recorded_at: stamp(day, ...at), created_at: stamp(day, Math.min(23, at[0] + 1), at[1]), ghl: null, event: { correction_status: "none", evidence_class: "output", metadata: {} }, ...rest });
  };
  if (scenario === "sparse") {
    add({ person: null, day: shiftDay(today, -2), at: [9, 5], source: "legacy", title: "", event: null });
    return rows;
  }
  const ghl = (relation: string, extra: Row = {}) => ({ relation, actorLabel: relation === "automation" ? "Automation — not the employee" : relation === "unknown" ? "Actor unknown" : null, assigneeLabels: [], contentAvailability: "metadata_only", coverage: "recorded_action", ...extra });
  const shot = (id: string, extra: Row = {}) => [{ id, processing_status: "ready", summary: "An editor beside a test run.", confidence: 0.86, storage_path: null, deleted_at: null, ...extra }];
  const repo = "https://github.com/example-org/storefront";
  for (let offset = 0; offset < 24; offset += 1) {
    const day = shiftDay(today, -offset);
    const weekday = new Date(`${day}T12:00:00Z`).getUTCDay();
    if (weekday === 0 || (weekday === 6 && offset !== 0)) continue;
    const n = offset;
    add({ person: "p-2", day, at: [16, 40 - (n % 9)], source: "github", title: `Pull request opened: ${["Retry billing webhooks", "Tidy the checkout form", "Cache the price list"][n % 3]}`, summary: "Seven files changed across the billing worker and its tests. Two reviewers were requested.", url: `${repo}/pull/${140 + n}` });
    add({ person: "p-3", day, at: [15, 12], source: "github", title: `Review submitted: ${["Retry billing webhooks", "Tidy the checkout form"][n % 2]}`, summary: "Approved with two comments about the timeout.", url: `${repo}/pull/${139 + n}` });
    add({ person: "p-6", day, at: [11, 26], source: "github", title: `Pushed ${2 + (n % 4)} commits to main`, summary: "Example commit: keep the retry count in the job record.", url: `${repo}/commits` });
    add({ person: null, day, at: [16, 46], source: "github", title: n % 3 ? "Workflow success: checks" : "Workflow failure: deploy preview", summary: "Triggered by a push to a pull request.", url: `${repo}/actions` });
    for (let call = 0; call < 3 + (n % 4); call += 1) add({ person: "p-1", day, at: [14, 6 + call * 9], source: "ghl", title: "Call outbound", summary: `Call outbound with status ${["completed", "no-answer", "completed", "voicemail"][call % 4]}.`, ghl: ghl("performed", { actorLabel: "Amara Okafor" }), event: { correction_status: "none", evidence_class: "output", metadata: { ghl: { durationSeconds: call % 2 ? 0 : 184 + call * 67 } } } });
    add({ person: "p-4", day, at: [10, 18], source: "ghl", title: "Email sent", summary: "Email sent recorded by GHL.", ghl: ghl("performed", { actorLabel: "Daniel Osei", contentAvailability: "on_demand" }) });
    add({ person: "p-7", day, at: [9, 52], source: "ghl", title: "Text message sent", summary: "Text message sent recorded by GHL.", ghl: ghl("performed", { actorLabel: "Grace Lin" }) });
    add({ person: null, day, at: [9, 14], source: "ghl", title: "Text message sent", summary: "Appointment reminder sent by a workflow.", ghl: ghl("automation") });
    add({ person: "p-2", day, at: [13, 20], source: "worktivity", title: "Editor and terminal", summary: "A test run beside the webhook worker.", event: { correction_status: n === 1 ? "disputed" : "none", evidence_class: "activity", metadata: {}, screenshot: shot(`frame-${n}`) } });
    if (n % 2) add({ person: "p-5", day, at: [12, 5], source: "loom", title: "Walkthrough: the new onboarding steps", summary: "Six minutes, recorded for the customer team.", url: "https://www.loom.com/share/example" });
    if (n % 3 === 0) add({ person: null, day, at: [12, 44], source: "ghl", title: "Opportunity open: Northwind renewal", summary: "Moved to Proposal sent.", ghl: ghl("unknown", { actorLabel: null, assigneeLabels: ["Ben Sato"], pipelineName: "Renewals", stageName: "Proposal sent", value: 2500, forecastProbability: 60, forecastExpectedCloseDate: shiftDay(today, 9) }) });
    if (n % 4 === 0) add({ person: null, day, at: [10, 2], source: "ghl", title: "Call inbound", summary: "Call inbound with status no-answer.", ghl: ghl("shared_account", { actorLabel: "Front desk line" }) });
  }
  add({ person: "p-6", day: shiftDay(today, -1), at: [17, 2], source: "worktivity", title: "Long browsing block", summary: "Flagged for review by the employee.", event: { correction_status: "disputed", evidence_class: "activity", metadata: {}, screenshot: shot("flagged-1", { summary: "A documentation page." }) } });
  add({ person: "p-1", day: shiftDay(today, -1), at: [17, 20], source: "worktivity", title: "Design canvas", summary: "The screenshot was deleted after its storage period.", event: { correction_status: "none", evidence_class: "activity", metadata: { needsReview: true }, screenshot: shot("expired-1", { deleted_at: stamp(shiftDay(today, -1), 20, 0), processing_status: "deleted" }) } });
  add({ person: "p-admin", day: today, at: [8, 30], source: "worktivity", title: "Planning board", summary: "Your own observed activity.", event: { correction_status: "none", evidence_class: "activity", metadata: {}, screenshot: shot("own-1") } });
  add({ person: "p-5", day: shiftDay(today, -2), at: [15, 55], source: "legacy", title: "Imported work record", summary: "Brought over from the earlier tracker.", event: null });
  if (scenario === "long") {
    const paragraph = "Followed the renewal from the first call through to the signed agreement, then checked the invoice schedule against the contract and wrote up the remaining questions for the finance team.";
    add({ person: "p-2", day: today, at: [18, 10], source: "github", title: "Pull request opened: Reconcile the renewal invoice schedule with the signed agreement, correct both billing contacts, and stop the retry worker from posting the same webhook twice when the provider answers slowly", summary: `${paragraph}\n\n${paragraph} ${paragraph}\n\nhttps://example.com/${"a-very-long-path-segment-".repeat(9)}end`, url: "javascript:alert(1)", metrics: { files: 1204 } });
    add({ person: "p-2", day: today, at: [18, 5], source: "github", title: "Supercalifragilisticexpialidocious_".repeat(4), summary: "" });
    add({ person: null, day: today, at: [18, 1], source: "carrier-pigeon", title: "<b>Unfamiliar source</b>", summary: "A provider this build has never seen.", ghl: "not an object", event: [] });
  }
  if (scenario === "large") {
    for (let index = 0; index < 1400; index += 1) {
      const who = team[index % team.length]!;
      add({ person: who.id, day: shiftDay(today, -(index % 12)), at: [8 + (index % 10), index % 60], source: index % 3 ? "ghl" : "github", title: index % 3 ? "Email sent" : "Pushed 1 commit to main", summary: "Volume record.", ghl: index % 3 ? ghl("performed", { actorLabel: who.name }) : null });
    }
  }
  return rows;
}

function recaps(scenario: EvidenceScenario): Row[] {
  if (scenario === "empty") return [];
  const today = todayIso();
  const written: Array<[string, string, string, string[]]> = [
    ["p-2", "Moved the billing webhook retry into its own worker", "Worked between the editor, the test runner and the delivery log, then opened a pull request for the retry change.", ["Edited the retry worker", "Ran the webhook tests", "Opened a pull request"]],
    ["p-1", "Called back the week’s renewal enquiries", "Placed outbound calls and noted which customers asked for a follow-up.", ["Placed outbound calls", "Wrote call notes"]],
    ["p-3", "Reviewed two pull requests", "Read both changes and left comments about the request timeout.", ["Reviewed the retry change", "Reviewed the checkout form"]],
    ["p-5", "Recorded an onboarding walkthrough", "Recorded and shared a short video for the customer team.", ["Recorded a walkthrough"]],
  ];
  const statuses = ["inferred", "confirmed", "amended", "inferred", "rejected"];
  const team = people(scenario);
  const rows: Row[] = [];
  const count = scenario === "sparse" ? 1 : scenario === "large" ? 260 : 18;
  for (let index = 0; index < count; index += 1) {
    const [person, headline, detail, activities] = written[index % written.length]!;
    const day = shiftDay(today, -Math.floor(index / (scenario === "large" ? 24 : 2)));
    const hour = 16 - (index % 2) * 3;
    const status = statuses[index % statuses.length]!;
    const failed = index === 5;
    rows.push({
      id: `recap-${index + 1}`, personId: person, personName: team.find((entry) => entry.id === person)?.name ?? null, localDate: day, timezone: Intl.DateTimeFormat().resolvedOptions().timeZone,
      windowStart: stamp(day, hour - 1, 0), windowEnd: stamp(day, hour, 0), label: `${(hour + 10) % 12 + 1}:00–${hour - 12}:00 PM`, promptKind: "follow_up", generationStatus: failed ? "failed" : "ready", revision: 1, reviewVersion: 1,
      reviewStatus: failed ? "inferred" : status, reviewSource: status === "inferred" ? null : index % 7 === 1 ? "payroll_auto" : "employee",
      headline: failed ? null : scenario === "long" && index === 0 ? `${headline}, checked the invoice schedule against the contract, and wrote up every remaining question for the finance team` : headline,
      detail: failed ? null : detail, activities: failed ? [] : activities, workflow: [], uncertainties: index % 3 ? [] : ["Whether the last test run finished inside this hour."],
      recordedActivity: failed ? [] : person === "p-1"
        ? [{ description: "Outbound call, completed", relation: "performed", source: "ghl", url: null, eventId: "e1" }]
        : [{ description: "Opened a pull request", relation: "performed", source: "github", url: "https://github.com/example-org/storefront/pull/140", eventId: "e2" }, { description: "Checks passed on the pull request", relation: "triggered", source: "github", url: null, eventId: "e3" }],
      employeeFeedback: status === "amended" ? "The second half hour was a call about the invoice, not testing." : null,
      failureReason: failed ? "The recap could not be written from the evidence available." : null,
      generatedAt: stamp(day, hour, 4), reviewedAt: status === "inferred" ? null : stamp(day, hour, 22), evidenceExpired: index % 6 === 4, evidenceCount: index % 6 === 4 ? 0 : 6,
      evidence: index % 6 === 4 ? [] : [{ summaryId: `recap-frame-${index}`, kind: "frame", frameSummary: "An editor beside a test run.", capturedAt: stamp(day, hour - 1, 20), visibleApp: "Editor", usedInModel: true, retained: true, rawImageShown: false }],
      coverage: { framesRecorded: 12, framesAnalyzed: 6 },
    });
  }
  return rows;
}

const tally = <Key extends string>(rows: Row[], key: Key, read: (row: Row) => string) => {
  const counts = new Map<string, number>();
  for (const row of rows) counts.set(read(row), (counts.get(read(row)) ?? 0) + 1);
  return [...counts].map(([value, count]) => ({ [key]: value, count }) as Record<Key, string> & { count: number });
};

/** The server's summary, from the same shared kind rules. */
function summarize(rows: Row[], coverage: boolean, folders: boolean, capped: boolean) {
  const kindOf = (row: Row) => evidenceKind(row.source, row.title);
  const credited = rows.filter((row) => row.person_id);
  const reach = (bucket: string) => new Set(credited.filter((row) => evidenceKindBucket(kindOf(row)) === bucket).map((row) => row.person_id)).size;
  const owners = [...new Set(rows.map((row) => row.person_id as string | null))];
  return {
    sources: tally(rows, "source", (row) => row.source).sort((left, right) => right.count - left.count),
    days: tally(rows, "date", (row) => row.evidence_date).sort((left, right) => left.date.localeCompare(right.date)),
    kinds: tally(rows, "kind", kindOf),
    peopleCount: new Set(credited.map((row) => row.person_id)).size,
    peopleByBucket: { calls: reach("calls"), emails: reach("emails"), texts: reach("texts"), work: reach("work"), context: reach("context") },
    ...(capped ? { capped: true } : {}),
    ...(coverage ? { coverage: { people: owners.map((personId) => {
      const own = rows.filter((row) => row.person_id === personId);
      return { personId, days: tally(own, "date", (row) => row.evidence_date).map((day) => ({ ...day, emails: own.filter((row) => row.evidence_date === day.date && kindOf(row) === "email").length })) };
    }) } } : {}),
    ...(folders ? { folders: owners.map((personId) => ({ personId, counts: tally(rows.filter((row) => row.person_id === personId), "kind", (row) => `${row.source}|${kindOf(row)}`).map(({ kind, count }) => ({ source: kind.split("|")[0], kind: kind.split("|")[1], count })) })) } : {}),
  };
}

export function installEvidencePreview(scenario: EvidenceScenario) {
  const passthrough = window.fetch;
  const log: PreviewRequest[] = window.__evidenceRequests = [];
  const evidence = records(scenario);
  const intervals = recaps(scenario);
  const team = people(scenario);
  const reads = new Map<string, number>();
  const bare = scenario === "empty";
  const connected = [{ full_name: "example-org/storefront", hook_id: "101", created_at: isoDaysAgo(40) }];
  const repos = ["storefront", "billing-worker", "design-tokens", "handbook", "mobile-app"].map((name, index) => ({ full_name: `example-org/${name}`, private: index % 2 === 0, default_branch: "main", pushed_at: stamp(isoDaysAgo(index), 9, 0) }));
  let githubActors: Row[] = bare ? [] : [
    { key: "gh-1", id: "9001", login: "farid-builds", events: 14, lastSeen: stamp(isoDaysAgo(1), 15, 0), titles: ["Pushed 2 commits to main"], suggestion: { personId: "p-6", displayName: "Farid Haddad", githubUsername: "farid-builds" } },
    { key: "gh-2", id: "9002", login: "hb-side", events: 5, lastSeen: stamp(isoDaysAgo(3), 11, 0), titles: ["Issue opened: slow search"], suggestion: null },
    { key: "gh-3", id: "9003", login: "dependabot[bot]", events: 41, lastSeen: stamp(isoDaysAgo(0), 6, 0), titles: ["Pull request opened: bump a package"], suggestion: null },
    { key: "gh-4", id: "9004", login: "github-actions[bot]", events: 88, lastSeen: stamp(isoDaysAgo(0), 7, 0), titles: ["Workflow success: checks"], suggestion: null },
    ...(scenario === "large" ? Array.from({ length: 22 }, (_, index) => ({ key: `gh-x${index}`, id: `x${index}`, login: `contributor-${index + 1}`, events: index + 1, lastSeen: stamp(isoDaysAgo(2), 9, 0), titles: [], suggestion: null })) : []),
  ];
  let ghlActors: Row[] = bare ? [] : [
    { actorId: "ghl-user-71", events: 22, lastSeen: stamp(isoDaysAgo(0), 10, 0), relation: "performed", titles: ["Call outbound"], mappedPersonId: null, mappedVerified: false },
    { actorId: "ghl-user-72", events: 3, lastSeen: stamp(isoDaysAgo(4), 10, 0), relation: "performed", titles: ["Email sent"], mappedPersonId: null, mappedVerified: false },
  ];
  setDebugSession({ token: "preview-local", expiresAt: new Date(Date.now() + 28_800_000).toISOString(), organizationId: "org-preview", apiBase: window.location.origin });

  const accounts = [...["p-2", "p-3"].map((person, index) => ({ id: `a-${index}`, provider: "github", person_id: person, verified: true })), ...["p-1", "p-4", "p-7"].map((person, index) => ({ id: `b-${index}`, provider: "ghl", person_id: person, verified: true }))];
  const ok = (body: unknown) => ({ status: 200, body });
  const refuse = (status: number, error: string) => ({ status, body: { error } });

  const readEvidence = (params: URLSearchParams) => {
    const has = (key: string) => params.get(key)?.trim() ?? "";
    const needle = has("q").toLowerCase();
    const scoped = evidence.filter((row) => (!has("personId") || row.person_id === has("personId"))
      && (has("unattributed") !== "1" || !row.person_id)
      && (!has("source") || row.source === has("source"))
      && (!has("from") || row.evidence_date >= has("from")) && (!has("to") || row.evidence_date <= has("to"))
      && (!has("correction") || row.event?.correction_status === has("correction"))
      && (!needle || `${row.title} ${row.summary} ${row.person?.display_name ?? ""}`.toLowerCase().includes(needle)))
      .sort((left, right) => right.recorded_at.localeCompare(left.recorded_at));
    const kind = has("kind");
    const listed = scoped.filter((row) => !kind || kind === "all" || evidenceKindBucket(evidenceKind(row.source, row.title)) === kind);
    return ok({ evidence: listed.slice(0, Number(params.get("limit") ?? 100)), ...(params.get("summary") === "1" ? { summary: summarize(scoped, params.get("coverage") === "1", params.get("folders") === "1", scenario === "large" && !has("personId")) } : {}) });
  };

  const read = (url: URL) => {
    const params = url.searchParams;
    switch (url.pathname) {
      case "/api/work-os/evidence": return readEvidence(params);
      case "/api/work-os/people": return ok({ people: team.map((person) => ({ id: person.id, display_name: person.name, email: `${person.id}@example.com`, active: true, role_profile: { id: person.role, name: person.role } })), roleProfiles: [] });
      case "/api/work-os/admin/activity-intervals": {
        const id = params.get("intervalId");
        const matched = intervals.filter((row) => id ? row.id === id : (!params.get("personId") || row.personId === params.get("personId"))
          && (!params.get("from") || row.localDate >= params.get("from")!) && (!params.get("to") || row.localDate <= params.get("to")!)
          && (params.get("review_status") !== "inferred" || (row.reviewStatus === "inferred" && row.generationStatus === "ready")))
          .sort((left, right) => right.windowStart.localeCompare(left.windowStart));
        const offset = Number(params.get("offset") ?? 0);
        return ok({ intervals: matched.slice(offset, offset + Number(params.get("limit") ?? 60)) });
      }
      case "/api/work-os/integrations/connections": return ok({
        connections: bare ? [] : [{ id: "c-1", provider: "github", active: true, external_workspace_id: "example-org" }, { id: "c-2", provider: "ghl", active: true, external_workspace_id: "location-example" }],
        accounts: bare ? [] : accounts,
      });
      case "/api/work-os/admin/integrations/github/actors": return ok({ actors: githubActors, people: [], totals: { unattributedEvents: githubActors.reduce((sum, actor) => sum + actor.events, 0), lastEventAt: bare ? null : stamp(todayIso(), 8, 0) }, configuration: { webhookReceiverReady: !bare, repositoryManagementReady: scenario !== "manual" } });
      case "/api/work-os/admin/integrations/github/repos": return ok({ connection: { id: "c-1", workspace: "example-org" }, organization: "example-org", repos: scenario === "manual" ? [] : repos, connectedRepos: connected, webhookUrl: "https://work-os.example.com/api/webhooks/github", configuration: { repositoryManagementReady: scenario !== "manual", webhookReceiverReady: true, orgWebhook: false, reason: scenario === "manual" ? "Automatic webhook setup is not available for this deployment. Add the webhook to each repository by hand." : null } });
      case "/api/work-os/admin/integrations/ghl/actors": return ok({ actors: ghlActors });
      case "/api/work-os/admin/integrations/ghl/users": return ok({ users: [{ id: "ghl-user-71", name: "Elif K.", email: "elif@example.com", phone: null }, { id: "ghl-user-72", name: "Hugo B.", email: null, phone: null }] });
      case "/api/work-os/admin/integrations/ghl/status": return ok({ mode: "pit_polling", state: "current", lastSyncedAt: new Date(Date.now() - 420_000).toISOString(), nextDueAt: null, coverage: [{ kind: "calls", state: "current" }, { kind: "messages", state: "current" }, { kind: "opportunities", state: "partial" }] });
      default: return null;
    }
  };

  const write = (method: string, url: URL, body: Row) => {
    if (scenario === "readonly") return refuse(503, "The record is not accepting changes right now.");
    const access = url.pathname.match(/^\/api\/work-os\/evidence\/screenshots\/([^/]+)\/access$/);
    if (access && method === "POST") {
      if (!String(body.reason ?? "").trim()) return refuse(400, "An access reason is required.");
      const id = decodeURIComponent(access[1]!);
      const row = evidence.find((entry) => entry.event?.screenshot?.[0]?.id === id);
      if (row?.event.screenshot[0].deleted_at) return refuse(410, "This frame has been deleted.");
      if (row?.event.correction_status !== "disputed" && !row?.event.metadata.needsReview) return refuse(403, "This frame is not eligible for administrator review.");
      return ok({ url: `data:image/svg+xml,${encodeURIComponent(FRAME)}` });
    }
    if (method === "PUT" && url.pathname === "/api/work-os/integrations/connections") {
      const account = body.accounts?.[0] ?? {};
      const list = body.provider === "github" ? githubActors : ghlActors;
      const actor = list.find((entry) => String(entry.id ?? entry.actorId) === account.external_account_id);
      if (!actor || !account.person_id) return refuse(400, "Choose an account and a person.");
      if (body.provider === "github") githubActors = githubActors.filter((entry) => entry !== actor);
      else ghlActors = ghlActors.filter((entry) => entry !== actor);
      accounts.push({ id: `m-${accounts.length}`, provider: String(body.provider), person_id: String(account.person_id), verified: true });
      return ok({ attributed: actor.events });
    }
    if (url.pathname === "/api/work-os/admin/integrations/github/repos") {
      const name = method === "DELETE" ? url.searchParams.get("repo") : body.repo;
      const at = connected.findIndex((repo) => repo.full_name === name);
      if (method === "DELETE" && at >= 0) connected.splice(at, 1);
      else if (method === "POST" && at < 0) connected.push({ full_name: String(name), hook_id: "102", created_at: todayIso() });
      else return refuse(409, "The repository list changed. Refresh and try again.");
      return ok({ connectedRepos: connected, adopted: name === "example-org/handbook" });
    }
    return refuse(404, "Not found.");
  };

  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request?.url ?? String(input), location.href);
    if (!/^\/api\/work-os\/(evidence|people|integrations\/connections|admin\/(activity-intervals|integrations))(\/|$)/.test(url.pathname)) return passthrough(input, init);
    const method = init?.method ?? request?.method ?? "GET";
    const frame = method === "GET" ? url.pathname.match(/^\/api\/work-os\/evidence\/screenshots\/([^/]+)\/preview$/) : null;
    const wait = scenario === "slow" ? 2_000 : 180;
    let answer: { status: number; body: unknown } | null = null;
    if (method === "GET" && !frame) {
      const load = reads.get(url.pathname) ?? 0;
      reads.set(url.pathname, load + 1);
      const main = !url.pathname.endsWith("/people");
      if (scenario === "loading" && main) return new Promise<Response>(() => undefined);
      answer = main && ((scenario === "error" && load < 2) || (scenario === "stale" && load > 0)) ? refuse(503, "The record did not answer.") : read(url);
    }
    await new Promise((resolve) => window.setTimeout(resolve, wait));
    if (init?.signal?.aborted) throw new DOMException("Aborted", "AbortError");
    if (frame) {
      // Only the viewer's own frame opens without a reason, as on the server.
      const own = frame[1] === "own-1";
      log.push({ method, path: url.pathname + url.search, status: own ? 200 : 403 });
      return own ? new Response(FRAME, { status: 200, headers: { "Content-Type": "image/svg+xml" } })
        : new Response(JSON.stringify({ error: "This frame is private." }), { status: 403, headers: { "Content-Type": "application/json" } });
    }
    const body = init?.body ? JSON.parse(String(init.body)) as Row : {};
    answer ??= method === "GET" ? refuse(404, "Not found.") : write(method, url, body);
    log.push({ method, path: url.pathname + url.search, status: answer.status, ...(method === "GET" ? {} : { body }) });
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "Content-Type": "application/json" } });
  };
  return () => {
    window.fetch = passthrough;
    setDebugSession(null);
  };
}
