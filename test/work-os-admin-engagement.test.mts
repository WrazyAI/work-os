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

test("presence visible time stops at the last heartbeat for a crashed session", async () => {
  const { presenceVisibleEnd } = await import("../src/lib/work-os-admin-engagement");
  const seen = "2026-12-04T10:00:00.000Z";
  const now = Date.parse("2026-12-04T12:00:00.000Z");
  assert.equal(
    presenceVisibleEnd({ openedAt: "2026-12-04T09:00:00.000Z", lastSeenAt: seen, closedAt: null, closeReason: null }, now),
    Date.parse("2026-12-04T10:02:00.000Z"),
    "an open stale row is capped at the heartbeat grace",
  );
  assert.equal(
    presenceVisibleEnd({ openedAt: "2026-12-04T09:00:00.000Z", lastSeenAt: seen, closedAt: "2026-12-04T12:00:00.000Z", closeReason: "stale" }, now),
    Date.parse("2026-12-04T10:02:00.000Z"),
    "a stale close does not count the hidden gap",
  );
  assert.equal(
    presenceVisibleEnd({ openedAt: "2026-12-04T09:00:00.000Z", lastSeenAt: seen, closedAt: "2026-12-04T10:30:00.000Z", closeReason: "user_hidden" }, now),
    Date.parse("2026-12-04T10:30:00.000Z"),
    "a normal close keeps its actual end",
  );
});

test("AI-to-AI provenance moves keep the latest AI category, not mixed", () => {
  assert.equal(planOriginCategory("suggested", "ai_draft"), "ai_draft");
  assert.equal(planOriginCategory("suggested", "accepted_suggestion"), "ai_accepted");
  assert.equal(planOriginCategory("accepted_suggestion", "ai_draft"), "ai_draft");
});
