import { useId } from "react";

/** The Letter stationery stamp. It is pure vector so it stays crisp at every
 * density and uses per-instance definition ids, not global SVG globals. */
export function EodLetterStamp({ className = "" }: { className?: string }) {
  const rawId = useId();
  const id = `eod-stamp-${rawId.replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const seaId = `${id}-sea`;
  const hillId = `${id}-hill`;
  const sunId = `${id}-sun`;
  return <span className={`eod-letter-stamp${className ? ` ${className}` : ""}`} aria-hidden="true">
    <span className="eod-letter-stamp-paper">
      <svg className="eod-letter-print" viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" focusable="false">
        <defs>
          <pattern id={seaId} width="12" height="6" patternUnits="userSpaceOnUse">
            <path d="M0 2H12" stroke="var(--pe-stamp-cream, #fffdeb)" strokeWidth="1.5" />
          </pattern>
          <pattern id={hillId} width="6" height="6" patternUnits="userSpaceOnUse" patternTransform="rotate(34)">
            <path d="M1 0V6" stroke="var(--pe-stamp-ink, #171b5f)" strokeWidth="2.2" />
          </pattern>
          <clipPath id={sunId}><circle cx="67" cy="58" r="27" /></clipPath>
        </defs>
        <rect width="100" height="100" fill="var(--pe-stamp-sky, #344fe4)" />
        <g fill="none" stroke="var(--pe-stamp-cream, #fffdeb)" strokeWidth="1.05" opacity=".92">
          {Array.from({ length: 42 }, (_, index) => <path key={index} transform={`rotate(${index * 4.2} 52 58)`} d={`M8 58H${index % 4 === 0 ? 27 : 34}`} />)}
        </g>
        <circle cx="67" cy="58" r="27" fill="var(--pe-sun, #daff79)" />
        <g clipPath={`url(#${sunId})`} fill="var(--pe-stamp-sky, #344fe4)">
          {Array.from({ length: 9 }, (_, index) => <rect key={index} x={39 + index * 2.4} y={62 + index * 4.4} width={62 - index * 3.6} height="2.2" />)}
        </g>
        <path fill="var(--pe-stamp-sky, #344fe4)" d="M0 100Q15 74 32 84L54 100ZM100 71Q86 77 77 87L70 100H100Z" />
        <path fill={`url(#${hillId})`} d="M0 100Q15 74 32 84L54 100ZM100 71Q86 77 77 87L70 100H100Z" />
        <path fill="var(--pe-stamp-ink, #171b5f)" d="M0 100Q18 84 36 92L56 100ZM100 80Q88 89 78 100H100Z" />
        <g fill="var(--pe-stamp-cream, #fffdeb)" opacity=".92">
          {[86, 90, 94].map((x, index) => <path key={x} transform={`translate(${x} ${68 + index * 7}) scale(${.34 - index * .05})`} d="M0 -22Q1 -2 18 0Q1 2 0 22Q-1 2 -18 0Q-1 -2 0 -22" />)}
        </g>
      </svg>
    </span>
    <svg className="eod-letter-postmark" viewBox="0 0 88 62" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.45" strokeLinecap="round">
        {[14, 24, 34, 44].map((y) => <path key={y} d={`M3 ${y}q13 -8 27 0t29 0t27 0`} />)}
      </g>
    </svg>
  </span>;
}

/** A restrained pencil-style rule flourish for the archive/reading sheet. */
export function EodLetterDivider() {
  return <svg className="eod-letter-divider" viewBox="0 0 160 10" preserveAspectRatio="none" aria-hidden="true">
    <path d="M2 6q28 -4 56 0t56 0t44 0" fill="none" stroke="currentColor" strokeWidth="1" strokeLinecap="round" />
  </svg>;
}
