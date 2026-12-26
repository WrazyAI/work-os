import { createHash } from "node:crypto";
import { getPool } from "@/lib/db/pool";
import { decryptProviderSecret } from "@/lib/work-os-secrets";
import {
  canAccessWorkOsPerson,
  WorkOsForbiddenError,
  WorkOsNotFoundError,
  WorkOsValidationError,
  type WorkOsAccess,
} from "@/lib/work-os-api";
import { GHL_ANSWERED_CALL_BASIS, GHL_MANUAL_SOURCE_BASIS, isAnsweredInboundCall } from "./work-os-ghl-types";
import type { GhlIdentity, GhlRecord, GhlRelation, GhlScope } from "./work-os-ghl-types";

type Json = Record<string, any>;

const SECRET_KEY_PATTERN = /token|secret|api[_-]?key|password|credential|cipher/i;

export function ghlMappingRevision(identities: GhlIdentity[]): string {
  const canonical = [...identities]
    .sort((left, right) => left.externalId.localeCompare(right.externalId))
    .map((identity) => ({
      id: identity.externalId,
      person: identity.personId,
      verified: identity.verified,
      shared: identity.shared,
      revision: identity.revision,
    }));
  return createHash("sha256").update(JSON.stringify(canonical)).digest("hex");
}

export async function loadGhlIdentities(scope: GhlScope): Promise<GhlIdentity[]> {
  const rows = await getPool().query(
    `select external_account_id, person_id, verified, metadata
       from work_source_accounts
      where organization_id = $1 and provider = 'ghl'
        and (metadata->>'locationId' is null or metadata->>'locationId' = $2)
      order by external_account_id`,
    [scope.organizationId, scope.locationId],
  );
  return (rows.rows as Json[]).map((row) => ({
    externalId: String(row.external_account_id),
    personId: row.person_id ? String(row.person_id) : null,
    verified: row.verified === true,
    shared: (row.metadata as Json | null)?.shared === true,
    revision: String((row.metadata as Json | null)?.revision ?? ""),
  }));
}

export async function loadGhlCredential(scope: GhlScope): Promise<string> {
  const connection = await getPool().query(
    `select id, active from work_provider_connections
      where id = $1 and organization_id = $2 and provider = 'ghl' and external_workspace_id = $3`,
    [scope.connectionId, scope.organizationId, scope.locationId],
  );
  const row = connection.rows[0] as Json | undefined;
  if (!row) throw new Error("GHL connection is not connected for this organization");
  if (row.active !== true) throw new Error("GHL connection is not active");
  const credentials = await getPool().query(
    "select access_token_cipher from work_provider_credentials where organization_id = $1 and provider = 'ghl'",
    [scope.organizationId],
  );
  const cipher = (credentials.rows[0] as Json | undefined)?.access_token_cipher;
  if (!cipher) throw new Error("GHL credential is not configured");
  return decryptProviderSecret(String(cipher));
}

/** Strips any secret-shaped key from provider connection config before it is
 * persisted or returned to a client. */
export function redactProviderConfig(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(redactProviderConfig);
  if (!value || typeof value !== "object") return value;
  const output: Json = {};
  for (const [key, nested] of Object.entries(value as Json)) {
    if (SECRET_KEY_PATTERN.test(key)) continue;
    output[key] = redactProviderConfig(nested);
  }
  return output;
}

function relationFor(record: GhlRecord, identities: GhlIdentity[]): { relation: GhlRelation; personId: string | null; basis: string } {
  if (record.relation === "automation") return { relation: "automation", personId: null, basis: record.basis };
  if (record.relation === "assigned_only") return { relation: "assigned_only", personId: null, basis: record.basis };
  if (record.relation === "shared_account") return { relation: "shared_account", personId: null, basis: record.basis };
  if (record.relation !== "performed") return { relation: "unknown", personId: null, basis: record.basis };
  const identity = identities.find((item) => item.externalId === record.actorId);
  if (!identity) return { relation: "unknown", personId: null, basis: "No mapped provider identity for the acting user." };
  if (identity.shared) return { relation: "shared_account", personId: null, basis: "Acting identity is a shared account." };
  if (!identity.verified || !identity.personId) return { relation: "unknown", personId: null, basis: "Acting identity is not a verified employee mapping." };
  return { relation: "performed", personId: identity.personId, basis: record.basis };
}

type QueryClient = {
  query: (sql: string, values?: unknown[]) => Promise<{ rows: unknown[] }>;
};

