import { createGhlClient } from "./work-os-ghl-client";
import { loadGhlCredential } from "./work-os-ghl-store";
import {
  createGhlReferenceSource,
  normalizeGhlContact,
  normalizeGhlLocation,
  normalizeGhlPipelines,
  type GhlReferenceItem,
  type GhlReferenceSource,
} from "./work-os-ghl-reference";
import { createPostgresGhlReferenceStore, type GhlReferenceState, type GhlReferenceStore } from "./work-os-ghl-reference-store";
import type { GhlNormalizeReferences, GhlScope } from "./work-os-ghl-types";

export const GHL_REFERENCE_CONTACT_PAGE_LIMIT = 100;
const CONTACT_REFRESH_MS = 24 * 60 * 60 * 1000;
const STATIC_REFRESH_MS = 7 * 24 * 60 * 60 * 1000;
const DEFAULT_MAX_PAGES = 5;

export interface GhlReferenceSyncResult {
  contactsScanned: number;
  contactsComplete: boolean;
  locationUpdated: boolean;
  pipelinesUpdated: boolean;
}

function isFresh(state: GhlReferenceState, now: Date, refreshMs: number): boolean {
  if (state.state !== "complete" || !state.lastSyncedAt) return false;
  const last = Date.parse(state.lastSyncedAt);
  return Number.isFinite(last) && now.getTime() - last < refreshMs;
}

function failureReason(error: unknown): string {
  const message = error instanceof Error ? error.message : "GHL reference sync failed";
  return message.replace(/\s+/g, " ").trim().slice(0, 200);
}

/** Refreshes current-state reference records. It never writes evidence rows.
 * Callers catch failures so evidence sync can continue with cached/empty
 * reference maps. */
export async function syncGhlReference(input: {
  scope: GhlScope;
  now: Date;
  maxPages?: number;
  source?: GhlReferenceSource;
  store?: GhlReferenceStore;
}): Promise<GhlReferenceSyncResult> {
  const { scope, now } = input;
  const store = input.store ?? createPostgresGhlReferenceStore();
  const source = input.source ?? createGhlReferenceSource(scope, createGhlClient({ scope, token: await loadGhlCredential(scope) }));
  const maxPages = Math.max(1, Math.min(input.maxPages ?? DEFAULT_MAX_PAGES, 50));
  const nowIso = now.toISOString();
  let locationUpdated = false;
  let pipelinesUpdated = false;

  const locationState = await store.loadState(scope.connectionId, "location");
  if (!isFresh(locationState, now, STATIC_REFRESH_MS)) {
    try {
      const item = normalizeGhlLocation(await source.location());
      if (!item) throw new Error("GHL location reference is invalid");
      await store.upsert(scope, [item], now);
      await store.saveState(scope.connectionId, "location", {
        state: "complete",
        cursor: null,
        scanned: 1,
        lastSyncedAt: nowIso,
        failureReason: null,
      });
      locationUpdated = true;
    } catch (error) {
      await store.saveState(scope.connectionId, "location", {
        ...locationState,
        state: "failed",
        failureReason: failureReason(error),
      });
      throw error;
    }
  }

  const pipelineState = await store.loadState(scope.connectionId, "pipeline");
  if (!isFresh(pipelineState, now, STATIC_REFRESH_MS)) {
    try {
      const items = normalizeGhlPipelines(await source.pipelines());
      await store.upsert(scope, items, now);
      await store.saveState(scope.connectionId, "pipeline", {
        state: "complete",
        cursor: null,
        scanned: items.length,
        lastSyncedAt: nowIso,
        failureReason: null,
      });
      pipelinesUpdated = true;
    } catch (error) {
      await store.saveState(scope.connectionId, "pipeline", {
        ...pipelineState,
        state: "failed",
        failureReason: failureReason(error),
      });
      throw error;
    }
  }

  const contactState = await store.loadState(scope.connectionId, "contact");
  if (isFresh(contactState, now, CONTACT_REFRESH_MS)) {
    return { contactsScanned: 0, contactsComplete: true, locationUpdated, pipelinesUpdated };
  }

  let page = Math.max(1, Number(contactState.cursor ?? "") || 1);
  let scannedTotal = Math.max(0, contactState.scanned);
  let runScanned = 0;
  let complete = false;
  try {
    for (let index = 0; index < maxPages; index += 1) {
      if (index > 0) {
        await store.saveState(scope.connectionId, "contact", {
          state: "running",
          cursor: String(page),
          scanned: scannedTotal,
          lastSyncedAt: contactState.lastSyncedAt,
          failureReason: null,
        });
      }
      const pageResult = await source.contacts({ page, limit: GHL_REFERENCE_CONTACT_PAGE_LIMIT });
      const items = pageResult.items
        .map((item) => normalizeGhlContact(item))
        .filter((item): item is GhlReferenceItem => !!item);
      if (items.length) await store.upsert(scope, items, now);
      runScanned += items.length;
      scannedTotal += items.length;
      if (pageResult.items.length < GHL_REFERENCE_CONTACT_PAGE_LIMIT) {
        await store.saveState(scope.connectionId, "contact", {
          state: "complete",
          cursor: null,
          scanned: scannedTotal,
          lastSyncedAt: nowIso,
          failureReason: null,
        });
        complete = true;
        break;
      }
      page += 1;
      await store.saveState(scope.connectionId, "contact", {
        state: "running",
        cursor: String(page),
        scanned: scannedTotal,
        lastSyncedAt: contactState.lastSyncedAt,
        failureReason: null,
      });
    }
    if (!complete) {
      await store.saveState(scope.connectionId, "contact", {
        state: "running",
        cursor: String(page),
        scanned: scannedTotal,
        lastSyncedAt: contactState.lastSyncedAt,
        failureReason: null,
      });
    }
  } catch (error) {
    await store.saveState(scope.connectionId, "contact", {
      ...contactState,
      state: "failed",
      cursor: String(page),
      scanned: scannedTotal,
      failureReason: failureReason(error),
    });
    throw error;
  }

  return { contactsScanned: runScanned, contactsComplete: complete, locationUpdated, pipelinesUpdated };
}

