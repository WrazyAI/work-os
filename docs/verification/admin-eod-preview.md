# EOD Review design assessment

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
