# Public site, downloads, and tutorials

**Use when:** Editing the public landing page, download flow, installation guidance, or tutorials.

**Owns:** The approved Daylight production landing treatment and public route boundaries.

**Requires:** [Shared foundations](../foundations.md) (read each once per task).

**Read next only if:**

- Changing the transition into the authenticated workspace: [Web employee workspace](web-workspace.md).
- Changing shared otto artwork: [Floating companion, Otto, and assets](floating-companion.md).

**Implementation starting points:** [marketing](../../../src/modules/work-os/marketing), [tutorial-film](../../../scripts/tutorial-film).

The public Work OS site lives at **https://work-os.wrazyhq.com**: `/` is the
Daylight landing, with `/downloads`, `/downloads/thank-you/[platform]`,
`/tutorials`, `/tutorials/[slug]` and `/opengraph-image` alongside it. The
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

The first published `/work-os` landing used the approved **Daylight** production direction, the
sibling of Trail and the Paper Trail desktop companion. It supersedes the
earlier Good Company treatment for the product landing only.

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

The downloads, installation guides and tutorials routes stay light, with
dark-purple ink and restrained lilac grounds; buttons and icon controls use pale
green `#d4e8be` with dark-green ink and text-safe green focus/selected
treatments. Red install warnings keep their semantic danger treatment. This
marketing-only palette does not recolor the workspace or companion. The
downloads and tutorial pages keep their existing video playback, chapters,
platform detection, Stable/Nightly separation and installation warnings; the
Daylight chrome does not restyle those routes. Installer bytes still come from
the same-origin `/downloads/work-os/[platform]` handlers on the public
subdomain, while install guides live at `/downloads/thank-you/[platform]`.

`/work-os` on the legacy app origin is not the public landing anymore. Its
public paths redirect to the subdomain; the signed-in workspace keeps its own
explicitly named `/work-os/workspace` dispatcher on `app.wrazyhq.com`.
Legacy `/work-os/welcome` links redirect to the canonical subdomain public
routes. The public site's workspace action enters through
`https://app.wrazyhq.com/work-os/workspace`, which keeps the authoritative
session, membership and role checks.

Public downloads offer Windows and macOS only: one detected-platform Stable
download with an adjacent alternate-platform disclosure, followed by a
visually subordinate **Developer builds (Nightly)** section for testing
pre-promotion builds. The thank-you guide leads with
a red warning triangle, explicit security heading, and visible antivirus/IT
escalation guidance before three short install steps. Unknown-publisher prompts
never imply that malware alerts are safe to bypass. Extra prompt help and checksum
commands are disclosures, not a wall of text. The public header uses the same
Work OS artwork as the companion, never a typed-letter imitation.
