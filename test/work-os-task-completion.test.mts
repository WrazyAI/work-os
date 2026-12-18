import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import vm from "node:vm";
import ts from "typescript";

import { applyTaskCompletion, taskCompletionFailureMessage } from "../src/lib/work-os-task-completion";
import { taskCapabilities, type TaskActor } from "../src/lib/work-os-task-permissions";

type Node = { id: string; title: string };

const node = (id: string): Node => ({ id, title: `Task ${id}` });

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

/** Run a real function body against stubbed dependencies, the way the task
 * path guards do: the production source runs, the database and the provider
 * do not. */
function loadFunction(file: string, name: string, end: string, context: Record<string, unknown>) {
  const source = read(file);
  const start = source.indexOf(`export async function ${name}(`);
  assert.ok(start >= 0, `${name} not found in ${file}`);
  const stop = end ? source.indexOf(end, start) : source.length;
  assert.ok(stop > start, `end marker for ${name} not found in ${file}`);
  const body = source.slice(start, stop).replace("export async function", "async function");
  const js = ts.transpileModule(`${body}\nglobalThis.subject = ${name};`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  vm.runInNewContext(js, context);
  return (context as { subject: (...args: any[]) => Promise<any> }).subject;
}

/**
 * Completing a task also completes the open subtasks beneath it: a finished
 * task never shows open work underneath it. These cover the ordering (children
 * before their parent), the failure contract (a subtask that cannot close
 * leaves the parent open), and the reopen contract (reopening a task never
 * reopens its subtasks).
 */

test("completing a task closes its open subtasks before the parent closes", async () => {
  const parent = node("parent");
  const children: Record<string, Node[]> = { parent: [node("a"), node("b")], a: [node("a1")] };
  const order: string[] = [];

  const outcome = await applyTaskCompletion({
    task: parent,
    completed: true,
    openChildren: async (task) => children[task.id] ?? [],
    complete: async (task) => { order.push(task.id); },
  });

  assert.deepEqual(order, ["a1", "a", "b", "parent"]);
  assert.deepEqual(outcome.completed.map((task) => task.id), ["a1", "a", "b", "parent"]);
  assert.deepEqual(outcome.failures, []);
});

test("a subtask that cannot close leaves the parent open and names the failure", async () => {
  const parent = node("parent");
  const children: Record<string, Node[]> = { parent: [node("a"), node("b")] };
  const order: string[] = [];

  const outcome = await applyTaskCompletion({
    task: parent,
    completed: true,
    openChildren: async (task) => children[task.id] ?? [],
    complete: async (task) => {
      if (task.id === "b") throw new Error("the provider refused");
      order.push(task.id);
    },
  });

  // The parent never closes behind an open subtask.
  assert.deepEqual(order, ["a"]);
  assert.deepEqual(outcome.completed.map((task) => task.id), ["a"]);
  assert.equal(outcome.failures.length, 1);
  assert.equal(outcome.failures[0]?.task.id, "b");
  assert.match(outcome.failures[0]?.message ?? "", /the provider refused/);
});

test("a failing subtask does not stop the other subtasks from closing", async () => {
  const parent = node("parent");
  const children: Record<string, Node[]> = { parent: [node("a"), node("b"), node("c")] };
  const order: string[] = [];

  const outcome = await applyTaskCompletion({
    task: parent,
    completed: true,
    openChildren: async (task) => children[task.id] ?? [],
    complete: async (task) => {
      if (task.id === "a") throw new Error("nope");
      order.push(task.id);
    },
  });

  assert.deepEqual(order, ["b", "c"]);
  assert.deepEqual(outcome.failures.map((failure) => failure.task.id), ["a"]);
});

test("reopening a task never reopens or touches its subtasks", async () => {
  const parent = node("parent");
  const reopened: string[] = [];
  let askedForChildren = false;

  const outcome = await applyTaskCompletion({
    task: parent,
    completed: false,
    openChildren: async () => { askedForChildren = true; return [node("a")]; },
    complete: async () => { throw new Error("a reopen must not close anything"); },
    reopen: async (task) => { reopened.push(task.id); },
  });

  assert.deepEqual(reopened, ["parent"]);
  assert.equal(askedForChildren, false);
  assert.deepEqual(outcome.completed, []);
  assert.deepEqual(outcome.failures, []);
});

test("a failure of the task itself reports the reason without a task above it", async () => {
  const root = node("root");
  const children: Record<string, Node[]> = { root: [node("child")] };
  const outcome = await applyTaskCompletion({
    task: root,
    completed: true,
    openChildren: async (task) => children[task.id] ?? [],
    complete: async (task) => {
      if (task.id === "root") throw new Error("the provider refused the task");
    },
  });

  const message = taskCompletionFailureMessage(outcome.failures, "root");
  assert.equal(message, "the provider refused the task");
  assert.doesNotMatch(message, /above it stayed open/);
});

test("a subtask failure still names the subtask and the task above it", () => {
  const message = taskCompletionFailureMessage(
    [{ task: { id: "child", title: "Trim the header" }, message: "the provider refused" }],
    "root",
  );
  assert.equal(message, "“Trim the header” could not be completed, so the task above it stayed open: the provider refused");
});

test("a failure of the task itself never hides a failing subtask", async () => {
  const root = node("root");
  const children: Record<string, Node[]> = { root: [node("child")] };
  const outcome = await applyTaskCompletion({
    task: root,
    completed: true,
    openChildren: async (task) => children[task.id] ?? [],
    complete: async (task) => { throw new Error(`${task.id} refused`); },
  });

  const message = taskCompletionFailureMessage(outcome.failures, "root");
  assert.match(message, /“Task child” could not be completed, so the task above it stayed open: child refused/);
});

test("a parent link that loops back never closes the same task twice", async () => {
  const parent = node("parent");
  const child = node("child");
  const children: Record<string, Node[]> = { parent: [child], child: [parent] };
  const order: string[] = [];

  const outcome = await applyTaskCompletion({
    task: parent,
    completed: true,
    openChildren: async (task) => children[task.id] ?? [],
    complete: async (task) => { order.push(task.id); },
  });

  assert.deepEqual(order, ["child", "parent"]);
  assert.deepEqual(outcome.failures, []);
});

test("recording a task day event attributes explicit people and local days per person", async () => {
  const writes: Array<Record<string, unknown>> = [];
  let memoryWrites = 0;
  const onboarding: Record<string, Record<string, unknown> | null> = {
    "assignee-1": { timezone: "America/New_York" },
    "employee-1": { timezone: "America/New_York" },
    "utc-person": {},
  };
  let currentPerson: string | null = null;
  const db = () => ({
    from: (table: string) => {
      if (table === "work_employee_onboarding") {
        const query = {
          select: () => query,
          eq: (column: string, value: unknown) => {
            if (column === "person_id") currentPerson = String(value);
            return query;
          },
          maybeSingle: async () => ({ data: currentPerson ? onboarding[currentPerson] ?? null : null, error: null }),
        };
        return query;
      }
      if (table === "work_task_day_events") {
        return {
          upsert: async (payload: Record<string, unknown>) => {
            writes.push(payload);
            return { error: null };
          },
        };
      }
      throw new Error(`unexpected table ${table}`);
    },
  });
  const source = read("src/lib/work-os-daily-workspace.ts");
  const start = source.indexOf("async function taskEventTimezone");
  const stop = source.indexOf("const db = () => createAdminClient();", start);
  assert.ok(start >= 0 && stop > start, "recordTaskDayEvent source found");
  const body = source.slice(start, stop).replace("export async function recordTaskDayEvent", "async function recordTaskDayEvent");
  const js = ts.transpileModule(`${body}\nglobalThis.subject = recordTaskDayEvent;`, {
    compilerOptions: { target: ts.ScriptTarget.ES2022 },
  }).outputText;
  const context: Record<string, unknown> = {
    db,
    localDateForTimezone: (at: Date, timezone: string) => timezone === "America/New_York"
      ? new Date(at.getTime() - 5 * 60 * 60 * 1000).toISOString().slice(0, 10)
      : at.toISOString().slice(0, 10),
    recordWorkMemory: async () => { memoryWrites += 1; },
  };
  vm.runInNewContext(js, context);
  const subject = context.subject as (...args: unknown[]) => Promise<void>;
  const task = {
    id: "task-1",
    organization_id: "org-1",
    provider: "nifty",
    provider_task_id: "nifty-1",
    title: "Close the ledger",
    completed: true,
    status: "completed",
    due_date: "2026-12-17",
  };
  const access = { organizationId: "org-1", personId: "admin-1" };

  await subject(access, task, "completed", {
    idempotencyKey: "nifty:completed:nifty-1:2026-12-18T02:30:00.000Z",
    exactAt: "2026-12-18T02:30:00.000Z",
    provenance: "admin_explicit",
    personId: "assignee-1",
    metadata: { completedBy: "admin" },
  });
  await subject(access, task, "completed", {
    idempotencyKey: "nifty:completed:nifty-1:2026-12-18T23:30:00.000Z",
    exactAt: "2026-12-18T23:30:00.000Z",
    provenance: "admin_explicit",
    personId: null,
  });
  await subject({ organizationId: "org-1", personId: "employee-1" }, task, "reopened", {
    idempotencyKey: "nifty:reopened:nifty-1:2026-12-18T02:30:00.000Z",
    exactAt: "2026-12-18T02:30:00.000Z",
    provenance: "employee_explicit",
  });

  assert.deepEqual(writes.map((row) => ({
    person: row.person_id ?? null,
    localDate: row.local_date,
    eventType: row.event_type,
    provenance: row.provenance,
  })), [
    { person: "assignee-1", localDate: "2026-12-17", eventType: "completed", provenance: "admin_explicit" },
    { person: null, localDate: "2026-12-18", eventType: "completed", provenance: "admin_explicit" },
    { person: "employee-1", localDate: "2026-12-17", eventType: "reopened", provenance: "employee_explicit" },
  ]);
  assert.equal(memoryWrites, 1, "only an employee explicit event records employee memory");
});

/* ------------------------------------------------------------------ */
/* The surfaces that mark a task done inherit the rule                 */
/* ------------------------------------------------------------------ */

const root = { id: "root-local", organization_id: "org", provider_task_id: "provider-root", title: "AnyDesk testing session with Lisa", provider: "nifty", completed: false, assignee_person_ids: ["person"] };
const child = { id: "child-local", organization_id: "org", provider_task_id: "provider-child", title: "Lisa is asked about availability", provider: "nifty", completed: false, assignee_person_ids: ["person"] };

class WorkOsForbiddenError extends Error {}
class WorkOsNotFoundError extends Error {}
const permissionContext = {
  taskCapabilities,
  taskActor: ({ role, personId }: TaskActor): TaskActor => ({ role, personId }),
  employeeTaskToday: async () => "2026-10-27",
  WorkOsForbiddenError,
  WorkOsNotFoundError,
  organizationOwnerId: async (organizationId: string) => {
    assert.equal(organizationId, "org");
    return "owner";
  },
};

const employeeContext = (overrides: Record<string, unknown> = {}) => ({
  ...permissionContext,
  employeeTaskContext: async () => ({ ownerId: "owner", task: root }),
  taskRequiresCompletionEvidence: () => false,
  completionEvidence: async () => null,
  WorkOsConflictError: class extends Error {},
  applyTaskCompletion,
  taskCompletionFailureMessage,
  completionRow: (value: Record<string, unknown>) => ({
    ...value,
    id: String(value.id ?? ""),
    title: String(value.title ?? "Untitled task"),
  }),
  openSubtaskRows: async () => [child],
  completeTask: async () => ({ ...root, completed_at: "2026-10-22T10:00:00Z" }),
  recordTaskDayEvent: async () => undefined,
  syncPlanItemCompletion: async () => undefined,
  audit: async () => undefined,
  text: (value: unknown) => (typeof value === "string" ? value.trim() : ""),
  ...overrides,
});

test("employee completion retries reconcile downstream state without widening access", async () => {
  let writes = 0;
  let reconciled = 0;
  const completedTask = { ...root, completed: true };
  const subject = loadFunction("src/lib/work-os-employee-tasks.ts", "setWorkOsEmployeeTaskCompletion", "export async function listWorkOsEmployeeTaskSelection", employeeContext({
    employeeTaskContext: async () => ({ ownerId: "owner", task: completedTask }),
    completeTask: async () => { writes++; return completedTask; },
    syncPlanItemCompletion: async () => { reconciled++; },
  }));
  const result = await subject({ organizationId: "org", personId: "person", role: "employee" }, "provider-root", true);
  assert.equal(result.task.completed, true);
  assert.ok(writes > 0);
  assert.ok(reconciled > 0);
  await assert.rejects(() => subject({ organizationId: "org", personId: "other", role: "employee" }, "provider-root", true));
});

test("the employee completion path closes the open subtasks before the task", async () => {
  const closed: string[] = [];
  const subject = loadFunction("src/lib/work-os-employee-tasks.ts", "setWorkOsEmployeeTaskCompletion", "export async function listWorkOsEmployeeTaskSelection", employeeContext({
    completeTask: async (_ownerId: string, id: string, completed: boolean) => {
      closed.push(`${id}:${completed}`);
      return { ...root, completed_at: "2026-10-22T10:00:00Z" };
    },
  }));

  const result = await subject({ organizationId: "org", personId: "person", role: "employee" }, "provider-root", true);

  assert.deepEqual(closed, ["provider-child:true", "provider-root:true"]);
  assert.equal(result.task.completed_at, "2026-10-22T10:00:00Z");
});

test("the employee completion path leaves the task open when a subtask cannot close", async () => {
  const closed: string[] = [];
  const subject = loadFunction("src/lib/work-os-employee-tasks.ts", "setWorkOsEmployeeTaskCompletion", "export async function listWorkOsEmployeeTaskSelection", employeeContext({
    completeTask: async (_ownerId: string, id: string, completed: boolean) => {
      if (id === "provider-child") throw new Error("the provider refused");
      closed.push(id);
      return { ...root, completed_at: "2026-10-22T10:00:00Z" };
    },
  }));

  await assert.rejects(
    () => subject({ organizationId: "org", personId: "person", role: "employee" }, "provider-root", true),
    /Lisa is asked about availability/,
  );
  // The task itself never closed behind an open subtask.
  assert.deepEqual(closed, []);
});

test("reopening a task through the employee path leaves its subtasks alone", async () => {
  const closed: string[] = [];
  const askedForChildren: string[] = [];
  const subject = loadFunction("src/lib/work-os-employee-tasks.ts", "setWorkOsEmployeeTaskCompletion", "export async function listWorkOsEmployeeTaskSelection", employeeContext({
    employeeTaskContext: async () => ({ ownerId: "owner", task: { ...root, completed: true } }),
    openSubtaskRows: async () => { askedForChildren.push("asked"); return [child]; },
    completeTask: async (_ownerId: string, id: string, completed: boolean) => {
      closed.push(`${id}:${completed}`);
      return { ...root };
    },
  }));

  await subject({ organizationId: "org", personId: "person", role: "employee" }, "provider-root", false);

  assert.deepEqual(closed, ["provider-root:false"]);
  assert.deepEqual(askedForChildren, []);
});

test("the administration completion path closes the open subtasks before the task and records day events", async () => {
  const closed: string[] = [];
  const audited: string[] = [];
  const dayEvents: Array<{ id: unknown; type: string; options: Record<string, unknown> }> = [];
  const subject = loadFunction("src/lib/work-os-employee-tasks.ts", "completeWorkOsTask", "", {
    ...permissionContext,
    getTaskByLocalOrProviderId: async () => root,
    taskRequiresCompletionEvidence: () => false,
    completionEvidence: async () => null,
    WorkOsConflictError: class extends Error {},
    applyTaskCompletion,
    taskCompletionFailureMessage,
    completionRow: (value: Record<string, unknown>) => ({
      ...value,
      id: String(value.id ?? ""),
      title: String(value.title ?? "Untitled task"),
    }),
    openSubtaskRows: async () => [child],
    completeTask: async (_ownerId: string, id: string, completed: boolean) => {
      closed.push(`${id}:${completed}`);
      return { ...(id === "provider-child" ? child : root), completed_at: "2026-10-22T10:00:00Z" };
    },
    recordTaskDayEvent: async (_access: unknown, taskValue: Record<string, unknown>, type: string, options: Record<string, unknown>) => {
      dayEvents.push({ id: taskValue.id, type, options });
    },
    syncPlanItemCompletion: async () => undefined,
    audit: async (_access: unknown, action: string, type: string, id: string) => { audited.push(`${action}:${type}:${id}`); },
    text: (value: unknown) => (typeof value === "string" ? value.trim() : ""),
  });

  await subject({ organizationId: "org", personId: null, role: "admin" }, "provider-root");

  assert.deepEqual(closed, ["provider-child:true", "provider-root:true"]);
  assert.deepEqual(audited, ["task.completed:nifty_task:provider-child", "task.completed:nifty_task:provider-root"]);
  assert.deepEqual(dayEvents.map((event) => ({
    id: event.id,
    type: event.type,
    provenance: event.options.provenance,
    personId: event.options.personId,
    exactAt: event.options.exactAt,
    adminPersonId: (event.options.metadata as Record<string, unknown>).adminPersonId,
  })), [
    { id: "child-local", type: "completed", provenance: "admin_explicit", personId: "person", exactAt: "2026-10-22T10:00:00Z", adminPersonId: null },
    { id: "root-local", type: "completed", provenance: "admin_explicit", personId: "person", exactAt: "2026-10-22T10:00:00Z", adminPersonId: null },
  ]);
});

test("administration completion attributes an unassigned task to the acting admin", async () => {
  const unassigned = { ...root, assignee_person_ids: [] };
  const dayEvents: Array<Record<string, unknown>> = [];
  const subject = loadFunction("src/lib/work-os-employee-tasks.ts", "completeWorkOsTask", "", {
    ...permissionContext,
    getTaskByLocalOrProviderId: async () => unassigned,
    taskRequiresCompletionEvidence: () => false,
    completionEvidence: async () => null,
    WorkOsConflictError: class extends Error {},
    applyTaskCompletion,
    taskCompletionFailureMessage,
    completionRow: (value: Record<string, unknown>) => ({ ...value, id: String(value.id ?? ""), title: String(value.title ?? "Untitled task") }),
    openSubtaskRows: async () => [],
    completeTask: async () => ({ ...unassigned, completed: true, completed_at: "2026-10-22T10:00:00Z" }),
    recordTaskDayEvent: async (_access: unknown, _taskValue: Record<string, unknown>, type: string, options: Record<string, unknown>) => {
      dayEvents.push({ type, ...options });
    },
    syncPlanItemCompletion: async () => undefined,
    audit: async () => undefined,
    text: (value: unknown) => (typeof value === "string" ? value.trim() : ""),
  });

  await subject({ organizationId: "org", personId: "admin-person", role: "admin" }, "provider-root");

  assert.equal(dayEvents.length, 1);
  assert.equal(dayEvents[0]?.personId, "admin-person");
  assert.equal(dayEvents[0]?.provenance, "admin_explicit");
  const metadata = dayEvents[0]?.metadata as Record<string, unknown> | undefined;
  assert.equal(metadata?.completedBy, "admin");
  assert.equal(metadata?.adminPersonId, "admin-person");
});

test("administration reopen audits the changed local task and records a reopen event", async () => {
  const audited: string[] = [];
  const dayEvents: Array<Record<string, unknown>> = [];
  const subject = loadFunction("src/lib/work-os-employee-tasks.ts", "completeWorkOsTask", "", employeeContext({
    getTaskByLocalOrProviderId: async () => ({ ...root, provider: "local", completed: true }),
    completeTask: async () => ({ ...root, provider: "local", completed: false, provider_updated_at: "2026-10-23T09:00:00Z" }),
    recordTaskDayEvent: async (_access: unknown, taskValue: Record<string, unknown>, type: string, options: Record<string, unknown>) => {
      dayEvents.push({ id: taskValue.id, type, ...options });
    },
    syncPlanItemCompletion: async () => undefined,
    audit: async (_access: unknown, action: string, type: string, id: string) => { audited.push(`${action}:${type}:${id}`); },
  }));
  await subject({ organizationId: "org", personId: null, role: "admin" }, "provider-root", false);
  assert.deepEqual(audited, ["task.reopened:work_os_task:provider-root"]);
  assert.equal(dayEvents.length, 1);
  assert.equal(dayEvents[0]?.type, "reopened");
  assert.equal(dayEvents[0]?.provenance, "admin_explicit");
  assert.equal(dayEvents[0]?.personId, "person");
  assert.equal(dayEvents[0]?.exactAt, "2026-10-23T09:00:00Z");
});

for (const name of ["setWorkOsEmployeeTaskCompletion", "completeWorkOsTask"]) {
  test(`${name} refuses an unauthorized completion before any cascade or write`, async () => {
    const calls: string[] = [];
    const subject = loadFunction("src/lib/work-os-employee-tasks.ts", name, name === "completeWorkOsTask" ? "" : "export async function listWorkOsEmployeeTaskSelection", employeeContext({
      getTaskByLocalOrProviderId: async () => root,
      openSubtaskRows: async () => { calls.push("children"); return [child]; },
      completeTask: async () => { calls.push("complete"); return root; },
      syncPlanItemCompletion: async () => { calls.push("plan"); },
      recordTaskDayEvent: async () => { calls.push("event"); },
      audit: async () => { calls.push("audit"); },
    }));
    await assert.rejects(() => subject({ organizationId: "org", personId: "outsider", role: "employee" }, "provider-root", true), WorkOsForbiddenError);
    assert.deepEqual(calls, []);
  });
}

test("administration completion refuses another organization before any cascade or write", async () => {
  const calls: string[] = [];
  const subject = loadFunction("src/lib/work-os-employee-tasks.ts", "completeWorkOsTask", "", employeeContext({
    getTaskByLocalOrProviderId: async () => ({ ...root, organization_id: "other-org" }),
    openSubtaskRows: async () => { calls.push("children"); return [child]; },
    completeTask: async () => { calls.push("complete"); return root; },
    syncPlanItemCompletion: async () => { calls.push("plan"); },
  }));
  await assert.rejects(() => subject({ organizationId: "org", personId: null, role: "admin" }, "provider-root", true), WorkOsNotFoundError);
  assert.deepEqual(calls, []);
});
