// @vitest-environment happy-dom
import { act } from "react";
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

function render(onWriteSummary: ReturnType<typeof vi.fn>, onSubmit: ReturnType<typeof vi.fn>) {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  const host = document.createElement("div");
  document.body.append(host);
  const root = createRoot(host);
  return { host, root, onWriteSummary, onSubmit };
}

it("keeps Submit available without a summary and writes it at submit time", async () => {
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
    const submit = host.querySelector<HTMLButtonElement>(".eod-structured-submit");
    expect(submit).not.toBeNull();
    expect(submit?.disabled).toBe(false);

    await act(async () => {
      submit?.click();
      await Promise.resolve();
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

    expect(onWriteSummary).toHaveBeenCalledTimes(1);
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
    const submit = host.querySelector<HTMLButtonElement>(".eod-structured-submit");
    expect(submit?.disabled).toBe(false);

    await act(async () => {
      submit?.click();
      await Promise.resolve();
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

    expect(onWriteSummary).toHaveBeenCalledTimes(1);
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
    const submit = host.querySelector<HTMLButtonElement>(".eod-structured-submit");
    await act(async () => {
      submit?.click();
      await Promise.resolve();
    });

    const changed = { ...structured, completed: ["A different draft line"] };
    await act(async () => {
      root.render(<EodStructuredComposer {...props} structured={changed} />);
      await Promise.resolve();
    });
    expect(host.querySelector<HTMLInputElement>('input[aria-label="Completed line 1"]')?.value).toBe("Shipped the handoff");

    await act(async () => {
      release();
      await pending;
      await Promise.resolve();
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

    expect(onSubmit).toHaveBeenCalledTimes(1);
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
    const submit = host.querySelector<HTMLButtonElement>(".eod-structured-submit");
    await act(async () => {
      submit?.click();
      await Promise.resolve();
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 0)); });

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
    const submit = host.querySelector<HTMLButtonElement>(".eod-structured-submit");
    await act(async () => {
      submit?.click();
      await Promise.resolve();
    });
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