export async function loadGhlLocationTimezone(scope: GhlScope): Promise<string | null> {
  const store = createPostgresGhlReferenceStore();
  const locations = await store.loadMap(scope, "location");
  for (const data of locations.values()) {
    const timezone = typeof data.timezone === "string" ? data.timezone.trim() : "";
    if (timezone) return timezone;
  }
  return null;
}

export async function loadGhlReferenceMaps(scope: GhlScope): Promise<GhlNormalizeReferences> {
  const store = createPostgresGhlReferenceStore();
  const [pipelineRows, contactRows] = await Promise.all([
    store.loadMap(scope, "pipeline"),
    store.loadMap(scope, "contact"),
  ]);
  const pipelines = new Map<string, { name: string; stages: Map<string, string> }>();
  for (const [id, data] of pipelineRows) {
    const stages = new Map<string, string>();
    const rawStages = Array.isArray(data.stages) ? data.stages : [];
    for (const raw of rawStages) {
      if (!raw || typeof raw !== "object") continue;
      const stage = raw as Record<string, unknown>;
      const stageId = typeof stage.id === "string" ? stage.id : "";
      const name = typeof stage.name === "string" ? stage.name : "";
      if (stageId && name) stages.set(stageId, name);
    }
    pipelines.set(id, { name: typeof data.name === "string" ? data.name : id, stages });
  }
  const contacts = new Map<string, { displayName: string; assignedTo: string | null }>();
  for (const [id, data] of contactRows) {
    contacts.set(id, {
      displayName: typeof data.displayName === "string" ? data.displayName : id,
      assignedTo: typeof data.assignedTo === "string" ? data.assignedTo : null,
    });
  }
  return { pipelines, contacts };
}

export async function loadGhlReferenceMapsSafe(
  scope: GhlScope,
  loader: (scope: GhlScope) => Promise<GhlNormalizeReferences> = loadGhlReferenceMaps,
): Promise<GhlNormalizeReferences> {
  try {
    return await loader(scope);
  } catch {
    return {};
  }
}

