# Public site, downloads, and tutorials

**Use when:** Editing the public landing page, download flow, installation guidance, or tutorials.

**Owns:** The approved Daylight treatment for every public page, and public route boundaries.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing the transition into the authenticated workspace: [Web employee workspace](web-workspace.md).
- Changing shared otto artwork: [Floating companion, Otto, and assets](floating-companion.md).

**Implementation starting points:** [marketing](../../../src/modules/work-os/marketing), [tutorial-film](../../../scripts/tutorial-film).

The public Work OS site lives at **https://work-os.wrazyhq.com**: `/` is the
Daylight landing, with `/downloads`, `/downloads/thank-you/[platform]`,
`/downloads/release-notes`, `/tutorials`, `/tutorials/[slug]` and `/opengraph-image` alongside it. The
Next route group keeps its internal `/work-os/(site)` files and `src/proxy.ts`
rewrites clean public-host paths to them; route-group hashing is avoided for
the Open Graph image by serving it from `src/app/work-os/opengraph-image.tsx`
at the stable public URL.

The authenticated workspace, login, APIs and adjacent employee/admin routes
stay on **https://app.wrazyhq.com** (`app.wrazyos.com` is retained as an app
host alias). Session cookies remain app-origin-scoped; the public site's
workspace links point to `https://app.wrazyhq.com/work-os/workspace`, and
privacy, terms and Wrazy HQ links stay on the app origin. Legacy public
`app.wrazyhq.com/work-os`, `/work-os/downloads*`, `/work-os/tutorials*`,
`/work-os/welcome*` and `/work-os/opengraph-image` links permanently redirect
(308) to their clean subdomain equivalents. No workspace or adjacent account
path is rewritten as public; public-host attempts at those paths redirect to
the app origin.

The whole public site uses the approved **Daylight** production direction, the
sibling of Trail and the Paper Trail desktop companion. It began on the
landing, which stays the visual source of truth for the other pages.

- **Material and palette:** warm cream stationery (`#f3f1e9`), near-black ink
  (`#191b16`), lime tickets (`#d2fc64`), cobalt focus cards and print stages
  (`#344fe4`), warm orange check-in paper and frames (`#ff643a`), and a deep
  indigo dusk close (`#191734` / `#111026`). Printed rules, crop marks,
  airmail stripes, barcode ticks and registration details are restrained and
  carry real structure.
- **Typography:** self-hosted Inter variable for display, body and controls,
  self-hosted Instrument Serif italic for expressive accents such as *Otto.*
  and the letter greeting, and a local monospace stack for small annotations.
  Display type is oversized and tightly tracked; italic serif accents are
  reserved for personality and document moments.
- **Narrative:** seven chapters follow the workday: a living hero scene
  (`A day with Otto.`), an interactive planning desk, a check-in recap review,
  an editable sample EOD letter, a real Paper Trail product tour, the tutorial
  film library, and a dusk landscape download close. The same landscape and
  configured Otto recur from opening to closing.
- **Truth and approval boundaries:** sample tasks, recaps and report drafts are
  local to the page and visibly labelled. Otto suggests, drafts and recaps; the
  employee confirms, amends and submits. No sample action sends data to a
  workspace, and no report is auto-submitted.
- **Hero:** Morning, Afternoon and Evening controls plus an accessible range
  scrubber share one state across the illustrated print, sun/moon, palette,
  clouds, birds and caption. At 1366×768 the headline, actions, illustration
  and time controls fit before scrolling. Pointer parallax is fine-pointer only,
  suspended offscreen/in hidden tabs and disabled under reduced motion or Pause.
- **Otto:** the site renders the configured `studio-otto.svg` rig, never a
  substitute mascot. Site-only acting adds blink, pointer gaze, subtle idle and
  mood weight, click greeting/celebration with the canonical success face, and
  a small reaction when a sample task completes. The static configured image
  remains when the rig cannot load.
- **Motion:** GSAP (owned context, dynamic import) supplies one coordinated
  entrance, intersection-driven reveals and restrained scroll-linked accents,
  never a scroll hijack or loading gate. Static content stays visible if JS
  fails. Reduced motion and the header Pause control remove nonessential
  motion; the canonical success face still works statically. Offscreen and
  hidden-tab Otto/ambient work is suspended.
- **Product and tutorials:** the tour uses local Paper Trail captures with
  demonstration data, chapter buttons, keyboard arrows, live descriptions and
  a native-dialog enlargement view. The tutorial section embeds the real
  library films with native controls, `preload="none"`, captions, chapter
  seeking and links to each lesson and `/tutorials`; nothing autoplays.
