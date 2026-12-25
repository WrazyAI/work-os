import { useEffect, useMemo, useRef, type KeyboardEvent } from "react";
import { useInfiniteQuery } from "@tanstack/react-query";
import { ArrowUpRight, ChevronLeft, ChevronRight } from "lucide-react";
import { isUnreviewedRecap } from "@wrazy/work-os-shared/recap-review";
import {
  adminRecapDayKey,
  adminRecapDayLabel,
  adminRecapMatches,
  adminRecapStatusLabel,
  groupAdminRecaps,
  type AdminRecapRow,
  type AdminRecapStatusFilter,
} from "@wrazy/work-os-shared/admin-recap-ledger";
import { adminKeys, ADMIN_STALE_MS, fetchAdminIntervals, todayIso } from "./data";
import { PersonPrint } from "./DispatchArt";
import { EvidencePrint } from "./EvidenceArt";
import { CasefileSkeleton, EVIDENCE_NARROW, EvidenceEmpty } from "./EvidenceCasefile";
import { useQueueSelection } from "./EvidenceParts";
import { ExitMotion } from "./ExitMotion";
import { EvidenceLine, RecapReading, toneClass, toRecapRow } from "./RecapLedger";
import { useKept, useSection, type SectionMemory } from "./sectionMemory";
import { AdminButton, Drawer, Notice } from "./ui";

export const RECAP_STATUS_OPTIONS: Array<{ value: AdminRecapStatusFilter; label: string }> = [
  { value: "all", label: "All statuses" },
  { value: "awaiting", label: "Awaiting review" },
  { value: "confirmed", label: "Confirmed" },
  { value: "amended", label: "Corrected" },
  { value: "auto", label: "Auto-approved" },
];

const PAGE_SIZE = 100;

/** What the recap's state means for the reader: a recap that is not ready says
 * so instead of borrowing a review status. */
function stateLabel(recap: AdminRecapRow) {
  if (!recap.generationStatus || recap.generationStatus === "ready") return adminRecapStatusLabel(recap);
  return recap.generationStatus === "preparing" ? "Preparing" : recap.generationStatus === "failed" ? "Not generated" : "Unavailable";
}

