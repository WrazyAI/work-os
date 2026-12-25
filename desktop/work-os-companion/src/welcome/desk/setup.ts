/**
 * What an administrator has to do before Overview has anything to say: people
 * who can sign in, someone to lead each team, and what is recorded. Read from
 * the workspace itself. No network and no storage here.
 */
import type { AdminReadiness } from "@wrazy/work-os-shared/admin-readiness";
import type { OrganizationResponse, PeopleResponse } from "../../admin/types";

export type DeskPage = "people" | "teams" | "records";
export type DeskStep = "hello" | DeskPage | "done" | "myday";
export const DESK_PAGES: DeskPage[] = ["people", "teams", "records"];
const STEPS: DeskStep[] = ["hello", ...DESK_PAGES, "done"];
export type Role = "employee" | "manager" | "admin";
export const ROLES: { value: Role; label: string }[] = [{ value: "employee", label: "Employee" }, { value: "manager", label: "Manager" }, { value: "admin", label: "Administrator" }];

export interface Workspace { organization: OrganizationResponse; people: PeopleResponse }
/** Every write goes through a route Settings already uses, one change at a time. */
export interface DeskStore {
  load: () => Promise<Workspace>;
  /** What the server still finds missing. Overview lists the same. */
  check: () => Promise<Pick<AdminReadiness, "issues">>;
  change: (body: { type: "membership"; email: string; role: Role } | { type: "team"; name: string } | { type: "team_member"; team_id: string; person_id: string; is_manager: boolean }) => Promise<unknown>;
  record: (flags: Record<string, boolean>) => Promise<unknown>;
  /** Lets someone see the teams they manage. */
  promote: (membershipId: string) => Promise<unknown>;
}

export interface Member { key: string; personId: string | null; name: string; email: string | null; role: string; /** On the list, with no account to sign in with. */ waiting: boolean }
const nameOf = (person: { display_name?: unknown; email?: unknown } | null | undefined, email?: string | null) => String(person?.display_name || person?.email || email || "Unnamed");

/** Everyone there is, people who can't sign in yet last. */
export function membersOf({ organization, people }: Workspace): Member[] {
  const active = organization.memberships.filter((member) => member.active), known = new Set(organization.memberships.map((member) => member.person_id).filter(Boolean));
  const byName = (a: Member, b: Member) => a.name.localeCompare(b.name);
  return [
    ...active.map((member): Member => ({ key: member.id, personId: member.person_id, name: nameOf(member.person, member.email), email: member.email ?? member.person?.email ?? null, role: member.role, waiting: false })).sort(byName),
    ...people.people.filter((person) => !known.has(String(person.id))).map((person): Member => ({ key: `person:${person.id}`, personId: String(person.id), name: nameOf(person), email: (person.email as string | null) ?? null, role: "employee", waiting: true })).sort(byName),
  ];
}

export interface Team { id: string; name: string; leads: { id: string; name: string }[]; /** Managers whose own role shows them nobody else's work, and their membership if they have one. */ blind: { name: string; membership: string | null }[]; members: string[] }
export function teamsOf({ organization, people }: Workspace): Team[] {
  const access = new Map(organization.memberships.filter((member) => member.active && member.person_id).map((member) => [member.person_id!, member]));
  const names = new Map(people.people.map((person) => [String(person.id), nameOf(person)]));
  return organization.teams.filter((team) => team.active !== false).map((team) => {
    const inside = organization.teamMembers.filter((member) => member.team_id === team.id && names.has(member.person_id)).map((member) => ({ id: member.person_id, name: names.get(member.person_id)!, leads: member.is_manager }));
    const blind = inside.filter((member) => member.leads && !["manager", "admin"].includes(access.get(member.id)?.role ?? "")).map((member) => ({ name: member.name, membership: access.get(member.id)?.id ?? null }));
    return { id: team.id, name: team.name, blind, leads: inside.filter((member) => member.leads).map(({ id, name }) => ({ id, name })), members: inside.filter((member) => !member.leads).map((member) => member.name).sort() };
  });
}

/** Employees who are in no team. Managers and administrators don't need one. */
export function teamless(workspace: Workspace): Member[] {
  const teams = new Set(workspace.organization.teams.filter((team) => team.active !== false).map((team) => team.id));
  const placed = new Set(workspace.organization.teamMembers.filter((member) => teams.has(member.team_id)).map((member) => member.person_id));
  return membersOf(workspace).filter((member) => member.personId && member.role === "employee" && !placed.has(member.personId));
}

