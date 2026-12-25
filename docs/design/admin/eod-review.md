# Administration EOD review

**Use when:** Changing the administration EOD review queue, report decisions, date filter, or ordering.

**Owns:** The sourced report review record and its deliberate queue order.

**Requires:** [Shared foundations](../foundations.md); [Administration shell and shared contracts](shell.md) (read each once per task).

**Read next only if:**

- Changing the underlying report document: [Employee EOD review](../areas/eod-review.md).
- Working on the manager-role console instead: [Manager Team review routing](../areas/web-workspace.md#manager-team-review).
- Changing the date popup or focus behavior: [Actions, forms, menus, and keyboard behavior](../patterns/controls.md).

**Implementation starting points:** [ReviewPage.tsx](../../../desktop/work-os-companion/src/admin/ReviewPage.tsx) (queue, filters, decisions), [ReportReader.tsx](../../../desktop/work-os-companion/src/admin/ReportReader.tsx) (the open report), [ReviewDialogs.tsx](../../../desktop/work-os-companion/src/admin/ReviewDialogs.tsx), [reviewModel.ts](../../../desktop/work-os-companion/src/admin/reviewModel.ts) (order, days, cache rules), [daybook.css](../../../desktop/work-os-companion/src/admin/daybook.css), [eod.ts](../../../desktop/work-os-companion/src/admin/eod.ts).

## The Daybook

**EOD Review** is an open notebook: a cobalt cover, a spiral binding, the queue on
the left page and the open report on the right. It is the Paper Trail page for
reports, so tokens, buttons, pickers, panels and the page shell come from
`docket.css`; `daybook.css` adds only the notebook.

- **Colour has a job.** Lime marks where you are (the chosen day, the open row).
  Orange underlines the open section. Cobalt is the cover. Status is always words.
- **The rings own the seam.** Both pages keep their content outside the ring strip
  at every width. Never let a ring cross text or a control.
- **Rows never stretch.** Queue rows have one fixed height whether there is one
  report or two hundred. The queue and the report scroll separately; the header,
  the day and the decision bar stay put.
- **The calendar follows the open report,** so the left page always says which day
  is being read.
- **The report leads.** Report holds the summary, work entries, manager notes and
  context. Evidence, Recaps and History are the other three sections, and evidence
  and recaps are read from the server only when their section opens. Evidence filed
  with the report stays separate from activity recorded that day, which is context
  and never proof of finished work. Recaps keep Performed apart from Triggered by
  their work. History keeps every version and the filed text.
- **Decisions exist only while a report awaits review.** Any other status shows one
  line saying where it stands, in the same bar, so nothing shifts. Notes and an
  optional manager version belong to one report and one decision, survive closing
  the dialog and visiting another section, and are cleared once the decision saves.
  A manager version is sent only when ticked, written and different; the employee's
  filed text is never replaced.
- **After a decision** the queue moves to the next report, unless the reviewer has
  already opened another one. A refusal keeps everything typed.
- **Drafting** asks who and which day, looks for an existing report first, and
  offers to open it. A sent report can never be drafted over.
- **Concerns.** When the person has unresolved concerns for that report day, the
  header carries one toned count that opens People filtered to them. It stays
  absent when there is none, and its space is reserved where it has its own row.

Below 780px of page width the notebook shows one page at a time: the queue, then the
report with **All reports** to go back. Back and Escape return focus to the row. The
decision bar stays pinned above the app's bottom bar.

Motion: 90ms press, 130ms state, 150ms content, 170ms disclosures, 140–160ms
dialogs and popovers in and out. Closing layers fade as an inert copy
(`ExitMotion`), so focus and clicks never wait. No page turns, no row stagger, and
filter changes never replay an entrance.

`?preview-admin&section=review` runs the shipped page over a scripted backend
(`daybookPreview.ts`). Add `&state=` `sparse`, `empty`, `loading`, `error`, `stale`,
`readonly`, `large`, `long` or `slow`, and `&report=`, `&person=` or `&theme=dark`.

## Review order and range

**EOD Review order and range.** The review queue reads newest report day
first: a report describes a day, so its report date is the queue's clock. A
late submission for an older day stays below a report for a newer day. Reports
for the same day break by submission time, newest first, with drafts that were
never submitted after the submitted rows. Rows without a usable report date
stay last, and ties break by id. There are no click-to-sort headers here —
newest report day first is the queue's one deliberate order.

**Report days.** The strip above the notebook lists each report day in the current
view with its count, after **All days**. It narrows the reports already loaded, so
choosing a day never asks the server. A day is the report's own date, never its
submission date. The choice survives a view, person or range change only while that
day still has a report. Arrow keys, Home and End move along it. When the server
holds more reports than one read returns, the page says so and how to reach them.

**Date range.** An icon-only filter-cone button sits after the status views and
ahead of the person filter. Its popup holds the shared From and To calendars, a
**Last 30 days** reset while another range is applied, and Done. It closes on
Escape, an outside press or Done, returns focus to the button, and is clamped to
the viewport. The button names the applied range to assistive technology and wears
a small dot while a range other than the 30-day default is applied. Below 900px the
dates and the person open from one [Filters button](../patterns/controls.md#narrow-filters),
where the dates are written out, and Draft report keeps only its icon.
