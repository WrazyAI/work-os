# Daylight on every public page, 2026-12-23

Full-page captures at 1440×900 and 390×844 with reduced motion, taken from a
local preview using a saved copy of the published release listing.

| Page | Desktop | Mobile |
|---|---|---|
| Downloads | [view](downloads-desktop.webp) | [view](downloads-mobile.webp) |
| Install on Windows | [view](install-windows-desktop.webp) | [view](install-windows-mobile.webp) |
| Install on macOS | [view](install-macos-desktop.webp) | [view](install-macos-mobile.webp) |
| Release notes | [view](release-notes-desktop.webp) | [view](release-notes-mobile.webp) |
| Tutorials | [view](tutorials-desktop.webp) | [view](tutorials-mobile.webp) |
| A lesson | [view](lesson-desktop.webp) | [view](lesson-mobile.webp) |
| Not found | [view](not-found-desktop.webp) | [view](not-found-mobile.webp) |

Repeatable checks, each against a running server through `WORK_OS_SITE_URL`:

- `test/work-os-download-flow.browser.mjs`: platform detection and switching,
  real installer bytes against published checksums, the in-browser file check,
  warning-first guides, 320 to 1440px.
- `test/work-os-tutorials.browser.mjs`: search and filters, playback, parts,
  Lights down, next lesson, 404 and no-JavaScript pages.
- `test/work-os-control-palette.browser.mjs`: one palette, header and type
  across all public pages, visible focus, red warnings.