async function organizationOwner(scope: GhlScope, db: QueryClient): Promise<string | null> {
  const result = await db.query(
    "select legacy_owner_id, created_by from work_organizations where id = $1",
    [scope.organizationId],
  );
  const row = result.rows[0] as Json | undefined;
  return (row?.legacy_owner_id || row?.created_by || null) as string | null;
}

function eventMetadata(scope: GhlScope, record: GhlRecord, relation: GhlRelation, basis: string): Json {
  return {
    actor: { id: record.actorId, login: null },
    ghl: {
      ...(record.details ?? {}),
      kind: record.kind,
      action: record.action,
      objectId: record.objectId,
      actorId: record.actorId,
      relation,
      basis,
      performedEligible: record.performedEligible === true,
      source: record.source,
      sourceUrl: record.sourceUrl,
      conversationId: record.conversationId,
      emailId: record.emailId,
      status: record.status,
      durationSeconds: record.durationSeconds,
      assigneeIds: record.assigneeIds,
      occurredAt: record.occurredAt,
      observedAt: record.observedAt,
      snapshot: record.snapshot,
      connectionId: scope.connectionId,
      locationId: scope.locationId,
    },
  };
}

function mirrorMetrics(record: GhlRecord, relation: GhlRelation): Json {
  return {
    evidenceClass: record.snapshot ? "activity_observation" : "output_evidence",
    attributionMethod: relation === "performed" ? "verified_provider_account" : "unattributed",
    attributionConfidence: relation === "performed" ? 1 : 0,
    relation,
  };
}

async function upsertEvent(db: QueryClient, input: {
  scope: GhlScope;
  record: GhlRecord;
  relation: GhlRelation;
  personId: string | null;
  basis: string;
}): Promise<{ id: string; summary: string; correctionStatus: string; occurredAt: string }> {
  const { scope, record, relation, personId, basis } = input;
  const occurredAt = record.occurredAt ?? record.observedAt;
  const evidenceClass = record.snapshot ? "activity_observation" : "output_evidence";
  const result = await db.query(
    `insert into work_evidence_events
      (organization_id, provider, external_event_id, event_type, evidence_class, person_id,
       attribution_method, attribution_confidence, occurred_at, title, summary, metadata, raw)
     values ($1,'ghl',$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,'{}'::jsonb)
     on conflict (organization_id, provider, external_event_id) do update set
       event_type = excluded.event_type,
       evidence_class = excluded.evidence_class,
       person_id = excluded.person_id,
       attribution_method = excluded.attribution_method,
       attribution_confidence = excluded.attribution_confidence,
       occurred_at = case when work_evidence_events.metadata->'ghl'->>'occurredAt' is null
         then work_evidence_events.occurred_at else excluded.occurred_at end,
       title = excluded.title,
       summary = case when work_evidence_events.correction_status = 'original' then excluded.summary else work_evidence_events.summary end,
       metadata = excluded.metadata,
       raw = '{}'::jsonb,
       updated_at = now()
     returning id, summary, correction_status, occurred_at`,
    [
      scope.organizationId,
      record.key,
      `${record.kind}.${record.action}`,
      evidenceClass,
      personId,
      personId ? "verified_provider_account" : "unattributed",
      personId ? 1 : 0,
      occurredAt,
      record.title.slice(0, 240),
      record.summary.slice(0, 2_000),
      JSON.stringify(eventMetadata(scope, record, relation, basis)),
    ],
  );
  const saved = result.rows[0] as Json;
  return {
    id: String(saved.id),
    summary: String(saved.summary ?? ""),
    correctionStatus: String(saved.correction_status ?? "original"),
    occurredAt: new Date(String(saved.occurred_at)).toISOString(),
  };
}

async function mirrorPersonEvent(db: QueryClient, input: {
  scope: GhlScope;
  eventId: string;
  record: GhlRecord;
  personId: string;
  relation: GhlRelation;
  summary: string;
  occurredAt: string;
}): Promise<void> {
  const { scope, eventId, record, personId, relation, summary, occurredAt } = input;
  const ownerId = await organizationOwner(scope, db);
  await db.query(
    `insert into work_evidence
      (user_id, organization_id, person_id, evidence_event_id, evidence_date, source, title, summary, url, metrics, raw, updated_at)
     values ($1,$2,$3,$4,$5,'ghl',$6,$7,$8,$9,$10,now())
     on conflict (evidence_event_id) do update set
       person_id = excluded.person_id,
       evidence_date = excluded.evidence_date,
       title = excluded.title,
       summary = excluded.summary,
       url = excluded.url,
       metrics = excluded.metrics,
       updated_at = now()`,
    [
      ownerId,
      scope.organizationId,
      personId,
      eventId,
      new Date(occurredAt).toISOString().slice(0, 10),
      record.title.slice(0, 240),
      summary.slice(0, 2_000),
      record.sourceUrl,
      JSON.stringify(mirrorMetrics(record, relation)),
      JSON.stringify({ evidenceEventId: eventId }),
    ],
  );
}

