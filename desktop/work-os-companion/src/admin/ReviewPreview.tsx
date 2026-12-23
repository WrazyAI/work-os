import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ArrowLeft, ChevronLeft, ChevronRight, CircleDot, FilePlus2, X } from "lucide-react";
import { formatWorkOsFullDate, formatWorkOsDateTime, formatWorkOsTime } from "../dateFormat";
import { adminKeys, isoDaysAgo, normalizePeople, normalizeReports, todayIso } from "./data";
import { AdminButton, AdminRowsSkeleton, Avatar, Empty } from "./ui";
import { ReportRangeControl, sortReportsNewestFirst } from "./ReviewPage";
import { ReportReader, ReviewForm, reportStatusText, type Decision, type Note } from "./ReportReader";
import type { WorkOsReportRow as Report } from "./types";
import { DayPrint, FacePrint, MailPrint, ReviewSwitch, reviewStudy } from "./ReviewPrints";
import "./review-preview.css";
import "./review-studies.css";

const views = [
  ["pending_review", "Awaiting review"], ["draft", "Drafts"], ["rejected", "Changes requested"],
  ["approved", "Approved"], ["all", "All"],
] as const;
export type ReviewView = typeof views[number][0];
const personNameOf = (row: Report, people: ReturnType<typeof normalizePeople>["people"]) =>
  row.person?.display_name || people.find((person) => person.id === row.person_id)?.display_name || "Unmapped person";
const submittedLabel = (row: Report) => {
  if (!row.submitted_at) return row.status === "draft" ? "Not submitted" : "Submission time unavailable";
  const sameDay = formatWorkOsFullDate(row.submitted_at) === formatWorkOsFullDate(row.report_date);
  return "Submitted " + (sameDay ? formatWorkOsTime(row.submitted_at) : formatWorkOsDateTime(row.submitted_at));
};

export function reviewQueue(reports: Report[], person: string, from: string, to: string, view: ReviewView) {
  const scoped = sortReportsNewestFirst(reports.filter(row =>
    (!person || person === row.person_id) && (!from || row.report_date >= from) && (!to || row.report_date <= to)));
  const matching = (key: ReviewView) => key === "all" ? scoped : scoped.filter(row => row.status === key);
  return { rows: matching(view), counts: views.map(([key, label]) => ({ key, label, count: matching(key).length })) };
}

export function useReviewDrafts() {
  return useState<Record<string, Partial<Record<Decision, Note>>>>({});
}

type Props = {
  drafts: ReturnType<typeof useReviewDrafts>;
  samples: Report[]; scenario: string | null; initialView: string | null; initialId?: string; initialPerson?: string;
  retry: () => void; openEvidence: (id: string) => void; openRecaps: () => void;
  openConcerns: (id: string, name: string) => void;
};

