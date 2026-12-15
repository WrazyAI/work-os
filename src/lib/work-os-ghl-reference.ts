import { createHash } from "node:crypto";
import type { GhlClient } from "./work-os-ghl-client";
import type { GhlScope } from "./work-os-ghl-types";

export type GhlReferenceKind = "contact" | "location" | "pipeline";

export interface GhlReferenceItem {
  kind: GhlReferenceKind;
  externalId: string;
  data: Record<string, unknown>;
  fingerprint: string;
}

type Json = Record<string, any>;

function text(value: unknown, max = 240): string | null {
  const normalized = String(value ?? "").replace(/\s+/g, " ").trim();
  return normalized ? normalized.slice(0, max) : null;
}

function stableStringify(value: unknown): string {
  if (value === null || typeof value !== "object") return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(stableStringify).join(",")}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, item]) => item !== undefined)
    .sort(([left], [right]) => left.localeCompare(right));
  return `{${entries.map(([key, item]) => `${JSON.stringify(key)}:${stableStringify(item)}`).join(",")}}`;
}

export function referenceFingerprint(data: unknown): string {
  return createHash("sha256").update(stableStringify(data)).digest("hex");
}

function plainObject(value: unknown): Json | null {
  return value && typeof value === "object" && !Array.isArray(value) ? value as Json : null;
}

export function normalizeGhlLocation(payload: unknown): GhlReferenceItem | null {
  const root = plainObject(payload);
  if (!root) return null;
  const location = plainObject(root.location) ?? root;
  const id = text(location.id, 120);
  if (!id) return null;
  const data = {
    id,
    companyId: text(location.companyId, 120),
    name: text(location.name),
    timezone: text(location.timezone, 80),
    address: text(location.address),
    city: text(location.city, 120),
    state: text(location.state, 120),
    country: text(location.country, 120),
    postalCode: text(location.postalCode, 40),
    website: text(location.website),
    phone: text(location.phone, 60),
    email: text(location.email, 200),
  };
  return { kind: "location", externalId: id, data, fingerprint: referenceFingerprint(data) };
}

export function normalizeGhlContact(payload: unknown): GhlReferenceItem | null {
  const contact = plainObject(payload);
  if (!contact) return null;
  const id = text(contact.id, 120);
  if (!id) return null;
  const firstName = text(contact.firstName, 120);
  const lastName = text(contact.lastName, 120);
  const email = text(contact.email, 200);
  const phone = text(contact.phone, 60);
  const displayName = text(contact.name)
    ?? text([firstName, lastName].filter(Boolean).join(" "), 200)
    ?? email
    ?? phone
    ?? id;
  const tags = Array.isArray(contact.tags)
    ? contact.tags.map((value) => text(value, 120)).filter((value): value is string => !!value)
    : [];
  const data = {
    id,
    displayName,
    firstName,
    lastName,
    email,
    phone,
    companyName: text(contact.companyName, 200),
    businessId: text(contact.businessId, 120),
    timezone: text(contact.timezone, 80),
    source: text(contact.source, 120),
    assignedTo: text(contact.assignedTo, 120),
    tags,
    dnd: typeof contact.dnd === "boolean" ? contact.dnd : null,
    lastActivity: text(contact.lastActivity, 60),
    dateAdded: text(contact.dateAdded, 60),
    dateUpdated: text(contact.dateUpdated, 60),
    attributionSource: plainObject(contact.attributionSource),
    lastAttributionSource: plainObject(contact.lastAttributionSource),
  };
  return { kind: "contact", externalId: id, data, fingerprint: referenceFingerprint(data) };
}

export function normalizeGhlPipelines(payload: unknown): GhlReferenceItem[] {
  const root = plainObject(payload);
  if (!root) return [];
  const rows = Array.isArray(root.pipelines) ? root.pipelines : Array.isArray(payload) ? payload : [];
  const items: GhlReferenceItem[] = [];
  for (const raw of rows) {
    const pipeline = plainObject(raw);
    if (!pipeline) continue;
    const id = text(pipeline.id, 120);
    if (!id) continue;
    const stages = (Array.isArray(pipeline.stages) ? pipeline.stages : [])
      .map((rawStage) => {
        const stage = plainObject(rawStage);
        if (!stage) return null;
        const stageId = text(stage.id, 120);
        if (!stageId) return null;
        return {
          id: stageId,
          name: text(stage.name, 160) ?? stageId,
          position: Number.isFinite(Number(stage.position)) ? Number(stage.position) : null,
          winProbability: Number.isFinite(Number(stage.stageWinProbability))
            ? Number(stage.stageWinProbability)
            : Number.isFinite(Number(stage.winProbability)) ? Number(stage.winProbability) : null,
        };
      })
      .filter((stage): stage is NonNullable<typeof stage> => !!stage);
    const data = {
      id,
      name: text(pipeline.name, 160) ?? id,
      stages,
    };
    items.push({ kind: "pipeline", externalId: id, data, fingerprint: referenceFingerprint(data) });
  }
  return items;
}


export interface GhlReferenceSource {
  location(): Promise<unknown>;
  pipelines(): Promise<unknown>;
  contacts(input: { page: number; limit: number }): Promise<{ items: unknown[]; total: number | null }>;
}

/** Documented read-only endpoints for reference data. Unknown paths are refused
 * by the bounded GHL client before any request. */
export function createGhlReferenceSource(scope: GhlScope, client: GhlClient): GhlReferenceSource {
  return {
    async location() {
      return client.read({ path: `/locations/${encodeURIComponent(scope.locationId)}` });
    },
    async pipelines() {
      return client.read({ path: "/opportunities/pipelines", query: { locationId: scope.locationId } });
    },
    async contacts({ page, limit }) {
      const body = await client.read({
        path: "/contacts/search",
        method: "POST",
        body: { locationId: scope.locationId, page, pageLimit: limit },
      });
      const row = plainObject(body) ?? {};
      const items = Array.isArray(row.contacts) ? row.contacts : [];
      const total = Number.isFinite(Number(row.total)) ? Number(row.total) : null;
      return { items, total };
    },
  };
}
