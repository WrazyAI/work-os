# Color, type, and surface tokens

**Use when:** Changing colors, typography, geometry, elevation, or theme material.

**Owns:** Semantic reference values and approved light, dark, and chat scales.

**Requires:** [Shared foundations](foundations.md) (read each once per task).

**Read next only if:**

- Changing theme or size preferences: [Appearance and first-login theme choice](areas/appearance.md).
- Changing the host console material: [Web employee workspace](areas/web-workspace.md).
- Working on the marketing palette: [Public site, downloads, and tutorials](areas/public-site.md).

**Implementation starting points:** [colors.css](../../desktop/work-os-companion/src/styles/colors.css) (every companion colour), [theme.css](../../desktop/work-os-companion/src/theme.css) (dark shadows), [globals.css](../../src/app/globals.css) (web).

The companion and the web workspace keep separate sets, matched by meaning and
not by copying values. Never write a colour into a page's own styles.

## Color

### Companion

Every companion colour is in `colors.css`, once, with its light and dark value.
A page stylesheet uses the names and writes no hex, rgb, or hsl of its own;
`colors.test.ts` fails the build if one does, and also checks that each pair of
words and background below reads at 4.5:1 or better in both themes.

| Name (`--ui-…`) | For |
|---|---|
| `ground`, `sheet`, `raised` | The page, a card on it, and a menu or field above that |
| `soft`, `inset`, `hover` | Grouped content, wells and quiet pills, and the pointer passing over |
| `rule`, `rule-strong` | Dividers, and the edge of a field or checkbox |
| `text`, `text-soft`, `muted` | Words, from main to detail. All three read on every paper |
| `faint` | Marks and icons only. It is too pale for words |
| `fill` / `on-fill` | The ink pill: the main action and the chosen filter |
| `confirm` / `on-confirm`, `off` / `on-off` | Finishing work, and a button that cannot be pressed yet |
| `lime`, `lime-well`, `cobalt`, `orange`, `peach` | Printed cards. Each has `on-…` words to go with it |
| `lilac`, `sky`, `butter`, `pink` | Small prints that stay the same in the dark, with ink or `on-…` words |
| `accent`, `accent-soft` | Links, the current reading, and information. Cobalt, never green |
| `ok`, `ok-soft`, `done-soft` | A result its label says was confirmed |
| `warning`, `late`, `danger`, each with `-soft` | Aging, overdue, and failed or destructive |
| `observed`, `observed-soft` | What a provider saw, which is not proof of work |
| `live`, `amber` | The small round dot for on shift, and for waiting |
| `chart-1` … `chart-8`, `series-1` … `series-8`, `level-1` … `level-5` | Lines on paper, solid colours stacked on a lime poster, and a five-step grid |
| `theme-light`, `theme-dark`, `mac-…` | The theme choice in Settings, and the Mac window buttons. Nowhere else |
| `ink`, `paper`, `white` | The three that never change with the theme, for printed cards and shadows |

- **Coloured cards.** Put `data-sheet="lime"`, `"cobalt"`, or `"tint"` (any other
  pale print) on the card. Words, rules, and buttons inside take the colours
  that read there, so nothing inside needs a colour rule of its own.
- **See-through colours and shadows.** Mix them from a name:
  `color-mix(in srgb, var(--ui-ink) 20%, transparent)`.
- **One focus ring.** A focused control is ringed in `text`, on every page.
- **Do not add a page's own names for these.** A name of its own is only for
  something a page truly has alone, such as the stock of an evidence stamp.
- **Two exceptions.** Otto's drawings keep their paint in `otto.css`,
  `studio-otto.css`, and `signal-spirit.css`. The guide window still uses its old
  names, which `paper-sheets.css` points at the shared ones.
- **A new colour** goes in `colors.css` with both values, a line here, and a
  readable pair in `colors.test.ts`. First check that no name above fits.

Do not use green or lime to mean “good” in general. They mean action, progress,
or an explicitly confirmed result whose label says what was confirmed.
Observation stays blue even when activity is present.

### Web workspace

