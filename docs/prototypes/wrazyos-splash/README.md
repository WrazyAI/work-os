# WrazyOS — Splash Lab

Four interactive, full-screen splash prototypes for WrazyOS, each ending in a different transition into a working mock of the main app.

**Subject:** WrazyOS, the WrazyAI workspace for plans, people, and AI.
**Audience:** an employee or workspace owner launching the web app.
**Single job:** turn the wait for the workspace into a short, memorable brand moment, then hand off cleanly into the real app.

This is a standalone prototype, not production wiring. No network requests are made; fonts and the app mock are local.

## Open it

Serve the folder:

```bash
python3 -m http.server 4173 --directory docs/prototypes/wrazyos-splash
# http://127.0.0.1:4173/
```

`index.html` also opens directly from disk. The floating glass bar at the bottom is the prototype harness, not product UI.

## Controls

| Action | Input |
|---|---|
| Switch concepts | Click the tabs, or press `1`–`4` |
| Replay the current splash and transition | **Replay** button, or press `R` |
| Jump straight to the app mock | **Skip** button, `S`, or `Esc` |
| Hide / show the prototype harness | Press `H` |
| Liquid W | Move the pointer across the screen to bend the light |
| Day Deck | Drag anywhere on the cards (mouse, touch, or trackpad wheel) with inertia; the transition waits while you explore |
| Clean capture | `?scene=1..4&clean=1` hides the harness and custom cursor |

The splash sequences settle automatically into the shared WrazyOS app mock. The mock is a real DOM surface (sidebar, plan, pulse, focus, AI fleet), not an image.

## The four directions

### 01 · Overture
**Inspiration:** Details.so editorial clarity + Osmo Supply kinetic scale + MaxiBestOf poster density.
An oversized WrazyOS wordmark assembles letter by letter over a blueprint grid and an expanding iris; alternating black, teal, and outline marquee ribbons slice across the page; a giant W tile anchors the composition. Pointer movement shifts the layers with parallax. A counter and two truthful boot lines tick underneath. The handoff opens the app from the W tile as a circular iris reveal.

**Signature:** a typographic wall built from real WrazyOS brand assets, not a generic spinner.

### 02 · Liquid W
**Inspiration:** Annnimate / Osmo shader work + Smooothy's dark canvas and tiny cursor.
A live WebGL fragment shader renders a liquid-chrome W with teal/lime refraction, flowing caustics, mouse-tracked light, and ripples. The W has no image texture; its distance field is computed in the shader, so it scales to any viewport and fallback. The handoff dissolves the canvas from the center through an organic, glowing liquid edge that exposes the app beneath.

**Signature:** the WrazyOS mark as a living chrome object you can move light across.

### 03 · Day Deck
**Inspiration:** Smooothy's inertia slider + Osmo Supply's tilted floating cards + MaxiBestOf's catalogue labelling.
Five oversized, saturated workday cards (Today, Focus, Recaps, Tasks, Insights) hang in 3D space over kinetic type. They glide in, drift, and respond to drag/wheel with smooth lerped inertia and live caption updates. When you stop exploring, the center card expands with its rounded radius into the full app window.

**Signature:** the workday itself as a physical deck you can throw around; the transition literally opens the card into the app.

### 04 · Boot Ritual
**Inspiration:** Annnimate's production motion systems + Details.so/Vercel-style terminal preloaders + editorial split posters.
A hard diagonal splits graphite diagnostics from warm paper. Mono boot lines type in on the left; on the right a huge outlined W draws itself behind cycling display words (PLAN → DO THE WORK → CLOSE THE LOOP → MOVE FORWARD) while a lime marquee cuts across the seam. The handoff sweeps left-to-right behind a glowing scan beam.

**Signature:** a machine waking up in public, with real boot-stage copy instead of fake progress.

## Design notes

- **Palette:** WrazyOS graphite `#1b1c1f`, cool paper `#fbfcfd` / `#f1efe7`, Wrazy teal `#4fd1a8` / deep `#1f8a70`, Work OS signal lime `#b8ff5a`, and supporting violet/orange only inside the Day Deck illustrations.
- **Type:** Space Grotesk for display, Inter for UI, JetBrains Mono for boot telemetry and labels. All are self-hosted in `assets/` (Inter under SIL OFL; Space Grotesk and JetBrains Mono copied from the existing WrazyOS app fonts).
- **Motion:** every sequence is timed to finish in ~4–5 seconds and lands on the app. `prefers-reduced-motion` removes loops, parallax, card inertia, and shader animation, shortens the sequences, and keeps a simple reveal.
- **Composition:** full-viewport at 1440×900 and 390×844, no horizontal overflow. Mobile cards and split layouts reflow; the harness becomes a scrollable pill bar.
- **Accessibility:** skip link, keyboard-switchable tabs/controls, visible focus rings, live-region announcements for concept changes and reveals, hidden decorative layers, and no hover-only information.

## Interaction / verification notes

Tested in headless Chromium at 1440×900 and 390×844 with no console or page errors:

- Tab clicks and number keys switch concepts; `R` replays; `S` / `Esc` reveals the app; `H` hides the harness.
- Day Deck drag changes the active card (for example `TODAY` → `RECAPS`), keeps the splash open while dragging, and reveals after 2.2s idle.
- Liquid W pointer tracking updates the shader and the reveal wipes through the app.
- All four transitions reach the full app mock, including four different handoff treatments: iris, liquid dissolve, card-to-window, and scan wipe.
- Mobile pass at 390×844 shows no horizontal overflow and no clipped display type; Day Deck cards reflow for touch.

## Files

- `index.html` — prototype shell, shared WrazyOS app mock, four splash scenes, harness
- `splash.css` — fonts, tokens, app mock, per-scene visual systems, responsive + reduced-motion rules
- `splash.js` — timelines, WebGL shader, inertial deck, transitions, custom cursor, keyboard controls
- `assets/` — self-hosted fonts and Inter license
