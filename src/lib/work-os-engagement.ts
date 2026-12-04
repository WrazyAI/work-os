import { getPool } from "@/lib/db/pool";
import { dateOnly } from "@/lib/work-os-internal";
import type { WorkOsAccess } from "@/lib/work-os-api";
import {
  isEngagementEventType,
  isEngagementSurface,
  isNotificationItemKey,
  type EngagementEventType,
  type EngagementSurface,
} from "@/modules/work-os/engagement";

export const ENGAGEMENT_EVENT_BATCH_MAX = 50;
export const NOTIFICATION_READ_BATCH_MAX = 2_000;
export const PRESENCE_STALE_MS = 2 * 60_000;

const IDEMPOTENCY_PATTERN = /^[A-Za-z0-9._:-]{1,200}$/;
const PROMPT_KEY_PATTERN = /^[A-Za-z0-9._:-]{1,240}$/;
const LOCAL_DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const MAX_METADATA_BYTES = 4_096;
const CLOSE_REASONS = new Set(["user_hidden", "app_exit", "replaced", "stale", "unknown"]);
const PRESENCE_STATES = new Set(["open", "heartbeat", "close"]);

export interface EngagementEventInput {
  eventType: EngagementEventType;
  occurredAt: string;
  localDate: string | null;
  subjectKind: string | null;
  subjectId: string | null;
  promptKey: string | null;
  surface: EngagementSurface | null;
  appVersion: string | null;
  platform: string | null;
  deviceId: string | null;
  permissionState: string | null;
  metadata: Record<string, unknown>;
  idempotencyKey: string;
}

export interface NotificationRead {
  key: string;
  seenAt: string;
  clickedAt: string | null;
}

/** Current read state is not historical: absent or invalid windows mean "all
 * current rows", not a one-day expiry. An explicit positive window is kept
 * for diagnostics. */
export function notificationReadWindowDays(value: unknown): number | null {
  if (value === undefined || value === null || value === "") return null;
  const days = Number(value);
  if (!Number.isFinite(days)) return null;
  return Math.min(3650, Math.max(1, Math.trunc(days)));
}

export interface PresenceInput {
  state: "open" | "heartbeat" | "close";
  deviceId: string;
  occurredAt: string;
  appVersion: string | null;
  platform: string | null;
  closeReason: string | null;
}

function record(value: unknown): Record<string, unknown> | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Record<string, unknown> : null;
}

function bounded(value: unknown, label: string, max: number, required = false): string | null {
  if (value === undefined || value === null || value === "") {
    if (required) throw new Error(`${label} is required`);
    return null;
  }
  if (typeof value !== "string") throw new Error(`${label} must be a string`);
  const text = value.trim();
  if (!text) {
    if (required) throw new Error(`${label} is required`);
    return null;
  }
  if (text.length > max) throw new Error(`${label} is too long`);
  return text;
}

function validInstant(value: unknown, label: string): string {
  if (typeof value !== "string") throw new Error(`${label} must be a timestamp`);
  const at = new Date(value);
  if (!Number.isFinite(at.getTime())) throw new Error(`${label} must be a valid timestamp`);
  return at.toISOString();
}

function localDateValue(value: unknown): string | null {
  if (value === undefined || value === null || value === "") return null;
  if (typeof value !== "string" || !LOCAL_DATE_PATTERN.test(value) || dateOnly(value) !== value) {
    throw new Error("localDate must be a calendar date");
  }
  return value;
}

/** Validate one bounded event batch. Pure so the route and tests share exactly
 * the same limits and never touch a connection. */
