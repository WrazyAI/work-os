# Administration settings and recap follows

**Use when:** Changing workspace settings, personal settings reuse, agent access summary, or recap-follow preferences.

**Owns:** Administration configuration groups and explicit recap-follow saves.

**Requires:** [Shared foundations](../foundations.md); [Administration shell and shared contracts](shell.md) (read each once per task).

**Read next only if:**

- Changing category navigation or personal-settings reuse: [Settings categories and layout](../areas/settings.md).
- Changing inbox invalidation or notifications: [Notifications and review reminders](../areas/notifications.md).

**Implementation starting points:** [SettingsPage.tsx](../../../desktop/work-os-companion/src/admin/SettingsPage.tsx), [AdminSettingsWorkspace.tsx](../../../desktop/work-os-companion/src/AdminSettingsWorkspace.tsx), [AdminOttoSettings.tsx](../../../desktop/work-os-companion/src/adminOtto/AdminOttoSettings.tsx).

## Settings groups

**Settings** leads with the account's own settings — the same groups the
employee Settings page carries (profile, this device, page guides, reading
& display, workday, sync & session, memory, suggestions, diagnostics, and
reset), rendered by the one shared component so the two surfaces can never
drift — then groups the workspace's system status, features, Insights exclusions,
memberships, teams, provider connections, and blueprints into sections with one
action per decision area. Feature and membership states are switches,
not native checkboxes. Admin agent access is a summary band with Active and
Inactive counts that opens a token-management modal, the same pattern as the
employee surface. The record-dependent groups appear only
for accounts with a personal workday; the device, display, guides, and
diagnostics half always shows.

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
