import { useLayoutEffect, type RefObject } from "react";
import { Briefcase, Camera, Files, GitBranch, GitPullRequest, Lock, Mail, MessageSquare, Phone, PhoneIncoming, Video, Workflow } from "lucide-react";
import { PersonPrint } from "./DispatchArt";
import { evidenceDirection, evidenceKindOf, evidencePerson, screenshotState, type ScreenshotState } from "./evidenceModel";
import type { EvidenceRow } from "./types";

function iconFor(row: EvidenceRow) {
  const kind = evidenceKindOf(row);
  if (kind === "call") return evidenceDirection(row) === "inbound" ? PhoneIncoming : Phone;
  if (kind === "email") return Mail;
  if (kind === "text") return MessageSquare;
  if (kind === "worktivity") return Camera;
  if (kind === "github") {
    const title = row.title.toLowerCase();
    if (title.includes("pull request") || title.includes("review")) return GitPullRequest;
    return title.includes("pushed") ? GitBranch : Workflow;
  }
  if (row.source === "loom") return Video;
  return Briefcase;
}

/** The source tile: colour says where a record came from, the icon says what
 * it is. It never carries an image. */
export function EvidenceGlyph({ row, size = 18 }: { row: EvidenceRow; size?: number }) {
  const Icon = iconFor(row);
  return <span className="cf-glyph" data-source={row.source}><Icon size={size} aria-hidden /></span>;
}

/** Only a credited person gets a face. Automation, shared accounts and
 * assigned-only context keep their words beside a plain file. */
export function EvidenceWho({ row, role }: { row: EvidenceRow; role?: string | null }) {
  const person = evidencePerson(row);
  const credited = person.tone === "actor" && !!row.person?.id;
  return (
    <div className="cf-who">
      {credited ? <PersonPrint personId={row.person!.id} name={person.name} /> : <span className="cf-face is-files"><Files size={17} aria-hidden /></span>}
      <span><b>{person.name}</b><small>{credited && role ? role : person.note}</small></span>
    </div>
  );
}

const FRAME_NOTES: Record<Exclude<ScreenshotState, "none">, string> = {
  deleted: "The image was deleted. Its summary stays on the record.",
  own: "This is your own screenshot. Open the record to view it.",
  reviewable: "The screenshot can be opened with a recorded reason.",
  restricted: "The screenshot is restricted. Only flagged or disputed records can be reviewed.",
};

export function FrameNote({ row, viewerPersonId }: { row: EvidenceRow; viewerPersonId: string }) {
  const state = screenshotState(row, viewerPersonId);
  if (state === "none") return null;
  return <p className="cf-frame-note"><Lock size={15} aria-hidden /> {FRAME_NOTES[state]}</p>;
}

/** Keeps the selected row in view inside its queue, and moves focus with it
 * after a key press. The page itself never scrolls. */
export function useQueueSelection(queue: RefObject<HTMLElement | null>, selectedKey: string | null, moveFocus: RefObject<boolean>) {
  useLayoutEffect(() => {
    const parent = queue.current;
    const node = selectedKey ? parent?.querySelector<HTMLElement>(`[data-key="${CSS.escape(selectedKey)}"]`) : null;
    if (!parent || !node) return;
    const moved = moveFocus.current;
    if (moved) {
      moveFocus.current = false;
      node.focus({ preventScroll: true });
    }
    // In a narrow window the list has no scroller of its own: the page moves.
    if (parent.scrollHeight <= parent.clientHeight + 1) {
      if (moved) node.scrollIntoView?.({ block: "nearest" });
      return;
    }
    // The day heading stays pinned over the top row.
    const box = parent.getBoundingClientRect();
    const item = node.getBoundingClientRect();
    if (item.top < box.top + 42) parent.scrollTop -= box.top + 42 - item.top;
    else if (item.bottom > box.bottom - 8) parent.scrollTop += item.bottom - box.bottom + 8;
  }, [moveFocus, queue, selectedKey]);
}