async function removeMirror(db: QueryClient, scope: GhlScope, eventId: string): Promise<void> {
  await db.query(
    "delete from work_evidence where organization_id = $1 and evidence_event_id = $2 and source = 'ghl'",
    [scope.organizationId, eventId],
  );
}

export async function persistGhlRecords(
  scope: GhlScope,
  records: GhlRecord[],
  expectedMappingRevision: string,
  fence?: { stateId: string; leaseOwner: string; now: Date },
): Promise<{ written: number; rejectedStaleMapping: boolean; fenced?: boolean }> {
  const identities = await loadGhlIdentities(scope);
  if (ghlMappingRevision(identities) !== expectedMappingRevision) {
    return { written: 0, rejectedStaleMapping: true };
  }
  const client = await getPool().connect();
  let written = 0;
  try {
    await client.query("begin");
    if (fence) {
      const held = await client.query(
        `select 1 from work_ghl_sync_state
          where id = $1 and lease_owner = $2 and lease_expires_at > $3`,
        [fence.stateId, fence.leaseOwner, fence.now.toISOString()],
      );
      if (!held.rows.length) {
        await client.query("rollback");
        return { written: 0, rejectedStaleMapping: false, fenced: true };
      }
    }
    for (const record of records) {
      const decision = relationFor(record, identities);
      if (decision.personId) {
        const person = await client.query(
          "select id from work_people where id = $1 and organization_id = $2",
          [decision.personId, scope.organizationId],
        );
        if (!person.rows.length) {
          decision.relation = "unknown";
          decision.personId = null;
          decision.basis = "Mapped person is not an active member of this organization.";
        }
      }
      const event = await upsertEvent(client, { scope, record, relation: decision.relation, personId: decision.personId, basis: decision.basis });
      if (decision.personId) {
        await mirrorPersonEvent(client, {
          scope,
          eventId: event.id,
          record,
          personId: decision.personId,
          relation: decision.relation,
          summary: event.correctionStatus === "original" ? record.summary : event.summary,
          occurredAt: event.occurredAt,
        });
      } else {
        await removeMirror(client, scope, event.id);
      }
      written += 1;
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback");
    throw error;
  } finally {
    client.release();
  }
  return { written, rejectedStaleMapping: false };
}

/** Pure relation decision for a mapping backfill. Only an eligible unknown
 * record can become performed; unanswered or received messages and
 * API/automation/assigned-only records stay context even when the actor maps to a verified person. */
export function ghlReconcileRelation(input: {
  previous: GhlRelation;
  performedEligible: boolean;
  identity: GhlIdentity | null;
}): { relation: GhlRelation; personId: string | null } {
  const { previous, performedEligible, identity } = input;
  if (previous === "automation" || previous === "assigned_only" || previous === "shared_account") {
    return { relation: previous, personId: null };
  }
  if (identity?.shared) return { relation: "shared_account", personId: null };
  if (performedEligible && identity?.verified && identity.personId) {
    return { relation: "performed", personId: identity.personId };
  }
  return { relation: "unknown", personId: null };
}

const NON_EMPLOYEE_SOURCES = new Set(["api", "workflow", "bulk_actions", "campaign", "ai"]);

/** Whether a stored record may be credited to its mapped actor. Rows written
 * before the flag existed are judged from the same stored facts the normalizer
 * uses, so saving a mapping never un-assigns or skips earlier work. An answered
 * inbound call is judged first: its stored flag may predate that rule. */
export function ghlStoredEligibility(ghl: Record<string, unknown>): boolean {
  if (isAnsweredInboundCall(ghl)) return !!ghl.actorId && !NON_EMPLOYEE_SOURCES.has(String(ghl.source ?? ""));
  if (typeof ghl.performedEligible === "boolean") return ghl.performedEligible;
  if (ghl.relation === "performed") return true;
  if (!ghl.actorId || NON_EMPLOYEE_SOURCES.has(String(ghl.source ?? ""))) return false;
  if (ghl.kind === "note") return true;
  return (ghl.kind === "call" || ghl.kind === "sms" || ghl.kind === "email") && ghl.action === "sent";
}

/** Re-evaluates stored events for one actor after a mapping change. Performed
 * work can be retracted; previously unknown work can become attributed. Shared,
 * automation and assigned-only records are never silently upgraded. A dry run
 * reports each change and writes nothing. */
export async function reconcileGhlAttribution(scope: GhlScope, actorId: string, options: {
  dryRun?: boolean;
  onChange?: (change: { kind: string; action: string; status: string | null; occurredAt: string; from: GhlRelation; to: GhlRelation }) => void;
} = {}): Promise<{ attributed: number; retracted: number }> {
  const identities = await loadGhlIdentities(scope);
  const identity = identities.find((item) => item.externalId === actorId);
  const events = await getPool().query(
    `select id, person_id, metadata, title, summary, artifact_url, occurred_at
       from work_evidence_events
      where organization_id = $1 and provider = 'ghl' and metadata->'actor'->>'id' = $2
        and correction_status <> 'retracted'`,
    [scope.organizationId, actorId],
  );
  let attributed = 0;
  let retracted = 0;
  for (const row of events.rows as Json[]) {
    const ghl = (row.metadata as Json).ghl ?? {};
    const previous = String(ghl.relation ?? "unknown") as GhlRelation;
    const decision = ghlReconcileRelation({
      previous,
      performedEligible: ghlStoredEligibility(ghl),
      identity: identity ?? null,
    });
    const relation = decision.relation;
    const personId = decision.personId;
    const changedPerson = (row.person_id ?? null) !== personId;
    const changedRelation = previous !== relation;
    if (!changedPerson && !changedRelation) continue;
    options.onChange?.({
      kind: String(ghl.kind ?? ""),
      action: String(ghl.action ?? ""),
      status: ghl.status ?? null,
      occurredAt: new Date(String(row.occurred_at)).toISOString(),
      from: previous,
      to: relation,
    });
    const basis = !personId ? String(ghl.basis ?? "")
      : isAnsweredInboundCall(ghl) ? GHL_ANSWERED_CALL_BASIS : GHL_MANUAL_SOURCE_BASIS;
    if (options.dryRun) {
      if (personId) attributed += 1;
      else retracted += 1;
      continue;
    }
    await getPool().query(
      `update work_evidence_events
          set person_id = $1, attribution_method = $2, attribution_confidence = $3,
              metadata = jsonb_set(jsonb_set(metadata, '{ghl,relation}', to_jsonb($4::text), true), '{ghl,basis}', to_jsonb($6::text), true),
              updated_at = now()
        where id = $5`,
      [personId, personId ? "verified_provider_account" : "unattributed", personId ? 1 : 0, relation, row.id, basis],
    );
    if (personId) {
      await mirrorPersonEvent(getPool(), {
        scope,
        eventId: String(row.id),
        record: {
          key: String(row.id),
          kind: String(ghl.kind ?? "note") as GhlRecord["kind"],
          objectId: String(ghl.objectId ?? ""),
          action: String(ghl.action ?? ""),
          actorId,
          assigneeIds: Array.isArray(ghl.assigneeIds) ? ghl.assigneeIds : [],
          relation,
          occurredAt: ghl.occurredAt ?? null,
          updatedAt: null,
          observedAt: String(ghl.observedAt ?? new Date(row.occurred_at).toISOString()),
          title: String(row.title ?? ""),
          summary: String(row.summary ?? ""),
          source: ghl.source ?? null,
          sourceUrl: row.artifact_url ?? null,
          conversationId: ghl.conversationId ?? null,
          emailId: ghl.emailId ?? null,
          status: ghl.status ?? null,
          durationSeconds: ghl.durationSeconds ?? null,
          basis,
          snapshot: ghl.snapshot === true,
        },
        personId,
        relation,
        summary: String(row.summary ?? ""),
        occurredAt: new Date(String(row.occurred_at)).toISOString(),
      });
      attributed += 1;
    } else {
      await removeMirror(getPool(), scope, String(row.id));
      retracted += 1;
    }
  }
  return { attributed, retracted };
}

export async function requireGhlEvidenceAccess(access: WorkOsAccess, eventId: string, options: { allowDisconnected?: boolean } = {}): Promise<{
  scope: GhlScope;
  record: GhlRecord;
  personId: string | null;
  event: Json;
}> {
  const result = await getPool().query(
    `select * from work_evidence_events
      where organization_id = $1 and provider = 'ghl' and id = $2`,
    [access.organizationId, eventId],
  );
  const event = result.rows[0] as Json | undefined;
  if (!event) throw new WorkOsNotFoundError("Evidence not found");
  const personId = event.person_id ? String(event.person_id) : null;
  if (access.role !== "admin") {
    if (!personId) throw new WorkOsForbiddenError("Shared GHL evidence is visible to workspace administrators only");
    if (!(await canAccessWorkOsPerson(access, personId))) {
      throw new WorkOsForbiddenError("You do not have access to this employee's evidence");
    }
  }
  const ghl = (event.metadata as Json)?.ghl ?? {};
  const connection = await getPool().query(
    `select id, external_workspace_id from work_provider_connections
      where organization_id = $1 and provider = 'ghl' and active = true
      order by updated_at desc limit 1`,
    [access.organizationId],
  );
  const connectionRow = connection.rows[0] as Json | undefined;
  if (!connectionRow && !options.allowDisconnected) throw new WorkOsNotFoundError("GHL connection not found");
  const scope: GhlScope = {
    organizationId: access.organizationId,
    connectionId: String(connectionRow?.id ?? ghl.connectionId ?? "disconnected"),
    locationId: String(ghl.locationId ?? connectionRow?.external_workspace_id ?? ""),
  };
  const record: GhlRecord = {
    key: String(event.external_event_id),
    kind: String(ghl.kind ?? "note") as GhlRecord["kind"],
    objectId: String(ghl.objectId ?? ""),
    action: String(ghl.action ?? ""),
    actorId: ghl.actorId ?? (event.metadata as Json)?.actor?.id ?? null,
    assigneeIds: Array.isArray(ghl.assigneeIds) ? ghl.assigneeIds.map(String) : [],
    relation: String(ghl.relation ?? "unknown") as GhlRelation,
    occurredAt: ghl.occurredAt ?? null,
    updatedAt: null,
    observedAt: String(ghl.observedAt ?? new Date(event.occurred_at).toISOString()),
    title: String(event.title ?? ""),
    summary: String(event.summary ?? ""),
    source: ghl.source ?? null,
    sourceUrl: event.artifact_url ? String(event.artifact_url) : null,
    conversationId: ghl.conversationId ?? null,
    emailId: ghl.emailId ?? null,
    status: ghl.status ?? null,
    durationSeconds: ghl.durationSeconds ?? null,
    basis: String(ghl.basis ?? ""),
    snapshot: ghl.snapshot === true,
  };
  return { scope, record, personId, event };
}

/** Applies a correction. Unknown/shared GHL evidence is administratively
 * correctable without manufacturing a person mapping; attributed evidence keeps
 * the existing person/team access rules. */
export async function correctGhlEvidence(
  access: WorkOsAccess,
  eventId: string,
  input: { status: string; summary?: string; reason?: string },
): Promise<Json> {
  const { event, personId } = await requireGhlEvidenceAccess(access, eventId, { allowDisconnected: true });
  const allowed = access.role === "employee" ? ["disputed"] : ["disputed", "corrected", "retracted"];
  if (!allowed.includes(input.status)) throw new WorkOsValidationError(`correction_status must be ${allowed.join(" or ")}`);
  if (!personId && access.role !== "admin") throw new WorkOsForbiddenError("Only an administrator can correct shared GHL evidence");
  if (input.status === "corrected" && !(input.summary ?? "").trim()) {
    throw new WorkOsValidationError("summary is required for corrected evidence");
  }
  const summary = (input.summary ?? "").trim() || String(event.summary ?? "");
  const updated = await getPool().query(
    `update work_evidence_events
        set correction_status = $1, summary = $2, corrected_by = $3, corrected_at = now(), updated_at = now()
      where id = $4 and organization_id = $5 and provider = 'ghl'
      returning *`,
    [input.status, summary, access.ctx.user.id, eventId, access.organizationId],
  );
  const row = updated.rows[0] as Json;
  if (personId) {
    await getPool().query(
      `update work_evidence set summary = $1, updated_at = now() where organization_id = $2 and evidence_event_id = $3`,
      [summary, access.organizationId, eventId],
    );
  }
  await getPool().query(
    `insert into work_audit_log (organization_id, actor_user_id, action, target_type, target_id, metadata)
     values ($1,$2,$3,'evidence_event',$4,$5)`,
    [
      access.organizationId,
      access.ctx.user.id,
      `evidence.${input.status}`,
      eventId,
      JSON.stringify({ reason: input.reason?.trim() || null, personAttributed: Boolean(personId) }),
    ],
  );
  return row;
}
