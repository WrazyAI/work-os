"use client";
import { createContext, memo, useContext, useMemo, type CSSProperties, type ReactNode } from "react";
import {
  PORTRAIT_PALETTES,
  type PersonPhotos, type PortraitAppearance, type PortraitConfig, type PortraitDirectory,
} from "../portrait";

/* --- Artwork ------------------------------------------------------------- */

const LINE = "#1b1c17";
const PALE = "#fff9ed";

const HAIR: Record<PortraitAppearance["hair"], string> = {
  Curls: "M31 54Q15 7 58 9Q103 3 89 53Q77 48 67 25Q58 40 34 42Z",
  Crop: "M30 53V28Q31 11 55 11H66Q91 11 90 28V51L82 33Q59 29 38 33Z",
  Sweep: "M31 53Q20 35 28 17L38 21Q64 -5 93 17L88 20Q99 28 87 52L81 32Q53 42 38 32Z",
  Bob: "M31 53Q16 9 60 9Q101 9 89 53L82 36H62L58 28L55 36H36Z",
  Long: "M30 55Q18 11 59 8Q102 7 90 55Q70 39 62 23Q53 41 30 55Z",
  Bun: "M31 53Q14 18 45 16Q78 -5 92 26L87 53L79 32Q51 48 37 31Z",
  Coils: "M30 48Q17 42 26 30Q23 17 38 18Q41 6 55 12Q66 1 75 13Q90 9 92 25Q105 40 87 46L83 34Q77 42 66 34Q60 43 47 35Q39 44 33 37Z",
  Bald: "",
};
const JAW: Record<PortraitAppearance["face"], string> = {
  Oval: "Q40 82 61 82Q81 82 86 64",
  Square: "L39 77Q60 88 81 77L86 64",
  Round: "C34 91 86 91 86 64",
};
const CURLS = Array.from({ length: 11 }, (_, index) => ({
  cx: (60 + 31 * Math.cos(index * 0.57)).toFixed(2),
  cy: (48 + 28 * Math.sin(index * 0.57)).toFixed(2),
}));

const luminance = (hex: string) => [1, 3, 5].reduce((total, at, index) => {
  const channel = parseInt(hex.slice(at, at + 2), 16) / 255;
  return total + (channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4) * [0.2126, 0.7152, 0.0722][index];
}, 0);
/** Two flat colours that would read as one shape and need a drawn edge. */
const blends = (left: string, right: string) => {
  const [low, high] = [luminance(left), luminance(right)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05) < 1.45;
};
const EDGE = { stroke: LINE, strokeOpacity: 0.42, strokeWidth: 1.6, strokeLinejoin: "round" } as const;

/** The illustrated head and shoulders on a transparent ground. Everything is
 * drawn from the validated keys: no stored markup reaches the page. */
