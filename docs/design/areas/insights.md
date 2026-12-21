# Insights and analytical charts

**Use when:** Changing employee Insights or administration analytical charts.

**Owns:** Question-led chart composition, exact-value fallbacks, and surface-specific information hierarchy.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing displayed metrics, freshness, or async states: [Data truth, async states, and pagination](../patterns/data-and-state.md).
- Changing series colors or theme support: [Color, type, and surface tokens](../tokens.md).
- Working on the administration surface: [Administration shell and shared contracts](../admin/shell.md).

**Implementation starting points:** [InsightsView.tsx](../../../desktop/work-os-companion/src/InsightsView.tsx), [InsightCharts.tsx](../../../desktop/work-os-companion/src/InsightCharts.tsx), [EmployeeInsights.tsx](../../../src/modules/work-os/employee/EmployeeInsights.tsx), [InsightsPage.tsx](../../../desktop/work-os-companion/src/admin/InsightsPage.tsx).

## Employee Insights — Press

The desktop companion presents the employee's personal work record as **Press**:
a printed report with a lime analytical ticket, perforated edges, a cobalt
engraved plan seal, an ivory plan panel and a supporting printed record. All
Press rules live under `.press-insights` in `insight-press.css`, which is set
only on the Insights workspace, the dev preview shell and the Insights portal
layer. Do not leak these rules into other pages. The web workspace keeps its
own employee Insights presentation; admin Insights is unchanged.

### Composition

- **Masthead and controls.** The shell keeps the existing masthead controls;
  Press styles the heading and adds a compact period row with previous/next
  period (or day), a keyboard-accessible calendar date picker for the period
  end date, and the existing Today / 7 days / 30 days range switch. Period
  navigation only renders when a real `onThrough` handler exists; the server's
  existing `through` parameter supplies the data. The date picker is Monday-
  first, disables dates after the current workday, closes on Escape/outside
  press, and restores focus to its trigger.
- **Lime analytical ticket.** A segmented metric switcher exposes Tasks
  completed, Session time and Check-ins. The large range total and comparison
  copy use only the full period totals and stay stable while a day is selected.
  The chart uses diagonal ink bars, a solid ink selected bar, exact value labels
  on seven-day charts, intelligently spaced date labels on thirty-day charts,
  roving keyboard focus (arrows, Home, End), pointer/touch selection and a
  screen-reader-only exact-value table. A single day has no trend chart.
  Beneath the graph the selected-day strip shows the exact date, tasks,
  session time and check-ins, previous/next day controls and View day.
- **Plan progress panel.** The cobalt guilloche seal engraving is memoized and
  stable; only the progress ring and number change. The ring animates once per
  range and transitions smoothly between selected days, with no transition
  under reduced motion. The panel shows the selected date, draft/closed status
  where applicable, exact planned/completed counts, completed work outside the
  recorded plan, and a restrained barcode. Missing plans show “No plan
  recorded” with a dash seal — never 0%. A recorded plan with no planned tasks
  shows “No planned tasks recorded” and a dash seal. Period-wide plan
  completion stays visible in Compare periods, the Daily breakdown summary and
  the Plan reliability disclosure.
- **Supporting navigation.** Compare periods, App time and Daily breakdown open
  Press dialogs. Next focus, AI synthesis and the supporting record follow.
- **Supporting record.** Native `<details>` disclosures hold Plan reliability
  (period plan completion, on-time, check-ins, days recorded), Work rhythm
  (weekday charts for 7d/30d, heatmap for 30d, consistency chips), Record mix &
  check-in types (composition bars and six check-in kinds), Closing attention
  (closing carry-over/overdue snapshots, blocker reports, deferred items) and
  Evidence & sources (evidence records, provider statuses, Worktivity app/site
  distribution and weekday bars). Disclosures animate height from their current
  height when supported and toggle instantly under reduced motion.
- **Press dialogs.** One shared dialog keeps a fixed header above a single
  inset scroll region. The scrollbar is thin, rounded, transparent-track and
  inset with `scrollbar-gutter: stable both-edges`; the header never shifts.
  Focus is trapped, Escape/backdrop/close dismiss, body scrolling locks and
  restores, and focus returns to the trigger without scrolling the page.
  - **Day record** follows the selected day and supports previous/next date
    navigation within the range. It shows daily focus/provenance, plan status,
    plan adherence, completed/outside-plan copy, tasks and deadlines, check-in
    kinds and inline check-in records, session/break/correction state, app and
    site time with daily app rows, inline evidence and navigable task/plan
    records. Corrections close the record before opening the existing
    missed-clock-out correction flow.
  - **Daily breakdown** lists days newest first. Every row carries its date
    value and opens the exact matching day record; the summary states period
    plan completion and the list notes “Newest first”.
  - **Compare periods** shows the current and matching previous period dates,
    paired bars, raw values, counts behind ratios and percentages on separate
    scales. Missing comparisons show “No earlier period available to compare”
    and previous values as “—”. Zero previous counts use “Up from 0” instead of
    a misleading percentage; ratio deltas are percentage points only when both
    denominators exist. More hours, check-ins or app time are never framed as a
    better score.
  - **App time** shows the Worktivity period total, app shares with exact
    durations and a residual “Other apps/sites” row, plus daily disclosures with
    each day's recorded apps and durations. It states that app/site time is
    separate from clocked session time and never establishes task completion.
    Missing timestamps are reported without inferring a disconnected account.
