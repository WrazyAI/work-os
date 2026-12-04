import assert from "node:assert/strict";
import { test } from "node:test";
import { planOriginCategory } from "../src/lib/work-os-admin-engagement";

test("the morning plan keeps a self-authored goal distinct from AI", () => {
  assert.equal(planOriginCategory("employee", "employee"), "employee");
  assert.equal(planOriginCategory(null, "employee"), "employee");
  assert.equal(planOriginCategory("ai_draft", "ai_draft"), "ai_draft");
  assert.equal(planOriginCategory(null, "ai_draft"), "ai_draft");
  assert.equal(planOriginCategory("accepted_suggestion", "accepted_suggestion"), "ai_accepted");
  assert.equal(planOriginCategory("suggested", "suggested"), "ai_inferred");
});

test("an AI-origin goal edited by the employee is mixed, not erased", () => {
  assert.equal(planOriginCategory("ai_draft", "employee"), "mixed");
  assert.equal(planOriginCategory("suggested", "employee"), "mixed");
  assert.equal(planOriginCategory("accepted_suggestion", "employee"), "mixed");
  assert.equal(planOriginCategory("employee", "ai_draft"), "mixed");
});

test("a day with no goal is not misreported as AI-generated", () => {
  assert.equal(planOriginCategory(null, null), "none");
  assert.equal(planOriginCategory(undefined, undefined), "none");
  assert.equal(planOriginCategory(null, "unexpected"), "legacy_unknown");
});
