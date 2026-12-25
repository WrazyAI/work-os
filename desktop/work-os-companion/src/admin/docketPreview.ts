import { adminTaskDates } from "@wrazy/work-os-shared/admin-task-model";
import { taskCapabilities } from "@wrazy/work-os-shared/task-permissions";
import { setDebugSession } from "../api";
import { PEOPLE, PREVIEW_ATTACHMENTS } from "./adminFixtures";
import { todayIso } from "./data";
import { shiftDay } from "./docketDates";

/** The scripted backend behind `?preview-admin&section=tasks`.
 *
 * The shipped page runs against it unchanged: the same requests, paging,
 * counts, writes and failures as the real API, held in memory and discarded on
 * reload. Development only; nothing here reaches an employee build's record. */

const SCENARIOS = {
  dense: "Several hundred tasks and recaps",
  sparse: "A small team",
  empty: "Nothing recorded",
  loading: "Reads that never answer",
  error: "The first read of each record fails, with its automatic retry",
  stale: "Every read after the first fails",
  readonly: "The server refuses every write",
} as const;
export type DocketScenario = keyof typeof SCENARIOS;

export function docketScenario(value: string | null): DocketScenario {
  return value !== null && Object.hasOwn(SCENARIOS, value) ? value as DocketScenario : "dense";
}

type Row = Record<string, any>;
interface PreviewRequest { method: string; path: string; status: number }
declare global { interface Window { __docketRequests?: PreviewRequest[]; __docketFail?: string } }

const PROJECTS = ["TASKS", "Client onboarding", "Website refresh", "Payroll", "Companion", "Local SEO", "Studio"].map((name, index) => ({ id: `proj-${index + 1}`, name }));

const TITLES = [
  "Confirm the onboarding checklist with the client", "Retry handling for failed billing webhooks", "Rewrite the pricing page headline",
  "Reconcile December contractor hours", "Record the handover walkthrough", "Audit broken links on the locations pages",
  "Ship the overnight sync for the companion", "Collect signed agreements", "Photograph the new studio wall",
  "Prepare the January client review, including the call notes, open invoices, renewal risks and the three decisions still waiting on their finance team",
  "Move archived reports to cold storage", "Draft replies for the support backlog", "Check image contrast on the case studies",
  "Schedule the quarterly access review", "Test the installer on a clean Windows profile", "Update the brand kit download",
];
const LABELS = [[], ["design"], ["client work", "urgent"], [], ["ops"], ["research"], []];

const HEADLINES = [
  ["Worked through the onboarding checklist", "Reviewed the client folder, renamed two agreements and drafted the welcome email."],
  ["Traced a failed webhook to an expired secret", "Read the delivery log, reproduced the failure locally and rotated the staging secret."],
  ["Laid out the pricing page in three widths", "Compared two headline treatments and exported the narrow layout for review."],
  ["Matched contractor hours against December invoices", "Eleven rows matched. Two need a second look because the dates disagree."],
  ["Answered the support backlog", "Replied to nine conversations and grouped the billing questions for finance."],
];

function buildTasks(today: string, count: number): Row[] {
  return Array.from({ length: count }, (_, index) => {
    const completed = index % 4 === 3;
    // Creation days run back over the past ten weeks, newest first, from
    // yesterday, so a task added here is always the newest.
    const created = shiftDay(today, -1 - Math.floor(index / Math.max(1, count / 70)));
    // Every sixth task has no recorded date, so its deadline is a default.
    const due = index % 6 === 5 ? null : shiftDay(today, ((index * 7) % 31) - 8);
    const people = index % 11 === 10 ? [] : index % 9 === 4 ? [PEOPLE[index % 8]!, PEOPLE[(index + 3) % 8]!, PEOPLE[(index + 5) % 8]!] : index % 5 === 2 ? [PEOPLE[index % 8]!, PEOPLE[(index + 1) % 8]!] : [PEOPLE[(index * 5) % 8]!];
    const round = Math.floor(index / TITLES.length);
    return {
      id: `task-${index + 1}`,
      title: `${TITLES[index % TITLES.length]}${round ? ` (${round + 1})` : ""}`,
      description: index % 3 === 0 ? "Keep the reply short and link the folder.\nWhat done looks like: everyone named here has confirmed." : null,
      completed,
      completed_at: completed ? `${shiftDay(today, -(index % 13))}T15:20:00.000Z` : null,
      workflow_status: index % 3 === 1 ? "in_progress" : "pending",
      due_date: due,
      priority: [null, "low", "medium", "high"][index % 4],
      labels: LABELS[index % LABELS.length],
      project: PROJECTS[index % PROJECTS.length],
      assignee_person_ids: people.map((person) => person.id),
      assigned_by_person_id: ["p-2", null, "p-5", null, null, null, null][index % 7],
      created_at: `${created}T09:${String(59 - (index % 60)).padStart(2, "0")}:00.000Z`,
      updated_at: `${created}T11:00:00.000Z`,
      completion_evidence: index % 8 === 0 ? PREVIEW_ATTACHMENTS : [],
      ...(index === 2 ? { expected_outcome: "A published headline the client has approved." } : {}),
      parent_task_id: null,
    };
  });
}

