# Settings categories and layout

**Use when:** Changing personal Settings navigation, category pages, group layout, or shared admin personal settings.

**Owns:** The Folio design, label/content layout, and one-category-at-a-time Settings workspace.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing profile or workday: [Profile, connected accounts, and work arrangements](profile-and-schedule.md).
- Changing reading & display: [Appearance and first-login theme choice](appearance.md).
- Changing memory: [Work Memory](memory.md).
- Changing suggestions: [Notifications and review reminders](notifications.md).
- Changing page guides: [Page guides and workspace tour](page-guides.md).
- Changing workspace configuration or recap follows: [Administration settings and recap follows](../admin/settings.md).

**Implementation starting points:** [SettingsContent.tsx](../../../desktop/work-os-companion/src/SettingsContent.tsx), [SettingsSidebar.tsx](../../../desktop/work-os-companion/src/SettingsSidebar.tsx), [settingsSections.tsx](../../../desktop/work-os-companion/src/settingsSections.tsx), [folio-settings.css](../../../desktop/work-os-companion/src/styles/folio-settings.css).

## Settings groups: one label column, one content column

Every group on the Settings page is a two-column pair: a narrow label column
holding the group's name, and a wide content column holding everything that
group offers. The group is one grid, and a group's content is **one** child of
it — never two. A group that offered a note and its choices as separate
children would have the second child pushed into the label column and the
third stranded in an empty one, which is how Otto's voice came to list four
voices in a 164px rail.

- **The content column** holds the group's own controls in reading order: the
  group's note first, then its choices. A group with several controls keeps
  them in one wrapper, so they travel together and the label column stays a
  label column. The employee and administration surfaces render the same
  groups from the one shared component, so the rule holds on both.
- **Choices that belong together** read as peers across the content column,
  not stacked into a narrow rail: the four voices sit side by side, each one
  surface carrying its sample control and its name, with the chosen voice
  marked by the current-state outline the rest of the product uses for a
  selected row and the other three left quiet.
- **The guide films follow the page, not a pixel.** A guide that films this
  page aims its camera at the group it names by that group's own heading, so
  a group that moves, or a group that arrives, cannot leave the film showing
  the wrong band or filming empty canvas.

## Optional sound feedback

Sound feedback is an optional, device-local acknowledgement in **General**,
never the only signal of a state change. It is off by default; the employee can
enable it and play an explicit preview. Use short, non-verbal, one-shot cues only
after a task is confirmed, an approval is recorded, or a new assistant reply is
received. Never cue a click, optimistic placeholder, queued or failed mutation,
task reopen, restored history, or native OS notification. Create or resume
browser audio only from a user gesture. Unsupported, suspended, blocked, or
hidden audio fails silently with no stale playback after recovery; on-screen
status and receipts remain authoritative. Sound does not depend on visual
animation or `prefers-reduced-motion`.

Current cue scope is explicit: sounds are emitted only for task creation from
the task composer and daily/agenda composer after provider confirmation,
confirmed task completion, new main-window and avatar-window assistant
interpretation replies, and recorded operation approvals or retries (including
history approvals and avatar approvals) that record without queued, processing,
or failed outcomes. Every other path — including recaps, reminders, system
notifications, navigation, optimistic states, reconnects, and restored history
— stays silent unless a cue is explicitly added to this list and tested.

## Settings as a category workspace

Settings is a category workspace, not one long page. While Settings is on
screen the Settings index replaces the Work OS sidebar — there are never two
sidebars — and **Back to app** returns to the previous workspace. Top to
bottom the index holds the Wrazy mark and title, the finder, the scope switch
for administrators, the grouped destinations, and the signed-in account.

- **Personal** holds Account (Profile, Session, and administration's
  Recap follows), App (General, Appearance, Voice, Otto memory, Page guides,
  About), and Data & privacy (Diagnostics, Reset).
- **Workspace** holds Workspace (Workspace status, Features, Insights
  exclusions, Holidays, Members, Teams) and Integrations (Connections, Blueprints).
- **Diagnostics** is listed only for administrators and for anyone on a Nightly build,
  in the index, the finder and the Help menu. Ctrl+Shift+D and the first-run setup's
  Help menu still open it, so support can guide an employee through it.
- Only administrators see the Personal/Workspace switch. It returns to the
  page last open in each scope. Employees are never offered a workspace page,
  including as a search result. An administrator without an employee record
  is not offered Profile, Otto memory, or Reset.
- There is no Workday page: it had nothing to change. Attendance is on My Day,
  scheduled hours are in Profile, and Profile's Desktop check-ins line says where
  check-ins come from. Searching for workday or attendance finds Profile.
- Otto memory carries the pending-review count; it is part of the row's
  accessible name and disappears at zero.
- The current row is lime and stays lime while hovered. Arrow keys, Home, and
  End move through the rows with roving focus. At narrow widths the index
  becomes a compact top bar with Back, the finder, the scope switch, and a
  section picker holding the same grouped pages.

**The finder** (`Ctrl/Cmd + K`) searches titles, descriptions, categories, and
keywords from the start of a word. An exact title ranks first. Enter opens the
best match and the finder stays closed, Escape returns focus to where it was,
and administrators see which scope each result belongs to. It never opens
over another dialog. Every exit from an edited Profile, including a finder
result, goes through the unsaved-changes dialog.

## Folio: the printed settings page

Settings belongs to the Paper Trail family with My Day, Tasks, EOD Letter, and
Evidence. Both roles use the same shell, page header, groups, and controls.

- **Header.** A scope label, one large title, one description, and the engraved
  rosette. The rosette's centre is lime for personal and device pages and
  peach for workspace pages; it is decorative and hidden from assistive
  technology, and the scope is always written out. Nothing below the header
  repeats the title or description; a group's heading names the group.
- **Paper.** One printed sheet per page, with groups split by a dashed rule.
  Add no card inside a card.
- **Dark palette.** Settings uses the greys of My Day and Tasks, not the
  theme canvas: canvas `#232422`, raised `#2C2D2B`, inset `#30312F`, deep
  `#1D1E1C`, text `#F6F4EC`, secondary `#B6B5A9`, lime `#C3EF58`, and dividers
  `rgba(246, 244, 236, .2)`. This holds for every Settings dialog and menu.
- **Scope of the styles.** Rules live in `folio-settings.css` and apply only
  while Settings is open. For the Memory and Suggestion review dialogs they set
  size and layout only: their tint comes from the shared
  [paper sheet](../patterns/paper-sheets.md). What's New keeps its own look.
- **Dialogs.** Scrims are the shared plain tint, never a blur, and every dialog
  keeps clear of the title bar.
- **Controls.** Immediate settings are switches or segmented choices; settings
  that save explicitly show their Save action. Dropdown menus are printed
  where the engine supports it. A time is typed or picked from half hours.
  Press areas are at least 40px.
- **Consequences.** Signing out and restarting setup confirm in a dialog that
  names the effect and focuses Cancel first. A change made offline says it is
  not saved yet; a failed one keeps the person's input beside the error.
- **Voice samples.** Playing a sample never selects the voice. One plays at a
  time, and it stops on leaving the page.
- **Motion.** Moving between pages is immediate, with no entrance animation.

The Profile page splits its form into Identity, Region & time, Workday,
Privacy, and Work profile tabs sharing one draft and one Save. A blocked save
opens the section that holds the problem and focuses the field. The masthead
avatar opens Settings → Profile. Each workspace page renders its own card, and
personal pages are shared by both workspaces.
