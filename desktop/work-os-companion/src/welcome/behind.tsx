import { useMemo, useRef, type ReactNode } from "react";

export interface Box { x: number; y: number; w: number; h: number }

/**
 * The page a welcome is about, laid out in full behind it. In the app that is
 * the page itself, already running; in the studio it is a sample in a frame.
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

function behind(node: () => HTMLElement | null, doc: () => Document | null, rest: Pick<Behind, "shown" | "focus">, framed: boolean): Behind {
  const scope = () => (framed ? doc() : node());
  const box = (part: string | Element): Box | null => {
    const it = typeof part === "string" ? scope()?.querySelector(part) : part, r = it?.getBoundingClientRect();
    if (!r?.width) return null;
    if (framed) return { x: r.x, y: r.y, w: r.width, h: r.height };
    // The scene may have moved the page since: take that back out.
    const page = node()!, at = page.getBoundingClientRect(), k = at.width / page.offsetWidth || 1;
    return { x: (r.x - at.x) / k, y: (r.y - at.y) / k, w: r.width / k, h: r.height / k };
  };
  return {
    ...rest, node, box,
    find: (query) => scope()?.querySelector(query) ?? null,
    all: (query) => [...(scope()?.querySelectorAll<HTMLElement>(query) ?? [])],
    pane: (part) => {
      const root = doc()?.scrollingElement ?? null; let up = part.parentElement;
      while (up && up !== root && !(up.scrollHeight > up.clientHeight + 1 && /auto|scroll/.test(getComputedStyle(up).overflowY))) up = up.parentElement;
      const pane = up ?? root;
      return pane && { node: pane, top: pane === root ? 0 : box(pane)?.y ?? 0, height: pane.clientHeight };
    },
    raise: (as) => { const page = node(); if (!page) return; if (as) page.dataset.welcomeRaised = as; else delete page.dataset.welcomeRaised; },
  };
}

/** The page the app has already opened, inside `node`. */
export const live = (node: () => HTMLElement | null, rest: Pick<Behind, "shown" | "focus">) => behind(node, () => document, rest, false);

/** A sample of the page in a frame, for the studio. */
export function useFramed(title: string, src: string): [Behind, (seen: boolean) => ReactNode] {
  const holder = useRef<HTMLDivElement>(null), frame = useRef<HTMLIFrameElement>(null);
  const made = useMemo(() => behind(() => holder.current, () => frame.current?.contentDocument ?? null, { shown: () => true, focus: () => frame.current?.focus() }, true), []);
  return [made, (seen) => <div className="wl-page" ref={holder}><iframe ref={frame} title={title} src={src} tabIndex={seen ? 0 : -1} aria-hidden={!seen} /></div>];
}

export const isReduced = () => document.documentElement.dataset.motion === "reduced" || (typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches);
