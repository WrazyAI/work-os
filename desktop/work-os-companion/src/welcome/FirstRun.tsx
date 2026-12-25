import { useEffect, useMemo, useState, type RefObject } from "react";
import { isReduced } from "./behind";
import { usePageBehind } from "./usePageBehind";
import ErrorBoundary from "../ErrorBoundary";
import Assembly2 from "./assembly2/Assembly2";
import { Still } from "./assembly2/Still";
import { Stopped } from "./assembly2/pages";
import { useFirstRun, type FirstRunHost } from "./useFirstRun";

/** My Day has had this long to draw before it is opened as it is. */
const DRAWN_BY = 4000;

interface Props { host: FirstRunHost; page: RefObject<HTMLElement | null>; onEnd: () => void }

/**
 * The only setup there is, so nothing may stop it. It ships inside the app, not
 * beside it. If the board or its motion breaks, the same pages carry on standing
 * still. If a page itself breaks, it says so and starts over from what was saved.
 */
export default function FirstRun(props: Props) {
  const [tries, setTries] = useState(0);
  return <ErrorBoundary key={tries} fallback={() => <Stopped signedIn={props.host.surface !== "connect"} again={() => (tries ? window.location.reload() : setTries(1))} signOut={props.host.signOut} />}><Setup {...props} /></ErrorBoundary>;
}

/**
 * Setup, from signing in to My Day, as one scene. The app changes what is behind
 * it as each part becomes true: nothing, then the workspace itself.
 */
function Setup({ host, page, onEnd }: Props) {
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
  // The answers live here, above the drawing, so losing it loses none of them.
  return <ErrorBoundary fallback={() => <Still j={j} leaving={leaving} onEnd={end} />}><Assembly2 j={j} behind={behind} leaving={leaving} onEnd={end} /></ErrorBoundary>;
}
