import PaperAdmin from "./PaperAdmin";
import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ChevronRight, ClipboardList, FileClock, Files, ShieldAlert } from "lucide-react";
import { scenarioData } from "./overviewPreviewData";
import OverviewSignal, { OverviewSignalSkeleton, type OverviewSignalProps } from "./OverviewSignal";
import type { AdminOverview } from "./types";
import "./overview-preview.css";
import { formatWorkOsTime } from "../dateFormat";

type Navigate = OverviewSignalProps["onOpenSection"];
const queues = [
  { code: "evidence_disputed", label: "Disputed evidence", icon: ShieldAlert, section: "evidence", action: "Open Evidence",
    detail: "Look for “Observed research block” under Daniel Osei in Evidence. The source is Worktivity." },
  { code: "reports_pending_review", label: "Submitted reports", icon: Files, section: "review", action: "Review reports",
    detail: "Ben Sato and Amara Okafor submitted at 08:40 UTC. Open either report to compare its summary with the supporting records." },
  { code: "eod_outstanding", label: "Missing reports", icon: FileClock, section: "people", action: "Open People",
    detail: "Elif Kaya and Farid Haddad each have two unsubmitted workdays. Open People to inspect their records." },
  { code: "tasks_overdue", label: "Overdue tasks", icon: ClipboardList, section: "tasks", action: "Open Tasks",
    detail: "Sort open tasks by due date to check owners and deadlines." },
] as const;

function Activity({ data, navigate }: { data: AdminOverview; navigate: Navigate }) {
  return <section className="ovp-module ovp-span-5 triage-feed">
    <div className="ovp-module-head"><div><h3>Recent activity</h3><p>Most recent first · UTC</p></div></div>
    {data.recentActivity.map(item => <details key={item.id}>
      <summary><time dateTime={item.at}>{formatWorkOsTime(item.at, "UTC")}</time><span>{item.title}</span><ChevronRight size={14} /></summary>
      <p>{item.detail} · {item.provenance}</p>
      {item.personId && <button onClick={() => navigate("people", { personId: item.personId! })}>Open {item.personName} <ArrowRight size={14} /></button>}
    </details>)}
  </section>;
}

function DecisionDesk({ data, navigate, initial, status }: {
  data: AdminOverview; navigate: Navigate; initial: string | null; status: string;
}) {
  const [filter, setFilter] = useState("all");
  const [selected, select] = useState(initial);
  const rows = queues.flatMap(queue => {
    const item = data.attention.find(entry => entry.code === queue.code);
    return item && (filter === "all" || filter === queue.section) ? [{ ...queue, ...item }] : [];
  });
  const active = rows.find(row => row.code === selected) ?? rows[0];
  return <div className="triage-top">
    <div className="triage-meta">
      <h2>Needs attention</h2>
      <span>Preview · {status} <time dateTime={data.generatedAt}>{data.date} · {formatWorkOsTime(data.generatedAt, "UTC")} UTC</time></span>
    </div>
    <div className="triage-desk">
      <div className="triage-list">
        <label>Decision queue
          <select aria-label="Filter decision queue" value={filter} onChange={event => { setFilter(event.target.value); select(null); }}>
            <option value="all">All areas</option><option value="review">EOD Review</option>
            <option value="evidence">Evidence</option><option value="people">People</option><option value="tasks">Tasks</option>
          </select>
        </label>
        <div role="group" aria-label="Decisions" onKeyDown={event => {
          const buttons = Array.from(event.currentTarget.querySelectorAll("button"));
          const index = buttons.findIndex(button => button === event.target);
          if (index < 0) return;
          const target = new Map([["ArrowDown", index + 1], ["ArrowUp", index - 1], ["Home", 0], ["End", rows.length - 1]]).get(event.key);
          if (target === undefined) return;
          event.preventDefault();
          const next = Math.max(0, Math.min(rows.length - 1, target));
          select(rows[next].code);
          buttons[next].focus();
        }}>
          {rows.map(row => <button type="button" key={row.code} aria-pressed={row === active} onClick={() => select(row.code)}>
            <row.icon size={16} aria-hidden /><span>{row.label}</span><strong>{row.count}</strong><ChevronRight size={15} aria-hidden />
          </button>)}
        </div>
      </div>
      {active ? <section className="triage-detail" aria-labelledby="selected-issue">
        <div aria-live="polite" aria-atomic="true">
          <span className="triage-kind"><active.icon size={17} />{active.label}</span>
          <h3 id="selected-issue">{active.message}</h3>
          <p>{active.detail}</p>
        </div>
        <button onClick={() => navigate(active.section)}>{active.action}<ArrowRight size={16} /></button>
      </section> : <p className="triage-detail" role="status">No decisions in this area.</p>}
    </div>
    <h2 className="triage-period">Last seven workdays <span>compared with the previous seven</span></h2>
  </div>;
}

