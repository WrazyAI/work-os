import {
  ADMIN_AGENT_API_SETTINGS_PATH,
  ADMIN_AGENT_API_TASK_PAGE_DEFAULT,
  ADMIN_AGENT_API_TASK_PAGE_MAX,
  ADMIN_AGENT_API_TOKEN_ENV,
  ADMIN_AGENT_API_TOKEN_PREFIX,
  AGENT_API_EVIDENCE_MAX_BYTES,
  AGENT_API_EVIDENCE_MAX_FILE_NAME,
  AGENT_API_EVIDENCE_MAX_NOTE,
  AGENT_API_IDEMPOTENCY_KEY_MAX,
  AGENT_API_IDEMPOTENCY_TTL_HOURS,
  AGENT_API_MCP_BODY_MAX_BYTES,
  AGENT_API_PAGE_DEFAULT,
  AGENT_API_PAGE_MAX,
  AGENT_API_PREVIEW_TTL_MINUTES,
  AGENT_API_RATE_LIMIT_REQUESTS,
  AGENT_API_RATE_LIMIT_WRITES,
  AGENT_API_TOKEN_DEFAULT_EXPIRY_DAYS,
  AGENT_API_TOKEN_MAX_EXPIRY_DAYS,
  AGENT_API_TOKEN_NAME_MAX,
} from "../agent-api-docs";
import { getAgentApiRoleModel } from "../agent-api-roles";
import { prepareAgentQuickstart, prepareAgentReference } from "../agent-docs-data";
import WorkOsViewModeForm from "../WorkOsViewModeForm";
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

const PREVIEW_EXAMPLE = `{
  "id": "00000000-0000-4000-8000-000000000014",
  "action": "task.archive",
  "summary": "Archive Ship the release notes",
  "changes": [
    { "field": "status", "from": "active", "to": "archived" }
  ],
  "warnings": ["This also archives 1 subtask."],
  "state": { "status": "active", "completed": false },
  "expiresAt": "2026-09-30T14:20:00.000Z"
}`;

const ERROR_ENVELOPE = `{
  "error": "The target changed after this preview was created; create a new preview",
  "code": "preview_stale",
  "request_id": "00000000-0000-4000-8000-000000000021",
  "current_state": { "status": "active", "completed": false }
}`;

const EVIDENCE_EXAMPLE = `curl --fail-with-body -X POST \\
  -H "Authorization: Bearer $${ADMIN_AGENT_API_TOKEN_ENV}" \\
  -H "Idempotency-Key: evidence-0001" \\
  -F "file=@review-bundle.zip;type=application/zip" \\
  -F "note=Release artifacts attached" \\
  "https://app.wrazyhq.com/api/agent/admin/v1/tasks/00000000-0000-4000-8000-000000000010/evidence"`;

