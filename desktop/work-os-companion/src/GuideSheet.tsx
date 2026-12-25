import { useCallback, useEffect, useState, type CSSProperties, type ReactNode } from "react";
import { X } from "lucide-react";
import { PAGE_GUIDES } from "./guides";
import { guideFilmsFor } from "./guideFilms";
import GuideFilm from "./GuideFilm";
import type { GuideView } from "./guideState";

function useReducedMotion() {
  // Read at once: starting from "no" would play the first clip for a moment.
  const [reduced, setReduced] = useState(() => typeof window !== "undefined" && !!window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
  useEffect(() => {
    const query = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!query) return;
    const update = () => setReduced(query.matches);
    update();
    query.addEventListener("change", update);
    return () => query.removeEventListener("change", update);
  }, []);
  return reduced;
}

/**
 * One paper sheet for a page guide and for the tour: the film, and under it the
 * steps it plays through. A step's line fills while its clip runs, and the end
 * of a clip starts the next. Choosing a step plays it, again if it is the one
 * already showing; hovering never does. The app's modal layer supplies the
 * focus trap, Escape, scroll lock and focus return.
 */
export default function GuideSheet({ view, label, closeLabel, rail, footer, onClose }: {
  view: GuideView;
  /** Names the dialog when the page's own title is not enough, as in the tour. */
  label?: string;
  closeLabel: string;
  rail?: ReactNode;
  footer: ReactNode;
  onClose: () => void;
}) {
  const guide = PAGE_GUIDES[view];
  const films = guideFilmsFor(view);
  const reduced = useReducedMotion();
  const [at, setAt] = useState({ view, step: 0, take: 0 });
  const [playing, setPlaying] = useState(false);
  const { step, take } = at.view === view ? at : { step: 0, take: 0 };
  const count = guide.steps.length;

  const choose = useCallback((next: number) => {
    if (next < 0 || next >= count) return;
    setPlaying(false);
    setAt((current) => ({ view, step: next, take: current.take + 1 }));
  }, [count, view]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "ArrowRight" && event.key !== "ArrowLeft") return;
      event.preventDefault();
      choose(event.key === "ArrowRight" ? step + 1 : step - 1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [choose, step]);

  return <div className="paper-sheet-backdrop" role="presentation" onMouseDown={(event) => { if (event.currentTarget === event.target) onClose(); }}>
    <section className={`paper-sheet guide-sheet${rail ? " has-rail" : ""}`} role="dialog" aria-modal="true" aria-label={label} aria-labelledby={label ? undefined : "guide-title"} aria-describedby="guide-promise">
      <header>
        <div>
          <h2 id="guide-title">{guide.title}</h2>
          <p id="guide-promise">{guide.promise}</p>
        </div>
        <button type="button" className="paper-sheet-close" aria-label={closeLabel} title={closeLabel} onClick={onClose}><X size={18} /></button>
      </header>
      {rail}
      <div className="paper-sheet-body guide-body">
        <GuideFilm view={view} films={films} step={step} take={take} autoplay={!reduced} onPlaying={setPlaying} onEnded={() => { if (step + 1 < count) choose(step + 1); }} />
        <ol className="guide-steps" style={{ "--guide-steps": count } as CSSProperties}>
          {guide.steps.map((item, index) => <li key={item.title}>
            <button type="button" aria-controls="page-guide-art" aria-pressed={index === step} onClick={() => choose(index)}>
              <span className="guide-step-line" aria-hidden="true">
                <i key={`${view}:${take}`} data-state={index < step ? "done" : index === step && playing ? "playing" : undefined} style={{ animationDuration: `${films[index]?.seconds ?? 0}s` }} />
              </span>
              <strong>{item.title}</strong>
              <span>{item.body}</span>
            </button>
          </li>)}
        </ol>
      </div>
      <footer className="paper-sheet-actions guide-actions">{footer}</footer>
    </section>
  </div>;
}
