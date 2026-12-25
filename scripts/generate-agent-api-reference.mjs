// Generates the OpenAPI-derived endpoint reference consumed by the Manual docs.
//
//   node --import tsx scripts/generate-agent-api-reference.mjs
//
// The checked-in YAML files remain the contract. Re-run this script after
// changing either OpenAPI document; test/work-os-agent-reference.test.mts fails
// when the generated module drifts from the YAML.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import yaml from "js-yaml";
import { AGENT_API_TOKEN_ENV, ADMIN_AGENT_API_TOKEN_ENV } from "../src/modules/work-os/agent-api-docs.ts";
import { AGENT_API_SAMPLE_IDS } from "../src/modules/work-os/agent-api-quickstart.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const OUTPUT = path.join(root, "src/modules/work-os/agent-api-reference.generated.ts");

const HTTP_METHODS = new Set(["get", "post", "patch", "delete"]);
const METHOD_ORDER = { get: 0, post: 1, patch: 2, delete: 3 };

const SAMPLE = {
  organization: AGENT_API_SAMPLE_IDS.organization,
  user: AGENT_API_SAMPLE_IDS.user,
  person: AGENT_API_SAMPLE_IDS.person,
  token: AGENT_API_SAMPLE_IDS.token,
  task: "00000000-0000-4000-8000-000000000010",
  parentTask: "00000000-0000-4000-8000-000000000011",
  project: "00000000-0000-4000-8000-000000000012",
  report: "00000000-0000-4000-8000-000000000013",
  preview: "00000000-0000-4000-8000-000000000014",
  evidence: "00000000-0000-4000-8000-000000000015",
  manager: "00000000-0000-4000-8000-000000000016",
  role: "00000000-0000-4000-8000-000000000017",
  team: "00000000-0000-4000-8000-000000000018",
  version: "00000000-0000-4000-8000-000000000019",
  blocker: "00000000-0000-4000-8000-000000000020",
};

const PATH_SAMPLES = {
  taskId: SAMPLE.task,
  parentTaskId: SAMPLE.parentTask,
  personId: SAMPLE.person,
  reportId: SAMPLE.report,
  previewId: SAMPLE.preview,
  evidenceId: SAMPLE.evidence,
};

function readYaml(file) {
  return yaml.load(readFileSync(path.join(root, file), "utf8"));
}

function resolvePointer(spec, ref) {
  if (typeof ref !== "string" || !ref.startsWith("#/")) return null;
  return ref.slice(2).split("/").reduce((node, key) => (node == null ? null : node[key]), spec);
}

function deref(spec, node, seen = new Set()) {
  if (!node || typeof node !== "object" || typeof node.$ref !== "string") return node;
  if (seen.has(node.$ref)) return {};
  seen.add(node.$ref);
  return deref(spec, resolvePointer(spec, node.$ref), seen);
}

function schemaType(spec, schema) {
  const resolved = deref(spec, schema);
  if (!resolved || typeof resolved !== "object") return "value";
  if (Array.isArray(resolved.oneOf)) {
    const kinds = resolved.oneOf.map((branch) => schemaType(spec, branch));
    return [...new Set(kinds)].join(" | ");
  }
  if (Array.isArray(resolved.anyOf)) {
    const kinds = resolved.anyOf.map((branch) => schemaType(spec, branch));
    return [...new Set(kinds)].join(" | ");
  }
  if (Array.isArray(resolved.allOf)) {
    return resolved.allOf.map((branch) => schemaType(spec, branch)).find((value) => value !== "value") ?? "object";
  }
  if (Array.isArray(resolved.type)) {
    return resolved.type.map((value) => (value === "null" ? "null" : value)).join(" | ");
  }
  if (resolved.type === "array") {
    return `${schemaType(spec, resolved.items)}[]`;
  }
  if (resolved.type === "object" || resolved.properties) return "object";
  if (resolved.type) {
    if (resolved.type === "string" && resolved.format === "binary") return "file (binary)";
    return resolved.format ? `${resolved.type} (${resolved.format})` : resolved.type;
  }
  if (Array.isArray(resolved.enum)) return "string";
  return "value";
}

