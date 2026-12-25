import { describe, expect, it } from "vitest";
import { gapsIn, halfway, isOn, keepAt, leftAt, membersOf, teamless, teamsOf, whyNot, type Workspace } from "./setup";
import { sampleWorkspace } from "./store";

const workspace: Workspace = sampleWorkspace();

describe("the administrator's setup", () => {
  it("lists everyone once, with people who can't sign in last", () => {
    const members = membersOf(workspace);
    expect(new Set(members.map((member) => member.key)).size).toBe(members.length);
    const waiting = members.map((member) => member.waiting);
    expect(waiting).toEqual([...waiting].sort((a, b) => Number(a) - Number(b)));
    expect(waiting).toContain(true);
  });
  it("leaves out a deactivated member, and doesn't call them someone waiting for an account", () => {
    const person = workspace.organization.memberships.find((member) => member.person_id)!;
    const gone = { ...workspace, organization: { ...workspace.organization, memberships: workspace.organization.memberships.map((member) => (member === person ? { ...member, active: false } : member)) } };
    expect(membersOf(gone).some((member) => member.personId === person.person_id)).toBe(false);
  });
  it("asks for a team only for employees who have none", () => {
    const left = teamless(workspace);
    expect(left.length).toBeGreaterThan(0);
    expect(left.every((member) => member.role === "employee")).toBe(true);
    const placed = { ...workspace, organization: { ...workspace.organization, teamMembers: [...workspace.organization.teamMembers, ...left.map((member) => ({ team_id: workspace.organization.teams[0]!.id, person_id: member.personId!, is_manager: false }))] } };
    expect(teamless(placed)).toEqual([]);
  });
  it("separates who leads a team from who is in it", () => {
    const team = teamsOf(workspace)[0]!;
    expect(team.leads.map((lead) => lead.name).some((name) => team.members.includes(name))).toBe(false);
  });
  it("says when a team's manager couldn't see that team", () => {
    expect(teamsOf(workspace)[0]!.blind).toEqual([]);
    const lead = (person_id: string) => teamsOf({ ...workspace, organization: { ...workspace.organization, teamMembers: [{ team_id: "t1", person_id, is_manager: true }] } })[0]!.blind;
    expect(lead("p3")).toEqual([{ name: "Chi Okafor", membership: "m-p3" }]);
    expect(lead("p5")).toEqual([{ name: "Eli Novak", membership: null }]);
    expect(lead("p1")).toEqual([]);
  });
  it("reads a switch nobody has set as off", () => { expect(isOn(workspace, "nothing_like_it")).toBe(false); });
  it("says what is missing in plain words, most useful first, and counts the rest", () => {
    const issue = (code: string, count = 1) => ({ code, count, severity: "needs_setup" as const, message: "" });
    const { lines, more } = gapsIn([issue("runtime.fal_key_missing"), issue("people.schedule_missing", 4), issue("people.work_os_account_missing"), issue("people.team_missing", 2), issue("tasks.due_date_missing", 9)]);
    expect(lines).toEqual(["1 person can’t sign in yet", "2 people aren’t in a team", "4 people have no schedule"]);
    expect(more).toBe(2);
    expect(gapsIn([])).toEqual({ lines: [], more: 0 });
  });
  it("never shows a server's own words for a change that failed", () => {
    expect(whyNot(Object.assign(new Error("A Wrazy HQ user with that email must sign up first."), { status: 409 }))).toMatch(/Ask them to sign up/);
    expect(whyNot(Object.assign(new Error("fetch failed"), { status: null }))).toMatch(/couldn’t be reached/);
    expect(whyNot(Object.assign(new Error("duplicate key value"), { status: 500 }))).toBe("That wasn’t saved, so nothing changed. Try again.");
  });
  it("remembers the page for whoever left it, and nobody else", () => {
    const kept = new Map<string, string>(), shelf = { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value), removeItem: (key: string) => void kept.delete(key) };
    keepAt(shelf, "org:me", "teams");
    expect([leftAt(shelf, "org:me"), leftAt(shelf, "org:you"), leftAt(shelf, null), halfway(shelf)]).toEqual(["teams", null, null, true]);
    keepAt(shelf, "org:me", null); expect(halfway(shelf)).toBe(false);
    kept.set("work-os.desk.v1", "{nonsense"); expect(leftAt(shelf, "org:me")).toBeNull();
  });
});
