import type { CSSProperties } from "react";
import styles from "./sun-arc.module.css";

const CX = 120;
const CY = 104;
const R = 88;

function point(progress: number, radius = R) {
  const angle = Math.PI * (1 - progress);
  return { x: CX + Math.cos(angle) * radius, y: CY - Math.sin(angle) * radius };
}

/**
 * The site's place marker: a printed sundial whose sun sits where you are.
 * It carries time of day in the lesson library, playback in a lesson and
 * finished steps in an install guide. Always decorative: the same position is
 * stated in text beside it.
 */
export default function SunArc({
  progress,
  marks = [],
  className,
}: {
  progress: number;
  /** Positions along the arc, 0–1. */
  marks?: readonly number[];
  className?: string;
}) {
  const at = Math.max(0, Math.min(1, progress));
  const night = at > 0.86;
  return (
    <svg
      className={`${styles.arc} ${className ?? ""}`}
      viewBox="0 0 240 128"
      aria-hidden="true"
      focusable="false"
      data-night={night ? "true" : "false"}
      style={{ "--arc-turn": `${(at * 180).toFixed(2)}deg` } as CSSProperties}
    >
      <path className={styles.track} d={`M${CX - R} ${CY}A${R} ${R} 0 0 1 ${CX + R} ${CY}`} pathLength={1} />
      <path
        className={styles.travelled}
        d={`M${CX - R} ${CY}A${R} ${R} 0 0 1 ${CX + R} ${CY}`}
        pathLength={1}
        style={{ strokeDashoffset: 1 - at }}
      />
      {marks.map((mark) => {
        const inner = point(mark, R - 5);
        const outer = point(mark, R + 5);
        return (
          <path
            key={mark}
            className={styles.mark}
            d={`M${inner.x.toFixed(2)} ${inner.y.toFixed(2)}L${outer.x.toFixed(2)} ${outer.y.toFixed(2)}`}
          />
        );
      })}
      <g className={styles.orbit}>
        <g className={styles.body} transform={`translate(${CX - R} ${CY})`}>
          <g className={styles.sun}>
            {Array.from({ length: 16 }, (_, index) => (
              <path key={index} d="M-1.5 -13 0 -20 1.5 -13Z" transform={`rotate(${index * 22.5})`} />
            ))}
            <circle r="11" />
          </g>
          <g className={styles.moon}>
            <circle r="11.5" />
            <path d="M-6-4c3-3 7-3 10-1M-3 5c2 2 5 2 7 0" />
          </g>
        </g>
      </g>
      <g className={styles.ground}>
        <path d={`M6 ${CY}H234`} />
        <path d="M16 110q52-7 104-1t104-2M30 117q46-6 92-1t88-1M58 124q34-4 66 0t58-1" />
      </g>
    </svg>
  );
}