function schemaConstraints(spec, schema) {
  const resolved = deref(spec, schema);
  if (!resolved || typeof resolved !== "object") return undefined;
  const parts = [];
  if (resolved.format && resolved.format !== "binary" && resolved.format !== "date-time" && resolved.format !== "date") {
    parts.push(resolved.format === "uuid" ? "UUID" : resolved.format);
  }
  if (Array.isArray(resolved.enum)) parts.push(`enum: ${resolved.enum.join(", ")}`);
  if (resolved.default !== undefined) parts.push(`default: ${String(resolved.default)}`);
  const min = resolved.minimum ?? resolved.minLength ?? resolved.minItems;
  const max = resolved.maximum ?? resolved.maxLength ?? resolved.maxItems;
  if (min !== undefined && max !== undefined) parts.push(`${min}–${max}`);
  else if (min !== undefined) parts.push(`min ${min}`);
  else if (max !== undefined) {
    const unit = resolved.maxLength !== undefined ? " chars" : resolved.maxItems !== undefined ? " items" : "";
    parts.push(`max ${max}${unit}`);
  }
  if (resolved.type === "array" && resolved.items) parts.push(`items: ${schemaType(spec, resolved.items)}`);
  if (resolved.additionalProperties === true && !resolved.properties) parts.push("open object");
  return parts.length ? parts.join("; ") : undefined;
}

function mergeObjectSchema(spec, schema) {
  const resolved = deref(spec, schema);
  if (!resolved) return null;
  if (Array.isArray(resolved.allOf)) {
    const merged = { properties: {}, required: [] };
    for (const branch of resolved.allOf) {
      const part = mergeObjectSchema(spec, branch);
      if (!part) continue;
      Object.assign(merged.properties, part.properties);
      merged.required.push(...part.required);
    }
    return merged;
  }
  if (resolved.type === "array" && resolved.items) return mergeObjectSchema(spec, resolved.items);
  return {
    properties: resolved.properties ?? {},
    required: Array.isArray(resolved.required) ? resolved.required : [],
  };
}

function fieldsFromSchema(spec, schema) {
  const object = mergeObjectSchema(spec, schema);
  if (!object) return [];
  const required = new Set(object.required);
  return Object.entries(object.properties).map(([name, property]) => {
    const resolved = deref(spec, property);
    return {
      name,
      type: schemaType(spec, property),
      required: required.has(name),
      ...(typeof resolved?.description === "string" ? { description: resolved.description.trim() } : {}),
      ...(schemaConstraints(spec, property) ? { constraints: schemaConstraints(spec, property) } : {}),
    };
  });
}

function parametersFromOperation(spec, pathItem, operation) {
  const raw = [...(pathItem.parameters ?? []), ...(operation.parameters ?? [])];
  return raw.map((parameter) => {
    const resolved = deref(spec, parameter);
    const schema = resolved.schema ?? {};
    return {
      name: String(resolved.name ?? ""),
      location: resolved.in,
      required: resolved.required === true,
      type: schemaType(spec, schema),
      ...(typeof resolved.description === "string"
        ? { description: resolved.description.trim() }
        : typeof deref(spec, schema)?.description === "string"
          ? { description: deref(spec, schema).description.trim() }
          : {}),
      ...(schemaConstraints(spec, schema) ? { constraints: schemaConstraints(spec, schema) } : {}),
    };
  }).filter((parameter) => parameter.name);
}

function bodyFromOperation(spec, operation) {
  const body = deref(spec, operation.requestBody);
  if (!body?.content) return undefined;
  const entries = Object.entries(body.content);
  if (!entries.length) return undefined;
  const [contentType, media] = entries[0];
  return {
    contentType,
    required: body.required === true,
    fields: fieldsFromSchema(spec, media?.schema),
  };
}

