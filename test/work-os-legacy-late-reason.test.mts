import assert from "node:assert/strict";
import test from "node:test";
import { legacyLateStartReasonEligible } from "../src/lib/work-os-workday";

const session = (overrides: Record<string, unknown> = {}) => ({
  clocked_in_at: "2026-09-15T09:35:00.000Z",
  scheduled_starts_at: "2026-09-15T09:00:00.000Z",
  late_reason: null as string | null,
  ...overrides,
});

test("legacy late-start reasons replay only onto a 30+ minute late session", () => {
  assert.equal(legacyLateStartReasonEligible(session()), true);
  assert.equal(legacyLateStartReasonEligible(session({ clocked_in_at: "2026-09-15T09:30:00.000Z" })), true);
  assert.equal(legacyLateStartReasonEligible(session({ clocked_in_at: "2026-09-15T09:29:59.000Z" })), false);
  assert.equal(legacyLateStartReasonEligible(session({ scheduled_starts_at: null })), false);
  assert.equal(legacyLateStartReasonEligible(session({ clocked_in_at: null })), false);
});

test("legacy late-start reasons never overwrite a recorded reason", () => {
  assert.equal(legacyLateStartReasonEligible(session({ late_reason: "Doctor appointment" })), false);
  assert.equal(legacyLateStartReasonEligible(session({ late_reason: "   " })), true);
});
