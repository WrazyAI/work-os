import type { AdminInsightRange } from "../types";
import type { MeasureId, MetricId } from "./model";
import type { SourceScope } from "./records";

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

/** Mutable on purpose: writing it must not render the workspace. `resume` is
 * set by the way back, which also reopens the record or source that was up. */
export interface InsightsMemory {
  view: InsightsView | null;
  scroll: number;
  /** Where the page stood under an open source view. */
  under: number;
  focus: string | null;
  resume: boolean;
}
export const newMemory = (): InsightsMemory => ({ view: null, scroll: 0, under: 0, focus: null, resume: false });

export const FIRST_VIEW: InsightsView = {
  range: "7d", personId: "", section: "activity", metric: "tasks", interval: null, measure: "time", sort: "name", appsBy: "people", appsOpen: [], record: null, source: null,
};
