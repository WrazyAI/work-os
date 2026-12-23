import type { ReactNode } from "react";

/**
 * A tool for each line of work, drawn flat in a 40 x 40 box with its handle at
 * the bottom middle. Otto holds the same drawing the list and the ticket print.
 * A line of work without one here gets the plain wrench, so nothing breaks when
 * the catalogue grows.
 */
const ink = "#191b16", paper = "#fdfcf6", orange = "#ff643a", cobalt = "#344fe4", lime = "#d2fc64", sun = "#ffc94d";
const line = { stroke: ink, strokeWidth: 2.2, strokeLinejoin: "round", strokeLinecap: "round" } as const;
const grip = <path d="M20 38V24" stroke={ink} strokeWidth="5.4" strokeLinecap="round" />;

const TOOLS: Record<string, ReactNode> = {
  engineering: <>{grip}<path d="M12 5v7.5l8 4.5 8-4.5V5a10.4 10.4 0 0 1 3 7.400C31 19 26 23.600 20 23.600S9 19 9 12.400A10.400 10.400 0 0 1 12 5Z" fill={orange} {...line} /></>,
  "people-finance": <>{grip}<circle cx="20" cy="14" r="11" fill={sun} {...line} /><path d="M20 8.500v11M23.400 11c-2-1.700-6.600-1.300-6.600 1.100 0 2.900 6.600 1.300 6.600 4.200 0 2.300-4.900 2.800-7 .800" fill="none" {...line} strokeWidth="1.900" /></>,
  design: <><path d="M20 38V20" stroke={cobalt} strokeWidth="6.500" strokeLinecap="round" /><path d="M14.500 20h11L20 3Z" fill={paper} {...line} /><path d="M18 9.400h4L20 3Z" fill={ink} /></>,
  marketing: <><path d="M15 38l1.500-14" stroke={ink} strokeWidth="5.400" strokeLinecap="round" /><path d="M7 11.500h9L31 4v23l-15-7H7Z" fill={orange} {...line} /><path d="M35 11.500q3 4 0 8" fill="none" {...line} /></>,
  sales: <>{grip}<path d="M20 25 7 14.500 11.500 5h17L33 14.500Z" fill={lime} {...line} /><path d="M7 14.500h26M15.500 14.500 20 25l4.500-10.500L20 5Z" fill="none" {...line} strokeWidth="1.700" /></>,
  support: <>{grip}<circle cx="20" cy="14" r="11" fill={paper} {...line} /><path d="M20 3a11 11 0 0 1 9.500 5.500l-5.200 3A5 5 0 0 0 20 9Zm0 22a11 11 0 0 1-9.500-5.500l5.200-3A5 5 0 0 0 20 19Z" fill={orange} {...line} strokeWidth="1.700" /><circle cx="20" cy="14" r="5" fill="none" {...line} strokeWidth="1.700" /></>,
  operations: <>{grip}<rect x="9" y="4.500" width="22" height="21" rx="3" fill={sun} {...line} /><path d="M15.500 4.500a4.500 4.500 0 0 1 9 0Z" fill={ink} {...line} /><path d="m13.500 12.500 1.800 1.800 3-3.200M21.500 13h5M13.500 19.500l1.800 1.800 3-3.200M21.500 20h5" fill="none" {...line} strokeWidth="1.900" /></>,
  "customer-service": <>{grip}<path d="M8 4.500h24a2 2 0 0 1 2 2V20a2 2 0 0 1-2 2H19l-7 5.500V22H8a2 2 0 0 1-2-2V6.500a2 2 0 0 1 2-2Z" fill={cobalt} {...line} /><path d="M13 13.300h.1M20 13.300h.1M27 13.300h.1" stroke={paper} strokeWidth="3.600" strokeLinecap="round" /></>,
  custom: <>{grip}<path d="m20 2 3.400 7.900 8.600.800-6.500 5.700 1.900 8.400-7.400-4.400-7.400 4.400 1.900-8.400L8 10.700l8.600-.800Z" fill={lime} {...line} /></>,
};
export const tool = (id: string) => TOOLS[id] ?? TOOLS.engineering;
export function ToolIcon({ id }: { id: string }) { return <svg viewBox="0 0 40 40" aria-hidden="true">{tool(id)}</svg>; }

/** What is in Otto's right hand. Drawn in his own 160 x 180 space and turned by
 *  the same shoulder and elbow. The mitt is drawn again on top, so he grips it. */
export function InHand({ item }: { item: string | null }) {
  if (!item) return null;
  return <svg className="a2-hand" viewBox="0 0 160 180" aria-hidden="true"><g><g>
    <g key={item} className={item === "pencil" ? undefined : "a2-catch"}>
      {item === "pencil" ? <g transform="translate(105 147) rotate(34)" stroke={ink} strokeWidth="3.5" strokeLinejoin="round"><path d="M-5.500-34h11V28h-11Z" fill={orange} /><path d="M-5.500-43h11v9h-11Z" fill={paper} /><path d="M-5.500 28h11L0 43Z" fill={paper} /><path d="m-1.800 38h3.600L0 43Z" fill={ink} /></g>
        : <g className="a2-wrist"><g transform="translate(105 147) scale(1.550) translate(-20 -33)">{tool(item)}</g></g>}
    </g>
    <circle cx="105" cy="147" r="8" fill="#4a5254" stroke={ink} strokeWidth="4" />
  </g></g></svg>;
}
