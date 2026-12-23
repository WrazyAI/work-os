import { useEffect, useId, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { formatWorkOsFullDate } from "../dateFormat";
import { PaperDatePicker } from "../PaperDatePicker";
import { adminKeys, fetchAdminReports, normalizeReports, todayIso } from "./data";
import { ExitMotion } from "./ExitMotion";
import { Picker, type PickerOption } from "./Picker";
import { filedText, personNameOf, reportStatusText, type Decision } from "./reviewModel";
import type { ReportsResponse, WorkOsReportRow } from "./types";
import { AdminButton, CheckField, Drawer, Notice } from "./ui";

/** What a manager has typed for one decision on one report. */
export type DecisionNote = { text: string; edited: boolean; version: string };
export type DecisionNotes = Map<string, DecisionNote>;
export const noteKey = (reportId: string, decision: Decision) => `${reportId}:${decision}`;
export const hasNote = (report: WorkOsReportRow, note: DecisionNote | undefined) =>
  Boolean(note && (note.text.trim() || (note.edited && note.version !== filedText(report))));

/** The manager's text goes with the decision only when it was asked for and
 * really differs: the server files any different text as a new version. */
export function decisionBody(report: WorkOsReportRow, decision: Decision, note: DecisionNote | undefined) {
  const version = note?.edited && note.version.trim() && note.version !== filedText(report) ? note.version : undefined;
  return { status: decision, manager_notes: note?.text.trim() || undefined, ...(version ? { markdown: version } : {}) };
}

export function DecisionDialog({ report, decision, note, saving, error, onNote, onConfirm, onClose }: {
  report: WorkOsReportRow;
  decision: Decision;
  note: DecisionNote | undefined;
  saving: boolean;
  error: string | null;
  onNote: (note: DecisionNote) => void;
  onConfirm: () => void;
  onClose: () => void;
}) {
  const id = useId();
  const notes = useRef<HTMLTextAreaElement | null>(null);
  const version = useRef<HTMLTextAreaElement | null>(null);
  const [checked, setChecked] = useState(false);
  const value = note ?? { text: "", edited: false, version: "" };
  const approving = decision === "approved";
  const blank = value.edited && !value.version.trim();
  const unchanged = value.edited && value.version === filedText(report);
  useEffect(() => { notes.current?.focus({ preventScroll: true }); }, []);
  const confirm = () => {
    setChecked(true);
    if (blank) version.current?.focus();
    else onConfirm();
  };
  return (
    <Drawer
      open
      onClose={onClose}
      title={approving ? "Approve this report?" : "Request changes?"}
      subtitle={`${personNameOf(report)} · ${formatWorkOsFullDate(report.report_date, "No date")}`}
      width={540}
      backdropClassName="dk-panel dk-confirm db-dialog"
      footer={<div className="dk-foot">
        <AdminButton variant="ghost" onClick={onClose}>{saving ? "Close" : "Cancel"}</AdminButton>
        <AdminButton variant="primary" disabled={saving} onClick={confirm}>{saving ? approving ? "Approving…" : "Sending…" : approving ? "Approve report" : "Request changes"}</AdminButton>
      </div>}
    >
      <div className="dk-form">
        {error ? <Notice tone="err">{error}</Notice> : null}
        <div className="dk-field">
          <label htmlFor={`${id}-notes`}>Notes for the employee</label>
          <textarea id={`${id}-notes`} ref={notes} rows={4} value={value.text} disabled={saving} placeholder={approving ? "Optional" : "What should change before they send it again?"} aria-describedby={`${id}-hint`} onChange={(event) => onNote({ ...value, text: event.target.value })} />
          <small id={`${id}-hint`}>{approving ? "Saved with the approval, where the employee can read it." : value.text.trim() ? "The report goes back to the employee with this note." : "The report goes back to the employee. A note tells them what to fix."}</small>
        </div>
        <CheckField label="Include a manager version" checked={value.edited} disabled={saving} onChange={(edited) => { setChecked(false); onNote({ ...value, edited, version: value.version || filedText(report) }); }} />
        {value.edited ? (
          <div className="dk-field db-version">
            <label htmlFor={`${id}-version`}>Manager version</label>
            <textarea id={`${id}-version`} ref={version} rows={9} value={value.version} disabled={saving} aria-invalid={checked && blank || undefined} aria-describedby={`${id}-version-hint`} onChange={(event) => onNote({ ...value, version: event.target.value })} />
            <small id={`${id}-version-hint`} className={checked && blank ? "is-error" : undefined} role={checked && blank ? "alert" : undefined}>{blank ? "Write the manager version, or untick it." : unchanged ? "Edit the text to save your own version. Unchanged text is not saved again." : "Saved beside the employee’s report, which stays exactly as they sent it."}</small>
          </div>
        ) : null}
      </div>
      <ExitMotion layer=".admin-drawer-backdrop" />
    </Drawer>
  );
}

export function DraftDialog({ people, peopleError, initialPersonId, saving, error, onDraft, onOpenReport, onClose }: {
  people: PickerOption[];
  peopleError: boolean;
  initialPersonId: string;
  saving: boolean;
  error: string | null;
  onDraft: (personId: string, date: string) => void;
  onOpenReport: (report: WorkOsReportRow) => void;
  onClose: () => void;
}) {
  const [personId, setPersonId] = useState(initialPersonId);
  const [date, setDate] = useState(() => todayIso());
  const [checked, setChecked] = useState(false);
  const body = useRef<HTMLDivElement | null>(null);
  useEffect(() => { body.current?.querySelector<HTMLElement>("button")?.focus({ preventScroll: true }); }, []);
  // One report per person and day. Asking about exactly that pair finds it even
  // when the queue behind the dialog is showing another view or range.
  const filters = { status: "", personId, from: date, to: date };
  const existing = useQuery<ReportsResponse>({
    queryKey: adminKeys.reports(filters),
    queryFn: () => fetchAdminReports(filters),
    select: normalizeReports,
    enabled: Boolean(personId && date),
    staleTime: 0,
  });
  const found = personId ? existing.data?.reports[0] : undefined;
  const checking = Boolean(personId) && existing.isPending;
  const rebuildable = found?.status === "draft" || found?.status === "rejected";
  const name = people.find((person) => person.value === personId)?.label ?? "This person";
  const submit = () => {
    setChecked(true);
    if (!personId) body.current?.querySelector<HTMLElement>("button")?.focus();
    else onDraft(personId, date);
  };
  return (
    <Drawer
      open
      onClose={onClose}
      title="Draft a report"
      subtitle="Builds the day’s report from what was recorded. Nothing is submitted."
      width={500}
      backdropClassName="dk-panel dk-confirm db-dialog"
      footer={<div className="dk-foot">
        {found && rebuildable ? <AdminButton variant="ghost" disabled={saving} onClick={submit}>{saving ? "Rebuilding…" : "Rebuild draft"}</AdminButton> : <AdminButton variant="ghost" onClick={onClose}>{saving ? "Close" : "Cancel"}</AdminButton>}
        {found ? <AdminButton variant="primary" disabled={saving} onClick={() => onOpenReport(found)}>Open existing report</AdminButton>
          : <AdminButton variant="primary" disabled={saving || checking} onClick={submit}>{saving ? "Drafting…" : checking ? "Checking…" : "Draft report"}</AdminButton>}
      </div>}
    >
      <div className="dk-form" ref={body}>
        {error ? <Notice tone="err">{error}</Notice> : null}
        <div className="dk-pair">
          <div className="dk-field">
            <span>Person</span>
            <Picker ariaLabel="Draft report person" value={personId} options={people} placeholder="Choose a person" searchLabel="Search people" disabled={saving} onChange={setPersonId} />
            {checked && !personId ? <small className="is-error" role="alert">Choose a person first.</small> : peopleError && !people.length ? <small className="is-error">The people list did not load. Close this and refresh the page.</small> : null}
          </div>
          <div className="dk-field">
            <span>Report date</span>
            <PaperDatePicker showIcon value={date} max={todayIso()} label="Draft report date" triggerClassName="dk-date" disabled={saving} onChange={(next) => { if (next) setDate(next); }} />
          </div>
        </div>
        <p className="db-guard" role="status">
          {found ? <><b>{name} already has a report for this day.</b> {reportStatusText(found.status)}. {found.status === "draft" ? "Rebuilding refreshes the recorded evidence and keeps the employee’s own words."
            : found.status === "rejected" ? "Rebuilding refreshes the recorded evidence and moves it back to Drafts."
              : "A report that has been sent cannot be drafted again."}</>
            : existing.isError ? "Could not check for an existing report. A report that has been sent is never overwritten."
              : personId && !checking ? "No report exists for this day yet." : ""}
        </p>
      </div>
      <ExitMotion layer=".admin-drawer-backdrop" />
    </Drawer>
  );
}
