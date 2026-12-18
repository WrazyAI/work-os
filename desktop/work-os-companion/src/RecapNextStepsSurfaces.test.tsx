// @vitest-environment happy-dom
import { act, type ReactNode } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, describe, expect, it, vi } from "vitest";
import { ProgressComposer } from "./app/views/ProgressComposer";
import { ActivityIntervalList } from "./ActivityIntervalList";
import { workOsKeys } from "./queryClient";
import type { RecapNextStepsMoment } from "./RecapNextStepsCard";
import type { ActivityInterval, RecapNextStepItem } from "./types";

const item: RecapNextStepItem = {
  proposalId: "proposal-1",
  operation: "create_task",
  status: "pending",
  title: "Follow up on the rollout",
  rationale: "The evidence shows a concrete next deliverable.",
  taskId: null,
  editable: true,
};

const recap = (): ActivityInterval => ({
  id: "recap-older",
  windowStart: "2026-12-02T14:17:00.000Z",
  windowEnd: "2026-12-02T15:17:00.000Z",
  label: "9–10 AM",
  promptKind: "hourly_fallback",
  generationStatus: "ready",
  reviewStatus: "inferred",
  headline: "Worked through the queue",
  detail: "Worked through the queue and verified the result.",
  employeeFeedback: null,
  failureReason: null,
  generatedAt: "2026-12-02T15:18:00.000Z",
  reviewedAt: null,
  evidenceExpired: false,
  evidenceCount: 0,
  evidence: [],
  reviewVersion: 1,
});

const moment = (status: RecapNextStepsMoment["status"], overrides: Partial<RecapNextStepsMoment> = {}): RecapNextStepsMoment => ({
  intervalId: "recap-older",
  label: "9–10 AM",
  status,
  items: status === "ready" || status === "done" ? [item] : [],
  states: {},
  failures: {},
  ...overrides,
});

const seededClient = () => {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  const page = {
    pages: [{ date: "2026-12-02", intervals: [recap()], nextCursor: null, total: 1 }],
    pageParams: [null],
  };
  client.setQueryData(workOsKeys.activityIntervals("2026-12-02"), page);
  client.setQueryData([...workOsKeys.activityIntervals("2026-12-02"), "inferred"], page);
  return client;
};

const composerProps = {
  input: "",
  open: true,
  panel: "goal" as const,
  pending: "",
  receipt: null,
  history: [],
  busy: false,
  required: false,
  goal: "",
  goalProvenance: null,
  goalSuggestion: null,
  saveState: "saved" as const,
  activityDate: "2026-12-02",
  activityTimezone: "UTC",
  onInput: () => undefined,
  onOpen: () => undefined,
  onOpenGoal: () => undefined,
  onClose: () => undefined,
  onSubmit: () => undefined,
  onClassify: () => undefined,
  onApplyGoal: () => undefined,
};

let mounted: { root: Root; host: HTMLElement; client: QueryClient } | null = null;

