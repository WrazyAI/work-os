import { createHash, createHmac, randomUUID, timingSafeEqual } from "node:crypto";
import type { Pool, PoolClient } from "pg";
import { getPool } from "@/lib/db/pool";
import { queryOne, queryRows, withTransaction } from "@/lib/db/typed";
import type { WorkAdminOttoRequestFenceRow } from "@/lib/db/rows/admin-otto";
import { recapReviewLabel } from "@/modules/work-os/recap-review";
import { WorkOsConflictError, WorkOsValidationError, type WorkOsAccess } from "@/lib/work-os-api";
import {
  adminRecordWindows,
  isOttoEvidenceSource,
  listAdminOttoRecords,
  listAdminOttoRecaps,
  listAdminOttoTasks,
  resolveAdminOttoPeople,
} from "@/lib/work-os-admin-otto-reads";
import {
  AdminOttoIntentUnavailableError,
  parseAdminOttoInterpretation,
  requireAdminOttoIntent,
  type AdminOttoConversationTurn,
  type AdminOttoIntentContext,
  type AdminOttoInterpretation,
} from "@/lib/work-os-admin-otto-intent";
import {
  adminOttoMessageRef,
  readAdminOttoMessageRef,
  type AdminOttoMessageRef,
} from "@/lib/work-os-admin-otto-conversation";
import { summarizeAdminOttoRead } from "@/lib/work-os-admin-otto-summary";
import { executeAdminOttoOperation } from "@/lib/work-os-admin-otto-actions";
import { startOttoWorkflow, loadOttoWorkflow, abandonOttoWorkflow, currentOttoAction, type OttoWorkflowDeps } from "@/lib/work-os-admin-otto-workflows";
import type {
  AdminRead,
  AdminOttoPendingAction,
  AdminOttoWorkflowView,
  ChatRequest,
  ChatResult,
  EvidenceSource,
  LocalWindow,
  Page,
  PersonRef,
  ReadIntent,
  Resolution,
  ReviewedRecap,
  Target,
  WorkRecord,
} from "@/modules/work-os/admin-otto/contracts";

/**
 * Admin Otto's conversational runner. Every ordinary turn is sent to
 * the same OpenRouter-backed interpret model and configuration as the employee
 * assistant; the model answers conversationally and may select one typed read.
 * This module owns the actor/organization context, resolves names against the
 * active authorized roster, executes the typed Task 5 readers, and writes only
 * thread/turn bookkeeping. There is no mutation, proposal, private
 * employee-chat, memory, draft, URL, SQL or host-execution path.
 */

export type AdminOttoChatDeps = {
  /** Model-backed interpretation. Production uses the default below; tests may
   * inject a deterministic answer. */
  interpret?: (text: string, context: AdminOttoIntentContext) => Promise<AdminOttoInterpretation>;
  /** Legacy/test-only intent-only parser. It never replaces the model in
   * production but keeps the typed contract for existing callers. */
  parseIntent?: (text: string, context: AdminOttoIntentContext) => Promise<ReadIntent | null>;
  /** Test seam for the action-preview service. Production uses the default. */
  executeOperation?: typeof executeAdminOttoOperation;
  /** Model-backed final reply for a completed read. Returns null to fall back
   * to the grounded server summary. */
  summarizeRead?: (
    text: string,
    read: Exclude<AdminRead, { kind: "resolution" }>,
    people: PersonRef[],
    conversation: AdminOttoIntentContext["conversation"],
  ) => Promise<string | null>;
  /** Re-run the authoritative read authorization after the long read and
   * before the thread/turn write. The route supplies a read-capability check;
   * `revalidateAdminOttoAccess` is deliberately voice-gated and is not used. */
  revalidateAccess?: (access: WorkOsAccess) => Promise<WorkOsAccess>;
  now?: () => Date;
  newId?: () => string;
};

export type AdminOttoThreadTurn = {
  turnId: string;
  role: "user" | "assistant";
  text: string;
  createdAt: string;
  pendingAction?: AdminOttoPendingAction;
  workflow?: AdminOttoWorkflowView;
};

export type AdminOttoThreadView = {
  conversationId: string;
  contextVersion: number;
  turns: AdminOttoThreadTurn[];
  result: AdminRead | null;
  resultStatus: "ready" | "stale" | "unavailable";
};

type ThreadRow = {
  id: string;
  organization_id: string;
  membership_id: string;
  context_version: number | string;
  last_intent: unknown;
  resolved_person_ids: string[] | null;
  pending_resolution: unknown;
  created_at: Date | string;
  updated_at: Date | string;
};

type TurnRow = {
  id: string;
  role: "user" | "assistant";
  text: string;
  source_refs: unknown;
  created_at: Date | string;
};

type AmbiguousGroup = { name: string; choices: PersonRef[] };

/** The complete intended target plus the progress already made. A mixed
 * request such as "Alex and Sam" keeps Alex resolved while Sam waits. */
type PendingTargetState = {
  v: 1;
  intent: ReadIntent;
  resolved: PersonRef[];
  ambiguous: AmbiguousGroup[];
  missing: string[];
};

type TargetResolution = {
  people: PersonRef[];
  ambiguous: AmbiguousGroup[];
  missing: string[];
  denied?: boolean;
  replyOverride?: string;
};

type ResultSnapshot = {
  total: number;
  ids: string[];
  reviewKey?: string;
  evidenceScopeHash?: string;
};

type StoredReadRefs =
  | { v: 1; kind: "action"; action: AdminOttoPendingAction }
  | { v: 1; kind: "workflow"; workflowId: string }
  | {
      v: 1;
      kind: "read";
      intent: ReadIntent;
      personIds: string[];
      people: Array<{ id: string; displayName: string }>;
      rosterIds: string[];
      windows: LocalWindow[] | null;
      missing: string[];
      snapshot?: ResultSnapshot;
      recapKey?: string;
    }
  | {
      v: 1;
      kind: "resolution";
      intent: ReadIntent;
      resolution: Resolution;
      pending: PendingTargetState | null;
    }
  | AdminOttoMessageRef
  | { v: 1; kind: "unsupported" };

type ExecutedRead = {
  read: AdminRead | null;
  refs: StoredReadRefs;
  reply: string;
  errorCode?: ChatResult["errorCode"];
  pendingAction?: ChatResult["pendingAction"];
  workflow?: AdminOttoWorkflowView;
  subject?: { intent: ReadIntent; personIds: string[]; pending: PendingTargetState | null };
  stale?: boolean;
};

type ContinuationPayload = {
  v: 1;
  k: "tasks" | "records" | "recaps";
  t: string;
  o: string;
  m: string;
  u: string;
  cv: number;
  ti: string;
  it: ReadIntent;
  p: string[];
  r: string[];
  w: LocalWindow[] | null;
  c: string;
};

const MAX_TEXT = 4_000;
const MAX_TURNS = 24;
const MAX_CONTINUATION = 32_768;
const RETENTION_DAYS = 30;
const MAX_WINDOWS = 100;
const MAX_PEOPLE = 20;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const STRICT_DATE = /^\d{4}-\d{2}-\d{2}$/;

const UNSUPPORTED_REPLY = "I can read Work OS records and prepare task changes — assign, delegate, add or remove a co-assignee, create, complete, or reopen — for your confirmation. I can't message, approve an EOD, impersonate, or run anything.";

function requireAdmin(access: WorkOsAccess) {
  if (access.role !== "admin" || access.featureFlags.employee_companion !== true) {
    throw new WorkOsConflictError("Admin Otto access is not active for this membership.", "otto_access_revoked");
  }
}

function uuid(value: unknown, field: string): string {
  if (typeof value !== "string" || !UUID.test(value)) {
    throw new WorkOsValidationError(`${field} must be a valid id`);
  }
  return value.toLowerCase();
}

function safeIso(value: Date | string | null | undefined): string {
  if (!value) return new Date(0).toISOString();
  return (value instanceof Date ? value : new Date(value)).toISOString();
}

function sameActor(left: WorkOsAccess, right: WorkOsAccess): boolean {
  return left.organizationId === right.organizationId
    && left.membershipId === right.membershipId
    && left.ctx.user.id === right.ctx.user.id;
}

/** Re-run the authoritative read authorization after a long read. The route
 * supplies a read-capability callback; the voice-gated Task 1 helper is not
 * used here. */
async function recheckAfterRead(access: WorkOsAccess, deps: AdminOttoChatDeps) {
  if (!deps.revalidateAccess) return;
  const fresh = await deps.revalidateAccess(access);
  if (!sameActor(access, fresh)) {
    throw new WorkOsConflictError("Admin Otto access changed during the read.", "otto_access_revoked");
  }
  requireAdmin(fresh);
}

function personRef(value: unknown): PersonRef | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.id !== "string" || !UUID.test(row.id)) return null;
  const displayName = typeof row.displayName === "string"
    ? row.displayName.replace(/\s+/g, " ").trim()
    : "";
  if (!displayName) return null;
  return {
    id: row.id.toLowerCase(),
    displayName,
    active: row.active === true,
    timezone: typeof row.timezone === "string" ? row.timezone : "UTC",
  };
}

/** NFC (not NFKC) preserves accents, script letters and apostrophes while
 * composing canonically equivalent input. Matching uses the same normalization
 * as the Task 5 name resolver; compatibility folding would create wrong
 * matches (for example, full-width or stripped accents). */
