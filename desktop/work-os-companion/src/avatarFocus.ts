import type { AdminSectionFocus } from "./admin/types";

/** The floating companion asks the main window to open its recaps stream.
 *
 * A plain "View in app" asks for the dedicated administration Recaps page when
 * the account can administer; otherwise it preserves the main window's own
 * filter choice in the dock. The employee reminder is the one caller that asks
 * for the unapproved queue, because it names recaps that still need a decision. */
export type AvatarOpenFocusRequest = {
  unapprovedRecaps: boolean;
  /** Opens the dedicated administration Recaps view for administrator accounts. */
  openRecapsPage: boolean;
};

export function avatarOpenFocusRequest(payload: unknown): AvatarOpenFocusRequest {
  if (!payload || typeof payload !== "object") {
    return { unapprovedRecaps: false, openRecapsPage: false };
  }
  const value = payload as { unapprovedRecaps?: unknown; openRecapsPage?: unknown };
  return {
    unapprovedRecaps: value.unapprovedRecaps === true,
    openRecapsPage: value.openRecapsPage === true,
  };
}

/** The dedicated Tasks & Recaps destination for a companion's "View in app".
 * Accounts without administration have no ledger page and retain the existing
 * main-window Recaps stream. */
export function dedicatedRecapsTarget(input: {
  request: AvatarOpenFocusRequest;
  role: string | null;
  personId: string | null;
}): { section: "tasks"; focus: AdminSectionFocus } | null {
  if (!input.request.openRecapsPage || input.role !== "admin") return null;
  return {
    section: "tasks",
    focus: {
      taskRecordView: "recaps",
      ...(input.personId ? { personId: input.personId } : {}),
    },
  };
}
