# Studio Otto: integration and future Rive handoff

## Unreleased

Studio Otto replaces the active Signal Spirit art with the approved ivory,
retro-computer design. Pocket was an isolated experiment, not the renderer on
PR #77's starting head (`918608dc`). Storage identity and display name stay Otto.
No agent, approval, receipt, notification timer, or attendance logic changes.

## Current renderer

`StudioOtto.tsx` is the actual SVG renderer, not a raster concept sheet. `MASCOT`
selects it for both pet and mark. It draws the approved ink cartoon: one outline,
flat ivory, one shadow tone. There are no gradients, filters, or generated ids.
The pet wrapper sets `data-motion="renderer"` so the generic wrapper animations
never double the rig's own motion.

Each arm has a shoulder and an elbow. A pose only names joint targets as custom
properties in `studio-otto.css`; transitions carry Otto between them. Do not put
`steps()` on an animation with several keyframes: it applies to each interval
and reads as jitter. The breath is the exception, stepped finely so that an idle
Otto repaints far below the display rate.

## Palette and state contract

| Semantic pose | Display | Motion / gesture |
| --- | --- | --- |
| idle / focus | White eyes and prompt | Blink; quiet life when `ambient` |
| think | Yellow eyes and dots, workpad | Hands alternate on the pad |
| alert | Yellow eyes and question | Wave during each attention window, then a hold |
| celebrate | Green smile | Three hops, once |
| recover | Coral brows and mouth | One worried scratch, then a hold |
| sleep / rest | Closed eyes | Relaxed posture; Zs or a break clock |

Moments (`mascotMoments.ts`) layer above these: `lift`, `greet`, `farewell`, and
`recap`. The rules are in `docs/design/areas/floating-companion.md`.

Color is never the only cue. `tone=late` is a clock badge on the full pet and
never recolors the face. Compact marks omit limbs, pads, shadows, and badges.
They are static unless `live`, which moves the face only.

## Preview and exports

Use the existing DEV route `?preview-mascot` (also `?preview-otto`). The lab now
shows all five lifecycle states, including failure, on light/dark backgrounds.
Use its workday, scale, reduced-motion, interruption and notification controls.
These routes remain DEV-only. Never expose fake fixture data as live product data.

After `npm ci` in `desktop/work-os-companion`, regenerate the bundled SVGs with:

```sh
node scripts/export-studio-otto.mjs
npm test
npm run build
```

At repository root, also run the existing mascot architecture guard in the
Work OS test suite. Static SVGs are generated from the component; do not redraw
an independent mark. The sandbox HTML is a separate offline review harness,
not an app route or a replacement for native Tauri validation.

## Rive contract (future, not installed)

An authored `.riv` asset can later replace `MASCOT.Pet` through an adapter for
`MascotRendererProps`. Keep the compact vector mark as the inexpensive fallback.
Suggested animation inputs: activity enum, workday tone, lookX/lookY, reducedMotion,
and discrete attention/completion triggers. Map the existing semantic pose;
do not create a second source of agent state or replay historical receipts.

Rig independently: monitor head pivot (80,110), arms at their shoulders,
face/gaze, taskpad/typing hand. Keep the floor shadow outside the moving rig.
Use one-shot attention and success motions; reduced motion must retain final
poses, glyphs and palette, not hide essential state. Gate OS and lab reduced
motion, suspend hidden canvases, and handle asset-load failure with this SVG.

## Verification boundary

The offline Chromium preview exercises the actual renderer and pet adapter,
using the locally available React 18.2 harness. It is not the production
React 19 / Vite bundle. Full project tests/builds must be verified by CI, and
native window dragging, transparency, real receipts and Windows WebView2
behavior require a native smoke test. The visual pass must not be described
as those checks passing. No merge or release is performed by this change.
