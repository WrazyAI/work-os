# Admin People design review

> Superseded for the directory and record by [the shipped People index](admin-people-index.md). [Concerns](admin-people-concerns.md) shipped after it. Those previews were removed. The rest of this page is the original review.

## Baseline and direction

At c1a75565 the eight-person roster fills 2,645px at 390px. A record takes 2,427px on desktop and 3,822px on a phone. Account mappings and write controls come before the current workday. The roster can show an Engineering role while its own Unmapped filter selects that person. The preview only seeds some concern query keys, so typing a name can drop the list.

An admin needs to find a teammate, understand their workday and inspect an exception. Use the existing self-hosted type, ink #182018, paper #fafaf6, canvas #eef1eb, muted #62685f, observed #2e617d and signal #a8f15b through semantic tokens. Keep names left-aligned and numbers tabular. A separate summary strip would repeat the filters. Instead let the attendance filters carry their counts, then align comparable daily values by column and keep settings inside Profile.

```
Attendance with counts                   Search / role
Name + role     Shift       Recaps   Done   Evidence   Report
                         | Person, email, concerns
                         | Today / Workdays / Reports / Activity / Profile
                         | Selected record
```

## Motion audit

React with CSS transitions and the existing product curve, cubic-bezier(0.22, 1, 0.36, 1). Keep the dashboard quiet. No list entrance, layout interpolation or animated keyboard selection.

| Priority | Location under desktop/work-os-companion/src/admin | Finding and preview treatment |
| --- | --- | --- |
| Medium | admin.css:2126 | The frequent drawer entrance moves 18px horizontally even on narrow screens. Use 8px over 200ms from the opening edge for pointers. |
| Medium | PeoplePage.tsx:313 | Switching between nine record blocks needs orientation. Keep the heading and section controls stable, reveal only selected content. |
| Low | concerns.css:102,386 | Replace generic ease with the shared curve. Keep hover feedback on fine pointers. Reveal evidence without moving neighboring controls over time. |

Keep repeated filtering immediate. Interruptible hover changes use background-color only. Remove translation and animation for reduced motion, preserving labels, pressed state and keyboard focus. No changes to the resolution receipt or confirmed-write exit.

## Review the development preview

Run `npm --prefix desktop/work-os-companion run dev -- --host 127.0.0.1 --port 5295 --strictPort`. Open [People](http://127.0.0.1:5295/?preview-admin&section=people&directory) or [Concerns](http://127.0.0.1:5295/?preview-admin&section=people&directory&people-view=concerns). Remove `&directory` to compare the original. Append `&person=p-1&record=workdays` for a direct record, `&theme=dark` for dark mode or `&state=loading`, `empty`, `sparse` or `error` for directory states. Refresh exits loading. Retry restores the directory.

Chromium checks covered 1440, 1024 and 390px, both themes, search and clear, role and attendance filters, all five record views, arrow and Home/End navigation, Escape and restored row focus, reduced motion, person-scoped concerns, pending and resolved results and evidence disclosure. At 390px the same roster measured 1,423px and the Today drawer body measured 771px. At 320px the existing shell retains its 360px minimum. The compact workday table fits inside the drawer.

The preview uses seeded records. Profile assignments, concern settings, resolution and schedule review are read-only or omitted. No admin write is simulated. Live integration and release remain subject to design approval.
