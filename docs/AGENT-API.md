# Work OS Agent API (v1)

External agents — coding assistants, CI jobs, automation — can read and update
the work of one person through a scoped, retry-safe REST and MCP surface. Work
OS is the source of truth. The public guide is
`https://app.wrazyhq.com/docs/agent-api/user`; the administrator API has its own
guide at `https://app.wrazyhq.com/docs/agent-api/admin`.

## Mint a token

1. Sign in to Work OS and open **Settings → Agent access** (the web shortcut is
   `/work-os/agent-access`, which opens Settings in the employee view). In the
   desktop companion the panel is under **Settings → Session → Agent access**.
2. Create a token with a name (1–80 characters), the scopes you need, and an
   expiry (default 90 days; accepted range 1–365 days). Employee tokens default
   to `tasks:read`, `tasks:write`, and `progress:write`; `evidence:write` is
   opt-in. At least one scope is required, and scopes cannot be edited after
   creation.
3. Copy the secret immediately. It is shown once and stored only as a SHA-256
   hash. Revoke it at any time from the same panel.

Tokens are self-minted: every active member creates tokens for themselves, and
nobody can mint a token that acts as another person. The workspace's
`employee_companion` feature must be enabled. Each request rechecks active
membership, that feature, and the token's scopes. The secret starts with
`wos_agent_`. The API itself uses the bearer header; the examples and
`scripts/work-os-ledger.mjs` read the secret as `WORK_OS_API_TOKEN`, and
`WORK_OS_AGENT_TOKEN` remains a supported legacy alias.

## Scopes

| Scope | Default | Grants |
|---|---|---|
| `tasks:read` | yes | creation options, task list and change feed, task detail, activity |
| `tasks:write` | yes | create, update, complete, reopen, archive, delete, blockers |
| `progress:write` | yes | append progress notes |
| `evidence:write` | no | attach one completion evidence file |

`GET /me` works for any valid token regardless of scope, and
`GET /openapi.yaml` is public. A scope never implies another scope.

## Endpoints

Base URL: `https://app.wrazyhq.com/api/agent/v1`

| Method | Path | Scope |
|---|---|---|
| GET | `/me` | any valid token |
| GET | `/options` | `tasks:read` |
| GET | `/tasks` | `tasks:read` |
| POST | `/tasks` | `tasks:write` |
| GET | `/tasks/{taskId}` | `tasks:read` |
| PATCH | `/tasks/{taskId}` | `tasks:write` |
| DELETE | `/tasks/{taskId}` | `tasks:write` |
| POST | `/tasks/{taskId}/complete` | `tasks:write` |
| POST | `/tasks/{taskId}/reopen` | `tasks:write` |
| POST | `/tasks/{taskId}/progress` | `progress:write` |
| POST | `/tasks/{taskId}/evidence` | `evidence:write` |
| GET | `/tasks/{taskId}/activity` | `tasks:read` |
| POST | `/batch` | per operation |
| GET | `/openapi.yaml` | public |

The schema is the contract: `GET /openapi.yaml` or
`docs/openapi/work-os-agent-v1.yaml`.

`GET /options` returns the active projects available to the token and its own
person, so you never have to guess a `project_id` or `assignee_person_ids`
value. Top-level tasks default to the TASKS project; a subtask inherits its
parent's project. Assignment is self-only.

An omitted `assignee_person_ids` on create assigns the task to the token's own
person. Assignment through a token is self-only: an explicit list may name only
that same person, and an id for anyone else answers `400`. Send an empty list to
create an unassigned task. Handing work to a coworker is an employee-surface
action, never an agent one.

`GET /tasks` returns top-level tasks attributed to the token's person; subtasks
are returned by `GET /tasks/{taskId}`. A single-task lookup can also read work
the person assigned and a subtask whose active parent is accessible. Individual
lookups return `404` for a missing, deleted, or inaccessible task; pass
`include_archived=true` to read an archived task (deleted tombstones remain
`404`).

`DELETE /tasks/{taskId}?mode=archive|delete` removes a task and cascades to its
open subtasks. `archive` (the default) keeps it recoverable and reports
`archivedSubtasks`; `delete` tombstones it and reports `deletedSubtasks`.
Both are the employee record's own semantics, so a task already archived can
still be archived or deleted. Deleted tombstones remain visible in the change
feed when `include_archived=true`.

