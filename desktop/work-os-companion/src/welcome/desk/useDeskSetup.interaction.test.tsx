// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import type { DeskStore, Workspace } from "./setup";
import { sampleWorkspace } from "./store";
import { useDeskSetup, type DeskHost, type DeskSetup } from "./useDeskSetup";

let root: Root, s: DeskSetup, at: Workspace;
const refused = Object.assign(new Error("no"), { status: 500 });
/** A promise the test answers when it likes. */
const held = <T,>() => { let answer!: (value: T) => void; const wait = new Promise<T>((done) => { answer = done; }); return { wait, answer }; };
const store = (over: Partial<DeskStore> = {}): DeskStore => ({ load: async () => structuredClone(at), check: async () => ({ issues: [] }) as never, change: async () => undefined, record: async () => undefined, promote: async () => undefined, ...over });
const Probe = ({ host }: { host: DeskHost }) => { s = useDeskSetup(host, true); return null; };
const show = (given: DeskStore, account = "org:a") => act(async () => { root.render(<Probe host={{ fresh: true, account, workspaceName: "Wrazy", simulated: false, store: given, finish: () => {} }} />); });
const run = (go: () => void) => act(async () => { go(); });

beforeEach(() => { vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true); localStorage.clear(); at = sampleWorkspace(); root = createRoot(document.createElement("div")); });
afterEach(async () => { await act(async () => root.unmount()); vi.unstubAllGlobals(); });

it("keeps what was typed while the last one was still being saved", async () => {
  const slow = held<undefined>();
  await show(store({ change: () => slow.wait }));
  await run(() => s.write({ team: "Support" })); await run(() => s.addTeam());
  await run(() => s.write({ team: "Engineering" })); await run(() => slow.answer(undefined));
  expect(s.said).toBe("Support was created."); expect(s.draft.team).toBe("Engineering");
});

it("says a change was saved but not shown when the page can't be read again", async () => {
  let reads = 0;
  await show(store({ load: async () => { if (reads++ === 1) throw refused; return structuredClone(at); } }));
  await run(() => s.turn("voice_enabled", true, "Voice"));
  expect(s.said).toBe("Voice is on."); expect(s.failed).toBe(true); expect(s.workspace).not.toBeNull();
  await run(() => s.reload()); expect(s.failed).toBe(false);
});

it("doesn't call a manager's change undone when half of it went through", async () => {
  const team = at.organization.teams[0]!;
  at.organization.teamMembers = [{ team_id: team.id, person_id: "p2", is_manager: true }] as Workspace["organization"]["teamMembers"];
  let sent = 0; await show(store({ change: async () => { if (++sent === 2) throw refused; } }));
  await run(() => s.lead(team.id, "p3", "Chi Okafor"));
  expect(s.problem?.message).toBe("Chi Okafor manages the team now, and Ben Ortiz still does too. Choose Chi Okafor again to finish.");
});

it("lists what the latest check found, whichever answers last", async () => {
  const first = held<never>(), second = held<never>(); let checks = 0;
  await show(store({ check: () => (checks++ ? second.wait : first.wait) }));
  await run(() => s.move("done")); await run(() => s.move("teams")); await run(() => s.move("done"));
  await run(() => second.answer({ issues: [] } as never));
  await run(() => first.answer({ issues: [{ code: "people.schedule_missing", count: 3, severity: "needs_setup", message: "" }] } as never));
  expect(s.gaps).toEqual({ lines: [], more: 0 });
});

it("starts again for someone else, and leaves the first person's place alone", async () => {
  await show(store()); await run(() => s.move("teams")); await run(() => s.write({ team: "Support" }));
  localStorage.setItem("work-os.desk.v1", JSON.stringify({ account: "org:a", step: "teams" }));
  await show(store(), "org:b");
  expect(s.step).toBe("hello"); expect(s.done).toEqual([]); expect(s.draft.team).toBe("");
  expect(localStorage.getItem("work-os.desk.v1")).not.toContain("teams\",\"account\":\"org:b");
});
