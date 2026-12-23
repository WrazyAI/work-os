import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { FacePrint, ProofPrint, type Study } from "./ReviewPrints";
import { Check, ChevronDown, ShieldAlert } from "lucide-react";
import { formatWorkOsDateTime, formatWorkOsFullDate } from "../dateFormat";
import { eodStructuredFromReport } from "../eodStructured";
import { EodStructuredReadingView } from "../EodStructuredReadingView";
import { adminPreviewConcerns } from "./adminFixtures";
import { parseEodMarkdown } from "./eod";
import { adminKeys, normalizeEvidence, normalizeIntervals, statusLabel, todayIso } from "./data";
import { AdminButton, Drawer } from "./ui";
import type { PeopleResponse, WorkOsReportRow as Report } from "./types";

const tabs = ["Report", "Evidence", "Recaps", "History"] as const;
export type Decision = "approved" | "rejected";
export type Note = { text: string; version: string; custom: boolean };
const labels: Record<string, string> = { approved: "Approved", rejected: "Changes requested", pending_review: "Awaiting review", draft: "Draft" };
export const reportStatusText = (status: string) => labels[status] ?? statusLabel(status);
const personNameOf = (report: Report) => report.person?.display_name || "Unmapped person";
const sourceTitle = (source: string) => source === "github" ? "GitHub" : source === "ghl" ? "GoHighLevel" : statusLabel(source);
const versionTitle = (kind: string) => ({
  generated: "Prepared draft",
  draft: "Draft",
  submitted: "Submitted by employee",
  employee_submission: "Submitted by employee",
  manager_edit: "Manager edit",
} as Record<string, string>)[kind] ?? statusLabel(kind);

