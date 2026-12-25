import { useEffect, useId, useRef, useState, type FormEvent } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  HOLIDAY_MAX_DAYS, HOLIDAY_NAME_MAX, holidayLength, parseHoliday, type CompanyHoliday, type HolidayField,
} from "@wrazy/work-os-shared/holidays";
import { useNotifications } from "../NotificationFlyouts";
import { PaperDatePicker } from "../PaperDatePicker";
import { adminKeys, ADMIN_STALE_MS, createHoliday, deleteHoliday, fetchHolidays, normalizeHolidays, updateHoliday, type HolidayDraft, type HolidayFlagChange } from "./data";
import { WAITING_FOR_CONNECTION } from "./SettingsPage";
import { AdminCard, AdminRowsSkeleton, Notice, Pill } from "./ui";
import { Button } from "../ui/Button";
import { formatWorkOsDay, formatWorkOsRange, workOsToday } from "../dateFormat";

const EMPTY: HolidayDraft = { name: "", startsOn: "", endsOn: "" };

const addDays = (date: string, days: number) => new Date(Date.parse(`${date}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
/** "Fri, Dec 25", or both ends of a longer one. */
const holidayWhen = ({ startsOn, endsOn }: Pick<CompanyHoliday, "startsOn" | "endsOn">) => startsOn === endsOn ? formatWorkOsDay(startsOn, { weekday: "short" }) : formatWorkOsRange(startsOn, endsOn);

/** Only what the server reported moving in the flag queue. */
export function holidayReceipt(lead: string, flags?: HolidayFlagChange) {
  const count = (value: number, verb: string) => `${value} flag${value === 1 ? "" : "s"} ${verb}.`;
  return [
    lead,
    flags?.cleared ? count(flags.cleared, "cleared") : "",
    flags?.restored ? count(flags.restored, "returned") : "",
  ].filter(Boolean).join(" ");
}

/** Name, first day, and an optional last day. Used to add and to edit. */
function HolidayForm({ initial, submitLabel, busyLabel, busy, error, autoFocus = false, onSubmit, onCancel }: {
  initial: HolidayDraft;
  submitLabel: string;
  busyLabel: string;
  busy: boolean;
  error: unknown;
  autoFocus?: boolean;
  onSubmit: (draft: HolidayDraft) => void;
  onCancel?: () => void;
}) {
  const id = useId();
  const form = useRef<HTMLFormElement>(null);
  const [draft, setDraft] = useState(initial);
  const [problem, setProblem] = useState<{ field: HolidayField; error: string } | null>(null);
  const change = (patch: Partial<HolidayDraft>) => {
    setProblem(null);
    setDraft((current) => {
      const next = { ...current, ...patch };
      // A last day that no longer follows the first one means a single day.
      const lost = next.endsOn && (!next.startsOn || next.endsOn <= next.startsOn || next.endsOn > addDays(next.startsOn, HOLIDAY_MAX_DAYS - 1));
      return lost ? { ...next, endsOn: "" } : next;
    });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    const parsed = parseHoliday(draft);
    if (!parsed.ok) {
      setProblem(parsed);
      form.current?.querySelector<HTMLElement>(`[data-field="${parsed.field}"] :is(input, button)`)?.focus();
      return;
    }
    onSubmit(parsed.holiday);
  };
  const invalid = (field: HolidayField) => problem?.field === field;
  const describe = (field: HolidayField) => invalid(field) ? `${id}-problem` : undefined;

  return (
    <form ref={form} className="holiday-form" onSubmit={submit} noValidate>
      <div className="holiday-fields">
        <label className="admin-field holiday-name" data-field="name">
          <span>Name</span>
          <input
            type="text" value={draft.name} readOnly={busy} maxLength={HOLIDAY_NAME_MAX} placeholder="Christmas Day" autoFocus={autoFocus}
            aria-invalid={invalid("name") || undefined} aria-describedby={describe("name")}
            onChange={(event) => change({ name: event.target.value })}
          />
        </label>
        <div className="admin-field" data-field="startsOn">
          <span aria-hidden>First day</span>
          <PaperDatePicker
            showIcon label={`First day${draft.startsOn ? `, ${formatWorkOsDay(draft.startsOn, { weekday: "short" })}` : ""}`}
            value={draft.startsOn} placeholder="Choose a day" triggerClassName="holiday-date" disabled={busy}
            aria-invalid={invalid("startsOn")} aria-describedby={describe("startsOn")}
            onChange={(startsOn) => change({ startsOn })}
          />
        </div>
        <div className="admin-field" data-field="endsOn">
          <span aria-hidden>Last day (optional)</span>
          <PaperDatePicker
            showIcon label={`Last day, ${draft.endsOn ? formatWorkOsDay(draft.endsOn, { weekday: "short" }) : "same day"}`}
            value={draft.endsOn} placeholder="Same day" triggerClassName="holiday-date"
            clearable clearLabel="Same day" disabled={busy || !draft.startsOn}
            min={draft.startsOn || undefined} max={draft.startsOn ? addDays(draft.startsOn, HOLIDAY_MAX_DAYS - 1) : undefined}
            aria-invalid={invalid("endsOn")} aria-describedby={describe("endsOn")}
            onChange={(endsOn) => change({ endsOn })}
          />
        </div>
      </div>
      {problem ? <p className="holiday-problem" id={`${id}-problem`} role="alert">{problem.error}</p> : null}
      {error && !problem ? <Notice tone="err">{(error as Error).message}</Notice> : null}
      <div className="holiday-form-actions">
        <Button type="submit" kind="primary" disabled={busy}>{busy ? busyLabel : submitLabel}</Button>
        {onCancel ? <Button disabled={busy} onClick={onCancel}>Cancel</Button> : null}
      </div>
    </form>
  );
}

/** Asks before a day goes back to being an ordinary one. */
function RemoveDialog({ holiday, onClose }: { holiday: CompanyHoliday; onClose: (confirmed: boolean) => void }) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    if (dialog.current && !dialog.current.open) dialog.current.showModal();
  }, []);
  return (
    <dialog
      ref={dialog} className="admin-confirm-dialog" aria-labelledby={titleId}
      {...({ closedby: "any" } as Record<string, string>)}
      onClose={(event) => onClose(event.currentTarget.returnValue === "confirm")}
    >
      <div className="admin-confirm-dialog-body">
        <h1 id={titleId}>Remove {holiday.name}?</h1>
        <p className="admin-confirm-dialog-copy">
          {holidayWhen(holiday)} {holiday.endsOn < workOsToday() ? "becomes an ordinary day again. Any flags this holiday cleared come back." : "goes back to normal. Reminders start again, and any flags this holiday cleared come back."}
        </p>
        <form method="dialog" className="admin-confirm-dialog-actions">
          <Button type="submit" value="cancel" autoFocus>Cancel</Button>
          <Button kind="danger" type="submit" value="confirm">Remove holiday</Button>
        </form>
      </div>
    </dialog>
  );
}

/** Settings → Holidays: the days off everyone shares. */
export function HolidaysSettings() {
  const queryClient = useQueryClient();
  const notifications = useNotifications();
  const [editing, setEditing] = useState<string | null>(null);
  const [removing, setRemoving] = useState<CompanyHoliday | null>(null);
  /** Remounts the add form empty after a save, and only then. */
  const [added, setAdded] = useState(0);
  const page = useRef<HTMLDivElement>(null);
  const today = workOsToday();

  const list = useQuery({ queryKey: adminKeys.holidays(), queryFn: fetchHolidays, select: normalizeHolidays, staleTime: ADMIN_STALE_MS });
  // A holiday moves flags, so every administration count is read again.
  const refresh = () => queryClient.invalidateQueries({ queryKey: ["work-os", "admin"] });
  const add = useMutation({
    mutationFn: createHoliday,
    // A saved holiday whose answer could not be read comes back empty.
    onSuccess: ({ holiday, flags }, draft) => {
      const saved = holiday ?? draft;
      void refresh();
      setAdded((count) => count + 1);
      notifications.success(holidayReceipt(`${saved.name}, ${holidayWhen(saved)}.`, flags), "Holiday added");
    },
  });
  const edit = useMutation({
    mutationFn: ({ id, draft }: { id: string; draft: HolidayDraft }) => updateHoliday(id, draft),
    onSuccess: ({ holiday, flags }, { id, draft }) => {
      const saved = holiday ?? draft;
      void refresh();
      closeEditor(id);
      notifications.success(holidayReceipt(`${saved.name}, ${holidayWhen(saved)}.`, flags), "Holiday saved");
    },
  });
  const remove = useMutation({
    mutationFn: (holiday: CompanyHoliday) => deleteHoliday(holiday.id),
    onSuccess: ({ flags }, holiday) => {
      void refresh();
      notifications.success(holidayReceipt(`${holiday.name}, ${holidayWhen(holiday)}.`, flags), "Holiday removed");
      page.current?.querySelector<HTMLElement>("[data-field=name] input")?.focus();
    },
    // Someone else may have removed it already; show the list as it is.
    onError: () => void refresh(),
  });

  function closeEditor(id: string) {
    setEditing(null);
    requestAnimationFrame(() => page.current?.querySelector<HTMLElement>(`[data-holiday-edit="${CSS.escape(id)}"]`)?.focus());
  }

  const holidays = list.data?.holidays ?? [];
  const upcoming = holidays.filter((holiday) => holiday.endsOn >= today);
  const past = holidays.filter((holiday) => holiday.endsOn < today).reverse();
  const waiting = add.isPaused || edit.isPaused || remove.isPaused;

  const rows = (items: CompanyHoliday[]) => (
    <ul className="admin-rows spaced holiday-list">
      {items.map((holiday) => {
        const days = holidayLength(holiday);
        return (
          <li key={holiday.id}>
            {editing === holiday.id ? (
              <HolidayForm
                initial={{ name: holiday.name, startsOn: holiday.startsOn, endsOn: holiday.endsOn === holiday.startsOn ? "" : holiday.endsOn }}
                submitLabel="Save holiday" busyLabel="Saving…" autoFocus
                busy={edit.isPending} error={edit.error}
                onSubmit={(draft) => edit.mutate({ id: holiday.id, draft })}
                onCancel={() => closeEditor(holiday.id)}
              />
            ) : <>
              <span>
                {holiday.name}
                <small>{holidayWhen(holiday)}{days > 1 ? ` · ${days} days` : ""}</small>
              </span>
              {holiday.startsOn <= today && holiday.endsOn >= today ? <Pill tone="ok">Today</Pill> : null}
              <div className="holiday-row-actions">
                <Button data-holiday-edit={holiday.id} disabled={edit.isPending || remove.isPending} onClick={() => { edit.reset(); setEditing(holiday.id); }}>Edit<span className="sr-only"> {holiday.name}</span></Button>
                <Button kind="danger" disabled={remove.isPending} onClick={() => { remove.reset(); setRemoving(holiday); }}>{remove.isPending && remove.variables?.id === holiday.id ? "Removing…" : "Remove"}<span className="sr-only"> {holiday.name}</span></Button>
              </div>
            </>}
          </li>
        );
      })}
    </ul>
  );

  return (
    <div className="admin-grid admin-settings-page holiday-page" ref={page}>
      {waiting ? <Notice tone="warn">{WAITING_FOR_CONNECTION}</Notice> : null}
      {list.error && !list.data ? (
        <Notice tone="err" action={<Button disabled={list.isFetching} onClick={() => void list.refetch()}>{list.isFetching ? "Trying…" : "Try again"}</Button>}>
          Holidays couldn’t be loaded. {(list.error as Error).message}
        </Notice>
      ) : null}
      <AdminCard title="Add a holiday" detail="One day, or a first and last day">
        <HolidayForm key={added} initial={EMPTY} submitLabel="Add holiday" busyLabel="Adding…" busy={add.isPending} error={add.error} onSubmit={(draft) => add.mutate(draft)} />
      </AdminCard>
      {list.error && !list.data ? null : (
        <AdminCard title="Coming up">
          {list.isLoading ? <AdminRowsSkeleton label="Loading holidays" rows={3} />
            : upcoming.length ? rows(upcoming)
              : <p className="admin-empty-note">No holidays ahead. Add one above.</p>}
          {remove.error ? <Notice tone="err">{(remove.error as Error).message}</Notice> : null}
        </AdminCard>
      )}
      {past.length ? <AdminCard title="Past">{rows(past)}</AdminCard> : null}
      <p className="admin-disclaimer">
        On a holiday, late and missing clock-in flags, check-ins, recaps, and report reminders rest for everyone in this workspace. Adding a past day clears the flags it explains. Recorded work and pay don’t change.
      </p>
      {removing ? <RemoveDialog holiday={removing} onClose={(confirmed) => {
        const target = removing;
        setRemoving(null);
        if (confirmed) remove.mutate(target);
      }} /> : null}
    </div>
  );
}
