/** Words for the EOD waits. Every line states something the app knows: which
 * read is running, how many frames are done, how long it has been, or that a
 * try failed. None of them guesses at a stage the server has not reported. */
export type WaitNote = { after: number; text: string };
export type ProgressMeter = { value: number; max: number };

/** Frames asked for in one preparation request. */
export const EOD_PREPARE_BATCH = 6;

export function noteAt(notes: readonly WaitNote[], seconds: number): string | null {
  let text: string | null = null;
  for (const note of notes) if (seconds >= note.after) text = note.text;
  return text;
}

export function waitedLabel(seconds: number): string | null {
  if (seconds < 5) return null;
  if (seconds < 60) return `${seconds} seconds so far`;
  const rest = seconds % 60;
  return `${Math.floor(seconds / 60)} min${rest ? ` ${rest} sec` : ""} so far`;
}

function readNotes(reading: string, retrying: boolean): WaitNote[] {
  return [
    { after: 0, text: retrying ? "The first try did not go through. Trying once more." : reading },
    { after: 6, text: retrying ? "Second try. Still waiting for Work OS to answer." : "Still waiting for Work OS to answer." },
    { after: 18, text: "Work OS is slower than usual. This try stops by itself after 35 seconds." },
  ];
}

export const dayLoadNotes = (retrying: boolean) => readNotes("Reading your tasks, recorded work, and report.", retrying);
export const archiveLoadNotes = (retrying: boolean) => readNotes("Reading your drafts and submitted reports.", retrying);

export const ANALYSIS_NOTES: readonly WaitNote[] = [
  { after: 0, text: "Frames are read in small batches so your report can use them." },
  { after: 12, text: "Still reading this batch. One batch can take up to 45 seconds." },
];

export const DRAFT_NOTES: readonly WaitNote[] = [
  { after: 0, text: "Putting your tasks, recaps, and analyzed frames together." },
  { after: 8, text: "Still writing. Nothing is sent until you review and submit it." },
];

/** Counts for the running analysis. Only the preparation knows how many frames
 * the day has. The gallery lists frames once they are processed, so its count
 * is used alone, before the first batch answers, and never against that total. */
export function analysisProgress(
  preparing: { analyzed: number; total: number; pending: number | null; failed: number },
  gallery: { total: number; pending: number } | null,
): { text: string; meter: ProgressMeter | null } {
  if (preparing.pending == null || preparing.total <= 0) {
    const galleryAnalyzed = gallery ? Math.max(0, gallery.total - gallery.pending) : 0;
    return {
      text: galleryAnalyzed > 0
        ? `${galleryAnalyzed} ${galleryAnalyzed === 1 ? "frame" : "frames"} already analyzed. Checking for more.`
        : "Finding the screenshots recorded for this day.",
      meter: null,
    };
  }
  const max = preparing.total;
  const value = Math.min(max, preparing.analyzed);
  const next = Math.min(EOD_PREPARE_BATCH, max - value);
  const parts = [`${value} of ${max} frames analyzed.`];
  if (next > 0) parts.push(next === 1 ? "Reading the last one." : `Reading the ${next === max - value ? "last" : "next"} ${next}.`);
  if (preparing.failed > 0) parts.push(`${preparing.failed} could not be read yet.`);
  return { text: parts.join(" "), meter: { value, max } };
}

/** `status: null` means no response arrived at all. */
export function reportDayFailure({ status }: { status: number | null }): string {
  return status === null
    ? "Work OS did not answer in time. Your saved report is not affected. Wait a moment, then try again."
    : "Work OS could not put this day together. Your saved report is not affected. Try again in a moment.";
}
