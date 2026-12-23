import { useId, useState } from "react";
import { PortraitBadge, usePortrait } from "@wrazy/work-os-shared/ui/Portrait";
import type { DecisionKind } from "./dispatchModel";

/** Two-colour prints for the dispatch desk. All decorative: every fact they
 * hint at is written beside them. */

const INK = "#161913";
const PAPER = "#fffef4";
const LIME = "#d2fa63";
const COBALT = "#364fe8";

const SEAL = Array.from({ length: 40 }, (_, index) => {
  const radius = index % 2 ? 33 : 40;
  const angle = index * Math.PI / 20;
  return `${index ? "L" : "M"}${(Math.cos(angle) * radius).toFixed(1)} ${(Math.sin(angle) * radius).toFixed(1)}`;
}).join("") + "Z";

/** The mark pressed into the seal, one per kind of decision. */
const GLYPH: Record<DecisionKind, string> = {
  evidence: "M0 -17V5M0 17v.2",
  reports: "M-15 -11H15M-15 1H15M-15 13H3",
  missing: "M-14 0H14",
  concerns: "M-15 -13H15V8H2L-8 17V8H-15Z",
  tasks: "M0 -16V1L11 9",
  setup: "M-12 12 5 -5M1 -14 14 -1M-4 -9 9 4",
  connection: "M-8 -18V-7M8 -18V-7M-14 -7H14V0Q14 9 4 9H-4Q-14 9 -14 0ZM0 9V19",
  other: "M0 0v.2",
};

/** What is printed on the sheet standing out of the folder. */
function Sheet({ kind, hatch }: { kind: DecisionKind; hatch: string }) {
  if (kind === "missing") {
    return <>
      <path d="M83 16H187L217 45V171H83Z" fill="#ecfdba" strokeDasharray="8 7" />
      <path d="M187 16V45H217" fill="none" strokeDasharray="8 7" />
      <path d="M99 40h34" fill="none" strokeDasharray="5 6" />
    </>;
  }
  return <>
    <path fill={PAPER} d="M83 16H187L217 45V171H83Z" />
    <path fill={kind === "tasks" ? "#ff7a4f" : LIME} d="M187 16V45H217Z" />
    {kind === "evidence" ? <>
      <path fill={`url(#${hatch})`} d="M99 90V70l14-8 13 10 17-26 15 15 14-9v38Z" />
      <path d="M99 34h36" fill="none" />
    </> : kind === "tasks" ? <>
      <path d="M99 36h42M99 58h12v12H99Zm22 6h60M99 80h12v12H99Zm22 6h50" fill="none" />
      <path d="m101 63 4 5 9-13" fill="none" />
    </> : kind === "concerns" ? <>
      <path fill={LIME} d="M99 34h62v28h-34l-13 11V62H99Z" />
      <path d="M109 48h40M140 82h48" fill="none" />
    </> : kind === "setup" ? <>
      <path d="M99 38h70M99 62h70M99 86h70" fill="none" />
      <circle cx="118" cy="38" r="7" fill={LIME} /><circle cx="152" cy="62" r="7" fill={PAPER} /><circle cx="130" cy="86" r="7" fill={LIME} />
    </> : kind === "connection" ? <>
      <path d="M99 60h20m68 0h-16M119 48v24h12q12 0 12-12t-12-12ZM171 48v24h-8q-11 0-11-12t11-12Z" fill="none" />
      <path d="m139 34 3 7m8-7-3 7M99 90h62" fill="none" />
    </> : kind === "reports" ? <>
      <path d="M99 36h39m-39 9h26m-26 17h99m-99 10h86m-86 10h91" fill="none" />
    </> : <path d="M99 40h60m-60 16h84m-84 16h70" fill="none" />}
  </>;
}

/** The inbox. The standing sheet, folder label and seal follow the selected
 * decision; the folder itself never moves. */
export function InboxPrint({ kind, position }: { kind: DecisionKind; position: number }) {
  const hatch = useId();
  return (
    <svg className="dp-print" viewBox="0 0 308 237" aria-hidden="true" focusable="false" data-kind={kind}>
      <defs>
        <pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <path d="M0 0V4" stroke={INK} strokeWidth="2" />
        </pattern>
      </defs>
      <ellipse fill={`url(#${hatch})`} cx="157" cy="207" rx="132" ry="17" />
      <g stroke={INK} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
        <path fill={INK} d="M57 191 31 60Q30 53 37 53H102L121 70H223Q232 70 234 81L256 199Z" />
        {kind === "missing" ? null : <path fill={PAPER} d="M52 171 58 46 191 27 212 177Z" />}
        <g className="dp-print-sheet"><g transform="rotate(9 153 110)"><Sheet kind={kind} hatch={hatch} /></g></g>
        <path fill={COBALT} d="M53 188 46 79H112L125 91H245L238 188Z" />
        <path fill={PAPER} d="M62 200 77 93H152L163 80H266L237 200Z" />
        <path fill={PAPER} d="M58 202 81 103H143L157 91H273L243 202Z" />
        <path fill={PAPER} d="M58 205 85 112H131L145 101H281L251 205Z" />
        <path fill={PAPER} d="M54 204 82 125Q84 119 91 119H150L163 108H281Q290 108 287 117L258 199Q256 207 246 207H59Q54 207 54 204Z" />
        <path fill={`url(#${hatch})`} stroke="none" d="M55 202 38 77 61 107 78 126Z" />
        <g transform="translate(112 138) skewX(-19)">
          <rect width="102" height="38" rx="4" fill={LIME} />
          <path d="M10 11v16m6 -16v16m4 -16v16m8 -16v16m4 -16v16m5 -16v16m8 -16v16m6 -16v16" strokeWidth="3" />
          <text x="64" y="27" fontSize="21" fontWeight="800" fill={INK} stroke="none">{String(position).padStart(2, "0")}</text>
        </g>
        <g className="dp-print-seal"><g transform="translate(243 59) rotate(12)">
          <path fill={COBALT} d={SEAL} />
          <path d={GLYPH[kind]} stroke="#fff" strokeWidth={kind === "other" ? 13 : kind === "reports" || kind === "concerns" || kind === "setup" || kind === "connection" ? 5 : 7} fill="none" />
        </g></g>
        <path d="M13 125H33M21 97l10 8M8 154l20 -8M278 178l13 4M270 194l10 10" fill="none" />
      </g>
    </svg>
  );
}

