import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Check, ChevronDown, ShieldAlert } from "lucide-react";
import { formatWorkOsDateTime, formatWorkOsFullDate } from "../dateFormat";
import { eodStructuredFromReport } from "../eodStructured";
import { EodStructuredReadingView } from "../EodStructuredReadingView";
import { adminPreviewConcerns } from "./adminFixtures";
import { adminKeys, normalizeEvidence, normalizeIntervals, statusLabel, todayIso } from "./data";
import { AdminButton, Drawer } from "./ui";
import type { PeopleResponse, WorkOsReportRow as Report } from "./types";

const tabs = ["Report", "Evidence", "Recaps", "History"] as const;
type Decision = "approved" | "rejected";
export type Note = { text: string; version: string };
const labels = { approved: "Approved", rejected: "Changes requested", pending_review: "Awaiting review", draft: "Draft" };
const personName = (report: Report) => report.person?.display_name || "Unmapped person";

export function ReportReader({ report, scenario, decide, note, openConcerns, openEvidence, openRecaps }: {
  report: Report; scenario: string | null; decide: (action: Decision, pointer: boolean) => void; note?: Note;
  openEvidence: (id: string) => void; openRecaps: () => void;
  openConcerns: (id: string, name: string) => void;
}) {
  const [tab, setTab] = useState<typeof tabs[number]>("Report");
  const client = useQueryClient();
  const id = report.person_id;
  const date = report.report_date;
  const structured = eodStructuredFromReport(report);
  const text = report.submitted_markdown ?? report.markdown;
  const concerns = id && scenario !== "sparse" ? adminPreviewConcerns("dense", "pending").concerns
    .filter(row => row.personId === id && row.concernDate === date).length : 0;
  const recaps = id ? normalizeIntervals(client.getQueryData(adminKeys.reportIntervals(id, date))).intervals : [];
  const evidence = id ? normalizeEvidence(client.getQueryData(adminKeys.reportEvidence(id, date))).evidence
    .filter(row => row.evidence_date.slice(0, 10) === date && row.person_id === id) : [];
  const sources = [...new Set(evidence.map(item => item.source))];
  const pending = report.status === "pending_review";
  return <>
    <header className="er-heading">
      <div><h2>{personName(report)}</h2><p>{formatWorkOsFullDate(date)} · {labels[report.status]}</p></div>
      {concerns > 0 && id && <button className="admin-concern-flag is-watch" onClick={() => openConcerns(id, personName(report))}>
        <ShieldAlert size={15}/>{concerns} concern{concerns === 1 ? "" : "s"}
      </button>}
    </header>
    <div className="er-sections" role="group" aria-label="Report sections">
      {tabs.map(label => <button key={label} aria-pressed={tab === label} onClick={() => setTab(label)}>{label}</button>)}
    </div>
    <div key={tab} className="er-content" data-section={tab}>
      {tab === "Report" && report.manager_notes && <aside><strong>Manager notes</strong><p>{report.manager_notes}</p></aside>}
      {structured && (tab === "Report" || tab === "Evidence") && <EodStructuredReadingView report={structured} variant="admin"/>}
      {tab === "Report" && !structured && <pre>{text || "No report text available."}</pre>}
      {tab === "Evidence" && <>
        <h3>Activity recorded that day</h3>
        <small>Activity gives context. It cannot establish attendance, productivity, or completion.</small>
        {sources.map(source => {
          const items = evidence.filter(row => row.source === source);
          return <details key={source}>
            <summary>{statusLabel(source)} · {items.length}<ChevronDown size={15}/></summary>
            {items.map(row => <div key={row.id} className="er-entry"><strong>{row.title || "Activity record"}</strong><p>{row.summary}</p></div>)}
          </details>;
        })}
        {!sources.length && <p>No separate activity records in this preview.</p>}
        {id && <AdminButton onClick={() => openEvidence(id)}>View person’s evidence</AdminButton>}
      </>}
      {tab === "Recaps" && <>
        <h3>Interval recaps</h3>
        {recaps.length ? recaps.map(item => <div className="er-entry" key={item.id}>
          <small>{item.label} · {statusLabel(item.reviewStatus)}</small><p>{item.headline}</p><small>{item.detail}</small>
          {item.recordedActivity?.map((row, index) => <p key={index}>{row.description} · {row.relation}</p>)}
        </div>) : <p>No recaps available for this report day.</p>}
        <AdminButton onClick={openRecaps}>Open recap inbox</AdminButton>
      </>}
      {tab === "History" && <>
        <h3>Report history</h3>
        {report.versions?.map(v => <div className="er-entry" key={v.id}>{statusLabel(v.version_kind)} <small>{formatWorkOsDateTime(v.created_at)}</small></div>)}
        {!report.versions?.length && <p>No version history available.</p>}
        {report.reviewed_at && <div className="er-entry">{labels[report.status]} <small>{formatWorkOsDateTime(report.reviewed_at)}</small></div>}
        {report.manager_notes && <p>{report.manager_notes}</p>}
        {text && <details><summary>Raw report text <ChevronDown size={15}/></summary><pre>{text}</pre></details>}
      </>}
    </div>
    {pending && <footer className="er-decision">
      <small>{note?.text || note?.version ? "Local draft" : "Preview only"}</small>
      <button className="admin-button secondary" onClick={e => decide("rejected", e.detail > 0)}>Request changes</button>
      <button className="admin-button primary" onClick={e => decide("approved", e.detail > 0)}><Check size={15}/>Approve</button>
    </footer>}
  </>;
}