export const PortraitArt = memo(function PortraitArt({ value, className, style }: {
  value: PortraitConfig; className?: string; style?: CSSProperties;
}) {
  const skin = PORTRAIT_PALETTES.skin[value.skin];
  const hair = PORTRAIT_PALETTES.ink[value.ink];
  const deepSkin = value.skin === "walnut" || value.skin === "chestnut";
  const deepHair = ["black", "espresso", "brown", "plum"].includes(value.ink);
  // A full beard sits behind the mouth; a goatee sits below it, on skin. Teeth
  // already stand out, so a grin always keeps its drawn outline.
  const paleMouth = value.smile !== "Grin" && (value.beard === "Full" ? deepHair : deepSkin);
  const paper = PORTRAIT_PALETTES.paper[value.paper];
  const shirt = PORTRAIT_PALETTES.shirt[value.shirt];
  const hairEdge = blends(hair, paper) || blends(hair, skin) ? EDGE : undefined;
  return (
    <svg viewBox="0 0 120 116" aria-hidden="true" focusable="false" className={className} style={{ display: "block", width: "100%", ...style }}>
      {[...(hairEdge ? [{ ...EDGE, strokeWidth: 3.2 }] : []), {}].map((edge, index) => (
        <g key={index} fill={hair} {...edge}>
          {(value.hair === "Long" || value.hair === "Curls") && <path d="M20 99Q9 7 60 7Q108 7 103 99Z" />}
          {value.hair === "Bob" && <path d="M19 71Q13 8 60 8Q106 8 101 71Z" />}
          {value.hair === "Curls" && CURLS.map((curl) => <circle key={`${curl.cx}:${curl.cy}`} r="17" {...curl} />)}
          {value.hair === "Bun" && <circle cx="75" cy="17" r="16" />}
        </g>
      ))}
      <path fill={shirt} {...(blends(shirt, paper) ? EDGE : undefined)} d="M5 118Q6 92 46 84H74Q114 91 115 118Z" />
      <path d="M40 87Q60 111 80 87" fill="none" stroke={value.shirt === "cream" ? LINE : "#fffdeb"} strokeWidth="3" />
      <path fill={skin} stroke={LINE} strokeWidth="1.8" d="M48 72V85Q60 100 72 85V72" />
      <path fill={LINE} d="M48 71H73V79L48 85Z" />
      <g transform="rotate(-5 60 51)">
        <path fill={skin} stroke={LINE} strokeWidth="1.8" d={`M32 48C17 38 19 66 34 64${JAW[value.face]}C102 64 101 39 88 48V38Q86 15 60 15Q32 15 32 43Z`} />
        {value.hair !== "Bald" && <path fill={hair} {...hairEdge} d={HAIR[value.hair]} />}
        {value.beard === "Full" && <path fill={hair} {...(blends(hair, skin) ? EDGE : undefined)} d="M33 51Q38 69 50 65Q60 59 70 65Q81 70 87 51Q86 84 60 84Q33 82 33 51" />}
        {value.beard === "Moustache" && <path fill={hair} {...(blends(hair, skin) ? EDGE : undefined)} d="M46 66Q60 56 74 66Q67 68 60 65Q53 68 46 66" />}
        {value.beard === "Goatee" && <path fill={hair} {...(blends(hair, skin) ? EDGE : undefined)} d="M48 73Q60 82 72 73L70 82Q60 90 50 82Z" />}
        {/* Clear lenses are tinted behind the eyes so dark frames read on deep skin. */}
        {(value.glasses === "Round" || value.glasses === "Square") && (
          <g fill="#fff" fillOpacity={deepSkin ? 0.22 : 0.3}>
            {[46, 74].map((x) => value.glasses === "Round"
              ? <circle key={x} cx={x} cy="54" r="11" />
              : <rect key={x} x={x - 11} y="46" width="22" height="16" rx="5" />)}
          </g>
        )}
        <g fill="none" stroke={LINE} strokeWidth="2" strokeLinecap="round">
          <path d="M41 45q5 -3 10 -1M68 44q6 -3 11 1M60 53l-3 7 5 1" />
          <path d="M46 52v2M74 52v2" strokeWidth="4" />
          <path
            d={value.smile === "Smile" ? "M52 69q8 7 16 -1" : value.smile === "Grin" ? "M51 68Q60 82 69 68Z" : "M55 70h10"}
            stroke={paleMouth ? PALE : LINE}
            fill={value.smile === "Grin" ? "white" : "none"}
          />
          {value.glasses !== "None" && <path d="M57 54h6M35 52l-6 -3m56 3 6 -3" />}
          {[46, 74].map((x) => (
            <g key={x} transform={`translate(${x} 54)`}>
              {value.glasses === "Round" && <circle r="11" />}
              {value.glasses === "Square" && <rect x="-11" y="-8" width="22" height="16" rx="5" />}
              {value.glasses === "Sun" && <rect x="-11" y="-8" width="22" height="16" rx="5" fill={LINE} />}
              {value.glasses === "Sun" && <path d="M-6 -3l4 -1.5" stroke={PALE} strokeWidth="1.6" strokeOpacity="0.7" />}
              {value.earrings !== "None" && (
                <g transform={`translate(${x === 46 ? -17 : 17} 8)`}>
                  {/* The dark pass keeps gold visible on light skin, hair, and paper. */}
                  {[{ stroke: LINE, grow: 2 }, { stroke: "#ffdb58", grow: 0 }].map(({ stroke, grow }) => (
                    <g key={stroke} stroke={stroke}>
                      {value.earrings === "Studs" && <circle r="1.7" fill="white" strokeWidth={2 + grow} />}
                      {value.earrings === "Hoops" && <circle cy="5" r="5" strokeWidth={3 + grow} />}
                      {value.earrings === "Drops" && <path d="M0 0v7" strokeWidth={4 + grow} />}
                    </g>
                  ))}
                </g>
              )}
            </g>
          ))}
        </g>
      </g>
    </svg>
  );
});

