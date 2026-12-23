import { useId } from "react";

/** Printed illustrations for Tasks & Recaps. They carry no information a
 * screen reader needs: every count and date beside them is real text. */

const SEAL = `${Array.from({ length: 32 }, (_, index) => {
  const radius = index % 2 ? 29 : 35;
  const angle = index * Math.PI / 16;
  return `${index ? "L" : "M"}${(radius * Math.cos(angle)).toFixed(2)} ${(radius * Math.sin(angle)).toFixed(2)}`;
}).join("")}Z`;

export function LedgerPrint({ recaps = false }: { recaps?: boolean }) {
  const hatch = useId();
  return (
    <svg viewBox="0 0 270 162" aria-hidden="true" focusable="false" className="dk-print">
      <defs>
        <pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(37)">
          <path d="M0 0V4" stroke="#191b15" strokeWidth="1.8" />
        </pattern>
      </defs>
      <ellipse cx="141" cy="143" rx="115" ry="12" fill={`url(#${hatch})`} />
      <g stroke="#191b15" strokeWidth="2.7" strokeLinejoin="round" strokeLinecap="round" fill="#fffef7">
        <g transform="translate(70 12) rotate(-13 58 66)">
          <rect x="-5" y="11" width="116" height="122" rx="8" fill="#191b15" />
          <rect y="6" width="116" height="122" rx="8" fill="#354ced" />
          <rect x="9" y="15" width="98" height="105" rx="3" />
          <path d="M28 24V9Q28 5 33 5H45Q58 -12 71 5H83Q88 5 88 9V24Z" fill="#ff7747" />
          {[38, 65, 92].map((y, index) => (
            <g transform={`translate(20 ${y})`} key={y}>
              {recaps
                ? <circle cx="8" cy="8" r="8" fill={index === 1 ? "#ff7747" : "#d2fc64"} />
                : <rect width="16" height="16" rx="3" fill={index === 2 ? "#fffef7" : "#d2fc64"} />}
              {!recaps && index !== 2 ? <path d="M3 7l5 6L21 -3" strokeWidth="3.5" fill="none" /> : null}
              <path d="M28 4h44M28 12h29" />
            </g>
          ))}
        </g>
        <g transform="translate(207 17) rotate(32)">
          <path d="M0 5Q0 0 5 0H15Q20 0 20 5V111L10 134 0 111Z" fill="#ff7446" />
          <path d="M0 111H20L10 134Z" />
          <path d="M7 126H13L10 134Z" fill="#191b15" />
          <path d="M0 16H20V24H0Z" />
          <path d="M6 25v85M14 25v85" />
        </g>
        <g transform="translate(64 103) rotate(-9)">
          <path d={SEAL} fill="#334be7" />
          <path d={recaps ? "M-14 1h7l5 -14 5 26 5 -12h7" : "M-13 -1l9 10 18 -19"} fill="none" stroke="#fffef7" strokeWidth="5" />
        </g>
        <path d="M35 17v34M18 34h34M23 22l24 24M23 46l24-24M236 75v24M224 87h24M228 79l16 16M228 95l16-16" fill="none" />
      </g>
    </svg>
  );
}

/** A desk calendar open at the day it is given. */
export function DatePrint({ day }: { day: string }) {
  return (
    <svg viewBox="0 0 132 120" aria-hidden="true" focusable="false" className="dk-calendar-print">
      <g stroke="#191b15" strokeWidth="2.5" fill="#fffef7" transform="rotate(-8 66 60)" strokeLinejoin="round">
        <path d="M28 23H111L125 108H45Z" fill="#191b15" />
        <path d="M19 18H110L100 108H8Z" />
        <path d="M20 14H111L100 102H9Z" />
        <path d="M20 14H111L108 39H17Z" fill="#ff7242" />
        {[32, 52, 72, 92].map((x) => <rect key={x} x={x} y="6" rx="4" width="7" height="20" />)}
        <text x="58" y="88" textAnchor="middle" fill="#191b15" stroke="none" fontSize="54" letterSpacing="-4" fontWeight="780">{Number(day.slice(-2))}</text>
      </g>
    </svg>
  );
}

/** A cleared page: the empty ledger. */
export function ClearPrint() {
  return (
    <svg viewBox="0 0 120 92" aria-hidden="true" focusable="false" className="dk-clear-print">
      <g stroke="#191b15" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" fill="#fffef7">
        <g transform="rotate(-7 60 46)">
          <rect x="27" y="12" width="62" height="72" rx="5" fill="#191b15" />
          <rect x="23" y="8" width="62" height="72" rx="5" />
          <path d="M33 26h30M33 38h42M33 50h24" fill="none" opacity=".35" />
        </g>
        <g transform="translate(82 60) rotate(8) scale(.62)">
          <path d={SEAL} fill="#d4fc69" />
          <path d="M-13 -1l9 10 18 -19" fill="none" strokeWidth="6" />
        </g>
      </g>
    </svg>
  );
}