export default function AdminGuide({ initialOperation }: { initialOperation?: string | null }) {
  const model = getAgentApiRoleModel("admin");
  const quickstart = prepareAgentQuickstart("admin");
  const operations = prepareAgentReference("admin");

  return (
    <>
      <GuideSection
        id="overview"
        title="Overview"
        lead="The Administrator Agent API gives an external agent organization-wide reads for one workspace and previews consequential changes for explicit administrator approval."
      >
        <Callout title="Access boundary">
          <p>
            A <code>{ADMIN_AGENT_API_TOKEN_PREFIX}</code> token is bound to one organization and to the administrator
            who minted it. It never impersonates a member. Every authenticated call rechecks the minting user&apos;s
            administrator role, both required workspace features, and the token&apos;s scopes. Reads can span the
            organization within the token&apos;s scopes. Employee tokens are unknown on this surface and answer{" "}
            <code>401</code>.
          </p>
        </Callout>
        <Callout title="Write boundary" tone="warn">
          <p>
            Consequential task changes and end-of-day review decisions return <code>202</code> with a preview. Only{" "}
            <code>POST /previews/{"{previewId}"}/confirm</code>, using the same token and the stored action&apos;s write
            scope, applies the preview — exactly once. Progress notes and evidence are additive writes and post
            directly with <code>201</code>. An agent must show the preview and get explicit administrator approval
            before confirming; it must never auto-confirm.
          </p>
        </Callout>
        <ol className={styles.jumpList}>
          <li>
            <a href="#get-token"><span>01</span> Create a <code>{ADMIN_AGENT_API_TOKEN_PREFIX}</code> token</a>
          </li>
          <li>
            <a href="#first-call"><span>02</span> Set <code>{ADMIN_AGENT_API_TOKEN_ENV}</code> and call <code>GET /me</code></a>
          </li>
          <li>
            <a href="#agent-setup"><span>03</span> Copy the setup prompt into your agent</a>
          </li>
          <li>
            <a href="#preview-confirm"><span>04</span> Understand preview and confirmation</a>
          </li>
        </ol>
        <p>
          The surface is versioned in the path as <code>v1</code>. The canonical contract is the{" "}
          <a href={apiPath(model.openapiUrl)} target="_blank" rel="noreferrer">OpenAPI schema</a>; machine-readable
          instructions are published at{" "}
          <a href={model.llmsPath}>{model.llmsPath}</a>.
        </p>
      </GuideSection>

      <GuideSection
        id="get-token"
        title="Get a token"
        lead="Admin tokens are minted by an administrator for their own integrations. They read across the organization within their scopes."
      >
        <ol className={styles.numberedSteps}>
          <li>
            <div>
              <h3>Open Administration → Settings → Agent access.</h3>
              <p>
                The workspace needs both <strong>Admin agent API</strong> and <strong>Employee companion</strong>{" "}
                enabled. In the desktop companion, open Settings → Session → Agent access from the administration
                workspace. The button below switches the web console to the administration view before opening
                settings.
              </p>
              <div className={styles.inlineActions}>
                <WorkOsViewModeForm
                  mode="admin"
                  next={ADMIN_AGENT_API_SETTINGS_PATH}
                  formClassName={styles.inlineForm}
                  buttonClassName={styles.actionButton}
                  ariaLabel="Open Administration settings in the administrator view"
                >
                  Open Administration settings <span aria-hidden="true">↗</span>
                </WorkOsViewModeForm>
              </div>
            </div>
          </li>
          <li>
            <div>
              <h3>Name the token, choose an expiry, and select scopes.</h3>
              <p>
                Names are 1–{AGENT_API_TOKEN_NAME_MAX} characters. Expiry defaults to{" "}
                {AGENT_API_TOKEN_DEFAULT_EXPIRY_DAYS} days and accepts 1–{AGENT_API_TOKEN_MAX_EXPIRY_DAYS} days. At
                least one scope is required. Read scopes are selected by default; <code>tasks:write</code> and{" "}
                <code>eods:review</code> are opt-in. Scopes cannot be edited after creation — create a new token and
                revoke the old one.
              </p>
            </div>
          </li>
          <li>
            <div>
              <h3>Copy the secret when it appears.</h3>
              <p>
                The secret is shown once and stored only as a SHA-256 hash. It starts with{" "}
                <code>{ADMIN_AGENT_API_TOKEN_PREFIX}</code>. Store it as{" "}
                <code>{ADMIN_AGENT_API_TOKEN_ENV}</code> outside source code, logs, and chat messages.
              </p>
            </div>
          </li>
          <li>
            <div>
              <h3>Manage and revoke only your own tokens.</h3>
              <p>
                The panel lists tokens minted by your administrator account. Revoking a token takes effect on the next
                request. If your administrator role is removed, requests answer <code>403 forbidden</code>; an expired
                or revoked token answers <code>401 token_expired</code> or <code>401 token_revoked</code>.
              </p>
            </div>
          </li>
        </ol>
        <Callout title="Feature prerequisites" tone="warn">
          <p>
            Both <code>admin_agent_api</code> and <code>employee_companion</code> must be enabled for the organization.
            If either is off, token creation and authenticated calls answer <code>403 feature_disabled</code>. Both
            flags and the administrator role are rechecked on every call, not only when the token is minted.
          </p>
        </Callout>
      </GuideSection>

      <GuideSection
        id="first-call"
        title="First request"
        lead="Call GET /me first. It proves the token and shows the organization, administrator identity, person mapping, scopes, and expiry."
      >
        <CodeTabs quickstart={quickstart} />
        <p>
          <code>GET /me</code> works for any valid admin token regardless of its scopes. The response includes{" "}
          <code>organization_id</code>, <code>user_id</code>, <code>role</code> (<code>admin</code>), nullable{" "}
          <code>person_id</code>, and the token metadata (<code>id</code>, <code>name</code>, <code>prefix</code>,{" "}
          <code>scopes</code>, <code>expires_at</code>). An unmapped administrator token has{" "}
          <code>person_id: null</code>. The secret is never returned. The samples use synthetic identifiers and send
          nothing from this page.
        </p>
      </GuideSection>

      <GuideSection
        id="agent-setup"
        title="Set up your agent"
        lead="Give your coding agent one instruction. It points the agent at the public administrator instructions, which cover token setup, scopes, preview and confirmation, direct writes, limits, errors, and MCP."
      >
        <CopyPrompt role="admin" titleTag="h3" title="Copy the setup prompt" className={styles.guideCopyprompt} />
        <p>
          The prompt is copied directly to your clipboard and is not displayed here. It contains no token or workspace
          secret. If clipboard access is blocked, allow clipboard access for this page and try again.
        </p>
        <p>
          The same instructions are public for automation at <a href={model.llmsPath}>{model.llmsPath}</a>.
          Token creation remains in Administration → Settings → Agent access.
        </p>
      </GuideSection>

      <GuideSection
        id="scopes"
        title="Scopes"
        lead="Admin scopes are independent. A read scope never implies a write, and eods:read never implies eods:review."
      >
        <ScopeReference role="admin" />
        <p>
          <code>people:read</code> covers the directory and the active project list. <code>tasks:read</code> covers
          task lists, detail, activity, and authenticated evidence downloads. <code>eods:read</code> covers submitted
          reports and their versions; <code>eods:review</code> is a separate opt-in scope for decisions.{" "}
          <code>records:read</code> covers the cross-person record projection, and <code>insights:read</code> covers
          the overview and deterministic insights. <code>tasks:write</code> covers task previews and confirmations,
          plus direct progress notes and evidence uploads.
        </p>
        <p>
          The generic preview endpoints (<code>/previews</code>, <code>/previews/{"{previewId}"}</code>, and{" "}
          <code>/previews/{"{previewId}"}/confirm</code>) authorize the stored action&apos;s own write scope:{" "}
          <code>tasks:write</code> for task actions and <code>eods:review</code> for <code>eod.review</code>.
        </p>
        <Callout title="Scope refusals">
          <p>
            A missing scope returns <code>403 insufficient_scope</code> over REST, or an MCP tool result with{" "}
            <code>isError: true</code> and the same code while the connection stays open. A token missing{" "}
            <code>tasks:write</code> can still call reads within its read scopes; it cannot create task previews or
            direct writes.
          </p>
        </Callout>
      </GuideSection>

      <GuideSection
        id="preview-confirm"
        title="Preview and confirmation"
        lead="Consequential writes are described first and applied only after explicit approval. Additive writes take effect immediately."
      >
        <h3>What returns a preview (202)</h3>
        <p>
          Task creation, content updates, assignment changes, moves, completion and reopening, archiving and deletion,
          and EOD review decisions return <code>202</code> with a preview. The typed routes and the generic{" "}
          <code>POST /previews</code> route all create a stored preview; a preview never writes to the target. A
          preview includes <code>id</code>, <code>action</code>, <code>summary</code>, <code>changes</code>,{" "}
          <code>warnings</code>, <code>state</code>, and <code>expiresAt</code>, and expires at most{" "}
          {AGENT_API_PREVIEW_TTL_MINUTES} minutes after creation.
        </p>
        <CodeBlock code={PREVIEW_EXAMPLE} language="json" label="Example preview (202)" />
        <h3>What writes directly (201)</h3>
        <p>
          Progress notes (<code>POST /tasks/{"{taskId}"}/progress</code>) and completion evidence (
          <code>POST /tasks/{"{taskId}"}/evidence</code>) are additive, audited writes that require{" "}
          <code>tasks:write</code> and post directly with <code>201</code>; neither needs a preview. Evidence can
          satisfy a completion gate, but admin evidence never completes the task — completion still needs a{" "}
          <code>task.complete</code> preview and confirmation.
        </p>
        <h3>Approve, then confirm</h3>
        <p>
          Show the administrator the preview&apos;s summary, changes, and warnings before recommending confirmation.
          Never confirm implicitly, before explicit approval, or with a different token. Confirm with{" "}
          <code>POST /previews/{"{previewId}"}/confirm</code> using the same token that created the preview and the
          stored action&apos;s write scope. A confirm is a write and requires its own{" "}
          <code>Idempotency-Key</code>, while the preview ID is the canonical one-time execution key: confirming the
          same preview again returns the stored result with <code>Idempotent-Replay: true</code> instead of writing
          twice.
        </p>
        <p>
          A stale target answers <code>409 preview_stale</code> with <code>current_state</code> and writes nothing;
          create a fresh preview and get approval again. A concurrent confirm answers{" "}
          <code>409 preview_in_flight</code> with <code>Retry-After: 1</code>. An expired preview answers{" "}
          <code>410 preview_expired</code>. A missing preview, a preview from another organization, or a preview owned
          by another token answers <code>404 preview_not_found</code>.
        </p>
        <Callout title="Previews are token-bound" tone="warn">
          <p>
            A preview created by one admin token cannot be read or confirmed by another token, even in the same
            organization. Creation with the same <code>Idempotency-Key</code>, action, and payload replays the same
            preview; reusing the key for a different preview returns <code>409 idempotency_conflict</code>.
          </p>
        </Callout>
      </GuideSection>

      <GuideSection
        id="tasks"
        title="Task actions"
        lead="Task endpoints cover cross-person reads, previewed changes, and two additive direct writes."
      >
        <h3>Read tasks</h3>
        <p>
          <code>GET /tasks</code> filters across the organization. <code>person_ids</code> is comma-separated, at most
          20 ids; an absent parameter reads every active person and an explicitly empty one returns no rows.{" "}
          <code>q</code> searches title, description, and project name (up to 200 characters). <code>status</code>{" "}
          defaults to <code>active</code> and can be <code>archived</code> or <code>deleted</code>;{" "}
          <code>completed</code>, <code>overdue</code>, <code>project_id</code>, <code>due_from</code>, and{" "}
          <code>due_to</code> narrow further. <code>overdue</code> compares the effective due date (recorded due date,
          otherwise created + one day) with the administrator&apos;s local today. <code>updated_since</code> returns
          rows updated at or after the timestamp in ascending change-feed order. <code>limit</code> is 1–
          {ADMIN_AGENT_API_TASK_PAGE_MAX} (default {ADMIN_AGENT_API_TASK_PAGE_DEFAULT}); a cursor is bound to the filters
          and answers <code>422 invalid_cursor</code> when stale or mismatched. Tasks carry capability flags.
        </p>
        <p>
          <code>GET /tasks/{"{taskId}"}</code> returns the task, subtasks, and completion evidence. Archived work stays
          readable; missing, deleted, and cross-organization tasks all answer <code>404</code>. Evidence metadata in
          task detail follows the shared task-detail shape and may carry the employee workspace URL; with an admin
          bearer token, download the file through <code>GET /evidence/{"{evidenceId}"}/file</code>.{" "}
          <code>GET /tasks/{"{taskId}"}/activity</code> returns the merged newest-first timeline (day events, evidence,
          and blockers) with <code>limit</code> 1–{AGENT_API_PAGE_MAX} (default {AGENT_API_PAGE_DEFAULT}) and an opaque
          cursor. The evidence file route downloads an authorized file with private, no-store caching; readable media
          stays inline and containers download.
        </p>
        <h3>Previewed task actions</h3>
        <div className={styles.definitionList}>
          <div>
            <h4>Create, update, assign</h4>
            <p>
              <code>POST /tasks</code> creates a preview for a task with active organization assignees (up to 50); omit
              assignees or send an empty list for unassigned work. <code>PATCH /tasks/{"{taskId}"}</code> previews
              content, dates, priority, labels, outcomes, estimates, board group, assignees, or blockers. It cannot move
              a parent (use <code>/move</code>) or change lifecycle. <code>POST /tasks/{"{taskId}"}/assign</code>{" "}
              accepts <code>mode</code> (<code>replace</code>, <code>add</code>, <code>remove</code>) and{" "}
              <code>person_ids</code>; the preview resolves the final list once and confirm applies that exact list.
            </p>
          </div>
          <div>
            <h4>Move, complete, reopen</h4>
            <p>
              <code>POST /tasks/{"{taskId}"}/move</code> previews moving a subtask under a new top-level parent and warns
              when the source is not a subtask, the new parent is not top-level, or projects differ.{" "}
              <code>/complete</code> and <code>/reopen</code> preview lifecycle changes and warn if the task is already
              in that state, archived or deleted, or missing required completion evidence. Completion still enforces
              the evidence gate on confirm and answers <code>409 evidence_required</code> until evidence is attached.
            </p>
          </div>
          <div>
            <h4>Archive and delete</h4>
            <p>
              <code>DELETE /tasks/{"{taskId}"}?mode=archive|delete</code> (mode defaults to <code>archive</code> and can
              also be sent in the body) previews removal. Both modes cascade to subtasks, and the preview warns with the
              count. Confirm archives or tombstones the task; deleted tombstones are no longer readable by id.
            </p>
          </div>
        </div>
        <h3>Direct task writes</h3>
        <p>
          <code>POST /tasks/{"{taskId}"}/progress</code> appends an audited progress note directly (201). Only{" "}
          <code>summary</code> (1–2,000 characters) and optional <code>title</code> (up to 240 characters) are
          accepted; other fields such as <code>url</code> are refused. A note is never completion proof.
        </p>
        <p>
          <code>POST /tasks/{"{taskId}"}/evidence</code> attaches one completion file directly (201) with{" "}
          <code>tasks:write</code>. Use one non-empty multipart <code>file</code>, up to{" "}
          {AGENT_API_EVIDENCE_MAX_BYTES / (1024 * 1024)} MiB, an optional <code>note</code> up to{" "}
          {AGENT_API_EVIDENCE_MAX_NOTE.toLocaleString("en-US")} characters, and an{" "}
          <code>Idempotency-Key</code> header or <code>idempotency_key</code> form field. File names are sanitized to{" "}
          {AGENT_API_EVIDENCE_MAX_FILE_NAME} characters. There is no <code>complete</code> field on the admin upload.
        </p>
        <p className={styles.proseCodeLabel}>Accepted file types</p>
        <EvidenceTypes />
        <CodeBlock code={EVIDENCE_EXAMPLE} language="bash" label="Attach admin completion evidence" />
        <p className={styles.codeCaption}>Example task id is synthetic.</p>
      </GuideSection>

      <GuideSection
        id="eods"
        title="End-of-day reports"
        lead="Submitted end-of-day reports are readable across the organization and can be approved or rejected through a preview."
      >
        <h3>Read submitted reports</h3>
        <p>
          <code>GET /eods</code> lists submitted reports only; drafts remain private. Filters include{" "}
          <code>person_ids</code> (at most 20; absent reads the whole organization, empty reads nobody),{" "}
          <code>q</code> over titles and submitted text, <code>status</code> (<code>pending_review</code>,{" "}
          <code>approved</code>, <code>rejected</code>), inclusive <code>from</code> and <code>to</code> dates,{" "}
          <code>limit</code> 1–{AGENT_API_PAGE_MAX} (default {AGENT_API_PAGE_DEFAULT}), and a filter-bound cursor. The
          response includes <code>eods</code>, <code>counts</code> per status, <code>total</code>, and{" "}
          <code>cursor</code>. Counts honor person, date, and text filters but ignore the status filter so the backlog
          stays visible.
        </p>
        <p>
          <code>GET /eods/{"{reportId}"}</code> returns one report with <code>markdown</code>,{" "}
          <code>submittedMarkdown</code>, <code>managerNotes</code>, <code>reviewedBy</code>, <code>metrics</code>,{" "}
          <code>missingEvidence</code>, and its version history. Version history includes the employee submission and
          manager edits; pre-submission drafts are excluded. A missing or cross-organization id is <code>404</code>.
        </p>
        <h3>Review decisions</h3>
        <p>
          <code>POST /eods/{"{reportId}"}/review</code> requires <code>eods:review</code> and returns{" "}
          <code>202</code> with a preview. Send <code>status</code> (<code>approved</code> or <code>rejected</code>)
          and optional <code>manager_notes</code> or <code>markdown</code>, each up to 20,000 characters. Sending{" "}
          <code>markdown</code> replaces the employee&apos;s submitted text with a manager edit, and the preview warns
          about that. The preview also warns about self-review and non-pending reports.
        </p>
        <p>
          Confirm applies the decision once. Only a <code>pending_review</code> report can be decided; a concurrent or
          repeated decision after it changed answers <code>409 report_not_pending</code>. An administrator cannot
          review their own report; that is verified from the resolved reviewer person on confirm and answered with{" "}
          <code>403 forbidden</code>.
        </p>
        <Callout title="Self-review is refused" tone="warn">
          <p>
            A preview for your own report still warns and can be created, but confirming it is refused. Ask another
            administrator to review the report.
          </p>
        </Callout>
      </GuideSection>

      <GuideSection
        id="limits"
        title="Idempotency and limits"
        lead="Use one key per write, respect the token budget, and pass cursors back unchanged."
      >
        <h3>Idempotency and replay</h3>
        <p>
          Every REST write requires <code>Idempotency-Key</code> (1–{AGENT_API_IDEMPOTENCY_KEY_MAX} characters).
          Preview creation with the same key, action, target, and payload replays the same preview; a different
          preview under that key returns <code>409 idempotency_conflict</code>. Confirm requires its own key, but the
          preview id is the one-time replay key: a later confirm returns the stored result with{" "}
          <code>Idempotent-Replay: true</code>. Progress notes and evidence use a{" "}
          {AGENT_API_IDEMPOTENCY_TTL_HOURS}-hour response cache: the same key and body replays the stored response with{" "}
          <code>Idempotent-Replay: true</code>, a different body returns <code>409 idempotency_conflict</code>, and a
          request still applying returns <code>409 idempotency_in_flight</code> with <code>Retry-After: 1</code>. 5xx
          responses are not cached.
        </p>
        <h3>Rate limits</h3>
        <p>
          Each token can make {AGENT_API_RATE_LIMIT_REQUESTS} requests per minute, including at most{" "}
          {AGENT_API_RATE_LIMIT_WRITES} writes. Preview creation, confirmations, progress notes, and evidence uploads
          spend the write budget; the MCP surface shares the same buckets. Over the limit answers{" "}
          <code>429 rate_limited</code> with <code>Retry-After</code> seconds.
        </p>
        <h3>Pagination and cursors</h3>
        <p>
          <code>GET /people</code>, <code>GET /eods</code>, and <code>GET /tasks/{"{taskId}"}/activity</code> accept{" "}
          <code>limit</code> 1–{AGENT_API_PAGE_MAX} (default {AGENT_API_PAGE_DEFAULT}); <code>GET /tasks</code> accepts
          1–{ADMIN_AGENT_API_TASK_PAGE_MAX} (default {ADMIN_AGENT_API_TASK_PAGE_DEFAULT}). Non-numeric limits fall back
          and out-of-range values clamp. Task, EOD, and record cursors are bound to their filter sets and answer{" "}
          <code>422 invalid_cursor</code> when malformed or stale; a malformed people cursor answers{" "}
          <code>400 validation_error</code>. Activity cursors are opaque and are returned unchanged. For records,{" "}
          <code>from</code> and <code>to</code> are inclusive calendar dates supplied together, windows are limited to
          31 local days and default to the last 7 days per person; <code>person_ids</code> accepts at most 20 ids and{" "}
          <code>sources</code> 1–5 values.
        </p>
        <h3>Evidence limits</h3>
        <p>
          One non-empty file up to {AGENT_API_EVIDENCE_MAX_BYTES / (1024 * 1024)} MiB (
          {AGENT_API_EVIDENCE_MAX_BYTES.toLocaleString("en-US")} bytes), optional note up to{" "}
          {AGENT_API_EVIDENCE_MAX_NOTE.toLocaleString("en-US")} characters, and sanitized file names up to{" "}
          {AGENT_API_EVIDENCE_MAX_FILE_NAME} characters. On MCP, the 8 MiB limit is measured before base64 encoding and
          request bodies are capped at {AGENT_API_MCP_BODY_MAX_BYTES / (1024 * 1024)} MiB.
        </p>
      </GuideSection>

      <EndpointReference
        role="admin"
        operations={operations}
        baseUrl={model.baseUrl}
        initialOperation={initialOperation}
        mode="guide"
      />

      <GuideSection
        id="errors"
        title="Errors"
        lead="Use the stable code to choose recovery. Every REST error returns an error message, code, and request id."
      >
        <CodeBlock code={ERROR_ENVELOPE} language="json" label="Error envelope (preview_stale example)" />
        <ErrorReference role="admin" />
        <Callout title="Error boundaries" tone="warn">
          <ul className={styles.tightList}>
            <li>
              <code>401</code> means a missing, unknown, revoked, or expired admin token (an employee token is unknown
              here).
            </li>
            <li>
              <code>403</code> can mean the user is no longer an administrator, a feature is disabled, or the token is
              missing the scope; role, feature, and scope checks can run before a record lookup.
            </li>
            <li>
              <code>404</code> hides missing, cross-organization, and deleted records; previews from other tokens also
              return <code>404 preview_not_found</code>.
            </li>
            <li>
              <code>409</code> covers stale or in-flight previews, idempotency conflicts, evidence conflicts, and EOD or
              task state conflicts; <code>current_state</code> appears only on <code>preview_stale</code>.{" "}
              <code>410 preview_expired</code> requires a fresh preview.
            </li>
            <li>
              <code>422 invalid_cursor</code> means restart pagination with the intended filters. Keep{" "}
              <code>request_id</code> for 5xx support; retry writes only with the original key.
            </li>
          </ul>
        </Callout>
      </GuideSection>

      <GuideSection
        id="mcp"
        title="MCP integration"
        lead="Admin MCP is a second transport over the same admin services. It adds no second authorization path and shares the token, scopes, rate limits, preview store, and audit trail."
      >
        <div className={styles.endpointBar}>
          <div>
            <span className={styles.endpointBarLabel}>Admin MCP endpoint</span>
            <code>{model.mcpUrl}</code>
          </div>
          <div className={styles.endpointBarActions}>
            <span className={styles.scopeBadge}>POST only</span>
            <CopyButton
              text={model.mcpUrl}
              label="Copy admin MCP endpoint URL"
              idleLabel="Copy MCP URL"
              copiedLabel="✓ Copied"
              errorLabel="Copy failed"
              variant="link"
              successAnnouncement="Admin MCP endpoint URL copied to the clipboard."
            />
          </div>
        </div>
        <p>
          Use Streamable HTTP with the administrator bearer token. The endpoint is stateless, returns JSON responses,
          and accepts only <code>POST</code>; <code>GET</code> and <code>DELETE</code> return <code>405</code>. The
          route requires an explicit numeric <code>Content-Length</code> header at or below{" "}
          {AGENT_API_MCP_BODY_MAX_BYTES / (1024 * 1024)} MiB; a missing or invalid length returns{" "}
          <code>413</code> with a JSON-RPC error. Send{" "}
          <code>Accept: application/json, text/event-stream</code> and{" "}
          <code>Content-Type: application/json</code>. Tool failures are <code>isError: true</code> results with the
          same error codes while the connection stays open.
        </p>
        <McpToolsReference role="admin" />
        <p>
          <code>preview_action</code> describes and stores one consequential action using its own write scope; show the
          returned summary, changes, and warnings to the administrator and call <code>confirm_action</code> only after
          explicit approval. <code>confirm_action</code> returns <code>{"{ status, replayed, result }"}</code> and uses
          the write scope of the stored action. <code>log_progress</code> and <code>attach_evidence</code> write
          directly with <code>tasks:write</code>; <code>attach_evidence</code> sends one base64 file up to 8 MiB before
          encoding and never completes the task. <code>preview_action</code>, <code>confirm_action</code>,{" "}
          <code>log_progress</code>, and <code>attach_evidence</code> accept an optional{" "}
          <code>idempotency_key</code> (1–160 characters).
        </p>
        <Callout title="Explicit approval is part of the protocol" tone="warn">
          <p>
            Creating a preview never changes a record. Only an administrator&apos;s explicit approval authorizes a
            confirm call. If the preview is stale or expired, create a fresh preview and show it again.
          </p>
        </Callout>
      </GuideSection>
    </>
  );
}
