import { useEffect, useMemo, useState, type RefObject } from "react";
import { isReduced } from "./behind";
import { usePageBehind } from "./usePageBehind";
import Assembly2 from "./assembly2/Assembly2";
import { useFirstRun, type FirstRunHost } from "./useFirstRun";

/** My Day has had this long to draw before it is opened as it is. */
const DRAWN_BY = 4000;

/**
 * Setup, from signing in to My Day, as one scene. The app changes what is behind
 * it as each part becomes true: nothing, then the workspace itself.
 */
export default function FirstRun({ host, page, onEnd }: { host: FirstRunHost; page: RefObject<HTMLElement | null>; onEnd: () => void }) {
  const [behind, end] = usePageBehind(page, onEnd);
  const { surface } = host, there = surface === "workspace" || surface === "admin";
  const [drawn, setDrawn] = useState(false);
  useEffect(() => {
    if (surface !== "workspace") { setDrawn(false); return; }
    const since = performance.now(), id = window.setInterval(() => { if (behind.find(".workday-band") || performance.now() - since > DRAWN_BY) { setDrawn(true); window.clearInterval(id); } }, 60);
    return () => window.clearInterval(id);
  }, [behind, surface]);
  const j = useFirstRun(host, { reduced: useMemo(isReduced, []), dayReady: drawn });

  // Signing in was all they needed, or their setup ends in Administration, which
  // the board doesn't become.
  const [leaving, setLeaving] = useState(false), done = there && (surface === "admin" ? !j.begun || j.step === "ready" : !j.begun && drawn);
  useEffect(() => { if (!done) return; const id = window.setTimeout(() => setLeaving(true), j.begun ? 1400 : 200); return () => window.clearTimeout(id); }, [done, j.begun]);
  useEffect(() => { if (!leaving) return; const id = window.setTimeout(end, 280); return () => window.clearTimeout(id); }, [leaving, end]);
  return <Assembly2 j={j} behind={behind} leaving={leaving} onEnd={end} />;
}
