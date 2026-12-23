import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type MouseEvent } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { RefreshCw, UsersRound } from "lucide-react";
import { Skeleton } from "../LoadingUi";
import { AdminButton, Notice } from "./ui";
import { PersonPrint } from "./DispatchArt";
import { Picker } from "./Picker";
import { ADMIN_STALE_MS, adminKeys, fetchAdminInsights, normalizeAdminInsights } from "./data";
import { clock, type OpenSection } from "./insights/records";
import { earlierThrough, hasEarlierRecord, members, nothingRecorded, periodLabel, rangeDays } from "./insights/model";
import { Dish, Signal, Summary, type OpenRecord, type OpenSource } from "./insights/Signal";
import { Matrix } from "./insights/Matrix";
import { FollowUp } from "./insights/FollowUp";
import { Trends } from "./insights/Trends";
import { People } from "./insights/People";
import { Apps } from "./insights/Apps";
import { RecordPanel } from "./insights/Record";
import { Sources } from "./insights/Sources";
import { FIRST_VIEW, newMemory, type InsightsMemory, type InsightsView, type SectionId } from "./insights/view";
import type { AdminInsightRange } from "./types";
import "./docket.css";
import "./dispatch.css";
import "./insights/insights.css";

const SECTIONS: ReadonlyArray<{ id: SectionId; label: string }> = [
  { id: "activity", label: "Activity" }, { id: "trends", label: "Trends" }, { id: "people", label: "People" }, { id: "apps", label: "Apps & sites" },
];
const RANGES: readonly AdminInsightRange[] = ["7d", "30d", "90d"];
const ignore: OpenSection = () => undefined;

/** The nearest box that scrolls, which differs between the app and a browser. */
function scroller(node: HTMLElement | null): Element | null {
  for (let at = node?.parentElement; at; at = at.parentElement) {
    if (/auto|scroll/.test(getComputedStyle(at).overflowY) && at.scrollHeight > at.clientHeight) return at;
  }
  return document.scrollingElement;
}

/** Focus the control a record was opened from; a folded list hands over its
 * own summary. */
function focusReturn(key: string | null, preventScroll: boolean): boolean {
  const node = key ? [...document.querySelectorAll<HTMLElement>("[data-return]")].find((entry) => entry.dataset.return === key) : undefined;
  const target = node?.matches("details") ? node.querySelector<HTMLElement>("summary") : node;
  target?.focus({ preventScroll });
  return !!target;
}

/** Administration Insights. One payload answers the whole page, so the
 * headline, chart, matrix and records can never disagree about the filter. */
