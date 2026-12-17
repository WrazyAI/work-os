# Admin Tasks design review

## What gets in the way

At 1440px the first row sits under two headings, a summary and a second toolbar. Repeated Complete buttons and metadata compete with titles. At 390px the ten tasks take 2,869px. Only one full row is visible before scrolling. Mobile hides the sortable table headings. A short, flat list with a mobile sort control keeps comparison possible.

Only t-1 has preview details, and its date disagrees with its row. The initial sample reports 43 open despite ten rows with no next page. A calculated deadline looks like a recorded commitment. Separate the two overdue counts, retain the effective status lock and name the default in detail. Keep all writes outside the preview. The real app still gates the admin workspace through the signed-in session.

## Layout and motion plan

Use self-hosted product type, ink on paper, quiet dividers and the existing error and signal tokens. Put the summary and Add task first, then one search and filter row. Keep the original flat newest-first order. Give title and assignee the most space. Keep date pairs aligned. Use the same task identity across detail, evidence, assignment and form drafts.

| Priority | Surface | Change and check |
| --- | --- | --- |
| High | TasksPage.tsx list and sorting | Keep search and sorting immediate. No row stagger or layout animation. Preserve keyboard focus and visible sort direction. |
| Medium | admin.css drawer entrance | Reduce 18px travel to 8px over 200ms with the existing product curve. Keyboard opens immediately. Escape restores the invoking control. |
| Low | Row hover and tabs | Limit background transitions to 140ms with fine pointers. Keep status changes legible without movement. Disable decorative motion under reduced motion. |

Inspect both themes at desktop and phone widths, with loading, sparse, empty and error states. Verify filters, pagination, date semantics, file access and keyboard return. This development-only review leaves the documented production comparison-day gap unchanged.
