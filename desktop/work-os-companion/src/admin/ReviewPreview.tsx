import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft, ChevronRight, FilePlus2, X } from "lucide-react";
import { formatWorkOsFullDate, formatWorkOsDateTime } from "../dateFormat";
import { adminKeys, isoDaysAgo, normalizePeople, normalizeReports, todayIso } from "./data";
import { AdminButton, AdminRowsSkeleton, Avatar, Empty } from "./ui";
import { ReportRangeControl, sortReportsNewestFirst } from "./ReviewPage";
import { ReportReader, ReviewForm, type Note } from "./ReportReader";
import type { WorkOsReportRow as Report } from "./types";
import "./review-preview.css";

const views = [
  ["pending_review", "Awaiting review"], ["draft", "Drafts"], ["rejected", "Returned"],
  ["approved", "Approved"], ["all", "All"],
] as const;
type View = typeof views[number][0];
const nameOf = (row: Report) => row.person?.display_name || "Unmapped person";

export function reviewQueue(reports: Report[], person: string, from: string, to: string, view: View) {
  const scoped = sortReportsNewestFirst(reports.filter(row =>
    (!person || person === row.person_id) && (!from || row.report_date >= from) && (!to || row.report_date <= to)));
  const matching = (key: View) => key === "all" ? scoped : scoped.filter(r => r.status === key);
  return { rows: matching(view), counts: views.map(([key, label]) => ({ key, label, count: matching(key).length })) };
}

type Props = {
  samples: Report[]; scenario: string | null; initialView: string | null; initialId?: string; initialPerson?: string;
  retry: () => void; openEvidence: (id: string) => void; openRecaps: () => void;
  openConcerns: (id: string, name: string) => void;
};

