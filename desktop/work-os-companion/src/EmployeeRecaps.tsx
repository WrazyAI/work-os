import { useMemo, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, Pencil } from "lucide-react";
import { adminRecapDayKey, adminRecapMatches, adminRecapStatusKey, groupAdminRecaps, sortAdminRecaps, type AdminRecapRow } from "@wrazy/work-os-shared/admin-recap-ledger";
import { isEmployeeReviewedRecap } from "@wrazy/work-os-shared/recap-review";
import { todayIso } from "./admin/data";
import { RANGE_OPTIONS, rangeFrom, RecapLedgerView, RecapReading, RecapSummary, toRecapRow, useRecapReading, type RecapLedgerFilters, type RecapWindowEvidence } from "./admin/RecapLedger";
import { ApiRequestError } from "./api";
import { workOsKeys } from "./queryClient";
import type { ActivityInterval, RecapEvidenceData } from "./types";
import { Button } from "./ui/Button";
import { decideActivityIntervalReview, useRecapEvidenceQuery, useRecapLedgerQuery } from "./workOsQueries";
import "./employee-recaps.css";

const RANGE_DAYS: Record<RecapLedgerFilters["range"], number> = { "30": 30, "7": 7, today: 1 };
const NO_FILTERS: RecapLedgerFilters = { search: "", personId: "", status: "all", range: "30" };
const OFF = { state: "off", capped: false } as const;

/** Tasks & Recaps, Recaps: the person's own recaps, each opening on everything
 * recorded in its window, with the review where the evidence is. */
export default function EmployeeRecaps({ date, enabled = true, recapId, onRecap, onRecapSaved }: {
  /** The current workday, or null before it loads. */
  date: string | null;
  enabled?: boolean;
  recapId: string | null;
  onRecap: (recapId: string | null) => void;
  /** Starts the next-step suggestions every approved recap gets. */
  onRecapSaved?: (interval: { id: string; label: string }) => void;
}) {
  const today = date ?? todayIso();
  const [filters, setFilters] = useState(NO_FILTERS);
  const ledger = useRecapLedgerQuery({ enabled, date, days: RANGE_DAYS[filters.range] });
  const evidence = useRecapEvidenceQuery({ enabled, intervalId: recapId });
  const found = evidence.data?.interval.id === recapId ? evidence.data : undefined;

  const rows = useMemo(() => sortAdminRecaps((ledger.data ?? []).filter((row) => row.generationStatus === "ready").map(ownRow)), [ledger.data]);
  const visible = useMemo(() => groupAdminRecaps(rows.filter((row) => adminRecapMatches(row, filters))).flatMap((group) => group.items), [filters, rows]);
  const awaiting = useMemo(() => rows.filter((row) => adminRecapStatusKey(row) === "awaiting" && adminRecapMatches(row, { ...filters, status: "all" })).length, [filters, rows]);
  // A linked recap can be older than the range. It opens without joining the list.
  const listed = ledger.data?.find((row) => row.id === recapId);
  const interval = listed && found && (found.interval.reviewVersion ?? 0) > (listed.reviewVersion ?? 0) ? found.interval : listed ?? found?.interval ?? null;
  const selected = interval ? ownRow(interval) : null;

  const reading = useRecapReading(visible, recapId, onRecap);
  const updateFilters = (patch: Partial<RecapLedgerFilters>) => {
    const next = { ...filters, ...patch };
    setFilters(next);
    if (!recapId) return;
    // The panel never reads out a recap the filters have just hidden.
    const day = selected ? adminRecapDayKey(selected) : "";
    if (!selected || !adminRecapMatches(selected, next) || day < rangeFrom(today, next.range) || day > today) onRecap(null);
  };

  const paused = ledger.isPending && ledger.fetchStatus === "paused";
  const range = RANGE_OPTIONS.find((option) => option.value === filters.range)!.label;
  const gone = evidence.error instanceof ApiRequestError && evidence.error.status === 404;
  const whole: RecapWindowEvidence = {
    status: found ? "ready" : evidence.isError ? "failed" : "loading",
    recorded: found?.recorded ?? [],
    github: found?.sources.github ?? OFF,
    ghl: found?.sources.ghl ?? OFF,
    onRetry: () => void evidence.refetch(),
  };
  // An unsent correction waits while another recap is read.
  const drafts = useRef(new Map<string, string>());

  return (
    <main className="page employee-recaps">
      <div className="dk" data-layout="list">
        <RecapLedgerView
          own
          rows={rows}
          people={[]}
          selected={selected}
          selectedId={recapId}
          selectedLoading={!selected && (ledger.isPending || evidence.isFetching)}
          selectedError={!selected && evidence.isError && !gone ? evidence.error.message : null}
          onSelectedRetry={() => void evidence.refetch()}
          renderReading={(recap) => (
            <RecapReading
              key={recap.id}
              recap={recap}
              own
              pictures="own"
              window={whole}
              review={interval && !isEmployeeReviewedRecap(interval.reviewStatus, interval.reviewSource) && interval.generationStatus === "ready"
                ? <RecapReview interval={interval} drafts={drafts.current} onSaved={onRecapSaved} /> : null}
            />
          )}
          today={today}
          filters={filters}
          banner={<RecapSummary
            own
            total={ledger.data ? visible.length : null}
            awaiting={awaiting}
            range={range}
            pressed={filters.status === "awaiting"}
            busy={ledger.isPending}
            onAwaiting={() => updateFilters({ status: filters.status === "awaiting" ? "all" : "awaiting" })}
          />}
          period={range.toLowerCase()}
          loading={ledger.isPending && !paused}
          error={paused ? "You’re offline. Recaps will load when the connection returns." : ledger.isLoadingError ? ledger.error.message : null}
          stale={ledger.isRefetchError ? "Couldn’t refresh your recaps. You’re seeing the last ones that loaded." : null}
          onFilters={updateFilters}
          onSelect={onRecap}
          onClose={reading.close}
          onPrev={reading.previous}
          onNext={reading.next}
          onRetry={() => void ledger.refetch()}
        />
      </div>
    </main>
  );
}