function normalizeText(value: string): string {
  return value
    .normalize("NFC")
    .replace(/[\u2018\u2019\u201b`\u00b4]/g, "'")
    .toLowerCase()
    .replace(/\s+/gu, " ")
    .trim();
}

/** A model-supplied name is authorized only by its complete phrase in the
 * administrator's text, bounded by letters/numbers/marks from every script.
 * This accepts exact names, partial names the administrator actually wrote,
 * possessives (`Sam's`) and non-Latin/accented names, but rejects `Sam` inside
 * `same` and `Will Smith` inside `will you`; no token or substring fallback is
 * permitted. Model ids are never name provenance. */
function nameAuthorizedByText(name: string, text: string): boolean {
  const nameText = normalizeText(name);
  const textText = normalizeText(text);
  if (!nameText || !textText) return false;
  const escaped = nameText.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const pattern = new RegExp(`(?<![\\p{L}\\p{N}\\p{M}])${escaped}(?![\\p{L}\\p{N}\\p{M}])`, "u");
  return pattern.test(textText);
}

/** A model may expand a first name the administrator wrote into the exact
 * display name of a person already resolved in this conversation. Allow that
 * only when the display name is a unique context match and the administrator
 * actually wrote one of its name parts; never authorize a phonebook expansion
 * or a different person. */
function nameAuthorizedForRead(name: string, text: string, context: AdminOttoIntentContext): boolean {
  if (nameAuthorizedByText(name, text)) return true;
  const normalized = normalizeText(name);
  const matchedPeople = context.people.filter((person) => normalizeText(person.displayName) === normalized);
  if (matchedPeople.length !== 1) return false;
  const parts = normalized.split(/\s+/).filter(Boolean);
  if (parts.length < 2) return false;
  const authorizedParts = parts.filter((part) => nameAuthorizedByText(part, text));
  if (!authorizedParts.length) return false;
  const candidates = context.people.filter((person) =>
    authorizedParts.some((part) => nameAuthorizedByText(part, person.displayName)));
  return candidates.length === 1 && candidates[0]!.id === matchedPeople[0]!.id;
}

const EVIDENCE_LABEL: Record<EvidenceSource, string> = {
  ghl: "GoHighLevel", github: "GitHub", worktivity: "Worktivity",
};

/** Guard common explicit provider requests even if the model chooses a broad
 * read. Do not interpret provider names inside task titles as evidence reads. */
function explicitEvidenceRequest(text: string): { sources: EvidenceSource[]; target: Target | null } | null {
  const value = normalizeText(text);
  if (/\b(?:keystrokes?|raw activity)\b/.test(value)
    || /^(?:can|could|do|does|are|is)\b.*\b(?:access|support|available|integrate|connect)\b/.test(value)) return null;
  if (/^(?:do not|don't|never|omit|exclude|ignore|no)\b/.test(value)) return null;
  const affirmative = value.split(/\b(?:without|except|excluding|omit|not|instead of|rather than|no|ignore)\b/, 1)[0];
  const providers = {
    ghl: /\b(?:ghl|go\s*high\s*level)\b/,
    github: /\bgithub\b/,
    worktivity: /\bworktivity\b/,
  };
  const sources = (Object.keys(providers) as EvidenceSource[]).filter(source => providers[source].test(affirmative));
  if (!sources.length || !/\b(?:evidence|records?|activity|attendance|commits?|pull requests?|what (?:did|has|was)|what about)\b/.test(affirmative)) return null;
  const named = (affirmative.match(/\bfor\b/g)?.length === 1
    ? /\bfor ([\p{L}\p{M}][\p{L}\p{M} .'-]{0,119}?)(?=\s+(?:from|on|since|between|during|over|last|this|today|yesterday)\b|[?!,;]|$)/u.exec(affirmative.trim())?.[1]
    : /\bwhat (?:did|has) ([\p{L}\p{M} .'-]{1,120}?) (?:do|done|record|recorded|push|pushed) (?:on|in)\b/u.exec(affirmative)?.[1])?.trim().replace(/\.$/, "");
  const target: Target | null = named && !pronounFollowUp(named) && !/^(?:him|her|them|me|us|today|yesterday)$/.test(named)
    ? explicitTeam(named) ? { kind: "team" } : { kind: "names", names: [named] }
    : pronounFollowUp(value) ? { kind: "context" } : null;
  return { sources, target };
}

function fallbackEvidenceDay(text: string): ReadIntent["relativeDay"] | undefined {
  const value = normalizeText(text);
  if (/\b(?:from|between|since|through|until|before|after)\b/.test(value) && !/\bfrom (?:today|yesterday)\s*[.?!]?$/.test(value)) return undefined;
  if (/\btoday\b/.test(value) && /\byesterday\b/.test(value)) return undefined;
  if (/\byesterday\b/.test(value)) return "yesterday";
  if (/\btoday\b/.test(value)) return "today";
  if (/\bthis week\b/.test(value)) return "this_week";
  if (/\blast week\b/.test(value)) return "last_week";
  return /\d|\b(?:from|since|between|during|last|over|past|before|after|monday|tuesday|wednesday|thursday|friday|saturday|sunday)\b/.test(value)
    ? undefined : null;
}

function dedupePeople(people: PersonRef[]): PersonRef[] {
  const seen = new Set<string>();
  const result: PersonRef[] = [];
  for (const person of people) {
    if (seen.has(person.id)) continue;
    seen.add(person.id);
    result.push(person);
  }
  return result;
}

function personSnapshots(people: PersonRef[]): Array<{ id: string; displayName: string }> {
  return people.map((person) => ({ id: person.id, displayName: person.displayName }));
}

function pendingTargetState(value: unknown): PendingTargetState | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (row.v !== 1) return null;
  let intent: ReadIntent;
  try {
    intent = requireAdminOttoIntent(row.intent);
  } catch {
    return null;
  }
  const resolved: PersonRef[] = [];
  if (Array.isArray(row.resolved)) {
    for (const entry of row.resolved) {
      const person = personRef(entry);
      if (person) resolved.push(person);
    }
  }
  const ambiguous: AmbiguousGroup[] = [];
  if (Array.isArray(row.ambiguous)) {
    for (const entry of row.ambiguous) {
      if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
      const group = entry as Record<string, unknown>;
      if (typeof group.name !== "string" || !Array.isArray(group.choices)) return null;
      const choices: PersonRef[] = [];
      for (const choice of group.choices) {
        const person = personRef(choice);
        if (person) choices.push(person);
      }
      if (!choices.length) return null;
      ambiguous.push({ name: group.name.replace(/\s+/g, " ").trim().slice(0, 120), choices });
    }
  }
  const missing: string[] = [];
  if (Array.isArray(row.missing)) {
    for (const name of row.missing) {
      if (typeof name === "string" && name.trim()) missing.push(name.replace(/\s+/g, " ").trim().slice(0, 120));
    }
  }
  if (!resolved.length && !ambiguous.length && !missing.length) return null;
  return { v: 1, intent, resolved: dedupePeople(resolved), ambiguous, missing };
}

function resolutionValue(value: unknown): Exclude<Resolution, { kind: "resolved" }> | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (row.kind === "ambiguous") {
    if (typeof row.name !== "string" || !Array.isArray(row.choices)) return null;
    const choices: PersonRef[] = [];
    for (const entry of row.choices) {
      const person = personRef(entry);
      if (person) choices.push(person);
    }
    if (!choices.length) return null;
    return { kind: "ambiguous", name: row.name.replace(/\s+/g, " ").trim().slice(0, 120), choices };
  }
  if (row.kind === "missing" && typeof row.name === "string" && row.name.trim()) {
    return { kind: "missing", name: row.name.replace(/\s+/g, " ").trim().slice(0, 120) };
  }
  return null;
}

function resolutionCard(state: PendingTargetState): Exclude<Resolution, { kind: "resolved" }> | null {
  const first = state.ambiguous[0];
  if (first) return { kind: "ambiguous", name: first.name, choices: first.choices };
  if (state.missing[0]) return { kind: "missing", name: state.missing[0] };
  return null;
}

function resolutionReply(state: PendingTargetState, override?: string): string {
  if (override) return override;
  const parts: string[] = [];
  if (state.resolved.length) parts.push(`Resolved: ${describePeople(state.resolved, false)}.`);
  for (const group of state.ambiguous) {
    const names = group.choices.slice(0, MAX_PEOPLE).map((person) => person.displayName);
    const extra = group.choices.length > MAX_PEOPLE ? ` and ${group.choices.length - MAX_PEOPLE} others` : "";
    parts.push(`More than one employee matches "${group.name}": ${names.join(", ")}${extra}.`);
  }
  if (state.missing.length) {
    parts.push(`Not included (no active employee found): ${state.missing.join(", ")}.`);
  }
  if (!state.resolved.length && !state.ambiguous.length && state.missing.length) {
    return `No active employee named ${state.missing.join(", ")} was found. Check the name and try again.`;
  }
  if (state.ambiguous.length) parts.push("Choose one employee for the first match to continue.");
  return parts.join(" ").trim();
}

function threadIntent(value: unknown): ReadIntent | null {
  if (!value) return null;
  try {
    return requireAdminOttoIntent(value);
  } catch {
    return null;
  }
}

function transaction<T>(run: (client: PoolClient) => Promise<T>): Promise<T> {
  return withTransaction(run);
}

async function assertCurrentAccess(client: PoolClient, access: WorkOsAccess) {
  const row = await queryOne<{ allowed: boolean }>(
    client,
    `select
      work_admin_otto_effective_access(m.feature_flags, o.feature_flags, m.role, m.active) as allowed
    from work_org_members m
    join work_organizations o on o.id = m.organization_id
    where m.organization_id = $1 and m.id = $2 and m.user_id = $3`,
    [access.organizationId, access.membershipId, access.ctx.user.id],
  );
  if (row?.allowed !== true) {
    throw new WorkOsConflictError("Admin Otto access is not active for this membership.", "otto_access_revoked");
  }
}

async function loadThread(access: WorkOsAccess, id: string, client?: Pool | PoolClient): Promise<ThreadRow | undefined> {
  const row = await queryOne<ThreadRow>(
    client ?? getPool(),
    `select t.*
    from work_admin_otto_threads t
    join work_org_members m
      on m.organization_id = t.organization_id and m.id = t.membership_id
    join work_organizations o on o.id = t.organization_id
    where t.organization_id = $1 and t.id = $2 and t.membership_id = $3
      and m.user_id = $4
      and work_admin_otto_effective_access(m.feature_flags, o.feature_flags, m.role, m.active)`,
    [access.organizationId, id, access.membershipId, access.ctx.user.id],
  );
  return row ?? undefined;
}

async function loadTurns(access: WorkOsAccess, threadId: string): Promise<TurnRow[]> {
  const rows = await queryRows<TurnRow>(
    getPool(),
    `select id, role, text, source_refs, created_at
    from work_admin_otto_turns
    where organization_id = $1 and thread_id = $2 and membership_id = $3
      and created_at >= clock_timestamp() - interval '${RETENTION_DAYS} days'
    -- Keep equal-timestamp prompt/reply pairs together, with the reply first
    -- in this descending, limited slice. The result is reversed below.
    order by created_at desc, request_id desc, role asc, id desc
    limit $4`,
    [access.organizationId, threadId, access.membershipId, MAX_TURNS],
  );
  return rows.reverse();
}

async function findDuplicateTurn(access: WorkOsAccess, threadId: string, requestId: string): Promise<TurnRow | undefined> {
  const row = await queryOne<TurnRow>(
    getPool(),
    `select id, role, text, source_refs, created_at
    from work_admin_otto_turns
    where organization_id = $1 and thread_id = $2 and membership_id = $3
      and request_id = $4 and role = 'assistant'
      and created_at >= clock_timestamp() - interval '${RETENTION_DAYS} days'`,
    [access.organizationId, threadId, access.membershipId, requestId],
  );
  return row ?? undefined;
}

function normalizeRequest(input: ChatRequest): {
  conversationId: string | null;
  requestId: string;
  text: string;
  choicePersonId: string | null;
  continuation: string | null;
} {
  if (!input || typeof input !== "object" || Array.isArray(input)) {
    throw new WorkOsValidationError("Body must be a JSON object");
  }
  const conversationId = input.conversationId === null || input.conversationId === undefined
    ? null
    : uuid(input.conversationId, "conversationId");
  const requestId = uuid(input.requestId, "requestId");
  if (typeof input.text !== "string") throw new WorkOsValidationError("text is required");
  const text = input.text.trim();
  if (!text || text.length > MAX_TEXT) {
    throw new WorkOsValidationError(`text must be between 1 and ${MAX_TEXT} characters`);
  }
  const choicePersonId = input.choicePersonId === undefined || input.choicePersonId === null
    ? null
    : uuid(input.choicePersonId, "choicePersonId");
  const continuation = input.continuation === undefined || input.continuation === null
    ? null
    : input.continuation;
  if (continuation !== null && (typeof continuation !== "string" || !continuation || continuation.length > MAX_CONTINUATION)) {
    throw new WorkOsValidationError("continuation is invalid");
  }
  if (choicePersonId && continuation) {
    throw new WorkOsValidationError("choicePersonId and continuation cannot be combined");
  }
  return { conversationId, requestId, text, choicePersonId, continuation };
}

type NormalizedRequest = ReturnType<typeof normalizeRequest>;
type CommittedRequest = {
  request_hash: string;
  requested_conversation_id: string | null;
  thread_id: string;
  turn_id: string;
};

function requestHash(request: NormalizedRequest): string {
  // Explicit field order; no parser output or client-supplied actor is trusted.
  return createHash("sha256").update(JSON.stringify([1, request.text, request.choicePersonId, request.continuation])).digest("hex");
}

function assertSameRequest(row: CommittedRequest, request: NormalizedRequest) {
  if (row.request_hash !== requestHash(request)
    || (request.conversationId !== row.requested_conversation_id && request.conversationId !== row.thread_id)) {
    throw new WorkOsConflictError("This request id was already used for a different request. Start a new request.", "request_id_reused");
  }
}

async function loadCommittedRequest(access: WorkOsAccess, request: NormalizedRequest, client: Pool | PoolClient = getPool()) {
  const { rows } = await client.query<CommittedRequest>(`select r.request_hash, r.requested_conversation_id, r.thread_id, r.turn_id
    from work_admin_otto_chat_requests r
    join work_org_members m on m.organization_id = r.organization_id and m.id = r.membership_id and m.user_id = r.user_id
    join work_organizations o on o.id = m.organization_id
    where r.organization_id = $1 and r.membership_id = $2 and r.user_id = $3 and r.request_id = $4
      and work_admin_otto_effective_access(m.feature_flags, o.feature_flags, m.role, m.active)`,
  [access.organizationId, access.membershipId, access.ctx.user.id, request.requestId]);
  const row = rows[0];
  if (row) assertSameRequest(row, request);
  return row;
}

async function replayCommittedRequest(access: WorkOsAccess, row: CommittedRequest, deps: AdminOttoChatDeps, now: Date) {
  const thread = await loadThread(access, row.thread_id);
  const turn = thread ? await findDuplicateTurnById(access, thread.id, row.turn_id) : undefined;
  if (!thread || !turn || turn.role !== "assistant") {
    // A retained identity never permits re-executing an expired/missing turn.
    throw new WorkOsConflictError("This conversation's saved result is no longer available.", "conversation_unavailable");
  }
  return replay(access, thread, turn, deps, now);
}

function resolvedTarget(intent: ReadIntent, people: PersonRef[]): ReadIntent {
  return intent.target.kind === "team"
    ? intent
    : { ...intent, target: { kind: "ids", ids: people.map((person) => person.id) } };
}

/** Resolve every name independently so a later ambiguity or miss never drops
 * the people who already resolved. */
async function resolveTargetRequest(
  access: WorkOsAccess,
  target: Target,
  initialPeople: PersonRef[] = [],
): Promise<TargetResolution> {
  if (target.kind === "team") {
    const resolution = await resolveAdminOttoPeople(access, { kind: "team" });
    if (resolution.kind !== "resolved") {
      return { people: [], ambiguous: [], missing: ["the team"] };
    }
    return { people: resolution.people, ambiguous: [], missing: [] };
  }
  if (target.kind === "ids") {
    const resolution = await resolveAdminOttoPeople(access, { kind: "ids", ids: target.ids });
    if (resolution.kind !== "resolved") {
      return { people: [], ambiguous: [], missing: [resolution.name] };
    }
    return { people: resolution.people, ambiguous: [], missing: [] };
  }
  if (target.kind === "context") {
    const people = dedupePeople(initialPeople);
    return {
      people,
      ambiguous: [],
      missing: people.length ? [] : ["the employees you are referring to"],
    };
  }
  const people = dedupePeople(initialPeople);
  const ambiguous: AmbiguousGroup[] = [];
  const missing: string[] = [];
  for (const name of target.names) {
    const resolution = await resolveAdminOttoPeople(access, { kind: "names", names: [name] });
    if (resolution.kind === "resolved") {
      people.push(...resolution.people);
    } else if (resolution.kind === "ambiguous") {
      ambiguous.push({ name: resolution.name, choices: resolution.choices });
    } else {
      missing.push(resolution.name);
    }
  }
  return { people: dedupePeople(people), ambiguous, missing };
}

function allowedModelIds(
  context: AdminOttoIntentContext,
  thread: ThreadRow | undefined,
  pending: PendingTargetState | null,
): Set<string> {
  const ids = new Set(context.people.map((person) => person.id));
  for (const id of thread?.resolved_person_ids ?? []) if (UUID.test(id)) ids.add(id.toLowerCase());
  for (const person of pending?.resolved ?? []) ids.add(person.id);
  for (const group of pending?.ambiguous ?? []) for (const person of group.choices) ids.add(person.id);
  return ids;
}

function describePeople(people: PersonRef[], team: boolean): string {
  const names = people.map((person) => person.displayName);
  if (team) return `The team (${names.length} ${names.length === 1 ? "employee" : "employees"})`;
  if (names.length === 0) return "No employees";
  if (names.length === 1) return names[0];
  if (names.length === 2) return `${names[0]} and ${names[1]}`;
  return `${names[0]}, ${names[1]}, and ${names.length - 2} others`;
}

function plural(count: number, singular: string): string {
  return `${count} ${singular}${count === 1 ? "" : "s"}`;
}

function clockInZone(instant: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-US", {
      timeZone: timezone, hour: "numeric", minute: "2-digit",
    }).format(new Date(instant));
  } catch {
    return instant.slice(11, 16) + " UTC";
  }
}

function windowSummary(windows: LocalWindow[]): string {
  if (!windows.length) return "the requested local window";
  const precise = windows.every((window) => window.startAt && window.endAt);
  if (precise) {
    const first = windows[0]!;
    const timezones = new Set(windows.map((window) => window.timezone));
    const ranges = new Set(windows.map((window) =>
      `${window.from}|${window.through}|${clockInZone(window.startAt!, window.timezone)}|${clockInZone(window.endAt!, window.timezone)}`));
    if (ranges.size === 1 && timezones.size === 1) {
      const dateLabel = first.from === first.through ? first.from : `${first.from} through ${first.through}`;
      return `${dateLabel} ${clockInZone(first.startAt!, first.timezone)}–${clockInZone(first.endAt!, first.timezone)} (${first.timezone})`;
    }
  }
  const dates = new Set(windows.map((window) => `${window.from}|${window.through}`));
  const timezones = new Set(windows.map((window) => window.timezone));
  if (dates.size === 1 && timezones.size === 1) {
    const [from, through] = windows[0].from === windows[0].through
      ? [windows[0].from, windows[0].from]
      : [windows[0].from, windows[0].through];
    return from === through ? `${from} (${windows[0].timezone})` : `${from} through ${through} (${windows[0].timezone})`;
  }
  return windows.length === 1 ? "one employee's local window" : `${windows.length} employees' local windows`;
}

function localDay(instant: string, timezone: string): string {
  try {
    return new Intl.DateTimeFormat("en-CA", {
      timeZone: timezone, year: "numeric", month: "2-digit", day: "2-digit",
    }).format(new Date(instant));
  } catch {
    return instant.slice(0, 10);
  }
}

function emptyRecaps(text: string, now: Date): Page<ReviewedRecap> {
  return { items: [], nextCursor: null, total: 0, asOf: now.toISOString(), coverage: [text] };
}

type ReadResult = Exclude<AdminRead, { kind: "resolution" }>;

function replyFor(read: ReadResult, intent: ReadIntent, resolved: PersonRef[]): { reply: string; errorCode?: ChatResult["errorCode"] } {
  const team = intent.target.kind === "team";
  const label = describePeople(resolved, team);
  if (read.kind === "tasks") {
    const kind = intent.overdueOnly ? "overdue task" : "open task";
    if (!read.page.total) return { reply: `${label} has no ${intent.overdueOnly ? "overdue" : "open"} tasks as of ${read.page.asOf.slice(0, 10)}.` };
    const shown = read.page.items.length < read.page.total ? ` Showing ${read.page.items.length} of ${read.page.total}.` : "";
    return { reply: `${label} has ${plural(read.page.total, kind)}.${shown}` };
  }
  if (read.kind === "records") {
    const scope = windowSummary(read.windows);
    if (isOttoEvidenceSource(intent.action)) {
      const provider = EVIDENCE_LABEL[intent.action];
      const directUnavailable = read.page.coverage.some(line => /direct evidence is unavailable|no active connection/i.test(line));
      const partial = read.page.coverage.find(line => /scan limit|only the most recent/i.test(line));
      const shown = read.page.items.length < read.page.total ? ` Showing ${read.page.items.length} of ${read.page.total}.` : "";
      const status = directUnavailable && read.page.total
        ? ` Direct ${provider} evidence is unavailable; these matches come from related sources.`
        : directUnavailable ? ` ${provider} evidence is unavailable.` : "";
      const extra = `${status}${partial ? ` ${partial}` : ""}`;
      if (!read.page.total) return { reply: directUnavailable
        ? `${provider} evidence unavailable for ${label} in ${scope}. See source coverage; no matching related records were found.`
        : `${provider}: no matching retained records for ${label} in ${scope}. Missing evidence is not proof of inactivity.${extra}` };
      return { reply: `${provider}: ${plural(read.page.total, "matching record")} for ${label} in ${scope}.${shown}${extra}` };
    }
    if (!read.page.total) {
      return { reply: `No matching records for ${label} in ${scope}. A missing record does not mean no work was done.` };
    }
    if (intent.action === "workday") {
      return { reply: `Workday record for ${label} in ${scope}: ${plural(read.page.total, "row")}.` };
    }
    const shown = read.page.items.length < read.page.total ? ` Showing ${read.page.items.length} of ${read.page.total}.` : "";
    if (intent.action === "eods") {
      return { reply: `${label}: ${plural(read.page.total, "EOD report")} in ${scope}.${shown}` };
    }
    if (intent.action === "reports") {
      return { reply: `${label}: ${plural(read.page.total, "report")} in ${scope}.${shown}` };
    }
    return { reply: `${label}: ${plural(read.page.total, "record")} in ${scope}.${shown}` };
  }
  if (read.kind === "recaps") {
    const scope = read.windows?.length ? ` in ${windowSummary(read.windows)}` : "";
    if (!read.page.total) {
      return {
        reply: intent.action === "read_recap"
          ? `No reviewed recap was found for ${label}.`
          : `No reviewed recaps were found for ${label}${scope}.`,
        ...(intent.action === "read_recap" ? { errorCode: "missing" as const } : {}),
      };
    }
    const shown = read.page.items.length < read.page.total
      ? ` Showing ${read.page.items.length} of ${read.page.total}.`
      : "";
    return { reply: `${label}: ${plural(read.page.total, "reviewed recap")}${intent.latest ? " (latest per employee)" : ""}${scope}.${shown}` };
  }
  const recap = read.recap;
  const windowDay = localDay(recap.windowStart, recap.timezone);
  const reviewDay = recap.reviewedAt ? localDay(recap.reviewedAt, recap.timezone) : "";
  const name = recap.person.displayName.replace(/\s+/g, " ").trim();
  return {
    reply: `${name}: latest reviewed recap (${recapReviewLabel(recap.reviewStatus, recap.reviewSource).toLowerCase()}) for ${windowDay}${reviewDay ? `, reviewed ${reviewDay}` : ""}.`,
  };
}

/** The record projection a typed action is allowed to read. The reader applies
 * the source filter inside its authorized query; no unlisted source is exposed. */
function recordSources(intent: ReadIntent): WorkRecord["source"][] | undefined {
  if (isOttoEvidenceSource(intent.action)) return [intent.action];
  if (intent.action === "workday") return ["workday"];
  if (intent.action === "eods") return ["submitted_eod"];
  if (intent.action === "reports") return ["update", "submitted_eod"];
  return undefined;
}

function computeWindows(intent: ReadIntent, people: PersonRef[], now: Date): LocalWindow[] {
  const from = intent.date ?? intent.from ?? null;
  const through = intent.date ?? intent.through ?? null;
  const relativeDay = intent.action === "workday" && !from && !through && !intent.relativeDay && intent.relativeMinutes == null
    ? "today"
    : intent.relativeDay ?? null;
  return adminRecordWindows(people, {
    from,
    through,
    relativeDay,
    fromTime: intent.fromTime ?? null,
    throughTime: intent.throughTime ?? null,
    timeZone: intent.timeZone ?? null,
    relativeMinutes: intent.relativeMinutes ?? null,
  }, now);
}

function readSnapshot(read: AdminRead): ResultSnapshot | null {
  if (read.kind === "tasks") {
    return { total: read.page.total, ids: read.page.items.map((task) => task.id) };
  }
  if (read.kind === "records") {
    return { total: read.page.total, ids: read.page.items.map((record) => record.id),
      ...(read.evidenceSource ? { evidenceScopeHash: createHash("sha256")
        .update(JSON.stringify([read.evidenceSource, read.page.coverage])).digest("hex") } : {}) };
  }
  if (read.kind === "recaps") {
    return { total: read.page.total, ids: read.page.items.map((recap) => recap.reviewKey) };
  }
  if (read.kind === "recap") {
    return { total: 1, ids: [read.recap.reviewKey], reviewKey: read.recap.reviewKey };
  }
  return null;
}

function snapshotMatches(expected: ResultSnapshot | undefined, read: AdminRead): boolean {
  if (!expected) return true;
  const actual = readSnapshot(read);
  if (!actual) return false;
  if (expected.total !== actual.total || expected.ids.length !== actual.ids.length) return false;
  if (!expected.ids.every((id, index) => id === actual.ids[index])) return false;
  return (expected.reviewKey ?? null) === (actual.reviewKey ?? null)
    && (expected.evidenceScopeHash ?? null) === (actual.evidenceScopeHash ?? null);
}

function samePersonSnapshots(
  expected: Array<{ id: string; displayName: string }>,
  current: PersonRef[],
): boolean {
  if (!expected.length) return true;
  const byId = new Map(current.map((person) => [person.id, person.displayName]));
  return expected.every((person) => byId.get(person.id) === person.displayName);
}

function sameChoiceSet(expected: PersonRef[], current: PersonRef[]): boolean {
  if (expected.length !== current.length) return false;
  const expectedIds = [...expected].sort((left, right) => left.id.localeCompare(right.id));
  const currentIds = [...current].sort((left, right) => left.id.localeCompare(right.id));
  return expectedIds.every((person, index) => person.id === currentIds[index].id
    && person.displayName === currentIds[index].displayName);
}

function readRefs(
  intent: ReadIntent,
  people: PersonRef[],
  windows: LocalWindow[] | null,
  missing: string[],
  read: AdminRead,
  recapKey?: string,
): Extract<StoredReadRefs, { kind: "read" }> {
  const team = intent.target.kind === "team";
  const snapshot = readSnapshot(read);
  if (!snapshot) throw new Error("A readable admin result must have a snapshot");
  return {
    v: 1,
    kind: "read",
    intent,
    personIds: team ? [] : people.map((person) => person.id),
    people: team ? [] : personSnapshots(people),
    rosterIds: team ? people.map((person) => person.id).sort() : [],
    windows,
    missing,
    snapshot,
    ...(recapKey ? { recapKey } : {}),
  };
}

function resolutionExecuted(intent: ReadIntent, state: PendingTargetState, override?: string): ExecutedRead {
  const card = resolutionCard(state);
  if (!card) {
    return {
      read: null,
      refs: { v: 1, kind: "unsupported" },
      reply: override ?? "No employee was resolved.",
      errorCode: "missing",
    };
  }
  return {
    read: { kind: "resolution", resolution: card },
    refs: { v: 1, kind: "resolution", intent, resolution: card, pending: state },
    reply: resolutionReply(state, override),
    errorCode: card.kind,
  };
}

function withMissingNote(executed: ExecutedRead, missing: string[]): ExecutedRead {
  if (!missing.length) return executed;
  return {
    ...executed,
    reply: `${executed.reply} Not included (no active employee found): ${missing.join(", ")}.`,
    refs: executed.refs.kind === "read" ? { ...executed.refs, missing } : executed.refs,
  };
}

async function executeRead(
  access: WorkOsAccess,
  intent: ReadIntent,
  people: PersonRef[],
  now: Date,
  fixedWindows: LocalWindow[] | null,
  missing: string[] = [],
): Promise<ExecutedRead> {
  if (intent.action === "unfinished") {
    const page = await listAdminOttoTasks(access, {
      personIds: intent.target.kind === "team" ? null : people.map((person) => person.id),
      overdueOnly: intent.overdueOnly,
      now,
    });
    const read: AdminRead = { kind: "tasks", page, people };
    const reply = replyFor(read, intent, people);
    return {
      read,
      refs: readRefs(intent, people, null, missing, read),
      ...reply,
    };
  }
  if (intent.action === "read_recap") {
    if (people.length !== 1) {
      throw new WorkOsValidationError("Name one employee to read a reviewed recap.");
    }
    const windows = fixedWindows ?? computeWindows(intent, people, now);
    const page = await listAdminOttoRecaps(access, { windows, latest: true });
    const recap = page.items[0];
    const read: AdminRead = recap
      ? { kind: "recap", recap }
      : { kind: "recaps", page: emptyRecaps("No reviewed recap was found.", now) };
    const reply = replyFor(read, intent, people);
    return {
      read,
      refs: readRefs(intent, people, windows, missing, read, recap?.reviewKey),
      ...reply,
    };
  }
  const windows = fixedWindows ?? computeWindows(intent, people, now);
  if (intent.action === "recaps") {
    const page = await listAdminOttoRecaps(access, { windows, latest: intent.latest });
    const read: AdminRead = { kind: "recaps", page, windows };
    const reply = replyFor(read, intent, people);
    return {
      read,
      refs: readRefs(intent, people, windows, missing, read),
      ...reply,
    };
  }
  const sources = recordSources(intent);
  const page = await listAdminOttoRecords(access, {
    windows,
    ...(sources ? { sources } : {}),
  });
  const read: AdminRead = { kind: "records", page, windows, people,
    ...(isOttoEvidenceSource(intent.action) ? { evidenceSource: intent.action } : {}) };
  const reply = replyFor(read, intent, people);
  return {
    read,
    refs: readRefs(intent, people, windows, missing, read),
    ...reply,
  };
}

function normalizePersonSnapshots(value: unknown): Array<{ id: string; displayName: string }> | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_PEOPLE) return null;
  const people: Array<{ id: string; displayName: string }> = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
    const row = entry as Record<string, unknown>;
    if (typeof row.id !== "string" || !UUID.test(row.id)) return null;
    const displayName = typeof row.displayName === "string"
      ? row.displayName.replace(/\s+/g, " ").trim()
      : "";
    if (!displayName) return null;
    people.push({ id: row.id.toLowerCase(), displayName });
  }
  return people;
}

function normalizeUuidList(value: unknown, max: number): string[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > max) return null;
  const ids: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string" || !UUID.test(entry)) return null;
    const id = entry.toLowerCase();
    if (!ids.includes(id)) ids.push(id);
  }
  return ids;
}