afterEach(async () => {
  if (mounted) {
    const { root, host, client } = mounted;
    mounted = null;
    await act(async () => root.unmount());
    client.clear();
    host.remove();
  }
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

async function mount(node: ReactNode, client = seededClient()) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.body.appendChild(document.createElement("div"));
  const root = createRoot(host);
  mounted = { root, host, client };
  await act(async () => {
    root.render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
  });
  return host;
}

describe("recap next-steps feedback in the recap windows", () => {
  it("routes the in-app Recaps toast's row decision and dismissal to its owner", async () => {
    const turnId = "next-steps-recap-older";
    const onDecideNextStep = vi.fn();
    const onDismissRecapNextSteps = vi.fn();
    const host = await mount(
      <ProgressComposer
        {...composerProps}
        history={[{
          id: turnId,
          role: "assistant",
          text: "Recap confirmed — while it's fresh, here's what could come next:",
          createdAt: "2026-12-02T15:20:00.000Z",
          nextSteps: moment("ready"),
        }]}
        recapNextStepsEntryId={turnId}
        onDecideNextStep={onDecideNextStep}
        onDismissRecapNextSteps={onDismissRecapNextSteps}
      />,
    );
    const toast = host.querySelector(".chat-activity-next-steps-toast");
    expect(toast?.textContent).toContain("Follow up on the rollout");
    await act(async () => {
      [...toast!.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.includes("Add task"))!.click();
    });
    expect(onDecideNextStep).toHaveBeenCalledWith(turnId, expect.objectContaining({ proposalId: "proposal-1" }), "accept", undefined);
    await act(async () => {
      toast!.querySelector<HTMLButtonElement>('button[aria-label="Dismiss next steps"]')!.click();
    });
    expect(onDismissRecapNextSteps).toHaveBeenCalled();
  });

  it("routes a failed generation's Retry to the owner instead of a no-op", async () => {
    const turnId = "next-steps-recap-older";
    const onRetryRecapNextSteps = vi.fn();
    const host = await mount(
      <ProgressComposer
        {...composerProps}
        history={[{
          id: turnId,
          role: "assistant",
          text: "Recap confirmed — while it's fresh, here's what could come next:",
          createdAt: "2026-12-02T15:20:00.000Z",
          nextSteps: moment("failed", { error: "The model timed out." }),
        }]}
        recapNextStepsEntryId={turnId}
        onRetryRecapNextSteps={onRetryRecapNextSteps}
        onDismissRecapNextSteps={() => undefined}
      />,
    );
    const toast = host.querySelector(".chat-activity-next-steps-toast");
    expect(toast?.textContent).toContain("The model timed out.");
    const retry = [...toast!.querySelectorAll<HTMLButtonElement>("button")].find((button) => button.textContent?.includes("Retry"));
    await act(async () => retry!.click());
    expect(onRetryRecapNextSteps).toHaveBeenCalledWith("recap-older", "9–10 AM");
  });

  it("cancels inline editing with Escape without closing its recap window", async () => {
    const onClose = vi.fn();
    const host = await mount(
      <ProgressComposer
        {...composerProps}
        history={[{
          id: "next-steps-edit",
          role: "assistant",
          text: "Recap confirmed — while it's fresh, here's what could come next:",
          createdAt: "2026-12-02T15:20:00.000Z",
          nextSteps: moment("ready"),
        }]}
        recapNextStepsEntryId="next-steps-edit"
        onDecideNextStep={() => undefined}
        onDismissRecapNextSteps={() => undefined}
        onClose={onClose}
      />,
    );
    await act(async () => {
      [...host.querySelectorAll<HTMLButtonElement>(".chat-next-steps-actions button")]
        .find((button) => button.textContent?.includes("Edit"))!.click();
    });
    const input = host.querySelector<HTMLInputElement>(".chat-next-steps-copy input");
    expect(input).not.toBeNull();
    await act(async () => {
      input!.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    });
    expect(host.querySelector(".chat-next-steps-copy input")).toBeNull();
    expect(onClose).not.toHaveBeenCalled();
  });

  it("keeps retry progress visible after the save receipt has expired", async () => {
    vi.useFakeTimers();
    const onDecide = vi.fn(async () => ({
      saved: true as const,
      interval: { ...recap(), reviewStatus: "confirmed" as const, reviewVersion: 2, reviewSource: "employee" as const },
    }));
    const client = seededClient();
    const host = await mount(
      <ActivityIntervalList
        date="2026-12-02"
        enabled
        timezone="UTC"
        onDecide={onDecide}
        decidingId={null}
        filter={{ unapprovedOnly: true, toggle: () => undefined }}
        nextSteps={null}
      />,
      client,
    );
    await act(async () => {
      host.querySelector<HTMLButtonElement>('button[aria-label="Looks right"]')!.click();
      await Promise.resolve();
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(host.querySelector(".chat-activity-save-feedback")?.textContent).toBe("Recap saved");
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(host.querySelector(".chat-activity-save-feedback")?.textContent).toBe("");
    await act(async () => {
      mounted!.root.render(
        <QueryClientProvider client={client}>
          <ActivityIntervalList
            date="2026-12-02"
            enabled
            timezone="UTC"
            onDecide={onDecide}
            decidingId={null}
            filter={{ unapprovedOnly: true, toggle: () => undefined }}
            nextSteps={{
              moment: moment("drafting"),
              onDecide: () => undefined,
              onDismiss: () => undefined,
            }}
          />
        </QueryClientProvider>,
      );
    });
    expect(host.querySelector(".chat-activity-save-feedback")?.textContent).toBe("Suggesting next steps…");
  });
});
