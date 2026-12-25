import { useState } from "react";
import { MemoryModal, MemorySummary, type MemoryFact, type MemoryRecent } from "./MemorySettings";
import { PageFrame, PageHeader } from "./ui/PageFrame";

// One candidate carries a serialized instant in local_date on purpose: the API
// can hand back a SQL date as an instant, and the panel must still print a
// calendar day.
const FACTS: MemoryFact[] = [
  { id: "f1", content: "Uses Neon as the task authority for Work OS.", review_status: "candidate", fact_key: "task_authority", local_date: "2026-09-17T00:00:00.000Z", occurred_at: "2026-09-17T09:00:00.000Z" },
  { id: "f2", content: "Seeks to add substantive detail and consistency beyond an initial design direction.", review_status: "candidate", fact_key: "detail", local_date: "2026-09-17T00:00:00.000Z", occurred_at: "2026-09-17T08:30:00.000Z" },
  { id: "f3", content: "Prioritizes Windows stability before expanding the macOS port.", review_status: "candidate", fact_key: "windows_first", local_date: "2026-09-16", occurred_at: "2026-09-16T10:00:00.000Z" },
  { id: "f4", content: "Verifies that UX changes make key workflows clearer or easier to use.", review_status: "confirmed", fact_key: "ux_bar", local_date: "2026-09-16", occurred_at: "2026-09-16T11:00:00.000Z" },
  { id: "f5", content: "Wants WorkOS to provide more meaningful insights.", review_status: "confirmed", fact_key: "insights", local_date: "2026-09-15", occurred_at: "2026-09-15T10:00:00.000Z" },
  { id: "f6", content: "Prefers reviewing proposed task completions before any task status changes are made.", review_status: "confirmed", fact_key: "review_first", local_date: "2026-09-14", occurred_at: "2026-09-14T10:00:00.000Z" },
  { id: "f7", content: "Is working to make WorkOS start-of-day and end-of-day workflows easier to use.", review_status: "confirmed", fact_key: "sod_eod", local_date: "2026-09-16", occurred_at: "2026-09-16T09:00:00.000Z" },
];

const RECENT: MemoryRecent[] = [
  { id: "r1", kind: "check_in", content: "Finished the migration.", summary: "Finished the migration and verified the runner.", local_date: "2026-09-17", occurred_at: "2026-09-17T10:00:00.000Z" },
  { id: "r2", kind: "plan", content: "Ship a dependable Phase 1 workday loop.", summary: "Ship a dependable Phase 1 workday loop.", local_date: "2026-09-17", occurred_at: "2026-09-17T08:00:00.000Z" },
  { id: "r3", kind: "task_event", content: "Completed Compact the floating Otto companion.", summary: "Completed Compact the floating Otto companion.", local_date: "2026-09-16", occurred_at: "2026-09-16T17:00:00.000Z" },
  { id: "r4", kind: "evidence", content: "Desktop build verified.", summary: "Desktop build verified — packaging checks passed.", local_date: "2026-09-16", occurred_at: "2026-09-16T15:00:00.000Z" },
  { id: "r5", kind: "eod", content: "Submitted the EOD for September 16.", summary: "Submitted the EOD for September 16.", local_date: "2026-09-16", occurred_at: "2026-09-16T19:00:00.000Z" },
  { id: "r6", kind: "conversation", content: "Discussed the insights redesign.", summary: "Discussed chart density and the split layout in chat.", local_date: "2026-09-15", occurred_at: "2026-09-15T13:00:00.000Z" },
  { id: "r7", kind: "check_in", content: "Closed out the morning block.", summary: "Closed out the morning block on the runner task.", local_date: "2026-09-15", occurred_at: "2026-09-15T11:00:00.000Z" },
  { id: "r8", kind: "task_event", content: "Deferred the macOS port task.", summary: "Deferred the macOS port task to next week.", local_date: "2026-09-14", occurred_at: "2026-09-14T16:00:00.000Z" },
  { id: "r9", kind: "plan", content: "Review the ACL fix release notes.", summary: "Review the ACL fix release notes with the team.", local_date: "2026-09-14", occurred_at: "2026-09-14T09:00:00.000Z" },
  { id: "r10", kind: "evidence", content: "Installer checksum verified.", summary: "Installer checksum verified before delivery.", local_date: "2026-09-13", occurred_at: "2026-09-13T14:00:00.000Z" },
];

/** Dev-only review surface for the memory surface: the settings summary band
 * and its management modal with local review/forget, so layout and interactions
 * can be exercised without a backend. */
