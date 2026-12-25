# Desktop shell and navigation

**Use when:** Changing the companion rail, caption bar, platform menus, or destination layout.

**Owns:** Desktop shell geometry, navigation states, and platform differences.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing workspace choice or device connection: [Workspace identity and device connection](workspace-identity.md).
- Changing keyboard shortcuts or detached menus: [Actions, forms, menus, and keyboard behavior](../patterns/controls.md).
- Changing layout breakpoints: [Responsive layouts and viewport matrix](../patterns/responsive.md).

**Implementation starting points:** [SidebarNav.tsx](../../../desktop/work-os-companion/src/SidebarNav.tsx), [RailTooltip.tsx](../../../desktop/work-os-companion/src/RailTooltip.tsx), [AppMenuBar.tsx](../../../desktop/work-os-companion/src/AppMenuBar.tsx), [appMenu.ts](../../../desktop/work-os-companion/src/appMenu.ts), [windowChrome.ts](../../../desktop/work-os-companion/src/windowChrome.ts).

## Desktop shell

The companion opens with a collapsed 68px icon rail so the task stage gets the
room it needs. The employee can expand it to the 222px labeled rail (200px at
800px and below) without leaving the shell; the workspace grid moves with the
rail instead of letting navigation cover the stage. The page takes its new width
at once and `sidebarMotion.ts` glides it there with the rail's edge, so nothing
reflows frame by frame. Opening takes 420ms: labels follow the edge down the
rail one row after another, and each count rides from its icon's corner to the
end of its row. Closing takes 300ms and lets go of everything at once. Icons
never move, a second toggle turns around mid-way, and reduced motion is instant.
The web shell may use the same 208px labeled
rail at wide widths, and both surfaces use the same content axis and destination
order.

At wide desktop, align the rail and stage as follows:

| Left rail | Main stage |
|---|---|
| Work OS mark | Context/date and compact utility actions |
| Primary destinations | One page title and aligned content axis |
| Quiet footer | Dashboard, table, detail, or review surface |

Reference geometry:

- Wide web rail: 208px.
- Companion rail: 68px collapsed, 222px expanded. The header is 40px, so the
  first destination starts 115px below the caption bar.
- Stage padding: 24–64px, responsive.
- Masthead: 78–104px depending on shell.
- Content maximum: 1200–1320px.
- Bottom breathing room: at least 56px plus any floating surface clearance.

The masthead is context, not a second hero. The title appears once. Utility
actions (sync, notifications, refresh, identity) stay compact and aligned to
the title baseline.

Windows and macOS share one 40px title bar cut from the page's own paper
(`--ui-ground`), with no rule under it and no blur. On every page, that same
colour runs 12px below the bar and fades out, so content dissolves into it
(`.window-chrome-content::before`). A control pinned to the top of a page starts
at least 12px down, clear of that edge. The Work OS menu leads, the
page name sits at the window's true centre, and the state closes the trailing
edge. When space runs short, the page name shortens first. The state never rests
on colour alone: on shift is a filled dot, off shift an empty ring, and
Administration a square that reads `Admin mode`, because attendance is not the
administrator's current context. An update put off with Later waits beside it.
The bar is the drag region and a double-click maximizes.

- **Windows** adds minimize, maximize/restore, and close at the trailing edge,
  in the platform's order; close hovers red.
- **macOS** keeps its native traffic lights and reserves their track. Their
  inset in `tauri.conf.json` (`trafficLightPosition.y`) centres them in
  `--window-chrome-height`; change the two together, a test holds them.

