# Administration settings and recap follows

**Use when:** Changing workspace settings, members, employee portraits, personal settings reuse, agent access summary, or recap-follow preferences.

**Owns:** Administration configuration groups and explicit recap-follow saves.

**Requires:** [Shared foundations](../foundations.md); [Administration shell and shared contracts](shell.md) (read each once per task).

**Read next only if:**

- Changing category navigation or personal-settings reuse: [Settings categories and layout](../areas/settings.md).
- Changing inbox invalidation or notifications: [Notifications and review reminders](../areas/notifications.md).

**Implementation starting points:** [SettingsPage.tsx](../../../desktop/work-os-companion/src/admin/SettingsPage.tsx), [AdminSettingsWorkspace.tsx](../../../desktop/work-os-companion/src/AdminSettingsWorkspace.tsx), [AdminOttoSettings.tsx](../../../desktop/work-os-companion/src/adminOtto/AdminOttoSettings.tsx), [PortraitStudio.tsx](../../../desktop/work-os-companion/src/admin/PortraitStudio.tsx), [portraits.tsx](../../../desktop/work-os-companion/src/portraits.tsx), [portrait.ts](../../../packages/work-os-shared/src/portrait.ts).

## Settings groups

**Settings** uses the shared [category workspace](../areas/settings.md#settings-as-a-category-workspace)
with two scopes. **Personal** carries the same pages as the employee's own
Settings, rendered by the one shared component so the two can never drift,
plus Recap follows. **Workspace** gives system status, features, Insights
exclusions, holidays, members, teams, provider connections, and blueprints a
page each.
A workspace page says **Workspace settings** above its title and notes that its
changes apply to everyone. Feature and membership states are switches, not
native checkboxes. A connection shows how many accounts are mapped, never a raw
workspace id, and database status says whether it is up to date, needs an update, or
could not be checked. Agent access opens from Session as its own view with a way
back, the same pattern as the employee surface. Pages that need an employee
record appear only for accounts that have one.

A workspace change made offline is held and says it is not saved yet; it is
sent once on reconnect. A failed change restores the recorded value and keeps
the error on the page that owns it.

## Members and Portrait Studio

**Members.** Each row shows the member's avatar, name, email, and **Edit
portrait**. The avatar opens the same editor. Adding members, roles, activation,
password resets, and mapping keep their own controls and receipts.

**Edit portrait.** The editor replaces the table inside Settings → Members and
returns to the row that opened it. A searchable list holds everyone: members
first, then employees without a login. The Pass is the only layout: a punched
slot, a short record number, a barcode, curved lines on the chosen background,
and one large centered character. The small circle beside the name is exactly
what every other page draws.

- **Nothing is guessed.** Everyone starts with initials. **Create portrait**
  starts from one neutral drawing that is the same for all. Never derive a
  feature from a name, email, role, photo, or list position.
- **Drafts belong to one person.** Changing person, page, or workspace view keeps
  each draft; changing account or organization drops them. The list and the
  Members table both say which are unsaved. A draft never shows on other pages.
- **Save portrait** confirms beside the button only after the server accepts it.
  A failed save keeps the draft and says why. If another administrator saved
  first, the editor says so and the next save replaces theirs knowingly.
- **Remove** is also a draft; **Remove portrait** saves it. It never touches an
  uploaded photo.
- **The person's choice stays.** When someone chose their photo or initials, the
  editor says the portrait is not showing. An administrator's save never changes
  that choice.
- **Everyone has their own editor.** Settings → Profile opens the same pass for
  the signed-in person only, without the member list or stepping. Saving your
  own portrait also shows it.
- **Sheets.** The member list and the pass are sheets of their own, so the
  Settings sheet steps back while the editor is open.
- **Small and dark sizes.** Light hair, a cream shirt, gold earrings and dark
  glasses keep an outline so no feature disappears against its neighbour. Hair
  thumbnails stay on a light ground in dark mode.
- Below 820px of content the list becomes a horizontal strip. Previous and Next
  scroll that strip only, never the editor. Filtering never stretches a row.

## Portraits across the app

Every avatar shows what the person chose: **portrait, photo, or initials**. Until
they choose, it is **their portrait, then their uploaded photo, then initials**.
Use the shared
`usePicture`, `PictureBadge`, or `PersonMark` from
`@wrazy/work-os-shared/ui/Portrait`, or a surface's own `Avatar`, `PersonPrint`,
or `PersonInk`, and always pass the employee id. Names never match a portrait. A row
that only carries a name must gain the id at its source, not guess it. Otto,
the companion mascot, and product or provider marks are not people.

One read per account and organization feeds every avatar. It is never written
to disk, and a save updates it in place. Photos arrive as small copies in one
more read, only when someone shows one; until then that person keeps initials,
so a portrait they set aside never flashes. The server does not send coworkers a
portrait or photo that someone set aside. Portraits are optional: while they load,
fail, or are unsupported by the server, photos and initials stand in without an
error on the page.

## People

**People.** This page decides who counts in Insights. A workspace settings page lists the active people with
one switch per person. On means the person counts. Someone left out stays in the roster and can still
sign in, but is omitted from the Insights person list, matrix, and every total
and denominator. Use it for test accounts, shared inboxes, and service
identities; the default is on. Each switch saves immediately with a
receipt naming the person and the new state, and a failed save stays visible
until retried. The page never deactivates, unmaps, or removes the person.

## Holidays

**Holidays.** A workspace settings page for the days nobody is expected to
work. One form adds a name, a first day, and an optional last day (31 days at
most); the same fields open inside a row to edit it. Coming up lists the
nearest first and marks today; Past lists the latest first. Holidays never
overlap: the refusal names the one already there and keeps what was typed.
Remove asks first and says that cleared flags come back. The receipt counts the
flags that were cleared or returned.

On a holiday every flag, check-in, recap prompt, and report reminder rests, and
announcements keep their place for the next workday. Employee surfaces use one
line, **Today is a holiday: {name}**, where a late state or a reminder would
be. Anyone can still clock in, and a start is never late or asked for a reason.
Recorded work and pay do not change. The rule lives in
[holidays.ts](../../../packages/work-os-shared/src/holidays.ts); no surface
decides it again.

## Recap follows

**Recap follows.** The account's own settings include one shared two-column
Recap follows group even when no personal workday is mapped. All active
employees is the default and includes later hires; Selected saves exactly the
ticked ids, and an explicitly empty selection means no recap alerts and never
falls back to All. Saved inactive choices remain visible, named, checked, and
disabled because delivery excludes them; the active count, not the retained id
count, drives the no-alerts summary. The group saves only on Save with the
loaded revision, keeps a failed draft and a revision conflict visible until an
explicit successful reload, and disables choice controls while a save is in
flight. A successful save re-reads the authoritative settings, invalidates the
scoped inbox reads, and wakes the existing delivery/inbox feed in both windows
through an ids-and-context-only signal; it never shares a settings object or
narrows named on-demand queries. Following changes recap alerts, never record
access.

## Blueprints

**Blueprints.** The page keeps the seeded `Client Onboarding` starter visible
while the authoring half of the feature remains unbuilt. A `?` disclosure in
the card header explains what a blueprint is, names the starter's 5 phases and
9 tasks, says where its task set can be generated today (the web admin
settings or an Otto import), and lists what is still missing: creating,
editing, duplicating, or deleting templates; per-phase assignees; a template
picker in task/project creation; and project grouping. The desktop table is a
read-only view, and the disclosure says so instead of implying controls that do
not exist.