export default function EvidenceRecaps({ personId, from, to, search, status, selectedId, filtered, onSelect, onClear, onOpenRecords, memory }: {
  personId: string;
  from: string;
  to: string;
  search: string;
  status: AdminRecapStatusFilter;
  selectedId: string | null;
  filtered: boolean;
  onSelect: (id: string) => void;
  onClear: () => void;
  onOpenRecords: (recap: AdminRecapRow) => void;
  memory?: SectionMemory;
}) {
  const { slot } = useSection(memory);
  const today = todayIso();
  const awaiting = status === "awaiting";
  // The awaiting rule runs on the server, before its row limit, so an older
  // unreviewed recap is never cut off by newer reviewed ones.
  const filters: Record<string, string> = { from, to, limit: String(PAGE_SIZE), review_status: awaiting ? "inferred" : "" };
  if (personId) filters.personId = personId;
  const intervals = useInfiniteQuery({
    queryKey: adminKeys.intervals({ ...filters, paged: "1" }),
    queryFn: ({ pageParam }) => fetchAdminIntervals({ ...filters, offset: String(pageParam) }),
    initialPageParam: 0,
    getNextPageParam: (page, pages) => page.intervals.length < PAGE_SIZE ? undefined : pages.length * PAGE_SIZE,
    staleTime: ADMIN_STALE_MS,
  });
  const rows = useMemo(() => {
    // A recap written between two page reads shifts the next page by one.
    const seen = new Map((intervals.data?.pages ?? []).flatMap((page) => page.intervals).map((row) => [row.id, row]));
    return [...seen.values()].map(toRecapRow);
  }, [intervals.data]);
  const groups = useMemo(() => groupAdminRecaps(rows.filter((row) => (!awaiting || isUnreviewedRecap(row)) && adminRecapMatches(row, { search, status }))), [awaiting, rows, search, status]);
  const order = useMemo(() => groups.flatMap((group) => group.items), [groups]);
  const current = order.find((row) => row.id === selectedId) ?? order[0] ?? null;
  const index = current ? order.indexOf(current) : -1;
  const more = intervals.hasNextPage;
  const [reading, setReading] = useKept(slot, "recapReading", false);
  const queue = useRef<HTMLDivElement>(null);
  const moveFocus = useRef(false);
  useQueueSelection(queue, current?.id ?? null, moveFocus);

  // The panel beside the queue takes over once there is room for it.
  useEffect(() => {
    const media = window.matchMedia?.(EVIDENCE_NARROW);
    if (!media) return;
    const update = () => { if (!media.matches) setReading(false); };
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, [setReading]);

  if (intervals.isPending) return <CasefileSkeleton label="Loading activity recaps" />;
  if (intervals.isLoadingError) {
    return <div className="cf-empty" role="alert"><EvidencePrint /><h2>Couldn’t load recaps</h2><p>{intervals.error.message}</p><AdminButton onClick={() => void intervals.refetch()}>Retry</AdminButton></div>;
  }
  const loadMore = more ? (
    <button type="button" className="cf-more" disabled={intervals.isFetchingNextPage} onClick={() => void intervals.fetchNextPage()}>{intervals.isFetchingNextPage ? "Loading…" : "Load earlier recaps"}</button>
  ) : null;
  const searched = more && (search.trim() || status !== "all") ? <p className="cf-partial">Showing matches from the {rows.length.toLocaleString("en-US")} most recent recaps.</p> : null;
  if (!current) {
    return <>
      {awaiting && !search.trim()
        ? <EvidenceEmpty title="No recaps awaiting employee review" body="No ready recaps are awaiting employee review in this range." action="Show all recaps" onAction={onClear} />
        : <EvidenceEmpty title={filtered ? "No recaps match these filters" : "No activity recaps in this range"} body={filtered ? "Try another person, status or date range." : "A recap appears here after a work interval is summarized. Widen the dates to look further back."} action={filtered ? "Clear filters" : undefined} onAction={onClear} />}
      {searched}{loadMore}
    </>;
  }

  const step = (direction: -1 | 1) => {
    const next = order[index + direction];
    return next ? () => onSelect(next.id) : undefined;
  };
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (!(event.target as HTMLElement).dataset?.key || event.altKey || event.ctrlKey || event.metaKey) return;
    const next = event.key === "ArrowDown" ? index + 1 : event.key === "ArrowUp" ? index - 1 : event.key === "Home" ? 0 : event.key === "End" ? order.length - 1 : null;
    if (next === null) return;
    event.preventDefault();
    if (!order[next] || next === index) return;
    moveFocus.current = true;
    onSelect(order[next].id);
  };
  const cover = (
    <div className="cf-cover">
      <div><span>{current.label}</span><h2 data-length={(current.headline ?? "").length > 70 ? "long" : (current.headline ?? "").length > 38 ? "medium" : undefined}>{current.headline ?? "No headline recorded"}</h2></div>
      <EvidencePrint />
    </div>
  );
  const records = <button type="button" className="cf-inspect" onClick={() => onOpenRecords(current)}>Open this day’s records <ArrowUpRight size={16} aria-hidden /></button>;
  return (
    <>
      {intervals.isRefetchError ? <Notice tone="warn" action={<AdminButton onClick={() => void intervals.refetch()}>Refresh</AdminButton>}>Couldn’t refresh the recaps. You’re seeing the last ones that loaded.</Notice> : null}
      <div className="cf-case is-recaps">
        <div className="cf-queue" ref={queue} role="region" aria-label="Activity recaps" onKeyDown={onKeyDown}>
          {groups.map((group) => (
            <div key={group.date || "unknown"}>
              <h3><span>{adminRecapDayLabel(group.date, today) || "No date recorded"}</span><span>{group.items.length}</span></h3>
              {group.items.map((recap) => (
                <button key={recap.id} type="button" className="cf-row" data-key={recap.id} aria-current={recap === current || undefined} tabIndex={recap === current ? 0 : -1} onClick={() => { onSelect(recap.id); if (window.matchMedia?.(EVIDENCE_NARROW).matches) setReading(true); }}>
                  <PersonPrint personId={recap.personId ?? ""} name={recap.personName ?? "Unmapped person"} />
                  <span>
                    <b>{recap.headline ?? "No headline recorded"}</b>
                    <small>{recap.personName ?? "Unmapped person"} · {recap.label}</small>
                    <EvidenceLine recap={recap} />
                  </span>
                  <span className={`admin-recap-status ${toneClass(recap)}`}>{stateLabel(recap)}</span>
                </button>
              ))}
            </div>
          ))}
          {searched}{loadMore}
        </div>
        <section className="cf-file" aria-label="Selected recap">
          <header>
            <b>Recap</b>
            <span role="status">{(index + 1).toLocaleString("en-US")} / {order.length.toLocaleString("en-US")}{more ? "+" : ""}</span>
            <button type="button" aria-label="Previous recap" disabled={!step(-1)} onClick={step(-1)}><ChevronLeft size={17} aria-hidden /></button>
            <button type="button" aria-label="Next recap" disabled={!step(1)} onClick={step(1)}><ChevronRight size={17} aria-hidden /></button>
          </header>
          <RecapReading key={current.id} recap={current} cover={cover} />
          {records}
        </section>
      </div>
      <p className="cf-foot"><span>{order.length.toLocaleString("en-US")}{more ? "+" : ""} {order.length === 1 && !more ? "recap" : "recaps"}</span><span>Recaps describe observed activity, not completed work.</span></p>
      <Drawer
        open={reading}
        onClose={() => setReading(false)}
        title="Activity recap"
        subtitle={adminRecapDayLabel(adminRecapDayKey(current), today)}
        width={560}
        backdropClassName="dk-panel cf-panel is-recap"
        actions={<>
          <button type="button" className="icon" aria-label="Previous recap" disabled={!step(-1)} onClick={step(-1)}><ChevronLeft size={18} aria-hidden /></button>
          <button type="button" className="icon" aria-label="Next recap" disabled={!step(1)} onClick={step(1)}><ChevronRight size={18} aria-hidden /></button>
        </>}
      >
        <RecapReading key={current.id} recap={current} cover={cover} />
        {records}
        <ExitMotion layer=".admin-drawer-backdrop" duration={160} />
      </Drawer>
    </>
  );
}