export function ReviewPreview({ samples, scenario, initialView, initialId, initialPerson, retry, drafts: [notes, setNotes], ...links }: Props) {
  const client = useQueryClient();
  const [study, setStudy] = useState(reviewStudy);
  const [dark, setDark] = useState(() => typeof window !== "undefined" && new URLSearchParams(location.search).get("theme") === "dark");
  const [day, setDay] = useState("");
  const [today] = useState(() => todayIso());
  const [defaultFrom] = useState(() => isoDaysAgo(30));
  const people = normalizePeople(client.getQueryData(adminKeys.people())).people;
  const reports = scenario === "sparse"
    ? normalizeReports(client.getQueryData(adminKeys.reports({ status: "pending_review", personId: "", from: isoDaysAgo(30), to: today }))).reports
    : samples;
  const linked = !!(initialId || initialPerson);
  const needsWideRange = linked && reports.some(row =>
    row.report_date < defaultFrom && (row.id === initialId || row.person_id === initialPerson));
  const [view, setView] = useState<ReviewView>(linked ? "all" : views.find(([key]) => key === initialView)?.[0] ?? "pending_review");
  const [person, setPerson] = useState(initialPerson ?? "");
  const [from, setFrom] = useState(() => needsWideRange ? isoDaysAgo(365) : defaultFrom);
  const [to, setTo] = useState(today);
  const [selected, setSelected] = useState(initialId);
  const [reading, setReading] = useState(!!initialId);
  const [form, setForm] = useState<"draft" | Decision | null>(null);
  const [pointer, setPointer] = useState(false);
  const restoreFocus = useRef<"queue" | "pager" | null>(null);
  const tabs = useRef<HTMLDivElement>(null);
  const list = useRef<HTMLDivElement>(null);
  const reader = useRef<HTMLElement>(null);
  const { rows: queue, counts } = reviewQueue(reports, person, from, to, view);
  const days = [...new Set(queue.map(row => row.report_date))];
  const rows = study === "Daybook" && day ? queue.filter(r=>r.report_date===day) : queue;
  const index = selected ? rows.findIndex(row => row.id === selected) : (rows.length ? 0 : -1);
  const report = index >= 0 ? rows[index] : undefined;
  const dateChanged = from !== defaultFrom || to !== today;
  const filtered = Boolean(person) || dateChanged;
  const invalidRange = Boolean(from && to && from > to);
  const filterParts = [
    person ? `Person: ${people.find((entry) => entry.id === person)?.display_name ?? "Selected teammate"}` : null,
    dateChanged
      ? `${from ? formatWorkOsFullDate(from) : "Any start"} – ${to ? formatWorkOsFullDate(to) : "Any end"}`
      : null,
  ].filter(Boolean);
  function resetSelection() { setDay(""); setSelected(undefined); setReading(false); }
  function clear() { restoreFocus.current = "queue"; setPerson(""); setFrom(defaultFrom); setTo(today); resetSelection(); }
  function choose(row: Report) { setSelected(row.id); setReading(true); }
  function page(next: number) {
    if (!rows[next]) return;
    if (next === 0 || next === rows.length - 1) restoreFocus.current = "pager";
    choose(rows[next]);
  }
  function back() {
    setReading(false);
    requestAnimationFrame(() => list.current?.querySelector<HTMLButtonElement>('[aria-current="true"]')?.focus());
  }
  useLayoutEffect(() => {
    if (!restoreFocus.current || scenario === "loading" || scenario === "error") return;
    const target = restoreFocus.current === "pager"
      ? reader.current?.querySelector<HTMLButtonElement>(".er-pager button:not([disabled])")
      : list.current?.querySelector<HTMLButtonElement>('[aria-current="true"]');
    restoreFocus.current = null;
    (target ?? tabs.current?.querySelector<HTMLButtonElement>('[aria-pressed="true"]'))?.focus();
  }, [scenario, selected, filtered, report?.id]);
  useEffect(() => {
    if (!reading) return;
    if (reader.current) reader.current.scrollTop = 0;
    const button = list.current?.querySelector<HTMLButtonElement>('[aria-current="true"]');
    if (button?.offsetWidth) {
      button.scrollIntoView?.({ block: "nearest" });
      if (document.activeElement === document.body) reader.current?.focus({ preventScroll: true });
    } else if (!reader.current?.contains(document.activeElement)) {
      reader.current?.focus({ preventScroll: true });
    }
  }, [reading, report?.id, scenario]);
  if (scenario === "loading") return <AdminRowsSkeleton label="Loading reports" rows={5} leading />;
  if (scenario === "error") {
    return <div className="er"><div className="er-message" role="alert">Reports couldn’t load. <AdminButton onClick={() => { restoreFocus.current = "queue"; retry(); }}>Retry</AdminButton></div></div>;
  }

  return <div className={study ? "er rp" : "er"} data-study={study} data-reading={reading && !!report}
    onKeyDown={e => { if (!form && e.key === "Escape" && reader.current?.contains(e.target as Node)) back(); }}>
    <div className="er-sheet">
      <div className="er-tools">
        {study && <ReviewSwitch study={study} dark={dark} setDark={setDark} select={next=>{
          if(next===study)return;
          if(report)setSelected(report.id);
          setStudy(next);setDay("");
        }}/>}

        <div ref={tabs} role="group" aria-label="Report status" className="er-tabs">
          {counts.map(({ key, label, count }) => <button key={key} type="button" aria-pressed={view === key}
            onClick={() => { setView(key); resetSelection(); }}>{label} <span>{count}</span></button>)}
        </div>
        <div className="er-filters">
          <ReportRangeControl from={from} to={to}
            onFromChange={value => { setFrom(value); resetSelection(); }}
            onToChange={value => { setTo(value); resetSelection(); }}/>
          <select value={person} aria-label="Filter by person" onChange={event => { setPerson(event.target.value); resetSelection(); }}>
            <option value="">All people</option>{people.map(entry => <option value={entry.id} key={entry.id}>{entry.display_name}</option>)}
          </select>
          <button type="button" className="admin-button secondary" onClick={event => { setPointer(event.detail > 0); setForm("draft"); }}>
            <FilePlus2 size={15} aria-hidden/>Draft report
          </button>
        </div>
      </div>
      {study==="Daybook" && days.length>0 && <div className="rp-dates" role="group" aria-label="Report days">
        <button aria-pressed={!day} onClick={resetSelection}>All days <span>{queue.length}</span></button>
        {days.map(d=><button key={d} aria-pressed={day===d} onClick={()=>{
          setSelected(undefined);setReading(false);setDay(day===d?"":d);
        }}>{new Date(d+"T12:00:00Z").toLocaleDateString("en-US",{month:"short",day:"numeric",weekday:"short",timeZone:"UTC"})}
        <span>{queue.filter(r=>r.report_date===d).length}</span></button>)}
      </div>}
      {filtered && <div className="er-filtered" data-invalid={invalidRange || undefined}>
        {invalidRange ? <span>Choose an end date on or after the start date.</span> : <span>{filterParts.join(" · ")}</span>}
        <button type="button" onClick={clear}><X size={14} aria-hidden/> Clear filters</button>
      </div>}
      {selected && !report ? <div className="er-message" role="status">This report isn’t in the preview. <AdminButton onClick={clear}>View queue</AdminButton></div>
      : !report ? <div className="er-empty"><Empty title={filtered ? "No matching reports" : "No reports in this view"}
          body={filtered ? "Clear the filters to see the whole queue." : "Reports will appear here as they become available."}/></div>
      : <div className="er-layout">
        <div ref={list} className="er-list" role="group" aria-label="Report queue">
          {study==="Postroom" && <div className="rp-tray"><MailPrint/><div><strong>{rows.length}</strong>
            <span>{view==="pending_review"?"To review":view==="all"?"Reports":views.find(v=>v[0]===view)?.[1]}</span></div></div>}
          {study==="Daybook" && <div className="rp-day"><DayPrint date={report.report_date}/><div>
            <b>{new Date(report.report_date+"T12:00:00Z").toLocaleDateString("en-US",{weekday:"long",timeZone:"UTC"})}</b>
            <span>{formatWorkOsFullDate(report.report_date)}</span></div></div>}
          {rows.map((row, i) => {
            const active = i === index;
            const name = personNameOf(row, people);
            return <button key={row.id} type="button" className="er-row" aria-current={active ? "true" : undefined}
              onClick={() => choose(row)}
              onKeyDown={event => {
                const next = event.key === "ArrowDown" ? i + 1 : event.key === "ArrowUp" ? i - 1 : event.key === "Home" ? 0 : event.key === "End" ? rows.length - 1 : null;
                if (next === null) return;
                event.preventDefault();
                if (next === i || !rows[next]) return;
                list.current?.querySelectorAll<HTMLButtonElement>(".er-row")[next].focus();
                setSelected(rows[next].id);
              }}>
              {study?<FacePrint id={row.person_id}/>:<Avatar name={name} size={36}/>}
              <span className="er-row-text">
                <span className="er-row-top"><b>{name}</b><small>{formatWorkOsFullDate(row.report_date)}</small></span>
                <span className="er-row-title">{row.title?.replace(/^EOD · /, "") || "End-of-day report"}</span>
                <span className="er-row-meta">
                  <small>{submittedLabel(row)}</small>
                  {view === "all" && <small className="er-row-status" data-status={row.status}>{reportStatusText(row.status)}</small>}
                </span>
              </span>
              {active ? <CircleDot size={15} aria-hidden/> : <ChevronRight size={15} aria-hidden/>}
            </button>;
          })}
        </div>
        <article ref={reader} tabIndex={-1} className="er-page" aria-label={`${personNameOf(report, people)} report`}>
          <div className="er-navigation">
            <button type="button" className="er-back" onClick={back}><ArrowLeft size={15} aria-hidden/> Reports</button>
            <div className="er-pager">
              <span aria-live="polite">{index + 1} of {rows.length}</span>
              <button type="button" aria-label="Previous report" disabled={index <= 0} onClick={() => page(index - 1)}><ChevronLeft size={16} aria-hidden/></button>
              <button type="button" aria-label="Next report" disabled={index + 1 >= rows.length} onClick={() => page(index + 1)}><ChevronRight size={16} aria-hidden/></button>
            </div>
          </div>
          <ReportReader study={study} key={report.id} report={report} personName={personNameOf(report, people)} scenario={scenario} {...links}
            decide={(action, viaPointer) => { setPointer(viaPointer); setForm(action); }} drafts={notes[report.id]}/>
        </article>
      </div>}
    </div>
    {form && <ReviewForm key={`${form}:${report?.id ?? "draft"}`} mode={form} report={report} reports={reports} people={people} pointer={pointer}
      note={report && form !== "draft" ? notes[report.id]?.[form] : undefined}
      update={note => {
        if (!report || form === "draft") return;
        setNotes(current => ({ ...current, [report.id]: { ...current[report.id], [form]: note } }));
      }}
      close={() => setForm(null)}
      openReport={row => {
        setForm(null); setDay(""); setView("all"); setPerson(""); setFrom(row.report_date < defaultFrom ? row.report_date : defaultFrom); setTo(today);
        setSelected(row.id); setReading(true);
      }}/>}
  </div>;
}