function ownRow(interval: ActivityInterval): AdminRecapRow {
  return toRecapRow({ ...interval, personId: "", personName: null });
}

function RecapReview({ interval, drafts, onSaved }: {
  interval: ActivityInterval;
  drafts: Map<string, string>;
  onSaved?: (interval: { id: string; label: string }) => void;
}) {
  const client = useQueryClient();
  const [note, setNote] = useState(() => drafts.get(interval.id) ?? "");
  const [writing, setWriting] = useState(() => drafts.has(interval.id));
  const [saving, setSaving] = useState<"confirm" | "amend" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const edit = (value: string) => {
    setNote(value);
    if (value.trim()) drafts.set(interval.id, value); else drafts.delete(interval.id);
  };
  const decide = async (action: "confirm" | "amend") => {
    if (saving) return;
    setSaving(action);
    setError(null);
    try {
      const result = await decideActivityIntervalReview(interval.id, action, action === "amend" ? note.trim() : undefined, interval.reviewVersion);
      // The saved answer shows even when the reads below fail, so the same
      // review is never offered twice.
      const merge = (row: ActivityInterval): ActivityInterval => (row.id === interval.id ? { ...row, ...result.interval } : row);
      client.setQueriesData<ActivityInterval[]>({ queryKey: workOsKeys.recapLedger() }, (rows) => rows?.map(merge));
      client.setQueryData<RecapEvidenceData>(workOsKeys.recapEvidence(interval.id), (data) => data && { ...data, interval: merge(data.interval) });
      drafts.delete(interval.id);
      onSaved?.({ id: interval.id, label: interval.label });
    } catch (value) {
      setError(value instanceof Error ? value.message : "The recap could not be saved.");
    }
    // Either way the record may have moved, so both reads come from the server
    // before the buttons work again.
    await Promise.allSettled([
      client.invalidateQueries({ queryKey: workOsKeys.recaps() }),
      client.invalidateQueries({ queryKey: workOsKeys.recapEvidence(interval.id) }),
    ]);
    setSaving(null);
  };
  return (
    <section className="employee-recap-review" aria-label="Review this recap">
      {writing ? <>
        <label htmlFor={`recap-note-${interval.id}`}>What did the recap miss or get wrong?</label>
        <textarea id={`recap-note-${interval.id}`} rows={3} maxLength={4000} autoFocus value={note} disabled={saving !== null} onChange={(event) => edit(event.target.value)} />
        <div className="employee-recap-review-actions">
          <Button kind="confirm" busy={saving === "amend"} disabled={!note.trim()} onClick={() => void decide("amend")}>{saving === "amend" ? "Saving…" : "Send note"}</Button>
          <Button kind="quiet" disabled={saving !== null} onClick={() => { edit(""); setWriting(false); setError(null); }}>Cancel</Button>
        </div>
      </> : (
        <div className="employee-recap-review-actions">
          <Button kind="confirm" icon={Check} busy={saving === "confirm"} onClick={() => void decide("confirm")}>{saving === "confirm" ? "Saving…" : "Looks right"}</Button>
          <Button icon={Pencil} disabled={saving !== null} onClick={() => setWriting(true)}>Add or correct</Button>
        </div>
      )}
      {error ? <p className="employee-recap-review-error" role="alert">{error}</p> : null}
    </section>
  );
}