| Token | Reference | Meaning |
|---|---|---|
| --color-ink | #182018 | headings, body text, dark primary controls |
| --color-ink-soft | #304033 | strong secondary text |
| --color-muted | #62685f | metadata, helper text |
| --color-faint | #939c90 | quiet labels and unavailable values |
| --color-canvas | #eef1eb | outer application background |
| --color-stage | #f5f6f1 | content stage |
| --color-paper | #fafaf6 | warm base surface |
| --color-raised | #ffffff | cards, fields, drawers, menus |
| --color-inset | #f0f3ed | grouped content and hover |
| --color-line | #d9ded5 | hairlines and default borders |
| --color-line-strong | #c5cec1 | selected/focused surface outline |
| --color-signal | #a8f15b | primary action and bounded progress |
| --color-signal-deep | #5e9d27 | signal icon, progress, current state |
| --color-danger | #b84035 | error, destructive, overdue attention |
| --color-danger-soft | #f9e5e1 | danger surface |
| --color-warning | #c88918 | aging work and recoverable warning |
| --color-warning-soft | #fff5dc | warning surface |
| --color-observed | #2e617d | Worktivity/provider observation |
| --color-observed-soft | #edf6fb | observation surface |

The web workspace keeps its own dark scope
([web workspace material](areas/web-workspace.md#routes-and-material)).
`--color-faint` (2.7:1 on paper) must not carry text in light, and
`--color-warning` (3.0:1 on white) is for icons, borders, and fills.

### Every surface follows the theme

A light-only panel never appears in the dark theme. Controls that render before
a lazily loaded workspace chunk carry their colours in the always-loaded sheet,
so the first frame is styled before the admin bundle arrives.

## Geometry and elevation

| Role | Value |
|---|---:|
| Compact control radius | 8px |
| Button/input radius | 10px |
| Internal notice radius | 12px |
| Standard card radius | 16px |
| Primary hero radius | 18px |
| Chip/pill radius | 999px |
| Compact control height | 34–36px |
| Standard input height | 42px |
| Row minimum height | 64px |
| Standard card shadow | 0 1px 2px rgba(20,30,18,.035), 0 10px 28px rgba(20,30,18,.045) |
| Raised shadow | 0 16px 48px rgba(20,30,18,.08) |
| Floating shadow | 0 18px 64px rgba(18,27,17,.16) |
| Product easing | cubic-bezier(.2,.8,.2,1), as `--motion-ease-out` ([motion tokens](patterns/motion.md#tokens)) |

Use 1px borders for structure. A 2px edge may communicate a keyboard focus
state or danger state, but never use it as a decorative selection rail.

## Typography

Use the existing self-hosted/local font strategy:
Manrope, Inter, Segoe UI Variable Text, Segoe UI, sans-serif.

Employee Tasks uses the companion's nine sizes and four weights in
[Shared look](patterns/shared-look.md#type). This table still covers every
surface that has not moved to them.

| Role | Size | Weight | Notes |
|---|---:|---:|---|
| Display outcome | 32–52px | 700–780 | one per hero, tight leading |
| Page title | 24–34px | 700–760 | short and specific |
| Surface title | 16–20px | 650–720 | one per panel |
| Task title | 12–14px | 650–730 | single-line in dense rows |
| Body | 13–15px | 400–560 | comfortable line height |
| Control label | 11–12px | 650–750 | sentence case |
| Metadata | 10–11px | 450–600 | never the only state cue |
| Eyebrow | 9–10px | 750–820 | uppercase, sparse |

Use tabular numerals for elapsed time, counts, due dates, and values that
change in place. Use negative tracking only for display/page statements.

The two chat surfaces (the in-app sheet and the floating companion) map onto
these roles with one five-step scale — 10 eyebrow, 11 metadata, 12 control,
13 body and card strong, 14 turn and pane title — and introduce no fractional
sizes; 800 weight belongs to the 10px eyebrow alone. The active chat tab is a
quiet inset surface ([navigation states](areas/desktop-shell.md#navigation-states)); ink fills are reserved for the real decisions.
