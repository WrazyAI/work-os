import { describe, expect, it } from "vitest";
import { recapNextStepsMoment, waitForRecapNextSteps } from "./recapNextSteps";
import { recapDecisionPillPhase } from "./RecapSaveFeedback";
import type { RecapNextStepsView } from "./types";

const item = {
  proposalId: "p-1",
  operation: "create_task" as const,
  status: "pending",
  title: "Follow up on the rollout",
  rationale: "The evidence shows a concrete next deliverable.",
  taskId: null,
  editable: true,
};

describe("recapDecisionPillPhase", () => {
  it("walks from saving to saved, suggesting, ready, and then clears", () => {
    expect(recapDecisionPillPhase({ saving: true, saved: false, savedHoldElapsed: false })).toBe("saving");
    expect(recapDecisionPillPhase({ saving: false, saved: true, savedHoldElapsed: false })).toBe("saved");
    expect(recapDecisionPillPhase({ saving: false, saved: true, savedHoldElapsed: false, nextStepsStatus: "drafting" })).toBe("saved");
    expect(recapDecisionPillPhase({ saving: false, saved: true, savedHoldElapsed: true, nextStepsStatus: "drafting" })).toBe("suggesting");
    expect(recapDecisionPillPhase({ saving: false, saved: true, savedHoldElapsed: true, nextStepsStatus: "ready" })).toBe("ready");
    expect(recapDecisionPillPhase({ saving: false, saved: true, savedHoldElapsed: true, nextStepsStatus: "empty" })).toBe("empty");
    expect(recapDecisionPillPhase({ saving: false, saved: true, savedHoldElapsed: true, nextStepsStatus: "failed" })).toBe("failed");
    expect(recapDecisionPillPhase({ saving: false, saved: true, savedHoldElapsed: true, nextStepsStatus: "done" })).toBeNull();
    expect(recapDecisionPillPhase({ saving: false, saved: false, savedHoldElapsed: true, nextStepsStatus: "ready" })).toBeNull();
  });
});

describe("recapNextStepsMoment", () => {
  it("maps pending generation to the drafting state", () => {
    expect(recapNextStepsMoment("i-1", "9–10 AM", { status: "pending", label: null, items: [] })).toMatchObject({
      intervalId: "i-1", label: "9–10 AM", status: "drafting", items: [],
    });
    expect(recapNextStepsMoment("i-1", "9–10 AM", { status: "generating", label: null, items: [] }).status).toBe("drafting");
  });

  it("returns actionable items with their current decision state", () => {
    const moment = recapNextStepsMoment("i-1", "9–10 AM", {
      status: "ready",
      label: "8–9 AM",
      items: [
        item,
        { ...item, proposalId: "p-2", status: "applied" },
        { ...item, proposalId: "p-3", status: "rejected" },
        { ...item, proposalId: "p-4", status: "stale" },
      ],
    });
    expect(moment).toMatchObject({ label: "8–9 AM", status: "ready" });
    expect(moment.items).toHaveLength(4);
    expect(moment.states).toEqual({ "p-1": "pending", "p-2": "applied", "p-3": "skipped", "p-4": "failed" });
  });

  it("settles empty and failed passes truthfully", () => {
    expect(recapNextStepsMoment("i-1", null, { status: "skipped", label: null, items: [] }).status).toBe("empty");
    expect(recapNextStepsMoment("i-1", null, { status: "none", label: null, items: [] }).status).toBe("empty");
    expect(recapNextStepsMoment("i-1", null, { status: "ready", label: null, items: [] }).status).toBe("empty");
    const failed = recapNextStepsMoment("i-1", null, { status: "failed", label: null, items: [] });
    expect(failed.status).toBe("failed");
    expect(failed.error).toContain("could not be drafted");
  });
});

describe("waitForRecapNextSteps", () => {
  it("polls while generation is pending and returns the ready suggestions", async () => {
    const views: RecapNextStepsView[] = [
      { status: "pending", label: null, items: [] },
      { status: "generating", label: null, items: [] },
      { status: "ready", label: "9–10 AM", items: [item] },
    ];
    const delays: number[] = [];
    const moment = await waitForRecapNextSteps("i-1", "9–10 AM", {
      wait: async (ms) => { delays.push(ms); },
      fetchView: async () => views.shift() as RecapNextStepsView,
    });
    expect(delays).toEqual([900, 1_500, 1_500]);
    expect(moment).toMatchObject({ status: "ready", intervalId: "i-1", label: "9–10 AM" });
    expect(moment?.items[0]?.title).toBe("Follow up on the rollout");
  });

  it("stops without writing when a newer approval or scope replaced the poll", async () => {
    let current = true;
    let calls = 0;
    const moment = await waitForRecapNextSteps("i-1", null, {
      isCurrent: () => current,
      wait: async () => { current = false; },
      fetchView: async () => { calls += 1; return { status: "ready", label: null, items: [item] }; },
    });
    expect(moment).toBeNull();
    expect(calls).toBe(0);
    // A scope change while the read is in flight also discards its result.
    let currentDuringFetch = true;
    let callsDuringFetch = 0;
    const raced = await waitForRecapNextSteps("i-1", null, {
      isCurrent: () => currentDuringFetch,
      wait: async () => undefined,
      fetchView: async () => {
        callsDuringFetch += 1;
        currentDuringFetch = false;
        return { status: "ready", label: null, items: [item] };
      },
    });
    expect(raced).toBeNull();
    expect(callsDuringFetch).toBe(1);
  });

  it("treats a skipped pass as empty and a timeout as an observation failure", async () => {
    const skipped = await waitForRecapNextSteps("i-1", null, {
      wait: async () => undefined,
      fetchView: async () => ({ status: "skipped", label: null, items: [] }),
    });
    expect(skipped?.status).toBe("empty");
    const timedOut = await waitForRecapNextSteps("i-1", null, {
      attempts: 2,
      wait: async () => undefined,
      fetchView: async () => ({ status: "pending", label: null, items: [] }),
    });
    expect(timedOut?.status).toBe("failed");
    expect(timedOut?.error).toContain("still generating");
  });
});