The menu is one raised sheet with two panes and no rules or group captions.
Places are on the left, under the organization's name, with the rail's icons,
order, and current-row colour: lime for the employee, blue in Administration.
Actions are on a tinted leaf beside them: the workspace switch, view, and help
in groups set apart by space, then `Quit Work OS` (`Ctrl + Q`; `Cmd + Q` on
macOS) on the last line. Every action is one press away, so nothing waits behind
a hover submenu. Below 580px the leaf stacks under the places. The menu opens on
the current page; choosing that page only closes it. ↑/↓ walk every row, ←/→
cross between the panes, Home/End jump to the ends, and Escape or Tab returns
focus to the menu's button. Close hides the window to the tray, where it
returns to its first page (see [Where it opens](startup.md#where-it-opens)); Quit
exits.

`appMenu.ts` builds the Workspace, Go, View, and Help groups once. macOS also
gets them in the system menu bar in that order, with the standard app and Edit
menus around them; there, `Quit Work OS` lives at the bottom of the app menu.
The system menu is a mirror, not a second source of navigation: item ids are the
contract its clicks map back by. `?preview-chrome` shows every state in a
browser; its options are listed in `ChromePreview.tsx`.

The bar stays above modal surfaces, and every overlay that portals to the
document body — drawers, sheets, and dialogs — starts below it, so its header
and close control never sit under the caption. Side panels also keep a gap on
the right and bottom; see
[detached side panels](../patterns/paper-sheets.md#detached-side-panels).
The webview's browser context menu is suppressed outside text fields.

## Navigation states

Navigation is a stable noun: My Day, Tasks, EOD Review, Insights, Evidence, Settings.
Administration mode replaces these with Overview, People, Tasks, EOD Review,
Payroll, Insights, Evidence, and Settings; its rule falls after Payroll.
The active destination is a filled row: lime with ink type for the employee,
blue with white type in Administration. Where the row has no count, a small
hatched mark holds that slot. Row order is New chat, the primary destinations, a
rule, the remaining destinations, then a footer of Notifications, Settings, and
the workspace switch when the account has one. Side markers are not allowed
beside content rows, task rows, cards, or selected records. The Settings destination names its shortcut in its tooltip;
[keyboard and focus](../patterns/controls.md#keyboard-and-focus) defines the shortcut inventory.

Employee destinations may carry one quiet amber count pill for pending work.
The pill is part of the destination's one action and its accessible name, not a
second control. Tasks counts every open task assigned to the person, including
today's work and the unfinished backlog. EOD Review counts outstanding workdays
— no draft, a draft that was not submitted, or changes requested. Settings
counts proposed Otto memories awaiting review; while Settings is open, the same
count moves to the Otto memory settings row. Counts disappear at zero and cap
at `99+`. They state pending work, not unread notification state: completing,
submitting, or reviewing the work clears them, opening the destination does not.
The bell remains the unread inbox ([notifications](notifications.md)). The
administration rail follows the same pill contract for Tasks and EOD Review,
reading the workspace overview ([administration shell](../admin/shell.md#shell-and-navigation)).
In the collapsed rail and the 560px bottom bar, the count sits at the
destination's trailing corner so the icon and name keep their slots. Counts are
round in every state, on the rail, in its menus, and on the notification tabs;
two or more digits stretch the circle into a pill.

The companion sidebar intentionally does not render a persistent Chats section
or an empty recent-chat placeholder. Chat remains available through New chat and
the shared launcher; a future history surface must use real conversation data
and earn its space without weakening the work-navigation hierarchy.

Icon-only destinations require an accessible name and a label on hover and
keyboard focus. The label is drawn outside the rail (`RailTooltip`): the rail
scrolls in a short window, and a scrolling container clips anything placed past
its edge. It includes the count's meaning. The companion
also owns a workspace identity control, New chat, and a chat-entry affordance;
any production chat rows must be backed by real conversation history rather than
invented threads or workspace actions. The identity row closes the rail with the
person's name and real state: `On shift` or `Off shift` from the loaded workday,
`Admin mode` in Administration, and nothing while the state is unknown. It opens
the same workspace menu as the mark. Header and identity stay in place while the
rows between them scroll. Evidence remains a routed view but its sidebar destination is
hidden until that surface is ready for daily use.

When the companion sidebar is collapsed, the workspace mark is the expand
control. In both states the empty rail is one too: it shows the horizontal resize
cursor, the mark turns into the open or close icon while the pointer is there,
and a click opens or closes the rail. Neighbouring rows meet, so the cursor does
not flicker between them, and rows keep their own action. A press that dismisses
an open menu does only that. The icon column uses one shared slot so
the mark, rows, and footer remain aligned in both states.

At the 560px small class the companion rail becomes a fixed bottom bar instead
of an icon-only strip: the first three destinations keep their icons and names
(`EOD Review` shortens to `EOD`, with the full name as its accessible name),
`Inbox` opens notifications, and `More` opens the workspace menu, which leads
with New chat and lists every destination without a slot, each with its count. A
dot on `More` says one of them has pending work. The bar
uses 44px targets, safe-area padding, and one active marker; page content and
the composer reserve its height, and detached menus open above it.

## Evidence visibility

The companion's dedicated employee Evidence destination follows the live
[design exception](../../design-exceptions.md). The rail, the Go menu, and
Insights references all follow the same flag. Its hidden state does not
authorize deleting its route or exposing it before its acceptance gate.