/** The circular avatar. It fills whatever box its host gives it, so every
 * existing avatar size and position is kept. */
export const PortraitBadge = memo(function PortraitBadge({ value }: { value: PortraitConfig }) {
  return (
    <span
      className="portrait-badge"
      style={{
        display: "flex", alignItems: "flex-end", overflow: "hidden", width: "100%", height: "100%",
        borderRadius: "50%", background: PORTRAIT_PALETTES.paper[value.paper],
      }}
    >
      <PortraitArt value={value} />
    </span>
  );
});

/* --- Resolution ---------------------------------------------------------- */

const NO_PHOTOS: PersonPhotos = {};
const Directory = createContext<{ directory: PortraitDirectory | null; photos: PersonPhotos }>({ directory: null, photos: NO_PHOTOS });

/** One directory for the signed-in account and workspace. Null while there is
 * none: every avatar then shows its host's own photo or initials. */
export function PortraitProvider({ directory, photos = NO_PHOTOS, children }: {
  directory: PortraitDirectory | null; photos?: PersonPhotos; children: ReactNode;
}) {
  const value = useMemo(() => ({ directory, photos }), [directory, photos]);
  return <Directory.Provider value={value}>{children}</Directory.Provider>;
}

export const usePortraitDirectory = () => useContext(Directory).directory;

export type PortraitIdentity = {
  personId?: string | null;
  membershipId?: string | null;
  /** The signed-in account's own identity. */
  self?: boolean;
};

/** What a person's circle shows besides initials: the illustrated portrait, or
 * their uploaded photo. */
export type PersonPicture = { portrait: PortraitConfig; photo?: undefined } | { photo: string; portrait?: undefined };

/** Null leaves the host's own initials. That includes a photo that has not
 * arrived yet, so the portrait it replaces never flashes first. */
export function resolvePicture(directory: PortraitDirectory | null, photos: PersonPhotos, identity: PortraitIdentity): PersonPicture | null {
  if (!directory) return null;
  const { personId, membershipId, self } = identity;
  // Hosts of the account's own circle already hold its full-size photo, and ask
  // `useOwnPhotoAllowed` before they show it.
  if (self) return directory.selfPicture === "portrait" && directory.self ? { portrait: directory.self } : null;
  // An employee record always answers for itself: a portrait removed there must
  // not bring back an older one from the account.
  const id = personId || membershipId;
  if (!id) return null;
  const choice = directory.choices[id];
  if (choice === "initials") return null;
  const config = (personId ? directory.people[id] : directory.members[id])?.config;
  if (config && !choice) return { portrait: config };
  return directory.photos[id] && photos[id] ? { photo: photos[id] } : null;
}

/** False once the signed-in account chose initials: its own circle must then
 * leave out the full-size photo it holds. */
export const useOwnPhotoAllowed = () => useContext(Directory).directory?.selfPicture !== "initials";

/** The picture for one identity, or null to keep initials.
 * Names are never used to match: two people can share one. */
export function usePicture(identity: PortraitIdentity): PersonPicture | null {
  const { directory, photos } = useContext(Directory);
  return resolvePicture(directory, photos, identity);
}

/** Fills whatever circle its host gives it, like PortraitBadge. */
export function PictureBadge({ value }: { value: PersonPicture }) {
  if (value.portrait) return <PortraitBadge value={value.portrait} />;
  return <img className="picture-badge" src={value.photo} alt="" style={{ display: "block", width: "100%", height: "100%", borderRadius: "50%", objectFit: "cover" }} />;
}

export function personInitials(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).slice(0, 2).map((part) => Array.from(part)[0]!.toUpperCase()).join("") || "?";
}

/** The mark beside a person's written name: their picture, or their initials
 * in the host's own style. Decorative, because the name is always next to it. */
export function PersonMark({ name, personId, membershipId, self, className, as: Tag = "span" }: PortraitIdentity & {
  name: string; className?: string; as?: "span" | "i";
}) {
  const picture = usePicture({ personId, membershipId, self });
  return (
    <Tag className={[className, picture ? "has-portrait" : ""].filter(Boolean).join(" ") || undefined} aria-hidden="true">
      {picture ? <PictureBadge value={picture} /> : personInitials(name)}
    </Tag>
  );
}