export function useOverviewPreview(params: URLSearchParams, openRecaps: () => void) {
  const dark = params.get("theme") === "dark";
  const paper = params.get("paper");
  const original = params.has("original");
  const enabled = original || params.has("triage") || paper !== null;
  const [state, setState] = useState(params.get("state") ?? "dense");
  const [refreshing, setRefreshing] = useState(false);
  const stage = useRef<HTMLDivElement>(null);
  const [revision, setRevision] = useState(0);
  const snapshot = useMemo(() => !enabled || state === "error" || state === "loading"
    ? null : scenarioData(state, revision), [enabled, state, revision]);
  useEffect(() => {
    if (!enabled || !refreshing) return;
    const timer = window.setTimeout(() => {
      setState(current => current === "empty" ? current : "dense");
      setRevision(value => value + 1);
      setRefreshing(false);
      if (document.activeElement === document.body) stage.current?.focus({ preventScroll: true });
    }, 650);
    return () => window.clearTimeout(timer);
  }, [enabled, refreshing]);
  useEffect(() => {
    if (!enabled || !dark) return;
    const root = document.documentElement;
    const previous = root.dataset.theme;
    root.dataset.theme = "dark";
    return () => {
      if (previous) root.dataset.theme = previous;
      else delete root.dataset.theme;
    };
  }, [enabled, dark]);
  if (!enabled) return undefined;
  const refresh = () => setRefreshing(true);
  const error = state === "error" && !refreshing ? "The overview could not be loaded." : null;
  const status = state === "stale" ? "Stale snapshot" : state === "degraded" ? "Partial snapshot" : "Snapshot";
  const render = (navigate: Navigate) => <div className="triage" tabIndex={-1} ref={stage} aria-label="Overview preview">
    {error ? <div className="triage-notice" role="alert">{error} No counts are available.<button onClick={refresh}>Retry</button></div>
      : !snapshot ? <div role="status" aria-label="Loading overview"><OverviewSignalSkeleton /></div>
      : <>
        {state === "stale" || state === "degraded" || refreshing ? <div className="triage-notice" role="status">
          {refreshing ? "Refreshing preview…" : state === "stale" ? "Refresh failed. Showing the last snapshot, 2 hours old." : "Worktivity unavailable. Attendance shows the last known state."}
          <button disabled={refreshing} onClick={refresh}>Retry</button>
        </div> : null}
        {paper !== null ? <PaperAdmin initial={paper} data={snapshot} navigate={navigate} queues={queues} openRecaps={openRecaps} /> : <OverviewSignal data={snapshot} attention={snapshot.attention} readiness={{ pending: false, error: false, onRetry: refresh }}
          header={original ? undefined : <DecisionDesk data={snapshot} navigate={navigate} status={status} initial={params.get("issue")} />}
          secondary={original ? undefined : <Activity data={snapshot} navigate={navigate} />}
          onOpenPerson={personId => navigate("people", { personId })} onOpenRecaps={openRecaps}
          onOpenSection={next => navigate(next, next === "tasks" ? { taskView: "completed" } : undefined)} />}
      </>}
  </div>;
  return { render, refresh, busy: refreshing, loading: state === "loading" || refreshing, snapshot, error };
}