/** The same folder shut and tied: nothing is filed in it. It carries no tick,
 * because an empty queue is not proof that the work is finished. */
export function ClosedFolderPrint() {
  const hatch = useId();
  return (
    <svg className="dp-print" viewBox="0 0 308 237" aria-hidden="true" focusable="false" data-kind="clear">
      <defs>
        <pattern id={hatch} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(35)">
          <path d="M0 0V4" stroke={INK} strokeWidth="2" />
        </pattern>
      </defs>
      <ellipse fill={`url(#${hatch})`} cx="160" cy="203" rx="128" ry="15" />
      <g stroke={INK} strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round">
        <path fill={COBALT} d="M50 192V72Q50 64 58 64H121L137 80H263Q271 80 271 88V192Z" />
        <path fill={PAPER} d="M46 90H275Q282 90 281 97L271 194Q270 201 262 201H59Q51 201 50 194L40 97Q39 90 46 90Z" />
        <path fill={`url(#${hatch})`} stroke="none" d="M53 196 43 100h13l9 96Z" />
        <path d="M160 91V201M41 128H280" fill="none" strokeWidth="5" />
        <path d="M160 91V201M41 128H280" fill="none" stroke={LIME} strokeWidth="1.6" />
        <circle cx="160" cy="128" r="17" fill={LIME} /><circle cx="160" cy="128" r="6" fill={PAPER} />
        <rect x="187" y="152" width="66" height="25" rx="4" fill={PAPER} /><path d="M197 161h46M197 169h27" fill="none" />
      </g>
    </svg>
  );
}

/** Fine rosette lines, the engraving behind the big analytics number. */
export function Engraving({ className = "dp-etch" }: { className?: string }) {
  return (
    <svg className={className} viewBox="0 0 155 77" fill="none" aria-hidden="true" focusable="false">
      {Array.from({ length: 29 }, (_, index) => (
        <ellipse key={index} cx="78" cy="38" rx="72" ry="18" stroke="currentColor" strokeWidth=".75" transform={`rotate(${index * 2 - 28} 78 38)`} />
      ))}
    </svg>
  );
}

const PAPERS = ["#d6fc72", "#ffd2bd", "#dad8ff", "#a7dafa", "#ffe39b", "#c9e9c4", "#fbc2cb", "#e2dfd7"];

function seed(value: string) {
  // FNV-1a with a final mix: neighbouring ids must not share a colour.
  let hash = 0x811c9dc5;
  for (const letter of value) hash = Math.imul(hash ^ letter.codePointAt(0)!, 0x01000193);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  return (hash ^ (hash >>> 13)) >>> 0;
}

function initials(name: string) {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const picked = words.length > 1 ? [words[0]!, words[words.length - 1]!] : words;
  return picked.map((word) => Array.from(word)[0]!.toUpperCase()).join("") || "?";
}

/** The portrait an administrator saved, then the person's photo when the
 * workspace has one, otherwise their initials over a printed pattern drawn from their record id. The pattern says nothing about
 * the person: no face, age, gender or skin is ever guessed from a name. */
export function PersonPrint({ personId, name, photo }: { personId: string; name: string; photo?: string | null }) {
  const portrait = usePortrait({ personId });
  const [failed, setFailed] = useState<string | null>(null);
  if (portrait) return <span className="dp-person has-portrait" aria-hidden="true"><PortraitBadge value={portrait} /></span>;
  if (photo && failed !== photo) {
    return <span className="dp-person" aria-hidden="true"><img src={photo} alt="" onError={() => setFailed(photo)} /></span>;
  }
  const value = seed(personId || name);
  const turn = value % 60;
  const spread = 14 + (value >>> 6) % 14;
  return (
    <span className="dp-person" aria-hidden="true" style={{ background: PAPERS[(value >>> 3) % PAPERS.length] }}>
      <svg viewBox="0 0 60 60" focusable="false">
        <g fill="none" stroke={INK} strokeWidth=".7" opacity=".34">
          {Array.from({ length: 9 }, (_, index) => <ellipse key={index} cx="30" cy="30" rx="34" ry={spread} transform={`rotate(${turn + index * 20} 30 30)`} />)}
        </g>
        <circle cx="30" cy="30" r="17.5" fill={PAPERS[(value >>> 3) % PAPERS.length]} />
        <text x="30" y="37" textAnchor="middle" fontSize="20" fontWeight="760" letterSpacing="-1" fill={INK}>{initials(name)}</text>
      </svg>
    </span>
  );
}