/** The switches Settings has under Features that decide what is recorded. */
export const RECORDS: { key: string; label: string; detail: string }[] = [
  { key: "screenshot_summaries", label: "Screenshot summaries", detail: "Short notes on the screenshots Worktivity samples." },
  { key: "github_evidence", label: "GitHub evidence", detail: "Commits, pull requests and reviews." },
  { key: "ghl_evidence", label: "GoHighLevel evidence", detail: "Opportunities and appointments." },
  { key: "voice_input", label: "Voice", detail: "People can speak an update, and hear recaps read out." },
];
export const isOn = ({ organization }: Workspace, key: string) => organization.organization.feature_flags?.[key] === true;

const many = (count: number, one: string, more: string) => `${count.toLocaleString("en-US")} ${count === 1 ? one : more}`;
const GAPS: Record<string, (count: number) => string> = {
  "people.none": () => "Nobody is on the team yet",
  "people.work_os_account_missing": (n) => many(n, "person can’t sign in yet", "people can’t sign in yet"),
  "people.team_missing": (n) => many(n, "person isn’t in a team", "people aren’t in a team"),
  "people.manager_missing": (n) => many(n, "person has no manager", "people have no manager"),
  "people.schedule_missing": (n) => many(n, "person has no schedule", "people have no schedule"),
  "people.role_profile_missing": (n) => many(n, "person has no official role", "people have no official role"),
  "people.worktivity_mapping_missing": (n) => many(n, "person isn’t matched to Worktivity", "people aren’t matched to Worktivity"),
  "provider.worktivity.unavailable": () => "Worktivity isn’t connected",
  "provider.github.unavailable": () => "GitHub isn’t connected",
  "provider.ghl.unavailable": () => "GoHighLevel isn’t connected",
  "tasks.assignee_missing": (n) => many(n, "open task has no assignee", "open tasks have no assignee"),
  "tasks.due_date_missing": (n) => many(n, "open task has no due date", "open tasks have no due date"),
};
/** The first few things still missing, in plain words, and how many more. */
export function gapsIn(issues: AdminReadiness["issues"], most = 3): { lines: string[]; more: number } {
  const known = Object.keys(GAPS), order = (code: string) => { const at = known.indexOf(code); return at < 0 ? known.length : at; };
  const said = issues.filter((issue) => GAPS[issue.code]).sort((a, b) => order(a.code) - order(b.code)).slice(0, most);
  return { lines: said.map((issue) => GAPS[issue.code]!(issue.count)), more: issues.length - said.length };
}

/** Part of a change went through. The message says which part. */
export class HalfDone extends Error {}

/** Why a change didn't go through, and what to do about it. */
export function whyNot(error: unknown): string {
  if (error instanceof HalfDone) return error.message;
  const status = (error as { status?: number | null } | null)?.status, message = error instanceof Error ? error.message : "";
  if (/must sign up first/i.test(message)) return "There’s no Wrazy HQ account with that email yet. Ask them to sign up, then add them here.";
  if (status === 401 || status === 403) return "Your account can’t change this any more. Ask another administrator.";
  if (status === null || status === undefined) return "Work OS couldn’t be reached, so that may not have been saved. Check your connection, then try again.";
  return "That wasn’t saved, so nothing changed. Try again.";
}

/* Where they were, for a restart halfway. Every finished change is already with
 * the workspace; only the page has to be remembered, and by whom. */
const NOTE = "work-os.desk.v1";
type Shelf = Pick<Storage, "getItem" | "setItem" | "removeItem">;
export function leftAt(shelf: Shelf | null, account: string | null): DeskStep | null {
  try { const kept = JSON.parse(shelf?.getItem(NOTE) ?? "null") as { account?: string; step?: DeskStep } | null; return account && kept?.account === account && STEPS.includes(kept.step!) ? kept.step! : null; } catch { return null; }
}
/** Someone left it halfway on this computer. */
export const halfway = (shelf: Shelf | null) => { try { return shelf?.getItem(NOTE) != null; } catch { return false; } };
export function keepAt(shelf: Shelf | null, account: string, step: DeskStep | null) {
  try { if (step) shelf?.setItem(NOTE, JSON.stringify({ account, step })); else shelf?.removeItem(NOTE); } catch { /* it starts from the first page */ }
}
