/**
 * Which welcome plays when Work OS opens. The page the app was about to open
 * decides, not the person's role: someone who last worked in Administration
 * lands there and sees the administrator's, and an administrator who last worked
 * in My Day lands there and sees the employee's. `bootSurface` has already
 * settled that page, with the saved mode, setup and permissions behind it.
 */
import type { BootSurface } from "../bootSurface";

export type Welcome = "setup" | "employee" | "admin";
/** A refresh returns to the page someone was on, and a reminder opens a record.
 *  Neither is the moment for a show; the next plain opening is. */
export type Launch = "open" | "refresh" | "link";

export function welcomeFor(surface: BootSurface, launch: Launch, seen: readonly Welcome[]): Welcome | null {
  if (surface === "onboarding") return "setup";
  const mine = surface === "admin" ? "admin" : surface === "workspace" ? "employee" : null;
  // Whoever has just built My Day in setup has already been shown the new one.
  return mine && launch === "open" && !seen.includes(mine) && !(mine === "employee" && seen.includes("setup")) ? mine : null;
}
