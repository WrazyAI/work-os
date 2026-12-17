# Tasks & Recaps — clickable prototype

A standalone, high-fidelity prototype for the proposed Work OS administration changes:

- The admin **Tasks** destination is renamed **Tasks & Recaps**.
- The page has a quiet Tasks / Recaps view switch. Existing task search, filters, sorting, completion, Add task, and task detail are included as working prototype behavior.
- **Recaps** gets a dedicated ledger grouped by day and a docked **recap folio** for detail. The folio groups summary, screenshots, GitHub activity, GoHighLevel activity, linked work, and provenance into collapsible sections.
- Both **floating Otto** and **in-app Otto** show a **Recaps** tab where every recap card has **View in App** beside **View recap** and **Listen**. It carries an external-link icon and lands on that exact recap with its folio open.
- Deep links work: `?view=recaps&recap=<id>` opens the workspace with that recap selected. `?surface=floating` and `?surface=in-app` open the Otto surfaces directly.

This is a prototype, not production wiring. All data is local fixture data (`data.js`), Listen is simulated with a progress strip, and no network requests are made.

## Open it

Either open `index.html` directly, or serve the folder so links and the clipboard helper behave normally:

```bash
python3 -m http.server 4173 --directory docs/prototypes/tasks-recaps
# http://127.0.0.1:4173/
```

The slim dark bar at the top is the prototype harness, not product UI. Use it to jump between **Workspace**, **Floating Otto**, and **In-app Otto**, or to **Reset** the demo.

## What to try

1. On the initial **Recaps** view, collapse and expand sections in the right-hand folio. Open a screenshot for the larger preview (`←` / `→` and `Esc` work). Try **Listen**, **Copy link**, previous/next recap, search, status, person, and date filters.
2. Switch to **Tasks**. Complete a task (then Undo from the receipt), add a task, sort a column, open a task row, and filter by person or project.
3. Open **Floating Otto** or **In-app Otto** from the top bar. In **Recaps**, try **Listen** and **View recap** (both existing actions), then press **View in App** on an approved or awaiting-review recap.
4. In **View in App**, watch the workspace open on **Recaps** with the matching row selected and its folio open on the right. `?view=recaps&recap=<id>` is written to the URL.

## Design direction

The prototype keeps Work OS's existing material system rather than inventing a parallel one.

- **Subject and job:** an administrator scanning the team's work record, then reading one evidence-bounded recap without losing their place in the list.
- **Palette:** ivory canvas `#eef1eb`, paper `#fafaf6`, raised white `#ffffff`, near-black green ink `#182018`, rare signal lime `#a8f15b` / deep `#4c801d`, observed blue `#2e617d`, amber `#7c5207` for warnings and payroll auto-approval.
- **Type:** self-hosted Inter Variable (copied from `public/fonts/`). Tight display tracking for the page title and folio headline; quiet tabular numerals for times, counts, and dates.
- **Layout:** a stable rail and masthead, a two-view record switch, a chronological ledger with a narrow time gutter and evidence glyph tallies, and a raised white folio beside it. The folio docks on wide screens and becomes a slide-over below 1180 px.
- **Signature:** the **recap folio** — an evidence reader that stays beside the ledger, with prev/next navigation, a Listen strip, collapsible evidence groups, and per-section counts. The ledger stays visible as context; the folio never becomes a generic stacked-card drawer.
- **Motion:** only state change is animated (compact control hovers, 220 ms collapsible sections, drawer/overlay entry, receipt toast). Everything respects `prefers-reduced-motion`; there are no ambient loops.

## Decisions and assumptions to review

- **All review states are visible.** The Recaps ledger shows confirmed, corrected, auto-approved for payroll, and awaiting-review recaps. The Otto Recaps tab in this prototype also surfaces awaiting-review recaps so **View in App** can be evaluated on both approved and unapproved work. If Admin Otto should stay reviewed-only, the button can stay on every reviewed card and the waiting queue can live only in Tasks & Recaps.
- **Status vocabulary follows the product's existing labels:** “Confirmed by employee”, “Corrected by employee”, “Auto-approved for payroll”, and “AI-inferred, not reviewed”. Auto-approval is styled and explained separately from employee confirmation.
- **`View in App` keeps the requested capitalization and external-link icon.** It is the strongest action in each Otto card footer so the jump back to the record is obvious, while View recap and Listen remain available.
- **In-app and floating reuse the same recap card.** The only layout differences between them are the surrounding stage and modal scrim, matching the real Admin Otto surfaces.
- **Recap detail is read-only.** No confirm/amend/admin-decision controls are added to the admin folio. Locked sections keep focus out until expanded.
- **Tasks copy and behavior are preserved.** Completing, reopening, adding, searching, sorting, and filtering are local simulations of the existing record behavior. A new task lands in `TASKS`; completion receipts include Undo.

## Open questions

1. Should the Admin Otto Recaps tab show awaiting-review recaps, or remain reviewed-only?
2. Should the folio default open on screenshots/GitHub (as it does here), or start with only the summary expanded?
3. In production, should the Recaps view be a query state on `/work-os/admin/tasks` (`?view=recaps&recap=<id>`) as prototyped, or its own route?
4. Is the accompanying data-availability change acceptable: the folio reads recap intervals plus linked task/provider context, not just the reviewed-recap payload?

## Files

- `index.html` — prototype shell
- `prototype.css` — design tokens, layouts, responsive rules, motion, reduced-motion handling
- `prototype.js` — state, rendering, interactions, URL sync, focus handling
- `data.js` — local recap, task, and people fixtures
- `assets/` — Work OS mark, Otto mark, Inter Variable font and license

## Verification notes

Checked in headless Chromium at 1440×1000, 1024×768, 768×900, and 390×844 with 129 passing checks, no console errors, and no horizontal overflow. Coverage included view switching, section collapse / Expand all / Collapse all, screenshot lightbox (arrows, Escape, focus return), Listen strip, copy link, filters/search/empty state, task sorting/completion/Undo/Add task/detail, keyboard tab switching, deep links and browser Back/Forward, both Otto surfaces, View recap, Listen, View in App from approved and awaiting-review cards, reduced motion, and direct `file://` opening.
