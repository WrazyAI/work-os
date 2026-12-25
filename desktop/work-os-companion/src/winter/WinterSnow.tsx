import { useEffect, useRef, useSyncExternalStore } from "react";
import { Snowflake } from "lucide-react";
import { IconButton } from "../ui/Button";
import { chooseSnow, useSnowWanted, useWinterSeason } from "./season";
import { startSnow } from "./snowEngine";
import "./winter.css";

const motionQuery = "(prefers-reduced-motion: reduce)";
const reducedMotion = () => typeof window.matchMedia === "function" && window.matchMedia(motionQuery).matches;
const subscribeMotion = (onChange: () => void) => {
  if (typeof window.matchMedia !== "function") return () => undefined;
  const query = window.matchMedia(motionQuery);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
};

/** Seasonal snow for the page it sits in. Renders nothing out of season or
 * when the employee turned it off. Place it inside the page's `.stage`. */
export function WinterSnow({ view }: { view: string }) {
  const winter = useWinterSeason();
  const wanted = useSnowWanted();
  const still = useSyncExternalStore(subscribeMotion, reducedMotion, () => true);
  const layer = useRef<HTMLDivElement>(null);
  const on = winter && wanted;
  useEffect(() => {
    const node = layer.current;
    const stage = node?.closest<HTMLElement>(".stage");
    if (!on || !node || !stage) return;
    return startSnow({ stage, layer: node, view, still });
  }, [on, view, still]);
  return on ? <div ref={layer} className="winter-snow" aria-hidden="true" /> : null;
}

/** The one control for the snow, in the page header and only in season.
 * `shared` draws the shared icon button; pages still on the old header go without. */
export function SnowToggle({ shared = false }: { shared?: boolean }) {
  const winter = useWinterSeason();
  const on = useSnowWanted();
  if (!winter) return null;
  const label = on ? "Turn off snow" : "Turn on snow";
  const press = () => chooseSnow(!on);
  if (shared) return <IconButton icon={Snowflake} label={label} className="snow-toggle" data-on={on ? "true" : undefined} onClick={press} />;
  return <button type="button" className="icon snow-toggle" data-on={on ? "true" : undefined} title={label} aria-label={label} onClick={press}>
    <Snowflake size={17} aria-hidden />
  </button>;
}
