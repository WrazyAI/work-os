import DaylightOtto from "./DaylightOtto";
import { SiteFooter } from "./SiteChrome";
import { WORK_OS_SITE } from "./site";
import shared from "./landing.module.css";
import styles from "./daylight-closing.module.css";

const STARS = [
  [72, 80, 1.4], [142, 44, 1.1], [214, 106, 1.6], [304, 58, 1.1], [372, 130, 1.3],
  [452, 74, 1.6], [536, 42, 1.1], [612, 108, 1.4], [698, 62, 1.2], [766, 138, 1.5],
  [844, 76, 1.1], [930, 46, 1.3], [1020, 98, 1.2], [1104, 54, 1.5], [1188, 118, 1.2],
  [1262, 66, 1.4], [1348, 100, 1.2], [1398, 42, 1.3], [168, 172, 1], [420, 184, 1.2],
  [650, 166, 1], [892, 188, 1.3], [1060, 192, 1], [1236, 170, 1.2], [1382, 196, 1.1],
  [56, 206, 1.1], [320, 216, 1], [776, 226, 1.2], [1004, 232, 1], [1320, 238, 1.1],
] as const;

function Firs() {
  return (
    <>
      {Array.from({ length: 20 }, (_, index) => (
        <use key={`left-${index}`} href="#cl-fir" transform={`translate(${12 + index * 21} ${512 + Math.sin(index * 0.9) * 14 + index * 1.6}) scale(${0.55 + Math.abs(Math.sin(index * 1.6)) * 0.65})`} />
      ))}
      {Array.from({ length: 17 }, (_, index) => (
        <use key={`right-${index}`} href="#cl-fir" transform={`translate(${1396 - index * 21} ${528 + Math.cos(index * 0.8) * 15 + index * 1.7}) scale(${0.55 + Math.abs(Math.cos(index * 1.5)) * 0.6})`} />
      ))}
    </>
  );
}

