// @vitest-environment happy-dom
import { act, useState, type ComponentProps } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { EodStructuredComposer } from "./EodStructuredComposer";
import { eodCompositionSignature, normalizeEodStructuredReport, type EodCompositionInput, type EodStructuredReport } from "./eodStructured";

type ComposerProps = ComponentProps<typeof EodStructuredComposer>;

const composition = { completed: ["Shipped the handoff"], inProgress: ["Review is open"], next: ["Send the note"] };
const structured: EodStructuredReport = {
  version: 1, summary: "", summaryGeneratedAt: null, summarySource: null, summarySignature: null,
  ...composition,
  suggestions: { completed: [], inProgress: [], next: [] },
  evidence: [], loomUrl: null, preparedAt: "2026-11-25T16:50:00.000Z", source: "scheduled",
};

/** The production parent: a save stores the cleaned report and hands the
 * stored copy straight back as the `structured` prop. */
function Parent({ initial, save, ...rest }: { initial: EodStructuredReport; save?: (input: EodCompositionInput) => void } & Partial<ComposerProps>) {
  const [report, setReport] = useState(initial);
  return <EodStructuredComposer reportId="r-1" structured={report}
    onSave={async (input) => {
      save?.(input);
      setReport((current) => normalizeEodStructuredReport({ ...current, ...input }));
      return "saved";
    }}
    onWriteSummary={async () => { throw new Error("The summary is unavailable."); }}
    onSubmit={async () => "saved"} onRedraft={() => undefined} {...rest} />;
}

let host: HTMLElement;
let root: Root;
beforeEach(() => {
  vi.useFakeTimers();
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.createElement("div");
  document.body.append(host);
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  vi.useRealTimers();
  vi.unstubAllGlobals();
  document.body.innerHTML = "";
});

const line = (index: number) => host.querySelector<HTMLTextAreaElement>(`textarea[aria-label="Completed line ${index}"]`);
const button = (label: string) => [...host.querySelectorAll("button")].find((node) => node.textContent?.trim() === label);
const press = (label: string) => act(async () => { expect(button(label), `button "${label}"`).toBeDefined(); button(label)?.click(); });
const settle = () => act(async () => { await vi.advanceTimersByTimeAsync(1500); });
const type = (field: HTMLTextAreaElement | null, value: string) => act(async () => {
  Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, "value")?.set?.call(field, value);
  field?.dispatchEvent(new Event("input", { bubbles: true }));
});
const enter = (field: HTMLTextAreaElement | null) => act(async () => {
  field?.dispatchEvent(new KeyboardEvent("keydown", { bubbles: true, key: "Enter" }));
});

it("keeps an added blank line and its focus after autosave", async () => {
  await act(async () => root.render(<Parent initial={structured} />));
  await press("Add a line");
  expect(document.activeElement).toBe(line(2));
  await settle();
  expect(line(2)).not.toBeNull();
  expect(document.activeElement).toBe(line(2));
  await type(line(2), "Wrote the audit");
  await settle();
  expect(line(2)?.value).toBe("Wrote the audit");
});

it("keeps the line opened with Enter after an edit autosaves", async () => {
  const save = vi.fn();
  await act(async () => root.render(<Parent initial={structured} save={save} />));
  await type(line(1), "Shipped the handoff checklist");
  await enter(line(1));
  await settle();
  expect(save).toHaveBeenCalled();
  expect(line(2)).not.toBeNull();
  expect(document.activeElement).toBe(line(2));
});

it("does not trim what the employee is still typing", async () => {
  await act(async () => root.render(<Parent initial={structured} />));
  await type(line(1), "Reviewed the ");
  await settle();
  expect(line(1)?.value).toBe("Reviewed the ");
  await type(line(1), "First\nSecond");
  await settle();
  expect(line(1)?.value).toBe("First\nSecond");
});

it("still takes a genuinely different saved report", async () => {
  let replace!: (report: EodStructuredReport) => void;
  function Refreshing() {
    const [report, setReport] = useState(structured);
    replace = setReport;
    return <EodStructuredComposer reportId="r-1" structured={report} onSave={async () => "saved"}
      onWriteSummary={async () => ({ source: "otto" })} onSubmit={async () => "saved"} onRedraft={() => undefined} />;
  }
  await act(async () => root.render(<Refreshing />));
  await act(async () => replace({ ...structured, completed: ["Rebuilt from the record"] }));
  expect(line(1)?.value).toBe("Rebuilt from the record");
});

