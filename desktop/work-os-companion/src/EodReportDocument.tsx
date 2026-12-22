import {
  parseEodInline,
  parseEodMarkdown,
  splitEodNoteRow,
  splitEodRecapRow,
  splitEodTaskRow,
  type EodDocument,
  type EodSection,
  type EodSectionLine,
} from "@wrazy/work-os-shared/eod-document";
import { AlertTriangle, Check, ChevronDown, CircleDashed, CornerDownRight, FileText } from "lucide-react";
import EodSectionIcon from "./EodSectionIcon";
import "./styles/eod-report.css";

function Inline({ text }: { text: string }) {
  return <>{parseEodInline(text).map((segment, index) => segment.href
    ? <a key={`${segment.href}:${index}`} href={segment.href} target="_blank" rel="noreferrer">{segment.text}</a>
    : <span key={`text:${index}`}>{segment.text}</span>)}</>;
}

function metaValue(document: EodDocument, label: string): string {
  return document.meta.find((item) => item.label.toLowerCase() === label)?.value ?? "";
}

function goalSourceLabel(value: string): string {
  const key = value.trim().toLowerCase();
  if (key === "employee") return "Employee goal";
  if (key === "suggested") return "Suggested goal";
  if (key === "ai_draft") return "AI draft";
  if (key === "accepted_suggestion") return "Accepted suggestion";
  return "";
}

function cleanHeading(heading: string): string {
  return heading.replace(/\s*\(\d+\)\s*$/, "");
}

function bulletCount(section: EodSection): number {
  return section.lines.filter((line) => line.kind === "bullet").length;
}

/** Legacy documents can carry the same part twice, such as "Completed today"
 * and "Work completed". Show every line under the first heading. */
function mergedSection(sections: EodSection[], key: EodSection["key"]): EodSection | undefined {
  const matching = sections.filter((section) => section.key === key && section.lines.length);
  return matching.length ? { ...matching[0]!, lines: matching.flatMap((section) => section.lines) } : undefined;
}

function CompletedRow({ line, showProject = false }: { line: EodSectionLine; showProject?: boolean }) {
  const parts = splitEodTaskRow(line.text);
  return <li className="eod-doc-row eod-report-task">
    <span className="eod-report-check" aria-hidden><Check size={12} strokeWidth={3} /></span>
    <span className="eod-doc-main eod-report-task-main">
      <span className="eod-doc-title">
        <Inline text={parts.title} />
        {parts.count > 1 ? <span className="eod-doc-count">×{parts.count}</span> : null}
      </span>
      {showProject && parts.project ? <span className="eod-doc-project">{parts.project}</span> : null}
      {parts.outside ? <span className="eod-doc-outside eod-report-task-note">{parts.outside}</span> : null}
    </span>
    {parts.time ? <time className="eod-doc-time">{parts.time}</time> : null}
  </li>;
}

function TaskRow({ line }: { line: EodSectionLine }) {
  const parts = splitEodTaskRow(line.text);
  return <li className="eod-doc-row eod-report-task is-next">
    <span className="eod-doc-main eod-report-task-main">
      <span className="eod-doc-title">
        <Inline text={parts.title} />
        {parts.count > 1 ? <span className="eod-doc-count">×{parts.count}</span> : null}
      </span>
      {parts.project ? <span className="eod-doc-project">{parts.project}</span> : null}
      {parts.outside ? <span className="eod-doc-outside eod-report-task-note">{parts.outside}</span> : null}
    </span>
    {parts.time ? <time className="eod-doc-time">{parts.time}</time> : null}
  </li>;
}

function RecapRow({ line }: { line: EodSectionLine }) {
  const parts = splitEodRecapRow(line.text);
  if (!parts) return <NoteRow line={line} />;
  return <li className="eod-doc-row eod-report-recap">
    <span className="eod-doc-main eod-report-task-main">
      <span className="eod-doc-title"><Inline text={parts.headline} /></span>
      <span className="eod-report-recap-meta">
        {parts.label ? <time className="eod-doc-time">{parts.label}</time> : null}
        {parts.provenance ? <span className="eod-doc-project">{parts.provenance}</span> : null}
      </span>
    </span>
  </li>;
}

