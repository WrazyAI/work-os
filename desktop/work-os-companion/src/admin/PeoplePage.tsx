import type { PeoplePreview, RecordView } from "./PeoplePreview";
import { useMemo, useState } from "react";
import { ArrangementReview } from "@wrazy/work-os-shared/ui/ArrangementReview";
import { apiRequest } from "../api";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Activity, CalendarClock, FileCheck2, MessageSquareText, Search, ShieldAlert, ShieldCheck, Users } from "lucide-react";
import { useNotifications } from "../NotificationFlyouts";
import { formatWorkOsFullDate, formatWorkOsTime } from "../dateFormat";
import { buildPersonWorkdays, recapDaysFromIntervals, recapReviewLabel, recapsForDay, reportForDay } from "./adminPersonRecord";
import {
  adminKeys,
  ADMIN_DETAIL_STALE_MS,
  ADMIN_STALE_MS,
  attendanceLabel,
  attendanceTone,
  fetchAdminOverview,
  fetchPeople,
  fetchPersonDetail,
  fetchPersonEngagement,
  formatDuration,
  isoDaysAgo,
  normalizeAdminOverview,
  normalizePeople,
  normalizePersonDetail,
  normalizePersonEngagement,
  relativeTime,
  reportTone,
  setAdminPersonConcernExclusion,
  statusLabel,
  todayIso,
  updateAdminPerson,
} from "./data";
import { AdminCard, AdminControls, AdminControlsGroup, AdminRowsSkeleton, Avatar, Drawer, Empty, KeyValue, Notice, Pill, Segmented, SelectField } from "./ui";
import PeopleConcerns from "./PeopleConcerns";
import ConcernFlag from "./ConcernFlag";
import type { AdminOverview, AdminSection, AdminSectionFocus, PersonDetailResponse, PersonEngagementResponse, PlanOriginCategory, PromptEngagementSummary } from "./types";

type AttendanceFilter = "all" | "active" | "paused" | "off_shift" | "unknown";

/** The roster: every mapped person with today's recorded state, and a drawer
 * that carries the person's own record — mappings, today's measures, schedule,
 * workdays, today's recaps, reports, and the evidence summary behind their row.
 * Every measure whose record has a destination opens it. */
