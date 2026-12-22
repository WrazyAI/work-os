import styles from "./daylight-hero.module.css";

const STARS = [
  [54, 58, 1.4], [92, 36, 1], [140, 72, 1.6], [196, 42, 1.1], [246, 88, 1.3],
  [302, 34, 1], [356, 66, 1.5], [414, 48, 1.1], [470, 86, 1.6], [528, 42, 1],
  [582, 74, 1.4], [604, 122, 1.1], [38, 132, 1.3], [118, 146, 1], [214, 154, 1.2],
  [486, 152, 1.3], [558, 176, 1.2], [614, 214, 1.4], [32, 204, 1.1], [88, 90, 0.9],
  [264, 148, 0.9], [390, 112, 1.2], [446, 176, 0.9], [522, 112, 1], [168, 112, 0.9],
  [326, 122, 1.1],
] as const;

const CLOUDS = [
  { className: styles.cloudOne, d: "M0 24c11-12 29-13 42-5 6-12 23-16 37-9 11-8 27-5 34 5 12 0 22 4 28 12H0Z", y: 126 },
  { className: styles.cloudTwo, d: "M0 20c9-9 24-10 35-4 7-11 22-13 33-6 9-6 22-4 28 5 10 0 18 3 24 10H0Z", y: 198 },
  { className: styles.cloudThree, d: "M0 22c10-10 25-11 37-4 7-10 21-12 32-6 10-5 21-3 27 5 10 0 17 3 22 9H0Z", y: 170 },
] as const;

function Firs({ side }: { side: "left" | "right" }) {
  return (
    <g>
      {Array.from({ length: 24 }, (_, i) => {
        const left = side === "left";
        const x = left ? i * 11.5 - 8 : 650 - i * 11.5;
        const y = left ? 304 + i * 3.1 + Math.sin(i * 0.8) * 8 : 300 + i * 3.05 + Math.cos(i * 0.75) * 8;
        const scale = 0.42 + Math.abs(left ? Math.sin(i * 1.7) : Math.cos(i * 1.65)) * 0.72;
        return <use key={`${side}-${i}`} href="#dl-fir" transform={`translate(${x} ${y}) scale(${scale})`} />;
      })}
    </g>
  );
}