function responsesFromOperation(spec, operation) {
  return Object.entries(operation.responses ?? {})
    .map(([status, raw]) => {
      const resolved = deref(spec, raw);
      const content = resolved?.content ? Object.entries(resolved.content)[0] : null;
      const isSuccess = /^2\d\d$/.test(status);
      const schema = content?.[1]?.schema;
      const contentType = content?.[0];
      return {
        status,
        description: String(resolved?.description ?? "").replace(/\s+/g, " ").trim(),
        ...(contentType ? { contentType } : {}),
        fields: isSuccess && contentType !== "application/yaml" && contentType !== "*/*" ? fieldsFromSchema(spec, schema) : [],
      };
    })
    .sort((left, right) => Number(left.status) - Number(right.status));
}

// ── Sample data ────────────────────────────────────────────────────────────

const EMPLOYEE_TASK = {
  id: SAMPLE.task,
  provider: "local",
  provider_task_id: "wos-task-0001",
  title: "Ship the release notes",
  description: "Verify the release candidate and publish the customer notes.",
  status: "active",
  completed: false,
  completed_at: null,
  due_date: "2026-09-30",
  start_date: null,
  priority: "high",
  labels: ["release"],
  expected_outcome: "Release candidate verified and notes published.",
  definition_of_done: "Smoke tests pass and the notes ship.",
  blocked: false,
  blocked_reason: null,
  project_id: SAMPLE.project,
  parent_task_id: null,
  assignee_person_ids: [SAMPLE.person],
  created_at: "2026-09-23T09:00:00.000Z",
  updated_at: "2026-09-30T13:40:00.000Z",
};

const ADMIN_TASK = {
  id: SAMPLE.task,
  project_id: SAMPLE.project,
  parent_task_id: null,
  parent_provider_task_id: null,
  title: "Ship the release notes",
  description: "Verify the release candidate and publish the customer notes.",
  status: "active",
  workflow_status: "in_progress",
  completed: false,
  completed_at: null,
  due_date: "2026-09-30",
  start_date: null,
  assignee_person_ids: [SAMPLE.person],
  assigned_by_person_id: SAMPLE.manager,
  created_at: "2026-09-23T09:00:00.000Z",
  updated_at: "2026-09-30T13:40:00.000Z",
  capabilities: {
    canEdit: true,
    canArchive: true,
    canDelete: true,
    canAssign: true,
    canComplete: true,
    canReopen: false,
    canChangeStatus: true,
    canMove: true,
    statusLocked: false,
    overdue: false,
  },
};

const EMPLOYEE_EVIDENCE = {
  id: SAMPLE.evidence,
  title: "Ship the release notes — completion evidence",
  note: "Signed build verified",
  fileName: "release-check.png",
  contentType: "image/png",
  sizeBytes: 184320,
  createdAt: "2026-09-30T13:35:00.000Z",
  url: `/api/work-os/evidence/${SAMPLE.evidence}/file`,
};

const ADMIN_EVIDENCE = {
  ...EMPLOYEE_EVIDENCE,
  taskId: SAMPLE.task,
  url: `/api/agent/admin/v1/evidence/${SAMPLE.evidence}/file`,
};

const ACTIVITY_ITEM = {
  id: `evidence:${SAMPLE.evidence}`,
  kind: "evidence.completion",
  at: "2026-09-30T13:35:00.000Z",
  actor: "agent",
  summary: "Ship the release notes — completion evidence",
  data: { source: "manual", origin: "agent_evidence" },
};

const PROGRESS_EMPLOYEE = {
  id: SAMPLE.evidence,
  title: "Progress: Ship the release notes",
  summary: "Smoke tests passed on staging.",
  task_id: SAMPLE.task,
  source: "agent",
  url: null,
  created_at: "2026-09-30T12:15:00.000Z",
  metrics: { origin: "agent_progress" },
};

const PROGRESS_ADMIN = {
  id: SAMPLE.evidence,
  title: "Progress: Ship the release notes",
  summary: "Release candidate verified on staging.",
  taskId: SAMPLE.task,
  source: "agent",
  origin: "admin_agent_progress",
  createdAt: "2026-09-30T12:15:00.000Z",
};

