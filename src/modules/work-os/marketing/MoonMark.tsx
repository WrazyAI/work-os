import styles from "./downloads.module.css";

/** Night scene for the Nightly channel: the same print as the landing's
 * closing, reduced to a moon, its orbit and a few stars. */
export default function MoonMark() {
  return (
    <svg className={styles.moon} viewBox="0 0 420 340" aria-hidden="true" focusable="false">
      <g fill="none" stroke="#8d88d8">
        <circle cx="214" cy="164" r="118" strokeDasharray="1.5 9" strokeLinecap="round" strokeWidth="1.6" />
        <circle cx="214" cy="164" r="150" strokeWidth=".8" opacity=".5" />
      </g>
      <circle cx="214" cy="164" r="82" fill="#fff6d6" />
      <g fill="none" stroke="#5c537d" strokeLinecap="round" opacity=".42">
        <path d="M172 134c15-17 38-22 58-13M190 198c13 10 32 12 47 4M166 176c5 13 17 23 32 27" />
        <circle cx="244" cy="132" r="18" />
        <circle cx="182" cy="203" r="11" />
        <circle cx="252" cy="196" r="7" />
      </g>
      <g className={styles.satellite}>
        <circle cx="96" cy="164" r="7" fill="#d2fc64" />
      </g>
      <g fill="#fff7dc">
        {[[36, 60, 1.8], [84, 30, 1.2], [332, 28, 1.6], [386, 92, 1.3], [22, 214, 1.3], [398, 236, 1.8], [330, 312, 1.2], [92, 300, 1.6]].map(([x, y, r]) => (
          <g key={`${x}-${y}`}>
            <circle cx={x} cy={y} r={r} />
            {r > 1.5 ? <path d={`M${x - 6} ${y}h12M${x} ${y - 6}v12`} stroke="#fff7dc" strokeWidth=".8" opacity=".6" /> : null}
          </g>
        ))}
      </g>
    </svg>
  );
}
