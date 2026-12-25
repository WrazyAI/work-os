import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQuery, useQueryClient, type Query } from "@tanstack/react-query";
import { currentPayrollWindowForDate } from "@wrazy/work-os-shared/payroll/window";
import type { PayrollAuditFilters, PayrollAuditPage, PayrollAuditRow, PayrollReviewStatus } from "@wrazy/work-os-shared/payroll/contracts";
import { ADMIN_STALE_MS, todayIso } from "../data";
import { AUDIT_PAGE_SIZE, desktopPayroll, desktopPayrollKey } from "./api";
import { NewPayrollAudit, type StartedAudit } from "./NewPayrollAudit";
import { PayrollAuditDetail } from "./PayrollAuditDetail";
import type { PayrollDeleteStage } from "./PayrollDeleteControl";
import { PayrollRegister } from "./PayrollRegister";
import { pageScroller, useKept, useKeptRef, useSection, type SectionMemory } from "../sectionMemory";
import "../dispatch.css";
import "../docket.css";
import "./payroll.css";

export function defaultPayDate() {
  return currentPayrollWindowForDate(todayIso()).payDate;
}

type Selection = StartedAudit & {
  /** The audit's slot on the open page. Kept so that next and previous still
   * mean the neighbours after a decision moves the audit out of the filter. */
  at: number;
  arrive: "back" | "previous" | "next";
};
/** `figures` is set while the rows on screen still belong to another search or
 * period. Their count and approved total would be wrong for the new one. */
export type AuditView = PayrollAuditPage & { figures?: "pending" };

const scopeOf = (key: readonly unknown[]) => JSON.stringify([key.at(-5), key.at(-3), key.at(-2)]);

/** The retained-audit history is the companion's single payroll page: one row
 * per audit window across every pay period. The browser workspace also keeps a
 * pay-period roster, but the two lists answer the same question for a desktop
 * operator, so the companion drops the duplicate view and its view toggle.
 *
 * This component owns the filters, the place in the list and the open audit;
 * they outlive a visit to a report, so returning lands where the reader was. */