- **Accessibility and responsiveness:** semantic sections and controls, one
  `h1`, live captions/status, visible focus, 40px touch targets, native dialog
  focus restoration, single-column mobile composition down to 320px, and no
  horizontal overflow. All sample controls work by keyboard and touch.
- **Responsive behavior:** the hero keeps its illustration and controls
  discoverable on short laptops; check-in, letter and tour stack cleanly on
  mobile; the film index remains scrollable without trapping page scroll.

## The other public pages

Every page renders inside `SitePage`: the landing's paper, header, footer, dusk
landscape and motion control. Each layout is designed for its own job; none
repeats the landing's chapters. The sun arc (`SunArc`) is the shared device. It
always measures something real: install progress, film time, or the part of the
day a lesson belongs to. Shared type and spacing live in
`site-page.module.css`. There is one chrome and no `tone` prop.

- **Downloads:** the Stable build is a lime ticket made out to the visitor's
  detected computer, with a pressed-button switch for the other platform and
  one download action on the stub. Version, date and size come from the same
  approved release listing as the download route (`work-os-release-catalog.ts`,
  refreshed every five minutes). They only decorate: if the listing is
  unreachable the page still renders with its download button, but the download
  itself needs that listing unless the installer is already cached.
  Phones offer to send the link to a computer. **Developer builds (Nightly)**
  sits in the night section after a full comparison table, never beside the
  main ticket. When no Mac Nightly exists the page says that button gives the
  current Stable build. The deployed host
  renders these pages per request, so a page never waits more than about half a
  second for the listing; a slow lookup finishes in the background.
- **Otto:** always the companion's exported artwork through `DaylightOtto`, never
  redrawn here. Each page gives him a `greeting` that fits it, and sets
  `--bubble-x` and `--bubble-y` so his speech never covers his face.
- **Operating system logos:** `PlatformMark` puts the Windows or Apple logo
  beside the name wherever a visitor chooses or confirms a platform: switch,
  guides, table, Nightly, release notes and footer. `LinuxMark` appears only
  with the note Linux visitors see that there is no Linux build. Logos take the
  text colour, are decorative, and never replace the name.
- **Install guides:** the red **Read this before installing** region leads, in
  view without scrolling at every width. Next comes the file check, which
  compares the chosen installer with the published SHA-256 in the browser and
  uploads nothing; a check that cannot finish says the file is still
  unverified. Three steps follow. The practice prompt is a labelled drawing in
  the site's print style, not a copy of a system dialog. Unknown-publisher help
  never implies that a malware alert is safe to bypass.
- **Release notes:** the "What's new" text already published with each release,
  Stable first, with every build on request.
- **Tutorials:** lessons are grouped by when in the day you need them
  (`lessons.ts`), with a filter and a search that reads the written steps.
  Covers are real film frames set in a landscape at that time of day; posters
  are printed from the same scene by `scripts/tutorial-film/lesson-stills.mjs`.
  Previous and next follow the same order as the library.
- **Lesson player:** native controls, `preload="none"`, captions, and the
  film's own parts beside it. Nothing starts playback except the visitor, and
  **Up next** waits to be chosen. **Lights down** hides everything else without
  remounting the film; Escape brings the page back and restores focus.
- **Films:** every film opens and closes on the landscape for its time of day,
  with Otto on the hill. In between, the real app fills the frame. One caption
  card carries the step, its number and a small sun that travels its arc as the
  film goes on. `scripts/tutorial-film/film-look.mjs` owns this look and reads
  the same scene as the lesson covers. The label "Actual desktop app with
  demonstration data" stays on screen whenever the app does.
- **When the app moves on:** films are not re-shot for each release. Written
  steps always describe the current app, and **If your app looks different**
  lists where a version people still use differs from the film. Update both in
  `tutorials.ts` and `lessons.ts` when a release renames something a lesson
  mentions.
- **Not found:** unknown public addresses return a real 404 on the site's own
  page. Missing files, framework paths and non-GET requests keep a plain reply.

Installer bytes still come from the same-origin `/downloads/work-os/[platform]`
handlers. Stable/Nightly separation, platform detection and the guided-download
handoff are behaviour, not styling, and must survive any restyle.

`/work-os` on the legacy app origin is not the public landing anymore. Its
public paths redirect to the subdomain; the signed-in workspace keeps its own
explicitly named `/work-os/workspace` dispatcher on `app.wrazyhq.com`.
Legacy `/work-os/welcome` links redirect to the canonical subdomain public
routes. The public site's workspace action enters through
`https://app.wrazyhq.com/work-os/workspace`, which keeps the authoritative
session, membership and role checks.

Public downloads offer Windows and macOS only. The public header uses the same
Work OS artwork as the companion, never a typed-letter imitation.
