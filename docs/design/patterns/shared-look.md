# Shared look: type, page frame, buttons, and tabs

**Use when:** Adding or changing a companion page's header, width, type sizes, buttons, notices, tabs, filters, or view switch.

**Owns:** The companion's type scale, page frame, header order, button kinds, and the three choice controls.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Implementation starting points:** [look.css](../../../desktop/work-os-companion/src/ui/look.css), [Button.tsx](../../../desktop/work-os-companion/src/ui/Button.tsx), [PageFrame.tsx](../../../desktop/work-os-companion/src/ui/PageFrame.tsx), [Choice.tsx](../../../desktop/work-os-companion/src/ui/Choice.tsx).

Every employee page, every Administration page, and their dialogs use it.
Otto's chat, menus, the sidebar, the guide window, and the sign-in screens keep
their own controls. Tests stop a page from setting its own pixel type size or
from repainting a shared button.
`?preview-look` in development shows every piece in every state.

## Type

Nine sizes and four weights, defined in `tokens-base.css`. Each size already follows the text-size setting,
so never multiply by `--text-scale` again. Nothing people need to read is
smaller than 12px. Initials beside a full name are decoration.

| Token | Size | For |
|---|---:|---|
| `--type-title` | 46px | Page title |
| `--type-title-small` | 36px | Page title when the page is 830px wide or less |
| `--type-feature` | 28px | Up next, dialog titles |
| `--type-section` | 22px | Section titles, the focus statement |
| `--type-lead` | 18px | Card titles, opening lines |
| `--type-item` | 16px | Row titles, reading text |
| `--type-body` | 14px | Buttons, tabs, fields |
| `--type-small` | 13px | Descriptions, details, counts in tabs |
| `--type-note` | 12px | Column labels, dates, status |

`--type-figure` is for the one large printed number on a coloured sheet. It grows
with the sheet, from 56px to 100px.

`--weight-regular` 400 is reading text, `--weight-medium` 500 labels and tabs,
`--weight-semibold` 600 buttons and row titles, `--weight-bold` 700 page titles.

## Colour

Every colour is a `--ui-…` name from `colors.css`; a page writes none of its own.
The names, and what each is for, are in [color tokens](../tokens.md#companion).

## Page frame

`PageFrame` owns the gutters, the maximum width, and where the title sits; a
page sets none of them. `standard` is 1260px. `reading` is 880px for long text:
only the text narrows, so the title and buttons never move between pages.

| Window | Gutter | Space above the header |
|---|---:|---:|
| 1200px and up | 56px | 28px |
| 900–1199px | 32px | 28px |
| Below 900px | 16px | 20px |

`PageHeader` always draws its buttons in this order: the page's own controls,
its one main action, Ask Otto, refresh, avatar. Ask Otto is for Administration
only: employee pages have his floating button, which is harder to miss. The avatar is left out at 830px
or less, where the sidebar already shows it.

The page guide's `?` sits beside the title. Settings hides its header title, so
there the `?` leads the buttons as a round icon button.

## Buttons

`Button` is 40px high and fully round, at 14px and 600.

- **Primary:** the one main action. Ink on paper, light on dark, and ink on a
  lime or cobalt sheet in both themes.
- **Confirm:** lime with ink words, only for finishing work: Mark complete,
  Submit, Approve. On a lime sheet it turns ink, because lime on lime vanishes.
- **Secondary:** outlined. Any other action.
- **Quiet:** words only. Minor actions, or beside another button.
- **Danger:** outlined in red. Deleting, discarding, disconnecting.

`IconButton` is a 40px circle with a plain-language name: outlined, or `quiet`
(no outline) when it repeats down a list. `ButtonLink` is the same button for a
link that opens outside the app. Put
`data-sheet="lime"`, `"cobalt"`, or `"tint"` (any other pale print) on a coloured
card and every word, rule, and button inside takes
[colours that read there](../tokens.md#companion). A busy button keeps its focus and ignores
presses; a disabled one keeps readable words instead of fading.

## Notice

`Notice` is the one line across the top of a page for something the whole page is
waiting on or working under: a soft strip with a round icon, cobalt for
information and amber for a warning, one sentence, and at most one button. While
work is running it shows the spinner instead of the icon.

## Tabs, filters, and switch

- **Tabs** (underlined) change what the page shows.
- **Filters** (a filled ink pill with a count) narrow one list.
- **ViewSwitch** (a filled segment) draws the same data another way.

A count sits beside the name; give `countLabel` when the number alone would not
make sense read aloud. Filters report `aria-pressed`, the switch `aria-checked`.

Tabs and the switch are one tab stop: arrow keys, Home, and End move and choose.

## Calendar

There is one calendar (`PaperCalendar`). `PaperDatePicker` opens it for one day,
`PaperRangePicker` for two, and `PaperRangeCalendar` sits straight in a form.

- Quick ranges on top, one month below, the chosen span shaded between its two
  ends. A dot marks today.
- A range applies on the **second** day, in either order. A quick range applies at
  once. Escape or a press outside drops a half-chosen range.
- `openEnded` lets a filter keep one side open ("Dec 10 and later"); `clearLabel`
  names the button that removes the dates.
- `spanFrom` shades the period that a single end date closes (Insights).
- Arrow keys move by day and week, Home and End by week, PageUp and PageDown by
  month, with Shift by year. A move past `min` or `max` stops on it.
- Below 560px it opens along the bottom of the window.

Never use `<input type="date">` or draw another month grid for picking a date.
