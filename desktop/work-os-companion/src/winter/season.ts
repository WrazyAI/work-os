import { useSyncExternalStore } from "react";

/** The winter season: December 15 through January 7, both included, every year,
 * by the device's own calendar. */
export function isWinterSeason(date: Date = new Date()): boolean {
  const month = date.getMonth();
  const day = date.getDate();
  return (month === 11 && day >= 15) || (month === 0 && day <= 7);
}

export const SNOW_CHOICE_KEY = "work-os.snow";

/** DEV only: `?season=winter` or `?season=off` pins the season for review. */
function pinnedSeason(): boolean | null {
  if (!import.meta.env.DEV || typeof window === "undefined") return null;
  const value = new URLSearchParams(window.location.search).get("season");
  return value === "winter" ? true : value === "off" ? false : null;
}

const inSeason = () => pinnedSeason() ?? isWinterSeason();
const never = () => false;

function nextMidnight(now: Date): number {
  return new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1, 0, 0, 1).getTime() - now.getTime();
}

/** The date can change while the app is open or the device is asleep, so check
 * just after midnight and whenever the window comes back. */
function subscribeSeason(onChange: () => void): () => void {
  let timer = 0;
  const arm = () => { timer = window.setTimeout(() => { onChange(); arm(); }, nextMidnight(new Date())); };
  arm();
  document.addEventListener("visibilitychange", onChange);
  window.addEventListener("focus", onChange);
  return () => {
    window.clearTimeout(timer);
    document.removeEventListener("visibilitychange", onChange);
    window.removeEventListener("focus", onChange);
  };
}

export function useWinterSeason(): boolean {
  return useSyncExternalStore(subscribeSeason, inSeason, never);
}

const choiceListeners = new Set<() => void>();
/** The choice made in this session. It wins, so a failed save still applies. */
let sessionChoice: boolean | null = null;

function snowWanted(): boolean {
  if (sessionChoice !== null) return sessionChoice;
  try {
    return localStorage.getItem(SNOW_CHOICE_KEY) !== "off";
  } catch {
    return true;
  }
}

export function chooseSnow(on: boolean): void {
  sessionChoice = on;
  try {
    localStorage.setItem(SNOW_CHOICE_KEY, on ? "on" : "off");
  } catch {
    // Blocked storage only costs the memory of the choice after a restart.
  }
  choiceListeners.forEach((listener) => listener());
}

function subscribeChoice(onChange: () => void): () => void {
  choiceListeners.add(onChange);
  return () => { choiceListeners.delete(onChange); };
}

export function useSnowWanted(): boolean {
  return useSyncExternalStore(subscribeChoice, snowWanted, never);
}
