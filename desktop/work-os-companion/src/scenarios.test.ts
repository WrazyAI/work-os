import { describe, expect, it } from "vitest";
import { DEBUG_PRESET_GROUPS, DEBUG_PRESETS, DEFAULT_DEBUG_SCENARIO, activePresetId, hasOverrides, playsScene, presetScenarioMatches } from "./scenarios";

function loaded(presetId: string) {
  const preset = DEBUG_PRESETS.find((entry) => entry.id === presetId);
  if (!preset) throw new Error(`Unknown preset ${presetId}`);
  return { ...DEFAULT_DEBUG_SCENARIO, ...preset.scenario };
}

describe("active preset marker", () => {
  it("marks the preset a scenario was loaded from", () => {
    for (const preset of DEBUG_PRESETS) {
      expect(activePresetId(loaded(preset.id))).toBe(preset.id);
    }
  });

  it("marks nothing while scenarios are off", () => {
    expect(activePresetId(DEFAULT_DEBUG_SCENARIO)).toBeNull();
    expect(activePresetId({ ...loaded("offline_playground"), enabled: false })).toBeNull();
  });

  it("drops the marker once any override is touched", () => {
    const scenario = loaded("eod");
    expect(activePresetId(scenario)).toBe("eod");
    expect(activePresetId({ ...scenario, queuedUpdates: 2 })).toBeNull();
    expect(activePresetId({ ...scenario, niftyFailure: true })).toBeNull();
    expect(activePresetId({ ...scenario, liveWrites: true })).toBeNull();
    expect(activePresetId({ ...scenario, companionForce: "quiet" })).toBeNull();
  });

  it("stays on a preset that is played again", () => {
    expect(activePresetId({ ...loaded("signin_expired"), run: 4 })).toBe("signin_expired");
  });

  it("offers to play again only what plays a scene", () => {
    const replayed = DEBUG_PRESETS.filter(playsScene).map((preset) => preset.id);
    expect(replayed).toEqual(expect.arrayContaining(["first_launch", "signin_expired", "setup_conflict", "welcome_admin"]));
    expect(replayed).not.toContain("eod");
  });

  it("knows when choices are kept but not applied", () => {
    expect(hasOverrides(DEFAULT_DEBUG_SCENARIO)).toBe(false);
    expect(hasOverrides({ ...DEFAULT_DEBUG_SCENARIO, enabled: true, run: 3 })).toBe(false);
    expect(hasOverrides({ ...DEFAULT_DEBUG_SCENARIO, emptyTasks: true })).toBe(true);
  });

  it("ignores the order of the missing-detail keys", () => {
    const scenario = loaded("first_launch");
    expect(activePresetId({ ...scenario, missingDetails: [...scenario.missingDetails].reverse() })).toBe("first_launch");
  });

  it("keeps a hand-built scenario unmarked", () => {
    expect(activePresetId({ ...DEFAULT_DEBUG_SCENARIO, enabled: true })).toBeNull();
    expect(activePresetId({ ...DEFAULT_DEBUG_SCENARIO, enabled: true, syncBypass: true })).toBeNull();
  });

  it("matches a preset's own scenario through the shared helper", () => {
    expect(presetScenarioMatches(DEBUG_PRESETS[0], loaded(DEBUG_PRESETS[0].id))).toBe(true);
    expect(presetScenarioMatches(DEBUG_PRESETS[0], loaded(DEBUG_PRESETS[1].id))).toBe(false);
  });

  it("groups every preset into the gallery order", () => {
    const groups = new Set(DEBUG_PRESETS.map((preset) => preset.group));
    expect([...groups].sort()).toEqual([...DEBUG_PRESET_GROUPS].sort());
    for (const group of DEBUG_PRESET_GROUPS) {
      expect(DEBUG_PRESETS.filter((preset) => preset.group === group).length, `${group} has no presets`).toBeGreaterThan(0);
    }
  });
});
