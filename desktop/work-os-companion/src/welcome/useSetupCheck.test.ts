import { describe, expect, it } from "vitest";
import { DEFAULT_DEBUG_SCENARIO, applyOnboardingScenario } from "../scenarios";
import { formFrom, patchFor } from "./useSetupCheck";

const data = applyOnboardingScenario(null, { ...DEFAULT_DEBUG_SCENARIO, enabled: true, onboardingState: "complete" })!;
const before = formFrom(data);
const change = (next: Partial<typeof before>) => patchFor(before, { ...before, ...next }, data);

describe("what checking your setup saves", () => {
  it("sends nothing when nothing changed", () => expect(change({})).toBeNull());
  it("sends a name by itself", () => expect(change({ name: " Sam Rivera " })).toEqual({ displayName: "Sam Rivera" }));
  it("sends only the part that changed, against the record it was read from", () => {
    const patch = change({ days: [1, 2, 3] })!;
    expect(Object.keys(patch).sort()).toEqual(["clientMutationKey", "revision", "schedule"]);
    expect(patch.revision).toBe(data.draft.revision);
    expect(patch.schedule).toMatchObject({ arrangement: "scheduled", daysOfWeek: [1, 2, 3], shiftStart: before.start, shiftEnd: before.end, breaks: data.profile.schedule.breaks });
  });
  it("clears hours for a flexible week", () => expect(change({ arrangement: "flexible" })!.schedule).toMatchObject({ arrangement: "flexible", shiftStart: null, shiftEnd: null, breaks: [] }));
  it("tidies the list of apps to leave out", () => expect(change({ exclusions: "Banking,  Banking\nHealth, " })!.privacy).toEqual({ sensitiveAppExclusions: ["Banking", "Health"] }));
  it("never sends an agreement", () => {
    const patch = change({ name: "Sam", archetypeId: "custom", customRole: "Archivist", timezone: "Africa/Accra", notifications: !before.notifications, voice: !before.voice, consent: false })!;
    expect(JSON.stringify(patch)).not.toMatch(/consent|submitted|policy/i);
    expect(patch.workPreferences).toMatchObject({ archetypeId: "custom", customRoleTitle: "Archivist" });
  });
});
