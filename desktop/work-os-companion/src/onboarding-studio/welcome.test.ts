import { describe, expect, it } from "vitest";
import { bootSurface, type BootInput } from "../bootSurface";
import { welcomeFor, type Launch, type Welcome } from "./welcome";

const open = (input: Partial<BootInput>, launch: Launch = "open", seen: Welcome[] = []) => welcomeFor(bootSurface({
  vault: "ready", signedIn: true, onboardingLoaded: true, onboardingRequired: false, workspace: "employee", role: "employee", syncBypass: false, dayReady: true, dayFailed: false, ...input,
}), launch, seen);

describe("which welcome plays", () => {
  it("follows the page the app opens on, not the role", () => {
    expect(open({})).toBe("employee");
    expect(open({ role: "admin", workspace: "admin" })).toBe("admin");
    expect(open({ role: "admin", workspace: "employee" })).toBe("employee");
    // A saved choice from before someone stopped being an administrator.
    expect(open({ role: "employee", workspace: "admin" })).toBe("employee");
  });

  it("gives an administrator without a personal workday their own", () => {
    expect(open({ role: "admin", workspace: "admin", onboardingRequired: true, adminOtto: { status: "ready", personId: null, active: true } })).toBe("admin");
  });

  it("puts setup first, and doesn't reveal My Day to someone who just built it", () => {
    expect(open({ onboardingRequired: true })).toBe("setup");
    expect(open({}, "open", ["setup"])).toBeNull();
  });

  it("plays each one once, and never over a refresh or a reminder", () => {
    expect(open({ role: "admin", workspace: "admin" }, "open", ["admin"])).toBeNull();
    expect(open({ role: "admin", workspace: "employee" }, "open", ["admin"])).toBe("employee");
    expect(open({ role: "admin", workspace: "admin" }, "refresh")).toBeNull();
    expect(open({}, "link")).toBeNull();
  });

  it("waits for the app to know where it is going", () => {
    expect(open({ vault: "pending" })).toBeNull();
    expect(open({ dayReady: false })).toBeNull();
    expect(open({ signedIn: false })).toBeNull();
  });
});