export function normalizeEngagementEvents(value: unknown): EngagementEventInput[] {
  const body = record(value);
  const rawEvents = body?.events;
  if (!Array.isArray(rawEvents)) throw new Error("events must be an array");
  if (rawEvents.length > ENGAGEMENT_EVENT_BATCH_MAX) throw new Error(`events may contain at most ${ENGAGEMENT_EVENT_BATCH_MAX} entries`);
  return rawEvents.map((raw, index) => {
    const entry = record(raw);
    if (!entry) throw new Error(`event ${index + 1} must be an object`);
    if (!isEngagementEventType(entry.eventType)) throw new Error(`event ${index + 1} has an unknown event type`);
    const idempotencyKey = bounded(entry.idempotencyKey, "idempotencyKey", 200, true) as string;
    if (!IDEMPOTENCY_PATTERN.test(idempotencyKey)) throw new Error("idempotencyKey has an invalid shape");
    const occurredAt = validInstant(entry.occurredAt, "occurredAt");
    const surface = bounded(entry.surface, "surface", 40);
    if (surface && !isEngagementSurface(surface)) throw new Error("surface is not recognized");
    const promptKey = bounded(entry.promptKey, "promptKey", 240);
    if (promptKey && !PROMPT_KEY_PATTERN.test(promptKey)) throw new Error("promptKey has an invalid shape");
    const metadata = entry.metadata === undefined || entry.metadata === null ? {} : record(entry.metadata);
    if (!metadata) throw new Error("metadata must be an object");
    if (JSON.stringify(metadata).length > MAX_METADATA_BYTES) throw new Error("metadata is too large");
    return {
      eventType: entry.eventType,
      occurredAt,
      localDate: localDateValue(entry.localDate),
      subjectKind: bounded(entry.subjectKind, "subjectKind", 80),
      subjectId: bounded(entry.subjectId, "subjectId", 160),
      promptKey,
      surface: surface as EngagementSurface | null,
      appVersion: bounded(entry.appVersion, "appVersion", 100),
      platform: bounded(entry.platform, "platform", 100),
      deviceId: bounded(entry.deviceId, "deviceId", 160),
      permissionState: bounded(entry.permissionState, "permissionState", 40),
      metadata,
      idempotencyKey,
    };
  });
}

function readKeys(value: unknown): string[] {
  if (!Array.isArray(value)) throw new Error("keys must be an array");
  if (value.length > NOTIFICATION_READ_BATCH_MAX) throw new Error(`keys may contain at most ${NOTIFICATION_READ_BATCH_MAX} entries`);
  const unique = new Set<string>();
  for (const key of value) {
    if (!isNotificationItemKey(key)) throw new Error("each key must be a namespaced notification key");
    unique.add(key);
  }
  return [...unique];
}

export function normalizeNotificationReadKeys(value: unknown): string[] {
  return readKeys(value);
}

export function normalizePresenceInput(value: unknown): PresenceInput {
  const body = record(value);
  if (!body) throw new Error("presence body must be an object");
  const state = String(body.state ?? "");
  if (!PRESENCE_STATES.has(state)) throw new Error("state must be open, heartbeat, or close");
  const deviceId = bounded(body.deviceId, "deviceId", 160, true) as string;
  const closeReason = bounded(body.closeReason, "closeReason", 40);
  if (closeReason && !CLOSE_REASONS.has(closeReason)) throw new Error("close reason is not recognized");
  return {
    state: state as PresenceInput["state"],
    deviceId,
    occurredAt: body.occurredAt === undefined || body.occurredAt === null ? new Date().toISOString() : validInstant(body.occurredAt, "occurredAt"),
    appVersion: bounded(body.appVersion, "appVersion", 100),
    platform: bounded(body.platform, "platform", 100),
    closeReason,
  };
}

function personId(access: WorkOsAccess): string {
  if (!access.personId) throw new Error("Work OS person mapping required");
  return access.personId;
}

