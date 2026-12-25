import type { AdminInsightRange } from "../types";
import type { MeasureId, MetricId } from "./model";
import type { SourceScope } from "./records";
import type { SectionMemory } from "../sectionMemory";

export type SectionId = "activity" | "trends" | "people" | "apps";
export type PeopleSort = "name" | "tasks" | "time" | "late" | "recent";

/** Where the reader is in Insights. The workspace keeps it while another page
 * is open, so coming back lands on the same figure. */
export interface InsightsView {
  range: AdminInsightRange;
  personId: string;
  section: SectionId;
  metric: MetricId;
  /** A chosen day or week; null follows the latest one. */
  interval: string | null;
  measure: MeasureId;
  sort: PeopleSort;
  appsBy: "people" | "team";
  /** People whose apps are unfolded. */
  appsOpen: string[];
  /** The People search, and how many rows each long list shows. */
  find: string;
  peopleShown: number;
  appsShown: number;
  record: RecordScope | null;
  source: SourceScope | null;
}
export interface RecordScope {
  personId: string;
  interval: string | null;
  whole: boolean;
  /** Days unfolded in the daily record. */
  days: string[];
  /** Whether its apps and sites are unfolded. */
  apps?: boolean;
  /** The control that opened it, for returning focus. */
  from: string;
}

export interface GridPlace {
  everyone: boolean;
  /** Columns hidden after the last one shown. Zero is the latest page. */
  back: number;
  cursor: [row: number, column: number];
}

/** The section memory every admin page has, with what only Insights needs.
 * `resume` is set by the way back from a record it opened, which also returns
 * focus to the control that opened it. */
export interface InsightsMemory extends SectionMemory {
  /** Where the page stood under an open source view. */
  under: number;
  focus: string | null;
  /** Where Team activity stands. Kept here, not in the view, because moving
   * through its cells must not render the page. */
  grid: GridPlace;
  resume: boolean;
}
export const newMemory = (): InsightsMemory => ({ values: new Map(), scroll: 0, under: 0, focus: null, grid: { everyone: false, back: 0, cursor: [0, Number.MAX_SAFE_INTEGER] }, resume: false });

export const FIRST_VIEW: InsightsView = {
  range: "7d", personId: "", section: "activity", metric: "tasks", interval: null, measure: "time", sort: "name", appsBy: "people", appsOpen: [], find: "", peopleShown: 30, appsShown: 30, record: null, source: null,
};
