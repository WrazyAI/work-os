# Paper sheets and detached panels

**Use when:** Adding or changing a companion dialog that only informs, the geometry of any side panel, or the scrim behind any dialog or side panel.

**Owns:** The general information dialog, the gap every side panel keeps from the window edges, and the tint behind every dialog and side panel.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing what a task drawer contains: [Task drawers and completion evidence](task-details.md).
- Changing a dialog that collects input: [Workflow dialogs](workflow-dialogs.md).
- Changing the caption bar or its height: [Desktop shell and navigation](../areas/desktop-shell.md).

**Implementation starting points:** [paper-sheets.css](../../../desktop/work-os-companion/src/styles/paper-sheets.css), [WhatsNewModal.tsx](../../../desktop/work-os-companion/src/WhatsNewModal.tsx), `.work-os-side-panel-layer` in [dashboard.css](../../../desktop/work-os-companion/src/styles/dashboard.css).

## Paper sheets

A paper sheet is a centred dialog that tells the reader something and asks for
nothing: release notes, the workday detail. It wears the employee pages'
stationery (sheet, ink, lime, cobalt, and orange) in both themes, wherever it
opens, administration included.

- The frame starts below the title bar and update strip and keeps 24px around
  the sheet, 12px on narrow windows. A tall sheet scrolls inside itself while its
  header and footer stay put.
- Corners are 16px. One hairline border and one soft shadow; no cards nested
  inside cards.
- The title is the only heading above the content. No label sits above it.
- Lime marks what is new or on the reader's plate, cobalt marks focus, and
  orange marks confirmed working time. Each keeps that one meaning.
- Release notes lead with the clause that says what changed; the detail after it
  is quieter. A small mark and space separate notes, never a rule.
- Update history gives each release its own row: version and date in a left
  column that stays in view while its notes scroll, notes on the right. Forty
  pixels of space separate releases, and the version is the only bold text. On
  narrow windows the version sits above its notes and sticks to the top.
- Memory, Suggestion review, and the day's screenshots panel ask for input or show images,
  so they keep their own layout, but take the same tint, lettering, and focus ring
  wherever they open. Add a panel to the token lists in `paper-tasks.css` rather
  than giving it colours of its own.
- Plan your day and the clock-in and clock-out dialogs collect a decision, but are
  built on the same sheet. Their buttons sit in `.paper-sheet-actions`: quiet
  outlines and at most one lime action.
- Escape, the backdrop, and the close button all close it, and focus returns to
  what opened it. Reduced motion removes the entrance.

## Scrims

Every scrim behind a dialog or side panel is a plain tint, in employee pages and
administration, in both themes. Never put `backdrop-filter` on one: the whole
window is filtered again for every frame that scrolls or animates over it, which
took scrolling from about 17ms a frame to between 60 and 110ms without a graphics
card.

- Use `background: var(--scrim)` for new scrims, native `::backdrop` included.
  Do not add a dark-theme variant or a per-page override.
- The screenshot viewer is the one darker tint, because its photo and caption sit
  straight on the scrim. Existing drawers with a lighter plain tint may keep it.
- The panel separates itself with its hairline border and shadow, not with blur.
- Small surfaces that cover only themselves (a menu, the caption bar, a short fade
  at a scroll edge) may keep a blur. `scrims.test.ts` checks every full-window layer.

## Detached side panels

A side panel never touches the top, right, or bottom of the window.

- Its layer starts at `--app-frame-top`, which is the caption bar plus the update
  strip, so the header and close button never sit under the window controls.
- It keeps a 12px gap on every side it floats beside, 8px on narrow windows.
- Corners are 16px on all four sides, with a full hairline border. Do not round
  only the leading edge.
- Its height comes from that padded layer (`max-height: 100%`), never from `100vh`
  or `100dvh`, which ignore the title bar.
- As a bottom sheet it keeps the same gap and all four corners.

Build new side panels from `.work-os-side-panel-layer` and `.work-os-side-panel`.
A panel that has to be a native `<dialog>` has no layer of its own, so it puts the
same offsets in its `inset`, with `height: auto` and `max-height: 100%`:
administration's insight record and payroll audit, and the EOD evidence drawer.
They share this geometry and keep their own colours and content.

The administration recap folio sits in the page beside its ledger where there is
room and opens as a detached side panel (`.dk-folio-layer`) where there is not. In
both it leaves room for the title bar and update strip.

## Centred dialogs

Every centred dialog's backdrop starts at `--app-frame-top`, never `inset: 0`, and
its single grid row is `minmax(0, 1fr)`. The panel can then use
`max-height: min(<its cap>, 100%)` and scroll inside itself. Keep at least 8px
between the panel and the window on narrow layouts, with all four corners round.

A small native `<dialog>` has no backdrop element to pad: the browser centres it
in the whole window, title bar included. Give it the offsets itself, with
`margin: auto` and these three:

- `inset: calc(var(--app-frame-top, 0px) + 16px) 16px 16px`
- `width: min(<its width>, calc(100% - 32px))`
- `max-height: min(<its cap>, calc(100% - var(--app-frame-top, 0px) - 32px))`

A rule that restates the cap, for a theme or a narrow window, restates the last
part too. Submit EOD, today's focus, unsaved profile changes, and administration
confirmations work this way.
