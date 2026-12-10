import { Activity, Camera, ClipboardList, ContactRound, FileText, Layers3 } from "lucide-react";

const providerMarks = new Map([
  ["github", "github-mark.svg"],
  ["worktivity", "worktivity-mark.png"],
  ["loom", "loom-mark.png"],
]);

const sourceIcons = new Map([
  ["tasks", ClipboardList],
  ["nifty", ClipboardList],
  ["recaps", Activity],
  ["screenshots", Camera],
  ["ghl", ContactRound],
]);

export function EodEvidenceIcon({ source }: { source: string }) {
  const mark = providerMarks.get(source);
  const Icon = sourceIcons.get(source) ?? (source === "evidence" ? Layers3 : FileText);
  return <span className="eod-source-icon" aria-hidden>
    {mark ? <img className={source === "github" ? "eod-source-github" : undefined} src={`/eod-evidence/${mark}`} alt="" width={16} height={16} /> : <Icon size={16} />}
  </span>;
}
