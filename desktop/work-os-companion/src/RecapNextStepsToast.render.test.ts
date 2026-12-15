import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RecapNextStepsToast } from "./RecapNextStepsToast";
import type { RecapNextStepsMoment } from "./RecapNextStepsCard";

const moment = (overrides: Partial<RecapNextStepsMoment> = {}): RecapNextStepsMoment => ({
  intervalId: "interval-1",
  label: "9–10 AM",
  status: "ready",
  items: [{
    proposalId: "p-1",
    operation: "create_task",
    status: "pending",
    title: "Follow up on the rollout",
    rationale: "The evidence shows a concrete next deliverable.",
    taskId: null,
    editable: true,
  }],
  states: {},
  failures: {},
  ...overrides,
});

describe("RecapNextStepsToast", () => {
  it("renders the suggestions as a dismissible card once generated", () => {
    const markup = renderToStaticMarkup(createElement(RecapNextStepsToast, {
      nextSteps: {
        moment: moment(),
        onDecide: () => undefined,
        onDismiss: () => undefined,
      },
    }));
    expect(markup).toContain("chat-activity-next-steps-toast");
    expect(markup).toContain("Next steps");
    expect(markup).toContain("From your 9–10 AM recap");
    expect(markup).toContain("Follow up on the rollout");
    expect(markup).toContain("Add task");
    expect(markup).toContain("Skip");
    expect(markup).toContain('aria-label="Dismiss next steps"');
  });

  it("stays out of the window while generation runs or nothing is actionable", () => {
    for (const status of ["drafting", "empty"] as const) {
      const markup = renderToStaticMarkup(createElement(RecapNextStepsToast, {
        nextSteps: { moment: moment({ status, items: [] }), onDecide: () => undefined, onDismiss: () => undefined },
      }));
      expect(markup).toBe("");
    }
  });

  it("keeps a failed pass retryable", () => {
    const markup = renderToStaticMarkup(createElement(RecapNextStepsToast, {
      nextSteps: {
        moment: moment({ status: "failed", items: [], error: "The model timed out." }),
        onDecide: () => undefined,
        onRetry: () => undefined,
        onDismiss: () => undefined,
      },
    }));
    expect(markup).toContain("chat-activity-next-steps-toast");
    expect(markup).toContain("The model timed out.");
    expect(markup).toContain("Retry");
    expect(markup).toContain('aria-label="Dismiss next steps"');
  });
});