export default function PeoplePage({ preview, initialPersonId, initialPersonName, initialView, initialConcernId, onOpenReport, onOpenSection, onOpenRecaps, writesDisabled = false }: {
  preview?: PeoplePreview;
  initialPersonId?: string;
  initialPersonName?: string;
  initialView?: "roster" | "concerns";
  initialConcernId?: string;
  onOpenReport?: (reportId: string) => void;
  onOpenSection?: (section: AdminSection, focus?: AdminSectionFocus) => void;
  onOpenRecaps?: () => void;
  /** Preview seam: reading stays live while profile and concern writes stay off. */
  writesDisabled?: boolean;
}) {
  const queryClient = useQueryClient();
  const notifications = useNotifications();
  // The parent's focus is the source of truth: returning to the roster and
  // opening a person from the ledger both update the focus, which remounts this
  // page with the destination already selected.
  const view = initialView ?? "roster";
  const [search, setSearch] = useState("");
  const [roleFilter, setRoleFilter] = useState("");
  const [attendance, setAttendance] = useState<AttendanceFilter>("all");
  const [selectedId, setSelectedId] = useState<string | null>(initialPersonId ?? null);
  const [receipt, setReceipt] = useState<{ personId: string; message: string } | null>(null);
  const [pointerOpen, setPointerOpen] = useState(false);
  const [recordView, setRecordView] = useState<RecordView>(preview?.initial ?? "Today");
  const rosterEnabled = view === "roster" && !preview;

  const overview = useQuery<AdminOverview>({
    queryKey: adminKeys.overview(todayIso()),
    queryFn: () => fetchAdminOverview(),
    select: normalizeAdminOverview,
    staleTime: ADMIN_STALE_MS,
    enabled: rosterEnabled,
  });
  const roster = useQuery({
    queryKey: adminKeys.people(),
    queryFn: fetchPeople,
    select: normalizePeople,
    // The roster is a list read: the same `adminKeys.people()` entry five
    // sections share, so it carries the list TTL like every other reader.
    staleTime: ADMIN_STALE_MS,
    enabled: rosterEnabled,
  });
  const detail = useQuery<PersonDetailResponse>({
    queryKey: adminKeys.person(selectedId ?? ""),
    queryFn: () => fetchPersonDetail(selectedId!),
    select: normalizePersonDetail,
    enabled: rosterEnabled && !!selectedId,
    staleTime: ADMIN_DETAIL_STALE_MS,
  });
  // Delivery and presence are a supporting part of the record, not a page of
  // their own; the seven-day window matches the drawer's evidence range.
  const engagementTo = todayIso();
  const engagementFrom = isoDaysAgo(6);
  const engagement = useQuery<PersonEngagementResponse>({
    queryKey: adminKeys.engagement(selectedId ?? "", engagementFrom, engagementTo),
    queryFn: () => fetchPersonEngagement(selectedId!, engagementFrom, engagementTo),
    select: normalizePersonEngagement,
    enabled: rosterEnabled && !!selectedId,
    staleTime: ADMIN_DETAIL_STALE_MS,
  });
  // The receipt names exactly the persisted change the response carried; the
  // API is authoritative for the record it saved.
  const updatePerson = useMutation({
    mutationFn: (body: Record<string, unknown>) => updateAdminPerson(body),
    onSuccess: (result, variables) => {
      const personId = String(variables.id ?? "");
      void queryClient.invalidateQueries({ queryKey: adminKeys.people() });
      void queryClient.invalidateQueries({ queryKey: adminKeys.person(personId) });
      const name = String(result?.person?.display_name ?? detail.data?.person.display_name ?? "The person");
      if (typeof variables.active === "boolean") {
        const message = `${name} is now ${variables.active ? "active" : "inactive"} for planning and evidence.`;
        setReceipt({ personId, message });
        notifications.success(message, variables.active ? "Person activated" : "Person deactivated");
        return;
      }
      if ("role_profile_id" in variables) {
        const roleId = variables.role_profile_id == null ? "" : String(variables.role_profile_id);
        const role = roleId ? roster.data?.roleProfiles.find((profile) => profile.id === roleId)?.name ?? null : null;
        const message = role
          ? `${name} is now mapped to ${role}.`
          : roleId
            ? `${name}'s role profile was updated.`
            : `${name} is now unmapped from any role profile.`;
        setReceipt({ personId, message });
        notifications.success(message, "Role profile updated");
      }
    },
  });
  // The exclusion write is separate from the legacy person patch because it
  // resolves that person's pending concerns in the same server transaction.
  const concernExclusion = useMutation({
    mutationFn: ({ personId, excluded }: { personId: string; excluded: boolean }) =>
      setAdminPersonConcernExclusion(personId, excluded),
    onSuccess: (result, variables) => {
      void queryClient.invalidateQueries({ queryKey: adminKeys.people() });
      void queryClient.invalidateQueries({ queryKey: adminKeys.person(variables.personId) });
      void queryClient.invalidateQueries({ queryKey: ["work-os", "admin", "concerns"] });
      void queryClient.invalidateQueries({ queryKey: ["work-os", "admin", "overview"] });
      const name = String(result.person?.display_name ?? detail.data?.person.display_name ?? "The employee");
      const resolved = Math.max(0, Number(result.resolvedPending ?? 0));
      const moved = resolved
        ? ` ${resolved} pending concern${resolved === 1 ? "" : "s"} moved to Resolved.`
        : "";
      const message = variables.excluded
        ? `${name} is excluded from concern detection.${moved}`
        : `${name} is included in concern detection again.`;
      setReceipt({ personId: variables.personId, message });
      notifications.success(message, variables.excluded ? "Concerns excluded" : "Concerns included");
    },
  });

  const statusById = useMemo(() => {
    const map = new Map<string, AdminOverview["people"][number]>();
    for (const person of overview.data?.people ?? []) map.set(person.personId, person);
    return map;
  }, [overview.data]);

  const roleOptions = (roster.data?.roleProfiles ?? []).map((profile) => ({ value: profile.id, label: profile.name }));
  const people = (roster.data?.people ?? []).filter((person) => {
    const status = statusById.get(String(person.id));
    if (roleFilter === "unmapped" ? !!person.role_profile_id : roleFilter && String(person.role_profile_id ?? "") !== roleFilter) return false;
    if (attendance !== "all" && (status?.attendance.state ?? "unknown") !== attendance) return false;
    const needle = search.trim().toLowerCase();
    if (!needle) return true;
    return [String(person.display_name ?? ""), String(person.email ?? ""), status?.roleProfile ?? ""].some((value) => value.toLowerCase().includes(needle));
  });

  const selectedStatus = selectedId ? statusById.get(selectedId) ?? null : null;

  const today = todayIso();
  const personRecord = detail.data;
  const todayReport = personRecord ? reportForDay(personRecord.reports, today) : null;
  const todayRecaps = personRecord ? recapsForDay(personRecord.intervals, today) : [];
  // Older servers omit the exact per-day recap counts; the ready intervals
  // they do send are the same record, so the workday table still counts them.
  const recapDays = personRecord ? (personRecord.recapDays.length ? personRecord.recapDays : recapDaysFromIntervals(personRecord.intervals)) : [];
  const workdays = personRecord ? buildPersonWorkdays(personRecord.sessions, recapDays, 8) : [];
  const todayWorkday = workdays.find((workday) => workday.date === today) ?? null;
  const observedSeconds = todayWorkday?.observedSeconds ?? selectedStatus?.session?.observedSeconds ?? 0;
  const personTimezone = String(personRecord?.schedules?.[0]?.timezone ?? "UTC");
  const openSection = (section: AdminSection, focus?: AdminSectionFocus) => onOpenSection?.(section, focus);
  const openReport = (reportId: string) => {
    if (onOpenSection && personRecord?.person.id) openSection("review", { reportId, personId: personRecord.person.id });
    else onOpenReport?.(reportId);
  };
  const openAllRecaps = () => {
    if (onOpenSection && personRecord?.person.id) {
      openSection("tasks", {
        personId: personRecord.person.id,
        personName: personRecord.person.display_name,
        taskRecordView: "recaps",
      });
      return;
    }
    onOpenRecaps?.();
  };

  if (view === "concerns") {
    return (
      <PeopleConcerns
        preview={preview}
        initialConcernId={initialConcernId}
        initialPersonId={initialPersonId}
        initialPersonName={initialPersonName}
        writesDisabled={writesDisabled}
        onBack={() => onOpenSection?.("people", { peopleView: "roster" })}
        onOpenPerson={(personId) => onOpenSection?.("people", { personId, peopleView: "roster" })}
      />
    );
  }

  return (
    <div className="admin-grid">
      {preview ? <preview.Directory roster={roster.data} statusById={statusById} state={preview.state} retry={preview.retry}
        open={(id, pointer) => { setPointerOpen(pointer); setRecordView("Today"); setSelectedId(id); }} /> : <AdminCard icon={Users} title="Roster" detail={`${people.length} of ${roster.data?.people?.length ?? 0} teammates shown · select a person to open their record`} padded={false}
        controls={
          <AdminControls>
            <AdminControlsGroup>
              <label className="admin-search">
                <Search size={14} aria-hidden />
                <input type="search" value={search} placeholder="Search people" aria-label="Search people" onChange={(event) => setSearch(event.target.value)} />
              </label>
            </AdminControlsGroup>
            <AdminControlsGroup>
              <SelectField ariaLabel="Filter by role profile" value={roleFilter} onChange={setRoleFilter} placeholder="All roles" options={[...roleOptions, { value: "unmapped", label: "Unmapped" }]} />
            </AdminControlsGroup>
            <AdminControlsGroup>
              <Segmented<AttendanceFilter>
                ariaLabel="Filter by attendance"
                value={attendance}
                onChange={setAttendance}
                options={[
                  { value: "all", label: "All" },
                  { value: "active", label: "On shift" },
                  { value: "paused", label: "Paused" },
                  { value: "off_shift", label: "Off shift" },
                  { value: "unknown", label: "Not observed" },
                ]}
              />
            </AdminControlsGroup>
          </AdminControls>
        }
      >
        {overview.isLoading || roster.isLoading ? (
          <AdminRowsSkeleton label="Loading people" leading />
        ) : overview.error || roster.error ? (
          <div className="admin-card-body is-padded"><Notice tone="err">{((overview.error || roster.error) as Error).message}</Notice></div>
        ) : people.length ? (
          <div className="admin-table-wrap">
            <table className="admin-table admin-people-table">
              <thead>
                <tr><th>Person</th><th>Role profile</th><th>Schedule</th><th>Status now</th><th>Today</th><th>EOD</th><th>Last recap</th></tr>
              </thead>
              <tbody>
                {people.map((person) => {
                  const personId = String(person.id);
                  const status = statusById.get(personId);
                  return (
                    <tr key={personId} onClick={() => setSelectedId(personId)}>
                      <td data-label="Person">
                        <span className="admin-person">
                          <Avatar name={String(person.display_name ?? "Unknown")} personId={personId} size={30} />
                          <span className="min-w-0">
                            <b><button type="button" className="admin-record-open" aria-label={`Open ${String(person.display_name ?? "person")} record`} onClick={(event) => { event.stopPropagation(); setSelectedId(personId); }}>{String(person.display_name ?? "Unknown")}</button></b>
                            <small>
                              {person.email ? String(person.email) : "No email"}
                              {person.excluded_from_concerns === true ? " · concerns excluded" : ""}
                            </small>
                          </span>
                        </span>
                      </td>
                      <td data-label="Role profile">{status?.roleProfile ?? (person.role_profile_id ? "Mapped" : "Unmapped")}</td>
                      <td data-label="Schedule" className="admin-quiet">{status?.schedule ? `${status.schedule.arrangement === "flexible" ? "Flexible hours" : `${status.schedule.start}–${status.schedule.end}`} ${status.schedule.timezone}` : "No schedule"}</td>
                      <td data-label="Status now">
                        <Pill tone={attendanceTone(status?.attendance.state ?? "unknown")}>
                          {attendanceLabel(status?.attendance.state ?? "unknown")}{status?.attendance.freshness === "stale" ? " · stale" : ""}
                        </Pill>
                      </td>
                      <td data-label="Today" className="admin-numeric">
                        {status ? `${status.recapsToday} recap${status.recapsToday === 1 ? "" : "s"} · ${status.tasksCompletedToday} task${status.tasksCompletedToday === 1 ? "" : "s"} completed${status.evidenceToday ? ` · ${status.evidenceToday} evidence` : ""}` : "—"}
                      </td>
                      <td data-label="EOD">
                        {status?.eodToday
                          ? <Pill tone={reportTone(status.eodToday)}>{statusLabel(status.eodToday)}</Pill>
                          : <span className="admin-quiet">—</span>}
                      </td>
                      <td data-label="Last recap" className="admin-quiet">{status?.lastRecapAt ? relativeTime(status.lastRecapAt) : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="admin-card-body is-padded">
            <Empty
              title={roster.data?.people?.length ? "No people match these filters" : "No people yet"}
              body={roster.data?.people?.length ? "Clear the search or filters to see the full roster." : "People are created through onboarding or membership mapping in Settings."}
            />
          </div>
        )}
      </AdminCard>}

      <Drawer
        open={!!selectedId}
        onClose={() => { setSelectedId(null); setReceipt(null); }}
        lead={selectedId ? <Avatar name={detail.data?.person?.display_name ?? selectedStatus?.displayName ?? "Person"} personId={selectedId} size={40} /> : null}
        title={detail.data?.person?.display_name ?? selectedStatus?.displayName ?? "Person"}
        subtitle={detail.data?.person?.email ?? selectedStatus?.email ?? undefined}
        actions={selectedId ? (
          <ConcernFlag
            personId={selectedId}
            personName={detail.data?.person?.display_name ?? selectedStatus?.displayName}
            onOpen={() => {
              const personId = selectedId;
              const personName = detail.data?.person?.display_name ?? selectedStatus?.displayName;
              setSelectedId(null);
              setReceipt(null);
              onOpenSection?.("people", { personId, personName: personName ?? undefined, peopleView: "concerns" });
            }}
          />
        ) : null}
        backdropClassName={preview ? (pointerOpen ? "pd-drawer pd-pointer" : "pd-drawer") : undefined}
        width={640}
      >
        {detail.isLoading ? (
          <AdminRowsSkeleton label="Loading person details" rows={3} leading />
        ) : detail.error || !detail.data?.person ? (
          <Notice tone="err">{((detail.error as Error | null)?.message) ?? "The person record could not be loaded."}</Notice>
        ) : (
          <div className="admin-grid admin-drawer-grid admin-person-record">
            {preview && <preview.RecordNavigation view={recordView} select={setRecordView} />}
            {writesDisabled ? <Notice tone="info">Preview only. Person changes are disabled.</Notice> : null}
            <section className="admin-block" hidden={preview && recordView !== "Profile"}>
              <h3><ShieldCheck size={14} aria-hidden /> {preview ? "Connected accounts" : "Mappings"}</h3>
              <div className="admin-kv-grid">
                <KeyValue label="Nifty member" value={detail.data.person.nifty_member_id ?? "Not mapped"} mono />
                <KeyValue label="Worktivity employee" value={detail.data.person.worktivity_employee_id ?? "Not mapped"} mono />
                <KeyValue label="Role profile" value={detail.data.person.role_profile?.name ?? "Unmapped"} />
                <KeyValue label="Status" value={detail.data.person.active ? "Active" : "Inactive"} />
              </div>
              {preview ? <p className="admin-quiet">Preview only. Account and concern settings are read-only.</p> : <div className="admin-inline-fields">
                <SelectField
                  label="Role profile"
                  ariaLabel="Set role profile"
                  value={detail.data.person.role_profile_id ?? ""}
                  disabled={writesDisabled}
                  onChange={(next) => { if (!writesDisabled) updatePerson.mutate({ id: detail.data!.person.id, role_profile_id: next || null }); }}
                  options={roleOptions}
                  placeholder="Unmapped"
                />
                <label className="admin-check">
                  <input
                    type="checkbox"
                    checked={detail.data.person.active}
                    disabled={writesDisabled}
                    onChange={(event) => { if (!writesDisabled) updatePerson.mutate({ id: detail.data!.person.id, active: event.target.checked }); }}
                  />
                  Active for planning and evidence
                </label>
              </div>}
              {updatePerson.error ? <Notice tone="err">{(updatePerson.error as Error).message}</Notice> : null}
              {receipt?.personId === selectedId ? <Notice tone="ok">{receipt.message}</Notice> : null}
              {detail.data.teams.length ? (
                <div className="admin-chips">
                  {detail.data.teams.map((membership) => (
                    <Pill key={membership.team_id}>{membership.team?.name ?? "Team"}{membership.is_manager ? " · manager" : ""}</Pill>
                  ))}
                </div>
              ) : null}
            </section>

            <section className="admin-block" hidden={preview && recordView !== "Today"}>
              <h3><CalendarClock size={14} aria-hidden /> Today</h3>
              <div className="admin-today-grid">
                <div className="admin-kv">
                  <span>Status now</span>
                  <b>{selectedStatus ? `${attendanceLabel(selectedStatus.attendance.state)}${selectedStatus.attendance.freshness === "stale" ? " · stale" : ""}` : "Not observed"}</b>
                </div>
                <div className="admin-kv">
                  <span>Observed time</span>
                  <b>{selectedStatus?.session || todayWorkday ? formatDuration(observedSeconds) : "No session"}</b>
                </div>
                <Measure
                  label="Recaps"
                  value={String(Math.max(selectedStatus?.recapsToday ?? 0, todayRecaps.length))}
                  onOpen={onOpenRecaps}
                  actionLabel="Open recaps in Admin Otto"
                />
                <Measure
                  label="Completed tasks"
                  value={selectedStatus ? String(selectedStatus.tasksCompletedToday) : "—"}
                  onOpen={personRecord?.person.id ? () => openSection("tasks", { personId: personRecord.person.id, taskView: "completed" }) : undefined}
                  actionLabel="Open completed tasks for this person"
                />
                <Measure
                  label="Evidence"
                  value={selectedStatus ? String(selectedStatus.evidenceToday) : "—"}
                  onOpen={personRecord?.person.id ? () => openSection("evidence", { personId: personRecord.person.id }) : undefined}
                  actionLabel="Open evidence for this person"
                />
                <Measure
                  label="EOD"
                  value={todayReport ? statusLabel(String(todayReport.status ?? "draft")) : "—"}
                  onOpen={todayReport ? () => openReport(String(todayReport.id)) : undefined}
                  actionLabel="Open today's EOD report"
                />
              </div>
            </section>

            <section className="admin-block" hidden={preview && recordView !== "Profile"}>
              <h3><ShieldAlert size={14} aria-hidden /> Employee concerns</h3>
              <label className="admin-check">
                <input
                  type="checkbox"
                  checked={!detail.data.person.excluded_from_concerns}
                  disabled={!!preview || writesDisabled || concernExclusion.isPending}
                  onChange={(event) => {
                    if (preview || writesDisabled) return;
                    concernExclusion.mutate({
                      personId: detail.data!.person.id,
                      excluded: !event.target.checked,
                    });
                  }}
                />
                Detect attendance, recap, and EOD concerns
              </label>
              <p className="admin-quiet">
                Excluding this employee stops new concerns and admin notifications. Their resolved concern history stays in the ledger.
              </p>
              {detail.data.person.excluded_from_concerns ? (
                <Pill tone="warn" title="Excluded from concern detection">
                  Excluded
                  {detail.data.person.concerns_excluded_by_name ? ` by ${detail.data.person.concerns_excluded_by_name}` : ""}
                  {detail.data.person.concerns_excluded_at ? ` · ${relativeTime(detail.data.person.concerns_excluded_at)}` : ""}
                </Pill>
              ) : null}
              {concernExclusion.error ? <Notice tone="err">{(concernExclusion.error as Error).message}</Notice> : null}
            </section>

            {!preview && !writesDisabled && detail.data.arrangementProposal ? <ArrangementReview key={`${selectedId}:${detail.data.arrangementProposal.revision}`} proposal={detail.data.arrangementProposal} onReview={async (body) => {
              const result = await apiRequest<{ status: string; effectiveFrom?: string | null }>(`/api/work-os/admin/people/${selectedId}/arrangement`, { method: "POST", body: JSON.stringify(body) });
              void queryClient.invalidateQueries({ queryKey: adminKeys.person(selectedId ?? "") });
              void queryClient.invalidateQueries({ queryKey: ["work-os", "admin", "overview"] });
              return result;
            }} /> : null}

            <section className="admin-block" hidden={preview && recordView !== "Workdays"}>
              <h3><CalendarClock size={14} aria-hidden /> Schedule</h3>
              {detail.data.schedules.length ? (
                <ul className="admin-rows">
                  {detail.data.schedules.slice(0, 4).map((schedule, index) => (
                    <li key={index}>
                      <span>{schedule.arrangement === "flexible" ? "Flexible hours" : `${String(schedule.shift_start ?? schedule.start ?? "").slice(0, 5)}–${String(schedule.shift_end ?? schedule.end ?? "").slice(0, 5)}`}</span>
                      <small>{String(schedule.timezone ?? "")} · from {formatWorkOsFullDate(String(schedule.effective_from ?? ""))}</small>
                    </li>
                  ))}
                </ul>
              ) : (
                <p className="admin-empty-note">No schedule is mapped. Planning falls back to the workspace timezone.</p>
              )}
              {detail.data.exceptions.length ? (
                <p className="admin-quiet">{detail.data.exceptions.length} schedule exception{detail.data.exceptions.length === 1 ? "" : "s"} on record.</p>
              ) : null}
            </section>

            <section className="admin-block" hidden={preview && recordView !== "Workdays"}>
              <h3><CalendarClock size={14} aria-hidden /> Recent workdays</h3>
              {workdays.length ? (
                <div className="admin-table-wrap">
                  <table className="admin-table compact">
                    <thead><tr><th>Day</th><th>State</th><th>Observed</th><th>Recaps</th></tr></thead>
                    <tbody>
                      {workdays.map((workday) => (
                        <tr key={workday.date} className="static">
                          <td data-label="Day">{formatWorkOsFullDate(workday.date)}</td>
                          <td data-label="State">{statusLabel(workday.state)}</td>
                          <td data-label="Observed" className="admin-numeric">{workday.observedSeconds ? formatDuration(workday.observedSeconds) : "—"}</td>
                          <td data-label="Recaps" className="admin-numeric" title={workday.recapCount ? `${workday.recapCount} recap${workday.recapCount === 1 ? "" : "s"} · ${workday.recapReviewed} reviewed` : "No recaps"}>
                            {workday.recapCount ? String(workday.recapCount) : "—"}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              ) : (
                <p className="admin-empty-note">No workdays have been recorded for this person yet.</p>
              )}
            </section>

            <section className="admin-block" hidden={preview && recordView !== "Activity"}>
              <h3><Activity size={14} aria-hidden /> {preview ? "Prompt delivery · 7 days" : "Engagement (7 days)"}</h3>
              <p className="admin-quiet">What reached this person and what they did with it. Done counts reviewed recaps, submitted EOD reports, and confirmed morning plans.</p>
              {engagement.isLoading ? (
                <p className="admin-quiet">Loading the delivery record…</p>
              ) : engagement.error || !engagement.data ? (
                <Notice tone="err">The delivery record could not be loaded. Use the page refresh to try again.</Notice>
              ) : (
                <>
                  <div className="admin-table-wrap">
                    <table className="admin-table compact">
                      <thead><tr><th>Prompt</th><th>Shown</th><th>Opened</th><th>Done</th><th>Last</th></tr></thead>
                      <tbody>
                        {promptRows(engagement.data.prompts).map(({ label, summary }) => {
                          const last = lastPromptMoment(summary);
                          return (
                            <tr key={label} className="static">
                              <td data-label="Prompt">{label}</td>
                              <td data-label="Shown" className="admin-numeric">{summary.shown}</td>
                              <td data-label="Opened" className="admin-numeric">{summary.clicked}</td>
                              <td data-label="Done" className="admin-numeric">{summary.completed}</td>
                              <td data-label="Last" className="admin-quiet">{last ? relativeTime(last) : "—"}</td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  {deliveryFailureNote(engagement.data.prompts) ? <p className="admin-quiet">{deliveryFailureNote(engagement.data.prompts)}</p> : null}
                  <div className="admin-today-grid">
                    <KeyValue label="Notifications" value={`${engagement.data.bell.opens} ${engagement.data.bell.opens === 1 ? "open" : "opens"} · ${engagement.data.bell.reads} read`} />
                    <KeyValue label="Otto" value={`${engagement.data.mascot.openNow ? "Open now" : "Closed"} · ${formatDuration(engagement.data.mascot.visibleSeconds)} visible`} />
                    <KeyValue label="Morning plan" value={`${engagement.data.morningPlan.confirmedDays} confirmed`} />
                  </div>
                  <p className="admin-quiet">{presenceNote(engagement.data)}</p>
                  {planOriginNote(engagement.data.morningPlan) ? <p className="admin-quiet">{planOriginNote(engagement.data.morningPlan)}</p> : null}
                </>
              )}
            </section>

            <section className="admin-block" hidden={preview && recordView !== "Today"}>
              <h3><MessageSquareText size={14} aria-hidden /> Recaps</h3>
              {!preview && <p className="admin-quiet">Interval recaps recorded today. Open Admin Otto to confirm or correct one.</p>}
              {todayRecaps.length ? (
                <ul className="admin-recap-items">
                  {todayRecaps.slice(0, 4).map((recap, index) => {
                    const timezone = String(recap.timezone ?? personTimezone);
                    const start = formatWorkOsTime(String(recap.window_start ?? ""), timezone, "");
                    const end = formatWorkOsTime(String(recap.window_end ?? ""), timezone, "");
                    const timeLabel = start && end ? `${start}–${end}` : end || start || "Recap";
                    const detailText = String(recap.headline ?? recap.final_detail ?? recap.ai_detail ?? "").trim() || "No recap detail recorded.";
                    const reviewStatus = String(recap.review_status ?? "inferred");
                    return (
                      <li key={String(recap.id ?? index)}>
                        <div className="admin-recap-head">
                          <b>{timeLabel}</b>
                          <Pill tone={reviewStatus === "confirmed" ? "ok" : reviewStatus === "amended" ? "info" : "neutral"}>{recapReviewLabel(recap.review_status, recap.review_source)}</Pill>
                        </div>
                        <p title={detailText}>{detailText}</p>
                      </li>
                    );
                  })}
                </ul>
              ) : (
                <p className="admin-empty-note">No recaps recorded today.</p>
              )}
              {onOpenRecaps || onOpenSection ? <button type="button" className="admin-block-action" onClick={openAllRecaps}>View all recaps</button> : null}
            </section>

            <section className="admin-block" hidden={preview && recordView !== "Reports"}>
              <h3><FileCheck2 size={14} aria-hidden /> Reports</h3>
              {detail.data.reports.length ? (
                <>
                  <p className="admin-quiet admin-report-summary">
                    {detail.data.reports.length} recent report{detail.data.reports.length === 1 ? "" : "s"} ·{" "}
                    {detail.data.reports.filter((report) => String(report.status ?? "draft") === "pending_review").length} awaiting review
                  </p>
                  <ul className="admin-rows spaced admin-report-list">
                    {detail.data.reports.slice(0, 6).map((report, index) => {
                      const reportId = String(report.id ?? "");
                      const reportDate = formatWorkOsFullDate(String(report.report_date ?? ""), "Report");
                      const status = String(report.status ?? "draft");
                      const reportTitle = String(report.title ?? "").trim() || "End-of-day report";
                      return (
                        <li key={reportId || index}>
                          <button
                            type="button"
                            className="admin-report-row"
                            aria-label={`Open EOD report for ${reportDate}: ${statusLabel(status)}`}
                            onClick={() => reportId && openReport(reportId)}
                          >
                            <span className="admin-report-date">
                              <b>{reportDate}</b>
                              <small>{report.submitted_at ? `submitted ${relativeTime(String(report.submitted_at))}` : "not submitted"}</small>
                            </span>
                            <span className="admin-report-title">{reportTitle}</span>
                            <Pill tone={reportTone(status)}>{statusLabel(status)}</Pill>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : (
                <p className="admin-empty-note">No EOD reports for this person yet.</p>
              )}
              <button
                type="button"
                className="admin-block-action"
                onClick={() => personRecord?.person.id && openSection("review", { personId: personRecord.person.id })}
              >
                View all reports
              </button>
            </section>

            <section className="admin-block" hidden={preview && recordView !== "Activity"}>
              <h3><ShieldCheck size={14} aria-hidden /> Evidence (7 days)</h3>
              <div className="admin-kv-grid">
                <KeyValue label="Total" value={String(detail.data.evidenceSummary.total)} />
                <KeyValue label="Activity" value={String(detail.data.evidenceSummary.activity)} />
                <KeyValue label="Output" value={String(detail.data.evidenceSummary.output)} />
                <KeyValue label="GoHighLevel" value={String(detail.data.evidenceSummary.ghl)} />
                <KeyValue label="Disputed" value={String(detail.data.evidenceSummary.disputed)} />
              </div>
              {detail.data.evidenceSummary.ghl > 0 && personRecord?.person.id ? (
                <button
                  type="button"
                  className="admin-block-action"
                  onClick={() => openSection("evidence", { personId: personRecord.person.id, evidenceSource: "ghl" })}
                >
                  Open GoHighLevel evidence
                </button>
              ) : null}
              <p className="admin-quiet">Observed activity is neutral context. Your own retained frames preview in Evidence; teammates&apos; raw frames stay behind the flagged/disputed review rule.</p>
            </section>
          </div>
        )}
      </Drawer>
    </div>
  );
}

function promptRows(prompts: PersonEngagementResponse["prompts"]) {
  return [
    { label: "Recap", summary: prompts.recap },
    { label: "EOD", summary: prompts.eod },
    { label: "Morning plan", summary: prompts.sod },
  ];
}

/** The newest moment the person actually saw or acted on this prompt family.
 * `lastFiredAt` only covers OS notifications; a prompt shown in-app after a
 * denied permission still has a real event time. */
function lastPromptMoment(summary: PromptEngagementSummary): string | null {
  return summary.lastFiredAt ?? summary.events[0]?.occurredAt ?? null;
}

function deliveryFailureNote(prompts: PersonEngagementResponse["prompts"]): string | null {
  const failed = prompts.recap.failed + prompts.eod.failed + prompts.sod.failed;
  const denied = prompts.recap.permissionDenied + prompts.eod.permissionDenied + prompts.sod.permissionDenied;
  const parts: string[] = [];
  if (failed) parts.push(`${failed} failed delivery attempt${failed === 1 ? "" : "s"}`);
  if (denied) parts.push(`${denied} notification${denied === 1 ? "" : "s"} blocked by system permission`);
  return parts.length ? `${parts.join(" · ")}.` : null;
}

function presenceNote(data: PersonEngagementResponse): string {
  const bell = data.bell.lastOpenedAt
    ? `Bell last opened ${relativeTime(data.bell.lastOpenedAt)}`
    : "Bell not opened in this range";
  const otto = data.mascot.lastSeenAt
    ? `Otto last seen ${relativeTime(data.mascot.lastSeenAt)}`
    : "Otto was not running in this range";
  const extras: string[] = [];
  if (data.bell.itemClicks) extras.push(`${data.bell.itemClicks} notification item${data.bell.itemClicks === 1 ? "" : "s"} opened`);
  if (data.mascot.opens) extras.push(`${data.mascot.opens} Otto session${data.mascot.opens === 1 ? "" : "s"}`);
  return [bell, otto, ...extras].join(" · ");
}

function originPart(category: PlanOriginCategory, count: number): string {
  switch (category) {
    case "employee": return `${count} self-authored`;
    case "ai_draft": return `${count} AI-drafted`;
    case "ai_accepted": return `${count} accepted suggestion${count === 1 ? "" : "s"}`;
    case "ai_inferred": return `${count} AI-inferred`;
    case "mixed": return `${count} mixed`;
    case "none": return `${count} with no stated goal`;
    case "legacy_unknown": return `${count} unclassified`;
  }
}

function planOriginNote(plan: PersonEngagementResponse["morningPlan"]): string | null {
  if (!plan.confirmedDays) return null;
  const categories: PlanOriginCategory[] = ["employee", "ai_draft", "ai_accepted", "ai_inferred", "mixed", "none", "legacy_unknown"];
  const parts = categories
    .filter((category) => plan.categories[category] > 0)
    .map((category) => originPart(category, plan.categories[category]));
  return parts.length ? `Morning plans: ${parts.join(" · ")}.` : null;
}

/** One Today measure. A value the drawer can open is a real underlined control;
 * a value with no honest destination stays a quiet fact. */
function Measure({ label, value, onOpen, actionLabel }: { label: string; value: string; onOpen?: () => void; actionLabel?: string }) {
  const body = <><span>{label}</span><b>{value}</b></>;
  return onOpen
    ? <button type="button" className="admin-kv admin-kv-link" aria-label={`${actionLabel ?? label}: ${value}`} onClick={onOpen}>{body}</button>
    : <div className="admin-kv">{body}</div>;
}
