import "./insight-press.css";

/** Dev-only entry point for the Press Insights production preview. Every link
 * opens the real production PersonalInsights component with a deterministic
 * fixture state, so no query parameters need to be constructed by hand. */
const base = "?preview-insights";

type Link = { label: string; href: string; detail?: string };
type Group = { title: string; description: string; links: Link[] };

const groups: Group[] = [
  {
    title: "Primary experience",
    description: "The Press ticket, selected-day plan seal, supporting navigation and supporting record.",
    links: [
      { label: "7 days · Tasks completed", href: `${base}`, detail: "Default Press overview, light theme" },
      { label: "7 days · Session time", href: `${base}&metric=session`, detail: "Recorded session time by day" },
      { label: "7 days · Check-ins", href: `${base}&metric=checkins`, detail: "Substantive check-ins by day" },
      { label: "Today · single day", href: `${base}&range=day`, detail: "No trend chart; single-day composition" },
      { label: "30 days", href: `${base}&range=30d`, detail: "Dense 30-day ticket with intelligent date labels" },
      { label: "30 days · Session time", href: `${base}&range=30d&metric=session`, detail: "Long duration total and dense bars" },
      { label: "Dark theme · 7 days", href: `${base}&theme=dark`, detail: "Soft ash material with the lime ticket" },
      { label: "Dark theme · 30 days", href: `${base}&range=30d&theme=dark`, detail: "Dark dense chart" },
      { label: "Medium text size", href: `${base}&text=medium`, detail: "115% application text scale" },
      { label: "Long labels & large durations", href: `${base}&long=1`, detail: "Overflow-safe goals, task names, app names and durations" },
    ],
  },
  {
    title: "Daily plan progress",
    description: "The plan seal follows the selected day. Each link opens that date with the same period total.",
    links: [
      { label: "Full plan · 3 of 3 · 100%", href: `${base}&date=2026-12-15` },
      { label: "Partial plan · 1 of 3 · 1 outside plan", href: `${base}&date=2026-12-16` },
      { label: "Zero numerator · 0 of 4 · 0%", href: `${base}&date=2026-12-17`, detail: "Also carries the session correction state" },
      { label: "No plan recorded · not 0%", href: `${base}&date=2026-12-18` },
      { label: "Draft plan with no planned tasks", href: `${base}&date=2026-12-19`, detail: "Seal shows — and completed work outside the plan" },
      { label: "Closed plan · 2 of 2 · 100%", href: `${base}&date=2026-12-20` },
    ],
  },
  {
    title: "Dialogs & records",
    description: "Fixed headers, inset symmetrical scrollbars, focus trap and Escape restoration.",
    links: [
      { label: "Day record · corrected session", href: `${base}&dialog=day&date=2026-12-17`, detail: "Correction action and linked records" },
      { label: "Day record · planned and unplanned work", href: `${base}&dialog=day&date=2026-12-16` },
      { label: "Day record · missing plan", href: `${base}&dialog=day&date=2026-12-18` },
      { label: "Daily breakdown", href: `${base}&dialog=daily`, detail: "Newest first; exact date mapping" },
      { label: "Daily breakdown · 30 days", href: `${base}&range=30d&dialog=daily`, detail: "Long inset scroll region" },
      { label: "Compare periods", href: `${base}&dialog=compare`, detail: "Paired bars, raw totals, ratios and missing states" },
      { label: "Compare periods · 30 days", href: `${base}&range=30d&dialog=compare` },
      { label: "App time", href: `${base}&dialog=appTime`, detail: "Worktivity totals, app rows, daily detail disclosure" },
      { label: "App time · dark", href: `${base}&dialog=appTime&theme=dark` },
      { label: "Day record · mobile reference", href: `${base}&dialog=day&date=2026-12-17&theme=dark`, detail: "Resize the window or use device emulation" },
    ],
  },
  {
    title: "Supporting analytics & generated reading",
    description: "Progressive disclosure keeps the full record without turning the overview into a wall of numbers.",
    links: [
      { label: "Supporting record · all disclosures open", href: `${base}&folds=all`, detail: "Plan reliability, work rhythm, record mix, closing attention, evidence & sources" },
      { label: "Supporting record · dark", href: `${base}&folds=all&theme=dark` },
      { label: "AI synthesis · validated prose", href: `${base}&synthesis=prose`, detail: "Press Synthesize with AI" },
      { label: "AI synthesis · evidence fallback", href: `${base}&synthesis=evidence` },
      { label: "AI synthesis · unavailable", href: `${base}&synthesis=failed` },
    ],
  },
  {
    title: "Exceptional states",
    description: "Empty, loading, error and stale states keep the Press material and honest language.",
    links: [
      { label: "Empty period", href: `${base}&state=empty` },
      { label: "Loading skeleton", href: `${base}&state=loading` },
      { label: "Unavailable with retry", href: `${base}&state=error` },
      { label: "Stale retained data", href: `${base}&state=stale` },
      { label: "Missing previous period", href: `${base}&comparison=missing`, detail: "No drop against zero; honest no-earlier-period copy" },
      { label: "Zero previous period", href: `${base}&comparison=zero`, detail: "Up from 0; no misleading percentage change" },
      { label: "Missing app time", href: `${base}&tracking=missing`, detail: "Not recorded, never treated as zero activity" },
      { label: "Provider status unavailable", href: `${base}&sources=missing`, detail: "Never inferred as disconnected" },
      { label: "Empty period · dark", href: `${base}&state=empty&theme=dark` },
      { label: "Loading · dark", href: `${base}&state=loading&theme=dark` },
    ],
  },
];

export default function InsightsGallery() {
  return <div className="press-insights insights-gallery-page">
    <header className="insights-gallery-head">
      <div>
        <p>Work OS · Employee Insights · Press</p>
        <h1>Insights gallery</h1>
        <p className="insights-gallery-lead">The approved Press production implementation. Choose a state to open the real employee Insights components in the local companion preview.</p>
      </div>
      <a className="ip-secondary-button" href={`${base}`}>Open clean preview</a>
    </header>
    <div className="insights-gallery-groups">
      {groups.map((group) => <section key={group.title} className="insights-gallery-group">
        <header><h2>{group.title}</h2><p>{group.description}</p></header>
        <div className="insights-gallery-links">
          {group.links.map((link) => <a key={link.label} href={link.href} className="insights-gallery-link">
            <span>{link.label}</span>
            {link.detail ? <small>{link.detail}</small> : null}
            <b aria-hidden="true">↗</b>
          </a>)}
        </div>
      </section>)}
    </div>
    <footer className="insights-gallery-foot">Static comparison gallery: ~/.codex/visualizations/2026/12/21/paper-insights/gallery/index.html — original Insights, approved Press prototype and final production captures. Preview fixtures are deterministic and development-only; production uses the authenticated employee Insights payload.</footer>
  </div>;
}
