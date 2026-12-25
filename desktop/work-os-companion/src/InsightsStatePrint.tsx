import { useId } from "react";

/** A week of your own work, still being printed: the picture on the Insights
 * page when there is nothing to chart or the record didn't load. Ink and
 * orange, cobalt and lime are the page's own; it sits on paper in both themes. */
export function InsightsStatePrint() {
  const hatch = useId();
  return (
    <svg className="ip-state-print" viewBox="0 0 224 146" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <path d="M0 0V4" stroke="currentColor" strokeWidth="2" />
        </pattern>
      </defs>
      <ellipse cx="112" cy="131" rx="96" ry="11" fill={`url(#${hatch})`} />
      <g stroke="#171a15" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
        <g transform="rotate(-6 104 74)">
          <rect x="42" y="24" width="124" height="100" rx="6" fill="#ff7745" />
          <path d="M50 14H158Q163 14 163 19V110Q163 115 158 115H50Q45 115 45 110V19Q45 14 50 14Z" fill="#fffef7" />
          <path d="M58 28H96M58 38H82" fill="none" />
          <path d="M58 101H150" fill="none" />
          <rect x="62" y="76" width="12" height="25" fill="#d2fc64" />
          <rect x="80" y="62" width="12" height="39" fill="#d2fc64" />
          <rect x="98" y="70" width="12" height="31" fill="#d2fc64" />
          <path d="M116 101V58H128V101M134 101V72H146V101" fill="none" strokeDasharray="4 5" />
        </g>
        <circle cx="171" cy="45" r="25" fill="#334ce1" />
        <circle cx="171" cy="45" r="18" fill="#fffef7" />
        <path d="M171 34V46L179 51" fill="none" stroke="#191b15" strokeWidth="3.4" />
        <path d="M22 50V70M12 60H32M196 88V104M188 96H204" stroke="currentColor" fill="none" />
      </g>
    </svg>
  );
}