export default function PayrollPage({ organizationId, userId, memory }: {
  organizationId: string; userId: string; memory?: SectionMemory;
}) {
  const { slot: kept, returning } = useSection(memory);
  const [newAudit, setNewAudit] = useState(false);
  const [selection, setSelection] = useKept<Selection | null>(kept, "selection", null);
  const [left] = useState(returning ? selection : null);
  const [section, setSection] = useKept(kept, "section", "payroll-hours");
  const [cursors, setCursors] = useKept<(string | null)[]>(kept, "cursors", [null]);
  const [search, setSearch] = useKept(kept, "search", "");
  const [query, setQuery] = useState(search.trim());
  const [status, setStatus] = useKept<PayrollReviewStatus | "">(kept, "status", "");
  const [period, setPeriod] = useKept(kept, "period", { from: "", through: "" });
  const [armed, setArmed] = useState<{ reviewId: string; stage: Exclude<PayrollDeleteStage, 0> } | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [walking, setWalking] = useState(false);
  const [walkError, setWalkError] = useState<string | null>(null);
  const place = useKeptRef<{ top: number; reviewId: string; moved?: boolean } | null>(kept, "place", null);
  const cursor = cursors.at(-1) ?? null;
  const api = desktopPayroll(organizationId);
  const keys = desktopPayrollKey(organizationId, userId);
  const cache = useQueryClient();
  useEffect(() => {
    const timer = setTimeout(() => setQuery(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);
  const filters: PayrollAuditFilters = {
    q: query || null, status: status || null, from: period.from || null, through: period.through || null,
  };
  const pageQuery = (at: string | null) => ({
    queryKey: [...keys, "audits", query, status, period.from, period.through, at] as const,
    queryFn: ({ signal }: { signal: AbortSignal }): Promise<AuditView> => api.audits(filters, at, signal),
    staleTime: ADMIN_STALE_MS,
    retry: false as const,
  });
  const auditKey = pageQuery(cursor).queryKey;
  const audits = useQuery({
    ...pageQuery(cursor),
    // Hold the rows while the next ones load, so a filter never blanks the page.
    placeholderData: (previous: AuditView | undefined, last: Query<AuditView> | undefined) => previous && last
      ? scopeOf(last.queryKey) === scopeOf(auditKey) ? previous : { ...previous, figures: "pending" as const }
      : undefined,
  });
  const page = audits.data;
  const rows = page?.items ?? [];
  // Servers from before the total existed: read every approved page instead of
  // adding up whatever happens to be on screen.
  const needsTotal = Boolean(page && !page.figures && page.approvedMinutes === undefined && page.counts.approved);
  const approvedTotal = useQuery({
    queryKey: [...keys, "approved-minutes", query, period.from, period.through],
    queryFn: ({ signal }) => api.approvedMinutes({ ...filters, status: null }, signal),
    enabled: needsTotal, staleTime: ADMIN_STALE_MS, retry: false,
  });
  const approvedMinutes = !page || page.figures ? null
    : page.approvedMinutes ?? (page.counts.approved ? approvedTotal.data ?? null : 0);

  const toFirstPage = () => { setCursors([null]); setArmed(null); setDeleteError(null); };
  const clearFilters = () => {
    setSearch(""); setQuery(""); setStatus(""); setPeriod({ from: "", through: "" });
    toFirstPage();
  };

  const openAudit = (row: PayrollAuditRow, at: number, arrive: Selection["arrive"] = "back") => {
    setSelection({ reviewId: row.reviewId, personId: row.personId, name: row.displayName, payDate: row.payDate, window: row.window, at, arrive });
  };
  // Where the reader was: remembered on the way in, restored on the way out.
  const reading = selection !== null;
  const arriving = useRef(returning);
  useLayoutEffect(() => {
    // An audit reopened from memory keeps the place it was left at.
    const reopened = arriving.current;
    arriving.current = false;
    if (reading) { if (!reopened) pageScroller().scrollTop = 0; return; }
    const back = place.current;
    if (!back) return;
    place.current = null;
    pageScroller().scrollTop = back.top;
    const opener = document.querySelector<HTMLElement>(`[data-audit-open="${CSS.escape(back.reviewId)}"]`);
    // The remembered offset belongs to the audit first opened, not to one walked to.
    if (back.moved) opener?.closest("tr")?.scrollIntoView({ block: "center" });
    opener?.focus({ preventScroll: true });
  }, [place, reading]);

  const found = selection ? rows.findIndex((row) => row.reviewId === selection.reviewId) : -1;
  const slot = found >= 0 ? found : selection?.at ?? 0;
  const settled = Boolean(page) && !audits.isPlaceholderData && !walking;
  const after = found >= 0 ? slot + 1 : slot;
  // Leaving the report abandons a page still loading, so it cannot reopen one.
  const walkTurn = useRef(0);
  async function walk(step: 1 | -1) {
    if (!page || !settled) return;
    setWalkError(null);
    const target = step === 1 ? after : slot - 1;
    const inPage = rows[target];
    if (inPage) { openAudit(inPage, target, step === 1 ? "next" : "previous"); return; }
    const next = step === 1 ? page.nextCursor ? [...cursors, page.nextCursor] : null : cursors.length > 1 ? cursors.slice(0, -1) : null;
    if (!next) return;
    const turn = ++walkTurn.current;
    setWalking(true);
    try {
      const list = await cache.fetchQuery(pageQuery(next.at(-1) ?? null));
      if (turn !== walkTurn.current) return;
      const at = step === 1 ? 0 : list.items.length - 1;
      const row = list.items[at];
      if (!row) return;
      setCursors(next);
      openAudit(row, at, step === 1 ? "next" : "previous");
    } catch (issue) {
      if (turn === walkTurn.current) setWalkError((issue as Error).message || "The next audits could not be loaded.");
    } finally { if (turn === walkTurn.current) setWalking(false); }
  }

  async function removeAudit(row: PayrollAuditRow) {
    await api.deleteAudit(row.reviewId, crypto.randomUUID());
    cache.setQueryData<AuditView>(auditKey, (current) => current ? {
      ...current,
      items: current.items.filter((item) => item.reviewId !== row.reviewId),
      total: Math.max(0, current.total - 1),
      counts: { ...current.counts, [row.status]: Math.max(0, (current.counts[row.status] ?? 1) - 1) },
    } : current);
    void cache.invalidateQueries({ queryKey: keys });
    if (rows.length === 1 && cursors.length > 1) setCursors((current) => current.slice(0, -1));
  }

  function cancelDelete() {
    if (deletingId) return;
    setArmed(null);
    setAnnouncement("Delete canceled.");
  }

  async function advanceDelete(row: PayrollAuditRow) {
    if (deletingId) return;
    setDeleteError(null);
    if (!armed || armed.reviewId !== row.reviewId) {
      setArmed({ reviewId: row.reviewId, stage: 1 });
      setAnnouncement("Trash selected. Activate again to choose Delete.");
      return;
    }
    if (armed.stage === 1) {
      setArmed({ reviewId: row.reviewId, stage: 2 });
      setAnnouncement("Delete armed. Activate again to confirm.");
      return;
    }
    const index = rows.findIndex((item) => item.reviewId === row.reviewId);
    setDeletingId(row.reviewId);
    setAnnouncement(`Deleting audit for ${row.displayName}.`);
    try {
      await removeAudit(row);
      setArmed(null);
      setAnnouncement("Audit deleted. Its record is kept until its storage period ends.");
      requestAnimationFrame(() => {
        const triggers = [...document.querySelectorAll<HTMLButtonElement>("[data-payroll-delete-trigger]")];
        triggers[Math.min(index, triggers.length - 1)]?.focus();
      });
    } catch (issue) {
      setDeleteError((issue as Error).message || "The audit could not be deleted.");
      setArmed({ reviewId: row.reviewId, stage: 2 });
      setAnnouncement("The audit could not be deleted.");
    } finally {
      setDeletingId(null);
    }
  }

  if (selection) return <PayrollAuditDetail
    key={selection.reviewId}
    organizationId={organizationId} userId={userId}
    reviewId={selection.reviewId} personId={selection.personId} name={selection.name}
    payDate={selection.payDate} window={selection.window}
    section={section} onSection={setSection}
    arrive={selection.arrive}
    onGone={selection === left ? () => setSelection(null) : undefined}
    walk={page && !page.figures ? {
      position: found >= 0 ? (cursors.length - 1) * AUDIT_PAGE_SIZE + found + 1 : null,
      total: page.total,
      error: walkError,
      previous: settled && (slot > 0 || cursors.length > 1),
      next: settled && (after < rows.length || Boolean(page.nextCursor)),
      step: (direction) => void walk(direction),
    } : null}
    onBack={() => {
      // Walking may have moved on: come back to the audit just read.
      place.current = place.current && { ...place.current, reviewId: selection.reviewId, moved: place.current.moved || place.current.reviewId !== selection.reviewId };
      walkTurn.current += 1;
      setWalking(false);
      setWalkError(null);
      setSelection(null);
    }} />;

  return <>
    <PayrollRegister
      page={page}
      pending={audits.isPending}
      settling={audits.isPlaceholderData}
      error={audits.error}
      approvedMinutes={approvedMinutes}
      approvedError={needsTotal && approvedTotal.isError}
      onRetry={() => { void audits.refetch(); if (approvedTotal.isError) void approvedTotal.refetch(); }}
      search={search} onSearch={(value) => { setSearch(value); toFirstPage(); }}
      query={query}
      status={status} onStatus={(value) => { setStatus(value); toFirstPage(); }}
      period={period} onPeriod={(value) => { setPeriod(value); toFirstPage(); }}
      onClear={clearFilters}
      onOpen={(row, at) => {
        place.current = { top: pageScroller().scrollTop, reviewId: row.reviewId };
        setSection("payroll-hours");
        setArmed(null);
        openAudit(row, at);
      }}
      onNewAudit={() => setNewAudit(true)}
      pageIndex={cursors.length - 1}
      onPage={(step) => {
        const next = page?.nextCursor;
        if (step === -1) setCursors((current) => current.slice(0, -1));
        else if (next) setCursors((current) => [...current, next]);
      }}
      armed={armed} deletingId={deletingId} deleteError={deleteError} announcement={announcement}
      onDelete={(row) => void advanceDelete(row)} onCancelDelete={cancelDelete}
    />
    {newAudit ? <NewPayrollAudit organizationId={organizationId} userId={userId} onClose={() => setNewAudit(false)} onOpen={(audit, started) => {
      place.current = { top: started ? 0 : pageScroller().scrollTop, reviewId: audit.reviewId };
      setNewAudit(false);
      setSection("payroll-hours");
      if (started) setCursors([null]);
      setSelection({ ...audit, at: 0, arrive: "back" });
    }} /> : null}
  </>;
}
