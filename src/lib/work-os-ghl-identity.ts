import type { GhlRelation } from "./work-os-ghl-types";

export interface GhlActorSummary {
  actorId: string;
  events: number;
  lastSeen: string;
  relation: string;
  titles: string[];
  mappedPersonId: string | null;
  mappedVerified: boolean;
}

export interface GhlUserOption {
  id: string;
  name: string;
  email: string | null;
  phone: string | null;
}

export function summarizeGhlActors(
  rows: Array<{ actor_id: string | null; events: number; last_seen: string; relation: string; titles: string[] }>,
  accounts: Array<{ external_account_id: string; person_id: string | null; verified: boolean }>,
): GhlActorSummary[] {
  const byId = new Map(accounts.map((account) => [account.external_account_id, account]));
  const output: GhlActorSummary[] = [];
  for (const row of rows) {
    const actorId = typeof row.actor_id === "string" ? row.actor_id.trim() : "";
    if (!actorId) continue;
    if (row.relation === "automation") continue;
    const account = byId.get(actorId);
    if (account?.verified && account.person_id) continue;
    output.push({
      actorId,
      events: Number(row.events) || 0,
      lastSeen: row.last_seen,
      relation: (row.relation || "unknown") as GhlRelation,
      titles: Array.isArray(row.titles) ? row.titles.slice(0, 3).map(String) : [],
      mappedPersonId: account?.person_id ? String(account.person_id) : null,
      mappedVerified: account?.verified === true,
    });
  }
  return output.sort((left, right) => right.events - left.events || left.actorId.localeCompare(right.actorId));
}

export function normalizeGhlUserOptions(payload: unknown): GhlUserOption[] {
  const root = payload && typeof payload === "object" && !Array.isArray(payload) ? payload as Record<string, unknown> : {};
  const rows = Array.isArray(root.users) ? root.users : Array.isArray(payload) ? payload : [];
  const output: GhlUserOption[] = [];
  for (const raw of rows) {
    if (!raw || typeof raw !== "object") continue;
    const user = raw as Record<string, unknown>;
    const id = typeof user.id === "string" ? user.id.trim() : "";
    if (!id) continue;
    const first = typeof user.firstName === "string" ? user.firstName.trim() : "";
    const last = typeof user.lastName === "string" ? user.lastName.trim() : "";
    const name = typeof user.name === "string" && user.name.trim()
      ? user.name.trim()
      : ([first, last].filter(Boolean).join(" ") || (typeof user.email === "string" ? user.email.trim() : "") || id);
    output.push({
      id,
      name,
      email: typeof user.email === "string" ? user.email.trim() : null,
      phone: typeof user.phone === "string" ? user.phone.trim() : null,
    });
  }
  return output;
}
