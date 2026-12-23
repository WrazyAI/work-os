import Link from "next/link";
import {
  AGENT_API_BASE_URL,
  AGENT_API_BATCH_MAX_OPERATIONS,
  AGENT_API_EVIDENCE_MAX_BYTES,
  AGENT_API_EVIDENCE_MAX_FILE_NAME,
  AGENT_API_EVIDENCE_MAX_NOTE,
  AGENT_API_IDEMPOTENCY_KEY_MAX,
  AGENT_API_IDEMPOTENCY_TTL_HOURS,
  AGENT_API_LLMS_PATH,
  AGENT_API_MCP_BODY_MAX_BYTES,
  AGENT_API_OPENAPI_URL,
  AGENT_API_PAGE_DEFAULT,
  AGENT_API_PAGE_MAX,
  AGENT_API_RATE_LIMIT_REQUESTS,
  AGENT_API_RATE_LIMIT_WRITES,
  AGENT_API_SCOPES,
  AGENT_API_TOKEN_DEFAULT_EXPIRY_DAYS,
  AGENT_API_TOKEN_ENV,
  AGENT_API_TOKEN_ENV_LEGACY,
  AGENT_API_TOKEN_MAX_EXPIRY_DAYS,
  AGENT_API_TOKEN_NAME_MAX,
  AGENT_API_TOKEN_PREFIX,
  AGENT_API_TOKEN_SETTINGS_PATH,
} from "../agent-api-docs";
import { getAgentApiRoleModel } from "../agent-api-roles";
import { prepareAgentQuickstart, prepareAgentReference } from "../agent-docs-data";
import CodeBlock from "./CodeBlock";
import CodeTabs from "./CodeTabs";
import CopyButton from "./CopyButton";
import CopyPrompt from "./CopyPrompt";
import EndpointReference from "./EndpointReference";
import GuideSection, { Callout } from "./GuideSection";
import { ErrorReference, EvidenceTypes, McpToolsReference, ScopeReference } from "./ReferenceTables";
import styles from "./ManualDocs.module.css";

function apiPath(url: string) {
  try {
    return new URL(url).pathname;
  } catch {
    return url;
  }
}

const DEFAULT_SCOPES = AGENT_API_SCOPES.filter((scope) => scope.default).map((scope) => scope.id);

const ERROR_ENVELOPE = `{
  "error": "Task not found",
  "code": "not_found",
  "request_id": "00000000-0000-4000-8000-000000000021"
}`;

const EVIDENCE_EXAMPLE = `curl --fail-with-body -X POST \\
  -H "Authorization: Bearer $${AGENT_API_TOKEN_ENV}" \\
  -H "Idempotency-Key: evidence-0001" \\
  -F "file=@release-check.png;type=image/png" \\
  -F "note=Signed build verified" \\
  -F "complete=true" \\
  "${AGENT_API_BASE_URL}/tasks/00000000-0000-4000-8000-000000000010/evidence"`;

const BATCH_EXAMPLE = `{
  "operations": [
    {
      "operation": "create_task",
      "name": "Ship the release notes",
      "due_date": "2026-09-30"
    },
    {
      "operation": "log_progress",
      "task_id": "00000000-0000-4000-8000-000000000010",
      "summary": "Smoke tests passed on staging."
    }
  ]
}`;

