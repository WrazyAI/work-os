// @vitest-environment happy-dom
import { act, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { EodStructuredComposer } from "./EodStructuredComposer";
import { eodCompositionSignature, type EodCompositionInput, type EodStructuredReport } from "./eodStructured";

const composition = {
  completed: ["Shipped the handoff"],
  inProgress: ["Review is open"],
  next: ["Send the note"],
};

const structured: EodStructuredReport = {
  version: 1,
  summary: "",
  summaryGeneratedAt: null,
  summarySource: null,
  summarySignature: null,
  ...composition,
  suggestions: {
    completed: ["Reconcile September settlements"],
    inProgress: ["Companion approvals"],
    next: ["Update the checklist"],
  },
  evidence: [],
  loomUrl: null,
  preparedAt: "2026-11-25T16:50:00.000Z",
  source: "scheduled",
};

afterEach(() => {
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

type ComposerProps = ComponentProps<typeof EodStructuredComposer>;

function render(onWriteSummary: ComposerProps["onWriteSummary"], onSubmit: ComposerProps["onSubmit"]) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  return { host, root, onWriteSummary, onSubmit };
}

function press(host: HTMLElement, label: string) {
  const button = [...host.querySelectorAll("button")].find((node) => node.textContent?.trim() === label);
  expect(button, `button "${label}"`).toBeDefined();
  return act(async () => { button?.click(); });
}

const openReview = (host: HTMLElement) => press(host, "Review");
const submitReport = (host: HTMLElement) => press(host, "Submit for review");

it("opens the optional Loom editor directly from the draft rail", async () => {
  const onWriteSummary = vi.fn(async () => ({ source: "assembled" as const }));
  const onSubmit = vi.fn(async () => "saved" as const);
  const { host, root } = render(onWriteSummary, onSubmit);
  try {
    await act(async () => root.render(
      <EodStructuredComposer reportId="r-1" structured={structured}
        onSave={async () => "saved"} onWriteSummary={onWriteSummary} onSubmit={onSubmit} onRedraft={() => undefined} />,
    ));

    await press(host, "Attach Loom");

    const drawer = host.querySelector("dialog");
    expect(drawer?.open).toBe(true);
    expect(drawer?.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toBe("Loom");
    expect(drawer?.querySelector('input[type="url"]')).toBe(document.activeElement);
    await act(async () => drawer?.close());
    expect(document.activeElement?.textContent).toBe("Attach Loom");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("keeps a queued draft visible until the server echoes the queued composition", async () => {
  vi.useFakeTimers();
  const onWriteSummary = vi.fn(async (_input: EodCompositionInput, onChunk: (text: string) => void) => {
    onChunk("A summary written while offline.");
    return { source: "otto" as const };
  });
  const onSubmit = vi.fn();
  const { host, root } = render(onWriteSummary, onSubmit);
  const onSave = vi.fn(async () => "queued" as const);
  const show = (report: EodStructuredReport) => act(async () => root.render(
    <EodStructuredComposer reportId="r-1" structured={report} onSave={onSave}
      onWriteSummary={onWriteSummary} onSubmit={onSubmit} onRedraft={() => undefined} />,
  ));
  try {
    await show(structured);
    await openReview(host);
    await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    expect(onSave).toHaveBeenCalledTimes(1);
    await show({ ...structured, completed: ["An older server entry"] });
    expect(host.textContent).toContain("A summary written while offline.");
    expect(host.textContent).toContain("Shipped the handoff");
    expect(host.textContent).not.toContain("An older server entry");
    expect(host.textContent).toContain("Queued — will send when online");

    await show({
      ...structured,
      summary: "A summary written while offline.",
      summarySource: "otto",
      summarySignature: eodCompositionSignature(composition),
    });
    expect(host.textContent).toContain("Draft saved");
  } finally {
    await act(async () => root.unmount());
    host.remove();
    vi.useRealTimers();
  }
});

it("starts the summary on Review and waits for an explicit submission", async () => {
  const onWriteSummary = vi.fn(async (_input: unknown, onChunk: (text: string) => void) => {
    onChunk("A finished day.");
    return { source: "otto" as const };
  });
  const onSubmit = vi.fn(async (_input: EodCompositionInput, _key: string) => "saved" as const);
  const { host, root } = render(onWriteSummary, onSubmit);
  try {
    await act(async () => {
      root.render(
        <EodStructuredComposer
          reportId="r-1"
          structured={structured}
          onSave={async () => "saved" as const}
          onWriteSummary={onWriteSummary}
          onSubmit={onSubmit}
          onRedraft={() => undefined}
        />,
      );
    });
    expect(onWriteSummary).not.toHaveBeenCalled();
    await openReview(host);
    expect(onWriteSummary).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(host.textContent).toContain("A finished day.");
    await submitReport(host);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const submitted = onSubmit.mock.calls[0][0];
    expect(submitted.summary).toBe("A finished day.");
    expect(submitted.summarySignature).toBe(eodCompositionSignature(composition));
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("refreshes a stale summary before submitting", async () => {
  const stale: EodStructuredReport = {
    ...structured,
    summary: "An older day.",
    summaryGeneratedAt: "2026-11-24T17:00:00.000Z",
    summarySource: "otto",
    summarySignature: "stale-signature",
  };
  const onWriteSummary = vi.fn(async (_input: unknown, onChunk: (text: string) => void) => {
    onChunk("A finished day, rewritten.");
    return { source: "otto" as const };
  });
  const onSubmit = vi.fn(async (_input: EodCompositionInput, _key: string) => "saved" as const);
  const { host, root } = render(onWriteSummary, onSubmit);
  try {
    await act(async () => {
      root.render(
        <EodStructuredComposer
          reportId="r-1"
          structured={stale}
          onSave={async () => "saved" as const}
          onWriteSummary={onWriteSummary}
          onSubmit={onSubmit}
          onRedraft={() => undefined}
        />,
      );
    });
    await openReview(host);
    expect(host.textContent).not.toContain("An older day.");
    await press(host, "Back to draft");
    await openReview(host);
    expect(onWriteSummary).toHaveBeenCalledTimes(1);
    await submitReport(host);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const submitted = onSubmit.mock.calls[0][0];
    expect(submitted.summary).toBe("A finished day, rewritten.");
    expect(submitted.summarySignature).toBe(eodCompositionSignature(composition));
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("keeps the in-flight draft when a different report arrives while the summary is writing", async () => {
  let release!: () => void;
  const pending = new Promise<{ source: "otto" }>((resolve) => { release = () => resolve({ source: "otto" }); });
  const onWriteSummary = vi.fn(async (_input: unknown, onChunk: (text: string) => void) => {
    onChunk("Generated summary.");
    return pending;
  });
  const onSubmit = vi.fn(async (_input: EodCompositionInput, _key: string) => "saved" as const);
  const { host, root } = render(onWriteSummary, onSubmit);
  const props = {
    reportId: "r-1",
    structured,
    onSave: async () => "saved" as const,
    onWriteSummary,
    onSubmit,
    onRedraft: () => undefined,
  };
  try {
    await act(async () => { root.render(<EodStructuredComposer {...props} />); });
    await openReview(host);
    expect(host.querySelector<HTMLButtonElement>(".eod-structured-submit")?.disabled).toBe(true);

    const changed = { ...structured, completed: ["A different draft line"] };
    await act(async () => {
      root.render(<EodStructuredComposer {...props} structured={changed} />);
      await Promise.resolve();
    });
    expect(host.textContent).toContain("Shipped the handoff");
    expect(host.textContent).not.toContain("A different draft line");

    await act(async () => {
      release();
      await pending;
      await Promise.resolve();
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

    expect(onSubmit).not.toHaveBeenCalled();
    await submitReport(host);
    expect(onSubmit.mock.calls[0][0].completed).toEqual(["Shipped the handoff"]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("keeps the generated summary after a queued submission", async () => {
  const onWriteSummary = vi.fn(async (_input: unknown, onChunk: (text: string) => void) => {
    onChunk("Queued summary.");
    return { source: "otto" as const };
  });
  const onSubmit = vi.fn(async (_input: EodCompositionInput, _key: string) => "queued" as const);
  const { host, root } = render(onWriteSummary, onSubmit);
  try {
    await act(async () => {
      root.render(
        <EodStructuredComposer
          reportId="r-1"
          structured={structured}
          onSave={async () => "saved" as const}
          onWriteSummary={onWriteSummary}
          onSubmit={onSubmit}
          onRedraft={() => undefined}
        />,
      );
    });
    await openReview(host);
    await submitReport(host);

    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(host.querySelector(".eod-desk-summary-text")?.textContent).toContain("Queued summary.");
    expect(host.querySelector(".eod-desk-placeholder")).toBeNull();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("does not submit after the report unmounts during summary generation", async () => {
  let release!: () => void;
  const pending = new Promise<{ source: "otto" }>((resolve) => { release = () => resolve({ source: "otto" }); });
  const onWriteSummary = vi.fn(async (_input: unknown, onChunk: (text: string) => void) => {
    onChunk("Late summary.");
    return pending;
  });
  const onSubmit = vi.fn(async (_input: EodCompositionInput, _key: string) => "saved" as const);
  const { host, root } = render(onWriteSummary, onSubmit);
  let unmounted = false;
  try {
    await act(async () => {
      root.render(
        <EodStructuredComposer
          reportId="r-1"
          structured={structured}
          onSave={async () => "saved" as const}
          onWriteSummary={onWriteSummary}
          onSubmit={onSubmit}
          onRedraft={() => undefined}
        />,
      );
    });
    await openReview(host);
    await act(async () => {
      root.unmount();
      unmounted = true;
    });

    release();
    await pending;
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

    expect(onSubmit).not.toHaveBeenCalled();
  } finally {
    if (!unmounted) await act(async () => root.unmount());
    host.remove();
  }
});

it("sends an incomplete report to the missing section without starting a summary", async () => {
  const onWriteSummary = vi.fn();
  const onSubmit = vi.fn();
  const { host, root } = render(onWriteSummary, onSubmit);
  try {
    await act(async () => root.render(<EodStructuredComposer
      reportId="r-1"
      structured={{ ...structured, inProgress: [] }}
      onSave={async () => "saved"}
      onWriteSummary={onWriteSummary}
      onSubmit={onSubmit}
      onRedraft={() => undefined}
    />));
    await openReview(host);
    const field = host.querySelector('textarea[aria-label="In progress line 1"]');
    expect(field).not.toBeNull();
    expect(document.activeElement).toBe(field);
    expect(onWriteSummary).not.toHaveBeenCalled();
    expect(onSubmit).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("keeps the report unsubmitted after a summary failure and retries on request", async () => {
  const onWriteSummary = vi.fn(async (_input: unknown, onChunk: (text: string) => void) => {
    onChunk("Recovered summary.");
    return { source: "assembled" as const };
  }).mockRejectedValueOnce(new Error("The summary is unavailable."));
  const onSubmit = vi.fn();
  const { host, root } = render(onWriteSummary, onSubmit);
  try {
    await act(async () => root.render(<EodStructuredComposer
      reportId="r-1"
      structured={structured}
      onSave={async () => "saved"}
      onWriteSummary={onWriteSummary}
      onSubmit={onSubmit}
      onRedraft={() => undefined}
    />));
    await openReview(host);
    expect(host.textContent).toContain("The summary is unavailable.");
    expect(host.querySelector<HTMLButtonElement>(".eod-structured-submit")?.disabled).toBe(true);
    await press(host, "Retry summary");
    expect(host.textContent).toContain("Recovered summary.");
    expect(host.textContent).toContain("Assembled from your entries");
    expect(onSubmit).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("opens evidence during Review and changes the visible source with the arrow keys", async () => {
  const onWriteSummary = vi.fn(async () => new Promise<{ source: "otto" }>(() => {}));
  const onSubmit = vi.fn();
  const { host, root } = render(onWriteSummary, onSubmit);
  const item = { id: "one", summary: null, meta: null, url: null, at: null, kind: null };
  try {
    await act(async () => root.render(<EodStructuredComposer
      reportId="r-1"
      structured={{
        ...structured,
        evidence: [
          { source: "tasks", label: "Tasks", items: [{ ...item, title: "Recorded task" }] },
          { source: "github", label: "GitHub", items: [{ ...item, title: "Recorded pull request" }] },
        ],
      }}
      onSave={async () => "saved"}
      onWriteSummary={onWriteSummary}
      onSubmit={onSubmit}
      onRedraft={() => undefined}
    />));
    await openReview(host);
    const opener = host.querySelector<HTMLButtonElement>(".eod-evidence-launcher");
    expect(opener?.textContent).toContain("Evidence");
    await act(async () => { opener?.click(); });
    const dialog = host.querySelector("dialog[open]");
    const firstTab = dialog?.querySelector<HTMLButtonElement>('[aria-selected="true"]');
    expect(firstTab?.textContent).toContain("Tasks");
    expect(dialog?.querySelector('[role="tabpanel"]:not([hidden])')?.textContent).toContain("Recorded task");
    await act(async () => {
      firstTab?.focus();
      firstTab?.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" }));
    });
    const selected = dialog?.querySelector('[aria-selected="true"]');
    expect(selected?.textContent).toContain("GitHub");
    expect(document.activeElement).toBe(selected);
    expect(dialog?.querySelector('[role="tabpanel"]:not([hidden])')?.textContent).toContain("Recorded pull request");
    expect(onSubmit).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