function normalizeMissingNames(value: unknown): string[] | null {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value) || value.length > MAX_PEOPLE) return null;
  const names: string[] = [];
  for (const entry of value) {
    if (typeof entry !== "string" || !entry.trim()) return null;
    names.push(entry.replace(/\s+/g, " ").trim().slice(0, 120));
  }
  return names;
}

function normalizeSnapshot(value: unknown): ResultSnapshot | undefined | null {
  if (value === undefined || value === null) return undefined;
  if (typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (typeof row.total !== "number" || !Number.isSafeInteger(row.total) || row.total < 0) return null;
  if (!Array.isArray(row.ids) || row.ids.length > 500) return null;
  const ids: string[] = [];
  for (const id of row.ids) {
    if (typeof id !== "string" || !id) return null;
    ids.push(id);
  }
  if (row.reviewKey !== undefined && (typeof row.reviewKey !== "string" || !row.reviewKey)) return null;
  if (row.evidenceScopeHash !== undefined && (typeof row.evidenceScopeHash !== "string" || !/^[0-9a-f]{64}$/.test(row.evidenceScopeHash))) return null;
  return {
    total: row.total,
    ids,
    ...(typeof row.reviewKey === "string" ? { reviewKey: row.reviewKey } : {}),
    ...(typeof row.evidenceScopeHash === "string" ? { evidenceScopeHash: row.evidenceScopeHash } : {}),
  };
}

function refsValue(value: unknown): StoredReadRefs | null {
  if (!value || typeof value !== "object" || Array.isArray(value)) return null;
  const row = value as Record<string, unknown>;
  if (row.v !== 1) return null;
  if (row.kind === "unsupported") return { v: 1, kind: "unsupported" };
  if (row.kind === "message") return readAdminOttoMessageRef(row);
  if (row.kind === "workflow" && typeof row.workflowId === "string" && UUID.test(row.workflowId)) {
    return { v: 1, kind: "workflow", workflowId: row.workflowId };
  }
  if (row.kind === "action" && row.action && typeof row.action === "object") {
    const action = row.action as AdminOttoPendingAction;
    if (typeof action.previewId === "string" && UUID.test(action.previewId)) return { v: 1, kind: "action", action };
    return null;
  }
  let intent: ReadIntent;
  try {
    intent = requireAdminOttoIntent(row.intent);
  } catch {
    return null;
  }
  if (row.kind === "resolution") {
    const resolution = resolutionValue(row.resolution);
    if (!resolution) return null;
    const pending = row.pending === null || row.pending === undefined ? null : pendingTargetState(row.pending);
    if (row.pending !== null && row.pending !== undefined && !pending) return null;
    return { v: 1, kind: "resolution", intent, resolution, pending };
  }
  if (row.kind !== "read") return null;
  const personIds = normalizeUuidList(row.personIds, MAX_PEOPLE);
  const people = normalizePersonSnapshots(row.people);
  const rosterIds = normalizeUuidList(row.rosterIds, 500);
  const missing = normalizeMissingNames(row.missing);
  const snapshot = normalizeSnapshot(row.snapshot);
  if (!personIds || !people || !rosterIds || !missing || snapshot === null) return null;
  if (row.windows !== null && row.windows !== undefined) {
    const windows = normalizeStoredWindows(row.windows);
    if (!windows) return null;
    return {
      v: 1, kind: "read", intent, personIds, people, rosterIds, windows, missing,
      ...(snapshot ? { snapshot } : {}),
      ...(typeof row.recapKey === "string" && row.recapKey ? { recapKey: row.recapKey } : {}),
    };
  }
  return {
    v: 1, kind: "read", intent, personIds, people, rosterIds, windows: null, missing,
    ...(snapshot ? { snapshot } : {}),
    ...(typeof row.recapKey === "string" && row.recapKey ? { recapKey: row.recapKey } : {}),
  };
}

function normalizeStoredWindows(value: unknown): LocalWindow[] | null {
  if (value === null || value === undefined) return null;
  if (!Array.isArray(value) || value.length < 1 || value.length > MAX_WINDOWS) return null;
  const windows: LocalWindow[] = [];
  for (const entry of value) {
    if (!entry || typeof entry !== "object" || Array.isArray(entry)) return null;
    const row = entry as Record<string, unknown>;
    if (typeof row.personId !== "string" || !UUID.test(row.personId)) return null;
    if (typeof row.timezone !== "string" || !row.timezone) return null;
    if (typeof row.from !== "string" || !STRICT_DATE.test(row.from)) return null;
    if (typeof row.through !== "string" || !STRICT_DATE.test(row.through)) return null;
    const hasStart = row.startAt !== undefined && row.startAt !== null;
    const hasEnd = row.endAt !== undefined && row.endAt !== null;
    if (hasStart !== hasEnd) return null;
    let startAt: string | null = null;
    let endAt: string | null = null;
    if (hasStart && hasEnd) {
      if (typeof row.startAt !== "string" || !Number.isFinite(Date.parse(row.startAt))
        || typeof row.endAt !== "string" || !Number.isFinite(Date.parse(row.endAt))) return null;
      startAt = new Date(row.startAt).toISOString();
      endAt = new Date(row.endAt).toISOString();
      if (Date.parse(endAt) <= Date.parse(startAt)) return null;
    }
    windows.push({
      personId: row.personId.toLowerCase(),
      timezone: row.timezone,
      from: row.from,
      through: row.through,
      ...(startAt && endAt ? { startAt, endAt } : {}),
    });
  }
  return windows;
}

function sameStringSet(left: string[], right: string[]): boolean {
  if (left.length !== right.length) return false;
  const a = [...left].sort();
  const b = [...right].sort();
  return a.every((value, index) => value === b[index]);
}

function staleExecuted(refs: StoredReadRefs): ExecutedRead {
  return { read: null, refs, reply: "", stale: true };
}

async function validateResolutionRefs(access: WorkOsAccess, refs: Extract<StoredReadRefs, { kind: "resolution" }>): Promise<Exclude<Resolution, { kind: "resolved" }> | null> {
  if (refs.pending) {
    for (const person of refs.pending.resolved) {
      const current = await resolveAdminOttoPeople(access, { kind: "ids", ids: [person.id] });
      if (current.kind !== "resolved" || current.people[0]?.displayName !== person.displayName) return null;
    }
    for (const group of refs.pending.ambiguous) {
      const current = await resolveAdminOttoPeople(access, { kind: "names", names: [group.name] });
      if (current.kind !== "ambiguous" || !sameChoiceSet(group.choices, current.choices)) return null;
    }
    for (const name of refs.pending.missing) {
      const current = await resolveAdminOttoPeople(access, { kind: "names", names: [name] });
      if (current.kind !== "missing") return null;
    }
  }
  if (refs.resolution.kind === "ambiguous") {
    const current = await resolveAdminOttoPeople(access, { kind: "names", names: [refs.resolution.name] });
    if (current.kind !== "ambiguous" || !sameChoiceSet(refs.resolution.choices, current.choices)) return null;
    return current;
  }
  if (refs.resolution.kind !== "missing") return null;
  const current = await resolveAdminOttoPeople(access, { kind: "names", names: [refs.resolution.name] });
  if (current.kind !== "missing") return null;
  return current;
}

async function validateReadRefs(access: WorkOsAccess, refs: Extract<StoredReadRefs, { kind: "read" }>): Promise<{ people: PersonRef[]; windows: LocalWindow[] | null } | null> {
  // Every pre-fix read ref lacked a safe result snapshot. Never turn one into
  // a current card that can contradict the stored reply.
  if (refs.snapshot === undefined) return null;
  const intent = refs.intent;
  let people: PersonRef[];
  if (intent.target.kind === "team") {
    const current = await resolveAdminOttoPeople(access, { kind: "team" });
    if (current.kind !== "resolved") return null;
    const currentIds = current.people.map((person) => person.id);
    if (refs.rosterIds.length && !sameStringSet(refs.rosterIds, currentIds)) return null;
    people = current.people;
  } else {
    const ids = refs.personIds.length ? refs.personIds : (intent.target.kind === "ids" ? intent.target.ids : []);
    if (ids.length) {
      const current = await resolveAdminOttoPeople(access, { kind: "ids", ids });
      if (current.kind !== "resolved") return null;
      people = current.people;
    } else {
      const current = await resolveAdminOttoPeople(access, intent.target);
      if (current.kind !== "resolved") return null;
      people = current.people;
    }
    if (!samePersonSnapshots(refs.people, people)) return null;
  }
  for (const name of refs.missing) {
    const current = await resolveAdminOttoPeople(access, { kind: "names", names: [name] });
    if (current.kind !== "missing") return null;
  }
  return { people, windows: refs.windows };
}

async function executeStoredRead(access: WorkOsAccess, refs: StoredReadRefs, now: Date): Promise<ExecutedRead> {
  if (refs.kind === "workflow") {
    const workflow = await loadOttoWorkflow(access, refs.workflowId, adminOttoWorkflowDeps(access, now));
    return { read: null, refs, reply: "", workflow };
  }
  if (refs.kind === "action") {
    return { read: null, refs, reply: refs.action.summary, pendingAction: await currentOttoAction(access, refs.action) };
  }
  if (refs.kind === "unsupported") {
    return { read: null, refs, reply: UNSUPPORTED_REPLY, errorCode: "unsupported" };
  }
  // A conversational turn persists only its own bounded, server-owned text.
  // There is no read to re-run and no error code: rehydration and replay return
  // the same natural reply instead of the unsupported fallback.
  if (refs.kind === "message") {
    return { read: null, refs, reply: refs.text };
  }
  if (refs.kind === "resolution") {
    const current = await validateResolutionRefs(access, refs);
    if (!current) return staleExecuted(refs);
    return { read: { kind: "resolution", resolution: current }, refs, reply: "" };
  }
  const validated = await validateReadRefs(access, refs);
  if (!validated) return staleExecuted(refs);
  const executed = await executeRead(access, refs.intent, validated.people, now, validated.windows, refs.missing);
  if (!executed.read || !snapshotMatches(refs.snapshot, executed.read)) return staleExecuted(refs);
  if (refs.recapKey) {
    const currentKey = executed.read.kind === "recap"
      ? executed.read.recap.reviewKey
      : executed.read.kind === "recaps" && executed.read.page.total === 0
        ? undefined
        : null;
    if (currentKey !== refs.recapKey) return staleExecuted(refs);
  }
  return { ...executed, refs };
}

function continuationKey(): Buffer {
  const databaseUrl = process.env.DATABASE_URL?.trim();
  if (!databaseUrl) throw new Error("DATABASE_URL is required to sign admin Otto continuations");
  return createHash("sha256")
    .update("work-os-admin-otto-continuation:v1\0")
    .update(databaseUrl)
    .digest();
}

function encodeContinuation(payload: ContinuationPayload): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const signature = createHmac("sha256", continuationKey()).update(body).digest("base64url");
  const token = `${body}.${signature}`;
  if (token.length > MAX_CONTINUATION) {
    throw new WorkOsValidationError("continuation exceeds the supported size; narrow the query");
  }
  return token;
}

