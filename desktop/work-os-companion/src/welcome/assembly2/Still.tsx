import { useEffect, useRef, useState } from "react";
import { useStepFocus } from "../fields";
import type { Journey } from "../setup";
import "./assembly2.css";
import { PART_IDS, type PartId } from "./geometry";
import { Built, Start } from "./pages";
import { Sheet } from "./sheets";
import { useSuggestions } from "./useSuggestions";

/**
 * Setup standing still: the same pages, without the board, Otto or any motion.
 * It takes over with every answer in place when those can't be drawn, so it may
 * use nothing of theirs (no stage, no measuring, no canvas).
 */
export function Still({ j, leaving = false, onEnd }: { j: Journey; leaving?: boolean; onEnd?: () => void }) {
  const root = useRef<HTMLDivElement>(null);
  useStepFocus(j, root, true);
  const ideas = useSuggestions(j), at = PART_IDS.find((id) => id === j.step) as PartId | undefined;
  const [asked, setAsked] = useState(false), waits = j.dayReady === false, open = j.step === "myday";
  const latest = useRef({ j, onEnd }); latest.current = { j, onEnd };
  // Asked for before the page behind it had loaded: it opens when that is there.
  useEffect(() => { if (asked && !waits) { setAsked(false); latest.current.j.enter(); } }, [asked, waits]);
  useEffect(() => { if (j.submitError) setAsked(false); }, [j.submitError]);
  useEffect(() => { if (open) latest.current.onEnd?.(); }, [open]);
  const level = j.step === "connect" ? (j.auth.phase === "connected" ? 1 : 0) : at ? 1 + j.done.length : 5;
  return <div className="wl" data-leaving={leaving || undefined}><div className="a2 wl-base is-still" ref={root} data-step={j.step} data-level={level} data-phase={j.auth.phase}>
    <div className="a2-table" aria-hidden="true"><i className="a2-wash" data-level={level} /></div>
    {j.step === "connect" && <Start j={j} />}
    {at && <div className="a2-sheet" key={at} data-part={at} data-left={0}><Sheet j={j} ideas={ideas} at={at} place={() => { j.confirm(); }} /></div>}
    {j.step === "ready" && <Built j={j} asked={asked} open={() => { if (waits) setAsked(true); j.enter(); }} />}
  </div></div>;
}
