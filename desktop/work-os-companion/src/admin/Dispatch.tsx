import { useEffect, useMemo, useRef, useState } from "react";
import { ArrowRight, ArrowUpRight, ChevronRight, RefreshCw, ShieldAlert, TriangleAlert, Users } from "lucide-react";
import type { AdminReadiness } from "@wrazy/work-os-shared/admin-readiness";
import { formatWorkOsTime, formatWorkOsDay, formatWorkOsDuration } from "../dateFormat";
import { useOwnPhotoAllowed } from "@wrazy/work-os-shared/ui/Portrait";
import { useProfileAvatar } from "../ProfileSettings";
import { relativeTime } from "./data";
import { ClosedFolderPrint, InboxPrint, PersonPrint } from "./DispatchArt";
import { DECISION_ICON, METRIC_ICON, Pager, sourceName, useDecisionRecords, useNow } from "./dispatchParts";
import DispatchPanels, { type DispatchPanel } from "./DispatchPanels";
import {
  ACTIVITY_LABEL, METRICS, activityDestination, buildDecisions, changeLabel, dayClose, evidenceSummary, plural, reportSummary,
  resolveSelection, sourceRows, teamNow, waitingFor, workdayTrends, type Decision, type Selection,
} from "./dispatchModel";
import { useKept, useSection, type SectionMemory } from "./sectionMemory";
import type { AdminConcernSummary, AdminOverview, AdminOverviewActivity, AdminSection, AdminSectionFocus } from "./types";
import { Button, IconButton } from "../ui/Button";
import "./dispatch.css";

/** The administration Overview: one operator's dispatch desk.
 *
 * The lime inbox holds the decision that comes next, the cobalt card says who
 * is on shift, and everything below is the record behind them. Detail opens in
 * one dialog, so the page keeps its place, its selected issue and its open
 * activity rows while the snapshot refreshes underneath. */

export interface DispatchProps {
  data: AdminOverview;
  attention: AdminOverview["attention"];
  readiness: { report: AdminReadiness | null; pending: boolean; error: boolean; onRetry: () => void };
  /** Undefined until the concern summary has loaded. */
  concerns?: AdminConcernSummary | null;
  /** The last refresh failed and this is an earlier snapshot. */
  failed: boolean;
  refreshing: boolean;
  onRefresh: () => void;
  viewer?: { personId: string | null; avatarUrl: string | null };
  memory?: SectionMemory;
  onOpenSection: (section: AdminSection, focus?: AdminSectionFocus) => void;
  onOpenPerson: (personId: string) => void;
  onOpenRecaps: () => void;
}

const ACTIVITY_PREVIEW = 4;
const FACES = 5;

function SnapshotAge({ at }: { at: string }) {
  const now = useNow();
  return <time dateTime={at} title={formatWorkOsTime(at)}>Updated {relativeTime(at, now)}</time>;
}

/** One line saying which checks the queue has actually heard back from. */
function queueCoverage(readiness: DispatchProps["readiness"], failed: boolean, concerns: DispatchProps["concerns"]) {
  if (failed) return { complete: false, text: "The latest refresh failed, so newer decisions may be missing." };
  if (readiness.error) return { complete: false, text: "The setup check didn’t load, so a setup problem may be missing." };
  if (readiness.pending) return { complete: false, text: "Still checking workspace setup." };
  if (!concerns) return { complete: false, text: "Employee concerns haven’t loaded yet." };
  return { complete: true, text: "Reports, evidence, due dates, concerns and setup have nothing for you right now." };
}