function buildSubtasks(today: string): Row[] {
  return [["task-1", 4], ["task-2", 2], ["task-7", 3]].flatMap(([parent, count]) => Array.from({ length: Number(count) }, (_, index) => ({
    id: `${parent}-sub-${index + 1}`,
    title: ["Send the draft for review", "Collect the missing signature", "File the final copy", "Tell the account lead"][index],
    description: null, completed: index === 0, completed_at: index === 0 ? `${today}T07:30:00.000Z` : null, workflow_status: "pending", due_date: shiftDay(today, index), priority: null, labels: [], project: PROJECTS[0],
    assignee_person_ids: ["p-1"], assigned_by_person_id: "p-2", created_at: `${shiftDay(today, -3)}T09:00:00.000Z`, updated_at: `${today}T08:00:00.000Z`,
    completion_evidence: [], parent_task_id: parent,
  })));
}

export const PREVIEW_RECAP_ID = "11111111-1111-4111-8111-111111111111";

function buildRecaps(today: string, count: number): Row[] {
  return Array.from({ length: count }, (_, index) => {
    const day = shiftDay(today, -Math.floor(index / 8));
    const hour = 16 - (index % 8);
    // The linked recap is the viewer's own, so its pictures open as they do live.
    const person = index === 1 ? { id: "p-admin", name: "Kwame Asante" } : PEOPLE[(index * 3) % 8]!;
    const [headline, detail] = HEADLINES[index % HEADLINES.length]!;
    const kind = index % 5;
    const at = (minute: number) => `${day}T${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}:00.000Z`;
    const clock = (value: number) => `${((value + 11) % 12) + 1}:00`;
    return {
      id: index === 1 ? PREVIEW_RECAP_ID : `recap-${index + 1}`,
      personId: person.id, personName: person.name,
      label: `${clock(hour)}–${clock(hour + 1)} ${hour + 1 >= 12 ? "PM" : "AM"}`,
      windowStart: at(0), windowEnd: `${day}T${String(hour + 1).padStart(2, "0")}:00:00.000Z`, localDate: day, timezone: "UTC",
      generationStatus: "ready", reviewStatus: kind < 2 ? "inferred" : kind === 3 ? "amended" : "confirmed", reviewSource: kind < 2 ? null : kind === 4 ? "payroll_auto" : "employee",
      payrollDate: kind === 4 ? day : null, headline, detail,
      activities: ["Opened the client folder and compared both agreements", "Drafted the welcome email", "Checked the calendar for a kickoff time"].slice(0, 1 + index % 3),
      workflow: ["Client folder", "Email", "Calendar"], uncertainties: index % 4 === 1 ? ["Whether the email was sent"] : [],
      employeeFeedback: kind === 3 ? "I also joined the client call for the last ten minutes." : null,
      recordedActivity: index % 3 === 1 ? [
        { eventId: `gh-${index}`, description: "Opened pull request “Rotate the staging webhook secret”", relation: "performed", url: "https://github.com/", source: "github" },
        { eventId: `ci-${index}`, description: "Checks passed on the pull request", relation: "triggered", url: null, source: "github" },
        { eventId: `ghl-${index}`, description: "Logged a call with the client", relation: "performed", url: null, source: "ghl" },
      ] : [],
      evidence: [5, 22, 41].map((minute, frame) => ({
        summaryId: `${index}-${frame}`, capturedAt: at(minute), visibleApp: ["Chrome", "Figma", "VS Code"][frame],
        frameSummary: ["The client folder with two agreements selected.", "A pricing layout at three widths.", "The webhook handler beside a delivery log."][frame],
        usedInModel: frame !== 2, retained: index < 200,
      })),
      evidenceCount: 3, evidenceExpired: index >= 200, coverage: { framesRecorded: 12, framesAnalyzed: 9 },
      generatedAt: `${day}T${String(hour + 1).padStart(2, "0")}:04:00.000Z`, reviewedAt: kind < 2 ? null : `${day}T${String(hour + 1).padStart(2, "0")}:20:00.000Z`, failureReason: null,
    };
  });
}

