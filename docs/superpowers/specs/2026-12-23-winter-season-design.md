# Winter season: snow and Otto's winter outfit

**Status:** approved 2026-12-23 ("Build it").

**Ledger:** `75fb5536-59e6-465f-bb5a-842951f28e45`

## Goal

From December 15 through January 7 (both included, every year, by the device's
own date) the companion's employee pages feel cozy: a little snow falls, settles
on panels, builds up, and brushes off under the pointer. Otto wears a beanie and
a scarf. It must never get in the way of work.

## Snow

- **Falling:** a few dozen small flakes in one canvas that ignores the pointer.
  Flakes land on panels instead of crossing them. The drawing stops when the
  window is hidden, loses focus, a dialog is open, or nobody has used the app for
  90 seconds. Snow comes in flurries with real pauses between them.
- **Settling:** each main panel gets its own small drift on its top edge. A drift
  grows upward to at most 8px over about 20 minutes, follows rounded corners, and
  never covers text. Rows, fields, menus and dialogs collect nothing. Settings has
  no panels, so its snow lies on the header line.
- **Brushing:** the pointer clears the part it passes over with a small puff. The
  bare spot fills in again at the normal rate.
- **Memory:** a page keeps its drifts while the app is open, and catches up for
  the time it was not shown. Nothing is saved to disk or sent anywhere.
- **Light theme:** drifts and flakes carry a blue-grey edge so they read on ivory.
- **Off button:** one snowflake in the page header, shown only in season. The
  choice stays on this device and does not change Otto.
- **Reduced motion:** settled snow only. No flakes, no puff.

## Otto

Cranberry knitted beanie and scarf in his ink style, in every pose and in both
crops, wherever `MascotPet` or `MascotMark` draws him. Administration Otto wears
them over his blazer and glasses (added after the operator tested Nightly 0.5.77).
Bundled still art never changes.

## Structure

| Unit | Owns |
|---|---|
| `winter/season.ts` | Season dates, the live in-season flag, the on/off choice |
| `winter/snowDrift.ts` | One drift's heights: grow, land, brush, resize. No DOM |
| `winter/snowEngine.ts` | Finding panels, placing and painting drifts, flakes, the pointer |
| `winter/WinterSnow.tsx` | The React mount and the header button |
| `StudioOtto.tsx` | Draws the outfit when `winter` is passed; stays pure |

A drift is placed in a layer inside the page, so it scrolls with its panel. When a
panel sits in a sticky or fixed box the drift is placed in that box instead.

## Checks

Dates at both ends and across New Year, drift behaviour, the button and its memory,
reduced motion, every pose and crop with the outfit, no outfit for Administration,
rendered employee pages in both themes at desktop and narrow widths, and measured
idle cost with snow on against snow off.

## Not now

Administration pages, the web workspace, sounds, other seasons.
