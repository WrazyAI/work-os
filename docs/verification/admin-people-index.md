# Admin People index

The Index direction from [WrazyAI/work-os#376](https://github.com/WrazyAI/work-os/pull/376), built into the live companion People page. It replaces the coverage table. The server, permissions and saved data are unchanged.

## What was kept

Every block, write and destination of the earlier person record is still there, now under Today, Workdays, Reports, Activity and Profile. Role, active state, concern detection and arrangement review call the same routes as before. [Concerns](admin-people-concerns.md) was rebuilt separately.

The Passes and Roundtable samples and the earlier directory preview were removed. They remain in Git history.

## Checked in Chromium

Run the companion dev server and open `?preview-admin&section=people`. Add `&person=p-4`, `&people-view=concerns` or `&theme=dark`.

- 1440, 1024, 768, 390 and 360px. No sideways page scroll. Light at 1440, 1024 and 390; dark at 1440, 1024, 768 and 360.
- Pointer and keyboard selection, one tab stop in the list, search, role and attendance filters, the choice returning after a filter clears, and focus after Clear.
- All five record tabs, focus kept in the drawer, Escape and restored focus, and the link to Tasks & Recaps.
- Scripted responses: loading, no people, first-load error and Retry, failed refresh, 40 people with long and non-Latin names, a role change, and approving an arrangement with its receipt.
- Reduced motion removes the cover entrance.

All of this used seeded or scripted data. It has not run against the live service or in an installed Windows or Mac build. TestSprite was not run because its stored key is invalid.
