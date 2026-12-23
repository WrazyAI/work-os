import type { CSSProperties, ReactNode } from "react";
import type { MascotMoment, MascotPose, MascotRendererProps } from "./mascotTypes";
import { STUDIO_PALETTES, studioOttoPalette } from "./studioOttoPalette";
import "./studio-otto.css";

const VIEWBOX = { full: "0 0 160 180", head: "-1 1 162 118" } as const;

/** Same scale as the head crop, with room above for the pompom. */
const WINTER_HEAD = "-1 -28 162 161";

/** Ink cartoon paint: one outline, one flat body colour, one shadow tone. */
const INK = "#191b16";
const IVORY = "#fffdf4";
const SHADE = "#dcd8c8";
const COAL = "#4a5254";
const CLOTH = "#4d5963";
const CLOTH_LIGHT = "#7b8994";
const BRASS = "#d9b765";
const KNIT = "#b8323f";
const KNIT_SHADE = "#8e2331";
const outline = { stroke: INK, strokeWidth: 4, strokeLinejoin: "round" } as const;

const HEAD = "M44 10Q80 4 116 10Q144 15 147 44Q149 64 146 82Q142 107 116 110Q80 115 44 110Q18 107 14 82Q11 64 13 44Q16 15 44 10Z";
const HEAD_SHADE = "M147 44Q149 64 146 82Q142 107 116 110Q80 115 44 110Q26 108 18 95Q50 104 92 101Q132 97 137 62Q139 38 126 13Q144 20 147 44Z";
const SCREEN = "M50 26Q80 22 110 26Q129 29 130 46Q131 62 129 78Q127 94 110 96Q80 100 50 96Q33 94 31 78Q29 62 30 46Q31 29 50 26Z";
const BODY = "M63 106Q80 103 97 106Q109 112 112 136Q114 154 101 158Q80 163 59 158Q46 154 48 136Q51 112 63 106Z";
const BODY_SHADE = "M112 136Q114 154 101 158Q80 163 59 158Q52 156 50 151Q75 156 91 149Q102 142 101 109Q110 116 112 136Z";

/** The mouth while Otto reads: one shape that steps between closed and open, so
 * the figure looks like it is the one talking rather than a player playing.
 * Drawn only on the resting face — a working or alerting pose keeps its own
 * glyphs, and the bubble's dots carry the reading state there. */
function SpeakingMouth() {
  return <path className="studio-speak-mouth" d="M74 77h12q6 0 6 6t-6 6H74q-6 0-6-6t6-6Z" />;
}

function Eyes({ left, right }: { left: string; right: string }) {
  return <>
    <path className="studio-eye eye-left" d={left} />
    <path className="studio-eye eye-right" d={right} />
  </>;
}

/** Terminal glyphs are paths, not font-dependent text or an image of a face.
 * Otto keeps his eyes in every pose; the mouth and brows carry the state. */
function TerminalFace({ pose, speaking, moment }: { pose: MascotPose; speaking: boolean; moment: MascotMoment | null }) {
  if (moment === "lift") {
    return <g className="studio-terminal-lifted">
      <Eyes left="M57 49v17" right="M103 49v17" />
      <circle cx="80" cy="84" r="5" />
    </g>;
  }
  if (moment === "greet" || moment === "farewell") {
    return <g className="studio-terminal-greeting">
      <path d="M48 62q9-15 18 0M94 62q9-15 18 0M69 77q11 13 22 0" />
    </g>;
  }
  switch (pose) {
    case "think":
      return <g className="studio-terminal-working">
        <Eyes left="M57 56v8" right="M103 56v8" />
        <g className="studio-dot-fill">
          <circle className="studio-dot dot-1" cx="69" cy="84" r="3.4" />
          <circle className="studio-dot dot-2" cx="80" cy="84" r="3.4" />
          <circle className="studio-dot dot-3" cx="91" cy="84" r="3.4" />
        </g>
      </g>;
    case "alert":
      return <g className="studio-terminal-question">
        <Eyes left="M50 48v17" right="M110 48v17" />
        <path className="studio-question" d="M72 56c0-11 16-11 16 0 0 7-8 6-8 14M80 82v.1" />
      </g>;
    case "celebrate":
      return <g className="studio-terminal-ready">
        <path d="M48 62q9-15 18 0M94 62q9-15 18 0M69 77q11 13 22 0" />
        <g className="studio-cheeks">
          <ellipse cx="47" cy="76" rx="6" ry="3.5" /><ellipse cx="113" cy="76" rx="6" ry="3.5" />
        </g>
      </g>;
    case "recover":
      return <g className="studio-terminal-error">
        <Eyes left="M57 63v5" right="M103 63v5" />
        <path d="m48 53 14-7m50 7-14-7M69 87q5.5-8 11 0t11 0" />
      </g>;
    case "sleep":
    case "rest":
      return <g className="studio-terminal-rest">
        <path d="M48 59q9 7 18 0M94 59q9 7 18 0M75 82h10" />
      </g>;
    default:
      return <g className="studio-terminal-idle">
        <Eyes left="M57 50v13" right="M103 50v13" />
        {speaking ? <SpeakingMouth /> : <>
          <path className="studio-prompt" d="m73 77 7 6-7 6" />
          <path className="studio-cursor" d="M85 89h8" />
        </>}
      </g>;
  }
}

