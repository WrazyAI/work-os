import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { describe, expect, it, vi } from "vitest";
import { ProgressComposer } from "./App";
import { CompanionViewSwitch } from "./adminOtto/CompanionViewSwitch";
import { workOsKeys } from "./queryClient";
import type { ProposedOperation, ToolCallResult } from "./interpretation";
import type { ActivityInterval } from "./types";

const operations: ProposedOperation[] = [
  { op: "complete_task", statement: "Done.", taskId: "t-1", taskTitle: "T", proposalId: "p-1", enabled: false },
  { op: "display_pending_tasks", statement: "Show.", enabled: false },
];

const results: ToolCallResult[] = [
  { op: operations[0]!, status: "recorded", message: "Recorded." },
  {
    op: operations[1]!, status: "recorded", message: "Loaded.",
    data: { provider_result: { view: "pending", tasks: [
      { id: "t-9", title: "Work on the Work OS Review Page", description: "Added from the Work OS daily composer." },
      { id: "t-10", title: "Some random task", description: "Just testing to see if it works" },
    ] } },
  },
];

const noop = () => undefined;

describe("ProgressComposer post-approve state", () => {
  it("renders filed results and selection cards instead of blank content", () => {
    const markup = renderToStaticMarkup(createElement(ProgressComposer, {
      input: "", open: true, panel: "update", pending: "tool calls reviewed", receipt: null, history: [],
      busy: false, required: false, goal: "", goalProvenance: null, goalSuggestion: null, saveState: "saved",
      interpretation: { status: "ready", operations, taskOptions: [], reply: "Done.", results },
      toolContext: { shiftDate: null, personId: null, promptKind: "optional" },
      aiUnavailable: null,
      onInput: noop, onOpen: noop, onOpenGoal: noop, onClose: noop, onSubmit: noop,
      onClassify: noop, onApplyGoal: noop,
    }));
    expect(markup).toContain("Action results");
    expect(markup).toContain("Pending tasks");
    expect(markup).toContain("Work on the Work OS Review Page");
    expect(markup).toContain("Some random task");
  });

  it("asks for the update type only when Otto has not answered", () => {
    const render = (history: Array<{ id: string; role: "user" | "assistant"; text: string; createdAt: string }>, aiUnavailable: string | null) => renderToStaticMarkup(createElement(ProgressComposer, {
      input: "", open: true, panel: "update", pending: "Copy is done", receipt: null, history,
      busy: false, required: false, goal: "", goalProvenance: null, goalSuggestion: null, saveState: "saved",
      interpretation: null, aiUnavailable,
      onInput: noop, onOpen: noop, onOpenGoal: noop, onClose: noop, onSubmit: noop,
      onClassify: noop, onApplyGoal: noop,
    }));
    const sent = { id: "u-1", role: "user" as const, text: "Copy is done", createdAt: "2026-11-18T09:00:00.000Z" };
    const answer = { id: "a-1", role: "assistant" as const, text: "One change to check.", createdAt: "2026-11-18T09:00:02.000Z" };
    expect(render([sent, answer], null)).not.toContain("What kind of update is this?");
    expect(render([sent], null)).toContain("What kind of update is this?");
    expect(render([sent, answer], "The assistant is unavailable right now.")).toContain("The assistant is unavailable right now.");
  });

  it("renders one card when the assistant returns the same task view twice", () => {
    const firstDisplay: ProposedOperation = { op: "display_pending_tasks", statement: "Show.", enabled: false };
    const secondDisplay: ProposedOperation = { op: "display_pending_tasks", statement: "Show again.", enabled: false };
    const duplicated: ToolCallResult[] = [
      {
        op: firstDisplay,
        status: "recorded",
        message: "Loaded.",
        data: { provider_result: { view: "pending", tasks: [{ id: "t-9", title: "Work on the Work OS Review Page" }] } },
      },
      {
        op: secondDisplay,
        status: "recorded",
        message: "Loaded.",
        data: { provider_result: { view: "pending", tasks: [{ id: "t-9", title: "Work on the Work OS Review Page" }] } },
      },
    ];
    const markup = renderToStaticMarkup(createElement(ProgressComposer, {
      input: "", open: true, panel: "update", pending: "tool calls reviewed", receipt: null, history: [],
      busy: false, required: false, goal: "", goalProvenance: null, goalSuggestion: null, saveState: "saved",
      interpretation: { status: "ready", operations: [firstDisplay, secondDisplay], taskOptions: [], reply: "Here you go.", results: duplicated },
      toolContext: { shiftDate: null, personId: null, promptKind: "optional" },
      aiUnavailable: null,
      onInput: noop, onOpen: noop, onOpenGoal: noop, onClose: noop, onSubmit: noop,
      onClassify: noop, onApplyGoal: noop,
    }));
    expect((markup.match(/chat-task-card/g) ?? []).length).toBe(1);
  });
});