export async function recordEngagementEvents(access: WorkOsAccess, value: unknown): Promise<{ accepted: number }> {
  const events = normalizeEngagementEvents(value);
  const person = personId(access);
  const client = await getPool().connect();
  let accepted = 0;
  try {
    await client.query("begin");
    for (const event of events) {
      const result = await client.query(`
        insert into work_engagement_events (
          organization_id, person_id, local_date, event_type, subject_kind, subject_id,
          prompt_key, surface, occurred_at, app_version, platform, device_id,
          permission_state, metadata, idempotency_key
        ) values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14::jsonb,$15)
        on conflict (organization_id, person_id, idempotency_key) do nothing
      `, [
        access.organizationId, person, event.localDate ?? (event.occurredAt.slice(0, 10)),
        event.eventType, event.subjectKind, event.subjectId, event.promptKey, event.surface,
        event.occurredAt, event.appVersion, event.platform, event.deviceId,
        event.permissionState, JSON.stringify(event.metadata), event.idempotencyKey,
      ]);
      accepted += result.rowCount ?? 0;
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  return { accepted };
}

export async function loadNotificationReads(access: WorkOsAccess, options: { sinceDays?: number } = {}): Promise<NotificationRead[]> {
  const person = personId(access);
  const days = notificationReadWindowDays(options.sinceDays);
  const window = days === null ? "" : "and seen_at >= now() - ($3::int * interval '1 day')";
  const params = days === null ? [access.organizationId, person] : [access.organizationId, person, days];
  const { rows } = await getPool().query<{ item_key: string; seen_at: Date | string; clicked_at: Date | string | null }>(`
    select item_key, seen_at, clicked_at
      from work_notification_reads
     where organization_id=$1 and person_id=$2
       ${window}
     order by seen_at desc
     limit 5000
  `, params);
  return rows.map((row) => ({
    key: String(row.item_key),
    seenAt: new Date(row.seen_at).toISOString(),
    clickedAt: row.clicked_at ? new Date(row.clicked_at).toISOString() : null,
  }));
}

export async function markNotificationReads(access: WorkOsAccess, input: {
  keys: unknown;
  seenAt?: unknown;
  clicked?: unknown;
  surface?: unknown;
  deviceId?: unknown;
}): Promise<{ marked: number }> {
  const keys = normalizeNotificationReadKeys(input.keys);
  const person = personId(access);
  const seenAt = input.seenAt === undefined || input.seenAt === null ? new Date().toISOString() : validInstant(input.seenAt, "seenAt");
  const clicked = input.clicked === true;
  const surface = bounded(input.surface, "surface", 40);
  if (surface && !isEngagementSurface(surface)) throw new Error("surface is not recognized");
  const deviceId = bounded(input.deviceId, "deviceId", 160);
  if (!keys.length) return { marked: 0 };
  const client = await getPool().connect();
  try {
    await client.query("begin");
    for (const key of keys) {
      await client.query(`
        insert into work_notification_reads (
          organization_id, person_id, item_key, seen_at, clicked_at, surface, device_id
        ) values ($1,$2,$3,$4,$5,$6,$7)
        on conflict (organization_id, person_id, item_key) do update
          set seen_at = least(work_notification_reads.seen_at, excluded.seen_at),
              clicked_at = coalesce(work_notification_reads.clicked_at, excluded.clicked_at),
              surface = coalesce(excluded.surface, work_notification_reads.surface),
              device_id = coalesce(excluded.device_id, work_notification_reads.device_id),
              updated_at = now()
      `, [access.organizationId, person, key, seenAt, clicked ? seenAt : null, surface, deviceId]);
    }
    await client.query("commit");
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    throw error;
  } finally {
    client.release();
  }
  return { marked: keys.length };
}

export async function recordCompanionPresence(access: WorkOsAccess, value: unknown): Promise<{ sessionId: string | null; open: boolean }> {
  const input = normalizePresenceInput(value);
  const person = personId(access);
  const client = await getPool().connect();
  try {
    await client.query("begin");
    const existing = await client.query<{ id: string; last_seen_at: Date | string }>(`
      select id, last_seen_at
        from work_companion_presence
       where organization_id=$1 and person_id=$2 and device_id=$3 and closed_at is null
       for update
    `, [access.organizationId, person, input.deviceId]);
    const row = existing.rows[0] ?? null;
    const at = input.occurredAt;

    if (input.state === "close") {
      if (row) {
        await client.query(`
          update work_companion_presence
             set closed_at=least($1::timestamptz, last_seen_at + interval '2 minutes'),
                 close_reason=case
                   when last_seen_at < $1::timestamptz - interval '2 minutes' then 'stale'
                   else $2
                 end,
                 updated_at=now()
           where id=$3
        `, [at, input.closeReason ?? "unknown", row.id]);
      }
      await client.query("commit");
      return { sessionId: row?.id ?? null, open: false };
    }

    if (row && Date.parse(String(row.last_seen_at)) < Date.parse(at) - PRESENCE_STALE_MS) {
      await client.query(`
        update work_companion_presence
           set closed_at=least($1::timestamptz, last_seen_at + interval '2 minutes'),
               close_reason='stale', updated_at=now()
         where id=$2
      `, [at, row.id]);
    } else if (row) {
      await client.query(`
        update work_companion_presence
           set last_seen_at=greatest(last_seen_at,$1),
               app_version=coalesce($2,app_version),
               platform=coalesce($3,platform),
               updated_at=now()
         where id=$4
      `, [at, input.appVersion, input.platform, row.id]);
      await client.query("commit");
      return { sessionId: row.id, open: true };
    }

    const inserted = await client.query<{ id: string }>(`
      insert into work_companion_presence (
        organization_id, person_id, device_id, app_version, platform, opened_at, last_seen_at
      ) values ($1,$2,$3,$4,$5,$6,$6)
      returning id
    `, [access.organizationId, person, input.deviceId, input.appVersion, input.platform, at]);
    await client.query("commit");
    return { sessionId: inserted.rows[0]?.id ?? null, open: true };
  } catch (error) {
    await client.query("rollback").catch(() => undefined);
    // A concurrent open for the same device can lose the partial unique index
    // race. The next heartbeat adopts the winner; this request still reports
    // the truthfully-open state.
    if (error instanceof Error && /work_companion_presence_open_uidx/.test(error.message)) {
      return { sessionId: null, open: true };
    }
    throw error;
  } finally {
    client.release();
  }
}