export function ReportReader({ study, report, personName = personNameOf(report), scenario, decide, drafts, openConcerns, openEvidence, openRecaps }: {
  study?:Study; report: Report; personName?: string; scenario: string | null;
  decide: (action: Decision, pointer: boolean) => void; drafts?: Partial<Record<Decision, Note>>;
  openEvidence: (id: string) => void; openRecaps: () => void;
  openConcerns: (id: string, name: string) => void;
}) {
  const compare = study==="Proof";
  const sections = compare ? tabs.slice(1) : tabs;
  const [chosen, setTab] = useState<typeof tabs[number]>("Report");
  const tab = compare && chosen==="Report" ? "Evidence" : chosen;
  const client = useQueryClient();
  const content = useRef<HTMLDivElement>(null);
  const id = report.person_id;
  const date = report.report_date;
  const structured = eodStructuredFromReport(report);
  const text = report.submitted_markdown ?? report.markdown;
  const legacy = structured ? null : parseEodMarkdown(text ?? "");
  const concerns = id && scenario !== "sparse" && scenario !== "empty" ? adminPreviewConcerns("dense", "pending").concerns
    .filter(row => row.personId === id && row.concernDate === date).length : 0;
  const recaps = id ? normalizeIntervals(client.getQueryData(adminKeys.reportIntervals(id, date))).intervals : [];
  const evidence = id ? normalizeEvidence(client.getQueryData(adminKeys.reportEvidence(id, date))).evidence
    .filter(row => row.evidence_date.slice(0, 10) === date && (!row.person_id || row.person_id === id)) : [];
  const sources = [...new Set(evidence.map(item => item.source))];
  const pending = report.status === "pending_review";
  const draftActions = (["approved", "rejected"] as const).filter(action => {
    const note = drafts?.[action];
    return note && (note.custom || note.text || note.version);
  }).map(action => action === "approved" ? "Approve" : "Request changes");
  function resetDocumentScroll() {
    content.current?.closest<HTMLElement>(".er-page")?.scrollTo?.({ top: 0 });
  }
  function selectTab(next: typeof tabs[number], focusIndex?: number) {
    setTab(next);
    resetDocumentScroll();
    if (focusIndex !== undefined) {
      content.current?.parentElement?.querySelectorAll<HTMLButtonElement>(".er-sections button")[focusIndex]?.focus();
    }
  }
  const documentBody = <>
          {report.manager_notes && <aside className="er-manager-note"><strong>Manager notes</strong><p>{report.manager_notes}</p></aside>}
          {structured ? <EodStructuredReadingView report={structured} variant="admin"/>
            : legacy && (legacy.sections.length || legacy.summary) ? <div className="er-legacy">
              {legacy.title && <p className="er-legacy-title">{legacy.title}</p>}
              {legacy.meta.length > 0 && <dl className="er-legacy-meta">
                {legacy.meta.map(line => <div key={line.label}><dt>{line.label}</dt><dd>{line.value}</dd></div>)}
              </dl>}
              {[...(legacy.summary ? [legacy.summary] : []), ...legacy.sections.filter(section => section !== legacy.summary)].map(section => <section className="er-legacy-section" key={section.heading}>
                <h3>{section.heading}</h3>
                {section.lines.length
                  ? <ul>{section.lines.map((line, lineIndex) => <li key={lineIndex} className={line.kind === "note" ? "is-note" : undefined}>{line.text}</li>)}</ul>
                  : <p className="er-muted">No entry recorded.</p>}
              </section>)}
              {legacy.closing && <p className="er-caveat">{legacy.closing}</p>}
            </div>
            : <pre className="er-submitted-text">{text || "No report text available."}</pre>}
        </>;
  return <>
    <div className="er-document">
      <header className="er-heading">
        {study && <span className="rp-stamp"><FacePrint id={id}/></span>}
        <div>
          <h2>{personName}</h2>
          <p><span>{formatWorkOsFullDate(date)}</span><span aria-hidden>·</span><span>{reportStatusText(report.status)}</span></p>
        </div>
        {concerns > 0 && id && <button type="button" className="admin-concern-flag is-watch" onClick={() => openConcerns(id, personName)}>
          <ShieldAlert size={15} aria-hidden/>{concerns} concern{concerns === 1 ? "" : "s"}
        </button>}
        {compare && <ProofPrint/>}
      </header>
      {compare && <div className="er-content rp-original" data-section="Report">{documentBody}</div>}
      <div className="er-sections" role="group" aria-label="Report sections">
        {sections.map((label, index) => <button key={label} type="button" aria-pressed={tab === label}
          onClick={() => selectTab(label)}
          onKeyDown={event => {
            const target = ({ ArrowLeft: (index + sections.length - 1) % sections.length, ArrowRight: (index + 1) % sections.length, Home: 0, End: sections.length - 1 } as Record<string, number>)[event.key];
            if (target === undefined) return;
            event.preventDefault();
            selectTab(sections[target], target);
          }}>{label}</button>)}
      </div>
      <div key={tab} ref={content} className="er-content" data-section={tab}>
        {tab === "Report" && documentBody}
        {tab === "Evidence" && <>
          {structured && <EodStructuredReadingView report={structured} variant="admin"/>}
          <section className="er-day-evidence" aria-label="Activity recorded that day">
            <h3>Activity recorded that day</h3>
            <p className="er-caveat">Activity gives context. It cannot establish attendance, productivity, or completion.</p>
            {sources.map(source => {
              const items = evidence.filter(row => row.source === source);
              const count = `${items.length} ${items.length === 1 ? "record" : "records"}`;
              return <details className="er-source" key={source}>
                <summary aria-label={`Activity recorded that day, ${sourceTitle(source)}, ${count}`}>
                  <span>{sourceTitle(source)}</span><small>{count}</small><ChevronDown size={15} aria-hidden/>
                </summary>
                <div className="er-source-body">
                  {items.map((row, itemIndex) => <article key={row.id || `${source}-${itemIndex}`} className="er-entry">
                    <strong>{row.title || "Activity record"}</strong>
                    {row.summary && <p>{row.summary}</p>}
                  </article>)}
                </div>
              </details>;
            })}
            {!sources.length && <p className="er-muted">No separate activity records in this preview.</p>}
            {id && <div className="er-actions-inline"><AdminButton variant="secondary" onClick={() => openEvidence(id)}>View person’s evidence</AdminButton></div>}
          </section>
        </>}
        {tab === "Recaps" && <section className="er-day-evidence er-recaps" aria-label="Interval recaps">
          <div className="er-section-heading">
            <h3>Interval recaps</h3>
            {recaps.length > 0 && <small>{recaps.length} {recaps.length === 1 ? "interval" : "intervals"} recorded for the report day</small>}
          </div>
          {recaps.length ? <div className="er-stack">{recaps.map(item => <article className="er-entry er-recap" key={item.id || item.label}>
            <div className="er-entry-head">
              <strong>{item.label}</strong>
              <span className="er-recap-meta">
                <span className="er-recap-status" data-status={item.reviewStatus}>{statusLabel(item.reviewStatus)}</span>
                {item.evidenceCount > 0 && <small>{item.evidenceCount} evidence item{item.evidenceCount === 1 ? "" : "s"}</small>}
              </span>
            </div>
            {item.headline
              ? <p className="er-recap-headline">{item.headline}</p>
              : <p className="er-recap-headline er-muted">No recap headline was recorded.</p>}
            {item.detail && <p className="er-recap-detail">{item.detail}</p>}
            {item.employeeFeedback && <div className="er-recap-feedback">
              <span>Employee note</span>
              <p>{item.employeeFeedback}</p>
            </div>}
            {item.recordedActivity?.length ? <div className="er-recap-activity">
              <span>Recorded activity</span>
              <ul>{item.recordedActivity.map((row, activityIndex) => <li key={`${item.id}-${activityIndex}`}>
                <span className="er-recap-relation" data-relation={row.relation}>
                  {row.relation === "triggered" ? "Triggered by their work" : "Performed"}
                </span>
                {row.url && /^https?:\/\//i.test(row.url)
                  ? <a href={row.url} target="_blank" rel="noreferrer">{row.description}</a>
                  : <span>{row.description}</span>}
              </li>)}</ul>
            </div> : null}
            {(item.generatedAt || item.reviewedAt || item.evidenceExpired || item.failureReason) && <small className="er-recap-provenance">
              {[
                item.generatedAt ? `Generated ${formatWorkOsDateTime(item.generatedAt)}` : null,
                item.reviewedAt
                  ? `Reviewed ${formatWorkOsDateTime(item.reviewedAt)}${item.reviewSource === "employee" ? " by the employee" : item.reviewSource === "admin" ? " by an admin" : item.reviewSource === "payroll_auto" ? " by payroll" : ""}`
                  : null,
                item.evidenceExpired ? "Evidence expired" : null,
                item.failureReason ?? null,
              ].filter(Boolean).join(" · ")}
            </small>}
          </article>)}</div> : <p className="er-muted">No recaps available for this report day.</p>}
          <div className="er-actions-inline"><AdminButton variant="secondary" onClick={openRecaps}>Open recap inbox</AdminButton></div>
        </section>}
        {tab === "History" && <section className="er-day-evidence" aria-label="Report history">
          <h3>Report history</h3>
          {(report.versions?.length || report.reviewed_at) ? <div className="er-stack">
            {report.versions?.map(version => <div className="er-entry" key={version.id}>
              <div className="er-entry-head"><strong>{versionTitle(version.version_kind)}</strong>
                <small><time dateTime={version.created_at}>{formatWorkOsDateTime(version.created_at)}</time></small></div>
            </div>)}
            {report.reviewed_at && <div className="er-entry">
              <div className="er-entry-head"><strong>{reportStatusText(report.status)}</strong>
                <small><time dateTime={report.reviewed_at}>{formatWorkOsDateTime(report.reviewed_at)}</time></small></div>
            </div>}
          </div> : <p className="er-muted">No version history available.</p>}
          {report.manager_notes && <aside className="er-manager-note"><strong>Manager notes</strong><p>{report.manager_notes}</p></aside>}
          {text && <details className="er-source er-raw">
            <summary><span>Raw report text</span><small>{report.submitted_at ? "Submitted copy" : "Draft copy"}</small><ChevronDown size={15} aria-hidden/></summary>
            <pre>{text}</pre>
          </details>}
        </section>}
      </div>
    </div>
    {pending && <footer className="er-decision">
      <small>{draftActions.length ? `Local draft · ${draftActions.join(" / ")} · not saved` : "Preview only · nothing is saved"}</small>
      <button type="button" className="admin-button secondary" onClick={event => decide("rejected", event.detail > 0)}>Request changes</button>
      <button type="button" className="admin-button primary" onClick={event => decide("approved", event.detail > 0)}><Check size={15} aria-hidden/>Approve</button>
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
  const custom = note?.custom ?? false;
  const form = useRef<HTMLDivElement>(null);
  const draft = mode === "draft";
  const existing = reports.find(row => row.person_id === person && row.report_date === date);
  const input: Note = note ?? { text: "", version: "", custom: false };
  const heading = draft ? "Draft report" : mode === "approved" ? "Approve report" : "Request changes";
  const personLabel = people.find(entry => entry.id === person)?.display_name;
  useEffect(() => {
    const drawer = form.current?.closest<HTMLElement>(".admin-drawer");
    if (!drawer) return;
    const trap = (event: KeyboardEvent) => {
      if (event.key !== "Tab") return;
      const controls = Array.from(drawer.querySelectorAll<HTMLElement>("button:enabled,a[href],select:enabled,input:enabled,textarea:enabled,summary"))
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
    form.current?.closest(".admin-drawer-body")?.scrollTo(0, 0);
    form.current?.querySelector<HTMLElement>("h3,select,textarea,button")?.focus({ preventScroll: true });
  }, [confirming]);
  if (!draft && report?.status !== "pending_review") return null;
  return <Drawer open title={heading} width={490} backdropClassName={pointer ? "er-dialog er-pointer" : "er-dialog"}
    subtitle={!draft && report
      ? (report.person?.display_name || people.find(entry => entry.id === report.person_id)?.display_name || "Unmapped person") + " · " + formatWorkOsFullDate(report.report_date)
      : undefined} onClose={close}
    footer={<div className="er-actions">
      <AdminButton onClick={confirming ? () => setConfirming(false) : close}>{confirming ? "Back" : "Close"}</AdminButton>
      {confirming ? <AdminButton variant="primary" onClick={close}>Close preview</AdminButton> :
        draft && existing ? <AdminButton variant="primary" onClick={() => openReport(existing)}>Open existing report</AdminButton> :
        <AdminButton variant="primary" disabled={draft ? !person || !date || date > todayIso() : custom && !input.version.trim()}
          onClick={() => setConfirming(true)}>{draft ? "Preview draft" : "Preview decision"}</AdminButton>}
    </div>}>
    <div className="er-form" ref={form}>
      <small className="er-form-notice">Preview only. Nothing is sent, saved, or generated.</small>
      {confirming ? <>
        <h3 tabIndex={-1}>{draft ? "Draft preview" : "Decision preview"}</h3>
        {draft ? <>
          <p>Would prepare a draft for <strong>{personLabel ?? "this teammate"}</strong> · {formatWorkOsFullDate(date)}.</p>
          <p className="er-form-note">No report was generated or saved.</p>
        </> : <>
          <p className="er-form-outcome">{mode === "approved" ? "Would approve this report." : "Would request changes."}</p>
          <div className="er-form-summary">
            <span>Notes for the employee</span>
            <pre>{input.text.trim() || "No notes added."}</pre>
          </div>
          {custom && <div className="er-form-summary">
            <span>Manager version</span>
            <pre>{input.version}</pre>
          </div>}
        </>}
      </> : draft ? <>
        <label>Person<select value={person} onChange={event => setPerson(event.target.value)}>
          <option value="">Choose a person</option>{people.map(entry => <option key={entry.id} value={entry.id}>{entry.display_name}</option>)}
        </select></label>
        <label>Report date<input type="date" max={todayIso()} value={date} onChange={event => setDate(event.target.value)}/></label>
        {existing && <p role="status" className="er-form-status">A report already exists for this day ({reportStatusText(existing.status)}).</p>}
        {!people.length && <p className="er-form-note">No people available to draft for.</p>}
      </> : <>
        <label>Notes for the employee<textarea rows={5} value={input.text} onChange={event => update({ ...input, text: event.target.value, custom })}
          placeholder={mode === "approved" ? "Optional feedback" : "What should change before resubmission?"}/></label>
        <label className="er-check"><input type="checkbox" checked={custom} onChange={event => update({ ...input, custom: event.target.checked })}/> Include a manager version</label>
        {custom && <label>Manager version<textarea rows={8} value={input.version}
          onChange={event => update({ ...input, version: event.target.value, custom: true })}/></label>}
      </>}
    </div>
  </Drawer>;
}