/** Two joints: the upper arm turns at the shoulder and carries the forearm.
 * The outline is laid under both parts so the elbow never shows a seam. */
function Arm({ side }: { side: "left" | "right" }) {
  const x = side === "left" ? 55 : 105;
  const limb = (from: number, length: number, stroke: string, width: number) =>
    <path d={`M${x} ${from}v${length}`} stroke={stroke} strokeWidth={width} strokeLinecap="round" fill="none" />;
  return <g className={`studio-arm studio-arm-${side}`}>
    <g className="studio-upper">
      {limb(121, 12, INK, 19)}
      <g className="studio-fore">
        {limb(133, 9, INK, 19)}
        <circle cx={x} cy="147" r="8" fill={COAL} {...outline} />
        {limb(133, 7, IVORY, 12)}
        <g className="studio-admin-accessory studio-admin-sleeve" aria-hidden="true">{limb(133, 3, CLOTH, 12)}</g>
      </g>
      {limb(121, 12, IVORY, 12)}
      <g className="studio-admin-accessory studio-admin-sleeve" aria-hidden="true">{limb(121, 12, CLOTH, 12)}</g>
    </g>
  </g>;
}

function Prop({ className, fill, children }: { className: string; fill: string; children: ReactNode }) {
  return <g className={className}>
    <path d="M55 130h50q4 0 3 4l-4 18q-1 4-5 4H61q-4 0-5-4l-4-18q-1-4 3-4Z" fill={fill} {...outline} strokeWidth="3.5" />
    {children}
  </g>;
}

/** Winter: a knitted beanie pulled down to the screen, clear of the headphones. */
function Beanie() {
  return <g className="studio-winter studio-beanie" aria-hidden="true">
    <path d="M37 11Q40-14 80-15Q120-14 123 11Q80 2 37 11Z" fill={KNIT} />
    <path d="M123 11Q120-14 80-15Q108-9 107 8Q116 9 123 11Z" fill={KNIT_SHADE} />
    <path d="M57 4Q59-7 66-12M80 3V-12M103 4Q101-7 94-12" stroke={KNIT_SHADE} strokeWidth="2.6" strokeLinecap="round" fill="none" />
    <path d="M37 11Q40-14 80-15Q120-14 123 11Q80 2 37 11Z" fill="none" {...outline} />
    <path d="M27 21Q25 11 36 8.5Q80-1 124 8.5Q135 11 133 21Q132 27 125 25.5Q80 17 35 25.5Q28 27 27 21Z" fill={IVORY} {...outline} />
    <path d="M42 12.5l1 7M54.5 10l.7 7M67 8.7l.4 7M80 8.3v7M93 8.7l-.4 7M105.5 10l-.7 7M118 12.5l-1 7" stroke="#bdb8a6" strokeWidth="2.6" strokeLinecap="round" fill="none" />
    <circle cx="80" cy="-17" r="8" fill={IVORY} {...outline} strokeWidth="3.5" />
    <path d="M77-20l2 2M83-18l-1 2.5" stroke="#bdb8a6" strokeWidth="2.2" strokeLinecap="round" />
  </g>;
}

/** Winter: a scarf tucked under the chin. The full figure shows one short tail
 * on his left, leaving the chest light clear. */
