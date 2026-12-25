import { useEffect, useRef } from "react";
import { useStepFocus } from "../fields";
import { DeskSheet, Hello, Ready } from "./pages";
import { DESK_PAGES, type DeskPage } from "./setup";
import type { DeskSetup } from "./useDeskSetup";

/** The administrator's setup standing still: the same pages with every change in
 *  place, for when the desk can't be drawn. It may use nothing of the drawing's. */
export function StillDesk({ s, onEnd }: { s: DeskSetup; onEnd: () => void }) {
  const root = useRef<HTMLDivElement>(null), at = DESK_PAGES.find((page) => page === s.step) as DeskPage | undefined;
  useStepFocus(s, root, true);
  const end = useRef(onEnd); end.current = onEnd;
  useEffect(() => { if (s.step === "myday") end.current(); }, [s.step]);
  const open = () => s.move("myday");
  return <div className="wl"><div className="a2 wd wl-base is-still" ref={root} data-level="5"><div className="wd-floor" aria-hidden="true" />
    {at ? <div className="a2-sheet" key={at} data-part={at}><DeskSheet s={s} at={at} /></div>
      : <main className="wd-choice">{s.step === "done" ? <Ready s={s} open={open} asked={false} /> : <Hello s={s} open={open} asked={false} />}</main>}
  </div></div>;
}