export default function DaylightLandscape() {
  return (
    <svg
      className={styles.art}
      viewBox="0 0 640 640"
      preserveAspectRatio="xMidYMid slice"
      aria-hidden="true"
      focusable="false"
      data-ambient
    >
      <defs>
        <pattern id="dl-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(36)">
          <path d="M0 0V7" stroke="var(--scene-ink)" strokeWidth="1.15" opacity=".58" />
        </pattern>
        <pattern id="dl-hatch-fine" width="4.5" height="4.5" patternUnits="userSpaceOnUse" patternTransform="rotate(-22)">
          <path d="M0 0V4.5" stroke="var(--scene-ink)" strokeWidth=".85" opacity=".46" />
        </pattern>
        <pattern id="dl-hillside" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">
          <path d="M0 8L8 0" stroke="var(--scene-ink)" strokeWidth="1.1" opacity=".48" />
        </pattern>
        <path id="dl-fir" d="M0 0h-12l8-14-6 2 7-15-4 2 7-25 7 25-4-2 7 15-6-2 8 14Z" fill="var(--scene-forest)" />
        <radialGradient id="dl-sun-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="var(--scene-sun)" stopOpacity=".2" />
          <stop offset="1" stopColor="var(--scene-sun)" stopOpacity="0" />
        </radialGradient>
        <radialGradient id="dl-dusk-glow" cx="50%" cy="80%" r="70%">
          <stop offset="0" stopColor="var(--scene-horizon)" stopOpacity=".5" />
          <stop offset="1" stopColor="var(--scene-horizon)" stopOpacity="0" />
        </radialGradient>
      </defs>

      <g className={`${styles.layer} ${styles.layerSky}`} data-layer="sky">
        <rect className={styles.sky} x="0" y="0" width="640" height="640" />
        <path className={styles.horizonBand} d="M0 270Q160 238 320 264T640 245V380H0Z" />
        <ellipse className={styles.duskGlow} cx="320" cy="410" rx="360" ry="220" fill="url(#dl-dusk-glow)" />

        <g className={styles.stars}>
          {STARS.map(([x, y, r], index) => (
            <g key={index} className={index % 3 === 0 ? styles.starTwinkle : undefined} style={{ animationDelay: `${(index % 7) * 0.6}s` }}>
              <circle cx={x} cy={y} r={r} fill="var(--scene-star)" />
              {index % 4 === 0 ? <path d={`M${x - 4} ${y}H${x + 4}M${x} ${y - 4}V${y + 4}`} stroke="var(--scene-star)" strokeWidth=".7" opacity=".7" /> : null}
            </g>
          ))}
        </g>

        <g className={styles.sunLayer}>
          <ellipse cx="0" cy="0" rx="180" ry="180" fill="url(#dl-sun-glow)" />
          <g className={styles.sun}>
            {Array.from({ length: 48 }, (_, i) => {
              const long = i % 2 === 0;
              return (
                <path
                  key={i}
                  d={long ? "M-3.4 -92 L0 -137 L3.4 -92Z" : "M-2.4 -89 L0 -114 L2.4 -89Z"}
                  fill="var(--scene-sun)"
                  transform={`rotate(${i * (360 / 48)})`}
                />
              );
            })}
            <circle r="79" fill="var(--scene-sun)" />
            <circle r="91" fill="none" stroke="var(--scene-sun)" strokeWidth="1.1" strokeDasharray="1.5 7" opacity=".8" />
            <circle r="63" fill="none" stroke="var(--scene-sun)" strokeWidth=".8" opacity=".2" strokeDasharray="2 5" />
          </g>
        </g>

        <g className={styles.moonLayer}>
          <circle cx="0" cy="0" r="83" fill="var(--scene-moon)" opacity=".1" />
          <circle cx="0" cy="0" r="68" fill="none" stroke="var(--scene-moon)" strokeWidth=".9" strokeDasharray="1 8" opacity=".7" />
          <g className={styles.moon}>
            <circle r="47" fill="var(--scene-moon)" />
            <path d="M-24-18c9-9 23-12 35-6M-12 20c8 6 19 7 28 2M-28 8c3 8 10 14 19 16" fill="none" stroke="var(--scene-moon-detail)" strokeWidth=".9" opacity=".32" strokeLinecap="round" />
            <circle cx="19" cy="-20" r="11" fill="none" stroke="var(--scene-moon-detail)" strokeWidth=".8" opacity=".26" />
            <circle cx="-19" cy="23" r="7" fill="none" stroke="var(--scene-moon-detail)" strokeWidth=".8" opacity=".26" />
          </g>
        </g>
      </g>

      <g className={`${styles.layer} ${styles.layerClouds}`} data-layer="clouds">
        {CLOUDS.map((cloud, index) => (
          <g key={index} transform={`translate(${index === 0 ? 42 : index === 1 ? 392 : 224} ${cloud.y})`}>
            <g className={cloud.className}>
              <path d={cloud.d} fill="var(--scene-cloud)" />
              <path d={cloud.d} fill="url(#dl-hatch-fine)" opacity=".32" />
              <path d={`M${index === 0 ? 44 : 36} 24h54`} stroke="var(--scene-cloud-detail)" strokeWidth=".8" opacity=".4" />
            </g>
          </g>
        ))}
        <g className={styles.birds}>
          <g className={`${styles.bird} ${styles.birdOne}`}>
            <path d="M0 0q14-11 27-2q13-10 28-1" fill="none" stroke="var(--scene-bird)" strokeWidth="3.6" strokeLinecap="round" />
          </g>
          <g className={`${styles.bird} ${styles.birdTwo}`}>
            <path d="M0 0q10-8 19-1q10-8 21-1" fill="none" stroke="var(--scene-bird)" strokeWidth="2.9" strokeLinecap="round" />
          </g>
          <g className={`${styles.bird} ${styles.birdThree}`}>
            <path d="M0 0q8-6 16-1q8-6 17-1" fill="none" stroke="var(--scene-bird)" strokeWidth="2.4" strokeLinecap="round" />
          </g>
        </g>
      </g>

      <g className={`${styles.layer} ${styles.layerFar}`} data-layer="far">
        <path d="M0 330L70 268 116 300 172 235 228 296 292 260 352 310 430 242 492 290 548 252 640 310V640H0Z" fill="var(--scene-mountain)" />
        <path d="M0 330L70 268 116 300 172 235 228 296 292 260 352 310 430 242 492 290 548 252 640 310V640H0Z" fill="url(#dl-hillside)" opacity=".5" />
        <path d="M0 350Q90 312 164 338T314 334Q410 304 486 336T640 322V640H0Z" fill="var(--scene-hill)" />
        <path d="M0 350Q90 312 164 338T314 334Q410 304 486 336T640 322V640H0Z" fill="url(#dl-hatch)" opacity=".26" />
        <g className={styles.forestBack}><Firs side="left" /><Firs side="right" /></g>
      </g>

      <g className={`${styles.layer} ${styles.layerMid}`} data-layer="mid">
        <path d="M0 407Q150 343 330 372T640 356V640H0Z" fill="var(--scene-field)" />
        <g fill="none" stroke="var(--scene-ink)" strokeWidth="1.05" opacity=".52">
          {Array.from({ length: 21 }, (_, i) => (
            <path key={i} d={`M0 ${389 + i * 7.5}Q155 ${328 + i * 7.5} 328 ${359 + i * 7.5}T640 ${344 + i * 7.5}`} />
          ))}
        </g>
        <path d="M0 474Q82 430 162 441T332 474Q464 424 640 444V640H0Z" fill="var(--scene-field-low)" />
        <g fill="none" stroke="var(--scene-ink)" strokeWidth="1.2" opacity=".5">
          {Array.from({ length: 14 }, (_, i) => (
            <path key={i} d={`M0 ${462 + i * 8}Q94 ${420 + i * 8} 176 ${432 + i * 8}T388 ${465 + i * 8}Q500 ${424 + i * 8} 640 ${438 + i * 8}`} />
          ))}
        </g>
        <path d="M0 502Q112 456 212 470T430 494Q536 456 640 470V640H0Z" fill="var(--scene-hill)" opacity=".94" />
        <path d="M0 502Q112 456 212 470T430 494Q536 456 640 470V640H0Z" fill="url(#dl-hatch)" opacity=".2" />
      </g>

      <g className={`${styles.layer} ${styles.layerFront}`} data-layer="front">
        <path d="M0 541Q142 510 286 531T640 521V640H0Z" fill="var(--scene-night)" />
        <path d="M0 541Q142 510 286 531T640 521" fill="none" stroke="var(--scene-rim)" strokeWidth="1.4" opacity=".55" />
        <g stroke="var(--scene-night-ink)" strokeWidth="1.3" fill="none" opacity=".35">
          {Array.from({ length: 22 }, (_, i) => {
            const x = 14 + i * 29;
            const y = 548 + ((i * 11) % 32);
            return <path key={i} d={`M${x} ${y}q4-10 0-18m4 18q6-8 4-14m-8 14q-3-8 1-15`} />;
          })}
        </g>
      </g>
    </svg>
  );
}