function Scarf({ full }: { full: boolean }) {
  if (!full) return <path className="studio-winter studio-scarf" d="M46 104Q80 120 114 104L120 117Q80 135 40 117Z" fill={KNIT} {...outline} aria-hidden="true" />;
  return <g className="studio-winter studio-scarf" aria-hidden="true">
    <path d="M62 117 76 120 75 147 60 145Z" fill={KNIT} {...outline} strokeWidth="3.5" />
    <path d="m62.5 133 11.5 1.5" stroke={IVORY} strokeWidth="4.5" />
    <path d="m64 146-.5 4.5M69.5 147v4.5M74 147.5v4" stroke={INK} strokeWidth="2.6" strokeLinecap="round" />
    <path d="M55 105Q80 116 105 105Q111 111 106 118Q80 127 54 118Q49 111 55 105Z" fill={KNIT} {...outline} strokeWidth="3.5" />
    <path d="m86 113.5 2 8M97 111l3 7" stroke={IVORY} strokeWidth="4" strokeLinecap="round" />
  </g>;
}

/** Studio Otto: a big friendly monitor head on a small ink-outlined body.
 * Local SVG renderer; no network, random values, timers, or animation runtime.
 * Full/head crops share identity but the mark omits limbs, props and motion. */
export function StudioOtto({
  pose = "idle", tone = "signal", crop = "full", mode = "employee", attireTransition = null,
  className = "", style, ariaLabel, speaking = false, moment = null, live = false, winter = false,
}: MascotRendererProps) {
  const full = crop === "full";
  const shown = full ? moment : null;
  const palette = studioOttoPalette(pose);
  const colors = STUDIO_PALETTES[palette];
  const artStyle = {
    "--studio-phosphor": colors.phosphor,
    "--studio-accent": colors.accent,
    ...style,
  } as CSSProperties;

  return <svg xmlns="http://www.w3.org/2000/svg"
    className={`studio-otto${className ? ` ${className}` : ""}`}
    data-pose={pose} data-tone={tone} data-crop={crop} data-palette={palette}
    data-speaking={speaking ? "true" : undefined}
    data-moment={shown ?? undefined} data-live={live ? "true" : undefined}
    data-mode={mode} data-attire-transition={attireTransition ?? undefined}
    data-winter={winter ? "true" : undefined}
    viewBox={winter && !full ? WINTER_HEAD : VIEWBOX[crop]} style={artStyle} role="img" focusable="false"
    aria-label={ariaLabel ?? `Studio Otto, ${pose === "rest" ? "on break" : pose}${tone === "late" ? ", late start" : ""}`}>
    {full && <ellipse className="studio-shadow" cx="80" cy="174" rx="38" ry="4.5" fill="#101510" fillOpacity=".2" />}
    <g className="studio-rig"><g className="studio-breath">
      {full && <g className="studio-chassis">
        <path className="studio-leg studio-leg-left" d="M57 153h16q4 0 4 6v7q0 5-5 5H53q-6 0-5-6 1-9 9-12Z" fill={COAL} {...outline} />
        <path className="studio-leg studio-leg-right" d="M103 153H87q-4 0-4 6v7q0 5 5 5h19q6 0 5-6-1-9-9-12Z" fill={COAL} {...outline} />
        <path d={BODY} fill={IVORY} />
        <path d={BODY_SHADE} fill={SHADE} />
        <path d="M61 126h15M61 133h15" stroke={INK} strokeWidth="3.2" strokeLinecap="round" />
        <circle cx="92" cy="130" r="8" fill={INK} />
        <circle className="studio-power" cx="92" cy="130" r="4.8" fill="var(--studio-phosphor)" />
        {/* Nested tailoring transforms never replace the body or arm pose rig. */}
        <g className="studio-admin-accessory studio-admin-blazer" aria-hidden="true">
          <g className="studio-blazer-panel studio-blazer-left">
            <path d="M63 106 73 105 68 122 68 160 59 158Q46 154 48 136Q51 112 63 106Z" fill={CLOTH} />
            <path className="studio-admin-lapel" d="m62 107 12-2-6 20-7-7 3-3-4-3Z" fill={CLOTH_LIGHT} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
            {/* The scarf hangs over the pocket. */}
            {!winter && <path className="studio-admin-pocket" d="m57 143 1-7 3 3 4-3v7Z" fill="#a8f15b" stroke={INK} strokeWidth="1.2" strokeLinejoin="round" />}
            <circle className="studio-admin-pin" cx="68" cy="114" r="2.2" fill={BRASS} />
          </g>
          <g className="studio-blazer-panel studio-blazer-right">
            <path d="m88 105 9 1q12 6 15 30 2 18-11 22l-2-34Z" fill={CLOTH} />
            <path className="studio-admin-lapel" d="m98 107-12-2 9 19 7-6-3-3 4-3Z" fill={CLOTH_LIGHT} stroke={INK} strokeWidth="1.6" strokeLinejoin="round" />
          </g>
        </g>
        <path d={BODY} fill="none" {...outline} />
        {winter && <Scarf full />}
      </g>}

      <g className="studio-head">
        {!full && <g className="studio-admin-accessory studio-admin-collar" aria-hidden="true">
          <path d="m52 107 28 11-19 8-14-14Zm56 0-28 11 19 8 14-14Z" fill={CLOTH} stroke={INK} strokeWidth="2" />
        </g>}
        {!full && winter && <Scarf full={false} />}
        <rect x="3" y="38" width="17" height="46" rx="8.5" fill={COAL} {...outline} />
        <rect x="140" y="38" width="17" height="46" rx="8.5" fill={COAL} {...outline} />
        <path d="M8 54v14M152 54v14" stroke="var(--studio-accent)" strokeWidth="3" strokeLinecap="round" />
        <path d={HEAD} fill={IVORY} />
        <path d={HEAD_SHADE} fill={SHADE} />
        <path d={HEAD} fill="none" {...outline} />
        {winter && <Beanie />}
        <path d={SCREEN} fill={INK} />
        <path d="M39 46Q40 35 53 34" stroke="#fff" strokeOpacity=".28" strokeWidth="4" strokeLinecap="round" fill="none" />
        <g className="studio-glance"><g className="studio-gaze">
          {/* Keyed so a new face opens like the second half of a blink. */}
          <g className="studio-face" key={shown ?? pose}>
            <TerminalFace pose={pose} speaking={speaking} moment={shown} />
          </g>
        </g></g>
        <g className="studio-admin-accessory studio-admin-specs" aria-hidden="true" fill="none" stroke={BRASS} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
          <path d="m37 50-9-3m95 3 9-3" />
          <rect x="37" y="40" width="39" height="34" rx="12" />
          <rect x="84" y="40" width="39" height="34" rx="12" />
          <path d="M76 52q4-5 8 0" />
        </g>
      </g>

      {full && pose === "think" && <Prop className="studio-taskpad" fill="#2a3234">
        <path d="M66 139h20M66 146h12" stroke="var(--studio-phosphor)" strokeWidth="3" strokeLinecap="round" />
      </Prop>}
      {full && shown === "recap" && <Prop className="studio-sheet" fill="#fff">
        <path d="M67 139h26M67 146h16" stroke="#8a8f86" strokeWidth="3" strokeLinecap="round" />
      </Prop>}
      {full && <><Arm side="left" /><Arm side="right" /></>}

      {full && !shown && pose === "rest" && <g className="studio-break-clock" aria-hidden="true">
        <circle cx="144" cy="17" r="13" />
        <path className="studio-break-clock-hands" d="M144 9v8l6 4" />
        <circle className="studio-break-clock-pin" cx="144" cy="17" r="1.6" />
      </g>}
      {full && !shown && pose === "sleep" && <g className="studio-sleep-zs" aria-hidden="true">
        <path className="studio-sleep-z z-1" d="M132 22h9l-9 10h9" />
        <path className="studio-sleep-z z-2" d="M142 6h11l-11 12h11" />
        <path className="studio-sleep-z z-3" d="M152-12h13l-13 14h13" />
      </g>}
      {full && tone === "late" && <g className="studio-late" aria-hidden="true">
        <circle cx="139" cy="101" r="11" fill={IVORY} stroke={INK} strokeWidth="3" />
        <path d="M139 95v6l4 2.5" stroke="#c94e43" strokeWidth="2.8" fill="none" strokeLinecap="round" />
      </g>}
    </g></g>
  </svg>;
}