function decodeContinuation(token: string): ContinuationPayload {
  if (!token || token.length > MAX_CONTINUATION) throw new WorkOsValidationError("continuation is invalid");
  const [body, signature, extra] = token.split(".");
  if (extra || !body || !signature || !/^[A-Za-z0-9_-]{43}$/.test(signature)) {
    throw new WorkOsValidationError("continuation is invalid");
  }
  const expected = createHmac("sha256", continuationKey()).update(body).digest();
  const received = Buffer.from(signature, "base64url");
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    throw new WorkOsValidationError("continuation is invalid");
  }
  let parsed: Partial<ContinuationPayload>;
  try {
    parsed = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as Partial<ContinuationPayload>;
  } catch {
    throw new WorkOsValidationError("continuation is invalid");
  }
  if (parsed.v !== 1 || (parsed.k !== "tasks" && parsed.k !== "records" && parsed.k !== "recaps")) {
    throw new WorkOsValidationError("continuation is invalid");
  }
  if (typeof parsed.t !== "string" || !UUID.test(parsed.t)
    || typeof parsed.o !== "string" || !UUID.test(parsed.o)
    || typeof parsed.m !== "string" || !UUID.test(parsed.m)
    || typeof parsed.u !== "string" || !UUID.test(parsed.u)
    || typeof parsed.ti !== "string" || !UUID.test(parsed.ti)) {
    throw new WorkOsValidationError("continuation is invalid");
  }
  const contextVersion = parsed.cv;
  if (typeof contextVersion !== "number" || !Number.isSafeInteger(contextVersion) || contextVersion < 1) {
    throw new WorkOsValidationError("continuation is invalid");
  }
  let intent: ReadIntent;
  try {
    intent = requireAdminOttoIntent(parsed.it);
  } catch {
    throw new WorkOsValidationError("continuation is invalid");
  }
  if (!Array.isArray(parsed.p) || parsed.p.length > MAX_PEOPLE) throw new WorkOsValidationError("continuation is invalid");
  const personIds: string[] = [];
  for (const value of parsed.p) {
    if (typeof value !== "string" || !UUID.test(value)) throw new WorkOsValidationError("continuation is invalid");
    personIds.push(value.toLowerCase());
  }
  const rosterIds = normalizeUuidList(parsed.r, 500);
  if (!rosterIds) throw new WorkOsValidationError("continuation is invalid");
  const windows = normalizeStoredWindows(parsed.w);
  if (parsed.w !== null && windows === null) throw new WorkOsValidationError("continuation is invalid");
  if (typeof parsed.c !== "string" || !parsed.c || parsed.c.length > 4096) {
    throw new WorkOsValidationError("continuation is invalid");
  }
  return {
    v: 1,
    k: parsed.k,
    t: parsed.t,
    o: parsed.o,
    m: parsed.m,
    u: parsed.u,
    cv: contextVersion,
    ti: parsed.ti,
    it: intent,
    p: personIds,
    r: rosterIds,
    w: windows,
    c: parsed.c,
  };
}

