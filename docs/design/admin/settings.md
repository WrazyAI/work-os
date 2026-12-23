# Administration settings and recap follows

**Use when:** Changing workspace settings, personal settings reuse, agent access summary, or recap-follow preferences.

**Owns:** Administration configuration groups and explicit recap-follow saves.

**Requires:** [Shared foundations](../foundations.md); [Administration shell and shared contracts](shell.md) (read each once per task).

**Read next only if:**

- Changing category navigation or personal-settings reuse: [Settings categories and layout](../areas/settings.md).
- Changing inbox invalidation or notifications: [Notifications and review reminders](../areas/notifications.md).

**Implementation starting points:** [SettingsPage.tsx](../../../desktop/work-os-companion/src/admin/SettingsPage.tsx), [AdminSettingsWorkspace.tsx](../../../desktop/work-os-companion/src/AdminSettingsWorkspace.tsx), [AdminOttoSettings.tsx](../../../desktop/work-os-companion/src/adminOtto/AdminOttoSettings.tsx).

## Settings groups

**Settings** uses the shared [category workspace](../areas/settings.md#settings-as-a-category-workspace)
with two scopes. **Personal** carries the same pages as the employee's own
Settings, rendered by the one shared component so the two can never drift,
plus Recap follows. **Workspace** gives system status, features, Insights
exclusions, members, teams, provider connections, and blueprints a page each.
A workspace page says **Workspace settings** above its title and notes that its
changes apply to everyone. Feature and membership states are switches, not
native checkboxes. Agent access opens from Session as its own view with a way
back, the same pattern as the employee surface. Pages that need an employee
record appear only for accounts that have one.

A workspace change made offline is held and says it is not saved yet; it is
sent once on reconnect. A failed change restores the recorded value and keeps
the error on the page that owns it.

## Insights exclusions

**Insights exclusions.** A workspace settings page lists the active people with
one switch per person. An excluded person stays in the roster and can still
sign in, but is omitted from the Insights person list, matrix, and every total
and denominator. Use it for test accounts, shared inboxes, and service
identities; the default is included. Each switch saves immediately with a
receipt naming the person and the new state, and a failed save stays visible
until retried. The page never deactivates, unmaps, or removes the person.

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
