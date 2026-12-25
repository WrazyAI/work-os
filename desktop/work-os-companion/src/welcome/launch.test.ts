import { describe, expect, it } from "vitest";
import { bootSurface, type BootInput } from "../bootSurface";
import { decideWelcome, knewTheOldOne, newToAdministration, note, noted, readLaunch, settled, welcomeFor } from "./launch";

const BEFORE = "2026-10-02T09:00:00.000Z", AFTER = "2026-12-22T09:00:00.000Z";
const shelf = (): Storage => { const kept = new Map<string, string>(); return { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) } as Storage; };
const landed = { vault: "ready", signedIn: true, onboardingLoaded: true, onboardingRequired: false, syncBypass: false, dayReady: true, dayFailed: false } as const;
type Case = Parameters<typeof decideWelcome>[0];
const at = (change: Partial<Case> = {}) => decideWelcome({ surface: "workspace", launch: "open", home: true, available: true, noted: () => false, account: { guides: { day: BEFORE }, autoOpen: true }, submittedAt: BEFORE, lastVersion: "0.5.72", ...change });

describe("which welcome plays", () => {
  it("follows the page Work OS opens on, not the role", () => {
    const opens = (workspace: "admin" | "employee", role: "admin" | "employee", rest: Partial<BootInput> = {}) => welcomeFor(bootSurface({ ...landed, workspace, role, ...rest }), "open");
    expect(opens("admin", "admin")).toBe("admin");
    expect(opens("employee", "admin")).toBe("employee");
    expect(opens("employee", "employee")).toBe("employee");
    // A saved Administration page means nothing to someone who isn't an administrator.
    expect(opens("admin", "employee")).toBe("employee");
    // An administrator without a personal workday still gets their own.
    expect(opens("admin", "admin", { onboardingRequired: true, adminOtto: { status: "ready", personId: null, active: true } })).toBe("admin");
  });
  it("plays for someone who knew the old look, once", () => {
    expect(at()).toBe("employee");
    expect(at({ surface: "admin", submittedAt: null })).toBe("admin");
    expect(at({ account: { guides: { day: BEFORE, welcome_day: AFTER }, autoOpen: true } })).toBe("none");
    // Each workspace has its own.
    expect(at({ surface: "admin", account: { guides: { day: BEFORE, welcome_day: AFTER }, autoOpen: true } })).toBe("admin");
  });
  it("leaves a refresh, a reminder and an open record alone", () => {
    expect(at({ launch: "refresh" })).toBe("none");
    expect(at({ home: false })).toBe("none");
    expect(at({ available: false })).toBe("none");
  });
  it("never follows setup or sign-in in the same run", () => {
    for (const surface of ["onboarding", "connect", "vault_failed"] as const) expect(at({ surface })).toBe("none");
  });
  it("waits for the page and the account, and not for someone with a note", () => {
    expect(at({ surface: "data_loading" })).toBe("wait");
    expect(at({ account: null })).toBe("wait");
    expect(at({ account: null, noted: () => true })).toBe("none");
  });
});

describe("setting up Administration", () => {
  const fresh = { guides: {}, autoOpen: true };
  const first = (change: Partial<Case> = {}) => at({ surface: "admin", account: fresh, submittedAt: null, lastVersion: null, canSetUp: true, ...change });
  it("is for an account that has never had an Administration page open", () => {
    expect(first()).toBe("setup");
    expect(first({ account: { guides: { admin_people: AFTER }, autoOpen: true } })).toBe("none");
    expect(first({ account: { guides: { welcome_overview: AFTER }, autoOpen: true } })).toBe("none");
    expect(first({ noted: () => true })).toBe("none");
  });
  it("is never shown over My Day, or in place of the redesign for someone who knew the old look", () => {
    expect(first({ surface: "workspace" })).not.toBe("setup");
    expect(first({ submittedAt: BEFORE })).toBe("admin");
    expect(newToAdministration({ guides: {}, autoOpen: true }, BEFORE, null)).toBe(false);
  });
  it("needs no title bar, waits for the account, and stays out of scenarios", () => {
    expect(first({ available: false })).toBe("setup");
    expect(first({ account: null })).toBe("wait");
    expect(first({ canSetUp: false })).toBe("none");
  });
  it("goes back to someone who left it halfway, and to nobody else on a refresh", () => {
    expect(first({ launch: "refresh" })).toBe("none");
    expect(first({ launch: "refresh", halfway: true })).toBe("setup");
  });
});

describe("who knew the old look", () => {
  const knew = (change: Partial<Parameters<typeof knewTheOldOne>[0]>) => knewTheOldOne({ submittedAt: null, guides: {}, lastVersion: null, ...change });
  it("goes by when the account was used and what this computer ran", () => {
    expect(knew({ submittedAt: BEFORE })).toBe(true);
    expect(knew({ guides: { admin_people: BEFORE } })).toBe(true);
    expect(knew({ lastVersion: "0.5.72" })).toBe(true);
    expect(knew({ lastVersion: "0.4.90" })).toBe(true);
    expect(knew({ lastVersion: "0.5.73" })).toBe(false);
    expect(knew({ lastVersion: "0.6.1" })).toBe(false);
    expect(knew({ submittedAt: AFTER, guides: { day: AFTER } })).toBe(false);
    expect(knew({ lastVersion: "nightly" })).toBe(false);
  });
  it("only settles what can't change", () => {
    const guides = {};
    expect(settled("employee", { guides, autoOpen: true }, AFTER, null)).toBe(true);
    expect(settled("admin", { guides, autoOpen: true }, null, null)).toBe(false);
    expect(settled("admin", { guides: { welcome_overview: AFTER }, autoOpen: true }, null, null)).toBe(true);
    expect(settled("employee", { guides, autoOpen: true }, BEFORE, null)).toBe(false);
  });
});

describe("this computer's notes", () => {
  it("are kept per account and per welcome", () => {
    const kept = shelf(); note(kept, "org:one", "admin"); note(kept, "org:one", "admin");
    expect([noted(kept, "org:one", "admin"), noted(kept, "org:one", "employee"), noted(kept, "org:two", "admin")]).toEqual([true, false, false]);
    expect(JSON.parse(kept.getItem("work-os.welcome.seen.v1")!)).toHaveLength(1);
  });
  it("survive a damaged or missing store", () => {
    const kept = shelf(); kept.setItem("work-os.welcome.seen.v1", "{oops");
    expect(noted(kept, "a", "admin")).toBe(false); note(kept, "a", "admin"); expect(noted(kept, "a", "admin")).toBe(true);
    expect(noted(null, "a", "admin")).toBe(false);
  });
  it("tell a refresh from an opening", () => {
    const run = shelf(); expect(readLaunch(run)).toBe("open"); expect(readLaunch(run)).toBe("refresh"); expect(readLaunch(null)).toBe("refresh");
  });
});
