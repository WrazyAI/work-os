import type { GuideView } from "./guideState";

/** Lengths, stills and files come from `scripts/shoot-guides.mjs`. */
export interface GuideFilm {
  /** Video path, relative to the app's public root. */
  file: string;
  /** The first frame, shown until the clip is ready. */
  poster: string;
  /** The frame that best shows the step, held under reduced motion. */
  still: string;
  /** Short label for the step this clip illustrates. */
  chapter: string;
  /** Exact encoded length in seconds. */
  seconds: number;
}

export const GUIDE_FILMS: Record<GuideView, GuideFilm[]> = {
  day: [
    { file: "guides/day-1.mp4", poster: "guides/day-1.webp", still: "guides/day-1-still.webp", chapter: "Set your focus", seconds: 4.78 },
    { file: "guides/day-2.mp4", poster: "guides/day-2.webp", still: "guides/day-2-still.webp", chapter: "Work your list", seconds: 3.5 },
    { file: "guides/day-3.mp4", poster: "guides/day-3.webp", still: "guides/day-3-still.webp", chapter: "Close your day", seconds: 2.92 },
  ],
  tasks: [
    { file: "guides/tasks-1.mp4", poster: "guides/tasks-1.webp", still: "guides/tasks-1-still.webp", chapter: "Pick a view", seconds: 3.22 },
    { file: "guides/tasks-2.mp4", poster: "guides/tasks-2.webp", still: "guides/tasks-2-still.webp", chapter: "Add a task", seconds: 4.33 },
    { file: "guides/tasks-3.mp4", poster: "guides/tasks-3.webp", still: "guides/tasks-3-still.webp", chapter: "Open the details", seconds: 2.28 },
  ],
  review: [
    { file: "guides/review-1.mp4", poster: "guides/review-1.webp", still: "guides/review-1-still.webp", chapter: "Check the draft", seconds: 2.72 },
    { file: "guides/review-2.mp4", poster: "guides/review-2.webp", still: "guides/review-2-still.webp", chapter: "See where it came from", seconds: 2.33 },
    { file: "guides/review-3.mp4", poster: "guides/review-3.webp", still: "guides/review-3-still.webp", chapter: "Submit it", seconds: 4.37 },
  ],
  insights: [
    { file: "guides/insights-1.mp4", poster: "guides/insights-1.webp", still: "guides/insights-1-still.webp", chapter: "Choose the range", seconds: 2.28 },
    { file: "guides/insights-2.mp4", poster: "guides/insights-2.webp", still: "guides/insights-2-still.webp", chapter: "Switch the measure", seconds: 3.3 },
    { file: "guides/insights-3.mp4", poster: "guides/insights-3.webp", still: "guides/insights-3-still.webp", chapter: "Open a day", seconds: 3.22 },
  ],
  settings: [
    { file: "guides/settings-1.mp4", poster: "guides/settings-1.webp", still: "guides/settings-1-still.webp", chapter: "Find any setting", seconds: 3.03 },
    { file: "guides/settings-2.mp4", poster: "guides/settings-2.webp", still: "guides/settings-2-still.webp", chapter: "Make it yours", seconds: 2.22 },
    { file: "guides/settings-3.mp4", poster: "guides/settings-3.webp", still: "guides/settings-3-still.webp", chapter: "Keep your details right", seconds: 3.25 },
  ],
  admin_overview: [
    { file: "guides/admin_overview-1.mp4", poster: "guides/admin_overview-1.webp", still: "guides/admin_overview-1-still.webp", chapter: "Start with what needs you", seconds: 3.65 },
    { file: "guides/admin_overview-2.mp4", poster: "guides/admin_overview-2.webp", still: "guides/admin_overview-2-still.webp", chapter: "See who’s on", seconds: 2.37 },
    { file: "guides/admin_overview-3.mp4", poster: "guides/admin_overview-3.webp", still: "guides/admin_overview-3-still.webp", chapter: "Catch up on the day", seconds: 3.07 },
  ],
  admin_people: [
    { file: "guides/admin_people-1.mp4", poster: "guides/admin_people-1.webp", still: "guides/admin_people-1-still.webp", chapter: "Find someone", seconds: 2.52 },
    { file: "guides/admin_people-2.mp4", poster: "guides/admin_people-2.webp", still: "guides/admin_people-2-still.webp", chapter: "Read their day", seconds: 3.15 },
    { file: "guides/admin_people-3.mp4", poster: "guides/admin_people-3.webp", still: "guides/admin_people-3-still.webp", chapter: "Open the full record", seconds: 2.4 },
  ],
  admin_tasks: [
    { file: "guides/admin_tasks-1.mp4", poster: "guides/admin_tasks-1.webp", still: "guides/admin_tasks-1-still.webp", chapter: "Narrow the list", seconds: 2.35 },
    { file: "guides/admin_tasks-2.mp4", poster: "guides/admin_tasks-2.webp", still: "guides/admin_tasks-2-still.webp", chapter: "See the week", seconds: 2.33 },
    { file: "guides/admin_tasks-3.mp4", poster: "guides/admin_tasks-3.webp", still: "guides/admin_tasks-3-still.webp", chapter: "Add work for someone", seconds: 5.78 },
  ],
  admin_review: [
    { file: "guides/admin_review-1.mp4", poster: "guides/admin_review-1.webp", still: "guides/admin_review-1-still.webp", chapter: "Work through the queue", seconds: 3.02 },
    { file: "guides/admin_review-2.mp4", poster: "guides/admin_review-2.webp", still: "guides/admin_review-2-still.webp", chapter: "Check the evidence", seconds: 2.33 },
    { file: "guides/admin_review-3.mp4", poster: "guides/admin_review-3.webp", still: "guides/admin_review-3-still.webp", chapter: "Decide", seconds: 2.95 },
  ],
  admin_payroll: [
    { file: "guides/admin_payroll-1.mp4", poster: "guides/admin_payroll-1.webp", still: "guides/admin_payroll-1-still.webp", chapter: "Start with what’s flagged", seconds: 2.35 },
    { file: "guides/admin_payroll-2.mp4", poster: "guides/admin_payroll-2.webp", still: "guides/admin_payroll-2-still.webp", chapter: "Open an audit", seconds: 2.75 },
    { file: "guides/admin_payroll-3.mp4", poster: "guides/admin_payroll-3.webp", still: "guides/admin_payroll-3-still.webp", chapter: "Run a new one", seconds: 2.4 },
  ],
  admin_insights: [
    { file: "guides/admin_insights-1.mp4", poster: "guides/admin_insights-1.webp", still: "guides/admin_insights-1-still.webp", chapter: "Set the range", seconds: 2.35 },
    { file: "guides/admin_insights-2.mp4", poster: "guides/admin_insights-2.webp", still: "guides/admin_insights-2-still.webp", chapter: "Switch the measure", seconds: 3.32 },
    { file: "guides/admin_insights-3.mp4", poster: "guides/admin_insights-3.webp", still: "guides/admin_insights-3-still.webp", chapter: "Look at one person", seconds: 2.4 },
  ],
  admin_evidence: [
    { file: "guides/admin_evidence-1.mp4", poster: "guides/admin_evidence-1.webp", still: "guides/admin_evidence-1-still.webp", chapter: "Filter the record", seconds: 3.03 },
    { file: "guides/admin_evidence-2.mp4", poster: "guides/admin_evidence-2.webp", still: "guides/admin_evidence-2-still.webp", chapter: "Open a record", seconds: 3.47 },
    { file: "guides/admin_evidence-3.mp4", poster: "guides/admin_evidence-3.webp", still: "guides/admin_evidence-3-still.webp", chapter: "Find the gaps", seconds: 2.43 },
  ],
  admin_settings: [
    { file: "guides/admin_settings-1.mp4", poster: "guides/admin_settings-1.webp", still: "guides/admin_settings-1-still.webp", chapter: "Yours or the workspace’s", seconds: 2.47 },
    { file: "guides/admin_settings-2.mp4", poster: "guides/admin_settings-2.webp", still: "guides/admin_settings-2-still.webp", chapter: "Choose who counts", seconds: 2.43 },
    { file: "guides/admin_settings-3.mp4", poster: "guides/admin_settings-3.webp", still: "guides/admin_settings-3-still.webp", chapter: "Manage access", seconds: 3.23 },
  ],
};

/** The clips a guide plays, one per numbered step. */
export function guideFilmsFor(view: GuideView): GuideFilm[] {
  return GUIDE_FILMS[view] ?? [];
}
