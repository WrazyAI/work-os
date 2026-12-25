import { useEffect, useState } from "react";
import GuideSheet from "./GuideSheet";
import { PAGE_GUIDES } from "./guides";
import { MASCOT } from "./mascot";
import { ADMIN_GUIDE_VIEWS, EMPLOYEE_GUIDE_VIEWS, type GuideView } from "./guideState";

/** My Day first because a workday starts and ends there; Settings last because
 * it is where you go once you know what to change. */
export const TOUR_PAGES: GuideView[] = [...EMPLOYEE_GUIDE_VIEWS];
export const ADMIN_TOUR_PAGES: GuideView[] = [...ADMIN_GUIDE_VIEWS];

/** "How My Day works" reads as "My Day" on a rail. */
const shortTitle = (view: GuideView) => PAGE_GUIDES[view].title.replace(/^How /, "").replace(/ works$/, "");

/**
 * The page guides as one walk. Choosing a page takes the real app there, so
 * closing leaves the person on the last page it showed. A page's clips play
 * through and then it waits: it never changes page by itself.
 */
export default function GuideTour({ pages = TOUR_PAGES, subject = "your workspace", onNavigate, onClose }: {
  pages?: GuideView[];
  /** Names the workspace the walk covers, e.g. "the administration workspace". */
  subject?: string;
  /** Called whenever the tour moves to another page, so the app can follow. */
  onNavigate: (view: GuideView) => void;
  onClose: () => void;
}) {
  const [page, setPage] = useState(0);
  const view = pages[page]!;
  const next = pages[page + 1];
  useEffect(() => { onNavigate(view); }, [onNavigate, view]);

  return <GuideSheet view={view} label={`${MASCOT.name}’s tour of ${subject}`} closeLabel="Close the tour" onClose={onClose}
    rail={<nav className="guide-tour-rail" aria-label="Pages in this tour"><ol>
      {pages.map((item, index) => <li key={item}>
        <button type="button" aria-current={index === page ? "step" : undefined} onClick={() => setPage(index)}>{shortTitle(item)}</button>
      </li>)}
    </ol></nav>}
    footer={<>
      {next ? <button type="button" className="is-quiet" onClick={onClose}>Leave the tour here</button> : null}
      {next
        ? <button type="button" className="primary" onClick={() => setPage(page + 1)}>Next: {shortTitle(next)}</button>
        : <button type="button" className="primary" onClick={onClose}>Got it</button>}
    </>} />;
}