function Activity({ items, preview, onOpen }: {
  items: AdminOverviewActivity[];
  /** Rows shown before "Show all", matched to the queue beside it. */
  preview: number;
  onOpen: (item: AdminOverviewActivity) => void;
}) {
  const [all, setAll] = useState(false);
  // Open rows are remembered by record, so neither a refresh nor another row
  // closes what someone is reading.
  const [open, setOpen] = useState<ReadonlySet<string>>(new Set());
  const shown = all ? items : items.slice(0, preview);
  return (
    <section className="dp-activity" aria-labelledby="dp-activity-title">
      <div className="dp-bar">
        <h2 id="dp-activity-title">Recent activity</h2>
        {items.length > preview ? (
          <Button kind="quiet" trailingIcon={ChevronRight} className="dp-link" aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Show fewer" : `Show all ${items.length}`}</Button>
        ) : null}
      </div>
      {items.length ? (
        <ul className="dp-rows">
          {shown.map((item) => {
            const expanded = open.has(item.id);
            const target = activityDestination(item);
            return (
              <li key={item.id}>
                <button
                  type="button"
                  className="dp-row dp-activity-row"
                  aria-expanded={expanded}
                  onClick={() => setOpen((current) => {
                    const next = new Set(current);
                    if (!next.delete(item.id)) next.add(item.id);
                    return next;
                  })}
                >
                  <time dateTime={item.at}>{formatWorkOsTime(item.at)}</time>
                  <span className="dp-row-main">{item.title}</span>
                  <small>{item.personName ?? "No person linked"}</small>
                  <ChevronRight aria-hidden data-open={expanded} />
                </button>
                {expanded ? (
                  <div className="dp-activity-detail">
                    {item.detail ? <p>{item.detail}</p> : null}
                    <p className="dp-quiet">{ACTIVITY_LABEL[item.kind]}{item.provenance ? ` · ${sourceName(item.provenance)}` : ""}</p>
                    <Button kind="quiet" trailingIcon={ArrowUpRight} className="dp-link" onClick={() => onOpen(item)}>{target.label}</Button>
                  </div>
                ) : null}
              </li>
            );
          })}
        </ul>
      ) : <p className="dp-none">Nothing has been recorded today yet.</p>}
      {all ? <p className="dp-quiet dp-foot">The latest {items.length} of today’s records, in your local time.</p> : null}
    </section>
  );
}

const HOVER_REST_MS = 90;

