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
own employee Insights presentation, but its plan figures use the same
`insightPlanTotals(days)` rule as the companion, so the page, the companion and
the shared written summary report one number. Its Record mix leaves out
carry-over for the same reason as the companion's. Admin Insights is unchanged.

### Composition

- **Masthead and controls.** The shell keeps the existing masthead controls;
  Press styles the heading and adds a compact period row with previous/next
  period (or day), a keyboard-accessible calendar date picker for the period
  end date, and the existing Today / 7 days / 30 days range switch. Period
  navigation only renders when a real `onThrough` handler exists; the server's
  existing `through` parameter supplies the data. The date picker is Monday-
  first, disables dates after the current workday, clamps paging to the latest
  allowed day, closes on Escape, outside press or tabbing out, and restores
  focus to its trigger on Escape. Below 600px it hangs from the period row so it
  stays inside a 360px window. **Today** always returns to the current workday;
  while a single earlier day is open the segment reads **Day** and the period
  row offers **Go to today**. Changing the range keeps the open metric and
  keyboard focus, and leaving Insights and returning restores the metric and
  selected day.
- **Lime analytical ticket.** A segmented metric switcher exposes Tasks
  completed, Session time and Check-ins. The large range total and comparison
  copy use only the full period totals and stay stable while a day is selected.
  The chart uses diagonal ink bars, a solid ink selected bar, exact value labels
  on seven-day charts, intelligently spaced date labels on thirty-day charts,
  roving keyboard focus (arrows, Home, End), pointer/touch selection, touch
  scrubbing across the narrow thirty-day bars, and a
  screen-reader-only exact-value table. A single day has no trend chart.
  Beneath the graph the selected-day strip shows the exact date, tasks,
  session time and check-ins, previous/next day controls and View day.
- **Plan progress panel.** The cobalt guilloche seal engraving is memoized and
  stable; only the progress ring and number change. The ring animates once per
  range and transitions smoothly between selected days, with no transition
  under reduced motion. The panel shows the selected date, draft/closed status
  where applicable, exact selected/completed plan-item counts, completed work
  outside the recorded plan, and a restrained barcode. These figures come only
  from the plan's own items (`planAdherence`), never from the day's all-task
  `planned`/`plannedCompleted` totals. Missing plans show “No plan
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
    navigation within the range. In order: daily focus with provenance, plan
    progress and outside-plan work; the names of completed tasks, each opening
    its task; check-ins; session time with any correction and the day's app
    rows; day details (deadlines, carry-over, breaks, check-in kinds); then the
    other linked records. Corrections close the record before opening the existing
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
    A day without Worktivity rows reads “Not recorded”, never `0h 00m`. The
    freshness line names attendance, because that is what the timestamp records.
    Missing timestamps are reported without inferring a disconnected account.
- **States and accessibility.** Loading uses a Press-shaped ticket/plan skeleton.
  An empty range and a failed load share the administration empty state's layout:
  a centred printed illustration (`InsightsStatePrint.tsx`), a heading, one line,
  and one action. A failed load reads "Insights couldn't load", "Check your
  connection." and Try again.
  Empty periods, unavailable retry, stale data, offline fixture data and
  synthesis failure/evidence states use honest copy. All controls meet 40px
  touch targets where appropriate, have visible focus, and use sentence-case
  labels. Step buttons that can reach a limit under the pointer or keyboard use
  `aria-disabled`, not `disabled`, so focus is never dropped. Press respects the companion text-scale seam, light/Soft ash themes,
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
| Plan completion (period) | `insightPlanTotals(days)`: sums of `planAdherence.selectedCompleted / selected` | Full period | Completed plan items / plan items | Previous period ratio; percentage-point delta only when both denominators exist | No plan items shows “No planned tasks” | Compare periods, Daily breakdown, Plan reliability |
| Daily plan progress | `dailyPlanProgress(day)` from `planStatus`, `planAdherence`, `completedOutsidePlan` | Selected day | Completed plan items / plan items; outside plan = the server's `completedOutsidePlan` (completed tasks with no live plan item, deferred items included as planned), only when a plan exists | None; day-specific | `planStatus = none` → “No plan recorded”; no plan items → “No planned tasks recorded”; seal dash; older server without the field → outside-plan line hidden | Day record plan section |
| On-time completion | `outcomesOnTime / (outcomesOnTime + outcomesLate)` | Period and day | On-time dated completions / dated completions | Previous period percentage points only with both denominators | No dated completions → explicit copy; undated work unclassified | Day record tasks/deadlines; Plan reliability |
| Evidence records | `outputEvidence` (evidence rows excluding Worktivity) | Period and day | Count | Equal previous period count | `0` evidence records, provider status shown separately | Day record inline evidence; Evidence & sources |
| App & site time | `trackedMinutes`, `topApps` from Worktivity daily summaries | Period and day | Minutes; shares of tracked total; residual “Other apps/sites” | Previous period duration only when both windows have tracked days; otherwise “No app data” with no delta | `activityContext = 0` means no Worktivity rows: “Not recorded”/“No app data”, never zero activity; missing timestamp is not a disconnected account | App time dialog; Day record app section; Evidence & sources |
| Carry-over at close | Latest day `carried ?? carryOver` | Closing snapshot | Count | Previous period closing snapshot; never summed | `0` is quiet | Closing attention; Day record |
| Overdue at close | Latest day `overdue` | Closing snapshot | Count | Previous period closing snapshot | `0` is quiet | Closing attention; Day record |
| Blockers reported | Sum of `updatesByKind.blocked` | Period and day | Count | Equal previous period count | `0` reports; not confirmed unresolved blockers | Day record check-ins; Compare periods; Closing attention |
| Days with recorded work | Days with `observedSeconds > 0` | Period | Days / range days | Previous period day count | No days recorded → 0 of N | Plan reliability; Compare periods |
| Days with a check-in | Days with `updates > 0` | Period | Days / range days | Previous period day count | No days → 0 of N | Plan reliability; Compare periods |
| Deferred plan items | Sum of `day.deferred` | Period and day | Count | Not compared as a score | `0` quiet | Day record plan section; Closing attention |
| Created without a due date | `day.unplanned` (backend `creation_observed` without `due_date`) | Period and day | Count | Not compared as a score | `0` quiet; explicitly narrower than all work outside a plan | Closing attention; Day record |
| Plan adherence | `day.planAdherence` (`selected`, `selectedCompleted`, `deferred`, `removalProposed`) | Day | Counts | None | Hidden when not present | Day record plan section |
| Record mix | `flowBreakdown(days)`: completed, progress, deferred, created without a due date | Period | Counts and shares on one 0–100% scale | Not a conversion funnel; carry-over is a daily snapshot and is not summed here | All zero → quiet empty note | Record mix disclosure |
| Work rhythm | `consistency`, weekday series, heatmap, pause share | Period | Counts/percentages/durations on separate scales | Not scored | Empty note when no signals | Work rhythm disclosure |
| AI synthesis | `POST /api/work-os/me/insights/synthesize` grounded in deterministic facts | Selected range/through | Prose or evidence fallback | Not a score; validated against facts | Failure/unavailable copy preserves deterministic record | Synthesis card |

