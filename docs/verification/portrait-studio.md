# Portrait Studio: contract, integration and verification

Illustrated employee portraits, made in Settings → Profile by the person or in
Settings → Members by an administrator, and shown wherever Work OS shows them. Branch `codex/portrait-studio`, reference date
2026-12-23. Every browser check used synthetic people. Nothing here touched a
production database, a real employee record, or an installed build.

## What is stored

| Item | Rule |
| --- | --- |
| Table | `work_portraits`, migration `0096_work_portraits.sql`, additive. **Not applied to any shared database.** |
| Subject | One employee, or one membership while that account has no employee record. The first save after mapping moves the row to the employee. |
| Value | A versioned set of ten option keys. No image, markup, or free text. The server refuses unknown keys, unknown options and extra fields. |
| Clearing | Stores an empty value and keeps the revision. The uploaded photo is separate and is never changed. |
| What shows | The person's own choice of `portrait`, `photo` or `initials`. The default, `portrait`, falls back to their uploaded photo, then initials. It never changes the portrait or its revision, an administrator cannot set it, removing the photo ends a photo choice, and saving your own portrait shows it. |
| Choice without a portrait | Stored as a row with no portrait at revision 0, so it never conflicts with an open editor. |
| Concurrency | Each save names the revision it read. An older one gets 409 with the current portrait. |
| Audit | The existing audit log records who changed whose portrait and the revision, never the chosen appearance. |

## API

`GET /api/work-os/portraits` returns the portraits the signed-in account may see
in its active organization, plus its own. Administrators also get revisions and
everyone's choice. Anyone else gets a revision and a choice only for themselves,
and is never sent a portrait or photo that a coworker set aside.

`PUT /api/work-os/portraits` saves or clears one: anyone's for an administrator,
only their own for everyone else. The server checks the organization and subject
on every write. 400 invalid, 403 someone else's portrait, 404 not in this organization, 409 changed elsewhere, 503
migration missing.

`GET /api/work-os/portraits/photos` returns 192px copies of the photos that show,
because the person chose theirs or has no portrait, for the people the account
already sees. Photos uploaded before this change become visible to those
coworkers without a new upload. The operator chose this on 2026-12-23.

`PATCH /api/work-os/me/profile` takes an optional `picture` of `portrait`,
`photo` or `initials` beside the existing photo upload and removal, for the signed-in employee
only.

An unmigrated server, a newer version, or an unreadable hair, hair color, skin or
face shape reads as "no portrait", so people keep their photo or initials. An
unreadable decorative choice, such as a shirt or background, falls back to a
neutral one.

## Order of avatars

What the person chose. Without a choice: their portrait, then their uploaded
photo, then initials. Matching uses the employee or
membership id only, never a name. Otto, the mascot, and product or provider marks
are not part of this.

## Preview

`npm --prefix desktop/work-os-companion run dev -- --port 5341 --host 127.0.0.1`

- `/?admin-shell`, then Settings → Members → Edit portrait
- `/?preview-admin&section=people` (also `overview`, `tasks`, `review`,
  `insights`, `payroll`, `evidence`)
- Add `&portraits=slow`, `error`, `unavailable`, `fail`, or `conflict`

Preview saves stay in that tab. A production build carries no sample portraits.

## Checked in a browser

Chromium against the real route handlers and the real migration on a throwaway
in-memory Postgres, unless a line says "sample data".

| Scenario | Result |
| --- | --- |
| A. Create, save, reload | Saved portrait returns after reload; one write and at most one read per save |
| B. Same person across surfaces | Identical artwork on Overview, People, Tasks, EOD Review, Insights and Evidence |
| B. Payroll | Sample data: portrait shows in the audit list |
| C. Drafts | Separate per employee, kept while moving between them, never shown elsewhere |
| D. Photo | Upload control stays, choosing a photo leaves the portrait alone, clearing the portrait falls back |
| E. Access | Route tests: a manager, employee, coworker, or another organization's administrator cannot save someone else's portrait; stored data unchanged |
| E. Bad values | Unknown option, markup, extra field, missing field and future version refused |
| E. Failed, slow, conflicting saves | Draft kept, reason shown, options locked while saving, no success shown until stored |
| F. Widths | 1440, 1250, 1043, 981, 768, 390 and 360px: no page overflow, every target at least 24px, stepping keeps the row in view and the editor still |
| F. Scale | 68 people with long names: filtered rows keep their height |
| F. Keyboard, reduced motion | 26 stops, all with a visible ring; Escape returns to the opening row; nothing animates with reduced motion |
| G. Picture in Profile settings | As an employee at 1440px light and 390px dark, 12 checks each: initials first, design and save their own portrait, Escape returns focus, all three choices, a new photo preselected, arrow keys reach initials, removing the photo returns the portrait, removing the portrait, no overflow |
| G2. Profile pop-up | At 1280 and 390px, 4 checks: the editor fits, Escape goes back one step, a portrait saves by keyboard, the choices have room |
| G. Real profile save | Through the real route, storage and migration: upload and pick saved together, coworkers read the copy, removal ends the pick |
| H. Redesigned Settings | Members and the editor inside the Settings redesign (#371) at 1440px light and 390px dark |
| I. People layouts | Passes and Index (#376) at 1440 and 390px, Index in dark, Roundtable at 1440px: portraits, a photo for someone without a portrait, initials for someone who chose them, and initials for everyone else |
| Web admin | Sample data: People, Overview, EOD Review, Insights and Settings at 1440px, Settings at 390px |

Fixed on the way: Tasks dropped assignee ids, so no portrait could match; the save
flyout covered the Save button; administration initials were unreadable in dark
mode.

CodeRabbit reviewed the branch and raised five points. Three were fixed: a slow
save could remove a newer draft after leaving a workspace and coming back (now
covered by two tests), and two small click targets are now 34 and 36px. Two
needed no change: migrations 0065 and 0078 already create the keys that 0096
refers to, and a task with no assignees still says "Unassigned".

## Not checked

- An installed Windows or macOS build, and a live organization.
- TestSprite. Its key is reported as invalid or revoked, and it was not replaced.
- The web app signed in to a real account. The web pages were checked in their
  preview with sample data.

## Integration notes

- This branch contains #371 (Settings) and #376 (People). Merge those first and
  its diff shrinks to the portrait work. Nothing of theirs was replaced: Members
  keeps the redesign's row, and the editor uses its own sheets inside the page.
- The People layouts drew a sample face for everyone. They now draw only saved
  portraits and the photos people show.
