"use client";

import { useRef, useState, type CSSProperties } from "react";
import type { Tutorial } from "@/modules/work-os/tutorials";
import { useLandingMotion } from "./LandingMotion";
import { lightAt, SCENE, SCENE_PALETTES, SCENE_PATHS, STILL } from "./lesson-scene";
import { lessonParts, lessonStills, momentOf } from "./lessons";
import styles from "./lesson-cover.module.css";

const percent = (value: number, of: number) => `${(value / of) * 100}%`;
const PLACE: CSSProperties = {
  left: percent(STILL.x, SCENE.width),
  top: percent(STILL.y, SCENE.height),
  width: percent(STILL.width, SCENE.width),
  height: percent(STILL.height, SCENE.height),
};

/** A lesson's plate: its time of day with a real frame from its film. Moving a
 * mouse across it leafs through the film's parts while the light moves on, unless
 * motion is paused. */
export default function LessonCover({ tutorial, eager = false }: { tutorial: Tutorial; eager?: boolean }) {
  const { paused, reduced } = useLandingMotion();
  const [frame, setFrame] = useState<number | null>(null);
  const box = useRef<DOMRect | null>(null);
  const moment = momentOf(tutorial.slug);
  const palette = SCENE_PALETTES[moment.id];
  const stills = lessonStills(tutorial);
  const parts = lessonParts(tutorial);
  const drift = frame === null || stills.frames < 2 || paused || reduced ? 0 : (frame / (stills.frames - 1) - 0.5) * 0.16;
  const light = lightAt(moment.arc + drift);

  return (
    <span
      className={styles.cover}
      style={{ background: palette.sky }}
      aria-hidden="true"
      onPointerEnter={(event) => { box.current = event.currentTarget.getBoundingClientRect(); }}
      onPointerMove={(event) => {
        if (event.pointerType !== "mouse" || !box.current || stills.frames < 2) return;
        const across = (event.clientX - box.current.left) / box.current.width;
        setFrame(Math.max(0, Math.min(stills.frames - 1, Math.floor(across * stills.frames))));
      }}
      onPointerLeave={() => { setFrame(null); box.current = null; }}
    >
      <svg className={styles.scene} viewBox={`0 0 ${SCENE.width} ${SCENE.height}`} focusable="false">
        <g className={styles.light} style={{ transform: `translate(${light.x}px, ${light.y}px)` }} fill={palette.light}>
          {palette.moon ? (
            <circle r="96" />
          ) : (
            <>
              {Array.from({ length: 28 }, (_, index) => (
                <path key={index} d={index % 2 ? "M-6 -102 0 -140 6 -102Z" : "M-7 -102 0 -168 7 -102Z"} transform={`rotate(${(index * 360) / 28})`} />
              ))}
              <circle r="96" />
            </>
          )}
        </g>
        <path d={SCENE_PATHS.far} fill={palette.far} />
        <path d={SCENE_PATHS.near} fill={palette.near} />
        <g fill="none" stroke={palette.line} strokeWidth="2.5" opacity=".5">
          {SCENE_PATHS.contours.map((path) => <path key={path} d={path} />)}
        </g>
      </svg>
      <span className={styles.still} style={PLACE}>
        {/* The frames are small, fixed-size files made for this plate. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={stills.cover} alt="" width={960} height={600} loading={eager ? "eager" : "lazy"} decoding="async" />
        {frame !== null ? (
          <span
            className={styles.strip}
            style={{
              backgroundImage: `url(${stills.strip})`,
              backgroundSize: `${stills.frames * 100}% 100%`,
              backgroundPosition: `${(frame / (stills.frames - 1)) * 100}% 0`,
            }}
          />
        ) : null}
      </span>
      {frame !== null ? <span className={styles.caption}>{parts[frame]?.title}</span> : null}
    </span>
  );
}
