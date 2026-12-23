import styles from "./site-page.module.css";

const FIRS = Array.from({ length: 46 }, (_, index) => {
  const x = 8 + index * 32 + Math.sin(index * 2.3) * 9;
  const inClearing = x > 560 && x < 900;
  return inClearing ? null : { x, y: 128 + Math.sin(index * 0.42) * 13, scale: 0.5 + Math.abs(Math.sin(index * 1.7)) * 0.62 };
}).filter((fir) => fir !== null);

/** The landing's horizon, seen from the paper side: daylight above the ridge,
 * night and the footer below it. */
export default function DuskRidge({ sunX = 1010 }: { sunX?: number }) {
  return (
    <svg className={styles.ridge} viewBox="0 0 1440 240" preserveAspectRatio="xMidYMax slice" aria-hidden="true" focusable="false">
      <defs>
        <pattern id="dr-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(34)">
          <path d="M0 0V7" stroke="#8d88d8" strokeWidth="1" opacity=".42" />
        </pattern>
        <path id="dr-fir" d="M0 0h-13l9-15-7 2 8-16-5 2 8-27 8 27-5-2 8 16-7-2 9 15Z" fill="#191734" />
      </defs>
      <g transform={`translate(${sunX} 92)`} fill="var(--orange)">
        {Array.from({ length: 32 }, (_, index) => (
          <path key={index} d={index % 2 ? "M-2.2 -47 0 -60 2.2 -47Z" : "M-2.8 -48 0 -73 2.8 -48Z"} transform={`rotate(${index * 11.25})`} />
        ))}
        <circle r="42" />
      </g>
      <path d="M0 132 118 84 214 118 330 66 452 124 588 88 720 128 846 74 968 122 1092 88 1206 126 1318 78 1440 114V240H0Z" fill="#4a47a0" />
      <path d="M0 132 118 84 214 118 330 66 452 124 588 88 720 128 846 74 968 122 1092 88 1206 126 1318 78 1440 114V240H0Z" fill="url(#dr-hatch)" />
      {FIRS.map((fir) => (
        <use key={fir.x} href="#dr-fir" transform={`translate(${fir.x.toFixed(1)} ${fir.y.toFixed(1)}) scale(${fir.scale.toFixed(2)})`} />
      ))}
      <path d="M0 132Q330 98 700 126T1440 116V240H0Z" fill="#191734" />
      <g fill="none" stroke="#8d88d8" strokeWidth="1.1" opacity=".34">
        {Array.from({ length: 6 }, (_, index) => (
          <path key={index} d={`M0 ${142 + index * 9}Q330 ${108 + index * 9} 700 ${136 + index * 9}T1440 ${126 + index * 9}`} />
        ))}
      </g>
      <path d="M0 198Q380 168 760 188T1440 178V240H0Z" fill="#111026" />
    </svg>
  );
}