const EMPLOYEE_ME = {
  organization_id: SAMPLE.organization,
  person_id: SAMPLE.person,
  token: {
    id: SAMPLE.token,
    name: "Docs quickstart",
    prefix: "wos_agent_ab",
    scopes: ["tasks:read", "tasks:write", "progress:write"],
    expires_at: "2030-01-01T00:00:00.000Z",
  },
};

const ADMIN_ME = {
  organization_id: SAMPLE.organization,
  user_id: SAMPLE.user,
  role: "admin",
  person_id: SAMPLE.person,
  token: {
    id: SAMPLE.token,
    name: "Docs quickstart",
    prefix: "wos_admin_ab",
    scopes: ["people:read", "tasks:read", "eods:read", "records:read", "insights:read"],
    expires_at: "2030-01-01T00:00:00.000Z",
  },
};

const ADMIN_PERSON = {
  id: SAMPLE.person,
  displayName: "Ada Lovelace",
  email: "ada@example.com",
  active: true,
  timezone: "Europe/London",
  roleProfile: { id: SAMPLE.role, name: "Engineer" },
};

const ADMIN_PERSON_DETAIL = {
  ...ADMIN_PERSON,
  schedule: { timezone: "Europe/London" },
  manager: { id: SAMPLE.manager, displayName: "Grace Hopper" },
  teams: [{ id: SAMPLE.team, name: "Platform", isManager: false, active: true }],
};

const ADMIN_PROJECT = {
  id: SAMPLE.project,
  name: "TASKS",
  provider: "local",
  providerProjectId: "tasks",
  archived: false,
};

const ADMIN_EOD = {
  id: SAMPLE.report,
  person: { id: SAMPLE.person, displayName: "Ada Lovelace" },
  reportDate: "2026-09-30",
  status: "pending_review",
  title: "End of day — Sep 30",
  excerpt: "Reviewed the release checklist and shipped the customer notes.",
  submittedAt: "2026-09-30T17:10:00.000Z",
  reviewedAt: null,
  createdAt: "2026-09-30T16:30:00.000Z",
  updatedAt: "2026-09-30T17:10:00.000Z",
};

const ADMIN_EOD_DETAIL = {
  ...ADMIN_EOD,
  markdown: "## Summary\nReviewed the release checklist and shipped the customer notes.",
  submittedMarkdown: "## Summary\nReviewed the release checklist and shipped the customer notes.",
  managerNotes: null,
  reviewedBy: null,
  metrics: { completed: 3 },
  missingEvidence: [
    { taskId: SAMPLE.task, title: "Ship the release notes", reason: "No evidence attached for this report date." },
  ],
};

const ADMIN_EOD_VERSION = {
  id: SAMPLE.version,
  versionKind: "employee_submission",
  markdown: "## Summary\nReviewed the release checklist and shipped the customer notes.",
  createdBy: SAMPLE.person,
  createdAt: "2026-09-30T17:10:00.000Z",
};

function preview(action, summary, changes, warnings = [], state = {}) {
  return {
    id: SAMPLE.preview,
    action,
    summary,
    changes,
    warnings,
    state,
    expiresAt: "2026-09-30T14:20:00.000Z",
  };
}

const PREVIEW_TASK_ARCHIVE = preview("task.archive", "Archive Ship the release notes", [
  { field: "status", from: "active", to: "archived" },
], ["This also archives 1 subtask."], { status: "active", completed: false, assignees: [SAMPLE.person] });

function requestBodyOverride(operationId) {
  switch (operationId) {
    case "createTask":
      return { name: "Ship the release notes", due_date: "2026-09-30", labels: ["release"] };
    case "updateTask":
      return { name: "Ship the release notes", priority: "high" };
    case "logProgress":
      return { summary: "Smoke tests passed on staging.", title: "Release check" };
    case "runBatch":
      return {
        operations: [
          { operation: "create_task", name: "Ship the release notes", due_date: "2026-09-30" },
          { operation: "log_progress", task_id: SAMPLE.task, summary: "Smoke tests passed on staging." },
        ],
      };
    case "createAdminTaskPreview":
      return { name: "Ship the release notes", assignee_person_ids: [SAMPLE.person], due_date: "2026-09-30" };
    case "updateAdminTaskPreview":
      return { name: "Ship the release notes", priority: "high" };
    case "assignAdminTaskPreview":
      return { mode: "replace", person_ids: [SAMPLE.person] };
    case "moveAdminTaskPreview":
      return { parent_task_id: SAMPLE.parentTask };
    case "reviewAdminEodPreview":
      return { status: "approved", manager_notes: "Clear summary. Thanks." };
    case "createAdminPreview":
      return { action: "task.update", payload: { task_id: SAMPLE.task, name: "Ship the release notes" } };
    case "addAdminTaskProgress":
      return { summary: "Release candidate verified on staging.", title: "Release check" };
    default:
      return null;
  }
}