## Authentication

```bash
curl -s https://app.wrazyhq.com/api/agent/v1/me \
  -H "Authorization: Bearer wos_agent_…"
```

A token is bound to one organization, one person, and one user. A `404` means
the task is missing, deleted, archived for a lookup without
`include_archived=true`, or outside this token's visibility. A `403` can mean
the workspace feature is disabled (`feature_disabled`), the token lacks a scope
(`insufficient_scope`), or the action is denied on a visible task
(`forbidden`); scope and feature checks can run before the task lookup.

## Idempotency

Every write requires `Idempotency-Key` (1–160 characters; the evidence route
also accepts `idempotency_key` as a multipart form field). Non-5xx responses are
cached for 24 hours: the same key and body replays the stored response with
`Idempotent-Replay: true`; the same key with a different body answers
`409 idempotency_conflict`; a second request while the first is still applying
answers `409 idempotency_in_flight` with `Retry-After: 1`; a still-applying claim
older than 60 seconds can be reclaimed. 5xx responses are not cached.

Create is also protected at the row level: a retried create returns the same
task even if the first response was lost.

## Rate limits

120 requests and 20 writes per minute per token. A batch counts as one request
and one write. Over the limit answers `429 rate_limited` with `Retry-After`.

## Errors

```json
{ "error": "Task not found", "code": "not_found", "request_id": "…" }
```

Codes: `unauthorized`, `token_revoked`, `token_expired`, `insufficient_scope`,
`forbidden`, `not_found`, `validation_error`, `evidence_required`,
`evidence_conflict`, `idempotency_conflict`, `idempotency_in_flight`,
`rate_limited`, `file_too_large`, `unsupported_file_type`, `feature_disabled`,
`migration_required`, `internal_error`. The authoritative list is the guide's
error table and the OpenAPI `Error` schema.

## Walkthrough

```bash
BASE=https://app.wrazyhq.com/api/agent/v1
TOKEN=wos_agent_…

# 1. Create a task for yourself
curl -s -X POST "$BASE/tasks" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Idempotency-Key: create-1" \
  -H "Content-Type: application/json" \
  -d '{"name":"Ship the release","due_date":"2026-10-30"}'

# 2. Log progress
curl -s -X POST "$BASE/tasks/<taskId>/progress" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Idempotency-Key: progress-1" \
  -H "Content-Type: application/json" \
  -d '{"summary":"Smoke suite is green"}'

# 3. Attach evidence and complete in one call
curl -s -X POST "$BASE/tasks/<taskId>/evidence" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Idempotency-Key: evidence-1" \
  -F "file=@release-check.png" \
  -F "note=Signed build verified" \
  -F "complete=true"

# 4. Read the timeline
curl -s "$BASE/tasks/<taskId>/activity" \
  -H "Authorization: Bearer $TOKEN"

# 5. Replay a lost response
curl -s -X POST "$BASE/tasks" \
  -H "Authorization: Bearer $TOKEN" \
  -H "Idempotency-Key: create-1" \
  -H "Content-Type: application/json" \
  -d '{"name":"Ship the release","due_date":"2026-10-30"}'
# → the same task id, with Idempotent-Replay: true
```

## Change feed

`GET /tasks` returns top-level tasks attributed to the token's person. Without
`updated_since` it orders newest first; with `updated_since=<ISO>` it returns
rows updated after that timestamp in ascending order (create, update, complete,
reopen, archive, delete). Add `include_archived=true` to receive archived and
deleted tombstones with their status. The opaque `cursor` is tied to the
requested order; an invalid or mismatched cursor returns `400 validation_error`.
`limit` is 1–100 and defaults to 50. Evidence and progress notes do not move the
task row; read those through `/tasks/{taskId}/activity` (also `limit` 1–100,
default 50, opaque cursor, newest-first).

## Batch

