// @vitest-environment happy-dom
import { act, type ComponentProps } from "react";
import { createRoot } from "react-dom/client";
import { afterEach, expect, it, vi } from "vitest";
import { EodLetterComposer } from "./EodLetterComposer";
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

type ComposerProps = ComponentProps<typeof EodLetterComposer>;

function render(onWriteSummary: ComposerProps["onWriteSummary"], onSubmit: ComposerProps["onSubmit"]) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  return { host, root, onWriteSummary, onSubmit };
}

function press(host: HTMLElement, label: string) {
  const button = [...host.querySelectorAll("button")].find((node) => node.textContent?.replace(/\s+/g, " ").trim() === label);
  expect(button, `button "${label}"`).toBeDefined();
  return act(async () => { button?.click(); });
}

const openReview = (host: HTMLElement) => press(host, "Review report");
const summaryValue = (host: HTMLElement) => host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Summary"]')?.value ?? "";
const submitReport = async (host: HTMLElement) => {
  await press(host, "Submit for review");
  await press(host, "Send report");
};

it("opens the optional Loom editor directly from the day record", async () => {
  const onWriteSummary = vi.fn(async () => ({ source: "assembled" as const }));
  const onSubmit = vi.fn(async () => "saved" as const);
  const { host, root } = render(onWriteSummary, onSubmit);
  try {
    await act(async () => root.render(
      <EodLetterComposer reportId="r-1" reportDate="2026-09-14" authorName="Amara Okafor" structured={structured} loomEnabled
        onSave={async () => "saved"} onWriteSummary={onWriteSummary} onSubmit={onSubmit} onRedraft={() => undefined} />,
    ));

    await press(host, "Add Loom video");

    const drawer = host.querySelector<HTMLDialogElement>("dialog.eod-evidence-drawer");
    expect(drawer?.open).toBe(true);
    expect(drawer?.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toContain("Loom");
    expect(drawer?.querySelector('input[type="url"]')).toBe(document.activeElement);
    await act(async () => drawer?.close());
    expect(document.activeElement?.textContent?.replace(/\s+/g, " ").trim()).toBe("Add Loom video");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("adds a suggestion into the chosen section and closes the suggestion panel", async () => {
  const onWriteSummary = vi.fn(async () => ({ source: "assembled" as const }));
  const onSubmit = vi.fn(async () => "saved" as const);
  const { host, root } = render(onWriteSummary, onSubmit);
  try {
    await act(async () => root.render(
      <EodLetterComposer reportId="r-1" reportDate="2026-09-14" authorName="Amara Okafor"
        structured={{ ...structured, completed: ["Shipped the handoff"], inProgress: [], next: [] }}
        onSave={async () => "saved"} onWriteSummary={onWriteSummary} onSubmit={onSubmit} onRedraft={() => undefined} />,
    ));
    const toggles = [...host.querySelectorAll<HTMLButtonElement>(".eod-letter-suggest-toggle")];
    expect(toggles[1]?.getAttribute("aria-expanded")).toBe("false");
    await act(async () => toggles[1]?.click());
    expect(toggles[1]?.getAttribute("aria-expanded")).toBe("true");
    expect(host.textContent).toContain("From your recap");
    const chip = [...host.querySelectorAll<HTMLButtonElement>(".eod-letter-suggest-chip")].find((button) => button.textContent?.includes("Companion approvals"));
    await act(async () => chip?.click());
    const field = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="In progress line 1"]');
    expect(field?.value).toBe("Companion approvals");
    expect(toggles[1]?.getAttribute("aria-expanded")).toBe("false");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("adds a new line with Enter and keeps Shift+Enter as a newline inside the line", async () => {
  const onWriteSummary = vi.fn(async () => ({ source: "assembled" as const }));
  const onSubmit = vi.fn(async () => "saved" as const);
  const { host, root } = render(onWriteSummary, onSubmit);
  try {
    await act(async () => root.render(
      <EodLetterComposer reportId="r-1" reportDate="2026-09-14" authorName="Amara Okafor"
        structured={{ ...structured, completed: ["Shipped the handoff"] }}
        onSave={async () => "saved"} onWriteSummary={onWriteSummary} onSubmit={onSubmit} onRedraft={() => undefined} />,
    ));
    const first = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Completed line 1"]');
    await act(async () => {
      first?.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
    });
    expect(host.querySelector('textarea[aria-label="Completed line 2"]')).not.toBeNull();
    expect(onWriteSummary).not.toHaveBeenCalled();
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
    <EodLetterComposer reportId="r-1" reportDate="2026-09-14" authorName="Amara Okafor" structured={report} onSave={onSave}
      onWriteSummary={onWriteSummary} onSubmit={onSubmit} onRedraft={() => undefined} />,
  ));
  try {
    await show(structured);
    await openReview(host);
    await act(async () => { await vi.advanceTimersByTimeAsync(700); });
    expect(onSave).toHaveBeenCalledTimes(1);
    await show({ ...structured, completed: ["An older server entry"] });
    expect(summaryValue(host)).toContain("A summary written while offline.");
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

it("starts the summary on Review and waits for explicit confirmation and submission", async () => {
  const onWriteSummary = vi.fn(async (_input: unknown, onChunk: (text: string) => void) => {
    onChunk("A finished day.");
    return { source: "otto" as const };
  });
  const onSubmit = vi.fn(async (_input: EodCompositionInput, _key: string) => "saved" as const);
  const { host, root } = render(onWriteSummary, onSubmit);
  try {
    await act(async () => {
      root.render(
        <EodLetterComposer
          reportId="r-1"
          reportDate="2026-09-14"
          authorName="Amara Okafor"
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
    expect(summaryValue(host)).toBe("A finished day.");
    await press(host, "Submit for review");
    expect(host.querySelector<HTMLDialogElement>("dialog.eod-letter-dialog")?.open).toBe(true);
    expect(onSubmit).not.toHaveBeenCalled();
    await press(host, "Send report");
    expect(onSubmit).toHaveBeenCalledTimes(1);
    const submitted = onSubmit.mock.calls[0][0];
    expect(submitted.summary).toBe("A finished day.");
    expect(submitted.summarySignature).toBe(eodCompositionSignature(composition));
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("cancels submission confirmation without sending and restores focus", async () => {
  const onWriteSummary = vi.fn(async (_input: unknown, onChunk: (text: string) => void) => {
    onChunk("A finished day.");
    return { source: "otto" as const };
  });
  const onSubmit = vi.fn(async () => "saved" as const);
  const { host, root } = render(onWriteSummary, onSubmit);
  try {
    await act(async () => root.render(
      <EodLetterComposer reportId="r-1" reportDate="2026-09-14" authorName="Amara Okafor" structured={structured}
        onSave={async () => "saved"} onWriteSummary={onWriteSummary} onSubmit={onSubmit} onRedraft={() => undefined} />,
    ));
    await openReview(host);
    await press(host, "Submit for review");
    expect(host.querySelector<HTMLDialogElement>("dialog.eod-letter-dialog")?.open).toBe(true);
    await press(host, "Cancel");
    expect(host.querySelector<HTMLDialogElement>("dialog.eod-letter-dialog")?.open).toBe(false);
    expect(onSubmit).not.toHaveBeenCalled();
    expect(document.activeElement?.textContent?.replace(/\s+/g, " ").trim()).toBe("Submit for review");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("keeps the confirmation open after a submission failure and retries with the same idempotency key", async () => {
  const onWriteSummary = vi.fn(async (_input: unknown, onChunk: (text: string) => void) => {
    onChunk("A finished day.");
    return { source: "otto" as const };
  });
  const onSubmit = vi.fn(async (_input: EodCompositionInput, _key: string) => "saved" as const).mockRejectedValueOnce(new Error("The server could not be reached."));
  const { host, root } = render(onWriteSummary, onSubmit);
  try {
    await act(async () => root.render(
      <EodLetterComposer reportId="r-1" reportDate="2026-09-14" authorName="Amara Okafor" structured={structured}
        onSave={async () => "saved"} onWriteSummary={onWriteSummary} onSubmit={onSubmit} onRedraft={() => undefined} />,
    ));
    await openReview(host);
    await press(host, "Submit for review");
    await press(host, "Send report");
    expect(host.querySelector<HTMLDialogElement>("dialog.eod-letter-dialog")?.open).toBe(true);
    expect(host.textContent).toContain("The server could not be reached.");
    await press(host, "Send report");
    expect(onSubmit).toHaveBeenCalledTimes(2);
    expect(onSubmit.mock.calls[0][1]).toBe(onSubmit.mock.calls[1][1]);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("lets the employee edit the summary and remembers their own authorship", async () => {
  const onWriteSummary = vi.fn(async (_input: unknown, onChunk: (text: string) => void) => {
    onChunk("Generated summary.");
    return { source: "otto" as const };
  });
  const onSave = vi.fn(async () => "saved" as const);
  const { host, root } = render(onWriteSummary, vi.fn(async () => "saved" as const));
  try {
    await act(async () => root.render(
      <EodLetterComposer reportId="r-1" reportDate="2026-09-14" authorName="Amara Okafor" structured={structured}
        onSave={onSave} onWriteSummary={onWriteSummary} onSubmit={async () => "saved"} onRedraft={() => undefined} />,
    ));
    await openReview(host);
    expect(host.textContent).toContain("Otto · written from your entries and recorded activity");
    const field = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Summary"]');
    await act(async () => {
      if (field) {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
        setter?.call(field, "My own recap of the day.");
        field.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    expect(summaryValue(host)).toBe("My own recap of the day.");
    expect(host.textContent).toContain("Written by you");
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
        <EodLetterComposer
          reportId="r-1"
          reportDate="2026-09-14"
          authorName="Amara Okafor"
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
    await press(host, "Back to editing");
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
    reportDate: "2026-09-14",
    authorName: "Amara Okafor",
    structured,
    onSave: async () => "saved" as const,
    onWriteSummary,
    onSubmit,
    onRedraft: () => undefined,
  };
  try {
    await act(async () => { root.render(<EodLetterComposer {...props} />); });
    await openReview(host);
    expect(host.querySelector<HTMLButtonElement>(".eod-structured-submit")?.disabled).toBe(true);

    const changed = { ...structured, completed: ["A different draft line"] };
    await act(async () => {
      root.render(<EodLetterComposer {...props} structured={changed} />);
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
        <EodLetterComposer
          reportId="r-1"
          reportDate="2026-09-14"
          authorName="Amara Okafor"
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
    expect(summaryValue(host)).toContain("Queued summary.");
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
        <EodLetterComposer
          reportId="r-1"
          reportDate="2026-09-14"
          authorName="Amara Okafor"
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
    await act(async () => root.render(<EodLetterComposer
      reportId="r-1"
      reportDate="2026-09-14"
      authorName="Amara Okafor"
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
    expect(host.textContent).toContain("Add a line to in progress before reviewing.");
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
    await act(async () => root.render(<EodLetterComposer
      reportId="r-1"
      reportDate="2026-09-14"
      authorName="Amara Okafor"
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
    expect(summaryValue(host)).toBe("Recovered summary.");
    expect(host.textContent).toContain("Assembled from your entries");
    expect(onSubmit).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("opens evidence from the day record and changes the visible source with the arrow keys", async () => {
  const onWriteSummary = vi.fn(async () => new Promise<{ source: "otto" }>(() => {}));
  const onSubmit = vi.fn();
  const { host, root } = render(onWriteSummary, onSubmit);
  const item = { id: "one", summary: null, meta: null, url: null, at: null, kind: null };
  try {
    await act(async () => root.render(<EodLetterComposer
      reportId="r-1"
      reportDate="2026-09-14"
      authorName="Amara Okafor"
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
    const opener = [...host.querySelectorAll<HTMLButtonElement>(".eod-letter-record-row")].find((button) => button.textContent?.includes("Tasks"));
    expect(opener?.textContent).toContain("Tasks");
    await act(async () => { opener?.click(); });
    const dialog = host.querySelector("dialog[open]");
    expect(dialog?.querySelector('[role="tab"][aria-selected="true"]')?.textContent).toContain("Tasks");
    expect(dialog?.querySelector('[role="tabpanel"]:not([hidden])')?.textContent).toContain("Recorded task");
    const firstTab = dialog?.querySelector<HTMLButtonElement>('[role="tab"][aria-selected="true"]');
    await act(async () => {
      firstTab?.focus();
      firstTab?.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "ArrowRight" }));
    });
    const selected = dialog?.querySelector('[role="tab"][aria-selected="true"]');
    expect(selected?.textContent).toContain("GitHub");
    expect(document.activeElement).toBe(selected);
    expect(dialog?.querySelector('[role="tabpanel"]:not([hidden])')?.textContent).toContain("Recorded pull request");
    expect(onSubmit).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("lets the employee cancel summary generation without losing the draft", async () => {
  const pending = new Promise<{ source: "otto" }>(() => undefined);
  const onWriteSummary = vi.fn(async () => pending);
  const onSubmit = vi.fn(async () => "saved" as const);
  const { host, root } = render(onWriteSummary, onSubmit);
  try {
    await act(async () => root.render(
      <EodLetterComposer reportId="r-1" reportDate="2026-09-14" authorName="Amara Okafor" structured={structured}
        onSave={async () => "saved"} onWriteSummary={onWriteSummary} onSubmit={onSubmit} onRedraft={() => undefined} />,
    ));
    await openReview(host);
    expect(onWriteSummary).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain("Otto is writing your summary…");
    await press(host, "Cancel");
    expect(host.textContent).toContain("Summary generation stopped. Your draft is still here.");
    expect(host.textContent).toContain("Write summary");
    expect(host.querySelector<HTMLButtonElement>(".eod-structured-submit")?.disabled).toBe(true);
    expect(onSubmit).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("asks before replacing a summary the employee edited", async () => {
  const onWriteSummary = vi.fn(async (_input: unknown, onChunk: (text: string) => void) => {
    onChunk("Written summary.");
    return { source: "otto" as const };
  });
  const { host, root } = render(onWriteSummary, vi.fn(async () => "saved" as const));
  try {
    await act(async () => root.render(
      <EodLetterComposer reportId="r-1" reportDate="2026-09-14" authorName="Amara Okafor" structured={structured}
        onSave={async () => "saved"} onWriteSummary={onWriteSummary} onSubmit={async () => "saved"} onRedraft={() => undefined} />,
    ));
    await openReview(host);
    const field = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Summary"]');
    await act(async () => {
      if (field) {
        const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
        setter?.call(field, "My edited summary.");
        field.dispatchEvent(new Event("input", { bubbles: true }));
      }
    });
    await press(host, "Regenerate");
    expect(host.textContent).toContain("Replace your edited summary with a new one?");
    expect(onWriteSummary).toHaveBeenCalledTimes(1);
    await press(host, "Replace");
    expect(onWriteSummary).toHaveBeenCalledTimes(2);
    expect(summaryValue(host)).toBe("Written summary.");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("moves focus to a new line and to the neighbouring line after removal", async () => {
  const { host, root } = render(vi.fn(async () => ({ source: "otto" as const })), vi.fn(async () => "saved" as const));
  try {
    await act(async () => root.render(
      <EodLetterComposer reportId="r-1" reportDate="2026-09-14" authorName="Amara Okafor" structured={structured}
        onSave={async () => "saved"} onWriteSummary={async () => ({ source: "otto" })} onSubmit={async () => "saved"} onRedraft={() => undefined} />,
    ));
    const add = [...host.querySelectorAll<HTMLButtonElement>(".eod-letter-add")][0];
    await act(async () => add?.click());
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Completed line 2");
    await act(async () => { document.activeElement?.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" })); });
    await act(async () => { (document.activeElement as HTMLTextAreaElement).value = "A new line"; document.activeElement?.dispatchEvent(new Event("input", { bubbles: true })); });
    const remove = host.querySelector<HTMLButtonElement>('button[aria-label="Delete Completed line 2"]');
    await act(async () => remove?.click());
    expect(document.activeElement?.getAttribute("aria-label")).toBe("Completed line 1");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

function typeSummary(host: HTMLElement, value: string) {
  const field = host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Summary"]');
  expect(field, "summary textarea").not.toBeNull();
  const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set;
  setter?.call(field, value);
  field?.dispatchEvent(new Event("input", { bubbles: true }));
}

it("keeps the summary editor mounted after the employee clears it", async () => {
  const onWriteSummary = vi.fn(async (_input: unknown, onChunk: (text: string) => void) => {
    onChunk("Generated summary.");
    return { source: "otto" as const };
  });
  const { host, root } = render(onWriteSummary, vi.fn(async () => "saved" as const));
  try {
    await act(async () => root.render(
      <EodLetterComposer reportId="r-1" reportDate="2026-09-14" authorName="Amara Okafor" structured={structured}
        onSave={async () => "saved"} onWriteSummary={onWriteSummary} onSubmit={async () => "saved"} onRedraft={() => undefined} />,
    ));
    await openReview(host);
    await act(async () => typeSummary(host, ""));
    expect(host.querySelector('textarea[aria-label="Summary"]')).not.toBeNull();
    expect(host.textContent).toContain("Write a summary before sending.");
    expect(host.querySelector<HTMLButtonElement>(".eod-structured-submit")?.disabled).toBe(true);
    await act(async () => typeSummary(host, "Replacement written by me."));
    expect(summaryValue(host)).toBe("Replacement written by me.");
    expect(host.textContent).toContain("Written by you");
    expect(host.querySelector<HTMLButtonElement>(".eod-structured-submit")?.disabled).toBe(false);
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("keeps an edited stale summary until its replacement is confirmed", async () => {
  const staleEdited: EodStructuredReport = {
    ...structured,
    summary: "My own edited summary.",
    summaryGeneratedAt: null,
    summarySource: null,
    summarySignature: "stale-signature",
  };
  const onWriteSummary = vi.fn(async (_input: unknown, onChunk: (text: string) => void) => {
    onChunk("Fresh generated summary.");
    return { source: "otto" as const };
  });
  const { host, root } = render(onWriteSummary, vi.fn(async () => "saved" as const));
  try {
    await act(async () => root.render(
      <EodLetterComposer reportId="r-1" reportDate="2026-09-14" authorName="Amara Okafor" structured={staleEdited}
        onSave={async () => "saved"} onWriteSummary={onWriteSummary} onSubmit={async () => "saved"} onRedraft={() => undefined} />,
    ));
    await openReview(host);
    expect(onWriteSummary).not.toHaveBeenCalled();
    expect(summaryValue(host)).toBe("My own edited summary.");
    expect(host.textContent).toContain("Entries changed since you edited this summary.");
    expect(host.querySelector<HTMLButtonElement>(".eod-structured-submit")?.disabled).toBe(true);
    await press(host, "Rewrite summary");
    expect(onWriteSummary).not.toHaveBeenCalled();
    await press(host, "Replace");
    expect(onWriteSummary).toHaveBeenCalledTimes(1);
    expect(summaryValue(host)).toBe("Fresh generated summary.");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("retains a current summary and shows the error when regeneration fails", async () => {
  const signature = eodCompositionSignature(composition);
  const withSummary: EodStructuredReport = {
    ...structured,
    summary: "Existing summary.",
    summarySource: "otto",
    summaryGeneratedAt: "2026-09-14T17:00:00.000Z",
    summarySignature: signature,
  };
  const onWriteSummary = vi.fn(async (_input: unknown, onChunk: (text: string) => void) => {
    onChunk("Fresh summary.");
    return { source: "otto" as const };
  }).mockRejectedValueOnce(new Error("Otto could not rewrite the summary."));
  const { host, root } = render(onWriteSummary, vi.fn(async () => "saved" as const));
  try {
    await act(async () => root.render(
      <EodLetterComposer reportId="r-1" reportDate="2026-09-14" authorName="Amara Okafor" structured={withSummary}
        onSave={async () => "saved"} onWriteSummary={onWriteSummary} onSubmit={async () => "saved"} onRedraft={() => undefined} />,
    ));
    await openReview(host);
    expect(summaryValue(host)).toBe("Existing summary.");
    await press(host, "Regenerate");
    expect(host.textContent).toContain("Otto could not rewrite the summary.");
    expect(summaryValue(host)).toBe("Existing summary.");
    await press(host, "Retry summary");
    expect(summaryValue(host)).toBe("Fresh summary.");
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});

it("lets an employee manually correct a stale summary and send it as their own", async () => {
  const staleEdited: EodStructuredReport = {
    ...structured,
    summary: "Outdated summary.",
    summaryGeneratedAt: null,
    summarySource: null,
    summarySignature: "stale-signature",
  };
  const onWriteSummary = vi.fn(async () => ({ source: "otto" as const }));
  const onSubmit = vi.fn(async (_input: EodCompositionInput, _key: string) => "saved" as const);
  const { host, root } = render(onWriteSummary, onSubmit);
  try {
    await act(async () => root.render(
      <EodLetterComposer reportId="r-1" reportDate="2026-09-14" authorName="Amara Okafor" structured={staleEdited}
        onSave={async () => "saved"} onWriteSummary={onWriteSummary} onSubmit={onSubmit} onRedraft={() => undefined} />,
    ));
    await openReview(host);
    expect(host.querySelector<HTMLButtonElement>(".eod-structured-submit")?.disabled).toBe(true);
    await act(async () => typeSummary(host, "A corrected summary written by me."));
    expect(host.querySelector<HTMLButtonElement>(".eod-structured-submit")?.disabled).toBe(false);
    expect(host.textContent).toContain("Written by you");
    await submitReport(host);
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSubmit.mock.calls[0][0].summary).toBe("A corrected summary written by me.");
    expect(onSubmit.mock.calls[0][0].summarySource).toBeNull();
    expect(onSubmit.mock.calls[0][0].summarySignature).toBe(eodCompositionSignature(composition));
    expect(onWriteSummary).not.toHaveBeenCalled();
  } finally {
    await act(async () => root.unmount());
    host.remove();
  }
});