function withContinuation(
  read: AdminRead,
  refs: StoredReadRefs,
  access: WorkOsAccess,
  threadId: string,
  contextVersion: number,
  turnId: string,
): AdminRead {
  if (refs.kind !== "read" || read.kind === "recap" || read.kind === "resolution") return read;
  const page = read.page;
  if (!page.nextCursor) return read;
  const token = encodeContinuation({
    v: 1,
    k: read.kind,
    t: threadId,
    o: access.organizationId,
    m: access.membershipId,
    u: access.ctx.user.id,
    cv: contextVersion,
    ti: turnId,
    it: refs.intent,
    p: refs.personIds,
    r: refs.rosterIds,
    w: refs.windows,
    c: page.nextCursor,
  });
  return { ...read, page: { ...page, nextCursor: token } } as AdminRead;
}

function replyForContinuation(read: AdminRead, intent: ReadIntent | null): string {
  if (read.kind === "tasks") {
    const kind = intent?.overdueOnly ? "overdue task" : "open task";
    return `Loaded the next ${plural(read.page.items.length, kind)}.`;
  }
  if (read.kind === "records") {
    if (intent && isOttoEvidenceSource(intent.action)) {
      return replyFor(read, intent, read.people ?? []).reply;
    }
    const kind = intent?.action === "workday"
      ? "workday row"
      : intent?.action === "eods"
        ? "EOD report"
        : intent?.action === "reports"
          ? "report"
          : "record";
    return `Loaded the next ${plural(read.page.items.length, kind)}.`;
  }
  if (read.kind === "recaps") return `Loaded the next ${plural(read.page.items.length, "reviewed recap")}.`;
  return "Loaded the next result.";
}

type PreparedWrite = {
  threadId: string;
  version: number;
  turnId: string;
  requestId: string;
  text: string;
  assistantText: string;
  refs: StoredReadRefs;
  intent: ReadIntent | null;
  personIds: string[];
  pending: unknown;
};

async function pruneExpiredTurns(client: PoolClient, access: WorkOsAccess, threadId: string) {
  await client.query(`delete from work_admin_otto_turns
    where organization_id = $1 and thread_id = $2 and membership_id = $3
      and created_at < clock_timestamp() - interval '${RETENTION_DAYS} days'`,
  [access.organizationId, threadId, access.membershipId]);
}

async function writeNewThread(client: PoolClient, access: WorkOsAccess, write: PreparedWrite) {
  await client.query(`insert into work_admin_otto_threads
      (id, organization_id, membership_id, context_version, last_intent, resolved_person_ids, pending_resolution)
      values ($1,$2,$3,$4,$5::jsonb,$6::uuid[],$7::jsonb)`,
  [write.threadId, access.organizationId, access.membershipId, write.version,
    write.intent ? JSON.stringify(write.intent) : null, write.personIds, write.pending ? JSON.stringify(write.pending) : null]);
  await client.query(`insert into work_admin_otto_turns
      (id, thread_id, organization_id, membership_id, request_id, role, text, source_refs, created_at)
      values ($1,$2,$3,$4,$5,'user',$6,'{}'::jsonb,clock_timestamp())`,
  [randomUUID(), write.threadId, access.organizationId, access.membershipId, write.requestId, write.text]);
  await client.query(`insert into work_admin_otto_turns
      (id, thread_id, organization_id, membership_id, request_id, role, text, source_refs, created_at)
      values ($1,$2,$3,$4,$5,'assistant',$6,$7::jsonb,clock_timestamp())`,
  [write.turnId, write.threadId, access.organizationId, access.membershipId, write.requestId, write.assistantText, JSON.stringify(write.refs)]);
}

async function appendThreadTurn(client: PoolClient, access: WorkOsAccess, thread: ThreadRow, write: PreparedWrite) {
  const { rows } = await client.query<{ context_version: number | string }>(`update work_admin_otto_threads
      set context_version = context_version + 1,
          last_intent = coalesce($4::jsonb, last_intent),
          resolved_person_ids = $5::uuid[],
          pending_resolution = $6::jsonb,
          updated_at = clock_timestamp()
      where organization_id = $1 and id = $2 and membership_id = $3 and context_version = $7
      returning context_version`,
  [access.organizationId, thread.id, access.membershipId,
    write.intent ? JSON.stringify(write.intent) : null, write.personIds,
    write.pending ? JSON.stringify(write.pending) : null, Number(thread.context_version)]);
  if (!rows[0]) {
    throw new WorkOsConflictError("This conversation changed on another window. Refresh before replying.", "stale_context");
  }
  write.version = Number(rows[0].context_version);
  await pruneExpiredTurns(client, access, thread.id);
  await client.query(`insert into work_admin_otto_turns
      (id, thread_id, organization_id, membership_id, request_id, role, text, source_refs, created_at)
      values ($1,$2,$3,$4,$5,'user',$6,'{}'::jsonb,clock_timestamp())`,
  [randomUUID(), thread.id, access.organizationId, access.membershipId, write.requestId, write.text]);
  await client.query(`insert into work_admin_otto_turns
      (id, thread_id, organization_id, membership_id, request_id, role, text, source_refs, created_at)
      values ($1,$2,$3,$4,$5,'assistant',$6,$7::jsonb,clock_timestamp())`,
  [write.turnId, thread.id, access.organizationId, access.membershipId, write.requestId, write.assistantText, JSON.stringify(write.refs)]);
}

async function replay(
  access: WorkOsAccess,
  thread: ThreadRow,
  turn: TurnRow,
  deps: AdminOttoChatDeps,
  now: Date,
): Promise<ChatResult> {
  const refs = refsValue(turn.source_refs);
  if (!refs) throw new WorkOsConflictError("This conversation's saved result is no longer available.", "conversation_unavailable");
  const executed = await executeStoredRead(access, refs, now);
  if (executed.stale) {
    throw new WorkOsConflictError("This saved result changed. Ask again to get a current answer.", "stale_context");
  }
  await recheckAfterRead(access, deps);
  const result = executed.read ? withContinuation(executed.read, refs, access, thread.id, Number(thread.context_version), turn.id) : null;
  return {
    conversationId: thread.id,
    turnId: turn.id,
    reply: turn.text,
    result,
    ...(executed.pendingAction ? { pendingAction: executed.pendingAction } : {}),
    ...(executed.workflow ? { workflow: executed.workflow } : {}),
    contextVersion: Number(thread.context_version),
    ...(executed.errorCode ? { errorCode: executed.errorCode } : {}),
  };
}

async function continueRead(
  access: WorkOsAccess,
  token: string,
  deps: AdminOttoChatDeps,
  now: Date,
): Promise<{ read: AdminRead; threadId: string; turnId: string; contextVersion: number; refs: StoredReadRefs }> {
  const payload = decodeContinuation(token);
  if (payload.o !== access.organizationId || payload.m !== access.membershipId || payload.u !== access.ctx.user.id) {
    throw new WorkOsConflictError("This continuation belongs to another conversation.", "conversation_unavailable");
  }
  const thread = await loadThread(access, payload.t);
  if (!thread) throw new WorkOsConflictError("This conversation is no longer available.", "conversation_unavailable");
  if (Number(thread.context_version) !== payload.cv) {
    throw new WorkOsConflictError("This conversation moved on. Refresh the result before loading more.", "stale_context");
  }
  const stored = threadIntent(thread.last_intent);
  if (!stored || JSON.stringify(stored) !== JSON.stringify(payload.it)) {
    throw new WorkOsConflictError("This conversation moved on. Refresh the result before loading more.", "stale_context");
  }
  const turn = await findDuplicateTurnById(access, payload.t, payload.ti);
  if (!turn) throw new WorkOsConflictError("This conversation's saved result is no longer available.", "conversation_unavailable");

  const intent = payload.it;
  let people: PersonRef[];
  if (intent.target.kind === "team") {
    const resolution = await resolveAdminOttoPeople(access, { kind: "team" });
    if (resolution.kind !== "resolved") throw new WorkOsConflictError("The conversation target changed.", "conversation_unavailable");
    people = resolution.people;
    if (payload.r.length && !sameStringSet(payload.r, people.map((person) => person.id))) {
      throw new WorkOsConflictError("The team changed. Refresh the result before loading more.", "stale_context");
    }
  } else {
    const resolution = await resolveAdminOttoPeople(access, { kind: "ids", ids: payload.p });
    if (resolution.kind !== "resolved") throw new WorkOsConflictError("The conversation target is no longer active.", "conversation_unavailable");
    people = resolution.people;
  }
  const refs: Extract<StoredReadRefs, { kind: "read" }> = {
    v: 1,
    kind: "read",
    intent: resolvedTarget(intent, people),
    personIds: intent.target.kind === "team" ? [] : people.map((person) => person.id),
    people: intent.target.kind === "team" ? [] : personSnapshots(people),
    rosterIds: intent.target.kind === "team" ? people.map((person) => person.id).sort() : [],
    windows: payload.w,
    missing: [],
  };
  if (payload.k === "tasks") {
    const page = await listAdminOttoTasks(access, {
      personIds: intent.target.kind === "team" ? null : people.map((person) => person.id),
      overdueOnly: intent.overdueOnly,
      cursor: payload.c,
      now,
    });
    const read: AdminRead = { kind: "tasks", page, people };
    return { read: withContinuation(read, refs, access, thread.id, payload.cv, payload.ti), threadId: thread.id, turnId: payload.ti, contextVersion: payload.cv, refs };
  }
  if (!payload.w) throw new WorkOsValidationError("continuation is invalid");
  if (payload.k === "records") {
    const sources = recordSources(intent);
    const page = await listAdminOttoRecords(access, {
      windows: payload.w,
      cursor: payload.c,
      ...(sources ? { sources } : {}),
    });
    const read: AdminRead = { kind: "records", page, windows: payload.w, people,
      ...(isOttoEvidenceSource(intent.action) ? { evidenceSource: intent.action } : {}) };
    return { read: withContinuation(read, refs, access, thread.id, payload.cv, payload.ti), threadId: thread.id, turnId: payload.ti, contextVersion: payload.cv, refs };
  }
  const page = await listAdminOttoRecaps(access, {
    windows: payload.w,
    latest: intent.latest,
    cursor: payload.c,
  });
  const read: AdminRead = { kind: "recaps", page };
  return { read: withContinuation(read, refs, access, thread.id, payload.cv, payload.ti), threadId: thread.id, turnId: payload.ti, contextVersion: payload.cv, refs };
}