function responseOverride(operationId) {
  switch (operationId) {
    case "getMe": return EMPLOYEE_ME;
    case "getAdminMe": return ADMIN_ME;
    case "getTaskOptions":
      return {
        people: [{ id: SAMPLE.person, displayName: "Ada Lovelace", email: "ada@example.com" }],
        projects: [{ id: SAMPLE.project, name: "TASKS" }],
      };
    case "listTasks": return { tasks: [EMPLOYEE_TASK], cursor: { next: null } };
    case "createTask":
    case "updateTask": return { task: EMPLOYEE_TASK };
    case "getTask":
      return {
        task: EMPLOYEE_TASK,
        subtasks: [],
        completionEvidence: [EMPLOYEE_EVIDENCE],
        blockers: [{ id: SAMPLE.blocker, description: "Waiting on release approval", status: "active", created_at: "2026-09-30T10:00:00.000Z", resolved_at: null }],
      };
    case "removeTask":
      return { task: { ...EMPLOYEE_TASK, status: "archived" }, archivedSubtasks: 1, providerStatus: "work_os_confirmed" };
    case "completeTask":
    case "reopenTask":
      return { task: { ...EMPLOYEE_TASK, completed: operationId === "completeTask" }, providerStatus: "work_os_confirmed" };
    case "logProgress": return { evidence: PROGRESS_EMPLOYEE };
    case "attachEvidence":
      return { evidence: EMPLOYEE_EVIDENCE, task: { ...EMPLOYEE_TASK, completed: true }, providerStatus: "work_os_confirmed" };
    case "getActivity": return { items: [ACTIVITY_ITEM], cursor: { next: null } };
    case "runBatch":
      return {
        results: [
          { index: 0, operation: "create_task", status: "applied", id: SAMPLE.task },
          { index: 1, operation: "log_progress", status: "applied", id: SAMPLE.evidence },
        ],
        applied: 2,
        failed: 0,
      };
    case "listAdminPeople": return { people: [ADMIN_PERSON], total: 1, cursor: { next: null } };
    case "getAdminPerson": return { person: ADMIN_PERSON_DETAIL };
    case "listAdminProjects": return { projects: [ADMIN_PROJECT] };
    case "listAdminTasks": return { tasks: [ADMIN_TASK], total: 1, cursor: { next: null } };
    case "createAdminTaskPreview":
      return preview("task.create", "Create Ship the release notes for Ada Lovelace", [
        { field: "name", from: null, to: "Ship the release notes" },
        { field: "owners", from: [], to: [SAMPLE.person] },
        { field: "project", from: null, to: SAMPLE.project },
        { field: "due_date", from: null, to: "2026-09-30" },
      ]);
    case "getAdminTask": return { task: ADMIN_TASK, subtasks: [], completionEvidence: [ADMIN_EVIDENCE] };
    case "updateAdminTaskPreview":
      return preview("task.update", "Update Ship the release notes", [
        { field: "name", from: "Draft release notes", to: "Ship the release notes" },
        { field: "priority", from: null, to: "high" },
      ]);
    case "removeAdminTaskPreview": return PREVIEW_TASK_ARCHIVE;
    case "assignAdminTaskPreview":
      return preview("task.assign", "Assign Ship the release notes", [
        { field: "assignees", from: [], to: [SAMPLE.person] },
      ]);
    case "moveAdminTaskPreview":
      return preview("task.move", "Move Ship the release notes", [
        { field: "parent", from: null, to: SAMPLE.parentTask },
      ], ["Only subtasks can be moved."], {
        updatedAt: "2026-09-30T13:40:00.000Z",
        status: "active",
        completed: false,
        assignees: [SAMPLE.person],
        parentId: null,
      });
    case "completeAdminTaskPreview":
      return preview("task.complete", "Complete Ship the release notes", [
        { field: "completed", from: false, to: true },
      ], ["This task records an expected outcome, so completion needs evidence; attach it in the Windows Companion first."]);
    case "reopenAdminTaskPreview":
      return preview("task.reopen", "Reopen Ship the release notes", [
        { field: "completed", from: true, to: false },
      ]);
    case "addAdminTaskProgress": return { evidence: PROGRESS_ADMIN };
    case "attachAdminTaskEvidence": return { evidence: ADMIN_EVIDENCE };
    case "getAdminTaskActivity": return { items: [ACTIVITY_ITEM], cursor: { next: null } };
    case "listAdminEods": return { eods: [ADMIN_EOD], counts: { pending_review: 1, approved: 0, rejected: 0, total: 1 }, total: 1, cursor: { next: null } };
    case "getAdminEod": return { eod: ADMIN_EOD_DETAIL, versions: [ADMIN_EOD_VERSION] };
    case "reviewAdminEodPreview":
      return preview("eod.review", "Approve EOD for Ada Lovelace", [
        { field: "status", from: "pending_review", to: "approved" },
        { field: "manager_notes", from: null, to: "Clear summary. Thanks." },
      ]);
    case "listAdminRecords":
      return {
        records: [{
          id: "update:000000000001",
          personId: SAMPLE.person,
          source: "update",
          occurredAt: "2026-09-30T12:00:00.000Z",
          localDate: "2026-09-30",
          text: "Checked the staging build and updated the release checklist.",
          recordUrl: "/work-os/admin/review",
        }],
        total: 1,
        cursor: { next: null },
        coverage: ["Sources: updates, submitted EODs, task events, reviewed recaps, workday snapshots."],
      };
    case "getAdminOverview": return { date: "2026-09-30" };
    case "getAdminInsights": return { range: "7d", from: "2026-09-24", through: "2026-09-30" };
    case "createAdminPreview":
      return preview("task.update", "Update Ship the release notes", [
        { field: "name", from: "Draft release notes", to: "Ship the release notes" },
      ]);
    case "getAdminPreview":
      return preview("task.update", "Update Ship the release notes", [
        { field: "name", from: "Draft release notes", to: "Ship the release notes" },
      ]);
    case "confirmAdminPreview":
      return { task: ADMIN_TASK, providerStatus: "work_os_confirmed" };
    case "getAdminOpenApi":
    case "getOpenApi":
    case "getAdminEvidenceFile":
      return null;
    default:
      return null;
  }
}