export function installDocketPreview(scenario: DocketScenario) {
  const passthrough = window.fetch;
  const log: PreviewRequest[] = window.__docketRequests = [];
  const today = todayIso();
  const size = scenario === "sparse" ? [2, 3] : scenario === "empty" ? [0, 0] : [360, 330];
  let tasks = [...buildTasks(today, size[0]!), ...(size[0]! > 10 ? buildSubtasks(today) : [])];
  const recaps = buildRecaps(today, size[1]!);
  const reads = new Map<string, number>();
  let created = 0;
  setDebugSession({ token: "preview-local", expiresAt: new Date(Date.now() + 86_400_000).toISOString(), organizationId: "org-preview", apiBase: location.origin });

  const due = (task: Row) => adminTaskDates(task).effectiveDueDate!;
  const overdue = (task: Row) => !task.completed && due(task) < today;
  const shown = (task: Row) => ({
    ...task,
    assignees: task.assignee_person_ids.map((id: string) => ({ personId: id, displayName: PEOPLE.find((person) => person.id === id)?.name ?? "Organization member" })),
    capabilities: taskCapabilities(task, { role: "admin", personId: "p-2" }, today),
  });
  const scoped = (params: URLSearchParams) => {
    const person = params.get("personId");
    const project = params.get("projectId");
    const query = (params.get("q") ?? "").toLowerCase();
    return tasks.filter((task) => (!person || task.assignee_person_ids.includes(person) || task.assigned_by_person_id === person)
      && (!project || task.project.id === project)
      && (!query || `${task.title}\n${task.project.name}`.toLowerCase().includes(query)));
  };
  const ok = (body: unknown) => ({ status: 200, body });
  const refuse = (status: number, error: string) => ({ status, body: { error } });

  const read = (url: URL) => {
    const params = url.searchParams;
    if (url.pathname === "/api/work-os/people") return ok({ people: PEOPLE.map((person) => ({ id: person.id, display_name: person.name, email: person.email, active: person.id !== "p-8" })), roleProfiles: [] });
    if (url.pathname === "/api/work-os/projects") return ok({ projects: PROJECTS });
    if (url.pathname === "/api/work-os/admin/tasks/calendar") {
      const days = new Map<string, Row>();
      for (const task of scoped(params)) {
        const date = due(task);
        if (date < params.get("from")! || date > params.get("to")!) continue;
        const day = days.get(date) ?? { date, open: 0, overdue: 0, completed: 0 };
        day[task.completed ? "completed" : "open"] += 1;
        if (overdue(task)) day.overdue += 1;
        days.set(date, day);
      }
      return ok({ from: params.get("from"), to: params.get("to"), days: [...days.values()] });
    }
    if (url.pathname === "/api/work-os/tasks") {
      const scope = scoped(params);
      const [completed, from, to] = [params.get("completed"), params.get("dueFrom"), params.get("dueTo")];
      const rows = scope.filter((task) => (!completed || String(task.completed) === completed)
        && (params.get("overdue") !== "true" || overdue(task))
        && (!from || due(task) >= from) && (!to || due(task) <= to));
      if (from || to) rows.sort((a, b) => due(a).localeCompare(due(b)) || b.created_at.localeCompare(a.created_at));
      const offset = Number(params.get("offset") ?? 0);
      const limit = Number(params.get("limit") ?? 50);
      const late = scope.filter(overdue);
      return ok({
        tasks: rows.slice(offset, offset + limit).map(shown),
        nextOffset: rows.length > offset + limit ? offset + limit : null,
        summary: {
          open: scope.filter((task) => !task.completed).length,
          overdue: late.length, overdueRecorded: late.filter((task) => task.due_date).length,
          completed: scope.filter((task) => task.completed).length,
          completedWeek: scope.filter((task) => task.completed && task.completed_at.slice(0, 10) > shiftDay(today, -7)).length,
        },
      });
    }
    if (url.pathname === "/api/work-os/admin/activity-intervals") {
      const id = params.get("intervalId");
      const rows = recaps.filter((recap) => (id ? recap.id === id
        : recap.localDate >= params.get("from")! && recap.localDate <= params.get("to")! && (!params.get("personId") || recap.personId === params.get("personId"))));
      const offset = Number(params.get("offset") ?? 0);
      return ok({ intervals: rows.slice(offset, offset + Number(params.get("limit") ?? 60)) });
    }
    const task = tasks.find((entry) => url.pathname === `/api/work-os/tasks/${encodeURIComponent(entry.id)}`);
    if (task) return ok({
      task: shown(task),
      subtasks: tasks.filter((entry) => entry.parent_task_id === task.id).map(shown),
      assignee_ghl: task.assignee_person_ids.slice(0, 2).map((id: string, index: number) => ({ personId: id, displayName: PEOPLE.find((person) => person.id === id)?.name, performed: 12 - index * 5, lastAt: null })),
    });
    return url.pathname.startsWith("/api/work-os/tasks/") ? refuse(404, "This task no longer exists.") : null;
  };

  const write = (method: string, url: URL, body: Row) => {
    if (scenario === "readonly" || window.__docketFail) return refuse(503, window.__docketFail || "The record is not accepting changes right now.");
    if (method === "POST" && url.pathname === "/api/work-os/tasks") {
      const now = new Date().toISOString();
      const task = {
        id: `new-${++created}`, title: body.name, description: body.description ?? null, completed: false, completed_at: null, workflow_status: "pending",
        due_date: body.due_date ?? null, priority: body.priority ?? null, labels: body.labels ?? [], project: PROJECTS.find((project) => project.id === body.project_id) ?? PROJECTS[0],
        assignee_person_ids: body.assignee_person_ids ?? [], assigned_by_person_id: "p-2", created_at: now, updated_at: now, completion_evidence: [], parent_task_id: null,
      };
      tasks = [task, ...tasks];
      return ok({ task: shown(task) });
    }
    const [, , , , id, action] = url.pathname.split("/");
    const task = tasks.find((entry) => entry.id === decodeURIComponent(id ?? ""));
    if (!task) return refuse(404, "This task no longer exists.");
    task.updated_at = new Date().toISOString();
    if (method === "DELETE") {
      tasks = tasks.filter((entry) => entry !== task && entry.parent_task_id !== task.id);
      return ok({ task: shown(task) });
    }
    if (action === "complete") {
      if (body.completed && (task.expected_outcome || task.definition_of_done) && !task.completion_evidence.length) {
        return refuse(409, "This task records an expected outcome. Attach completion evidence in the Windows Companion before marking it complete.");
      }
      for (const entry of body.completed ? tasks.filter((other) => other === task || other.parent_task_id === task.id) : [task]) {
        entry.completed = body.completed;
        entry.completed_at = body.completed ? task.updated_at : null;
      }
      return ok({ task: shown(task) });
    }
    if (body.workflow_status && taskCapabilities({ ...task, due_date: due(task) }, { role: "admin", personId: "p-2" }, today).statusLocked) return refuse(409, "Update the due date before changing the status.");
    const { name, ...patch } = body;
    Object.assign(task, patch, name ? { title: name } : {});
    return ok({ task: shown(task) });
  };

  window.fetch = async (input, init) => {
    const request = input instanceof Request ? input : null;
    const url = new URL(request?.url ?? String(input), location.href);
    const owned = /^\/api\/work-os\/(tasks|projects|people|admin\/tasks|admin\/activity-intervals)(\/|$)/.test(url.pathname);
    const frame = /^\/api\/work-os\/evidence\/screenshots\/(\d+)-\d+\/preview$/.exec(url.pathname);
    if (frame) {
      // Recaps asks only for the viewer's own pictures; refuse any other so a slip shows.
      const own = recaps[Number(frame[1])]?.personId === "p-admin";
      log.push({ method: "GET", path: url.pathname + url.search, status: own ? 200 : 403 });
      return own ? new Response('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 640 360"><rect width="640" height="360" fill="#e6e8f7"/><rect x="28" y="28" width="180" height="304" rx="10" fill="#324ce0"/><rect x="230" y="28" width="382" height="120" rx="10" fill="#fff"/><rect x="230" y="168" width="382" height="164" rx="10" fill="#d4fc69"/></svg>', { headers: { "Content-Type": "image/svg+xml" } })
        : new Response(JSON.stringify({ error: "This picture is private." }), { status: 403, headers: { "Content-Type": "application/json" } });
    }
    if (!owned) return passthrough(input, init);
    const method = init?.method ?? request?.method ?? "GET";
    const support = /\/(people|projects)$/.test(url.pathname);
    let answer: { status: number; body: unknown } | null = null;
    if (method === "GET") {
      const load = reads.get(url.pathname) ?? 0;
      reads.set(url.pathname, load + 1);
      if (scenario === "loading" && !support) return new Promise<Response>(() => undefined);
      answer = !support && ((scenario === "error" && load < 2) || (scenario === "stale" && load > 0))
        ? refuse(503, "The record did not answer.")
        : read(url);
    }
    await new Promise((resolve) => window.setTimeout(resolve, 180));
    answer ??= method === "GET" ? refuse(404, "Not found.") : write(method, url, init?.body ? JSON.parse(String(init.body)) as Row : {});
    log.push({ method, path: url.pathname + url.search, status: answer.status });
    return new Response(JSON.stringify(answer.body), { status: answer.status, headers: { "Content-Type": "application/json" } });
  };
  return () => {
    window.fetch = passthrough;
    setDebugSession(null);
  };
}