function NoteRow({ line }: { line: EodSectionLine }) {
  const parts = splitEodNoteRow(line.text);
  return <li className="eod-doc-row eod-report-note-row">
    <span className="eod-doc-main eod-report-task-main">
      <span className="eod-doc-title"><Inline text={parts.title} /></span>
      {parts.note ? <span className="eod-doc-project"><Inline text={parts.note} /></span> : null}
    </span>
  </li>;
}

/** Completed work groups by project so each project reads once, instead of
 * repeating on every task row. When most projects hold a single task the
 * headings would outnumber the work, so the rows name their project instead. */
function GroupedCompletedRows({ lines }: { lines: EodSectionLine[] }) {
  const groups = new Map<string, EodSectionLine[]>();
  const notes = lines.filter((line) => line.kind === "note");
  const tasks = lines.filter((line) => line.kind === "bullet");
  for (const line of tasks) {
    const project = splitEodTaskRow(line.text).project ?? "Other work";
    const rows = groups.get(project) ?? [];
    rows.push(line);
    groups.set(project, rows);
  }
  if (!groups.size && !notes.length) return null;
  const singleOtherWork = groups.size === 1 && groups.has("Other work");
  const scattered = groups.size > 2 && tasks.length < groups.size * 2;
  return <>
    {scattered ? <ul className="eod-doc-rows eod-report-rows">
      {tasks.map((line, index) => <CompletedRow key={index} line={line} showProject />)}
    </ul> : groups.size ? <div className={`eod-report-groups${groups.size === 1 ? " is-single" : ""}`}>
      {[...groups.entries()].map(([project, rows]) => <section key={project} className="eod-report-group" aria-label={project}>
        {!singleOtherWork ? <h4 className="eod-doc-group-label eod-report-group-label">
          <span className="eod-doc-project">{project}</span>
          <span>{rows.length}</span>
        </h4> : null}
        <ul className="eod-doc-rows eod-report-rows">
          {rows.map((line, index) => <CompletedRow key={index} line={line} />)}
        </ul>
      </section>)}
    </div> : null}
    {notes.length ? <ul className="eod-report-notes">
      {notes.map((line, index) => <li key={index} className="eod-doc-note"><Inline text={line.text} /></li>)}
    </ul> : null}
  </>;
}

function LaneRows({ section }: { section: EodSection }) {
  return <ul className="eod-doc-rows eod-report-lane-list">
    {section.lines.map((line, index) => {
      if (line.kind === "note") return <li key={index} className="eod-doc-note"><Inline text={line.text} /></li>;
      if (section.key === "next") return <TaskRow key={index} line={line} />;
      if (section.key === "progress") return <RecapRow key={index} line={line} />;
      return <NoteRow key={index} line={line} />;
    })}
  </ul>;
}

function Lane({ section }: { section: EodSection }) {
  const count = bulletCount(section);
  const Icon = section.key === "progress" ? CircleDashed : section.key === "blocked" ? AlertTriangle : CornerDownRight;
  return <section className={`eod-report-lane is-${section.key}${count ? "" : " is-clear"}`} aria-label={section.heading}>
    <header className="eod-report-lane-head">
      <span className="eod-report-lane-mark" aria-hidden><Icon size={15} /></span>
      <h3>{cleanHeading(section.heading)}</h3>
      {count ? <span className="eod-report-lane-count">{count}</span> : null}
    </header>
    <LaneRows section={section} />
  </section>;
}

function ExtraRows({ section }: { section: EodSection }) {
  return <ul className="eod-doc-rows eod-report-extra-rows">
    {section.lines.map((line, index) => {
      if (line.kind === "note") return <li key={index} className="eod-doc-note"><Inline text={line.text} /></li>;
      if (section.key === "completed") return <CompletedRow key={index} line={line} />;
      if (section.key === "progress") return <RecapRow key={index} line={line} />;
      if (section.key === "next") return <TaskRow key={index} line={line} />;
      return <NoteRow key={index} line={line} />;
    })}
  </ul>;
}

