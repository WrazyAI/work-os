# Portrait Studio: contract, integration and verification

Illustrated employee portraits, made in Settings → Members and shown wherever
Work OS shows that person. Branch `codex/portrait-studio`, reference date
2026-12-23. Every browser check used synthetic people. Nothing here touched a
production database, a real employee record, or an installed build.

## What is stored

| Item | Rule |
| --- | --- |
| Table | `work_portraits`, migration `0096_work_portraits.sql`, additive. **Not applied to any shared database.** |
| Subject | One employee, or one membership while that account has no employee record. The first save after mapping moves the row to the employee. |
| Value | A versioned set of ten option keys. No image, markup, or free text. The server refuses unknown keys, unknown options and extra fields. |
| Clearing | Stores an empty value and keeps the revision. The uploaded photo is separate and is never read or changed. |
| Concurrency | Each save names the revision it read. An older one gets 409 with the current portrait. |
| Audit | The existing audit log records who changed whose portrait and the revision, never the chosen appearance. |

## API

`GET /api/work-os/portraits` returns the portraits the signed-in account may see
in its active organization, plus its own. Administrators also get revisions.

`PUT /api/work-os/portraits` saves or clears one. Administrators only, checked
on the server with the organization and subject on every write. 400 invalid, 403
not an administrator, 404 not in this organization, 409 changed elsewhere, 503
migration missing.

An unmigrated server, a newer version, or an unreadable hair, hair color, skin or
face shape reads as "no portrait", so people keep their photo or initials. An
unreadable decorative choice, such as a shirt or background, falls back to a
neutral one.

## Order of avatars

Saved portrait, then uploaded photo, then initials. Matching uses the employee or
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
| E. Access | Manager, employee, colleague, stranger, and another organization's administrator all refused; stored data unchanged |
| E. Bad values | Unknown option, markup, extra field, missing field and future version refused |
| E. Failed, slow, conflicting saves | Draft kept, reason shown, options locked while saving, no success shown until stored |
| F. Widths | 1440, 1250, 1043, 981, 768, 390 and 360px: no page overflow, every target at least 24px, stepping keeps the row in view and the editor still |
| F. Scale | 68 people with long names: filtered rows keep their height |
| F. Keyboard, reduced motion | 26 stops, all with a visible ring; Escape returns to the opening row; nothing animates with reduced motion |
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

- Apply migration 0096 before or after the server deploy. Until it is applied,
  portraits stay off and saving explains why.
- #371 rewrites the Settings page. Keep the Members avatar, **Edit portrait** and
  the editor mount from this branch when merging.
- #376 (People) should pass `personId` to its Pass and Index avatars.
- #380 and #381 touch task files that gained `personId` or `AssigneeNames`.
