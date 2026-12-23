import { NO_DAY } from "./reviewModel";

/** The desk calendar on the queue page. Decorative: the date is written beside it. */
export function DayPrint({ day }: { day: string }) {
  const number = day === NO_DAY ? "?" : String(Number(day.slice(8, 10)));
  return (
    <svg className="db-calendar" viewBox="0 0 148 130" aria-hidden="true" focusable="false">
      <g transform="rotate(-9 69 68)" stroke="#191b15" strokeWidth="2.5" strokeLinejoin="round" fill="#fffef7">
        <path d="M24 22h94l15 95H36Z" fill="#191b15" />
        <path d="M22 22h95l-11 95H11Z" />
        <path d="M23 15h95l-11 95H12Z" />
        <path d="M23 15h95l-3 27H20Z" fill="#ff7044" />
        {[33, 51, 69, 87, 105].map((x) => <rect key={x} x={x} y="6" width="7" height="20" rx="4" />)}
        <text x="63" y="94" fontSize="58" fontWeight="760" letterSpacing="-4" textAnchor="middle" stroke="none" fill="#191b15">{number}</text>
      </g>
      <g transform="rotate(24 110 80)" stroke="#191b15" strokeWidth="2" strokeLinejoin="round">
        <path fill="#d4fc69" d="M100 31h17v75l-8 16-9-16Z" />
        <path fill="#fffef7" d="M100 106h17l-8 16Z M100 42h17v6h-17Z" />
        <path d="M108 49v57M106 116h6" />
      </g>
    </svg>
  );
}