function ExtraSection({ section }: { section: EodSection }) {
  if (!section.lines.length) return null;
  return <section className={`eod-report-extra is-${section.key}`} aria-label={section.heading}>
    <header className="eod-report-extra-head">
      <span className="eod-report-extra-mark" aria-hidden><EodSectionIcon heading={section.heading} size={15} /></span>
      <h3>{cleanHeading(section.heading)}</h3>
    </header>
    <ExtraRows section={section} />
  </section>;
}

function EvidenceLines({ section }: { section: EodSection }) {
  if (!section.lines.length) return null;
  return <ul className="eod-report-evidence-lines">
    {section.lines.map((line, index) => <li key={index} className="eod-doc-row">
      <Inline text={line.text} />
    </li>)}
  </ul>;
}

function EvidenceSection({ section }: { section: EodSection }) {
  return <section className="eod-report-extra eod-report-evidence-inline" aria-label={section.heading}>
    <header className="eod-report-extra-head">
      <span className="eod-report-extra-mark" aria-hidden><EodSectionIcon heading={section.heading} size={15} /></span>
      <h3>{cleanHeading(section.heading)}</h3>
    </header>
    <EvidenceLines section={section} />
  </section>;
}

function ReferenceSection({ section, keepNotes = false }: { section: EodSection; keepNotes?: boolean }) {
  const count = section.key === "summary" ? 0 : bulletCount(section);
  if (!count && !(keepNotes && section.lines.length)) return null;
  return <section className="eod-doc-section eod-report-appendix-section" aria-label={section.heading}>
    <div className="eod-doc-label eod-report-appendix-label">
      <h3>
        <EodSectionIcon heading={section.heading} className="eod-doc-section-icon" />
        <span>{cleanHeading(section.heading)}</span>
      </h3>
      {count ? <span>{count}</span> : null}
    </div>
    <div className="eod-doc-body eod-report-appendix-content"><ExtraRows section={section} /></div>
  </section>;
}

function sameText(text: string): string {
  return text.replace(/\s+/g, " ").trim();
}

/** The recorded day behind a finished report, set as quiet reference rows.
 * The report's own lines are stored in this document word for word, so only
 * what the reader above has not shown yet is listed. */
function RecordedDay({ document, alreadyShown }: { document: EodDocument; alreadyShown: readonly string[] }) {
  const shown = new Set(alreadyShown.map(sameText));
  const unseen = document.sections
    .map((section) => ({ ...section, lines: section.lines.filter((line) => line.text && !shown.has(sameText(line.text))) }))
    .filter((section) => section.lines.length);
  const sections = unseen.length || document.appendix.length ? unseen : document.sections;
  const goal = metaValue(document, "goal");
  const context = [metaValue(document, "role profile"), metaValue(document, "session")].filter((value) => value && !/^not set$/i.test(value));
  return <article className="eod-report eod-document is-record" aria-label="Recorded day">
    {context.length ? <p className="eod-report-context-line">{context.map((value) => <span key={value}>{value}</span>)}</p> : null}
    {goal && !/^no goal was recorded\.?$/i.test(goal) ? <p className="eod-report-record-goal"><span>Goal</span> {goal}</p> : null}
    {sections.map((section, index) => <ReferenceSection key={`${index}:${section.heading}`} section={section} keepNotes />)}
    {document.appendix.map((section, index) => <ReferenceSection key={`record:${index}:${section.heading}`} section={section} />)}
    {document.closing ? <p className="eod-doc-closing eod-report-closing"><Inline text={document.closing} /></p> : null}
  </article>;
}