async function findDuplicateTurnById(access: WorkOsAccess, threadId: string, turnId: string): Promise<TurnRow | undefined> {
  const { rows } = await getPool().query<TurnRow>(`select id, role, text, source_refs, created_at
    from work_admin_otto_turns
    where organization_id = $1 and thread_id = $2 and membership_id = $3 and id = $4
      and created_at >= clock_timestamp() - interval '${RETENTION_DAYS} days'`,
  [access.organizationId, threadId, access.membershipId, turnId]);
  return rows[0];
}

function stateFromResolution(intent: ReadIntent, resolution: TargetResolution): PendingTargetState | null {
  if (!resolution.ambiguous.length && !resolution.missing.length) return null;
  return {
    v: 1,
    intent,
    resolved: dedupePeople(resolution.people),
    ambiguous: resolution.ambiguous,
    missing: resolution.missing,
  };
}

async function executeTargetResolution(
  access: WorkOsAccess,
  intent: ReadIntent,
  resolution: TargetResolution,
  now: Date,
): Promise<ExecutedRead> {
  const state = stateFromResolution(intent, resolution);
  if (state?.ambiguous.length) return resolutionExecuted(intent, state, resolution.replyOverride);
  if (resolution.people.length) {
    const finalIntent: ReadIntent = intent.target.kind === "team"
      ? intent
      : { ...intent, target: { kind: "ids", ids: resolution.people.map((person) => person.id) } };
    const executed = await executeRead(access, finalIntent, resolution.people, now, null, resolution.missing);
    return withMissingNote(executed, resolution.missing);
  }
  if (state) return resolutionExecuted(intent, state, resolution.replyOverride);
  return resolutionExecuted(intent, {
    v: 1, intent, resolved: [], ambiguous: [], missing: ["the requested employees"],
  }, resolution.replyOverride);
}

function prepareWrite(
  thread: ThreadRow | undefined,
  executed: ExecutedRead,
  request: { requestId: string; text: string },
  newId: () => string,
): PreparedWrite {
  let intent: ReadIntent | null = null;
  let personIds: string[] = [];
  let pending: PendingTargetState | null = null;
  if (executed.subject) {
    ({ intent, personIds, pending } = executed.subject);
  } else if (executed.refs.kind === "read") {
    intent = executed.refs.intent;
    personIds = executed.refs.personIds;
  } else if (executed.refs.kind === "resolution") {
    pending = executed.refs.pending;
    intent = pending?.intent ?? null;
    personIds = pending?.resolved.map((person) => person.id) ?? [];
  } else {
    intent = thread ? threadIntent(thread.last_intent) : null;
    personIds = thread?.resolved_person_ids ?? [];
    pending = thread ? pendingTargetState(thread.pending_resolution) : null;
  }
  return {
    threadId: thread?.id ?? newId(),
    version: thread ? Number(thread.context_version) + 1 : 1,
    turnId: newId(),
    requestId: request.requestId,
    text: request.text,
    assistantText: executed.reply,
    refs: executed.refs,
    intent,
    personIds,
    pending,
  };
}

async function commitOrReplay(
  access: WorkOsAccess,
  thread: ThreadRow | undefined,
  request: NormalizedRequest,
  write: PreparedWrite,
  deps: AdminOttoChatDeps,
  now: Date,
): Promise<ChatResult | null> {
  const duplicate = await transaction(async (client) => {
    await assertCurrentAccess(client, access);
    const fence = await client.query<{ abandoned: boolean }>(`insert into work_admin_otto_request_fences
      (organization_id,membership_id,user_id,request_id) values ($1,$2,$3,$4)
      on conflict (organization_id,membership_id,user_id,request_id) do update set request_id=excluded.request_id
      returning abandoned`, [access.organizationId, access.membershipId, access.ctx.user.id, request.requestId]);
    if (fence.rows[0]?.abandoned) throw new WorkOsConflictError("This chat was discarded. Start a new request.", "conversation_unavailable");
    const { rows } = await client.query(`insert into work_admin_otto_chat_requests
      (organization_id,membership_id,user_id,request_id,request_hash,requested_conversation_id,thread_id,turn_id)
      values ($1,$2,$3,$4,$5,$6,$7,$8)
      on conflict (organization_id,membership_id,user_id,request_id) do nothing
      returning request_id`,
    [access.organizationId, access.membershipId, access.ctx.user.id, request.requestId,
      requestHash(request), request.conversationId, write.threadId, write.turnId]);
    if (!rows.length) {
      // PostgreSQL's unique check waits for the competing transaction. This
      // subsequent READ COMMITTED statement sees only its committed result;
      // a rollback instead lets our INSERT win. Never catch/ignore a raw 23505.
      const existing = await loadCommittedRequest(access, request, client);
      if (!existing) throw new WorkOsConflictError("This request changed. Retry it.", "stale_context");
      return existing;
    }
    if (thread) await appendThreadTurn(client, access, thread, write);
    else await writeNewThread(client, access, write);
    if (write.refs.kind === "workflow") {
      await client.query(`update work_admin_otto_workflows set thread_id=$2 where id=$1
        and organization_id=$3 and membership_id=$4 and user_id=$5 and abandoned_at is null`,
      [write.refs.workflowId, write.threadId, access.organizationId, access.membershipId, access.ctx.user.id]);
    }
    return null;
  });
  return duplicate ? replayCommittedRequest(access, duplicate, deps, now) : null;
}

async function persistExecution(
  access: WorkOsAccess,
  thread: ThreadRow | undefined,
  request: NormalizedRequest,
  executed: ExecutedRead,
  deps: AdminOttoChatDeps,
  now: Date,
  newId: () => string,
): Promise<ChatResult> {
  const write = prepareWrite(thread, executed, request, newId);
  let replayed: ChatResult | null;
  try {
    replayed = await commitOrReplay(access, thread, request, write, deps, now);
  } catch (error) {
    if (executed.workflow) await abandonOttoWorkflow(access, executed.workflow.id).catch(() => undefined);
    throw error;
  }
  if (replayed) return replayed;
  const read = executed.read
    ? withContinuation(executed.read, executed.refs, access, write.threadId, write.version, write.turnId)
    : null;
  return {
    conversationId: write.threadId,
    turnId: write.turnId,
    reply: executed.reply,
    result: read,
    ...(executed.pendingAction ? { pendingAction: executed.pendingAction } : {}),
    ...(executed.workflow ? { workflow: executed.workflow } : {}),
    contextVersion: write.version,
    ...(executed.errorCode ? { errorCode: executed.errorCode } : {}),
  };
}

/**
 * Execute one bounded admin chat turn or a server-issued continuation.
 *
 * The service re-reads the thread and uses `context_version` as a compare-and-
 * set fence. Reads run before the write; the route supplies `revalidateAccess`
 * so a long model/read interval is followed by a fresh read authorization.
 */
