/** Shared, provider-neutral contracts for read-only GoHighLevel evidence.
 *
 * Nothing in these types may carry an email body, credential, or raw provider
 * payload: those stay in memory or in the encrypted content table. */

export type GhlKind = "call" | "email" | "sms" | "appointment" | "note" | "task" | "opportunity";

/** How the record relates to an employee. `performed` is the only relation
 * that is the employee's own work; everything else is context. */
export type GhlRelation = "performed" | "automation" | "shared_account" | "assigned_only" | "unknown";

/** The GHL users a stored record belongs to. An inbound call names the user it
 * was routed to, answered or not; that is its owner, not proof of who
 * answered. Rows stored before owners were kept still carry that user id. */
export function ghlOwnerIds(ghl: Record<string, unknown>): string[] {
  const assigned = Array.isArray(ghl.assigneeIds) ? ghl.assigneeIds.map(String).filter(Boolean) : [];
  if (assigned.length) return assigned;
  return ghl.kind === "call" && ghl.action === "received" && typeof ghl.actorId === "string" && ghl.actorId ? [ghl.actorId] : [];
}

export const GHL_ANSWERED_CALL_BASIS = "GHL routed this answered call to this verified employee.";
export const GHL_MANUAL_SOURCE_BASIS = "Verified employee identity and a manual source.";

/** An inbound call somebody answered. GHL names only the user it was routed to,
 * not who picked up; the workspace counts it as that user's work (operator
 * decision, 2026-12-26). Missed calls and voicemails stay context. */
export function isAnsweredInboundCall(record: { kind?: unknown; action?: unknown; status?: unknown }): boolean {
  return record.kind === "call" && record.action === "received" && record.status === "completed";
}

export interface GhlScope {
  organizationId: string;
  connectionId: string;
  locationId: string;
}

export interface GhlIdentity {
  externalId: string;
  personId: string | null;
  verified: boolean;
  shared: boolean;
  revision: string;
}

export interface GhlRecord {
  /** Logical provider identity. It survives re-sync and delivery-state changes,
   * so one sent email is one record. */
  key: string;
  kind: GhlKind;
  objectId: string;
  action: string;
  actorId: string | null;
  assigneeIds: string[];
  relation: GhlRelation;
  /** Provider instant of the action, or null when the provider gave none.
   * Never substitute observation time. */
  occurredAt: string | null;
  updatedAt: string | null;
  observedAt: string;
  title: string;
  summary: string;
  source: string | null;
  sourceUrl: string | null;
  conversationId: string | null;
  emailId: string | null;
  status: string | null;
  durationSeconds: number | null;
  /** Short reason for the relation decision, safe to show internally. */
  basis: string;
  /** Safe, typed fields that describe the record (for example opportunity
   * value/stage). Never contains message bodies, credentials, or raw payloads. */
  details?: Record<string, unknown>;
  /** True when an explicit actor exists and only the verified mapping is
   * missing; mapping backfill may upgrade this record to performed. */
  performedEligible?: boolean;
  /** True for a current-state observation rather than a proven occurrence. */
  snapshot: boolean;
}

export interface GhlActivityItem extends GhlRecord {
  eventId: string;
  personId: string | null;
  excerpt: string | null;
  contentExpiresAt: string | null;
  contentId: string | null;
}

export interface GhlActivity {
  items: GhlActivityItem[];
  coverage: GhlCoverage[];
  lastSyncedAt: string | null;
  capped: boolean;
}

export interface GhlCoverage {
  kind: GhlKind;
  state: "pending" | "complete" | "partial" | "unavailable";
  from: string;
  through: string;
  reason: string | null;
  scanned: number;
  capped: boolean;
}

/** Current-state reference labels used when normalizing GHL evidence. Maps are
 * keyed by provider id; empty/omitted maps never block normalization. */
export interface GhlNormalizeReferences {
  pipelines?: Map<string, { name: string; stages: Map<string, string> }>;
  contacts?: Map<string, { displayName: string; assignedTo: string | null }>;
}
