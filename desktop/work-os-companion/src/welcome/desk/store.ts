import { adminKeys, fetchAdminReadiness, fetchOrganization, fetchPeople, organizationAction, organizationMembershipPatch, saveOrganizationFeatures } from "../../admin/data";
import { workOsQueryClient } from "../../queryClient";
import type { DeskStore, Workspace } from "./setup";

/** The workspace, through the routes Settings and People use. What is read here
 *  is what those pages and Overview then open with. */
export const liveStore: DeskStore = {
  load: async () => {
    const [organization, people] = await Promise.all([
      workOsQueryClient.fetchQuery({ queryKey: adminKeys.organization(), queryFn: fetchOrganization, staleTime: 0, retry: 1 }),
      workOsQueryClient.fetchQuery({ queryKey: adminKeys.people(), queryFn: fetchPeople, staleTime: 0, retry: 1 }),
    ]);
    return { organization, people };
  },
  check: async () => {
    void workOsQueryClient.invalidateQueries({ queryKey: ["work-os", "admin", "overview"] });
    return fetchAdminReadiness();
  },
  change: (body) => organizationAction(body),
  record: (flags) => saveOrganizationFeatures(flags),
  promote: (membershipId) => organizationMembershipPatch({ membership_id: membershipId, role: "manager" }),
};

const person = (id: string, name: string) => ({ id, display_name: name, email: `${name.split(" ")[0]!.toLowerCase()}@example.com` });
/** Plainly samples, for the debugger and the tests. */
export function sampleWorkspace(): Workspace {
  const ada = person("p1", "Ada Mensah"), ben = person("p2", "Ben Ortiz"), chi = person("p3", "Chi Okafor"), dee = person("p4", "Dee Larsen"), eli = person("p5", "Eli Novak");
  const member = (at: ReturnType<typeof person>, role: string) => ({ id: `m-${at.id}`, user_id: `u-${at.id}`, person_id: at.id, email: at.email, role, active: true, feature_flags: null, person: at });
  return {
    organization: {
      organization: { id: "sample", name: "Sample workspace", slug: "sample", feature_flags: { employee_companion: true, desktop_companion: true, screenshot_summaries: true }, created_at: "2026-12-01T09:00:00Z" },
      memberships: [member(ada, "admin"), member(ben, "manager"), member(chi, "employee"), member(dee, "employee")],
      teams: [{ id: "t1", name: "Client work" }],
      teamMembers: [{ team_id: "t1", person_id: "p2", is_manager: true }, { team_id: "t1", person_id: "p3", is_manager: false }],
    },
    people: { people: [ada, ben, chi, dee, eli], roleProfiles: [] },
  };
}

/** The same steps with nothing sent or kept, for a scenario. */
export function simulatedStore(trouble: () => "none" | "offline" | "save_fails" | string = () => "none"): DeskStore {
  let now = sampleWorkspace(), failed = false;
  const wait = (ms: number) => new Promise((done) => setTimeout(done, ms));
  const write = async (edit: (next: Workspace) => void) => {
    await wait(420);
    if (trouble() === "offline") throw Object.assign(new Error("Scenario: this device is offline."), { status: null });
    if (trouble() === "save_fails" && !failed) { failed = true; throw Object.assign(new Error("Scenario: that wasn’t saved."), { status: 500 }); }
    const next = structuredClone(now); edit(next); now = next;
  };
  return {
    load: async () => { await wait(260); return now; },
    check: async () => {
      await wait(260);
      const { organization, people } = now, account = new Set(organization.memberships.map((each) => each.person_id)), team = new Set(organization.teamMembers.map((each) => each.person_id));
      const issue = (code: string, count: number) => ({ code, count, severity: "needs_setup" as const, message: "" });
      return { issues: [issue("people.work_os_account_missing", people.people.filter((each) => !account.has(String(each.id))).length), issue("people.team_missing", people.people.filter((each) => !team.has(String(each.id)) && organization.memberships.find((member) => member.person_id === each.id)?.role !== "admin").length), issue("people.schedule_missing", 3)].filter((each) => each.count) };
    },
    change: (body) => {
      if (body.type === "membership" && !now.people.people.some((each) => each.email === body.email)) return wait(420).then(() => { throw Object.assign(new Error("A Wrazy HQ user with that email must sign up first."), { status: 409 }); });
      return write((next) => {
        const { organization } = next;
        if (body.type === "team") organization.teams.push({ id: `t${organization.teams.length + 1}`, name: body.name });
        else if (body.type === "team_member") { organization.teamMembers = organization.teamMembers.filter((each) => each.team_id !== body.team_id || each.person_id !== body.person_id); organization.teamMembers.push({ team_id: body.team_id, person_id: body.person_id, is_manager: body.is_manager }); }
        else { const at = next.people.people.find((each) => each.email === body.email)!; organization.memberships = organization.memberships.filter((each) => each.person_id !== at.id); organization.memberships.push({ id: `m-${at.id}`, user_id: `u-${at.id}`, person_id: String(at.id), email: body.email, role: body.role, active: true, person: { id: String(at.id), display_name: String(at.display_name), email: body.email } }); }
      });
    },
    record: (flags) => write((next) => { next.organization.organization.feature_flags = { ...next.organization.organization.feature_flags, ...flags }; }),
    promote: (membershipId) => write((next) => { const at = next.organization.memberships.find((each) => each.id === membershipId); if (at) at.role = "manager"; }),
  };
}
