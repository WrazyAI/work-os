# Admin Concerns

The People index design applied to Concerns. It replaces the day-banded table. The server, permissions, filters and saved data are unchanged.

## Changed behavior

- One concern is open at a time. Its evidence no longer needs a disclosure.
- Resolving a concern opens the next one with Resolve focused. The resolved one stays gone even when the next read fails.
- A double-click or a held key resolves only one concern.
- Refresh on People now reloads concerns. It did not before.

## Checked in Chromium

Run the companion dev server and open `?preview-admin&section=people&people-view=concerns`. Add `&theme=dark` or `&state=sparse`, `large`, `empty`, `loading`, `error`, `stale` or `readonly`. The page runs unchanged against `concernsPreview.ts`.

- 1440, 1024, 907, 768, 390 and 360px. No sideways page scroll. Light at 1440, 768 and 390; dark at 1440, 1024, 907 and 360.
- Resolving by keyboard and pointer, the last concern in the queue, a refused write, and the move to Resolved with its receipt.
- Search, type and range filters, clearing them, Open record, and the way back to People.
- Keyboard movement through 500 of 620 concerns, with the focused row always clear of the day heading.
- Loading, empty, first-load error and Retry, failed refresh, and reduced motion.

All of this used scripted data. It has not run against the live service or in an installed Windows or Mac build. TestSprite was not run because its stored key is invalid.