export function ReviewPreview({ samples, scenario, initialView, initialId, initialPerson, retry, ...links }: Props) {
  const client = useQueryClient();
  const today = todayIso();
  const people = normalizePeople(client.getQueryData(adminKeys.people())).people;
  const reports = scenario === "sparse" ? normalizeReports(client.getQueryData(adminKeys.reports({
    status: "pending_review", personId: "", from: isoDaysAgo(30), to: today,
  }))).reports : samples;
  const linked = !!(initialId || initialPerson);
  const [view, setView] = useState<View>(linked ? "all" : views.find(([key]) => key === initialView)?.[0] ?? "pending_review");
  const [person, setPerson] = useState(initialPerson ?? "");
  const [from, setFrom] = useState(() => isoDaysAgo(linked ? 365 : 30));
  const [to, setTo] = useState(today);
  const [selected, setSelected] = useState(initialId);
  const [reading, setReading] = useState(!!initialId);
  const [notes, setNotes] = useState<Record<string, Note>>({});
  const [form, setForm] = useState<"draft" | "approved" | "rejected" | null>(null);
  const [pointer, setPointer] = useState(false);
  const list = useRef<HTMLDivElement>(null);
  const reader = useRef<HTMLElement>(null);
  const { rows, counts } = reviewQueue(reports, person, from, to, view);
  const index = selected ? rows.findIndex(row => row.id === selected) : 0;
  const report = rows[index];
  const filtered = person || from !== isoDaysAgo(30) || to !== today;
  function resetSelection() { setSelected(undefined); setReading(false); }
  function clear() { setPerson(""); setFrom(isoDaysAgo(30)); setTo(today); resetSelection(); }
  function choose(row: Report) { setSelected(row.id); setReading(true); }
  function back() {
    setReading(false);
    requestAnimationFrame(() => list.current?.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus());
  }
  useEffect(() => {
    if (!reading) return;
    const button = list.current?.querySelector<HTMLButtonElement>('[aria-current="true"]');
    if (button?.offsetWidth) button.scrollIntoView({ block: "nearest" });
    else reader.current?.focus();
  }, [reading, report?.id]);
  if (scenario === "loading") return <AdminRowsSkeleton label="Loading reports" rows={5} leading />;
  if (scenario === "error") return <div className="er-message" role="alert">Reports couldn’t load. <AdminButton onClick={retry}>Retry</AdminButton></div>;

  return <div className="er" data-reading={reading && !!report}
    onKeyDown={e => { if (!form && e.key === "Escape" && reader.current?.contains(e.target as Node)) back(); }}>
    <div className="er-tools">
      <div role="group" aria-label="Report status" className="er-tabs">
        {counts.map(({key, label, count}) => <button key={key} aria-pressed={view === key}
          onClick={() => { setView(key); resetSelection(); }}>{label} <span>{count}</span></button>)}
      </div>
      <div className="er-filters">
        <ReportRangeControl from={from} to={to} onFromChange={v => { setFrom(v); resetSelection(); }} onToChange={v => { setTo(v); resetSelection(); }}/>
        <select value={person} aria-label="Filter by person" onChange={e => { setPerson(e.target.value); resetSelection(); }}>
          <option value="">All people</option>{people.map(p => <option value={p.id} key={p.id}>{p.display_name}</option>)}
        </select>
        <button className="admin-button secondary" onClick={event => { setPointer(event.detail > 0); setForm("draft"); }}><FilePlus2 size={15}/>Draft report</button>
      </div>
    </div>
    {filtered && <div className="er-filtered">
      {from && to && from > to ? "Choose an end date on or after the start date." :
        (from ? formatWorkOsFullDate(from) : "Any start") + " – " + (to ? formatWorkOsFullDate(to) : "Any end")}
      <button onClick={clear}><X size={14}/> Clear filters</button>
    </div>}
    {selected && !report ? <div className="er-message" role="status">This report isn’t in the preview. <AdminButton onClick={clear}>View queue</AdminButton></div>
    : !report ? <div className="er-empty"><Empty title={filtered ? "No matching reports" : "No reports in this view"}
      body={filtered ? "Clear the filters to see the whole queue." : "Reports will appear here as they become available."}/></div>
    : <div className="er-layout">
      <div ref={list} className="er-list" role="group" aria-label="Report queue">
        {rows.map((row, i) => <button key={row.id} className="er-row" aria-current={i === index} onClick={() => choose(row)}
          onKeyDown={e => {
            const next = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : null;
            if (next === null || !rows[next]) return;
            e.preventDefault();
            list.current?.querySelectorAll<HTMLButtonElement>(".er-row")[next].focus();
            setSelected(rows[next].id);
          }}>
          <Avatar name={nameOf(row)} size={36}/>
          <span className="er-row-text">
            <b>{nameOf(row)}</b>
            <span>{row.title?.replace(/^EOD · /,"") || "End-of-day report"}</span>
            <small>{formatWorkOsFullDate(row.report_date)}{view === "all" && " · " + views.find(([key]) => key === row.status)?.[1]}</small>
            <small>{row.submitted_at ? "Submitted " + formatWorkOsDateTime(row.submitted_at) : "Not submitted"}</small>
          </span>
          <ChevronRight size={15} aria-hidden/>
        </button>)}
      </div>
      <article ref={reader} tabIndex={-1} className="er-page" aria-label={nameOf(report) + " report"}>
        <div className="er-navigation">
          <button className="er-back" onClick={back}><ArrowLeft size={15}/> Reports</button>
          <span aria-live="polite">{index + 1} of {rows.length}</span>
          <button aria-label="Previous report" disabled={!index} onClick={() => choose(rows[index - 1])}><ChevronLeft size={16}/></button>
          <button aria-label="Next report" disabled={index + 1 === rows.length} onClick={() => choose(rows[index + 1])}><ChevronRight size={16}/></button>
        </div>
        <ReportReader key={report.id} report={report} scenario={scenario} {...links}
          decide={(action, viaPointer) => { setPointer(viaPointer); setForm(action); }} note={notes[report.id]}/>
      </article>
    </div>}
    {form && <ReviewForm mode={form} report={report} reports={reports} people={people} pointer={pointer}
      note={report && notes[report.id]} update={note => setNotes(current => ({ ...current, [report.id]: note }))}
      close={() => setForm(null)} openReport={row => { setForm(null); clear(); setView("all"); choose(row); }}/>}
  </div>;
}
