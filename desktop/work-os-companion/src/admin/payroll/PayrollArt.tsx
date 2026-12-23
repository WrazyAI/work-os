import { useId } from "react";
import { PortraitArt, usePicture } from "@wrazy/work-os-shared/ui/Portrait";
import { PersonPrint } from "../DispatchArt";

const INK = "#191b15";
const PAPER = "#fffdf4";

/** The payroll desk: an adding machine feeding its receipt, the time clock and
 * the coins. Printed on lime in both themes, so its inks are fixed. */
export function RegisterPrint() {
  const hatch = useId();
  return (
    <svg className="pr-machine" viewBox="0 0 290 180" aria-hidden="true" focusable="false">
      <defs>
        <pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
          <path d="M0 0V4" stroke={INK} strokeWidth="2" />
        </pattern>
      </defs>
      <ellipse cx="146" cy="158" rx="128" ry="14" fill={`url(#${hatch})`} />
      <g stroke={INK} strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round">
        <path d="M63 132 89 60Q92 51 103 51H203L228 71 242 133V146Q242 154 234 154H75Q63 154 63 145Z" fill={INK} />
        <path d="M63 132 89 60Q92 51 103 51H193Q201 51 204 61L221 134V147Q221 154 212 154H74Q63 154 63 145Z" fill="#314bdf" />
        <path d="M64 132 83 87H211L221 132Q222 140 213 140H73Q62 140 64 132Z" fill={PAPER} />
        <path d="M103 67H188" strokeWidth="6" />
        <path d="M112 66Q115 33 96 12L106 16 114 10 124 14 133 8 142 13 152 8 163 12 172 7Q190 24 179 66Z" fill={PAPER} />
        <path d="M124 28H141M154 28H165M128 38H150M157 38H166M128 51H166" />
        {[0, 1, 2].map((y) => [0, 1, 2, 3, 4].map((x) => (
          <rect key={`${x}-${y}`} x={93 + x * 20 - y * 3} y={93 + y * 15} width={13 + y} height="8" rx="2"
            fill={x === 4 ? "#ff7142" : y === 2 ? INK : PAPER} />
        )))}
        <g transform="rotate(-14 53 123)">
          <rect x="20" y="78" width="61" height="76" rx="7" fill="#ff7748" />
          <circle cx="51" cy="112" r="24" fill="#fffef5" />
          <path d="M51 95V112L63 119" strokeWidth="4" />
          <path d="M35 144H66" />
        </g>
        {[0, 1, 2].map((coin) => (
          <g key={coin} transform={`translate(${coin === 2 ? 4 : 0} ${-coin * 10})`}>
            <path d="M212 145V154C212 164 265 164 265 154V145" fill="#ff8140" />
            <ellipse cx="238.5" cy="145" rx="26.5" ry="7" fill="#ffe282" />
          </g>
        ))}
        <path d="M238 32V65M222 49H254M227 38L249 60M227 60L249 38M51 32V53M41 42H61" />
      </g>
    </svg>
  );
}

/** The person on a timecard cover: their saved portrait at full size, their
 * photo, or the initials print. Nothing about a person's looks is guessed. */
export function CoverPicture({ personId, name }: { personId: string; name: string }) {
  const picture = usePicture({ personId });
  if (picture?.portrait) return <PortraitArt value={picture.portrait} className="pr-cover-art" />;
  return <span className="pr-cover-print"><PersonPrint personId={personId} name={name} /></span>;
}
