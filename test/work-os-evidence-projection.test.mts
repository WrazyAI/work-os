import assert from "node:assert/strict";
import test from "node:test";
import { projectEvidenceEvent } from "../src/lib/work-os-evidence-log";

const metadata = { event: "pull_request", action: "opened", repository: "example/portal", actor: "someone-else", contactEmail: "private@example.test" };

test("evidence keeps the time and kind of a GitHub event and nothing else from its metadata", () => {
  const row = projectEvidenceEvent({ id: "1", source: "github", title: "T", event: { occurred_at: "2026-12-21T10:00:00Z", correction_status: "original", metadata } });
  assert.deepEqual(row, { id: "1", source: "github", title: "T", event: { occurred_at: "2026-12-21T10:00:00Z", correction_status: "original", metadata: { event: "pull_request", action: "opened", repository: "example/portal" } } });
});

test("other sources never send event metadata to a reader", () => {
  const row = projectEvidenceEvent({ id: "2", source: "ghl", event: [{ occurred_at: null, metadata }] });
  assert.deepEqual(row.event, [{ occurred_at: null }]);
  assert.doesNotMatch(JSON.stringify(row), /private@example|someone-else/);
});

test("evidence without a linked event is unchanged", () => {
  assert.deepEqual(projectEvidenceEvent({ id: "3", source: "loom", event: null }), { id: "3", source: "loom", event: null });
});
