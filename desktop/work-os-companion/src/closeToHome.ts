/**
 * Closing the window hides it to the tray, and people read that as closing the
 * app, so it reopens on home. The page stays where it is when leaving it could
 * lose something the person had not finished.
 */
export const MAIN_WINDOW_CLOSED_EVENT = "work-os://main-window-closed";

/** A setup or a welcome counts too: it plays over the page it ends on. */
const OPEN_PANELS = "dialog[open], [role='dialog']:not(dialog), [role='alertdialog']:not(dialog), [data-welcome]";
const FIELDS = "input, textarea, select, [contenteditable]:not([contenteditable='false'])";

/** A form that tells the app itself when it has unsaved changes. Its fields
 * still hold their text once saved, so they are not asked. */
const REPORTS_UNSAVED = "[data-reports-unsaved]";

const edited = new WeakSet<Element>();
const unsent = new Set<() => boolean>();

/** For writing that is kept while its page is not on screen, where no field
 * shows it. Returns the way to stop asking. */
export function keepPageWhile(waiting: () => boolean): () => void {
  unsent.add(waiting);
  return () => { unsent.delete(waiting); };
}

/** Remembers which fields the person changed. Text the app fills in itself
 * raises no input event, so it never counts. */
export function trackEdits(): () => void {
  const mark = (event: Event) => { if (event.target instanceof Element) edited.add(event.target); };
  document.addEventListener("input", mark, true);
  return () => document.removeEventListener("input", mark, true);
}

function holdsWork(field: Element): boolean {
  if (field instanceof HTMLInputElement) {
    if (field.type === "search") return false;
    return field.type === "checkbox" || field.type === "radio" || field.value.trim() !== "";
  }
  if (field instanceof HTMLTextAreaElement) return field.value.trim() !== "";
  if (field instanceof HTMLSelectElement) return true;
  return (field.textContent ?? "").trim() !== "";
}

/** An open panel or dialog, writing kept for later, or a changed field that
 * still holds its value. A sent message empties its field, so it no longer
 * counts. */
export function hasUnfinishedWork(): boolean {
  if (document.querySelector(OPEN_PANELS) || [...unsent].some((waiting) => waiting())) return true;
  return [...document.querySelectorAll(FIELDS)].some((field) => edited.has(field) && !field.closest(REPORTS_UNSAVED) && holdsWork(field));
}
