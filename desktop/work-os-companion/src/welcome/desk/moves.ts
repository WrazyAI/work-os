import type { Box } from "./score";

/** What was on the old Overview, and where it is on the new one. `from` is its
 *  place in the 1280-wide photograph; `to` is the part of the shipped page. */
export interface Move { id: string; was: string; now: string; how: string; from: Box; to: string }
export const MOVES: Move[] = [
  { id: "waiting", was: "What’s waiting on you", now: "Needs attention", how: "One decision at a time, with a button that opens the right records.", from: { x: 112, y: 108, w: 470, h: 80 }, to: ".dp-lead" },
  { id: "team", was: "Right now", now: "Team now", how: "At the top, with the decision. Select a number to see who it counts.", from: { x: 860, y: 337, w: 368, h: 130 }, to: ".dp-team" },
  { id: "totals", was: "Weekly totals", now: "Last seven workdays", how: "The same four counts, further down the page.", from: { x: 120, y: 206, w: 556, h: 105 }, to: ".dp-week" },
  { id: "shape", was: "Daily shape", now: "Last seven workdays", how: "Select a count to see it day by day.", from: { x: 121, y: 337, w: 440, h: 190 }, to: ".dp-week" },
  { id: "close", was: "Day close", now: "Today", how: "Reports submitted and recaps reviewed, at the end of the page.", from: { x: 860, y: 592, w: 368, h: 134 }, to: ".dp-today" },
  { id: "observed", was: "Observed time", now: "Today", how: "Select it for the time by workday and by person.", from: { x: 121, y: 781, w: 440, h: 70 }, to: ".dp-today" },
];
