# EOD Review design assessment

> Historical. This records the first preview-only reader study. The shipped page is
> now the Daybook: see [its parity and verification record](admin-eod-daybook.md).

## Reviewer impact

- At 1440px the separate drafting form occupies almost as much space as the review queue. Reading a report covers the queue. Use one toolbar, a day-ordered list and an adjacent reading pane. Make drafting secondary.
- At 390px status controls overflow, dark initials fade out, and the two-row page takes 1,166px. Keep all five views reachable without horizontal scrolling. Open a full-width report on narrow screens.
- The demo counts only the selected status, so All reads 2 despite nine records. Ben and Amara have identical summaries. Compute every count from the same person and date scope and use distinct filed examples. Preserve late-submission ordering and distinguish drafts.
- Manager notes and decision controls stay visible on records that cannot be decided. Offer a local decision draft only for pending reports, with notes isolated by report. Keep the submitted work, evidence, recap context and versions identifiable.

## Motion and interaction plan

| Priority | Surface | Treatment |
| --- | --- | --- |
| High | ReviewPage queue and document | No entrance on frequent report changes. Keep the queue in place and reset only the new document scroll. Preserve the current filters through refresh. |
| Medium | admin.css drawer and range | Use the existing product ease with 8px travel over 200ms only on pointer opens. Keep keyboard entry immediate and return focus on close. |
| Low | Evidence and source disclosures | Use native expansion, no animated height. Limit fine-pointer hover to a 140ms background transition. Remove nonessential motion for reduced motion. |

Use the companion paper and ink palette, the existing type and clear date labels. Verify navigation, date range focus, report order, notes isolation, read-only states, source disclosure, loading, errors and both themes. Work stays on the development preview path.

## Implemented prototype

The development-only prototype lives at `/?preview-admin&section=review&reader`; the original review page remains at the same URL without `reader`. Append `&report=r-2`, `&person=p-1`, `&view=all`, `&theme=dark`, or one of `&state=loading`, `empty`, `sparse`, `error` to inspect fixtures. All actions stay read-only: nothing approves, generates, resolves, or writes to the workspace, and the preview makes no API requests.

- **One sheet, one toolbar.** Status views, the shared date range control, the person filter and the secondary Draft report action sit in one compact bar. Every status count comes from the same person and date scope. Newest report day comes first; a late submission for Dec 10 submitted Dec 17 stays below newer report days, same-day submissions order newest first, and drafts leave submission time empty.
- **Queue beside a calm reading pane.** The narrow list has person/date, one line of context, truthful submission time and a clear inset selected state without a colored rail. Desktop keeps the queue in place and scrolls the reading pane independently. Record buttons stay immediate; only the new document scroll resets on report change.
- **Narrow layouts.** At 820px and below the sheet switches between the newest-first queue and the full-width reading pane through `data-reading` and the Reports back control. All five status views and all filters remain visible, controls are 40px, Escape returns to the selected row, and 360/390px layouts have no horizontal overflow.
- **Report document.** The shared `EodStructuredReadingView` is split by view: Report shows summary and work entries; Evidence shows recorded evidence, source groups, optional Loom and the activity-context caveat. The shared two-column body grid resets so each view reads as one document. Legacy reports without a structured payload use the shared markdown parser with the raw text still in History. Manager notes stay labeled separately from employee text.
- **Recaps.** Every pending sample report has coherent report-day recap fixtures. The Recaps view shows status (confirmed, amended, inferred), evidence count, headline, detail, an optional employee note, recorded activity marked Performed or Triggered by their work, and generated/reviewed provenance whose timestamps stay inside the report's timeline. Sparse recaps fall back honestly; Open recap inbox opens Admin Otto's Recaps view and closing returns to the same report.
- **History and decisions.** History keeps version provenance (prepared draft, submitted copy, decision) and raw report text in a native disclosure with Draft/Submitted copy wording. Decisions appear only on pending reports. Drafts are isolated by report and decision. They survive toolbar refresh and trips to Evidence or People in the same preview session. A browser reload clears them. Unchecking the manager version retains its text but omits it from the preview. Including it requires nonblank text. Confirmation says "Would approve this report." or "Would request changes.", and Draft report preview says no report was generated or saved. The existing-report guard offers Open existing report.
- **Linked preview surfaces.** The concern flag counts concerns for that report day and opens People's concern ledger filtered to the person. Preview mode disables Resolve in the ledger and person-record edits, with visible read-only notices. Evidence and recap links route through the preview workspace; returning through the EOD Review rail resets to a fresh queue.
- **Sample data and states.** Dense fixtures contain 12 distinct reports (5 pending, 2 drafts, 2 returned, 3 approved), unique person/day pairs, coherent created/submitted/reviewed timestamps, distinct summaries, optional Loom, and multiple evidence sources. Sparse reports resolve known people from the roster and label unavailable timestamps honestly. Loading, empty, error and unavailable deep links all have local recovery paths.
- **Motion.** Native disclosures only; fine-pointer hover is a 140ms background transition; pointer drawer entrance travels 8px over 200ms on `--ease-product`; keyboard opens are immediate; focus restores on close; reduced motion removes animation and transitions. The narrow body width override applies only while the reader workspace is mounted.

## Verification

Focused companion checks passed: `tsc --noEmit` and Vitest for `reviewPreview.test.ts`, `ReviewPreview.interaction.test.tsx`, `PeopleConcerns.render.test.ts`, `PeopleConcerns.interaction.test.tsx`, and `AdminPreview.test.ts`. A Playwright audit passed 20/20 checks at 1440, 1024, 390 and 360px in light and dark, covering deep links, counts, ordering, sparse/empty/loading/error, section separation, manager notes, day-specific concerns, read-only ledger, draft guard, notes isolation through refresh, decision previews, evidence/recap links, repeated Otto navigation, keyboard rows/pager/sections, focus restoration, drawer trap/restore, pointer/keyboard/reduced motion, 40px controls and overflow; it recorded zero console errors and zero API requests.

`npm run work-os:typecheck` and the companion `tsc --noEmit` passed after the final edits. The companion Vitest run passed all 281 files and 2400 tests with `--maxWorkers=2`; the default parallel run hit one existing `adminTaskPagination.interaction.test.tsx` 5-second timeout under load, and that test also passed when rerun alone. The full `npm run work-os:test` suite passed.

CodeRabbit review returned three minor findings, all verified against the code and fixed before retesting: the reader focus setup now reruns after a loading/error preview recovers; selected section buttons keep the visible ink focus outline; and preview controls use 40px touch targets independent of viewport width (with inset ink focus and 140ms fine-pointer hover preserved). The browser audit was rerun after those fixes and passed 20/20.

Screenshots and a comparison gallery are in `visualizations/2026/12/16/01a28056-b07c-7201-b6b3-35ec64396044/review/index.html`.

TestSprite remains unverified because the installed CLI reported an invalid/revoked API key; no setup or credential rotation was attempted.

## Review follow-up

The desktop pager shares the report heading. The active queue row has a distinct marker, and returned reports use “Changes requested” throughout. Keyboard focus moves to the active row after clearing filters or recovering the queue and to the available pager button at either boundary. Primary actions use a contrasting inset outline. Day activity and filed evidence have distinct disclosure names. The Loom link has a 40px minimum height.

Regression checks cover remounting the queue, switching decisions, excluding and restoring a manager version, navigating past unavailable links, and reaching a pager boundary. The browser check for date focus accepts the active filter modifier. The decision check now requires approval feedback to stay out of a change request.
