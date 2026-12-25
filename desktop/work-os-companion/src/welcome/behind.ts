export interface Box { x: number; y: number; w: number; h: number }

/**
 * The page a welcome is about: the real one, already running behind it.
 * Sizes are the page's own, whatever the scene is doing to it at the time.
 */
export interface Behind {
  /** What the scene moves, clips and fades. */
  node: () => HTMLElement | null;
  find: <T extends Element = HTMLElement>(query: string) => T | null;
  all: (query: string) => HTMLElement[];
  box: (part: string | Element) => Box | null;
  /** The part of the page that scrolls, and how far down the window it starts. */
  pane: (part: Element) => { node: Element; top: number; height: number } | null;
  /** Lifts the page between the scene's two layers: as it is, or as a card. */
  raise: (as: "" | "page" | "card") => void;
  /** Whether it can be seen at all yet: nothing else is still in front of it. */
  shown: () => boolean;
  focus: () => void;
}

/** The page the app has already opened, inside `node`. */
export function live(node: () => HTMLElement | null, rest: Pick<Behind, "shown" | "focus">): Behind {
  const box = (part: string | Element): Box | null => {
    const it = typeof part === "string" ? node()?.querySelector(part) : part, r = it?.getBoundingClientRect();
    if (!r?.width) return null;
    // The scene may have moved the page since: take that back out.
    const page = node()!, at = page.getBoundingClientRect(), k = at.width / page.offsetWidth || 1;
    return { x: (r.x - at.x) / k, y: (r.y - at.y) / k, w: r.width / k, h: r.height / k };
  };
  return {
    ...rest, node, box,
    find: (query) => node()?.querySelector(query) ?? null,
    all: (query) => [...(node()?.querySelectorAll<HTMLElement>(query) ?? [])],
    pane: (part) => {
      const root = document.scrollingElement; let up = part.parentElement;
      while (up && up !== root && !(up.scrollHeight > up.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(up).overflowY))) up = up.parentElement;
      const pane = up ?? root;
      return pane && { node: pane, top: pane === root ? 0 : box(pane)?.y ?? 0, height: pane.clientHeight };
    },
    raise: (as) => { const page = node(); if (!page) return; if (as) page.dataset.welcomeRaised = as; else delete page.dataset.welcomeRaised; },
  };
}

export const isReduced = () => document.documentElement.dataset.motion === "reduced" || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
