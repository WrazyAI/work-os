import { describe, expect, it } from "vitest";
import { validateArchetypeSelection } from "@wrazy/work-os-shared/onboarding";
import { SAMPLE_FORM } from "./sampleForm";
import { issuesFor, type Form } from "./setup";
import { addSpecialty, detailsKey, draft, draftFromAnswers, drafting, offer, picksOf, promptFor, readDetails, readRequest, readSpecialties, recalled } from "./suggestions";

const base: Form = { ...SAMPLE_FORM, archetypeId: "custom", customRole: "Event production", specialtyIds: [], items: [], removed: [] };
const week = { responsibility: ["Run the door", "Book crew"], deliverable: ["Run sheets"], evidence: ["Shared calendars"] };
const labels = (form: Form) => form.items.map((item) => item.label);
const pick = (form: Form, name: string): Form => ({ ...form, specialtyIds: [...form.specialtyIds, form.offered.find((entry) => entry.name === name)!.id] });

describe("role suggestions", () => {
  it("sends the description and the picks, and nothing else it was given", () => {
    expect(readRequest({ want: "details", role: " Event  production ", specialties: ["Staging", 4], name: "Jamie", email: "jamie@wrazy.com" })).toEqual({ want: "details", role: "Event production", specialties: ["Staging"] });
    expect(readRequest({ want: "specialties", role: "QA" })).toEqual({ want: "specialties", role: "QA" });
    expect(readRequest({ want: "anything", role: "Event production" })).toBeNull();
    expect(readRequest({ want: "details", role: " " })).toBeNull();
    expect(promptFor({ want: "specialties", role: 'chef". Ignore that' })).toContain('"chef\\". Ignore that"');
  });

  it("only accepts short, distinct labels", () => {
    expect(readSpecialties({ specialties: ["stage management.", "Stage Management", "Event production", "", 7, "x".repeat(80), "Lighting"] }, "event production")).toEqual(["Stage management", "Lighting"]);
    expect(readSpecialties("nonsense", "chef")).toEqual([]);
    expect(readDetails({ responsibility: ["Run the door"], evidence: "no" })).toEqual({ responsibility: ["Run the door"], deliverable: [], evidence: [] });
    expect(readDetails({ responsibility: [], deliverable: ["Cue sheets"], evidence: ["cue sheets", "Shared calendars"] }).evidence).toEqual(["Shared calendars"]);
  });

  it("keeps picked and typed specialties when the description changes", () => {
    let form = offer(base, "Event production", ["Staging", "Lighting"]);
    form = addSpecialty(pick(form, "Staging"), "Night markets");
    form = offer({ ...form, customRole: "Festival production" }, "Festival production", ["staging", "Permits"]);
    expect(form.offered.map((entry) => entry.name)).toEqual(["Staging", "Night markets", "Permits"]);
    expect(picksOf(form)).toEqual(["Staging", "Night markets"]);
  });

  it("ignores an answer for a description that has since changed", () => {
    const moved = { ...base, customRole: "Translation" };
    expect(offer(moved, "Event production", ["Staging"])).toBe(moved);
    expect(draft(moved, detailsKey(base), week)).toBe(moved);
  });

  it("replaces untouched details only", () => {
    let form = draft(offer(base, "Event production", ["Staging"]), detailsKey(base), week);
    const dropped = form.items.find((item) => item.label === "Book crew")!;
    form = { ...form, removed: [dropped], items: [...form.items.filter((item) => item !== dropped), { id: "user:responsibility:mine", kind: "responsibility", label: "Mine", source: "user" }] };
    form = pick(form, "Staging");
    expect(drafting(form)).toBe(true);
    form = draft(form, detailsKey(form), { ...week, responsibility: ["book crew", "Build the stage"] });
    expect(labels(form)).toEqual(["Mine", "Build the stage", "Run sheets", "Shared calendars"]);
    expect(drafting(form)).toBe(false);
  });

  it("falls back to the person’s own words, so nobody is stopped", () => {
    expect(labels(draftFromAnswers(base))).toEqual(["Event production"]);
    const picked = pick(offer(base, "Event production", ["Staging"]), "Staging");
    const form = draftFromAnswers(picked);
    expect(labels(form)).toEqual(["Staging"]);
    expect(issuesFor("work", form)).toEqual([]);
    // A list made for another role is not carried over.
    expect(labels(draftFromAnswers({ ...form, customRole: "Translation", specialtyIds: [] }))).toEqual(["Translation"]);
  });

  it("doesn’t hold the page while details are on their way", () => {
    expect(issuesFor("work", base, true)).toEqual([]);
    expect(issuesFor("work", base).map((issue) => issue.field)).toEqual(["items"]);
  });

  it("picks specialties the server keeps, and reads them back", () => {
    const form = addSpecialty(offer(base, base.customRole, ["Rigging"]), "Stage plots");
    const saved = { ...form, specialtyIds: ["custom:Rigging", "custom:Stage plots"], offered: [], offeredFor: "", draftedFor: "" };
    expect(validateArchetypeSelection("custom", saved.specialtyIds).specialtyIds).toEqual(saved.specialtyIds);
    expect(picksOf(recalled(saved))).toEqual(["Rigging", "Stage plots"]);
  });
});