export default function EmployeeGuide({ initialOperation }: { initialOperation?: string | null }) {
  const model = getAgentApiRoleModel("employee");
  const quickstart = prepareAgentQuickstart("employee");
  const operations = prepareAgentReference("employee");

  return (
    <>
      <GuideSection
        id="overview"
        title="Overview"
        lead="The Employee Agent API lets an external agent act as one employee in one Work OS workspace. Use it to read assigned work, create or update tasks, log progress, attach completion evidence, replay changes, and connect through MCP."
      >
        <Callout title="Access boundary">
          <p>
            A <code>{AGENT_API_TOKEN_PREFIX}</code> token is bound to one organization, one person, and one user.
            Every request rechecks active membership, the workspace&apos;s <code>employee_companion</code> feature, and
            the token&apos;s scopes. The employee surface accepts only employee tokens; an administrator token is
            unknown here and answers <code>401</code>.
          </p>
        </Callout>
        <ol className={styles.jumpList}>
          <li>
            <a href="#get-token"><span>01</span> Create a <code>{AGENT_API_TOKEN_PREFIX}</code> token</a>
          </li>
          <li>
            <a href="#first-call"><span>02</span> Set <code>{AGENT_API_TOKEN_ENV}</code> and call <code>GET /me</code></a>
          </li>
          <li>
            <a href="#agent-setup"><span>03</span> Copy the setup prompt into your agent</a>
          </li>
          <li>
            <a href="#endpoints"><span>04</span> Find the endpoint you need</a>
          </li>
        </ol>
        <p>
          The surface is versioned in the path as <code>v1</code>. The canonical contract is the{" "}
          <a href={apiPath(AGENT_API_OPENAPI_URL)} target="_blank" rel="noreferrer">OpenAPI schema</a>, and the
          machine-readable instructions for agents are published at{" "}
          <a href={AGENT_API_LLMS_PATH}>{AGENT_API_LLMS_PATH}</a>.
        </p>
      </GuideSection>

      <GuideSection
        id="get-token"
        title="Get a token"
        lead="A token is self-minted and acts only as you. The token panel lists only tokens you created."
      >
        <ol className={styles.numberedSteps}>
          <li>
            <div>
              <h3>Open Settings → Agent access.</h3>
              <p>
                On the web, open <strong>Settings → Agent access</strong> from the employee workspace. In the desktop
                companion, open <strong>Settings → Session → Agent access</strong>. Sign-in is required.
              </p>
              <div className={styles.inlineActions}>
                <Link className={styles.actionButton} href={AGENT_API_TOKEN_SETTINGS_PATH} prefetch={false}>
                  Open Agent access <span aria-hidden="true">↗</span>
                </Link>
              </div>
            </div>
          </li>
          <li>
            <div>
              <h3>Name the token, choose an expiry, and select scopes.</h3>
              <p>
                Names are 1–{AGENT_API_TOKEN_NAME_MAX} characters. Expiry defaults to{" "}
                {AGENT_API_TOKEN_DEFAULT_EXPIRY_DAYS} days and accepts 1–{AGENT_API_TOKEN_MAX_EXPIRY_DAYS} days (the panel
                offers 30, 90, and 365). At least one scope is required. New tokens start with{" "}
                {DEFAULT_SCOPES.map((scope, index) => (
                  <span key={scope}>
                    {index === 0 ? " " : index === DEFAULT_SCOPES.length - 1 ? ", and " : ", "}
                    <code>{scope}</code>
                  </span>
                ))}{" "}
                selected; <code>evidence:write</code> is opt-in. Scopes cannot be edited after creation — create a new
                token and revoke the old one.
              </p>
            </div>
          </li>
          <li>
            <div>
              <h3>Copy the secret when it appears.</h3>
              <p>
                The secret is shown once and stored only as a SHA-256 hash. It starts with{" "}
                <code>{AGENT_API_TOKEN_PREFIX}</code>. Store it as <code>{AGENT_API_TOKEN_ENV}</code> outside source code
                and chat logs; <code>{AGENT_API_TOKEN_ENV_LEGACY}</code> is a legacy alias for existing scripts.
              </p>
            </div>
          </li>
          <li>
            <div>
              <h3>Revoke tokens you no longer need.</h3>
              <p>
                Revoke a token from the same panel. A revoked token answers <code>401 token_revoked</code>; an expired
                token answers <code>401 token_expired</code>. Every request also rechecks that your membership is still
                active and the workspace feature is enabled.
              </p>
            </div>
          </li>
        </ol>
        <Callout title="Feature prerequisite" tone="warn">
          <p>
            The workspace or your membership must have <code>employee_companion</code> enabled. Otherwise even a
            correctly scoped token answers <code>403 feature_disabled</code>. An administrator can enable it in
            Administration → Features.
          </p>
        </Callout>
      </GuideSection>

      <GuideSection
        id="first-call"
        title="First request"
        lead="Call GET /me before anything else. It proves the token and shows the workspace, person, scopes, and expiry."
      >
        <CodeTabs quickstart={quickstart} />
        <p>
          <code>GET /me</code> works for any valid employee token, including a token with only write scopes. The
          samples use synthetic identifiers; nothing is sent from this page. The API reads the bearer header — the
          environment-variable names in the examples are conventions, not a second authentication path.
        </p>
        <p>
          A successful response has <code>organization_id</code>, <code>person_id</code>, and a <code>token</code>{" "}
          object with <code>id</code>, <code>name</code>, <code>prefix</code>, <code>scopes</code>, and{" "}
          <code>expires_at</code>. The token secret is never returned.
        </p>
      </GuideSection>

      <GuideSection
        id="agent-setup"
        title="Set up your agent"
        lead="Give your coding agent one instruction. It points the agent at the public machine-readable guide, which covers token setup, the endpoint map, scope boundaries, retry rules, the evidence gate, and error handling."
      >
        <CopyPrompt role="employee" titleTag="h3" title="Copy the setup prompt" className={styles.guideCopyprompt} />
        <p>
          The prompt is copied directly to your clipboard and is not displayed here. It contains no token or
          workspace secret. If clipboard access is blocked, allow clipboard access for this page and try again.
        </p>
        <p>
          The same instructions are public for automation at <a href={AGENT_API_LLMS_PATH}>{AGENT_API_LLMS_PATH}</a>.
          Token creation remains in Settings.
        </p>
      </GuideSection>

      <GuideSection
        id="access"
        title="Access model"
        lead="Visibility and permission are separate checks. A task can be visible to the token's person without granting every action on it."
      >
        <h3>What the token resolves</h3>
        <p>
          The token acts as one employee in one organization. <code>GET /tasks</code> lists top-level tasks attributed
          to that person (for example, tasks assigned to them or attributed through their provider mapping). Subtasks
          are returned by <code>GET /tasks/{"{taskId}"}</code>. A task lookup by id can also address work the person
          assigned and a subtask whose active parent is accessible; parent visibility never grants mutation
          permission.
        </p>
        <h3>Assignment is self-only</h3>
        <p>
          Omitting <code>assignee_person_ids</code> on create assigns the task to the token&apos;s own person. An
          explicit list may name only that person; any other person id returns <code>400 validation_error</code>. An
          empty list creates unassigned work, which drops out of the assignee-scoped list but stays addressable by id
          because the token&apos;s person becomes its assigner. The same self-only rule applies on update; an empty list
          unassigns the task. Hand work to a coworker in the employee workspace, not through a token.
        </p>
        <h3>Archived tasks, deleted tombstones, and 404</h3>
        <p>
          An individual lookup hides archived tasks unless you pass <code>include_archived=true</code>; deleted
          tombstones stay <code>404</code>. The task list accepts <code>include_archived=true</code> to include archived
          rows and deleted tombstones with their status. <code>DELETE</code> with the default <code>mode=archive</code>{" "}
          keeps a task recoverable; <code>mode=delete</code> tombstones it. Both modes cascade to open subtasks. A task
          that is missing, deleted, archived for a lookup without <code>include_archived=true</code>, or outside the
          token&apos;s visibility answers <code>404 not_found</code>.
        </p>
        <Callout title="Do not equate 404 with authorization">
          <p>
            Authentication failures are <code>401</code>. A <code>403</code> can mean a disabled feature (
            <code>feature_disabled</code>), a missing scope (<code>insufficient_scope</code>), or a denied action on a
            visible task (<code>forbidden</code>). Scope and feature checks can run before the task lookup, so a{" "}
            <code>403</code> can arrive without confirming whether the task exists.
          </p>
        </Callout>
      </GuideSection>

      <GuideSection
        id="scopes"
        title="Scopes"
        lead="Select the smallest scope set that completes the job. Scopes are fixed at creation, and no scope implies another."
      >
        <ScopeReference role="employee" />
        <Callout title="Read-only tokens connect normally">
          <p>
            Writes return <code>403 insufficient_scope</code> over REST, or an MCP tool result with{" "}
            <code>isError: true</code> and <code>code: &quot;insufficient_scope&quot;</code> while the connection stays
            open. <code>tasks:write</code> does not grant reads, and <code>GET /me</code> plus the public OpenAPI schema
            work without a scope check.
          </p>
        </Callout>
        <p>
          Scopes are the first gate, not the only one. A visible task can still refuse an action with{" "}
          <code>403 forbidden</code> when the token&apos;s person does not hold the required task capability, and a
          completion that lacks required evidence answers <code>409 evidence_required</code> even with{" "}
          <code>tasks:write</code>.
        </p>
      </GuideSection>

      <GuideSection
        id="tasks"
        title="Tasks and change feed"
        lead="Tasks are the core resource. Lists are scoped to top-level work attributed to your person; detail and mutations preserve the employee permissions."
      >
        <h3>List, detail, and change feed</h3>
        <p>
          <code>GET /tasks</code> returns top-level tasks attributed to the token&apos;s person. Without{" "}
          <code>updated_since</code> it orders newest first; <code>updated_since</code> returns rows updated after the
          timestamp in ascending order for a change feed. Add <code>include_archived=true</code> to receive archived
          rows and deleted tombstones. <code>limit</code> is 1–{AGENT_API_PAGE_MAX} and defaults to{" "}
          {AGENT_API_PAGE_DEFAULT}; <code>cursor</code> is opaque and tied to the requested order. An invalid or
          mismatched cursor returns <code>400 validation_error</code>.
        </p>
        <p>
          <code>GET /tasks/{"{taskId}"}</code> returns the task, its active subtasks, completion evidence metadata, and
          blockers. <code>GET /tasks/{"{taskId}"}/activity</code> merges day events, evidence, and blockers newest
          first, also with <code>limit</code> 1–{AGENT_API_PAGE_MAX} (default {AGENT_API_PAGE_DEFAULT}) and an opaque
          cursor. Evidence and progress notes do not move the task row; read them through the timeline.
        </p>
        <h3>Create and update</h3>
        <p>
          <code>POST /tasks</code> requires <code>name</code> (up to 240 characters) and accepts description, start and
          due dates (YYYY-MM-DD), priority, labels, <code>story_points</code>, outcome fields, effort estimates, board
          group, parent, project, and self-only assignees. Top-level tasks default to the TASKS project; a subtask
          inherits its parent&apos;s project. <code>PATCH /tasks/{"{taskId}"}</code> updates content, labels, blockers,
          assignment, board group, or a subtask&apos;s parent; project moves are not supported.
        </p>
        <p>
          Content fields require edit control (the task&apos;s assigner or an administrator). The assignee can record
          or clear a blocker without edit control. Only subtasks can be moved to another parent, and an action denied
          on a visible task returns <code>403 forbidden</code>.
        </p>
        <h3>Complete and reopen</h3>
        <p>
          Completing a parent closes its open subtasks first; if a subtask cannot close, the parent stays open.
          Reopening a completed task does not reopen its subtasks. Archived tasks can be completed, deleted tombstones
          cannot. A task with a non-empty <code>expected_outcome</code> or <code>definition_of_done</code> requires
          completion evidence first and otherwise answers <code>409 evidence_required</code>.
        </p>
        <h3>Archive and delete</h3>
        <p>
          <code>DELETE /tasks/{"{taskId}"}</code> archives by default and reports <code>archivedSubtasks</code>.{" "}
          <code>?mode=delete</code> tombstones the task and its open subtasks and reports{" "}
          <code>deletedSubtasks</code>. Both responses include the task and <code>providerStatus</code>. A task already
          visible in the archive can still be archived or deleted; deleted tombstones disappear from individual
          lookups but remain in the change feed when <code>include_archived=true</code>.
        </p>
      </GuideSection>

      <GuideSection
        id="evidence"
        title="Progress and evidence"
        lead="Progress notes are context; completion evidence is a file. They are different records with different gates."
      >
        <h3>Progress notes</h3>
        <p>
          <code>POST /tasks/{"{taskId}"}/progress</code> requires <code>progress:write</code>. The body requires{" "}
          <code>summary</code> (1–2,000 characters) and accepts optional <code>title</code> and <code>url</code>. A
          progress note is additive, employee-authored context: it is never completion proof and cannot satisfy the
          evidence gate. The response is the stored progress evidence record.
        </p>
        <h3>Completion evidence</h3>
        <p>
          <code>POST /tasks/{"{taskId}"}/evidence</code> requires <code>evidence:write</code>. Send one non-empty
          multipart file in the <code>file</code> field, up to {AGENT_API_EVIDENCE_MAX_BYTES / (1024 * 1024)} MiB (
          {AGENT_API_EVIDENCE_MAX_BYTES.toLocaleString("en-US")} bytes), with an optional <code>note</code> up to{" "}
          {AGENT_API_EVIDENCE_MAX_NOTE.toLocaleString("en-US")} characters. File names are sanitized to{" "}
          {AGENT_API_EVIDENCE_MAX_FILE_NAME} characters. REST defaults <code>complete</code> to true; send{" "}
          <code>complete=false</code> to attach only. MCP defaults <code>complete</code> to false. Completing after
          attaching also requires <code>tasks:write</code>. Send <code>Idempotency-Key</code> as a header or{" "}
          <code>idempotency_key</code> as a form field.
        </p>
        <p className={styles.proseCodeLabel}>Accepted file types</p>
        <EvidenceTypes />
        <CodeBlock code={EVIDENCE_EXAMPLE} language="bash" label="Attach evidence and complete" />
        <p className={styles.codeCaption}>
          Example uses a synthetic task id. If the file is saved but completion fails, the <code>502</code> carries
          the saved evidence; retry the completion with the same key. A <code>502</code> is not cached by the
          idempotency layer.
        </p>
      </GuideSection>

      <GuideSection
        id="limits"
        title="Idempotency and limits"
        lead="Retries should be boring. Use one idempotency key per write and honor the rate limit."
      >
        <h3>Idempotency</h3>
        <p>
          Every REST write requires <code>Idempotency-Key</code> (1–{AGENT_API_IDEMPOTENCY_KEY_MAX} characters). The
          evidence route also accepts <code>idempotency_key</code> as a multipart form field. Non-5xx responses are
          cached for {AGENT_API_IDEMPOTENCY_TTL_HOURS} hours: the same key and body replays the stored response with{" "}
          <code>Idempotent-Replay: true</code>. The same key with a different body answers{" "}
          <code>409 idempotency_conflict</code>; a request still applying answers{" "}
          <code>409 idempotency_in_flight</code> with <code>Retry-After: 1</code>; a stale claim older than 60 seconds
          can be reclaimed. 5xx responses are not cached. A retried create also reconciles at the row level, so a lost
          response returns the same task.
        </p>
        <h3>Rate limits</h3>
        <p>
          Each token can make {AGENT_API_RATE_LIMIT_REQUESTS} requests per minute, including at most{" "}
          {AGENT_API_RATE_LIMIT_WRITES} writes. A batch counts as one request and one write. MCP write tools spend the
          same budget. Over the limit answers <code>429 rate_limited</code> with <code>Retry-After</code> seconds.
        </p>
        <h3>Pagination</h3>
        <p>
          Task and activity lists accept <code>limit</code> 1–{AGENT_API_PAGE_MAX} (default {AGENT_API_PAGE_DEFAULT};
          non-numeric values fall back and out-of-range values clamp) and an opaque <code>cursor</code>. Task cursors
          are bound to the requested order; an invalid or mismatched cursor returns <code>400 validation_error</code>.
          Activity cursors are passed back unchanged; omit the cursor when <code>cursor.next</code> is null.
        </p>
        <Callout title="Safe retry pattern">
          <ol className={styles.tightList}>
            <li>Call <code>GET /me</code> and read the task before changing it.</li>
            <li>Send a unique idempotency key and body for the write.</li>
            <li>On a network error or 5xx, retry the same key and body; report the <code>request_id</code> if it persists.</li>
            <li>On 429, wait for <code>Retry-After</code>; on 409 <code>evidence_required</code>, attach evidence first.</li>
            <li>Do not retry a 404 unchanged.</li>
          </ol>
        </Callout>
      </GuideSection>

      <GuideSection
        id="batch"
        title="Batch operations"
        lead="Apply up to 20 task operations in one request without turning them into a transaction."
      >
        <p>
          <code>POST /batch</code> accepts an <code>operations</code> array of 1–{AGENT_API_BATCH_MAX_OPERATIONS}{" "}
          operations: <code>create_task</code>, <code>update_task</code>, <code>complete_task</code>,{" "}
          <code>reopen_task</code>, or <code>log_progress</code>. Each item is an object with <code>operation</code>{" "}
          plus the same operation-specific fields as the matching REST body; non-create operations also require{" "}
          <code>task_id</code>. One outer <code>Idempotency-Key</code> covers the batch and caches its non-5xx
          response; <code>create_task</code> and <code>log_progress</code> also receive per-item keys
          (<code>&lt;key&gt;:&lt;index&gt;</code>) so a retry never duplicates applied work.
        </p>
        <CodeBlock code={BATCH_EXAMPLE} language="json" label="Batch request body" />
        <p className={styles.codeCaption}>Example task id is synthetic.</p>
        <p>
          Task operations need <code>tasks:write</code>; <code>log_progress</code> needs{" "}
          <code>progress:write</code>. The route accepts any valid token and checks each operation&apos;s scope per
          item: a missing per-item scope becomes a failed result item in the HTTP 200 response, not a top-level 403.
          Each result reports <code>status: &quot;applied&quot; | &quot;failed&quot;</code>, with an <code>id</code> or{" "}
          <code>error</code>; a failed item does not roll back its siblings, and a retry never duplicates an applied
          create or progress note.
        </p>
      </GuideSection>

      <EndpointReference
        role="employee"
        operations={operations}
        baseUrl={AGENT_API_BASE_URL}
        initialOperation={initialOperation}
        mode="guide"
      />

      <GuideSection
        id="errors"
        title="Errors"
        lead="Use the stable code to choose recovery. Every REST error returns an error message, a stable code, and a request id."
      >
        <CodeBlock code={ERROR_ENVELOPE} language="json" label="Error envelope" />
        <ErrorReference role="employee" />
        <Callout title="403 is not the same thing as 404" tone="warn">
          <p>
            <code>401</code> is authentication (<code>unauthorized</code>, <code>token_revoked</code>,{" "}
            <code>token_expired</code>). <code>403</code> can be a disabled feature (<code>feature_disabled</code>), a
            missing scope (<code>insufficient_scope</code>), or a denied action (<code>forbidden</code>); scope and
            feature checks can run before the task lookup. <code>404 not_found</code> covers a missing, deleted,
            archived-without-<code>include_archived=true</code>, or inaccessible task. Include the{" "}
            <code>request_id</code> when reporting a 5xx, and retry 5xx writes with the same key and body.
          </p>
        </Callout>
      </GuideSection>

      <GuideSection
        id="mcp"
        title="MCP integration"
        lead="MCP uses the same token, scopes, person, evidence gate, rate limits, and provenance as REST. It is one connection path, not a second credential."
      >
        <div className={styles.endpointBar}>
          <div>
            <span className={styles.endpointBarLabel}>MCP endpoint</span>
            <code>{model.mcpUrl}</code>
          </div>
          <div className={styles.endpointBarActions}>
            <span className={styles.scopeBadge}>POST only</span>
            <CopyButton
              text={model.mcpUrl}
              label="Copy MCP endpoint URL"
              idleLabel="Copy MCP URL"
              copiedLabel="✓ Copied"
              errorLabel="Copy failed"
              variant="link"
              successAnnouncement="MCP endpoint URL copied to the clipboard."
            />
          </div>
        </div>
        <p>
          The endpoint is stateless Streamable HTTP with JSON responses. Send <code>POST</code> only with{" "}
          <code>Accept: application/json, text/event-stream</code> and{" "}
          <code>Content-Type: application/json</code>; <code>GET</code> and <code>DELETE</code> return{" "}
          <code>405</code>. Requests declaring a <code>Content-Length</code> above{" "}
          {AGENT_API_MCP_BODY_MAX_BYTES / (1024 * 1024)} MiB are rejected with <code>413</code>. A revoked
          or expired token fails the connection with <code>401</code>. Tool failures arrive as{" "}
          <code>isError: true</code> results with the same error codes while the connection stays open.
        </p>
        <McpToolsReference role="employee" />
        <p>
          <code>create_task</code>, <code>log_progress</code>, and <code>attach_evidence</code> accept an optional{" "}
          <code>idempotency_key</code> (1–160 characters). When omitted, the server derives a stable key from the tool
          and its arguments. <code>update_task</code> and <code>complete_task</code> do not take an idempotency key.{" "}
          <code>attach_evidence</code> sends one padded base64 file and defaults <code>complete</code> to{" "}
          <code>false</code>; passing <code>complete=true</code> also requires <code>tasks:write</code>.
        </p>
        <Callout title="Read-only tokens stay connected">
          <p>
            Read tools work within <code>tasks:read</code>. Write tool calls return{" "}
            <code>isError: true</code> with <code>code: &quot;insufficient_scope&quot;</code>; the MCP connection stays
            open. A rate-limited tool result includes <code>retry_after</code>.
          </p>
        </Callout>
      </GuideSection>
    </>
  );
}