export default function Dispatch(props: DispatchProps) {
  const { data, attention, readiness, concerns, failed, refreshing, onRefresh } = props;
  const { slot } = useSection(props.memory);
  const [selection, setSelection] = useKept<Selection>(slot, "selection", { code: null, index: 0 });
  // The issue the operator last moved to. The inbox animates and announces that
  // one, and stays still when a refresh puts another in its place.
  const [moved, setMoved] = useState<{ code: string; text: string } | null>(null);
  const [panel, setPanel] = useState<DispatchPanel | null>(null);
  const lead = useRef<HTMLElement>(null);
  const photo = useProfileAvatar(useOwnPhotoAllowed() ? props.viewer?.avatarUrl : null);
  // The dialog hands focus back to its trigger. Paging inside it can replace
  // that trigger with another issue's, so focus lands on the inbox instead.
  const wasOpen = useRef(false);
  const pending = useRef<(() => void) | null>(null);
  // A pointer on its way across the queue does not flip through every issue.
  const resting = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(resting.current), []);
  useEffect(() => {
    if (!panel && pending.current) {
      const go = pending.current;
      pending.current = null;
      return go();
    }
    if (wasOpen.current && !panel && document.activeElement === document.body) lead.current?.querySelector<HTMLElement>(".dp-action")?.focus({ preventScroll: true });
    wasOpen.current = !!panel;
  }, [panel]);

  // An open dialog holds the page's scroll position. It closes first, so the
  // position returns to this page and not to the one being opened.
  const leave = (go: () => void) => {
    if (!panel) return go();
    pending.current = go;
    setPanel(null);
  };
  const onOpenSection: DispatchProps["onOpenSection"] = (section, focus) => leave(() => props.onOpenSection(section, focus));
  const onOpenPerson = (personId: string) => leave(() => props.onOpenPerson(personId));
  const onOpenRecaps = () => leave(props.onOpenRecaps);

  const decisions = useMemo(
    () => buildDecisions(data, attention, { issues: readiness.report?.issues, concerns }),
    [data, attention, readiness.report, concerns],
  );
  const index = resolveSelection(decisions, selection);
  const active = index >= 0 ? decisions[index]! : null;
  const records = useDecisionRecords(active, data);
  const team = useMemo(() => teamNow(data.people), [data.people]);
  const trends = useMemo(() => workdayTrends(data), [data]);
  const close = useMemo(() => dayClose(data), [data]);
  const today = trends.days.find((day) => day.today)?.minutes
    ?? Math.round(data.people.reduce((sum, person) => sum + (person.session?.observedSeconds ?? 0), 0) / 60);
  const coverage = queueCoverage(readiness, failed, concerns);

  const choose = (next: number) => {
    window.clearTimeout(resting.current);
    const issue = decisions[next]!;
    setSelection({ code: issue.code, index: next });
    setMoved({ code: issue.code, text: `Issue ${next + 1} of ${decisions.length}: ${issue.title}, ${issue.countLabel}.` });
  };
  /** Shows a queue row's issue in the inbox. The row itself is what a screen
   * reader reads, so this move is not announced a second time. */
  const preview = (next: number) => {
    window.clearTimeout(resting.current);
    const issue = decisions[next];
    if (!issue || next === index) return;
    setSelection({ code: issue.code, index: next });
    setMoved({ code: issue.code, text: "" });
  };
  const step = (by: 1 | -1) => choose((index + by + decisions.length) % decisions.length);
  const act = (decision: Decision) => {
    if (decision.target) onOpenSection(decision.target.section, decision.target.focus);
    else setPanel({ kind: "decision" });
  };
  const photoFor = (personId: string) => personId === props.viewer?.personId ? photo : null;

  const summary = active?.kind === "evidence" && records.evidence.data
    ? evidenceSummary(records.evidence.data.evidence, active.count, formatWorkOsDay(data.date), sourceName) ?? active.summary
    : active?.kind === "reports" && records.reports.data
      ? reportSummary(records.reports.data.reports, active.count, waitingFor(data.counts.pendingReviewOldestAt, data.generatedAt)) ?? active.summary
      : active?.summary;

  const reporting = sourceRows(data).filter((row) => row.at).length;

  return (
    <div className="dispatch">
      <div className="dp-date">
        <strong>{formatWorkOsDay(data.date, { weekday: "long" })}</strong>
        <SnapshotAge at={data.generatedAt} />
      </div>

      {failed ? (
        <div className="dp-alert" role="status">
          <TriangleAlert aria-hidden />
          <span>The overview didn’t refresh. You’re seeing the numbers from {formatWorkOsTime(data.generatedAt)}.</span>
          <Button kind="quiet" icon={RefreshCw} className="dp-link" disabled={refreshing} onClick={onRefresh}>{refreshing ? "Trying again" : "Try again"}</Button>
        </div>
      ) : null}

      <div className="dp-pair">
        <section ref={lead} className="dp-lead" data-sheet="lime" aria-labelledby="dp-lead-title">
          <div className="dp-bar">
            <h2 id="dp-lead-title"><ShieldAlert aria-hidden />Needs attention</h2>
            <Pager index={index} total={decisions.length} onStep={step} />
          </div>
          {active ? (
            <div className="dp-issue" key={active.code} data-moved={moved?.code === active.code || undefined}>
              <div className="dp-issue-copy">
                <h3>{active.title}</h3>
                <p>{summary}</p>
                <div className="dp-actions">
                  <Button kind="primary" trailingIcon={ArrowRight} className="dp-action" onClick={() => act(active)}>{active.action}</Button>
                  {active.target ? <Button kind="quiet" className="dp-link" onClick={() => setPanel({ kind: "decision" })}>Details</Button> : null}
                </div>
              </div>
              <InboxPrint kind={active.kind} position={index + 1} />
            </div>
          ) : (
            <div className="dp-issue is-clear">
              <div className="dp-issue-copy">
                <h3>{coverage.complete ? "No decisions waiting" : "No decisions found so far"}</h3>
                <p>{coverage.text}</p>
                {readiness.error || failed ? (
                  <Button kind="primary" trailingIcon={RefreshCw} className="dp-action" onClick={failed ? onRefresh : readiness.onRetry}>Check again</Button>
                ) : null}
              </div>
              <ClosedFolderPrint />
            </div>
          )}
          <p className="dp-sr" aria-live="polite" aria-atomic="true">
            {moved && moved.code === active?.code ? moved.text : ""}
          </p>
        </section>

        <section className="dp-team" data-sheet="cobalt" aria-labelledby="dp-team-title">
          <div className="dp-bar">
            <h2 id="dp-team-title"><Users aria-hidden />Team now</h2>
            {team.total ? <IconButton icon={ArrowUpRight} label="View everyone" className="dp-round" onClick={() => setPanel({ kind: "team", filter: "all" })} /> : null}
          </div>
          {team.total ? <>
            <button type="button" className="dp-count" onClick={() => setPanel({ kind: "team", filter: "on_shift" })}>
              <strong>{team.counts.on_shift}</strong>
              <span>/ {team.total} on shift{team.counts.paused ? <><i className="dp-sr">, </i><small>{team.counts.paused} paused</small></> : null}</span>
            </button>
            {team.onShift.length ? (
              <div className="dp-faces">
                {team.onShift.slice(0, team.onShift.length > FACES + 1 ? FACES : FACES + 1).map((person) => (
                  <button key={person.personId} type="button" title={person.displayName} aria-label={`Open ${person.displayName}`} onClick={() => onOpenPerson(person.personId)}>
                    <PersonPrint personId={person.personId} name={person.displayName} photo={photoFor(person.personId)} />
                  </button>
                ))}
                {team.onShift.length > FACES + 1 ? (
                  <button type="button" className="dp-more" aria-label={`Show all ${team.onShift.length} people on shift`} onClick={() => setPanel({ kind: "team", filter: "on_shift" })}>+{team.onShift.length - FACES}</button>
                ) : null}
              </div>
            ) : <p className="dp-team-note">{team.counts.unknown === team.total ? "Worktivity hasn’t reported attendance today." : "No one is showing as on shift."}</p>}
            {team.lastKnown ? <p className="dp-team-note">{team.lastKnown === team.onShift.length ? "Last known attendance, not live." : `${team.lastKnown} last known, not live.`}</p> : null}
            <div className="dp-key">
              {([["paused", "Paused"], ["off_shift", "Off shift"], ["unknown", "Not observed"]] as const).map(([filter, label]) => (
                <button key={filter} type="button" onClick={() => setPanel({ kind: "team", filter })}><b>{team.counts[filter]}</b>{label}</button>
              ))}
            </div>
          </> : (
            <div className="dp-team-empty">
              <p>No teammates have been added yet.</p>
              <Button kind="quiet" trailingIcon={ArrowUpRight} className="dp-link" onClick={() => onOpenSection("settings", { settingsPage: "members" })}>Open Members</Button>
            </div>
          )}
        </section>
      </div>

      <div className="dp-columns">
        <section className="dp-queue" aria-labelledby="dp-queue-title">
          <div className="dp-bar">
            <h2 id="dp-queue-title">Decision queue</h2>
            {active ? <Button kind="quiet" trailingIcon={ArrowUpRight} className="dp-link" onClick={() => setPanel({ kind: "decision" })}>Details</Button> : null}
          </div>
          {decisions.length ? (
            <ul className="dp-rows">
              {decisions.map((decision, position) => {
                const Icon = DECISION_ICON[decision.kind];
                return (
                  <li key={decision.code}>
                    <button
                      type="button"
                      className="dp-row dp-queue-row"
                      data-severity={decision.severity}
                      aria-current={position === index ? "true" : undefined}
                      aria-label={`${decision.title}, ${decision.countLabel}. ${decision.action}`}
                      onFocus={() => preview(position)}
                      onPointerMove={(event) => {
                        // Only a real move counts: the inbox can change height
                        // and slide another row under a pointer that is still.
                        if (event.pointerType !== "mouse" || !(event.movementX || event.movementY)) return;
                        window.clearTimeout(resting.current);
                        resting.current = window.setTimeout(() => preview(position), HOVER_REST_MS);
                      }}
                      onPointerLeave={() => window.clearTimeout(resting.current)}
                      onClick={() => {
                        preview(position);
                        act(decision);
                      }}
                    >
                      <Icon aria-hidden /><span className="dp-row-main">{decision.title}</span><b>{decision.count.toLocaleString("en-US")}</b><ChevronRight aria-hidden />
                    </button>
                  </li>
                );
              })}
            </ul>
          ) : <p className="dp-none">{coverage.complete ? "The queue is empty." : coverage.text}</p>}
          {readiness.error ? (
            <p className="dp-foot dp-quiet">The setup check didn’t load. <Button kind="quiet" className="dp-link" onClick={readiness.onRetry}>Try again</Button></p>
          ) : decisions.length && readiness.pending ? <p className="dp-foot dp-quiet">Checking workspace setup…</p> : null}
        </section>
        <Activity items={data.recentActivity} preview={Math.min(6, Math.max(ACTIVITY_PREVIEW, decisions.length))} onOpen={(item) => {
          const target = activityDestination(item);
          onOpenSection(target.section, target.focus);
        }} />
      </div>

      <section className="dp-week" aria-labelledby="dp-week-title">
        <div className="dp-bar">
          <h2 id="dp-week-title">Last seven workdays</h2>
          <Button kind="quiet" trailingIcon={ArrowUpRight} className="dp-link" onClick={() => onOpenSection("insights")}>Insights</Button>
        </div>
        <div className="dp-metrics">
          {METRICS.map((metric) => {
            const Icon = METRIC_ICON[metric.id];
            const trend = trends.metrics[metric.id];
            const high = Math.max(1, ...trends.recent.map((day) => day[metric.id]));
            return (
              <button
                key={metric.id}
                type="button"
                aria-label={`${metric.label}: ${trend.total.toLocaleString("en-US")} in the last seven workdays. ${changeLabel(trend, trends.prior.length)}. Show the daily record`}
                onClick={() => setPanel({ kind: "trend", metric: metric.id })}
              >
                <span><Icon aria-hidden />{metric.label}</span>
                <b data-long={trend.total >= 100_000 || undefined}>{trend.total.toLocaleString("en-US")}</b>
                <i aria-hidden>{trends.recent.map((day) => <em key={day.date} data-zero={day[metric.id] === 0 || undefined} style={{ height: `${Math.max(6, day[metric.id] / high * 100)}%` }} />)}</i>
                <small>{trend.change === null ? "No comparison yet" : trend.change === 0 ? `Level with the ${trends.prior.length} before` : `${trend.change > 0 ? "+" : "−"}${Math.abs(trend.change)}% a day vs ${trends.prior.length} before`}</small>
              </button>
            );
          })}
        </div>
      </section>

      <section className="dp-today" aria-labelledby="dp-today-title">
        <h2 id="dp-today-title">Today</h2>
        <div>
          <button type="button" onClick={() => setPanel({ kind: "observed" })}><b>{formatWorkOsDuration(today)}</b>Observed time</button>
          <button type="button" onClick={() => setPanel({ kind: "close" })}><b>{close.submitted} of {close.total}</b>Reports submitted</button>
          <button type="button" onClick={() => setPanel({ kind: "close" })}><b>{data.counts.recapsReviewedToday} of {data.counts.recapsToday}</b>Recaps reviewed</button>
          <button type="button" onClick={() => setPanel({ kind: "sources" })}><b>{plural(reporting, "source")}</b>Sources and setup</button>
        </div>
      </section>

      <DispatchPanels
        {...props}
        panel={panel}
        onPanel={setPanel}
        decisions={decisions}
        index={index}
        summary={summary ?? ""}
        records={records}
        team={team}
        trends={trends}
        photoFor={photoFor}
        onStep={step}
        onOpenSection={onOpenSection}
        onOpenPerson={onOpenPerson}
        onOpenRecaps={onOpenRecaps}
      />
    </div>
  );
}

export function DispatchSkeleton() {
  return (
    <div className="dispatch" role="group" aria-label="Loading overview" aria-busy="true">
      <div className="dp-date"><span className="dp-wait" style={{ width: 190 }} /></div>
      <div className="dp-pair">
        <div className="dp-lead dp-lead-wait" data-sheet="lime"><span className="dp-wait" style={{ width: "38%" }} /><span className="dp-wait is-tall" style={{ width: "58%" }} /><span className="dp-wait" style={{ width: "46%" }} /><ClosedFolderPrint /></div>
        <div className="dp-team dp-team-wait"><span className="dp-wait" style={{ width: "44%" }} /><span className="dp-wait is-tall" style={{ width: "52%" }} /><span className="dp-wait" style={{ width: "82%" }} /></div>
      </div>
      <div className="dp-columns">
        {[0, 1].map((column) => (
          <div key={column}>
            <span className="dp-wait" style={{ width: 150, marginBlock: 10 }} />
            {Array.from({ length: 4 }, (_, row) => <div className="dp-row" key={row}><span className="dp-wait" style={{ width: `${72 - (row * 13 + column * 9) % 34}%` }} /></div>)}
          </div>
        ))}
      </div>
    </div>
  );
}
