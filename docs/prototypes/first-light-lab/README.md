# Work OS — First Light Lab

Four interactive, full-screen **Work OS Companion desktop app** splash prototypes, all landing in the same desktop Work OS window. This is the launch surface for the installed companion — not the web app and not a landing page.

**Subject:** Work OS desktop companion — First Light launch (“Getting your day ready.”), the encrypted local vault, the workday, Otto, and the desktop workspace.
**Audience:** an employee opening the installed Work OS Companion.
**Single job:** turn the launch wait into a short, memorable First Light moment, then hand off cleanly into the real desktop shell.

The prototypes are standalone: no network requests, no production wiring, and fonts plus art are local. The only mascot art is the production orb: `desktop/work-os-companion/src/assets/work-os-companion.png` (copied to `assets/work-os-companion.png`). No legacy CRT mascot renders are part of this lab.

## Open it

```bash
python3 -m http.server 4173 --directory docs/prototypes/first-light-lab
# http://127.0.0.1:4173/
```

`index.html` also opens directly from disk. The floating glass bar at the bottom is the prototype harness, not product UI.

## Controls

| Action | Input |
|---|---|
| Switch concepts | Click the tabs, or press `1`–`4` |
| Replay the current splash and handoff | **Replay** button, or press `R` |
| Jump straight to the desktop app | **Skip** button, `S`, or `Esc` |
| Hide / show the prototype harness | Press `H` |
| Liquid Orbit | Move the pointer to bend the light; click to send a ripple through the liquid |
| Day Deck | Drag the cards (mouse, touch, trackpad wheel), or focus the stage and use `←` / `→`; inertia and snap continue while you explore |
| Clean capture | `?scene=1..4&clean=1` hides the harness and custom cursor |

The splash sequences settle automatically into the shared **Work OS Companion desktop window**. It is a real DOM surface: Windows-style Work OS menu bar, sidebar destinations, My Day dashboard, This week chart, Ask Otto card, and the floating production orb.

## The desktop destination is interactive

Once a splash reveals the app:

- **Sidebar** — My Day, Tasks, EOD Review, Insights, and Settings switch the workspace view and the window title.
- **Tasks** — checking a task updates the workday counts, sidebar badge, queue progress, and the Up next panel.
- **Ask Otto / Latest recap / orb peek** — opens the floating orb’s **Next steps** bubble for the approved 2:17 recap. Accept or Skip each step; the footer reports applied and skipped changes. `Esc` closes the bubble.
- **Orb** — click the floating production orb to toggle the next-steps bubble.

The destination is a prototype fixture, not live data.

## The four directions

### 01 · First Light
**Inspiration:** Details.so editorial precision + Osmo Supply kinetic typography + MaxiBestOf poster density.
A dark First Light stage with blueprint grid, slow orbital rings, and a lime-marquee pair crossing the frame. The production orb floats over an oversized `FIRST` / `LIGHT` editorial lockup while the real First Light bench pulse sweeps underneath. The status line switches from **“Opening this device’s saved session”** to **“Reading your schedule and workday”** and the handoff opens the desktop window through an iris blooming from the orb itself.

**Signature:** the real First Light launch wait turned into a poster you can move through.

### 02 · Liquid Orbit
**Inspiration:** Annnimate production motion + Smooothy’s dark canvas and tiny cursor + Osmo shader play.
A live WebGL fragment shader rebuilds the production orb as a liquid-chrome object: dark ceramic shell, cream face plate, lime eye, a tilted chrome hoop, a chrome orbit ring, and liquid caustic veins in the surrounding dark. Pointer movement bends the light and liquid; clicking sends a ripple through the field. The handoff dissolves an organic, glowing liquid hole from the center to expose the desktop app underneath. If WebGL is unavailable, it falls back to the production orb PNG and a circular reveal.

**Signature:** the production orb as a living chrome object you can influence, not an image swap.

### 03 · Day Deck
**Inspiration:** Smooothy’s inertial slider + Osmo Supply’s tilted floating cards + MaxiBestOf catalogue labelling.
Five oversized workday cards — **My Day, Up Next, Recap, EOD, Ask Otto** — hang in 3D space over kinetic `YOUR DAY, / IN MOTION` typography. They drift, respond to drag / wheel / arrow keys with smooth lerped inertia, snap back to centre, and update the live catalogue caption (`0001 MY DAY` …). When you stop exploring, the centred card expands through its own rounded bounds into the full desktop window.