export function ReviewForm({ mode, report, reports, people, pointer, note, update, close, openReport }: {
  mode: Decision | "draft"; report?: Report; reports: Report[]; people: PeopleResponse["people"]; pointer: boolean;
  note?: Note; update: (note: Note) => void; close: () => void; openReport: (row: Report) => void;
}) {
  const [person, setPerson] = useState("");
  const [date, setDate] = useState(todayIso);
  const [confirming, setConfirming] = useState(false);
  const [custom, setCustom] = useState(!!note?.version);
  const form = useRef<HTMLDivElement>(null);
  const draft = mode === "draft";
  const existing = reports.find(row => row.person_id === person && row.report_date === date);
  const input = note ?? { text: "", version: "" };
  const heading = draft ? "Draft report" : mode === "approved" ? "Approve report" : "Request changes";
  useEffect(() => {
    const drawer = form.current?.closest<HTMLElement>(".admin-drawer");
    if (!drawer) return;
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const controls = Array.from(drawer.querySelectorAll<HTMLElement>("button:enabled,select:enabled,input:enabled,textarea:enabled"))
        .filter(node => node.getClientRects().length);
      const first = controls[0], last = controls.at(-1);
      if (document.activeElement === (event.shiftKey ? first : last)) {
        event.preventDefault();
        (event.shiftKey ? last : first)?.focus();
      }
    };
    drawer.addEventListener("keydown", trap);
    return () => drawer.removeEventListener("keydown", trap);
  }, []);
  useEffect(() => {
    form.current?.closest(".admin-drawer-body")?.scrollTo(0,0);
    form.current?.querySelector<HTMLElement>("select,textarea,h3")?.focus({ preventScroll: true });
  }, [confirming]);
  if (!draft && report?.status !== "pending_review") return null;
  return <Drawer open title={heading} width={490} backdropClassName={pointer ? "er-dialog er-pointer" : "er-dialog"}
    subtitle={!draft && report ? personName(report) + " · " + formatWorkOsFullDate(report.report_date) : undefined} onClose={close}
    footer={<div className="er-actions">
      <AdminButton onClick={confirming ? () => setConfirming(false) : close}>{confirming ? "Back" : "Close"}</AdminButton>
      {confirming ? <AdminButton variant="primary" onClick={close}>Close preview</AdminButton> :
        draft && existing ? <AdminButton onClick={() => openReport(existing)}>Open existing report</AdminButton> :
        <AdminButton variant="primary" disabled={draft ? !person || !date || date > todayIso() : custom && !input.version.trim()}
          onClick={() => setConfirming(true)}>{draft ? "Review request" : "Preview decision"}</AdminButton>}
    </div>}>
    <div className="er-form" ref={form}>
      <small>Preview only. Nothing will be sent or saved to the workspace.</small>
      {confirming ? <>
        <h3 tabIndex={-1}>{draft ? "Draft request" : "Proposed decision"}</h3>
        {draft ? <p>{people.find(p => p.id === person)?.display_name} · {formatWorkOsFullDate(date)}</p> :
          <><p>{labels[mode]}</p><strong>Notes for the employee</strong><pre>{input.text || "No notes added."}</pre>
            {custom && <><strong>Manager version</strong><pre>{input.version}</pre></>}</>}
      </> : draft ? <>
        <label>Person<select value={person} onChange={e => setPerson(e.target.value)}>
          <option value="">Choose a person</option>{people.map(p => <option key={p.id} value={p.id}>{p.display_name}</option>)}
        </select></label>
        <label>Report date<input type="date" max={todayIso()} value={date} onChange={e => setDate(e.target.value)}/></label>
        {existing && <p role="status">A report already exists for this day.</p>}
        {!people.length && <p>No people available to draft for.</p>}
      </> : <>
        <label>Notes for the employee<textarea rows={5} value={input.text} onChange={e => update({ ...input, text: e.target.value })}
          placeholder={mode === "approved" ? "Optional feedback" : "What should change before resubmission?"}/></label>
        <label className="er-check"><input type="checkbox" checked={custom} onChange={e => {
          setCustom(e.target.checked);
          if (!e.target.checked) update({ ...input, version: "" });
        }}/> Include a manager version</label>
        {custom && <label>Manager version<textarea rows={8} value={input.version}
          onChange={e => update({ ...input, version: e.target.value })}/></label>}
      </>}
    </div>
  </Drawer>;
}