`POST /batch` applies up to 20 operations (`create_task`, `update_task`,
`complete_task`, `reopen_task`, `log_progress`) under one outer
`Idempotency-Key`. Each operation derives its own key (`<key>:<index>`) and
reports `status: "applied" | "failed"`; a failed item does not roll back its
siblings, and a retry never duplicates an applied create or progress note. Task
operations need `tasks:write`, and `log_progress` needs `progress:write`. The
route checks each operation's scope per item: a missing per-item scope becomes a
failed result item in the HTTP 200 response rather than a top-level 403.

## Completion and evidence

A task with a non-empty `expected_outcome` or `definition_of_done` answers
`409 evidence_required` until completion evidence is attached. Attach first with
`POST /tasks/{taskId}/evidence` (REST defaults `complete` to true; send
`complete=false` to attach only). If completion fails after the upload, the
`502` response carries the saved evidence, so a retry only re-runs the
completion. Completing a parent closes its open subtasks first; reopening does
not reopen subtasks.

One non-empty file, up to 8 MiB (8,388,608 bytes), with an optional note up to
1,000 characters; file names are sanitized to 180 characters. Accepted types:
PNG, JPEG, WebP, PDF, DOC, DOCX, TXT, Markdown, CSV, ZIP, 7Z. The upload also
requires `evidence:write`; completing also requires `tasks:write`.

## MCP

The same token can drive an MCP client through
`https://app.wrazyhq.com/api/mcp`. The endpoint uses **stateless Streamable
HTTP** with JSON responses. It accepts only `POST`; `GET` and `DELETE` answer
`405`. It is not a second auth path: the bearer token, scopes, person, evidence
gate, rate limits, and provenance are the ones the REST surface already uses.

```ts
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";

const transport = new StreamableHTTPClientTransport(
  new URL("https://app.wrazyhq.com/api/mcp"),
  { requestInit: { headers: { Authorization: `Bearer ${process.env.WORK_OS_API_TOKEN}` } } },
);
const client = new Client({ name: "my-agent", version: "1.0.0" });
await client.connect(transport);

const { tools } = await client.listTools();
const result = await client.callTool({ name: "list_tasks", arguments: {} });
```

| Tool | Scope | Behavior |
|---|---|---|
| `list_tasks` | `tasks:read` | Person-scoped list and change feed (`updated_since`, `include_archived`, `limit`, `cursor`). |
| `get_task` | `tasks:read` | Task, subtasks, completion evidence, blockers. |
| `create_task` | `tasks:write` | Create for the token's person; TASKS by default. |
| `update_task` | `tasks:write` | Content, labels, priority, blockers, assignees, board group, subtask parent. No project moves. |
| `complete_task` | `tasks:write` | Completion with the evidence gate. |
| `log_progress` | `progress:write` | Employee-authored progress note; never completion proof. |
| `attach_evidence` | `evidence:write` | One base64 file, 8 MB max. `complete` defaults to `false`. |

`update_task` separates content from status work. Content fields (`name`,
`description`, dates, priority, labels, estimates, outcomes, `task_group_id`)
require edit control, which the task's assigner and administrators hold.
`blocked` and `blocked_reason` are status work: the task's assignee can record
or clear a blocker without edit control, while a person who neither holds nor
manages the task gets `403`.

`create_task`, `log_progress`, and `attach_evidence` accept an optional
`idempotency_key`; when omitted, the server derives a stable key from the tool
and its arguments, so identical create calls return the same task. Reusing an
explicit key with different arguments returns `idempotency_conflict`.
`update_task` and `complete_task` do not take an idempotency key. Tool failures
come back as `isError: true` with `{ error, code }`; a rate-limited result
includes `retry_after`. A revoked or expired token fails the connection with
`401`.

Rate limits are 120 requests and 20 writes per minute per token. POSTs must
send `Accept: application/json, text/event-stream` and
`Content-Type: application/json`; GET and DELETE answer `405`; requests
declaring a `Content-Length` above 12 MiB are rejected with `413`. Evidence is
standard padded base64; `attach_evidence`
returns `task: null` when `complete` is false. Passing `complete=true` also
requires the `tasks:write` scope.

`/api/mcp` is excluded from the cookie-session proxy's body buffer because a
base64 8 MB evidence file exceeds the 10 MB proxy limit; the route validates
its own bearer token.
