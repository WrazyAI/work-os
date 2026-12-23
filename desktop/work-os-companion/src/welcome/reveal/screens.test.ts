import { describe, expect, it } from "vitest";
import { ARCHETYPES, PERSONAS } from "../../onboarding-studio/journey";
import { changed, summary } from "./screens";

const { form } = PERSONAS.new, engineering = ARCHETYPES.find((entry) => entry.id === "engineering")!;

describe("checking a finished setup", () => {
  it("names the specialties, whether they came from the catalogue or a described role", () => {
    expect(summary(form, engineering).work).toEqual(["Work", engineering.name, "Frontend"]);
    const own = { ...form, archetypeId: "custom", customRole: "Event production", offered: [{ id: "custom:rigging", name: "Rigging", source: "user" as const }], specialtyIds: ["custom:rigging"] };
    expect(summary(own, ARCHETYPES.find((entry) => entry.id === "custom")!).work.slice(1)).toEqual(["Event production", "Rigging"]);
  });

  it("marks only what differs, and forgets a change that was undone", () => {
    expect(changed(form, { ...form })).toEqual({ parts: [], hours: false });
    expect(changed(form, { ...form, name: "Ama" })).toEqual({ parts: ["you"], hours: false });
    expect(changed(form, { ...form, days: [1, 2, 3] }).hours).toBe(true);
  });

  it("does not send a notification setting to an administrator", () => {
    expect(changed(form, { ...form, voice: !form.voice })).toEqual({ parts: ["week"], hours: false });
  });
});
