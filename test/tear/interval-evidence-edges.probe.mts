/** Property: bounded activity-interval evidence sampling keeps both edges.
 *
 * The sampler is documented to keep the first and last usable frame, app
 * transitions, and an even spread. When more app transitions exist than the
 * frame budget, the last frame must still be one of the selected frames. */
import assert from "node:assert/strict";
import { gen, property } from "@anomaly/tear/pbt";
import { propTest } from "@anomaly/tear/pbt/node";
import { selectIntervalEvidence } from "../../src/lib/work-os-activity-intervals";
import type { ScreenshotWindowCandidate } from "../../src/lib/work-os-screenshots";

function candidate(index: number): ScreenshotWindowCandidate {
  return {
    summaryId: `summary-${index}`,
    evidenceEventId: `event-${index}`,
    externalId: `frame-${index}`,
    capturedAt: new Date(Date.parse("2026-09-28T15:00:00.000Z") + index * 60_000).toISOString(),
    summary: `Observation ${index}.`,
    // Every frame is a transition, so priorities alone exceed the budget.
    visibleApp: `App ${index}`,
    workContext: null,
    possibleTaskReference: null,
    confidence: 0.8,
    retained: true,
  };
}

propTest(
  "bounded evidence sampling keeps the first and last frame",
  property(
    gen.int({ min: 2, max: 12 }),
    gen.int({ min: 1, max: 16 }),
    (maxFrames, extra) => {
      const count = maxFrames + extra;
      const candidates = Array.from({ length: count }, (_, index) => candidate(index));
      const { selected } = selectIntervalEvidence(candidates, { maxFrames, maxRawFrames: 0 });

      assert.ok(selected.length <= maxFrames, `selected ${selected.length} frames for a ${maxFrames} budget`);
      assert.equal(selected[0]?.candidate.externalId, "frame-0", "the first frame is not selected");
      assert.equal(
        selected.at(-1)?.candidate.externalId,
        `frame-${count - 1}`,
        `the last frame is not selected (${selected.map((entry) => entry.candidate.externalId).join(", ")})`,
      );
    },
  ).example([2, 1]).example([12, 1]),
);