export async function executeAdminOttoChat(
  access: WorkOsAccess,
  input: ChatRequest,
  deps: AdminOttoChatDeps = {},
): Promise<ChatResult> {
  requireAdmin(access);
  const request = normalizeRequest(input);
  const fence = await queryOne<WorkAdminOttoRequestFenceRow>(
    getPool(),
    `select abandoned from work_admin_otto_request_fences
    where organization_id=$1 and membership_id=$2 and user_id=$3 and request_id=$4`,
    [access.organizationId, access.membershipId, access.ctx.user.id, request.requestId],
  );
  if (fence?.abandoned) throw new WorkOsConflictError("This chat was discarded. Start a new request.", "conversation_unavailable");
  const now = deps.now?.() ?? new Date();
  const newId = deps.newId ?? randomUUID;

  // Explicit conversation authorization precedes replay lookup, even when a
  // caller knows one of their own valid request ids but supplies a foreign id.
  const thread = request.conversationId ? await loadThread(access, request.conversationId) : undefined;
  if (request.conversationId && !thread) {
    throw new WorkOsConflictError("This conversation is no longer available.", "conversation_unavailable");
  }
  const committed = await loadCommittedRequest(access, request);
  if (committed) return replayCommittedRequest(access, committed, deps, now);

  if (request.continuation) {
    const continued = await continueRead(access, request.continuation, deps, now);
    await recheckAfterRead(access, deps);
    return {
      conversationId: continued.threadId,
      turnId: continued.turnId,
      reply: replyForContinuation(continued.read, continued.refs.kind === "read" ? continued.refs.intent : null),
      result: continued.read,
      contextVersion: continued.contextVersion,
    };
  }

  if (thread) {
    const duplicate = await findDuplicateTurn(access, thread.id, request.requestId);
    // Legacy turns have no immutable payload binding. Fail closed rather than
    // returning a different intent under an unverified reused request id.
    if (duplicate) throw new WorkOsConflictError("This request id has no replay identity. Start a new request.", "request_id_reused");
  }
  const pending = thread ? pendingTargetState(thread.pending_resolution) : null;

  if (request.choicePersonId) {
    if (!thread) throw new WorkOsValidationError("A conversation is required to choose an employee.");
    if (!pending?.ambiguous.length) throw new WorkOsValidationError("There is no pending employee choice.");
    const group = pending.ambiguous[0];
    const choice = group.choices.find((person) => person.id === request.choicePersonId);
    if (!choice) throw new WorkOsValidationError("That employee is not one of the pending choices.");
    const chosen = await resolveAdminOttoPeople(access, { kind: "ids", ids: [choice.id] });
    if (chosen.kind !== "resolved") throw new WorkOsValidationError("That employee is no longer active in this organization.");

    const resolved: PersonRef[] = [];
    const unavailable = [...pending.missing];
    for (const person of pending.resolved) {
      const current = await resolveAdminOttoPeople(access, { kind: "ids", ids: [person.id] });
      if (current.kind === "resolved") resolved.push(current.people[0]);
      else unavailable.push(person.displayName);
    }
    resolved.push(chosen.people[0]);
    const remaining: AmbiguousGroup[] = [];
    for (const group of pending.ambiguous.slice(1)) {
      const current = await resolveAdminOttoPeople(access, { kind: "names", names: [group.name] });
      if (current.kind === "ambiguous") remaining.push({ name: current.name, choices: current.choices });
      else if (current.kind === "resolved") resolved.push(...current.people);
      else unavailable.push(current.name);
    }
    for (const name of pending.missing) {
      const current = await resolveAdminOttoPeople(access, { kind: "names", names: [name] });
      if (current.kind === "ambiguous") remaining.push({ name: current.name, choices: current.choices });
      else if (current.kind === "resolved") resolved.push(...current.people);
      else unavailable.push(current.name);
    }
    const state: PendingTargetState = {
      v: 1,
      intent: pending.intent,
      resolved: dedupePeople(resolved),
      ambiguous: remaining,
      missing: [...new Set(unavailable)],
    };
    let executed: ExecutedRead;
    if (state.ambiguous.length) {
      executed = resolutionExecuted(pending.intent, state);
    } else if (state.resolved.length) {
      executed = withMissingNote(await executeRead(access, {
        ...pending.intent,
        target: { kind: "ids", ids: state.resolved.map((person) => person.id) },
      }, state.resolved, now, null, state.missing), state.missing);
    } else {
      executed = resolutionExecuted(pending.intent, state);
    }
    await recheckAfterRead(access, deps);
    return persistExecution(access, thread, request, executed, deps, now, newId);
  }

  // A plural follow-up cannot widen a pending choice. This runs before the
  // model only for unambiguous plural pronouns; singular possessives such as
  // "David ... his EOD" still reach the model and stay scoped to David.
  const evidenceRequest = explicitEvidenceRequest(request.text);
  if (!evidenceRequest?.target && thread && pending?.ambiguous.length && pluralPronounFollowUp(request.text) && !explicitTeam(request.text)) {
    const executed = resolutionExecuted(pending.intent, pending);
    return persistExecution(access, thread, request, executed, deps, now, newId);
  }

  const turns = thread ? await loadTurns(access, thread.id) : [];
  const context: AdminOttoIntentContext = thread
    ? await parserContext(access, thread, turns)
    : { people: [], lastIntent: null, conversation: [] };

  // Every ordinary turn is model-backed. The same OpenRouter model/config as
  // the employee assistant answers conversationally and may select one typed
  // read; there is no canned greeting/capability/unsupported path here.
  const interpretation: AdminOttoInterpretation = deps.interpret
    ? await deps.interpret(request.text, context)
    : deps.parseIntent
      ? { reply: "", intent: await deps.parseIntent(request.text, context) }
      : await parseAdminOttoInterpretation(request.text, context, { now });

  if (interpretation.steps?.length) {
    const actions = interpretation.steps.flatMap(step => step.intent ? [step.intent.action] : []);
    if (evidenceRequest && actions.length && (
      !evidenceRequest.sources.every(source => actions.includes(source))
      || actions.some(action => action === "records" || (isOttoEvidenceSource(action) && !evidenceRequest.sources.includes(action)))
    )) {
      const reply = "I couldn’t separate the requested evidence sources. Ask for one provider at a time and name the employee.";
      return persistExecution(access, thread, request, { read: null, refs: adminOttoMessageRef(reply), reply }, deps, now, newId);
    }
    let subject: ExecutedRead["subject"];
    const evidenceSteps = interpretation.steps.filter(step => step.intent && isOttoEvidenceSource(step.intent.action));
    const sharedNamedTarget = evidenceRequest?.target?.kind === "names" ? evidenceRequest.target : null;
    if (evidenceRequest && evidenceSteps.length) {
      for (const step of evidenceSteps) {
        if (!step.intent || !sharedNamedTarget) continue;
        if (step.intent.target.kind === "context" || step.intent.target.kind === "ids") {
          step.intent = { ...step.intent, target: sharedNamedTarget };
        }
      }
      const targets = evidenceSteps.flatMap(step => step.intent?.target.kind === "names" ? step.intent.target.names : []);
      const subjectNames = [...new Set(targets)];
      if (subjectNames.length && subjectNames.every(name => nameAuthorizedForRead(name, request.text, context))) {
        const subjectIntent = { ...evidenceSteps[0].intent!, target: { kind: "names" as const, names: subjectNames } };
        const resolution = await resolveTargetRequest(access, subjectIntent.target);
        const state = stateFromResolution(subjectIntent, resolution);
        if (state) {
          const reply = "Please repeat the comparison with the employee’s full name so I can read both requested sources. I didn’t search other records.";
          return persistExecution(access, thread, request, { read: null, refs: adminOttoMessageRef(reply), reply,
            subject: { intent: { ...subjectIntent, target: { kind: "context" } }, personIds: [], pending: null } }, deps, now, newId);
        }
        // An ambiguous singular pronoun after work for several subjects must
        // never fall back to the previous resolved employee.
        if (resolution.people.length !== 1) {
          const reply = "Ask for one employee at a time when comparing evidence sources.";
          return persistExecution(access, thread, request, { read: null, refs: adminOttoMessageRef(reply), reply,
            subject: { intent: { ...subjectIntent, target: { kind: "context" } }, personIds: [], pending: null } }, deps, now, newId);
        }
        subject = { intent: subjectIntent, personIds: resolution.people.map(person => person.id), pending: null };
      }
    }
    const planTargets: Target[] = interpretation.steps.flatMap((step) =>
      step.intent && step.intent.target.kind !== "context" ? [step.intent.target] : []);
    const firstPlanTarget = planTargets.length ? planTargets[0]! : null;
    let priorTarget: Target | null = null;
    for (const step of interpretation.steps) {
      if (step.operation) {
        if (step.operation.person_names.some((name) => !nameAuthorizedByText(name, request.text))) {
          throw new WorkOsValidationError("Name the people you want included in this request.");
        }
      }
      if (!step.intent) continue;
      if (step.intent.target.kind === "context") {
        const resolvedIds = thread?.resolved_person_ids ?? [];
        let carried: Target | null = priorTarget
          ?? (resolvedIds.length ? { kind: "ids", ids: resolvedIds } : null);
        if (!carried && thread) {
          const last = threadIntent(thread.last_intent);
          if (last?.target.kind === "team") {
            carried = { kind: "team" };
          } else if (last) {
            const lastResolution = await resolveTargetRequest(access, last.target);
            if (!lastResolution.ambiguous.length && !lastResolution.missing.length && lastResolution.people.length) {
              carried = { kind: "ids", ids: lastResolution.people.map((person) => person.id) };
            }
          }
        }
        if (!carried) carried = firstPlanTarget;
        if (!carried) throw new WorkOsValidationError("Name the people for this request.");
        step.intent = { ...step.intent, target: carried };
        priorTarget = carried;
        continue;
      }
      priorTarget = step.intent.target;
      if (step.intent.target.kind === "names"
        && step.intent.target.names.some((name) => !nameAuthorizedForRead(name, request.text, context))) {
        throw new WorkOsValidationError("Name the people you want included in this request.");
      }
      if (step.intent.target.kind === "team" && !explicitTeam(request.text)) {
        throw new WorkOsValidationError("Name the people or explicitly request the whole team.");
      }
      if (step.intent.target.kind === "ids" && step.intent.target.ids.some((id) => !allowedModelIds(context, thread, pending).has(id))) {
        throw new WorkOsValidationError("Name the people rather than supplying unresolved IDs.");
      }
    }
    const workflow = await startOttoWorkflow(access, request.requestId, request.text, interpretation.steps,
      adminOttoWorkflowDeps(access, now, deps));
    if (!subject) {
      const readSteps = interpretation.steps.filter((step) => step.intent);
      if (readSteps.length) {
        const firstIntent = readSteps[0]!.intent!;
        let team = false;
        let ambiguous = false;
        const personIds: string[] = [];
        for (const step of readSteps) {
          const target = step.intent!.target;
          if (target.kind === "team") {
            team = true;
            continue;
          }
          if (target.kind === "context") {
            ambiguous = true;
            break;
          }
          const resolution = await resolveTargetRequest(access, target);
          if (resolution.ambiguous.length || resolution.missing.length || !resolution.people.length) {
            ambiguous = true;
            break;
          }
          for (const person of resolution.people) {
            if (!personIds.includes(person.id)) personIds.push(person.id);
          }
        }
        if (!ambiguous && (team || personIds.length)) {
          subject = team
            ? { intent: { ...firstIntent, target: { kind: "team" } }, personIds: [], pending: null }
            : { intent: { ...firstIntent, target: { kind: "ids", ids: personIds } }, personIds, pending: null };
        } else {
          subject = {
            intent: { ...firstIntent, target: { kind: "context" } },
            personIds: [],
            pending: null,
          };
        }
      }
    }
    await recheckAfterRead(access, deps);
    return persistExecution(access, thread, request, {
      read: null, refs: { v: 1, kind: "workflow", workflowId: workflow.id }, workflow, subject,
      reply: interpretation.steps.some(step => step.operation)
        ? "Here is the result of each request. Task changes await your approval."
        : "Here are the results, separated by request.",
    }, deps, now, newId);
  }

  if (interpretation.operation) {
    const unauthorized = interpretation.operation.person_names.find((name) => !nameAuthorizedByText(name, request.text));
    if (unauthorized) {
      const executed: ExecutedRead = {
        read: null,
        refs: adminOttoMessageRef("I can only assign people you named in this message."),
        reply: "I can only assign people you named in this message.",
      };
      return persistExecution(access, thread, request, executed, deps, now, newId);
    }
    const action = await (deps.executeOperation ?? executeAdminOttoOperation)(
      access, interpretation.operation, `otto-request:${request.requestId}`,
    );
    await recheckAfterRead(access, deps);
    const executed: ExecutedRead = {
      read: null,
      refs: action.pendingAction ? { v: 1, kind: "action", action: action.pendingAction } : adminOttoMessageRef(action.reply),
      reply: action.reply,
      ...(action.pendingAction ? { pendingAction: action.pendingAction } : {}),
    };
    return persistExecution(access, thread, request, executed, deps, now, newId);
  }

  let selectedIntent = interpretation.intent;
  const reportAboutProvider = (selectedIntent?.action === "eods" || selectedIntent?.action === "reports")
    && /\b(?:eod|end[- ]of[- ]day|reports?)\b.*\b(?:about|covering|discussing|mentions?)\b/i.test(request.text);
  if (evidenceRequest && !interpretation.operation && !reportAboutProvider) {
    const [source] = evidenceRequest.sources;
    const target = !selectedIntent || selectedIntent.target.kind === "context" || selectedIntent.target.kind === "ids"
      ? evidenceRequest.target ?? selectedIntent?.target
      : selectedIntent.target;
    const hasExplicitWindow = Boolean(selectedIntent?.date || selectedIntent?.from || selectedIntent?.through
      || selectedIntent?.relativeDay || selectedIntent?.relativeMinutes != null
      || selectedIntent?.fromTime || selectedIntent?.throughTime);
    const relativeDay = hasExplicitWindow ? (selectedIntent?.relativeDay ?? null) : fallbackEvidenceDay(request.text);
    if (evidenceRequest.sources.length !== 1 || !target || relativeDay === undefined) {
      const reply = "Please specify one evidence provider, the employee, and any date or time range you want searched. I didn’t search other sources.";
      return persistExecution(access, thread, request, { read: null, refs: adminOttoMessageRef(reply), reply }, deps, now, newId);
    }
    selectedIntent = {
      action: source, target, relativeDay,
      date: selectedIntent?.date ?? null, from: selectedIntent?.from ?? null, through: selectedIntent?.through ?? null,
      fromTime: selectedIntent?.fromTime ?? null, throughTime: selectedIntent?.throughTime ?? null,
      timeZone: selectedIntent?.timeZone ?? null, relativeMinutes: selectedIntent?.relativeMinutes ?? null,
      overdueOnly: false, latest: false,
    };
  }
  if (!selectedIntent) {
    if (interpretation.reply) {
      const executed: ExecutedRead = {
        read: null,
        refs: adminOttoMessageRef(interpretation.reply),
        reply: interpretation.reply,
      };
      await recheckAfterRead(access, deps);
      return persistExecution(access, thread, request, executed, deps, now, newId);
    }
    if (deps.parseIntent) {
      const executed: ExecutedRead = {
        read: null,
        refs: { v: 1, kind: "unsupported" },
        reply: UNSUPPORTED_REPLY,
        errorCode: "unsupported",
      };
      return persistExecution(access, thread, request, executed, deps, now, newId);
    }
    throw new AdminOttoIntentUnavailableError("ai_malformed", "Admin Otto returned neither a reply nor a read intent");
  }

  // Even an injected parser is held to the typed contract before any read.
  const parsedIntent = requireAdminOttoIntent(selectedIntent);
  const teamExplicit = explicitTeam(request.text);
  // The model's `context` target is the primary pronoun signal. The regex is
  // only a fallback for a parser that named nobody the administrator actually
  // wrote; a named request such as "What did David finish in his EOD?" must
  // stay scoped to David, never add the previously resolved person.
  const authorizedNames = parsedIntent.target.kind === "names"
    ? parsedIntent.target.names.filter((name) => nameAuthorizedForRead(name, request.text, context))
    : [];
  const followUp = parsedIntent.target.kind === "context"
    || (!authorizedNames.length && pronounFollowUp(request.text))
    || (authorizedNames.length > 0 && pluralPronounFollowUp(request.text));
  let intent = parsedIntent;
  let resolution: TargetResolution;

  // A pending unresolved target stays unresolved on a true pronoun follow-up.
  // The server never widens "their" to the roster while a choice is outstanding.
  if (thread && pending && followUp && !teamExplicit
    && (pending.ambiguous.length || (!pending.resolved.length && pending.missing.length))) {
    const state = { ...pending, intent: { ...parsedIntent, target: pending.intent.target } };
    const executed = resolutionExecuted(state.intent, state);
    return persistExecution(access, thread, request, executed, deps, now, newId);
  }

  if (teamExplicit) {
    intent = { ...parsedIntent, target: { kind: "team" } };
    resolution = await resolveTargetRequest(access, intent.target);
  } else if (followUp) {
    let base: PersonRef[] = [];
    let baseTeam = false;
    const resolvedIds = (thread?.resolved_person_ids ?? []).filter((id) => UUID.test(id));
    if (resolvedIds.length) {
      const current = await resolveAdminOttoPeople(access, { kind: "ids", ids: resolvedIds });
      if (current.kind !== "resolved") {
        const executed = resolutionExecuted(parsedIntent, {
          v: 1, intent: parsedIntent, resolved: [], ambiguous: [], missing: ["a previously resolved employee"],
        }, "I can't reapply that follow-up because a previously resolved employee is no longer active. Name the employees again.");
        return persistExecution(access, thread, request, executed, deps, now, newId);
      }
      base = current.people;
    } else {
      const last = thread ? threadIntent(thread.last_intent) : null;
      if (last) {
        const lastResolution = await resolveTargetRequest(access, last.target);
        if (lastResolution.ambiguous.length || lastResolution.missing.length) {
          const state = stateFromResolution(last, lastResolution);
          if (state) {
            return persistExecution(access, thread, request,
              resolutionExecuted(last, state), deps, now, newId);
          }
        }
        base = lastResolution.people;
        baseTeam = last.target.kind === "team";
      }
    }
    if (!base.length && !baseTeam) {
      const executed = resolutionExecuted(parsedIntent, {
        v: 1, intent: parsedIntent, resolved: [], ambiguous: [], missing: ["the employees you are referring to"],
      }, "I don't have a previous employee set to apply that follow-up to. Name the employees.");
      return persistExecution(access, thread, request, executed, deps, now, newId);
    }
    const newNames = parsedIntent.target.kind === "names"
      ? parsedIntent.target.names.filter((name) => nameAuthorizedForRead(name, request.text, context)
        && !base.some((person) => normalizeText(person.displayName) === normalizeText(name)))
      : [];
    if (newNames.length) {
      intent = { ...parsedIntent, target: { kind: "names", names: newNames } };
      resolution = await resolveTargetRequest(access, intent.target, base);
    } else {
      intent = baseTeam
        ? { ...parsedIntent, target: { kind: "team" } }
        : { ...parsedIntent, target: { kind: "ids", ids: base.map((person) => person.id) } };
      resolution = { people: base, ambiguous: [], missing: [] };
    }
  } else if (parsedIntent.target.kind === "ids") {
    // A model-supplied id is usable only when it is already part of this
    // conversation's resolved directory. It can never widen scope; an explicit
    // id pasted by the administrator is still resolved against the roster.
    const allowed = allowedModelIds(context, thread, pending);
    if (parsedIntent.target.ids.some((id) => !allowed.has(id))) {
      const executed = resolutionExecuted(parsedIntent, {
        v: 1, intent: parsedIntent, resolved: [], ambiguous: [], missing: ["a requested employee id"],
      }, "That employee is not part of this conversation's resolved directory. Name the employee instead.");
      return persistExecution(access, thread, request, executed, deps, now, newId);
    }
    resolution = await resolveTargetRequest(access, parsedIntent.target);
  } else if (parsedIntent.target.kind === "names") {
    const unauthorized = parsedIntent.target.names.find((name) => !nameAuthorizedForRead(name, request.text, context));
    if (unauthorized) {
      const executed = resolutionExecuted(parsedIntent, {
        v: 1, intent: parsedIntent, resolved: [], ambiguous: [], missing: [unauthorized],
      }, "I couldn't verify that employee name in your request. Name the employee exactly as you want them read.");
      return persistExecution(access, thread, request, executed, deps, now, newId);
    }
    resolution = await resolveTargetRequest(access, parsedIntent.target);
  } else {
    resolution = await resolveTargetRequest(access, parsedIntent.target);
  }

  let executed = await executeTargetResolution(access, intent, resolution, now);
  const missing = executed.refs.kind === "read" ? executed.refs.missing : [];
  const legacyIntentOnly = !deps.interpret && !!deps.parseIntent;
  if (!legacyIntentOnly && executed.read && executed.read.kind !== "resolution" && !missing.length) {
    const summarize = deps.summarizeRead
      ? deps.summarizeRead(request.text, executed.read, resolution.people, context.conversation)
      : deps.interpret
        ? Promise.resolve(null)
        : summarizeAdminOttoRead(request.text, executed.read, resolution.people, context.conversation, { now });
    const summarized = await summarize.catch(() => null);
    if (summarized) executed = { ...executed, reply: summarized };
  }
  await recheckAfterRead(access, deps);
  return persistExecution(access, thread, request, executed, deps, now, newId);
}