export default function MemoryPreview() {
  const params = new URLSearchParams(window.location.search);
  const paginated = params.has("memory-paged");
  const [facts, setFacts] = useState(() => paginated ? Array.from({ length: 121 }, (_, index): MemoryFact => ({
    ...FACTS[index < 60 ? 3 : 0], id: `page-fact-${index}`, content: `${index < 60 ? "Saved" : "Proposed"} memory ${index + 1}: review migrations before deployment.`,
    review_status: index < 60 ? "confirmed" : "candidate",
  })) : FACTS);
  const [loaded, setLoaded] = useState({ confirmed: 5, candidate: 5 });
  const [recent, setRecent] = useState(RECENT);
  const [variant, setVariant] = useState<"populated" | "empty">("populated");
  const [open, setOpen] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const empty = variant === "empty";
  const totals = { confirmed: facts.filter(fact => fact.review_status === "confirmed").length, candidate: facts.filter(fact => fact.review_status === "candidate").length };
  const shown = paginated ? (["confirmed", "candidate"] as const).flatMap(status => facts.filter(fact => fact.review_status === status).slice(0, loaded[status])) : facts;
  const paging = paginated && !empty ? Object.fromEntries((["confirmed", "candidate"] as const).map(status => [status, {
    total: totals[status], hasMore: loaded[status] < totals[status], loading: false,
    error: params.has("memory-page-fail") ? "More memories could not be loaded. Please retry." : null,
    onLoadMore: () => { if (!params.has("memory-page-fail")) setLoaded(current => ({ ...current, [status]: current[status] + 5 })); },
  }])) as NonNullable<Parameters<typeof MemoryModal>[0]["factPaging"]> : undefined;
  return <div className="workspace preview-workspace"><PageFrame><PageHeader title="Settings" note="September 17" />
    <main className="page">
      <div className="insight-brief panel" style={{ padding: 16, marginBottom: 16 }}>
        <p className="insight-empty-note">Memory surface states:</p>
        <div style={{ display: "flex", flexWrap: "wrap", gap: 8, marginTop: 10 }}>
          {(["populated", "empty"] as const).map((entry) => <button
            key={entry}
            type="button"
            aria-pressed={variant === entry}
            onClick={() => setVariant(entry)}
            style={{
              minHeight: 34, border: "1px solid var(--ui-rule)", borderRadius: 9, padding: "6px 12px",
              background: variant === entry ? "var(--ui-text)" : "transparent",
              color: variant === entry ? "var(--ui-sheet)" : "var(--ui-text)",
              fontWeight: variant === entry ? 600 : 500,
            }}
          >{entry === "populated" ? "Populated" : "Empty"}</button>)}
          <button
            type="button"
            onClick={() => setOpen(true)}
            style={{ minHeight: 34, border: "1px solid var(--ui-rule)", borderRadius: 9, padding: "6px 12px", background: "transparent", color: "var(--ui-text)", fontWeight: 500 }}
          >Open modal</button>
        </div>
      </div>
      <MemorySummary
        facts={empty ? [] : facts}
        factTotals={empty ? { confirmed: 0, candidate: 0 } : totals}
        loading={false}
        error={null}
        onOpen={() => setOpen(true)}
        onRetry={() => undefined}
      />
    </main>
    {open && <MemoryModal
      facts={empty ? [] : shown}
      factPaging={paging}
      recent={empty ? [] : recent}
      busy={busy}
      error={error}
      onReview={async (id, status) => {
        setBusy(true);
        setError(null);
        const delay = Math.min(5000, Math.max(0, Number(params.get("memory-delay")) || 0));
        if (delay) await new Promise((resolve) => setTimeout(resolve, delay));
        if (params.has("memory-fail")) {
          setError("That fact could not be updated. Try again.");
          setBusy(false);
          return false;
        }
        setFacts((current) => {
          const updated = current.map((fact) => fact.id === id ? { ...fact, review_status: status } : fact);
          return params.has("memory-arrival") && !updated.some((fact) => fact.id === "new-proposal")
            ? [{ id: "new-proposal", content: "New proposed fact.", review_status: "candidate", fact_key: "new", local_date: "2026-09-18", occurred_at: "2026-09-18T09:00:00.000Z" }, ...updated]
            : updated;
        });
        setBusy(false);
        return true;
      }}
      onForget={(id) => {
        setFacts((current) => current.filter((fact) => fact.id !== id));
        setRecent((current) => current.filter((entry) => entry.id !== id));
      }}
      onClose={() => setOpen(false)}
    />}
  </PageFrame></div>;
}
