/** The floating companion asks the main window to open its recaps stream.
 *
 * A plain "View in app" preserves the main window's own filter choice. The
 * employee reminder is the one caller that asks for the unapproved queue,
 * because it names recaps that still need a decision. */
export type AvatarOpenFocusRequest = { unapprovedRecaps: boolean };

export function avatarOpenFocusRequest(payload: unknown): AvatarOpenFocusRequest {
  if (!payload || typeof payload !== "object") return { unapprovedRecaps: false };
  return { unapprovedRecaps: (payload as { unapprovedRecaps?: unknown }).unapprovedRecaps === true };
}
