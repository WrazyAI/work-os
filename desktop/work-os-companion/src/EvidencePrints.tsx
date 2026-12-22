import { memo, type ReactElement } from "react";
import { Activity, ClipboardList, FileText, GitCommitHorizontal, GitPullRequest, Rocket, Users, Video, Workflow, type LucideIcon } from "lucide-react";
import type { EvidenceRecord, EvidenceStock } from "./evidenceJournal";

/**
 * Original ink illustrations for the printed record slip. Each source has one
 * motif; they are decoration only, so none of them carries a check mark, seal,
 * or other sign of approval, and all of them are hidden from assistive tech.
 * The line work is computed once per module, not per record.
 */

const range = (length: number) => Array.from({ length }, (_, index) => index);
const round = (value: number) => Math.round(value * 100) / 100;

/** Rolling ground under a low sun: code moving through a repository. */
const landscape = <>
  <circle cx="263" cy="68" r="43" fill="currentColor" stroke="none" />
  {range(38).map((i) => {
    const y = 99 + i * 2.55;
    const x = 110 + Math.sin(i / 12) * 45;
    return <path key={`hill-${i}`} strokeWidth="1.45" d={`M-5 ${round(y - 12)} C${round(x)} ${round(y - 130 + i * 1.6)} 160 ${round(y + 65)} 270 ${round(y + 5)} S398 ${round(y - 20 + i)} 420 ${round(y - 70)}`} />;
  })}
  {range(14).map((i) => <path key={`field-${i}`} strokeWidth="1.2" d={`M0 ${155 + i * 3} Q118 ${57 + i * 3} 225 ${135 + i * 3} T410 ${131 + i * 3}`} />)}
  <path strokeWidth="1.7" d="M175 37q6 0 10 5q1-7 9-9m5-10q4 1 6 4q1-5 6-6m-53 3q4 0 6 4q1-5 6-6" />
</>;

/** Turning lens blades around a recording mark. */
const lens = <>
  {range(34).map((i) => <ellipse key={i} cx="200" cy="80" rx={round(175 - i * 3.6)} ry={round(96 - i * 2.4)} strokeWidth="1.6" transform={`rotate(${i * 3 - 22} 200 80)`} />)}
  <circle cx="200" cy="80" r="34" fill="currentColor" stroke="none" />
  <path d="M192 65L215 80 192 95Z" fill="var(--ev-stock)" stroke="none" />
</>;

/** Flowing traces with one pulse: activity passing by, not a result. */
const current = <>
  {range(36).map((i) => <path key={i} strokeWidth="1.5" d={`M-10 ${24 + i * 3} Q75 ${130 - i} 140 ${66 + i * 3} T250 ${39 + i * 3} T410 ${65 + i * 2}`} />)}
  <circle cx="220" cy="74" r="36" fill="var(--ev-stock)" strokeWidth="2" />
  <path strokeWidth="3" d="M194 75h13l6-13 8 26 7-20 4 7h14" />
</>;

/** Turned sheets of paper around a clipped page. */
const sheets = <>
  {range(30).map((i) => <rect key={i} x={43 + 5 * i} y={-77 + 5 * i} width={314 - 10 * i} height={314 - 10 * i} strokeWidth="1.6" transform={`rotate(${round(i * 2.8)} 200 80)`} />)}
  <circle cx="200" cy="80" r="33" fill="var(--ev-stock)" strokeWidth="2" />
  <path strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" d="M188 62h16l10 10v26h-26zM204 62v10h10M194 81h14M194 88h14" />
</>;

/** An engraved envelope for sources without a motif of their own. */
const envelope = <>
  {range(27).map((i) => <path key={`left-${i}`} strokeWidth="1.4" d={`M-10 ${-46 + i * 9} L200 ${64 + i * 4.4}`} />)}
  {range(27).map((i) => <path key={`right-${i}`} strokeWidth="1.4" d={`M410 ${-46 + i * 9} L200 ${64 + i * 4.4}`} />)}
  <circle cx="200" cy="76" r="34" fill="var(--ev-stock)" strokeWidth="2" />
  <path strokeWidth="2.6" strokeLinejoin="round" strokeLinecap="round" d="M181 64h38v25h-38zM181 65l19 14 19-14" />
</>;

const MOTIFS: Record<EvidenceStock, ReactElement> = { github: landscape, loom: lens, worktivity: current, tasks: sheets, other: envelope };

/** Mirrored on alternate records so neighbours do not look stamped out. Marks
 * with a direction (play, page) never flip. */
const MIRRORS = new Set<EvidenceStock>(["github", "worktivity", "other"]);

export const EvidencePrint = memo(function EvidencePrint({ stock, mirrored }: { stock: EvidenceStock; mirrored: boolean }) {
  return <svg className="evidence-print" viewBox="0 0 400 160" preserveAspectRatio="xMidYMid slice" aria-hidden="true" focusable="false">
    <g fill="none" stroke="currentColor" transform={mirrored && MIRRORS.has(stock) ? "translate(400 0) scale(-1 1)" : undefined}>{MOTIFS[stock]}</g>
  </svg>;
});

function iconFor(record: Pick<EvidenceRecord, "stock" | "source" | "typeLabel">): LucideIcon {
  if (record.stock === "github") {
    if (record.typeLabel === "Push") return GitCommitHorizontal;
    if (/^Workflow/i.test(record.typeLabel)) return Workflow;
    if (record.typeLabel === "Deployment") return Rocket;
    return GitPullRequest;
  }
  if (record.stock === "loom") return Video;
  if (record.stock === "worktivity") return Activity;
  if (record.stock === "tasks") return ClipboardList;
  return record.source === "ghl" || record.source === "crm" ? Users : FileText;
}

export function EvidenceSourceIcon({ record }: { record: Pick<EvidenceRecord, "stock" | "source" | "typeLabel"> }) {
  const Icon = iconFor(record);
  return <span className="evidence-source-icon" data-stock={record.stock} aria-hidden="true"><Icon size={19} strokeWidth={1.8} /></span>;
}