function ClosingLandscape() {
  return (
    <svg
      className={styles.sceneArt}
      viewBox="0 0 1440 760"
      preserveAspectRatio="xMaxYMax slice"
      aria-hidden="true"
      focusable="false"
    >
      <defs>
        <pattern id="cl-hatch" width="8" height="8" patternUnits="userSpaceOnUse" patternTransform="rotate(34)">
          <path d="M0 0V8" stroke="#9b96e2" strokeWidth="1" opacity=".28" />
        </pattern>
        <pattern id="cl-hillside" width="9" height="9" patternUnits="userSpaceOnUse" patternTransform="rotate(18)">
          <path d="M0 9L9 0" stroke="#b3aff0" strokeWidth="1" opacity=".22" />
        </pattern>
        <path id="cl-fir" d="M0 0h-13l9-15-7 2 8-16-5 2 8-27 8 27-5-2 8 16-7-2 9 15Z" fill="#141334" />
        <radialGradient id="cl-moon-glow" cx="50%" cy="50%" r="50%">
          <stop offset="0" stopColor="#fff6d6" stopOpacity=".2" />
          <stop offset="1" stopColor="#fff6d6" stopOpacity="0" />
        </radialGradient>
      </defs>

      <rect x="0" y="0" width="1440" height="760" fill="#151433" />
      <path d="M0 320Q360 260 720 292T1440 254V760H0Z" fill="#23215c" opacity=".7" />

      <g fill="#fff7dc">
        {STARS.map(([x, y, r], index) => (
          <g key={index}>
            <circle cx={x} cy={y} r={r} opacity={index % 4 === 0 ? .9 : .55} />
            {index % 5 === 0 ? <path d={`M${x - 5} ${y}H${x + 5}M${x} ${y - 5}V${y + 5}`} stroke="#fff7dc" strokeWidth=".7" opacity=".5" /> : null}
          </g>
        ))}
      </g>

      <g transform="translate(1136 154)">
        <circle r="164" fill="url(#cl-moon-glow)" />
        <circle r="91" fill="none" stroke="#fff6d6" strokeWidth="1" strokeDasharray="1.5 8" opacity=".55" />
        <circle r="62" fill="#fff6d6" />
        <path d="M-31-22c11-12 28-16 43-9M-18 25c10 8 24 9 35 3M-36 9c4 10 13 17 24 20" fill="none" stroke="#5c537d" strokeWidth="1" opacity=".35" strokeLinecap="round" />
        <circle cx="22" cy="-25" r="14" fill="none" stroke="#5c537d" strokeWidth=".9" opacity=".28" />
        <circle cx="-24" cy="29" r="9" fill="none" stroke="#5c537d" strokeWidth=".9" opacity=".28" />
      </g>

      <g fill="#605eb0" opacity=".4">
        <path d="M0 174c22-18 54-19 78-6 14-18 45-22 68-9 18-11 44-8 57 9 22 1 38 8 49 21H0Z" transform="translate(164 0)" />
        <path d="M0 160c17-14 43-15 62-5 12-14 36-17 54-7 14-8 34-6 44 7 18 1 30 6 39 16H0Z" transform="translate(706 18) scale(.8)" />
        <path d="M0 186c20-16 49-17 71-6 13-15 40-18 61-8 16-9 39-7 50 8 20 1 35 7 44 18H0Z" transform="translate(1160 14) scale(.7)" />
      </g>

      <path d="M0 434L176 342 304 400 456 310 598 418 756 362 908 426 1080 336 1236 408 1344 364 1440 402V760H0Z" fill="#292764" />
      <path d="M0 434L176 342 304 400 456 310 598 418 756 362 908 426 1080 336 1236 408 1344 364 1440 402V760H0Z" fill="url(#cl-hillside)" />
      <path d="M0 494Q260 424 512 464T1004 450Q1210 426 1440 454V760H0Z" fill="#1b1945" />
      <path d="M0 494Q260 424 512 464T1004 450Q1210 426 1440 454V760H0Z" fill="url(#cl-hatch)" opacity=".5" />
      <Firs />

      <path d="M0 566Q340 518 704 548T1440 524V760H0Z" fill="#222052" />
      <g fill="none" stroke="#8d88d8" strokeWidth="1.2" opacity=".3">
        {Array.from({ length: 13 }, (_, index) => (
          <path key={index} d={`M0 ${552 + index * 8.5}Q340 ${505 + index * 8.5} 704 ${534 + index * 8.5}T1440 ${511 + index * 8.5}`} />
        ))}
      </g>

      <path d="M0 660Q360 612 720 636T1440 618V760H0Z" fill="#0c0b1e" />
      <path d="M0 660Q360 612 720 636T1440 618" fill="none" stroke="#ff8a63" strokeWidth="1.4" opacity=".35" />
      <path d="M74 622Q294 548 512 586T846 584Q972 598 1092 640" fill="none" stroke="#fff6d6" strokeWidth="1.6" strokeDasharray="1 10" strokeLinecap="round" opacity=".42" />
      <g fill="#fff6d6" opacity=".55">
        <circle cx="118" cy="610" r="3" />
        <circle cx="590" cy="580" r="3" />
        <circle cx="902" cy="596" r="3" />
      </g>
      <g fill="none" stroke="#b9b4ee" strokeWidth="1.2" opacity=".2">
        {Array.from({ length: 26 }, (_, index) => {
          const x = 24 + index * 55;
          const y = 662 + ((index * 13) % 40);
          return <path key={index} d={`M${x} ${y}q5-11 0-20m5 20q7-9 4-16m-9 16q-4-8 2-16`} />;
        })}
      </g>
    </svg>
  );
}

export default function DaylightClosing() {
  return (
    <div className={styles.band}>
      <section className={styles.closing} id="take-otto-with-you" aria-labelledby="closing-title">
        <div className={styles.sceneLayer} aria-hidden="true">
          <ClosingLandscape />
        </div>
        <div className={`${shared.shell} ${styles.inner}`} data-motion-reveal>
          <div className={styles.copy}>
            <p className={`${shared.eyebrow} ${styles.eyebrow}`}>
              <span className={`${shared.eyebrowDot} ${styles.limeDot}`} aria-hidden="true" />
              07 / Take Otto with you
            </p>
            <h2 id="closing-title">Take <em>Otto</em> with you.</h2>
            <p className={styles.lede}>
              A calmer workday, from your first plan to your final report. Bring Otto to your desktop and keep the thread.
            </p>
            <div className={styles.actions}>
              <a className={styles.cta} href={WORK_OS_SITE.downloads}>
                Get Work OS <span aria-hidden="true">↓</span>
              </a>
              <a className={styles.under} href={WORK_OS_SITE.workspace}>
                Open workspace <span aria-hidden="true">↗</span>
              </a>
            </div>
            <p className={styles.note}>Available for Windows and macOS · Stable and Nightly builds on the downloads page.</p>
          </div>
        </div>
        <div className={styles.ottoStage} data-scroll-parallax data-scroll-from="3" data-scroll-to="-3">
          <DaylightOtto mood="evening" label="Say good evening to Otto" />
        </div>
      </section>
      <SiteFooter tone="daylight" />
    </div>
  );
}
