import { useCallback, useEffect, useMemo, type RefObject } from "react";
import { live, type Behind } from "./behind";

/** The app's page as the scene's backdrop: it runs, but can't be used until the
 *  scene ends, and then it has the keyboard. */
export function usePageBehind(page: RefObject<HTMLElement | null>, onEnd: () => void): [Behind, () => void] {
  const behind = useMemo(() => live(() => page.current, {
    shown: () => !document.querySelector(".boot-overlay"),
    // Where a skip link would land: the top of the page, ready to be read or tabbed from.
    focus: () => { const main = page.current?.querySelector<HTMLElement>("#work-os-main, h1"); if (main) { if (!main.hasAttribute("tabindex")) main.tabIndex = -1; main.focus({ preventScroll: true }); } },
  }), [page]);
  useEffect(() => {
    const node = page.current; if (!node) return;
    node.inert = true;
    return () => { node.inert = false; };
  }, [page]);
  const end = useCallback(() => { if (page.current) page.current.inert = false; behind.focus(); onEnd(); }, [behind, onEnd, page]);
  return [behind, end];
}
