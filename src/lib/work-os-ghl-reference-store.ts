import { getPool } from "./db/pool";
import type { GhlReferenceItem, GhlReferenceKind } from "./work-os-ghl-reference";
import type { GhlScope } from "./work-os-ghl-types";

type Json = Record<string, any>;

interface QueryDb {
  query(sql: string, values?: unknown[]): Promise<{ rows: unknown[] }>;
}

export interface GhlReferenceState {
  state: "pending" | "running" | "complete" | "failed";
  cursor: string | null;
  scanned: number;
  lastSyncedAt: string | null;
  failureReason?: string | null;
}

export interface GhlReferenceStore {
  loadState(connectionId: string, kind: GhlReferenceKind): Promise<GhlReferenceState>;
  saveState(connectionId: string, kind: GhlReferenceKind, state: GhlReferenceState): Promise<void>;
  upsert(scope: GhlScope, items: GhlReferenceItem[], now: Date): Promise<number>;
  loadMap(scope: GhlScope, kind: GhlReferenceKind): Promise<Map<string, Record<string, unknown>>>;
}

function iso(value: unknown): string | null {
  if (!value) return null;
  const parsed = new Date(String(value));
  return Number.isFinite(parsed.getTime()) ? parsed.toISOString() : null;
}

export function createPostgresGhlReferenceStore(db: QueryDb = getPool()): GhlReferenceStore {
  return {
    async loadState(connectionId, kind) {
      const result = await db.query(
        `select state, cursor_value, scanned, last_synced_at, failure_reason
           from work_ghl_reference_state
          where connection_id = $1 and kind = $2`,
        [connectionId, kind],
      );
      const row = result.rows[0] as Json | undefined;
      if (!row) return { state: "pending", cursor: null, scanned: 0, lastSyncedAt: null };
      return {
        state: String(row.state) as GhlReferenceState["state"],
        cursor: row.cursor_value ? String(row.cursor_value) : null,
        scanned: Number(row.scanned ?? 0),
        lastSyncedAt: iso(row.last_synced_at),
        failureReason: row.failure_reason ? String(row.failure_reason) : null,
      };
    },
    async saveState(connectionId, kind, state) {
      await db.query(
        `insert into work_ghl_reference_state
          (connection_id, kind, cursor_value, state, scanned, last_synced_at, failure_reason)
         values ($1,$2,$3,$4,$5,$6,$7)
         on conflict (connection_id, kind) do update set
           cursor_value = excluded.cursor_value,
           state = excluded.state,
           scanned = excluded.scanned,
           last_synced_at = excluded.last_synced_at,
           failure_reason = excluded.failure_reason,
           updated_at = now()`,
        [
          connectionId,
          kind,
          state.cursor,
          state.state,
          Math.max(0, Math.trunc(state.scanned)),
          state.lastSyncedAt,
          state.failureReason ?? null,
        ],
      );
    },
    async upsert(scope, items, now) {
      if (!items.length) return 0;
      const payload = items.map((item) => ({
        kind: item.kind,
        externalId: item.externalId,
        data: item.data,
        fingerprint: item.fingerprint,
      }));
      await db.query(
        `insert into work_ghl_reference
          (organization_id, connection_id, kind, external_id, data, fingerprint, observed_at)
         select $1, $2, item->>'kind', item->>'externalId', item->'data', item->>'fingerprint', $3
           from jsonb_array_elements($4::jsonb) as item
         on conflict (connection_id, kind, external_id) do update set
           data = excluded.data,
           fingerprint = excluded.fingerprint,
           revision = case
             when work_ghl_reference.fingerprint = excluded.fingerprint
               then work_ghl_reference.revision
             else work_ghl_reference.revision + 1
           end,
           observed_at = excluded.observed_at,
           updated_at = now()`,
        [scope.organizationId, scope.connectionId, now.toISOString(), JSON.stringify(payload)],
      );
      return items.length;
    },
    async loadMap(scope, kind) {
      const result = await db.query(
        `select external_id, data
           from work_ghl_reference
          where organization_id = $1 and connection_id = $2 and kind = $3
          order by external_id`,
        [scope.organizationId, scope.connectionId, kind],
      );
      const map = new Map<string, Record<string, unknown>>();
      for (const row of result.rows as Json[]) {
        map.set(String(row.external_id), (row.data ?? {}) as Record<string, unknown>);
      }
      return map;
    },
  };
}