A previous-period comparison is absent only when the employee has no plan,
session, check-in or completed work in that window and nothing recorded before
it. A quiet earlier window with older history still compares, as zero.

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

**Insights** is Signal: one bold lime chart beside the people behind it, then
the period's totals and the full team grid. Code lives in
`desktop/work-os-companion/src/admin/insights/`; its styles use the `sg-`
prefix and the docket shell's tokens. One payload answers the page, so every
label is written from the answer on screen, never from the control just pressed.

- **Frame.** Activity, Trends, People and Apps & sites on the left; 7, 30 or 90
  days and one employee filter on the right; the exact dates and the time of the
  answer under them.
- **Signal.** Tasks completed, Session time, Check-ins or Reports submitted. The
  metric moves the headline, comparison, bars, reading and people together.
  Seven days shows workdays; longer ranges show Monday-based weeks, with partial
  weeks labelled by their real dates. Bars that do not fit scroll whole, and the
  selected one stays in view. Lime belongs to this surface; lavender belongs to
  one employee (portrait, record, plan completion).
- **People keep their colour.** The slot follows the person's id through every
  range, metric, filter and sort. Past eight people a pattern joins the colour.
  Pointing at, focusing or pinning a name dims the rest of the chart. Work by
  accounts the page does not list is a hatched segment with its own row.
- **What the bars leave out is stated.** Totals cover every day; bars and the
  grid hold workdays. Weekend work is named beside the headline.
- **Nothing is not zero.** A zero is a line on the baseline, a missing daily
  record says so, no session reads "No session", and a period without any record
  is never compared with. No plan means no rate. No tracking reads "Not
  tracked".
- **Team activity.** Session time, tasks, check-ins or evidence for each person
  by day or week. Every cell prints its value, so shade is only a guide. One tab
  stop, arrow keys, Home and End; focus gives the same reading as the pointer.
- **Employee record.** Opens on the day or week that was clicked, or the full
  range. Late tasks, plans, approvals and app time exist for the full range
  only and are never set against one day.
- **Links to records.** A dashed underline means the records behind that exact
  figure open: one person, the same dates. No records, no underline. Each source
  view hands on to its owning page with the same person, and with the same dates
  where that page filters by them. Tasks and People do not, so they open on the
  person. **Back to Insights** restores range, section, record, scroll and focus.
  The rail restores the same, except focus
  ([Returning to a section](../admin/shell.md#returning-to-a-section)).
- **Words.** Tasks completed, Check-ins, Reports submitted, Planned items
  completed. Session time is clock-in to clock-out without pauses; it is not
  app and site time, and neither shows that work was finished. Submitted is not
  approved. There is no score.
- **Motion.** Presses 110ms, metric and section changes 160ms, bars 190ms, drawer 200ms.
  Bars change height from where they are and never replay. Reduced motion
  removes movement.
- **People excluded from Insights.** Settings → People turns off test
  accounts, shared inboxes, and service identities. The Insights query excludes
  them before counts, so they disappear from the person list, matrix, totals,
  and denominator, while the roster keeps them for mapping and restoration. The
  default is included; each switch saves immediately and names the person and
  state in its receipt.
- **States.** Loading keeps the spread's shape. While another range loads, the
  last answer stays readable under its own dates and cannot be acted on. A failed
  refresh keeps the figures and says when they are from. An empty range offers a
  longer one.
- **Preview.** `?preview-admin&section=insights` runs the production page over a
  scripted backend whose totals are counted from the same rows it lists. Add
  `&state=` with `sparse`, `empty`, `first`, `partial`, `loading`, `error`,
  `stale`, `denied`, `large`, `long` or `slow`, and `&theme=dark` or
  `&person=p-2`. It ships in no build.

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
