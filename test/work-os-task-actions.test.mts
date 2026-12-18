import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import ts from "typescript";
import { scopedAssignableTaskPeople } from "../src/lib/work-os-task-assignees";
import { isCalendarDate, isWorkflowStatus, taskCapabilities } from "../src/lib/work-os-task-permissions";

const employee = readFileSync("src/lib/work-os-employee-tasks.ts", "utf8");
const local = readFileSync("src/lib/work-os-local-tasks.ts", "utf8");
const route = readFileSync("src/app/api/work-os/me/tasks/[taskId]/route.ts", "utf8");
const api = readFileSync("src/lib/work-os-api.ts", "utf8");
// Execute the real decorator without importing its shift/database dependencies.
const capabilitiesSource = readFileSync("src/lib/work-os-task-capabilities.ts", "utf8");
const capabilitiesAst = ts.createSourceFile("capabilities.ts", capabilitiesSource, ts.ScriptTarget.Latest, true);
const decorator = capabilitiesAst.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "withTaskCapabilities");
assert.ok(decorator);
const decoratorExports: Record<string, any> = {};
new Function("exports", "taskCapabilities", ts.transpileModule(decorator.getText(capabilitiesAst), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText)(decoratorExports, taskCapabilities);
const withTaskCapabilities = decoratorExports.withTaskCapabilities;
const employeeToday = async () => "2026-10-27";
function functionSource(name: string) {
  const start = employee.indexOf(`export async function ${name}(`);
  assert.notEqual(start, -1, `${name} must exist`);
  return employee.slice(start, employee.indexOf("\nexport ", start + 1) === -1 ? undefined : employee.indexOf("\nexport ", start + 1));
}

test("assignment scope keeps all, self, or none without widening access", () => {
  const people = ["employee", "manager", "teammate", "admin"].map((id) => ({ id }));
  assert.deepEqual(scopedAssignableTaskPeople(people, null), people);
  assert.deepEqual(scopedAssignableTaskPeople(people, ["employee"]), [{ id: "employee" }]);
  assert.deepEqual(scopedAssignableTaskPeople(people, []), []);
});

for (const [name, capability, write] of [
  ["updateWorkOsEmployeeTask", "canEdit", "await updateTask("],
  ["updateWorkOsAgentTask", "canEdit", "await moveWorkOsEmployeeSubtask("],
  ["updateWorkOsEmployeeTaskStatus", "canChangeStatus", "await updateTask("],
  ["setWorkOsEmployeeTaskCompletion", "canComplete", "await applyTaskCompletion("],
  ["completeWorkOsTask", "canComplete", "await applyTaskCompletion("],
  ["archiveWorkOsEmployeeTask", "canArchive", "await archiveTask("],
  ["deleteWorkOsEmployeeTask", "canDelete", "await deleteTask("],
  ["moveWorkOsEmployeeSubtask", "canMove", "await moveTaskToParent("],
]) {
  test(`${name} refuses unauthorized actions before writing`, () => {
    const source = functionSource(name);
    assert.match(source, /taskCapabilities\((?:task,|\{ \.\.\.task, completed: !completed \},)/);
    assert.match(source, new RegExp(`\\.${capability}`));
    assert.match(source, /throw new WorkOsForbiddenError/);
    assert.ok(source.indexOf("throw new WorkOsForbiddenError") < source.indexOf(write));
  });
}

test("status uses workflow validation and overdue/completed conflicts", () => {
  const source = functionSource("updateWorkOsEmployeeTaskStatus");
  assert.match(source, /isWorkflowStatus\(status\)/);
  assert.match(source, /due_date_passed/);
  assert.match(source, /task_completed/);
  assert.match(source, /workflow_status: status/);
  assert.match(source, /task.status_changed/);
});
test("creation records assigner and pending status", () => {
  assert.match(local, /assigned_by_person_id: input.assignedByPersonId \?\? access.personId \?\? null/);
  assert.match(local, /workflow_status: "pending"/);
  assert.match(functionSource("createWorkOsEmployeeTask"), /assignedByPersonId: access.personId/);
});
test("creation options use the canonical access scope", () => {
  const source = functionSource("getWorkOsTaskCreationOptions");
  assert.match(source, /accessibleWorkOsPersonIds\(access\)/);
  assert.match(source, /scopedAssignableTaskPeople\(people, allowed\)/);
});
test("status route rejects malformed or mixed patches", () => {
  assert.match(route, /updateWorkOsEmployeeTaskStatus\(auth.access, taskId, body.workflow_status\)/);
  assert.match(route, /isWorkflowStatus\(body.workflow_status\)/);
  assert.match(route, /Object.keys\(body\)/);
  assert.match(route, /status: 400/);
});
test("forbidden errors are mapped to 403", () => {
  assert.match(api, /export class WorkOsForbiddenError extends Error/);
  assert.match(api, /err instanceof WorkOsForbiddenError[\s\S]*?status: 403/);
});

// Execute the actual declarations with the database/provider boundaries replaced;
// pure capabilities and validation stay real. No production test hooks are needed.
const ast = ts.createSourceFile("employee.ts", employee, ts.ScriptTarget.Latest, true);
function declaration(name: string) {
  const node = ast.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === name);
  assert.ok(node, `${name} exists`);
  return node.getText(ast);
}
class Forbidden extends Error {}
class NotFound extends Error {}
class Validation extends Error {}
class Conflict extends Error {
  constructor(message: string, readonly reason?: string) { super(message); }
}
const access = { role: "employee", personId: "employee", organizationId: "org", ctx: { user: { id: "user" } } };
const row = { id: "task", organization_id: "org", title: "Original", provider: "local", completed: false, assigned_by_person_id: "manager", assignee_person_ids: ["employee"], due_date: "2026-10-28" };
function harness(name: string, task: Record<string, unknown> = row, optionsPeople = ["employee"], overrides: Record<string, unknown> = {}) {
  const writes: Array<Record<string, unknown>> = [];
  const events: string[] = [];
  const blockerWrites: Array<Record<string, unknown>> = [];
  const dependencies = {
    taskCapabilities, isWorkflowStatus, isCalendarDate,
    // The blocker branch is the only agent path that touches the database
    // directly; every other test keeps it unused.
    db: () => ({
      from: (table: string) => {
        const query: any = {
          select: () => query,
          eq: () => query,
          insert: (values: Record<string, unknown>) => { blockerWrites.push({ table, values }); return query; },
          update: (values: Record<string, unknown>) => { blockerWrites.push({ table, values }); return query; },
          single: async () => ({ data: { id: "blocker" }, error: null }),
          maybeSingle: async () => ({ data: null, error: null }),
          then: (resolve: (value: unknown) => void) => resolve({ data: null, error: null }),
        };
        return query;
      },
    }),
    taskActor: (actor: any) => ({ role: actor.role, personId: actor.personId }),
    employeeTaskToday: async () => "2026-10-27",
    employeeTaskContext: async (_access: unknown, id: string) => {
      if (id === "missing") throw new NotFound();
      return { ownerId: "owner", task: id === "parent" ? { ...row, id, assigned_by_person_id: "employee" } : task };
    },
    organizationOwnerId: async () => "owner",
    getTaskByLocalOrProviderId: async () => task,
    getWorkOsTaskCreationOptions: async () => ({ people: optionsPeople.map((id) => ({ id })) }),
    updateTask: async (_owner: string, _id: string, patch: Record<string, unknown>) => { writes.push(patch); return { ...task, ...patch }; },
    audit: async (_access: unknown, event: string) => { events.push(event); },
    text: (value: unknown) => typeof value === "string" ? value.trim() || null : null,
    WorkOsForbiddenError: Forbidden, WorkOsNotFoundError: NotFound, WorkOsValidationError: Validation, WorkOsConflictError: Conflict,
    taskRequiresCompletionEvidence: () => false,
    completionRow: (task: Record<string, unknown>) => task,
    recordTaskDayEvent: async () => undefined,
    // Any lifecycle I/O here means a refusal arrived too late.
    applyTaskCompletion: async () => { writes.push({ completion: true }); return { failures: [] }; },
    archiveTask: async () => { writes.push({ archive: true }); return task; },
    deleteTask: async () => { writes.push({ delete: true }); return task; },
    moveTaskToParent: async () => { writes.push({ move: true }); return task; },
    moveWorkOsEmployeeSubtask: async () => { writes.push({ move: true }); return task; },
    effortMinutesPatch: (value: unknown) => value,
    ...overrides,
  };
  const agentValidation = name === "updateWorkOsAgentTask" ? `${employee.match(/const AGENT_TASK_UPDATE_FIELDS = new Set\(\[[\s\S]*?\]\);/)?.[0]}\n${declaration("validateAgentTaskUpdate")}` : "";
  const javascript = ts.transpileModule(`${agentValidation}\n${declaration("validateAgentAssignment")}\n${declaration(name)}`, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports: Record<string, any> = {};
  new Function("exports", ...Object.keys(dependencies), javascript)(exports, ...Object.values(dependencies));
  return { run: exports[name], writes, events, blockerWrites };
}

for (const [name, body] of [
  ["updateWorkOsEmployeeTask", { name: "Changed" }],
  ["archiveWorkOsEmployeeTask", undefined],
  ["deleteWorkOsEmployeeTask", undefined],
  ["moveWorkOsEmployeeSubtask", { parent_task_id: "parent" }],
] as const) {
  test(`${name}: assigned-by-other tasks are read-only even when their parent is editable`, async () => {
    const { run, writes } = harness(name, { ...row, parent_task_id: "parent" });
    await assert.rejects(run(access, "task", body), Forbidden);
    assert.deepEqual(writes, []);
  });
}
for (const name of ["setWorkOsEmployeeTaskCompletion", "completeWorkOsTask"]) {
  test(`${name}: assigners cannot complete or reopen someone else's work`, async () => {
    for (const completed of [true, false]) {
      const { run, writes } = harness(name, { ...row, completed: !completed, assigned_by_person_id: "employee", assignee_person_ids: ["other"] });
      await assert.rejects(run(access, "task", completed), Forbidden);
      assert.deepEqual(writes, []);
    }
  });
}
test("status rejects invalid, invisible, completed, overdue, and unauthorized work without writes", async () => {
  for (const fixture of [
    { task: row, id: "task", status: "complete", error: Validation },
    { task: row, id: "missing", status: "pending", error: NotFound },
    { task: { ...row, completed: true }, id: "task", status: "pending", error: Conflict, reason: "task_completed" },
    { task: { ...row, due_date: "2026-10-26" }, id: "task", status: "pending", error: Conflict, reason: "due_date_passed" },
    { task: { ...row, assignee_person_ids: ["other"] }, id: "task", status: "pending", error: Forbidden },
  ]) {
    const { run, writes } = harness("updateWorkOsEmployeeTaskStatus", fixture.task);
    await assert.rejects(run(access, fixture.id, fixture.status), (error: unknown) => error instanceof fixture.error && (!fixture.reason || error instanceof Conflict && error.reason === fixture.reason));
    assert.deepEqual(writes, []);
  }
});

test("agent updates enforce the owner's edit, assignment, and move capabilities before any write", async () => {
  for (const patch of [{ name: "Changed" }, { assignee_person_ids: ["employee"] }, { parent_task_id: "parent" }, { parent_task_id: "parent", assignee_person_ids: ["employee"], name: "Changed" }]) {
    const h = harness("updateWorkOsAgentTask", { ...row, parent_task_id: "old-parent" });
    await assert.rejects(h.run(access, "task", patch, { tokenId: "token", tokenName: "Agent" }), Forbidden);
    assert.deepEqual(h.writes, []);
    assert.deepEqual(h.events, []);
  }
});

test("agent blocker writes are assignee work, not a content edit", async () => {
  // An assignee holds completion and status control but not edit control.
  const assignee = harness("updateWorkOsAgentTask", { ...row, assigned_by_person_id: "manager", assignee_person_ids: ["employee"] });
  await assignee.run(access, "task", { blocked: true, blocked_reason: "Waiting on provider credentials" }, { tokenId: "token", tokenName: "Agent" });
  assert.deepEqual(assignee.blockerWrites.map((write) => write.table), ["work_task_blockers"]);
  assert.deepEqual(assignee.writes, [{ blocked: true, blocked_reason: "Waiting on provider credentials" }],
    "the blocker patch reaches the task row with the resolved reason");
  assert.ok(assignee.events.includes("agent.task.updated"));

  // Clearing a blocker is the same permission class.
  const clear = harness("updateWorkOsAgentTask", { ...row, assigned_by_person_id: "manager", assignee_person_ids: ["employee"] });
  await clear.run(access, "task", { blocked: false }, { tokenId: "token", tokenName: "Agent" });
  assert.deepEqual(clear.writes, [{ blocked: false, blocked_reason: null }]);

  // Someone who neither holds nor manages the task still cannot record a blocker.
  const outsider = harness("updateWorkOsAgentTask", { ...row, assigned_by_person_id: "manager", assignee_person_ids: ["other"] });
  await assert.rejects(outsider.run(access, "task", { blocked: true, blocked_reason: "Nope" }, { tokenId: "token", tokenName: "Agent" }), Forbidden);
  assert.deepEqual(outsider.blockerWrites, []);
  assert.deepEqual(outsider.writes, []);

  // A blocker field cannot smuggle a content edit past the edit capability.
  const smuggled = harness("updateWorkOsAgentTask", { ...row, assigned_by_person_id: "manager", assignee_person_ids: ["employee"] });
  await assert.rejects(smuggled.run(access, "task", { blocked: true, name: "Changed" }, { tokenId: "token", tokenName: "Agent" }), Forbidden);
  assert.deepEqual(smuggled.blockerWrites, []);
  assert.deepEqual(smuggled.writes, []);
});

test("an agent's self-reassignment records its owner as assigner", async () => {
  const h = harness("updateWorkOsAgentTask", { ...row, assigned_by_person_id: "employee", assignee_person_ids: ["other"] }, ["employee"]);
  await h.run(access, "task", { assignee_person_ids: ["employee"] }, { tokenId: "token", tokenName: "Agent" });
  assert.deepEqual(h.writes, [{ assignee_person_ids: ["employee"], assigned_by_person_id: "employee" }]);
  assert.ok(h.events.includes("task.assigned"));
  assert.ok(h.events.includes("agent.task.updated"));
});

test("an agent cannot hand work to a coworker", async () => {
  for (const assignee_person_ids of [["teammate"], ["employee", "teammate"]]) {
    const h = harness("updateWorkOsAgentTask", { ...row, assigned_by_person_id: "employee" }, ["employee", "teammate"]);
    await assert.rejects(h.run(access, "task", { assignee_person_ids }, { tokenId: "token", tokenName: "Agent" }), Validation);
    assert.deepEqual(h.writes, []);
    assert.deepEqual(h.events, []);
  }
});

test("the shared assignment validator enforces an explicit allowed set", () => {
  const javascript = ts.transpileModule(declaration("validateAgentAssignment"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports: Record<string, any> = {};
  new Function("exports", "WorkOsValidationError", javascript)(exports, Validation);
  const validate = exports.validateAgentAssignment;
  assert.deepEqual(validate(["manager", "teammate"], ["teammate", "manager", "teammate"]), ["teammate", "manager"]);
  assert.deepEqual(validate(["manager", "teammate"], []), []);
  for (const requested of [["outsider"], ["manager", "outsider"], [42], "teammate", null]) {
    assert.throws(() => validate(["manager", "teammate"], requested), Validation);
  }
  assert.throws(() => validate([], ["manager"]), Validation);
});

test("create and update enforce manager assignment scope through the real creation-options seam", async () => {
  const manager = { ...access, role: "manager", personId: "manager" };
  const scopeCalls: unknown[] = [];
  const people = ["manager", "teammate", "outsider", "admin"].map((id) => ({ id, display_name: id, email: null }));
  const optionDependencies = {
    accessibleWorkOsPersonIds: async (actor: unknown) => { scopeCalls.push(actor); return ["manager", "teammate"]; },
    scopedAssignableTaskPeople,
    db: () => ({ from: (table: string) => {
      const query = {
        select: () => query,
        eq: () => query,
        order: async () => ({ data: table === "work_people" ? people : [], error: null }),
      };
      return query;
    } }),
  };
  const javascript = ts.transpileModule(declaration("getWorkOsTaskCreationOptions"), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports: Record<string, any> = {};
  new Function("exports", ...Object.keys(optionDependencies), javascript)(exports, ...Object.values(optionDependencies));
  const creations: Record<string, unknown>[] = [];
  for (const name of ["createWorkOsEmployeeTask", "updateWorkOsEmployeeTask"]) {
    const h = harness(name, { ...row, assigned_by_person_id: "manager" }, [], {
      getWorkOsTaskCreationOptions: exports.getWorkOsTaskCreationOptions,
      defaultWorkOsTaskProjectId: async () => null,
      createLocalWorkOsTask: async (_actor: unknown, input: Record<string, unknown>) => { creations.push(input); return { id: "created" }; },
    });
    const run = (ids: string[]) => name === "createWorkOsEmployeeTask"
      ? h.run(manager, { name: "Task", assignee_person_ids: ids })
      : h.run(manager, "task", { assignee_person_ids: ids });
    const initialCreations = creations.length;
    await assert.rejects(run(["outsider"]), /Assignees must be active Work OS organization members/);
    assert.deepEqual(h.writes, []);
    assert.equal(creations.length, initialCreations);
    await run(["teammate"]);
    if (name === "createWorkOsEmployeeTask") {
      assert.deepEqual(creations.at(-1)?.assigneePersonIds, ["teammate"]);
      assert.equal(creations.at(-1)?.assignedByPersonId, "manager");
    } else {
      assert.deepEqual(h.writes, [{ assignee_person_ids: ["teammate"], assigned_by_person_id: "manager" }]);
    }
  }
  assert.deepEqual(scopeCalls, [manager, manager, manager, manager]);
  for (const name of ["createWorkOsEmployeeTask", "updateWorkOsEmployeeTask"]) {
    assert.match(functionSource(name), /getWorkOsTaskCreationOptions\(access\)/);
  }
  assert.match(functionSource("updateWorkOsEmployeeTask"), /validateAgentAssignment\(options.people.map/);
});

test("an authorized agent's out-of-scope assignment is refused before a requested move", async () => {
  const h = harness("updateWorkOsAgentTask", { ...row, parent_task_id: "old-parent", assigned_by_person_id: "employee" });
  await assert.rejects(h.run(access, "task", { parent_task_id: "parent", assignee_person_ids: ["outsider"] }, { tokenId: "token", tokenName: "Agent" }), Validation);
  assert.deepEqual(h.writes, []);
  assert.deepEqual(h.events, []);
});
test("assignees may change status and the status write retains workflow provenance", async () => {
  const { run, writes, events } = harness("updateWorkOsEmployeeTaskStatus");
  assert.equal((await run(access, "task", "in_progress")).task.workflow_status, "in_progress");
  assert.deepEqual(writes, [{ workflow_status: "in_progress" }]);
  assert.deepEqual(events, ["task.status_changed"]);
});
test("editing supports partial dates/priority and scopes reassignment before writing", async () => {
  const task = { ...row, assigned_by_person_id: "employee" };
  const h = harness("updateWorkOsEmployeeTask", task);
  await assert.rejects(h.run(access, "task", { name: "Changed", assignee_person_ids: ["outsider"] }), Validation);
  assert.deepEqual(h.writes, []);
  await h.run(access, "task", { due_date: "2026-10-29", start_date: null, priority: "high", assignee_person_ids: [] });
  assert.deepEqual(h.writes, [{ due_date: "2026-10-29", start_date: null, priority: "high", assignee_person_ids: [], assigned_by_person_id: "employee" }]);
  assert.deepEqual(h.events, ["task.updated", "task.assigned"]);
});
test("a malformed or impossible due date is refused before any write", async () => {
  const h = harness("updateWorkOsEmployeeTask", { ...row, assigned_by_person_id: "employee" });
  for (const due_date of ["soon", "2026-02-30", "2026-13-01", "2026-1-2"]) {
    await assert.rejects(h.run(access, "task", { due_date }), Validation);
  }
  assert.deepEqual(h.writes, []);
  // A real day and an explicit clear still persist.
  await h.run(access, "task", { due_date: "2026-10-29" });
  await h.run(access, "task", { due_date: null });
  assert.deepEqual(h.writes, [{ due_date: "2026-10-29" }, { due_date: null }]);
});

test("replaying an identical assignment succeeds without rewriting its provenance", async () => {
  const h = harness("updateWorkOsEmployeeTask", { ...row, assigned_by_person_id: "employee" });
  await h.run(access, "task", { assignee_person_ids: ["employee"] });
  assert.deepEqual(h.writes, [{ assignee_person_ids: ["employee"] }]);
  assert.deepEqual(h.events, ["task.updated"]);
});
test("a creator can still access reassigned work and null identities grant no access", () => {
  const javascript = ts.transpileModule(declaration("isEmployeeTaskAccessible"), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
  const exports: Record<string, any> = {};
  new Function("exports", "isTaskAttributableToPerson", javascript)(exports, (task: any, personId: string | null) => personId !== null && task.assignee_person_ids?.includes(personId));
  assert.equal(exports.isEmployeeTaskAccessible({ ...row, assigned_by_person_id: "employee", assignee_person_ids: ["other"] }, null, "employee", null), true);
  assert.equal(exports.isEmployeeTaskAccessible(row, null, null, null), false);
});

test("task context denies cross-workspace rows before the admin bypass", async () => {
  const javascript = ts.transpileModule(`${declaration("employeeTaskContext")}\nexports.context = employeeTaskContext;`, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const exports: Record<string, any> = {};
  new Function("exports", "organizationOwnerId", "getTaskByLocalOrProviderId", "WorkOsNotFoundError", javascript)(exports, async () => "owner", async () => ({ ...row, organization_id: "other-org" }), NotFound);
  await assert.rejects(exports.context({ ...access, role: "admin", personId: null }, "task"), NotFound);
});
test("admin completion denies cross-workspace rows before any lifecycle write", async () => {
  const h = harness("completeWorkOsTask", { ...row, organization_id: "other-org" });
  await assert.rejects(h.run({ ...access, role: "admin" }, "task", true), NotFound);
  assert.deepEqual(h.writes, []);
});

test("PATCH routes status-only changes and rejects mixed or malformed workflow requests", async () => {
  const routeAst = ts.createSourceFile("route.ts", route, ts.ScriptTarget.Latest, true);
  const node = routeAst.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "PATCH");
  assert.ok(node);
  const javascript = ts.transpileModule(node.getText(routeAst), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const calls: unknown[] = [];
  const exports: Record<string, any> = {};
  const unexpected = () => { throw new Error("status request reached a different mutation"); };
  new Function("exports", "access", "NextResponse", "isWorkflowStatus", "updateWorkOsEmployeeTaskStatus", "setWorkOsEmployeeTaskCompletion", "moveWorkOsEmployeeSubtask", "updateWorkOsEmployeeTask", "jsonError", "WorkOsValidationError", "withTaskCapabilities", "employeeToday", javascript)(
    exports, async () => ({ access }), Response, isWorkflowStatus,
    async (...args: unknown[]) => { calls.push(args); return { task: { workflow_status: args[2] } }; },
    unexpected, unexpected, unexpected, (error: Error) => Response.json({ error: error.message }, { status: error instanceof Validation ? 400 : 500 }), Validation,
    withTaskCapabilities, employeeToday,
  );
  const context = { params: Promise.resolve({ taskId: "task" }) };
  for (const body of [null, [], { workflow_status: null }, { workflow_status: "complete" }, { workflow_status: "pending", completed: true }, { workflow_status: "pending", name: "Changed" }, { workflow_status: "pending", parent_task_id: "parent" }]) {
    const response = await exports.PATCH(new Request("http://localhost/tasks/task", { method: "PATCH", body: JSON.stringify(body) }), context);
    assert.equal(response.status, 400);
  }
  assert.deepEqual(calls, []);
  const response = await exports.PATCH(new Request("http://localhost/tasks/task", { method: "PATCH", body: JSON.stringify({ workflow_status: "in_progress" }) }), context);
  assert.equal(response.status, 200);
  assert.deepEqual(calls, [[access, "task", "in_progress"]]);
});

test("PATCH refuses all mixed lifecycle shapes before dispatch while single shapes still work", async () => {
  const routeAst = ts.createSourceFile("route.ts", route, ts.ScriptTarget.Latest, true);
  const node = routeAst.statements.find((node) => ts.isFunctionDeclaration(node) && node.name?.text === "PATCH");
  assert.ok(node);
  const javascript = ts.transpileModule(node.getText(routeAst), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 } }).outputText;
  const calls: string[] = [];
  const exports: Record<string, any> = {};
  const mutation = (kind: string) => async () => { calls.push(kind); return { task: {} }; };
  new Function("exports", "access", "NextResponse", "isWorkflowStatus", "WorkOsValidationError", "jsonError", "updateWorkOsEmployeeTaskStatus", "setWorkOsEmployeeTaskCompletion", "moveWorkOsEmployeeSubtask", "updateWorkOsEmployeeTask", "withTaskCapabilities", "employeeToday", javascript)(
    exports, async () => ({ access }), Response, isWorkflowStatus, Validation,
    (error: Error) => Response.json({ error: error.message }, { status: error instanceof Validation ? 400 : 500 }),
    mutation("status"), mutation("completion"), mutation("move"), mutation("edit"),
    withTaskCapabilities, employeeToday,
  );
  const send = (body: unknown) => exports.PATCH(new Request("http://localhost/tasks/task", { method: "PATCH", body: JSON.stringify(body) }), { params: Promise.resolve({ taskId: "task" }) });
  for (const body of [
    { completed: true, assignee_person_ids: ["forged-id"] },
    { completed: false, name: "Changed" },
    { parent_task_id: "parent", priority: "high" },
    { completed: true, parent_task_id: "parent" },
    { workflow_status: "pending", name: "Changed" },
  ]) {
    const response = await send(body);
    assert.equal(response.status, 400);
    assert.deepEqual(await response.json(), { error: "Send one task change at a time" });
    assert.deepEqual(calls, []);
  }
  for (const body of [{ name: "Changed" }, { name: "Changed", priority: "high" }, { completed: true }, { parent_task_id: "parent" }, { workflow_status: "pending" }]) {
    assert.equal((await send(body)).status, 200);
  }
  assert.deepEqual(calls, ["edit", "edit", "completion", "move", "status"]);
});

test("the PATCH harness injects the route's own access helper", () => {
  // The route declares a local `async function access(req)` and PATCH awaits it;
  // the harness above injects that local name. The whole-module harness in
  // work-os-task-capabilities.test.mts stubs the module-level
  // `requireWorkOsAccess`, so the two names differ by design.
  assert.match(route, /async function access\(req: Request\)/);
  const patch = route.slice(route.indexOf("export async function PATCH"));
  assert.match(patch, /const auth = await access\(req\)/);
  assert.doesNotMatch(patch, /requireWorkOsAccess/);
});

test("create refuses a malformed due date before the task exists", async () => {
  const creations: Array<Record<string, unknown>> = [];
  const h = harness("createWorkOsEmployeeTask", row, ["employee"], {
    createLocalWorkOsTask: async (_actor: unknown, input: Record<string, unknown>) => { creations.push(input); return { id: "created" }; },
    defaultWorkOsTaskProjectId: async () => null,
  });
  for (const due_date of ["soon", "2026-02-30", "2026-13-01", "2026-1-2"]) {
    await assert.rejects(h.run(access, { name: "Task", due_date }), Validation);
  }
  assert.equal(creations.length, 0);
  await h.run(access, { name: "Task", due_date: "2026-10-30" });
  assert.equal(creations.at(-1)?.dueDate, "2026-10-30");
  // An empty value still means "no due date" rather than an invalid string.
  await h.run(access, { name: "Task", due_date: "" });
  assert.equal(creations.at(-1)?.dueDate, null);
});

test("an inline subtask defaults to its creator while top-level work stays unassigned", async () => {
  const creations: Array<Record<string, unknown>> = [];
  const h = harness("createWorkOsEmployeeTask", row, ["employee"], {
    createLocalWorkOsTask: async (_actor: unknown, input: Record<string, unknown>) => { creations.push(input); return { id: "created" }; },
    defaultWorkOsTaskProjectId: async () => null,
    assertTopLevelTaskParent: () => undefined,
  });
  // The inline composer posts no assignees; the creator owns the subtask, so the
  // capability-gated checkbox stays usable for them.
  await h.run(access, { name: "Subtask", parent_task_id: "parent" });
  assert.deepEqual(creations.at(-1)?.assigneePersonIds, ["employee"]);
  assert.equal(creations.at(-1)?.assignedByPersonId, "employee");
  // An explicit empty list remains unassigned for agent callers.
  await h.run(access, { name: "Subtask", parent_task_id: "parent", assignee_person_ids: [] });
  assert.deepEqual(creations.at(-1)?.assigneePersonIds, []);
  // An explicit list still wins.
  await h.run(access, { name: "Subtask", parent_task_id: "parent", assignee_person_ids: ["employee"] });
  assert.deepEqual(creations.at(-1)?.assigneePersonIds, ["employee"]);
  // Top-level unassigned tasks keep their current behavior.
  await h.run(access, { name: "Task" });
  assert.deepEqual(creations.at(-1)?.assigneePersonIds, []);
  // No person mapping means nothing to default to.
  await h.run({ ...access, personId: null }, { name: "Subtask", parent_task_id: "parent" });
  assert.deepEqual(creations.at(-1)?.assigneePersonIds, []);
});

test("web quick-create assigns the task to its creator", () => {
  const source = readFileSync("src/modules/work-os/employee/EmployeeTasks.tsx", "utf8");
  const drawer = readFileSync("src/modules/work-os/employee/EmployeeTaskDrawer.tsx", "utf8");
  assert.match(source, /defaultAssigneeId=\{day\.data\?\.access\?\.personId\}/);
  assert.match(source, /assignee_person_ids:\s*pending\.draft\.assigneePersonIds/);
  assert.match(drawer, /assigneePersonIds:\s*defaultAssigneeId\s*\?\s*\[defaultAssigneeId\]\s*:\s*\[\]/);
});