it("keeps conflicting text available until it is restored or dismissed", async () => {
  const conflict = Object.assign(new Error("The report changed."), { status: 409 });
  let failing = true;
  let finishReload!: () => void;
  const reload = vi.fn(() => new Promise<void>((resolve) => { finishReload = resolve; }));
  function Conflicted() {
    const [report, setReport] = useState(structured);
    return <EodStructuredComposer reportId="r-1" structured={report}
      onSave={async (input) => {
        if (failing) { failing = false; throw conflict; }
        setReport((current) => normalizeEodStructuredReport({ ...current, ...input }));
        return "saved";
      }}
      onWriteSummary={async () => ({ source: "otto" })} onSubmit={async () => "saved"}
      onRedraft={() => undefined} onReload={reload} />;
  }
  await act(async () => root.render(<Conflicted />));
  await type(line(1), "My unsaved words");
  await settle();
  await press("Reload report");
  expect(host.textContent).not.toContain("The saved report is loaded");
  await act(async () => finishReload());
  expect(host.textContent).toContain("The saved report is loaded");
  await type(line(1), "Another edit");
  await settle();
  expect(button("Restore my text")).toBeDefined();
  await press("Restore my text");
  expect(line(1)?.value).toBe("My unsaved words");
  expect(button("Restore my text")).toBeUndefined();
});

it("lets the employee write the summary when Otto cannot", async () => {
  const submit = vi.fn(async (_input: EodCompositionInput, _key: string) => "saved" as const);
  await act(async () => root.render(<Parent initial={structured} onSubmit={submit} />));
  await press("Review");
  expect(host.textContent).toContain("The summary is unavailable.");
  const summary = () => host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Summary"]');
  expect(summary()).not.toBeNull();
  await type(summary(), "I closed the handoff.");
  expect(host.querySelector<HTMLButtonElement>(".eod-guided-submit")?.disabled).toBe(false);
  await press("Submit for review");
  await press("Send report");
  expect(submit.mock.calls[0]?.[0]).toMatchObject({ summary: "I closed the handoff.", summarySource: null });
});

it("keeps an own summary after an entry changes without rewriting it", async () => {
  const write = vi.fn(async () => ({ source: "otto" as const }));
  await act(async () => root.render(<Parent onWriteSummary={write} initial={{
    ...structured, summary: "My own words.", summarySignature: eodCompositionSignature(composition),
  }} />));
  await type(line(1), "Shipped the handoff and the audit");
  await press("Review");
  expect(host.querySelector<HTMLButtonElement>(".eod-guided-submit")?.disabled).toBe(true);
  await press("Keep my summary");
  expect(host.querySelector<HTMLButtonElement>(".eod-guided-submit")?.disabled).toBe(false);
  expect(host.querySelector<HTMLTextAreaElement>('textarea[aria-label="Summary"]')?.value).toBe("My own words.");
  expect(write).not.toHaveBeenCalled();
});

it("says the reload failed and still offers the kept text", async () => {
  await act(async () => root.render(<Parent initial={structured}
    onSave={async () => { throw Object.assign(new Error("The report changed."), { status: 409 }); }}
    onReload={async () => { throw new Error("offline"); }} />));
  await type(line(1), "My unsaved words");
  await settle();
  await press("Reload report");
  expect(host.textContent).toContain("could not be loaded again");
  expect(host.textContent).not.toContain("The saved report is loaded");
  await press("Restore my text");
  expect(line(1)?.value).toBe("My unsaved words");
});

it("never lets an edit made during a reload overwrite the newer saved report", async () => {
  let finishReload!: () => void;
  const save = vi.fn(async (_input: EodCompositionInput) => "saved" as const);
  save.mockRejectedValueOnce(Object.assign(new Error("The report changed."), { status: 409 }));
  function Reloading() {
    const [report, setReport] = useState(structured);
    return <EodStructuredComposer reportId="r-1" structured={report} onSave={save}
      onWriteSummary={async () => ({ source: "otto" })} onSubmit={async () => "saved"} onRedraft={() => undefined}
      onReload={() => new Promise<void>((resolve) => {
        finishReload = () => { setReport({ ...structured, completed: ["Newer words from my other device"] }); resolve(); };
      })} />;
  }
  await act(async () => root.render(<Reloading />));
  await type(line(1), "My unsaved words");
  await settle();
  await press("Reload report");
  expect(line(1)?.readOnly).toBe(true);
  await type(line(1), "Typed too early");
  await act(async () => finishReload());
  await settle();
  expect(line(1)?.value).toBe("Newer words from my other device");
  expect(line(1)?.readOnly).toBe(false);
  expect(save).toHaveBeenCalledTimes(1);
  await press("Restore my text");
  expect(line(1)?.value).toBe("My unsaved words");
});