**Signature:** your workday as a physical deck you can throw around; the card literally becomes the app window.

### 04 · Boot Ritual
**Inspiration:** Details.so / Vercel-style terminal preloaders + Annnimate motion systems + editorial split posters.
A hard diagonal splits a graphite boot terminal from a warm paper specimen sheet with a glowing lime seam. Real desktop boot lines type in on the left (`open encrypted local vault`, `restore this device’s saved session`, `read schedule + workday`, `gather recap + next steps`, `wake otto at the bench`, `hand off to your desktop workspace`). On the right, the production orb sits inside a rotating seal ring above a huge “Getting your day ready.” lockup that cycles `WAKE → READ → PLAN → BEGIN`. A lime marquee slices across the seam, and the handoff sweeps left-to-right behind a glowing scan beam.

**Signature:** the desktop companion’s honest launch sequence, staged like a machine waking into a printed specimen.

## Design notes

- **Palette:** Work OS production material — ink `#171914`, night `#11140e`, paper `#f5f4ed`, canvas `#e9e8e1`, line `#d9d9cf`, muted `#696c64`, signal lime `#b8ff5a`, deep signal `#5e9d27`. No web-app teal/violet brand palette.
- **Type:** Space Grotesk for display, Inter for UI, JetBrains Mono for boot telemetry and catalogue labels. All self-hosted in `assets/` (Inter under SIL OFL; the other fonts are local copies).
- **Assets:** `assets/work-os-companion.png` is the production orb render, copied from the desktop companion source tree. `assets/work-os-mark.svg` is the Work OS mark. No CRT robot art is used.
- **Desktop chrome:** the destination mirrors the desktop companion’s custom menu bar (`Work OS`, page label, shift status, window controls), sidebar destinations, and the Between/Wednesday workday surface, scaled to fit 1440×900 without hiding the app content.
- **Motion:** every sequence is timed to finish in roughly 4–5 seconds and land on the desktop app. Reduced motion shortens the sequences, removes loops, parallax, deck inertia, and shader animation, and keeps a simple reveal.
- **Responsive:** full-viewport at 1440×900 and 390×844 with no horizontal overflow. Mobile reflows the deck cards, stacks the Boot Ritual split, and turns the harness into a compact two-row control.
- **Accessibility:** skip link, switchable tabs (click, `1`–`4`, or tab-list arrow keys), visible focus rings, live-region announcements for concept changes and app actions, hidden decorative layers, inert app while a splash is up, and keyboard-operable deck, navigation, tasks, and next-step decisions.

## Interaction / verification notes

Verified in headless Chromium at 1440×900 and 390×844 with zero page or application console errors (headless SwiftShader only emits its own GPU readback warnings):

- Tabs, `1`–`4`, `R` replay, `S`/`Esc` skip, and `H` hide/show all work; the app is `inert` and `aria-hidden` during a splash and interactive after reveal.
- Day Deck drag moves `MY DAY` → `UP NEXT`; `←`/`→` move to `RECAP`; inertia settles and the idle handoff reveals the desktop window through the card bounds.
- Liquid Orbit compiles and renders its WebGL shader (`no-webgl` is false); pointer movement and click ripples update uniforms; the liquid reveal reaches the desktop window.
- All four handoffs reach the full desktop destination: orb iris, liquid dissolve, card-to-window morph, and scan-wipe beam.
- The orb next-steps bubble opens from the orb, the peek, Ask Otto, or the Latest recap panel; Accept/Skip update the footer to `1 change applied · 1 skipped`; `Esc` closes and restores focus to the orb.
- Task checkboxes update Completed/Open counts, the sidebar badge, queue progress, and Up next; all five sidebar views switch the dashboard and window title.
- Mobile at 390×844 has no horizontal overflow in any splash or app view; cards fit their content and Boot Ritual's paper header no longer overlaps the seal.
- `prefers-reduced-motion: reduce` completes the sequences quickly with static shader frame and simple reveals.
- Direct `file://` opening works.

## Files

- `index.html` — desktop app destination, four splash scenes, prototype harness
- `splash.css` — fonts, tokens, desktop shell, four scene visual systems, responsive + reduced-motion rules
- `splash.js` — timelines, WebGL shader, inertial deck, transitions, orb/task/nav interactions, cursor, keyboard controls
- `assets/` — production orb PNG, Work OS mark, self-hosted fonts and Inter license