export default function InsightsPage({ initialPersonId, memory, onOpenSection = ignore }: {
  initialPersonId?: string | undefined;
  memory?: InsightsMemory;
  onOpenSection?: OpenSection;
}) {
  const [own] = useState(newMemory);
  const kept = memory ?? own;
  const [resumed] = useState(() => kept.resume ? { scroll: kept.scroll, focus: kept.focus } : null);
  const [view, setView] = useState<InsightsView>(() => {
    if (initialPersonId) return { ...FIRST_VIEW, personId: initialPersonId };
    if (!kept.view) return FIRST_VIEW;
    return resumed ? kept.view : { ...kept.view, record: null, source: null };
  });
  const change = useCallback((next: Partial<InsightsView>) => setView((current) => ({ ...current, ...next })), []);
  const { range, personId, section, metric } = view;
  useEffect(() => { kept.view = view; }, [kept, view]);

  const insights = useQuery({
    queryKey: adminKeys.insights(range, personId),
    queryFn: () => fetchAdminInsights(range, personId),
    select: normalizeAdminInsights,
    staleTime: ADMIN_STALE_MS,
    // The last answer stays readable while the next one loads. Every label is
    // written from the answer itself, never from the control just pressed.
    placeholderData: keepPreviousData,
  });
  const { data, isPlaceholderData: waiting } = insights;
  // Who the answer on screen is about, which lags the filter while it loads.
  const [answered, setAnswered] = useState(personId);
  if (data && !waiting && answered !== personId) setAnswered(personId);
  const shownPerson = waiting ? answered : personId;

  const through = data ? earlierThrough(data) : "";
  const earlierQuery = useQuery({
    queryKey: adminKeys.insights(data?.range ?? range, shownPerson, through || "none"),
    queryFn: () => fetchAdminInsights(data!.range, shownPerson, through),
    select: normalizeAdminInsights,
    staleTime: ADMIN_STALE_MS,
    enabled: !!data && !waiting && (metric === "time" || section === "trends" || !hasEarlierRecord(data)),
  });
  const earlier = { data: earlierQuery.data, failed: earlierQuery.isError && !earlierQuery.data };

  const team = useMemo(() => data ? members(data, shownPerson) : [], [data, shownPerson]);
  const everyone = useMemo(() => data ? members(data) : [], [data]);
  const solo = shownPerson ? team[0] ?? null : null;
  const unknown = !!data && !!shownPerson && !team.length;
  const sourceMember = view.source ? everyone.find((member) => member.id === view.source!.personId) ?? null : null;

  const root = useRef<HTMLDivElement | null>(null);
  const pendingFocus = useRef<string | null>(null);
  const pressed = useRef<string | null>(null);

  // Safari does not focus a button on click, so the page notes it instead.
  const note = (event: MouseEvent) => { pressed.current = (event.target as Element).closest<HTMLElement>("[data-return]")?.dataset.return ?? null; };
  const leave = useCallback<OpenSection>((next, focus) => {
    kept.scroll = scroller(root.current)?.scrollTop ?? 0;
    kept.focus = pressed.current;
    onOpenSection(next, focus);
  }, [kept, onOpenSection]);
  const openRecord = useCallback<OpenRecord>((id, interval, from) => {
    setView((current) => ({ ...current, record: { personId: id, interval, whole: interval === null, days: [], from } }));
  }, []);
  const openSource = useCallback<OpenSource>((kind, id, days, from) => {
    kept.under = scroller(root.current)?.scrollTop ?? 0;
    setView((current) => ({ ...current, source: { kind, personId: id, ...days, opener: from } }));
  }, [kept]);
  const closeSource = () => {
    kept.resume = false;
    pendingFocus.current = view.source?.opener ?? null;
    change({ source: null });
  };
  const closeRecord = () => {
    pendingFocus.current = view.record?.from ?? null;
    change({ record: null });
  };

  const sourceOpen = !!view.source;
  const firstLayout = useRef(true);
  useLayoutEffect(() => {
    // Opening starts at the top; closing goes back to where the page was.
    if (firstLayout.current) { firstLayout.current = false; return; }
    scroller(root.current)?.scrollTo(0, sourceOpen ? 0 : kept.under);
  }, [kept, sourceOpen]);
  useEffect(() => {
    // Once the panel has settled: it takes focus as it opens, and hands it to
    // an opener that may have left the page as it closes.
    const key = pendingFocus.current;
    pendingFocus.current = null;
    if (key) queueMicrotask(() => {
      if (!focusReturn(key, !view.record) && !view.record && !view.source) root.current?.querySelector<HTMLElement>('.sg-nav [aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  }, [view.record, view.source]);

  // A reopened source has to read its rows again before one can take focus.
  // The record scrolls on its own, so its control has to be brought into view.
  const recordOpen = !!view.record && !view.source;
  const [settled, setSettled] = useState(false);
  const ready = !!data && (!sourceMember || settled);
  useEffect(() => {
    if (!ready || !resumed || !kept.resume) return;
    kept.resume = false;
    // After every panel's own opening focus.
    queueMicrotask(() => {
      scroller(root.current)?.scrollTo(0, resumed.scroll);
      if (!focusReturn(resumed.focus, !recordOpen)) root.current?.querySelector<HTMLElement>('.sg-sources h2, .sg-nav [aria-pressed="true"]')?.focus({ preventScroll: true });
    });
  }, [kept, ready, recordOpen, resumed]);

  // Picking a metric or a bar redraws the chart, not the tables under it.
  const matrix = useMemo(() => data ? <Matrix data={data} team={team} measure={view.measure} onMeasure={(measure) => change({ measure })} place={kept.grid} openRecord={openRecord} /> : null, [change, data, kept, openRecord, team, view.measure]);
  const followUp = useMemo(() => data ? <FollowUp key={shownPerson} data={data} team={team} personId={shownPerson} openSource={openSource} onOpenSection={leave} /> : null, [data, leave, openSource, shownPerson, team]);

  const people = [
    { value: "", label: "Everyone", lead: <UsersRound size={17} aria-hidden /> },
    ...everyone.map((member) => ({ value: member.id, label: member.name, hint: member.role, lead: <PersonPrint personId={member.id} name={member.name} /> })),
    ...(personId && data && !everyone.some((member) => member.id === personId) ? [{ value: personId, label: "Unavailable person" }] : []),
  ];
  const recordMember = view.record ? everyone.find((member) => member.id === view.record!.personId) ?? null : null;

  return <div className="dk sg" ref={root} onClickCapture={note}>
    <div hidden={!!sourceMember}>
      <div className="sg-bar">
        <nav className="sg-nav" aria-label="Insights">
          {SECTIONS.map(({ id, label }) => <button key={id} type="button" aria-pressed={id === section} onClick={() => change({ section: id })}>{label}</button>)}
        </nav>
        <div className="sg-filters">
          <div className="dk-switch" role="group" aria-label="Range">
            {RANGES.map((value) => <button key={value} type="button" aria-pressed={value === range} onClick={() => change({ range: value, interval: null, record: null })}>{rangeDays(value)} days</button>)}
          </div>
          <Picker value={personId} onChange={(id) => change({ personId: id })} options={people} ariaLabel="Employee" searchLabel="Find an employee" align="right" disabled={!data && !insights.isError} className={personId ? undefined : "is-default"} />
        </div>
      </div>
      {data ? <p className="sg-when"><b>{periodLabel(data.from, data.through)}</b><span role="status">{waiting ? "Loading…" : data.freshness.generatedAt ? `As of ${clock(data.freshness.generatedAt)}` : ""}</span></p> : null}

      {insights.isError && data ? <Notice tone="warn" action={<AdminButton variant="ghost" icon={RefreshCw} onClick={() => void insights.refetch()}>Retry</AdminButton>}>Insights couldn’t refresh. These figures are from {clock(data.freshness.generatedAt)}.</Notice> : null}
      {!data ? insights.isError
        ? <div className="dk-empty" role="alert"><h3>Insights could not be loaded.</h3><p>Check your connection, then try again.</p><AdminButton icon={RefreshCw} onClick={() => void insights.refetch()}>Retry</AdminButton></div>
        : <Loading />
        : unknown
          ? <div className="dk-empty"><h3>This person isn’t in Insights.</h3><p>They may be inactive, or outside the teams you manage.</p><AdminButton onClick={() => change({ personId: "" })}>Show everyone</AdminButton></div>
          : <div className="sg-body" aria-busy={waiting || undefined} inert={waiting || undefined}>
            {section === "activity" ? <>
              {nothingRecorded(data)
                ? <div className="dk-empty"><Dish /><h3>Nothing recorded in this range</h3><p>{range === "90d" ? "Work appears here once people clock in, check in or finish a task." : "Try a longer range, or check back once people have clocked in."}</p>{range === "90d" ? null : <AdminButton onClick={() => change({ range: "90d", interval: null })}>Show 90 days</AdminButton>}</div>
                : <>
                  <Signal data={data} team={team} solo={solo} metric={metric} interval={view.interval} onMetric={(next) => change({ metric: next })} onInterval={(key) => change({ interval: key })}
                    earlier={earlier} onRetryEarlier={() => void earlierQuery.refetch()} openRecord={openRecord} openSource={openSource} />
                  <Summary data={data} team={team} solo={solo} onSection={(next, sort) => change({ section: next, ...(sort ? { sort } : {}) })} openSource={openSource} openReports={() => leave("review", { reportsFrom: data.from, reportsTo: data.through })} />
                  {matrix}
                </>}
              {followUp}
            </> : section === "trends"
              ? <Trends data={data} team={team} solo={solo} metric={metric} onMetric={(next) => change({ metric: next })} earlier={earlier} onRetryEarlier={() => void earlierQuery.refetch()} openSource={openSource} onOpenSection={leave} />
              : section === "people"
                ? <People data={data} team={team} sort={view.sort} onSort={(sort) => change({ sort })} query={view.find} onQuery={(find) => change({ find, peopleShown: FIRST_VIEW.peopleShown })} limit={view.peopleShown} onLimit={(peopleShown) => change({ peopleShown })} openRecord={openRecord} />
                : <Apps key={shownPerson} data={data} team={team} by={view.appsBy} onBy={(appsBy) => change({ appsBy })} unfolded={view.appsOpen} onUnfold={(appsOpen) => change({ appsOpen })} limit={view.appsShown} onLimit={(appsShown) => change({ appsShown })} openSource={openSource} />}
          </div>}
    </div>
    {data && view.source && sourceMember ? <Sources data={data} member={sourceMember} scope={view.source} onScope={(source) => { kept.resume = false; change({ source }); }} onBack={closeSource} onSettled={() => setSettled(true)} onOpenSection={leave} /> : null}
    {data && view.record && recordMember && !sourceMember ? <RecordPanel key={recordMember.id} data={data} member={recordMember} scope={view.record} onScope={(record) => change({ record })} onClose={closeRecord} openSource={openSource} onOpenSection={leave} /> : null}
  </div>;
}

function Loading() {
  return <div role="group" aria-label="Loading insights" aria-busy="true">
    <div className="sg-spread is-loading">
      <div className="sg-signal"><div><Skeleton className="skeleton-line" /><Skeleton className="skeleton-line" /></div><Dish /></div>
      <div className="sg-people">{Array.from({ length: 6 }, (_, index) => <Skeleton key={index} className="skeleton-line" />)}</div>
    </div>
    <div className="sg-summary is-loading">{Array.from({ length: 4 }, (_, index) => <div key={index}><Skeleton className="skeleton-line" /><Skeleton className="skeleton-line" /></div>)}</div>
  </div>;
}
