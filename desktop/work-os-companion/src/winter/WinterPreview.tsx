import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { SnowToggle, WinterSnow } from "./WinterSnow";

/** DEV only: adds the season to any `?preview-*` page opened with
 * `&season=winter`, in the same places the app puts it. */
export default function WinterPreview() {
  const [places, setPlaces] = useState<{ stage: Element; actions: Element | null } | null>(null);
  useEffect(() => {
    const find = () => {
      const stage = document.querySelector(".stage");
      setPlaces((current) => current?.stage === stage && current?.stage.isConnected ? current : stage ? { stage, actions: stage.querySelector(".page-header-actions") } : null);
    };
    find();
    const watch = new MutationObserver(find);
    watch.observe(document.body, { childList: true, subtree: true });
    return () => watch.disconnect();
  }, []);
  if (!places) return null;
  const view = window.location.search;
  return <>
    {createPortal(<WinterSnow view={view} />, places.stage)}
    {places.actions && createPortal(<SnowToggle />, places.actions)}
  </>;
}