export default function EodReportDocument({ markdown, collapseEvidence = false, alreadyShown }: {
  markdown: string;
  collapseEvidence?: boolean;
  /** Lines a finished report already shows above this document. */
  alreadyShown?: readonly string[];
}) {
  const document = parseEodMarkdown(markdown);
  const summary = document.summary?.lines.find((line) => line.text)?.text ?? "";
  const sections = document.sections.filter((section) => section.key !== "summary");
  const appendixCount = document.appendix.reduce((count, section) => count + bulletCount(section), 0);
  const roleValue = metaValue(document, "role profile");
  const goalValue = metaValue(document, "goal");
  const role = roleValue && !/^not set$/i.test(roleValue) ? roleValue : "";
  const goal = goalValue && !/^no goal was recorded\.?$/i.test(goalValue) ? goalValue : "";
  const session = metaValue(document, "session");
  const source = goalSourceLabel(metaValue(document, "goal source"));
  const completed = mergedSection(sections, "completed");
  const lanes = (["progress", "blocked", "next"] as const).flatMap((key) => mergedSection(sections, key) ?? []);
  const evidence = mergedSection(sections, "evidence");
  const extras = sections.filter((section) => !["completed", "progress", "blocked", "next", "evidence"].includes(section.key));

  if (!summary && !sections.length) return <p className="eod-doc-empty eod-report-empty">Nothing to preview yet.</p>;
  if (alreadyShown) return <RecordedDay document={document} alreadyShown={alreadyShown} />;

  return <article className="eod-report eod-document" aria-label="End-of-day report">
    {goal ? <header className="eod-report-goal">
      <div className="eod-report-goal-top">
        <span className="eod-report-goal-context">
          {role ? <span className="eod-report-role">{role}</span> : null}
          {session ? <span className="eod-report-session">{session}</span> : null}
        </span>
        {source ? <span className="eod-report-goal-source">{source}</span> : null}
      </div>
      <p className="eod-report-goal-line"><span>Goal</span><strong>{goal}</strong></p>
    </header> : role || session ? <p className="eod-report-context-line">
      {role ? <span>{role}</span> : null}
      {session ? <span>{session}</span> : null}
    </p> : null}

    {summary ? <section className="eod-report-lead" aria-label="Summary">
      <p className="eod-report-lead-text"><Inline text={summary} /></p>
    </section> : null}

    {completed && completed.lines.length ? <section className="eod-report-block eod-report-completed" aria-label={completed.heading}>
      <header className="eod-report-block-head">
        <span className="eod-report-mark is-completed" aria-hidden><Check size={16} strokeWidth={2.7} /></span>
        <h3>{cleanHeading(completed.heading)}</h3>
        <span className="eod-report-count">{bulletCount(completed)}</span>
      </header>
      <GroupedCompletedRows lines={completed.lines} />
    </section> : null}

    {lanes.length ? <div className="eod-report-lanes">
      {lanes.map((section) => <Lane key={section.key} section={section} />)}
    </div> : null}

    {extras.map((section, index) => <ExtraSection key={`${index}:${section.heading}`} section={section} />)}

    {evidence && evidence.lines.length ? (collapseEvidence
      ? <details className="eod-submitted-source eod-report-index eod-report-evidence-index">
        <summary>
          <span className="eod-report-index-mark" aria-hidden><EodSectionIcon heading={evidence.heading} size={15} /></span>
          <span className="eod-report-index-title">{cleanHeading(evidence.heading)}</span>
          <span className="eod-report-index-count">{bulletCount(evidence)} {bulletCount(evidence) === 1 ? "entry" : "entries"}</span>
          <ChevronDown size={15} className="eod-report-chevron" aria-hidden />
        </summary>
        <div className="eod-report-index-body"><EvidenceLines section={evidence} /></div>
      </details>
      : <EvidenceSection section={evidence} />) : null}

    {document.closing ? <p className="eod-doc-closing eod-report-closing"><Inline text={document.closing} /></p> : null}

    {document.appendix.length ? <details className="eod-doc-appendix eod-report-index">
      <summary>
        <span className="eod-report-index-mark" aria-hidden><FileText size={15} /></span>
        <span className="eod-report-index-title">Full record</span>
        <span className="eod-report-index-count">{appendixCount} {appendixCount === 1 ? "entry" : "entries"}</span>
        <ChevronDown size={15} className="eod-report-chevron" aria-hidden />
      </summary>
      <div className="eod-doc-appendix-body eod-report-appendix-body">
        {document.appendix.map((section, index) => <ReferenceSection key={`${index}:${section.heading}`} section={section} />)}
      </div>
    </details> : null}
  </article>;
}