/** Internal typed continuation read. The route exposes it through the POST
 * `continuation` field; it never adds a conversation turn. */
export async function continueAdminOttoRead(
  access: WorkOsAccess,
  token: string,
  deps: AdminOttoChatDeps = {},
): Promise<AdminRead> {
  requireAdmin(access);
  const now = deps.now?.() ?? new Date();
  const read = (await continueRead(access, token, deps, now)).read;
  await recheckAfterRead(access, deps);
  return read;
}

/** Rehydrate the bounded last-24-turn window and re-run the typed read from the
 * stored source references. Complete team results are never persisted. */
export async function loadAdminOttoThread(
  access: WorkOsAccess,
  conversationId: string,
  deps: AdminOttoChatDeps = {},
): Promise<AdminOttoThreadView> {
  requireAdmin(access);
  const id = uuid(conversationId, "conversationId");
  const thread = await loadThread(access, id);
  if (!thread) throw new WorkOsConflictError("This conversation is no longer available.", "conversation_unavailable");
  const rows = await loadTurns(access, id);
  const turnActions = new Map<string, Pick<AdminOttoThreadTurn, "pendingAction" | "workflow">>();
  for (const turn of rows) {
    if (turn.role !== "assistant") continue;
    const refs = refsValue(turn.source_refs);
    if (refs?.kind === "action" || refs?.kind === "workflow") {
      const executed = await executeStoredRead(access, refs, deps.now?.() ?? new Date());
      turnActions.set(turn.id, { pendingAction: executed.pendingAction, workflow: executed.workflow });
    }
  }
  const latestAssistant = [...rows].reverse().find((row) => row.role === "assistant");
  let result: AdminRead | null = null;
  let resultStatus: AdminOttoThreadView["resultStatus"] = "unavailable";
  if (latestAssistant) {
    const refs = refsValue(latestAssistant.source_refs);
    if (refs) {
      const executed = await executeStoredRead(access, refs, deps.now?.() ?? new Date());
      if (executed.stale) {
        resultStatus = "stale";
      } else {
        resultStatus = "ready";
        if (executed.read) {
          result = withContinuation(executed.read, refs, access, id, Number(thread.context_version), latestAssistant.id);
        }
      }
    }
  }
  await recheckAfterRead(access, deps);
  return {
    conversationId: id,
    contextVersion: Number(thread.context_version),
    turns: rows.map((row) => ({
      turnId: row.id,
      role: row.role,
      text: row.text,
      createdAt: safeIso(row.created_at),
      ...turnActions.get(row.id),
    })),
    result,
    resultStatus,
  };
}

/** Reuses the existing authorized typed readers. Only source references, not
 * entire team result sets, are saved in workflow progress. */
export async function discardAdminOttoConversation(access: WorkOsAccess, input: { conversationId: string | null; requestId?: string | null }) {
  requireAdmin(access);
  const conversationId = input.conversationId ? uuid(input.conversationId, "conversationId") : null;
  const requestId = input.requestId ? uuid(input.requestId, "requestId") : null;
  if (conversationId && !await loadThread(access, conversationId)) {
    throw new WorkOsConflictError("This conversation is no longer available.", "conversation_unavailable");
  }
  await transaction(async (client) => {
    await assertCurrentAccess(client, access);
    const fenceRequest = async (id: string) => client.query(`insert into work_admin_otto_request_fences
      (organization_id,membership_id,user_id,request_id,abandoned) values ($1,$2,$3,$4,true)
      on conflict (organization_id,membership_id,user_id,request_id) do update set abandoned=true`,
    [access.organizationId, access.membershipId, access.ctx.user.id, id]);
    if (requestId) await fenceRequest(requestId);
    // A first send may have committed while the client still knew no thread.
    // Resolve that thread inside the same transaction so its legacy single
    // preview is abandoned and its turns stop being reachable.
    const committedThread = requestId
      ? (await client.query<{ thread_id: string }>(`select thread_id from work_admin_otto_chat_requests
          where organization_id=$1 and membership_id=$2 and user_id=$3 and request_id=$4 for update`,
        [access.organizationId, access.membershipId, access.ctx.user.id, requestId])).rows[0]?.thread_id
      : null;
    const targets = [...new Set([conversationId, committedThread].filter((id): id is string => !!id))];
    for (const target of targets) {
      const requests = await client.query<{ request_id: string }>(`select request_id from work_admin_otto_chat_requests
        where organization_id=$1 and membership_id=$2 and user_id=$3 and thread_id=$4 order by request_id`,
      [access.organizationId, access.membershipId, access.ctx.user.id, target]);
      for (const request of requests.rows) await fenceRequest(request.request_id);
    }
    const workflows = await client.query<{ id: string }>(`update work_admin_otto_workflows set abandoned_at=now()
      where organization_id=$1 and membership_id=$2 and user_id=$3 and
        (($4::uuid is not null and thread_id=$4) or ($5::uuid is not null and request_id=$5)
          or ($6::uuid[] is not null and thread_id = any($6::uuid[]))) returning id`,
    [access.organizationId, access.membershipId, access.ctx.user.id, conversationId, requestId, targets.length ? targets : null]);
    for (const workflow of workflows.rows) {
      await client.query(`update work_admin_action_previews set expires_at=least(expires_at,now())
        where organization_id=$1 and user_id=$2 and source='otto' and token_id is null
          and idempotency_key like $3 and confirmed_at is null`,
      [access.organizationId, access.ctx.user.id, `otto-workflow:${workflow.id}:%`]);
    }
    for (const target of targets) {
      const actions = await client.query<{ source_refs: unknown }>(`select source_refs from work_admin_otto_turns
        where organization_id=$1 and membership_id=$2 and thread_id=$3 and role='assistant'`,
      [access.organizationId, access.membershipId, target]);
      for (const action of actions.rows) {
        const refs = refsValue(action.source_refs);
        if (refs?.kind !== "action") continue;
        await client.query(`update work_admin_action_previews set expires_at=least(expires_at,now())
          where id=$1 and organization_id=$2 and user_id=$3 and source='otto' and token_id is null and confirmed_at is null`,
        [refs.action.previewId, access.organizationId, access.ctx.user.id]);
      }
      await client.query(`delete from work_admin_otto_threads where id=$1 and organization_id=$2 and membership_id=$3`,
      [target, access.organizationId, access.membershipId]);
    }
  });
}

export function adminOttoWorkflowDeps(access: WorkOsAccess, now = new Date(), deps: AdminOttoChatDeps = {}): OttoWorkflowDeps {
  return {
    read: async (raw) => {
      const intent = requireAdminOttoIntent(raw);
      const resolution = await resolveTargetRequest(access, intent.target);
      const executed = await executeTargetResolution(access, intent, resolution, now);
      return { result: executed.read, refs: executed.refs, reply: executed.reply };
    },
    replayRead: async (raw) => {
      const refs = refsValue(raw);
      if (!refs || refs.kind === "workflow" || refs.kind === "action") throw new WorkOsValidationError("Stored read is unavailable.");
      const executed = await executeStoredRead(access, refs, now);
      return { result: executed.read, reply: executed.reply };
    },
    operation: (current, operation, key, taskId) => (deps.executeOperation ?? executeAdminOttoOperation)(current, operation, key, taskId),
  };
}

async function parserContext(
  access: WorkOsAccess,
  thread: ThreadRow,
  turns: TurnRow[],
): Promise<AdminOttoIntentContext> {
  const lastIntent = threadIntent(thread.last_intent);
  const conversation: AdminOttoConversationTurn[] = turns
    .slice(-8)
    .map((turn) => ({ role: turn.role, content: turn.text }));
  const ids = (thread.resolved_person_ids ?? []).filter((id) => UUID.test(id)).slice(0, MAX_PEOPLE);
  if (ids.length) {
    const resolution = await resolveAdminOttoPeople(access, { kind: "ids", ids });
    if (resolution.kind === "resolved") {
      return { people: resolution.people.slice(0, MAX_PEOPLE), lastIntent, conversation };
    }
  }
  const pending = pendingTargetState(thread.pending_resolution);
  if (pending) {
    const people = dedupePeople([
      ...pending.resolved,
      ...pending.ambiguous.flatMap((group) => group.choices),
    ]).slice(0, MAX_PEOPLE);
    return { people, lastIntent, conversation };
  }
  return { people: [], lastIntent, conversation };
}

function pronounFollowUp(text: string): boolean {
  return /\b(?:his|her|him|hers|their|theirs|them|those|these|the same|both of them|that person|this person)\b/i.test(text);
}

/** Plural pronouns can add the previous set to a newly named person ("their
 * and Maria's tasks"). Singular possessives normally point at the person named
 * in the same sentence ("David ... his EOD"), so they do not widen the scope. */
function pluralPronounFollowUp(text: string): boolean {
  return /\b(?:their|theirs|them|those|these|the same|both of them)\b/i.test(text);
}

function explicitTeam(text: string): boolean {
  // "Organization" alone is usually the subject of a record question, not the
  // requested target. Require an explicit whole-team phrase.
  return /\b(team|everyone|everybody|all employees|whole team|whole company|whole organization)\b/i.test(text);
}
