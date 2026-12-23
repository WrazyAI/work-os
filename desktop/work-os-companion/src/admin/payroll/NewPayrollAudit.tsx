import { useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { currentPayrollWindowForDate, payrollIsStandardWindow, payrollPayDateForThrough, payrollWindowDayCount } from "@wrazy/work-os-shared/payroll/window";
import { payrollFullDate } from "@wrazy/work-os-shared/payroll/dates";
import { ADMIN_STALE_MS, statusLabel, todayIso } from "../data";
import { PersonPrint } from "../DispatchArt";
import { Picker } from "../Picker";
import { AdminButton, Notice } from "../ui";
import { desktopPayroll, desktopPayrollKey } from "./api";
import { PayrollCalendar } from "./PayrollCalendar";
import { PayrollPanel, periodText, useSendOnce } from "./parts";

export type StartedAudit = {
  reviewId: string; personId: string; name: string; payDate: string; window: { from: string; through: string };
};

/** A retry after a transport failure must not queue a second audit. The key is
 * reused only for the same employee and the same window until the server
 * accepts the submission; changing either starts a fresh request. */
export function auditRequestKey(previous: { personId: string; from: string; through: string; key: string } | null, input: {
  personId: string; from: string; through: string;
}) {
  return previous?.personId === input.personId && previous.from === input.from && previous.through === input.through
    ? previous
    : { ...input, key: crypto.randomUUID() };
}

export function auditWindowError(from: string, through: string, today: string) {
  if (!from || !through) return "Choose a start and end date.";
  if (from > through) return "The end date must not precede the start date.";
  if (from > today) return "The start date cannot be in the future.";
  if (through > today) return "The end date cannot be in the future.";
  return payrollWindowDayCount(from, through) > 31 ? "Choose a window of 31 days or fewer." : null;
}

/** Start an audit for one person and one window. The same window always maps to
 * one audit on the server, so an existing one is named before anything runs. */
export function NewPayrollAudit({ organizationId, userId, onClose, onOpen }: {
  organizationId: string; userId: string; onClose: () => void;
  onOpen: (audit: StartedAudit, started: boolean) => void;
}) {
  const today = todayIso();
  const [personId, setPersonId] = useState("");
  const [range, setRange] = useState(() => {
    const current = currentPayrollWindowForDate(today);
    return { from: current.from, through: current.through };
  });
  const { from, through } = range;
  const problem = auditWindowError(from, through, today);
  const request = useRef<Parameters<typeof auditRequestKey>[0]>(null);
  const cache = useQueryClient();
  const api = desktopPayroll(organizationId);
  const keys = desktopPayrollKey(organizationId, userId);
  const payDate = payrollPayDateForThrough(through || today);
  const roster = useQuery({
    queryKey: [...keys, "candidates", payDate],
    queryFn: ({ signal }) => api.candidates(payDate, signal),
    staleTime: ADMIN_STALE_MS,
    retry: false,
  });
  const standard = !problem && payrollIsStandardWindow(payDate, from, through);
  const candidates = useMemo(() => (roster.data?.items ?? [])
    .filter((row) => row.active && row.mapped && (row.status !== "approved" || !standard)), [roster.data, standard]);
  const selected = candidates.find((person) => person.personId === personId);
  // The list endpoint is the only place an exact window can be looked up.
  const existing = useQuery({
    queryKey: [...keys, "audits", "existing", personId, from, through],
    queryFn: async ({ signal }) => {
      const page = await api.audits({ q: selected!.displayName.trim().slice(0, 80), from, through }, null, signal);
      return page.items.find((row) => row.personId === personId && row.window.from === from && row.window.through === through) ?? null;
    },
    enabled: Boolean(selected) && !problem,
    staleTime: 0,
    retry: false,
  });
  const match = selected && !problem ? existing.data ?? null : null;
  const running = match?.analysisStatus === "queued" || match?.analysisStatus === "running";
  const locked = running || match?.status === "approved";
  const start = useMutation({
    mutationFn: async (person: { personId: string; displayName: string }): Promise<StartedAudit> => {
      request.current = auditRequestKey(request.current, { personId: person.personId, from, through });
      const run = await api.start({ personId: person.personId, payDate, from, through, requestKey: request.current.key });
      return { reviewId: run.reviewId, personId: person.personId, name: person.displayName, payDate, window: { from, through } };
    },
    onSuccess: (audit) => {
      request.current = null;
      void cache.invalidateQueries({ queryKey: keys });
      onOpen(audit, true);
    },
  });
  const sendStart = useSendOnce(start.mutateAsync);
  const checking = Boolean(selected) && !problem && existing.isFetching;
  return <PayrollPanel open onClose={() => { if (!start.isPending) onClose(); }} title="New audit"
    subtitle="Running an audit does not approve hours."
    footer={<div className="dk-foot">
      <AdminButton onClick={onClose} disabled={start.isPending}>Cancel</AdminButton>
      <AdminButton variant="primary" disabled={!selected || start.isPending || Boolean(problem) || locked || checking}
        onClick={() => { if (selected) sendStart(selected); }}>
        {start.isPending ? "Starting audit…" : match && match.analysisRevision > 0 ? "Re-analyze" : "Run audit"}
      </AdminButton>
    </div>}>
    <div className="pr-new-audit" aria-busy={start.isPending || undefined}>
      <div className="pr-field">
        <span aria-hidden="true">Employee</span>
        <Picker ariaLabel="Employee" searchLabel="Find an employee" value={personId}
          placeholder={roster.isPending ? "Loading employees…" : "Choose an employee"}
          disabled={start.isPending || !candidates.length}
          options={candidates.map((person) => ({
            value: person.personId, label: person.displayName, lead: <PersonPrint personId={person.personId} name={person.displayName} />,
          }))}
          onChange={(value) => { setPersonId(value); start.reset(); }} />
        <span className="sr-only" role="status">{roster.isPending ? "Loading eligible employees" : ""}</span>
      </div>
      {roster.error ? <Notice tone="err" action={<AdminButton variant="ghost" onClick={() => void roster.refetch()}>Retry</AdminButton>}>{roster.error.message}</Notice> : null}
      {roster.data && !candidates.length ? <Notice tone="warn">No one can be audited for this pay date. An employee needs an active, verified time-tracking mapping and an unapproved period.</Notice> : null}

      <fieldset disabled={start.isPending}>
        <legend className="sr-only">Review window</legend>
        <PayrollCalendar limited today={today} from={from} through={through}
          update={(nextFrom, nextThrough) => { setRange({ from: nextFrom, through: nextThrough }); start.reset(); }} />
      </fieldset>

      {/* An existing audit takes this place: the dates are already above. */}
      <div className="pr-new-summary" role="status" hidden={Boolean(match) && standard}>
        {problem ? <p>{problem}</p> : <>
          <p><b>{periodText(from, through)}</b> · {payrollWindowDayCount(from, through)} day{from === through ? "" : "s"}</p>
          <p>Pay date {payrollFullDate(payDate)}{standard ? "" : ". A partial window can be analyzed but not approved."}</p>
        </>}
      </div>
      {match ? <div className="pr-existing">
        <p><b>{match.displayName} already has this audit.</b> {running ? "An analysis is running now." : `${statusLabel(match.status)}${match.analysisRevision > 0 ? `, revision ${match.analysisRevision}` : ""}.`}</p>
        <p>{running ? "Open it to follow the progress." : match.status === "approved" ? "Reopen it before analyzing it again."
          : "Running it again adds a revision, not a duplicate."}</p>
        <AdminButton disabled={start.isPending} onClick={() => onOpen({
          reviewId: match.reviewId, personId: match.personId, name: match.displayName, payDate: match.payDate, window: match.window,
        }, false)}>Open audit</AdminButton>
      </div> : null}
      {existing.error ? <Notice tone="warn">Existing audits could not be checked. Running this window again updates its audit; it never creates a duplicate.</Notice> : null}
      {start.error ? <Notice tone="err">{start.error.message}</Notice> : null}
    </div>
  </PayrollPanel>;
}
