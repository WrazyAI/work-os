import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { issuesFor, PERSONAS, POLICY, SETUP_STEPS } from "./journey";

const repo = resolve(process.cwd(), "../..");
const production = ["src/lib/work-os-onboarding.ts", "desktop/work-os-companion/src/Onboarding.tsx"]
  .map((path) => readFileSync(resolve(repo, path), "utf8")).join("\n").replace(/\s+/g, " ");

describe("onboarding studio", () => {
  it.each(Object.entries(POLICY))("quotes the live %s policy text exactly", (_, text) => {
    expect(production).toContain(text);
  });

  it("asks a prepared person for nothing but their agreement", () => {
    const fields = SETUP_STEPS.flatMap((step) => issuesFor(step, PERSONAS.new.form)).map((issue) => issue.field);
    expect(fields).toEqual(["consent"]);
  });

  it("requires a description for a custom line of work", () => {
    const form = { ...PERSONAS.new.form, archetypeId: "custom", customRole: " " };
    expect(issuesFor("work", form).map((issue) => issue.field)).toContain("customRole");
  });

  it("only requires hours when they are set", () => {
    const blank = { ...PERSONAS.new.form, start: "", end: "" };
    expect(issuesFor("week", { ...blank, arrangement: "scheduled" }).map((issue) => issue.field)).toEqual(["hours"]);
    expect(issuesFor("week", { ...blank, arrangement: "flexible" })).toEqual([]);
  });
});
