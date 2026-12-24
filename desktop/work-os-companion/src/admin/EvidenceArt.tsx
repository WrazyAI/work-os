import { useId } from "react";

/** The Evidence print: a filed page under a magnifying glass. It decorates the
 * open record and the empty states, so it is always hidden from readers. */
export function EvidencePrint({ className = "" }: { className?: string }) {
  const hatch = useId();
  return (
    <svg className={`cf-print ${className}`.trim()} viewBox="0 0 224 146" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <path d="M0 0V4" stroke="#191b15" strokeWidth="2" />
        </pattern>
      </defs>
      <ellipse cx="110" cy="130" rx="97" ry="11" fill={`url(#${hatch})`} />
      <g stroke="#171a15" strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
        <g transform="rotate(-10 92 72)">
          <rect x="41" y="27" width="92" height="99" rx="5" fill="#ff7745" />
          <path d="M51 17H123L142 36V118H51Z" fill="#fffef7" />
          <path d="M123 17V36H142Z" fill="#96bfff" />
          <path d="M63 36H92M63 48H118M63 60H111M63 72H99M63 101H101" />
          <path d="M70 26V16A6 6 0 0 1 82 16V35Q82 40 77 40Q73 40 73 35V21" stroke="#314bdb" fill="none" />
        </g>
        <path d="M147 91L187 120" strokeWidth="19" />
        <path d="M147 91L187 120" strokeWidth="13" stroke="#ff7847" />
        <circle cx="128" cy="74" r="39" fill="#334ce1" />
        <circle cx="128" cy="74" r="30" fill="#fffef7" />
        <path d="M114 66H138M114 76H142M114 86H130" strokeWidth="4" stroke="#191b15" fill="none" />
        <path d="M178 14V46M162 30H194M167 19L189 41M189 19L167 41M19 64V82M10 73H28" />
      </g>
    </svg>
  );
}