// ── OpenAPI → reference operations ─────────────────────────────────────────

function samplePath(pathTemplate) {
  return pathTemplate.replace(/\{([^}]+)\}/g, (_, name) => PATH_SAMPLES[name] ?? name);
}

function shellQuoteJson(value) {
  const json = JSON.stringify(value, null, 2);
  return `-d '${json.replace(/\n/g, "\n  ")}'`;
}

function buildRequestExample({ method, path: pathTemplate, operation, operationId, environment }) {
  const url = `${environment.baseUrl}${samplePath(pathTemplate)}`;
  const command = method === "get" ? "curl --fail-with-body" : `curl --fail-with-body -X ${method.toUpperCase()}`;
  const args = [];
  const auth = operation.security === undefined ? true : operation.security.length > 0;
  if (auth) args.push(`-H "Authorization: Bearer $${environment.envVar}"`);
  const multipart = operationId === "attachEvidence" || operationId === "attachAdminTaskEvidence";
  if (method !== "get") args.push(`-H "Idempotency-Key: ${operationId === "attachEvidence" ? "evidence-0001" : "write-0001"}"`);
  if (multipart) {
    args.push('-F "file=@release-check.png;type=image/png"');
    args.push('-F "note=Signed build verified"');
    if (operationId === "attachEvidence") args.push('-F "complete=true"');
  } else {
    const body = requestBodyOverride(operationId);
    if (body) {
      args.push('-H "Content-Type: application/json"');
      args.push(shellQuoteJson(body));
    }
  }
  const lines = [`${command} \\`];
  for (const arg of args) lines.push(`  ${arg} \\`);
  lines.push(`  "${url}"`);
  return lines.join("\n");
}

