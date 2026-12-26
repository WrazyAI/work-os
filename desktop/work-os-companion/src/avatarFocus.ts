/** Opens floating Otto on Recaps, showing only what still needs a review. Every
 * recap reminder sends it, from the main window or a Windows notification. */
export const OPEN_RECAPS_EVENT = "avatar://open-recaps";

/** Floating Otto's "View in app": the main window's Recaps page, on one recap
 * when a card asked. */
export const VIEW_RECAPS_EVENT = "work-os://avatar-open-focus";

export function requestedRecapId(payload: unknown): string | null {
  const id = payload && typeof payload === "object" ? (payload as { recapId?: unknown }).recapId : null;
  return typeof id === "string" && id ? id : null;
}
