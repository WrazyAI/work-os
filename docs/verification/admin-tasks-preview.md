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

## Tasks & Recaps

The review path now shares the Tasks / Recaps switch with the production page. It sits beside the **Tasks & Recaps** title while the masthead has room for the labeled control, matching the 34px masthead action controls with a clear gap after the title. When the title row runs out of horizontal space, it returns above the page content and becomes icon-only with accessible names. Selecting **Recaps** opens the same read-only recap ledger and evidence panel (`&view=recaps`, optionally `&recap=<id>`); the task queue, panel and preview fixtures above stay intact.

## Review path

Start `npm --prefix desktop/work-os-companion run dev -- --port 5296 --host 127.0.0.1 --strictPort`. Compare [the existing record](http://127.0.0.1:5296/?preview-admin&section=tasks) and [the prototype](http://127.0.0.1:5296/?preview-admin&section=tasks&queue). Append `&task=t-1` for the example with evidence, `&task=new` for a draft, `&view=overdue` to inspect deadlines or `&theme=dark` to review contrast. Append `&view=recaps` or `&recap=<id>` to inspect the recap ledger and detail from the same masthead. The state parameter accepts empty, sparse, loading, error and large. Refresh leaves loading. Retry restores the sample after an error.

At 390px the ten open tasks now occupy 1,608px. The list uses the whole available width for the title, paired dates and assignee. Desktop keeps all five sortable headers. The preview reorganizes completion into the existing capability-driven menu and the drawer. Subtasks, attachment previews and downloads work with local data. Drafts, assignment changes and lifecycle actions stop before a write. Refresh preserves the active view, sorting, loaded pages and filters. There is no persistence.

Chromium checks covered 1440, 1024, 390 and 360px, both themes, filters, sorting, 100 to 110 open rows, record, file preview, text download, GoHighLevel drill-down, draft review, focus wrap and restoration, pointer entrance and reduced motion. The 59 focused companion tests and 62 desktop and task contracts passed. TestSprite credentials were invalid. No release change.