- **States and accessibility.** Loading uses a Press-shaped ticket/plan skeleton.
  Empty periods, unavailable retry, stale data, offline fixture data and
  synthesis failure/evidence states use honest copy. All controls meet 40px
  touch targets where appropriate, have visible focus, and use sentence-case
  labels. Press respects the companion text-scale seam, light/Soft ash themes,
  reduced motion and 360–1440px widths without horizontal overflow.

### Employee Insights capability matrix

| Existing capability | Press location | Verification |
|---|---|---|
| Today / 7 days / 30 days ranges | Period row range switch | Unit, interaction, browser |
| Previous/next period and custom end date | Period arrows + date picker (`through`) | Interaction, production offline browser |
| Range totals and previous-period comparison | Ticket total/comparison copy; Compare periods dialog | Unit, interaction, browser |
| Metric exploration (tasks, session, check-ins) | Ticket metric switcher + day chart | Interaction, browser |
| Day selection, keyboard, Home/End, prev/next | Day chart + selected strip + plan panel | Interaction, browser |
| Selected-day plan progress, status, outside-plan work | Plan panel + Day record | Unit, interaction, browser |
| Period plan completion | Compare periods, Daily breakdown summary, Plan reliability | Interaction, browser |
| Plan reliability, work rhythm, record mix, closing attention, evidence | Supporting record disclosures | Render, browser |
| Daily breakdown and individual day records | Daily breakdown + Day record dialogs | Interaction, 30-day mapping test, browser |
| Session corrections and break freshness | Day record correction flow + session rows | Interaction, production offline browser |
| App and site time | App time dialog + Evidence & sources | Interaction, browser |
| Check-ins and check-in kinds | Ticket metric, Day record, Record mix fold | Interaction, browser |
| AI synthesis (prose, evidence fallback, loading, failure) | Press synthesis card | Render, preview browser |
| Source links (task/plan navigate; check-ins/evidence inline) | Day record linked records | Interaction, production offline browser |
| Loading, empty, error/retry, stale, offline | Press skeleton/states/notices | Interaction, preview browser |
| Theme, text scale, reduced motion, responsive | `.press-insights` + preview parameters | Browser at required widths/themes |

### Metric inventory

| User-facing label | Source field / calculation | Scope | Numerator / denominator | Comparison | Missing / empty | Drill-down |
|---|---|---|---|---|---|---|
| Tasks completed | `tasksCompleted` (completed tasks attributed to the day by server projection) | Selected day or full period | Count | Equal previous period count; no percentage against zero | `0` is a recorded zero | Day record; task references open historical Tasks |
| Session time | `observedSeconds` from reliable elapsed session time minus breaks | Selected day or full period | Duration | Equal previous period duration | No session records `0h 00m`; corrections show `needs_correction` | Day record session rows + correction |
| Check-ins | `updates` (substantive `work_check_ins` rows) | Selected day or full period | Count | Equal previous period count | `0` means no substantive check-ins | Day record check-ins and inline check-in references |
| Plan completion (period) | `plannedCompleted / planned` | Full period | Completed planned tasks / planned tasks | Previous period ratio; percentage-point delta only when both denominators exist | `planned = 0` shows “No planned tasks” | Compare periods, Daily breakdown, Plan reliability |
| Daily plan progress | `dailyPlanProgress(day)` from `planStatus`, `planned`, `plannedCompleted`, `tasksCompleted` | Selected day | Completed planned / planned; outside plan = max(0, tasksCompleted − plannedCompleted) only when a plan exists | None; day-specific | `planStatus = none` → “No plan recorded”; planned 0 → “No planned tasks recorded”; seal dash | Day record plan section |
| On-time completion | `outcomesOnTime / (outcomesOnTime + outcomesLate)` | Period and day | On-time dated completions / dated completions | Previous period percentage points only with both denominators | No dated completions → explicit copy; undated work unclassified | Day record tasks/deadlines; Plan reliability |
| Evidence records | `outputEvidence` (evidence rows excluding Worktivity) | Period and day | Count | Equal previous period count | `0` evidence records, provider status shown separately | Day record inline evidence; Evidence & sources |
| App & site time | `trackedMinutes`, `topApps` from Worktivity daily summaries | Period and day | Minutes; shares of tracked total; residual “Other apps/sites” | Previous period duration only when both windows have tracked days; otherwise “No app data” with no delta | Missing `trackedMinutes` is “not recorded”/“No app data”, never zero activity; missing timestamp is not a disconnected account | App time dialog; Day record app section; Evidence & sources |
| Carry-over at close | Latest day `carried ?? carryOver` | Closing snapshot | Count | Previous period closing snapshot; never summed | `0` is quiet | Closing attention; Day record |
| Overdue at close | Latest day `overdue` | Closing snapshot | Count | Previous period closing snapshot | `0` is quiet | Closing attention; Day record |
| Blockers reported | Sum of `updatesByKind.blocked` | Period and day | Count | Equal previous period count | `0` reports; not confirmed unresolved blockers | Day record check-ins; Compare periods; Closing attention |
| Days with recorded work | Days with `observedSeconds > 0` | Period | Days / range days | Previous period day count | No days recorded → 0 of N | Plan reliability; Compare periods |
| Days with a check-in | Days with `updates > 0` | Period | Days / range days | Previous period day count | No days → 0 of N | Plan reliability; Compare periods |
| Deferred plan items | Sum of `day.deferred` | Period and day | Count | Not compared as a score | `0` quiet | Day record plan section; Closing attention |
| Created without a due date | `day.unplanned` (backend `creation_observed` without `due_date`) | Period and day | Count | Not compared as a score | `0` quiet; explicitly narrower than all work outside a plan | Closing attention; Day record |
| Plan adherence | `day.planAdherence` (`selected`, `selectedCompleted`, `deferred`, `removalProposed`) | Day | Counts | None | Hidden when not present | Day record plan section |
| Record mix | `flowBreakdown(days)` | Period | Counts and shares on one 0–100% scale | Not a conversion funnel | All zero → quiet empty note | Record mix disclosure |
| Work rhythm | `consistency`, weekday series, heatmap, pause share | Period | Counts/percentages/durations on separate scales | Not scored | Empty note when no signals | Work rhythm disclosure |
| AI synthesis | `POST /api/work-os/me/insights/synthesize` grounded in deterministic facts | Selected range/through | Prose or evidence fallback | Not a score; validated against facts | Failure/unavailable copy preserves deterministic record | Synthesis card |