function buildOperations({ specFile, environment }) {
  const spec = readYaml(specFile);
  const baseUrl = spec.servers[0].url;
  const operations = [];
  for (const [pathTemplate, pathItem] of Object.entries(spec.paths)) {
    const methods = Object.keys(pathItem).filter((key) => HTTP_METHODS.has(key)).sort((a, b) => METHOD_ORDER[a] - METHOD_ORDER[b]);
    for (const method of methods) {
      const operation = pathItem[method];
      const operationId = String(operation.operationId ?? `${method}-${pathTemplate}`);
      const parameters = parametersFromOperation(spec, pathItem, operation);
      const requestBody = bodyFromOperation(spec, operation);
      const responses = responsesFromOperation(spec, operation);
      const successResponse = responses.find((response) => /^2\d\d$/.test(response.status));
      const successStatus = successResponse?.status ?? null;
      const successExample = responseOverride(operationId);
      const auth = operation.security === undefined ? (spec.security?.length ? "bearer" : "public") : operation.security.length ? "bearer" : "public";
      const isWrite = method !== "get";
      const hasIdempotency = isWrite;
      operations.push({
        method: method.toUpperCase(),
        path: pathTemplate,
        operationId,
        summary: String(operation.summary ?? operationId),
        description: String(operation.description ?? operation.summary ?? "").trim(),
        scope: String(operation["x-required-scope"] ?? "public"),
        requiredScopeAny: Array.isArray(operation["x-required-scope-any"]) ? [...operation["x-required-scope-any"]] : [],
        auth,
        parameters,
        ...(requestBody ? { requestBody } : {}),
        responses,
        requestExample: buildRequestExample({
          method,
          path: pathTemplate,
          operation,
          operationId,
          environment: { ...environment, baseUrl },
        }),
        successExample: successExample == null ? null : JSON.stringify(successExample, null, 2),
        successStatus,
        paginated: parameters.some((parameter) => parameter.name === "cursor" || parameter.name === "limit"),
        write: isWrite,
        requiresIdempotency: hasIdempotency,
        preview: Boolean(successStatus === "202"),
        directWrite: isWrite && successStatus !== "202" && !pathTemplate.endsWith("/confirm"),
        confirmation: pathTemplate.endsWith("/confirm"),
      });
    }
  }
  return operations;
}

export function buildReferenceModels() {
  return {
    AGENT_API_REFERENCE: buildOperations({
      specFile: "docs/openapi/work-os-agent-v1.yaml",
      environment: { envVar: AGENT_API_TOKEN_ENV },
    }),
    ADMIN_AGENT_API_REFERENCE: buildOperations({
      specFile: "docs/openapi/work-os-admin-agent-v1.yaml",
      environment: { envVar: ADMIN_AGENT_API_TOKEN_ENV },
    }),
  };
}

export function renderGenerated(models) {
  return `// Generated by scripts/generate-agent-api-reference.mjs from docs/openapi/*.yaml.
// Do not edit by hand. Run: node --import tsx scripts/generate-agent-api-reference.mjs
import type { AgentApiOperationReference } from "./agent-api-reference-types";

export const AGENT_API_REFERENCE: AgentApiOperationReference[] = ${JSON.stringify(models.AGENT_API_REFERENCE, null, 2)};

export const ADMIN_AGENT_API_REFERENCE: AgentApiOperationReference[] = ${JSON.stringify(models.ADMIN_AGENT_API_REFERENCE, null, 2)};
`;
}

export function generate() {
  const source = renderGenerated(buildReferenceModels());
  writeFileSync(OUTPUT, source);
  return source;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  generate();
  console.log(`Wrote ${path.relative(root, OUTPUT)}`);
}