describe("ProgressComposer simplified chrome", () => {
  const base = {
    input: "", open: true, panel: "update" as const, pending: "", receipt: null, history: [],
    displayName: "David Zahemen",
    busy: false, required: false, goal: "", goalProvenance: null, goalSuggestion: null, saveState: "saved" as const,
    onInput: noop, onOpen: noop, onOpenGoal: noop, onClose: noop, onSubmit: noop,
    onClassify: noop, onApplyGoal: noop,
  };

  it("offers one new-chat action and no intent strip for a plain update", () => {
    const markup = renderToStaticMarkup(createElement(ProgressComposer, { ...base }));
    expect(markup).toContain("Start a new chat");
    expect(markup).not.toContain("Clear conversation");
    expect(markup).not.toContain("workos-chat-sub");
    expect(markup).not.toContain("Continue the conversation below.");
    expect(markup).toContain("chat-welcome-hero");
    expect(markup).toContain("David");
    // Otto introduces himself once in the thread; the header keeps his mark.
    expect(markup.split("</header>")[1]).not.toContain("chat-mascot-mark");
  });

  it("keeps the thread and composer in the shared bounded edge frame", () => {
    const markup = renderToStaticMarkup(createElement(ProgressComposer, { ...base }));
    expect(markup).toContain('class="conversation-scroll-region"');
  });

  it("renders the workspace view switch in both employee chat tabs", () => {
    for (const panel of ["update", "goal"] as const) {
      const markup = renderToStaticMarkup(createElement(ProgressComposer, {
        ...base, panel,
        headerLeading: createElement(CompanionViewSwitch, {
          mode: "employee", employeeAvailable: true, adminAvailable: true, onSwitch: noop,
        }),
      }));
      const header = markup.match(/<header class="otto-bar[^"]*"[^>]*>(.*?)<\/header>/s)?.[1];
      expect(header).toContain('aria-haspopup="menu"');
      expect(header).toContain("Employee");
    }
  });

  it("calls Otto's first tab Chat on and off shift, as every other window does", () => {
    for (const mode of ["progress", "agenda"] as const) {
      const markup = renderToStaticMarkup(createElement(ProgressComposer, { ...base, mode }));
      const tabs = [...markup.matchAll(/role="tab"[^>]*>(.*?)<\/button>/gs)].map(([, inner]) => inner!.split(/<[^>]*>/).join(""));
      expect(tabs).toEqual(["Chat", "Recaps"]);
    }
  });

  it("renders a compact launcher instead of mounting the full composer when closed", () => {
    const markup = renderToStaticMarkup(createElement(ProgressComposer, { ...base, open: false }));
    expect(markup).toContain("data-conversation-launcher");
    expect(markup).toContain("Share an update");
    expect(markup).not.toContain("progress-input-shell");
    expect(markup).not.toContain("What would you like to record?");
  });

  it("invites the chat from the agenda launcher", () => {
    const markup = renderToStaticMarkup(createElement(ProgressComposer, { ...base, open: false, mode: "agenda" }));
    expect(markup).toContain("Add a task");
    expect(markup).toContain("Chat with Otto about it");
    expect(markup).not.toContain("Planning does not clock you in");
  });

  it("still surfaces the due state when an update is required", () => {
    const markup = renderToStaticMarkup(createElement(ProgressComposer, { ...base, required: true }));
    expect(markup.match(/<header.*?<\/header>/s)?.[0]).toContain("Update due");
  });

  it("shows the live thinking trace while the interpretation is loading", () => {
    const markup = renderToStaticMarkup(createElement(ProgressComposer, {
      ...base,
      pending: "checking something",
      interpretation: { status: "loading", operations: [], taskOptions: [] },
      thinking: { stages: [{ label: "Sending your update" }, { label: "Filing proposals" }], active: 1, startedAt: Date.now() - 1800 },
    }));
    expect(markup).toContain("Thinking");
    expect(markup).toContain("Sending your update");
    expect(markup).toContain("Filing proposals");
    expect(markup).not.toContain("Reading your update…");
  });

  it("collapses consecutive duplicate assistant turns and echo replies", () => {
    const history = [
      { id: "h-1", role: "user" as const, text: "What's your name?", createdAt: "2026-09-08T00:00:00Z" },
      { id: "h-2", role: "assistant" as const, text: "I'm your Work OS assistant.", createdAt: "2026-09-08T00:01:00Z" },
      { id: "h-3", role: "assistant" as const, text: "I'm your Work OS assistant.", createdAt: "2026-09-08T00:02:00Z" },
    ];
    const markup = renderToStaticMarkup(createElement(ProgressComposer, {
      ...base,
      pending: "What's your name?",
      history,
      interpretation: { status: "ready", operations: [], taskOptions: [], reply: "I'm your Work OS assistant." },
    }));
    expect(markup.match(/I&#x27;m your Work OS assistant\./g)?.length ?? 0).toBe(1);
  });
});

describe("ProgressComposer focus panel goal card", () => {
  const focusBase = {
    input: "", open: true, panel: "goal" as const, pending: "", receipt: null, history: [],
    busy: false, required: false, goal: "", goalProvenance: null, goalSuggestion: null, saveState: "saved" as const,
    onInput: noop, onOpen: noop, onOpenGoal: noop, onClose: noop, onSubmit: noop,
    onClassify: noop, onApplyGoal: noop,
  };

  it("shows the editor with an explicit Apply focus when no goal is set", () => {
    const markup = renderToStaticMarkup(createElement(ProgressComposer, { ...focusBase }));
    expect(markup).toContain("daily-focus-input");
    expect(markup).toContain("Apply focus");
    expect(markup).not.toContain("goal-card");
    expect(markup).not.toContain(">Apply<");
    // The empty "Optional context · Saved" line no longer sits above Today's focus.
    expect(markup).not.toContain("Optional context");
    expect(markup).not.toContain("workos-chat-sub");
  });

  it("shows the message field on Update and never on Recaps", () => {
    const field = "progress-input-shell";
    expect(renderToStaticMarkup(createElement(ProgressComposer, { ...focusBase }))).not.toContain(field);
    expect(renderToStaticMarkup(createElement(ProgressComposer, { ...focusBase, panel: "update" as const }))).toContain(field);
  });

  it("renders the in-window next-steps toast while Recaps is open", () => {
    const interval: ActivityInterval = {
      id: "interval-toast",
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
    };
    const queryClient = new QueryClient();
    queryClient.setQueryData(workOsKeys.activityIntervals("2026-12-02"), {
      pages: [{ date: "2026-12-02", intervals: [interval], nextCursor: null, total: 1 }],
      pageParams: [null],
    });
    const history = [{
      id: "next-steps-interval-older",
      role: "assistant" as const,
      text: "Recap confirmed — while it's fresh, here's what could come next:",
      createdAt: "2026-12-02T15:20:00.000Z",
      nextSteps: {
        intervalId: "interval-older",
        label: "8–9 AM",
        status: "ready" as const,
        items: [{
          proposalId: "proposal-1",
          operation: "create_task" as const,
          status: "pending",
          title: "Follow up on the rollout",
          rationale: "The evidence shows a concrete next deliverable.",
          taskId: null,
          editable: true,
        }],
        states: {},
        failures: {},
      },
    }];
    const markup = renderToStaticMarkup(createElement(QueryClientProvider, { client: queryClient },
      createElement(ProgressComposer, {
        ...focusBase,
        activityDate: "2026-12-02",
        activityTimezone: "UTC",
        history,
        recapNextStepsEntryId: "next-steps-interval-older",
        onDecideNextStep: noop,
        onDismissRecapNextSteps: noop,
      }),
    ));
    expect(markup).toContain("chat-activity-next-steps-toast");
    expect(markup).toContain("Follow up on the rollout");
    expect(markup).toContain('aria-label="Dismiss next steps"');
    expect(markup).toContain("Recent activity");
  });

  it("shows a goal card with a pen instead of the editor once a goal is set", () => {
    const markup = renderToStaticMarkup(createElement(ProgressComposer, { ...focusBase, goal: "Ship the focus card." }));
    expect(markup).toContain("goal-card");
    expect(markup).toContain("Edit today’s focus");
    expect(markup).toContain("Ship the focus card.");
    expect(markup).not.toContain("daily-focus-input");
    expect(markup).not.toContain("Apply focus");
  });

  it("keeps the Focus panel in the shared scroll region so the goal and activity scroll under the edge fade", () => {
    const markup = renderToStaticMarkup(createElement(ProgressComposer, { ...focusBase }));
    expect(markup).toContain('class="conversation-scroll-region"');
    expect(markup).toContain('class="goal-composer-panel"');
    expect(markup.indexOf('class="conversation-scroll-region"')).toBeLessThan(markup.indexOf('class="goal-composer-panel"'));
  });

  it("keeps the task suggestion in the empty editor and hides it once a goal exists", () => {
    const suggestion = { text: "From today's tasks: ship the focus card.", taskIds: ["preview-task-1"] };
    const empty = renderToStaticMarkup(createElement(ProgressComposer, { ...focusBase, goalSuggestion: suggestion }));
    expect(empty).toContain("Suggested from today’s tasks");
    expect(empty).toContain("Use suggestion");
    expect(empty).toContain("Apply focus");
    const set = renderToStaticMarkup(createElement(ProgressComposer, { ...focusBase, goal: "Ship the focus card.", goalSuggestion: suggestion }));
    expect(set).not.toContain("Suggested from today’s tasks");
  });

  it("offers an inline retry when the goal save is offline or conflicted", () => {
    const markup = renderToStaticMarkup(createElement(ProgressComposer, {
      ...focusBase,
      goal: "Ship the focus card.",
      saveState: "offline" as const,
      onRetryGoalSave: noop,
    }));
    expect(markup).toContain("Retry saving today’s focus");
    expect(markup).toContain("Queued offline");
  });

  it("lists interval check-ins beneath the goal card when a date is available", () => {
    const interval: ActivityInterval = {
      id: "preview-interval-1",
      windowStart: "2026-09-28T14:17:00.000Z",
      windowEnd: "2026-09-28T15:17:00.000Z",
      label: "2:17–3:17 PM",
      promptKind: "hourly_fallback",
      generationStatus: "ready",
      reviewStatus: "inferred",
      headline: "Implementation and verification in the Work OS codebase",
      detail: "Worked in VS Code with terminal verification.",
      employeeFeedback: null,
      failureReason: null,
      generatedAt: "2026-09-28T15:18:00.000Z",
      reviewedAt: null,
      evidenceExpired: false,
      evidenceCount: 0,
      evidence: [],
    };
    const queryClient = new QueryClient();
    queryClient.setQueryData(workOsKeys.activityIntervals("2026-09-28"), {
      pages: [{ date: "2026-09-28", intervals: [interval], nextCursor: null, total: 1 }],
      pageParams: [null],
    });
    const markup = renderToStaticMarkup(createElement(QueryClientProvider, { client: queryClient },
      createElement(ProgressComposer, {
        ...focusBase,
        goal: "Ship the focus card.",
        activityDate: "2026-09-28",
        activityTimezone: "UTC",
      }),
    ));
    expect(markup).toContain("Ship the focus card.");
    expect(markup).toContain("Recent activity");
    expect(markup).toContain("Implementation and verification in the Work OS codebase");
    expect(markup.indexOf("Ship the focus card.")).toBeLessThan(markup.indexOf("Recent activity"));
    // The goal sits in a collapsible section whose disclosure is a real control.
    expect(markup).toContain("focus-goal-disclosure");
    expect(markup).toContain('aria-expanded="true"');
    expect(markup).toContain('aria-label="Hide today’s focus"');
    expect(markup).toContain("focus-goal-body");
  });

  it("collapses the goal section itself from the stored choice", () => {
    const values = new Map([["work-os.focus.goal-collapsed.v1", "true"]]);
    vi.stubGlobal("window", {
      localStorage: {
        getItem: (key: string) => values.get(key) ?? null,
        setItem: (key: string, value: string) => { values.set(key, value); },
      },
    });
    try {
      const interval: ActivityInterval = {
        id: "interval-collapsed",
        windowStart: "2026-09-28T14:17:00.000Z",
        windowEnd: "2026-09-28T15:17:00.000Z",
        label: "2:17–3:17 PM",
        promptKind: "hourly_fallback",
        generationStatus: "ready",
        reviewStatus: "inferred",
        headline: "Implementation and verification in the Work OS codebase",
        detail: "Worked in VS Code with terminal verification.",
        employeeFeedback: null,
        failureReason: null,
        generatedAt: "2026-09-28T15:18:00.000Z",
        reviewedAt: null,
        evidenceExpired: false,
        evidenceCount: 0,
        evidence: [],
      };
      const queryClient = new QueryClient();
      queryClient.setQueryData(workOsKeys.activityIntervals("2026-09-28"), {
        pages: [{ date: "2026-09-28", intervals: [interval], nextCursor: null, total: 1 }],
        pageParams: [null],
      });
      const markup = renderToStaticMarkup(createElement(QueryClientProvider, { client: queryClient },
        createElement(ProgressComposer, {
          ...focusBase,
          goal: "Ship the focus card.",
          activityDate: "2026-09-28",
          activityTimezone: "UTC",
        }),
      ));
      expect(markup).toContain("focus-goal is-collapsed");
      // The body is present for the disclosure to control but carries `hidden`,
      // and no duplicate preview line stands in for it.
      expect(markup).toMatch(/id="focus-goal-body"[^>]*hidden/);
      expect(markup).not.toContain("focus-goal-preview");
      expect(markup).toContain('aria-expanded="false"');
      expect(markup).toContain('aria-label="Show today’s focus"');
      // The stream stays reachable beneath the collapsed goal.
      expect(markup).toContain("Recent activity");
    } finally {
      vi.unstubAllGlobals();
    }
  });
});