### Scope limitations to preserve

- `InsightsData.references` carries task, plan, check-in and evidence rows only;
  there is no recap or EOD reference type in this payload. Do not invent recap or
  report destinations on Insights.
- `topApps` is the server's daily top-five summary. Period app rows sum stored
  daily rows and disclose a residual rather than claiming full app inventory.
- Blocker counts are check-in reports, not confirmed unresolved blockers.
- The `unplanned` field counts tasks created on the day without a due date; it
  is not the same as all completed work outside a recorded plan.
- Press previews use deterministic sample fixtures only in dev; production
  always renders the authenticated `InsightsData` payload.

## Administration Insights

**Insights** is the Control room: one instrument, not a card wall. A range and
person toolbar scopes the payload server-side; the masthead keeps the page
title. The instrument leads with the selected range and four range facts
(completed tasks, commitments landed, people with recorded work, EOD submitted), then
the people × days/weeks matrix.

- **Matrix measures.** Session time (default), completed tasks, updates, and evidence.
  A cell is the selected measure for one teammate in one day (7d) or one
  Monday-based week (30/90d). Session time is clock-in to clock-out minus
  pauses; it is not app/site tracking and never a productivity score. Completed
  tasks are recorded task completions, updates are recorded check-ins, and evidence
  counts output + activity evidence rows.
- **Exact facts.** The row header keeps the teammate's range completed tasks and
  commitment rate; the right total is the selected measure's total over the
  displayed buckets. Hovering or focusing a cell always shows the full record
  for that bucket — session time, completed tasks, updates, EOD reports, and evidence —
  regardless of the active measure. The tooltip sits beside the cell, stays
  inside the viewport, and follows the material. Keyboard focus gets the same
  readout through the cell's accessible name.
- **Range fidelity.** 7d renders the range's workdays; 30/90d group the same
  workdays into Monday-based weeks. The matrix never shows a fixed 14-day slice
  unrelated to the selected range. Person/team scoping follows the server
  filter; the person drawer carries the day-level record, commitment, and the
  session/app-site/evidence distinction.
- **Supporting record.** The attention rail, update mix, observed session-time
  chart, plan reliability, person record (including app/site tracked minutes),
  and app/site context share the instrument. Green is progress and state only;
  session time and activity context stay cool observation ink. Evidence counts
  rows, not minutes, and tracked context is app/site minutes, distinct from
  session time.
- **People excluded from Insights.** Settings → Insights exclusions marks test
  accounts, shared inboxes, and service identities. The Insights query excludes
  them before counts, so they disappear from the person list, matrix, totals,
  and denominator, while the roster keeps them for mapping and restoration. The
  default is included; each switch saves immediately and names the person and
  state in its receipt.
- **States.** Loading reserves the instrument's geometry; empty ranges name the
  missing record and the next action; errors stay local. Empty, loading, and
  degraded states follow the data-truth matrix.

## Administration chart provenance and states

The Overview and Insights day charts stack observed work time by teammate:
each segment is one employee's observed minutes for that day, sized by time
worked and named in the hover tooltip and legend, and activity context is never
completion. Every chart leaves room for its axis: the left margin is zero and
the Y-axis reserves its label width, so a tick never clips. A chart that carries
more than one series carries a legend in the same ink vocabulary as the bars.
Empty, loading, and degraded states follow [data truth and states](../patterns/data-and-state.md)'s state matrix:
skeletons reserve geometry, empty states name the next action, and errors stay
local.
