import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { issuesFor, PERSONAS, POLICY, SETUP_STEPS } from "./journey";

const repo = resolve(process.cwd(), "../..");
const server = readFileSync(resolve(repo, "src/lib/work-os-onboarding.ts"), "utf8").replace(/\s+/g, " ");
/** What people agree to that only the app says. Changing it changes what was agreed. */
const agreed = {
  payroll: "These sampled screenshots and activity recaps may also be used to prepare payroll hours for administrator review.",
  consent: "I accept Work OS tracking and the sampled screenshot-analysis policy above, including encrypted 30-day raw retention, sensitive-capture deletion, and the fact screenshots do not prove productivity or task completion.",
};

describe("onboarding studio", () => {
  it.each(Object.entries(POLICY))("quotes the live %s policy text exactly", (name, text) => {
    if (name in agreed) expect(text).toBe(agreed[name as keyof typeof agreed]);
    else expect(server).toContain(text);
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
