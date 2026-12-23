import type { AuthFailure } from "./setup";
export type { AuthFailure };

/** What a stopped sign-in means for the person. `at`: opening the browser, or
 *  finishing an approval that came back from it. */
export function authFailure(error: unknown, at: "browser" | "approval", online = typeof navigator === "undefined" || navigator.onLine): AuthFailure {
  if (!online) return "offline";
  const message = error instanceof Error ? error.message : typeof error === "string" ? error : "";
  if (at === "browser") return "browser";
  if (/state did not match/i.test(message)) return "mismatch";
  if (/invalid or expired|has expired/i.test(message)) return "expired";
  return "server";
}
