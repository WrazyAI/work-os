import { TUTORIALS, type Tutorial } from "../tutorials";
import { LESSON_NOTES } from "./lesson-notes";

/** When in the working day a lesson belongs. */
export type MomentId = "setup" | "morning" | "midday" | "evening" | "whole";

export interface Moment {
  readonly id: MomentId;
  readonly filter: string;
  readonly title: string;
  readonly blurb: string;
  /** Place on the site's sun arc, 0–1. */
  readonly arc: number;
}

export const MOMENTS: readonly Moment[] = [
  { id: "setup", filter: "Set up", title: "Before day one", blurb: "Connect the app once, then make it fit you.", arc: 0.04 },
  { id: "morning", filter: "Morning", title: "In the morning", blurb: "Start your shift and decide what today is for.", arc: 0.24 },
  { id: "midday", filter: "During the day", title: "While you work", blurb: "Keep Otto nearby and check what it noticed.", arc: 0.5 },
  { id: "evening", filter: "End of day", title: "Before you go", blurb: "Write the report, send it and see how the day added up.", arc: 0.92 },
  { id: "whole", filter: "The whole day", title: "All of it, in one film", blurb: "One longer walkthrough, from the first question to the final report.", arc: 0.5 },
];

const MOMENT_OF: Readonly<Record<string, MomentId>> = {
  "getting-set-up": "setup",
  settings: "setup",
  "clock-in-out": "morning",
  "plan-your-day": "morning",
  tasks: "morning",
  "companion-chat": "midday",
  "activity-recaps": "midday",
  "eod-draft": "evening",
  "eod-submit": "evening",
  insights: "evening",
  "otto-extended": "whole",
};

/** Where the current app differs from what the film shows. Checked against the
 * Stable 0.5.72 source; the written steps already describe the current app. */
const SINCE_FILMED: Readonly<Record<string, readonly string[]>> = {
  settings: ["Settings is now split into categories. Your details are under Profile, and text and mascot size are under Appearance."],
  "clock-in-out": ["The film asks for a reason when you start late. The app no longer does: choose Clock in anyway."],
  tasks: ["Add task and Search tasks are now icons at the top of the list."],
  "eod-draft": [
    "The report is now three parts: completed, in progress and next. The Raw and Preview switch is gone.",
    "You finish with Review report, not the button shown in the film.",
  ],
  "eod-submit": ["The film’s Submit EOD button is now Submit for review, or Send report in newer builds."],
  insights: [
    "The ranges are now labelled Today, 7 days and 30 days.",
    "The lower sections are now Compare results, Work rhythm & evidence and View daily breakdown.",
  ],
};

export interface LessonPart {
  readonly start: number;
  readonly title: string;
  readonly detail: string | null;
}

export function momentOf(slug: string): Moment {
  const id = MOMENT_OF[slug];
  return MOMENTS.find((moment) => moment.id === id) ?? MOMENTS[0];
}

export function lessonsIn(moment: MomentId): Tutorial[] {
  return TUTORIALS.filter((tutorial) => MOMENT_OF[tutorial.slug] === moment);
}

export function sinceFilmed(slug: string): readonly string[] {
  return SINCE_FILMED[slug] ?? [];
}

/** The film's own timed structure: committed chapters where it has them,
 * otherwise the notes printed on screen. */
export function lessonParts(tutorial: Tutorial): readonly LessonPart[] {
  if (tutorial.chapters?.length) return tutorial.chapters.map((chapter) => ({ ...chapter, detail: null }));
  return LESSON_NOTES[tutorial.slug] ?? [];
}

const STILLS = "/site/work-os/tutorials/stills";

/** Real frames from the film: one cover, and a strip with one frame per part. */
export function lessonStills(tutorial: Tutorial) {
  return {
    cover: `${STILLS}/${tutorial.slug}-cover.webp`,
    strip: `${STILLS}/${tutorial.slug}.webp`,
    frames: Math.min(6, lessonParts(tutorial).length),
  };
}

const normal = (value: string) => value.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, " ").trim();

/** Words people use for these lessons that the lessons themselves don't. */
const ALSO_KNOWN_AS: Readonly<Record<string, string>> = {
  "getting-set-up": "install sign in login connect account onboarding privacy",
  settings: "preferences font size appearance profile",
  "clock-in-out": "attendance shift break pause late worktivity time",
  "plan-your-day": "goal focus sod start of day",
  tasks: "todo to do list",
  "companion-chat": "mascot robot bubble floating window",
  "activity-recaps": "check in checkin screenshots evidence github",
  "eod-draft": "end of day report write",
  "eod-submit": "end of day report send finish",
  insights: "stats charts history week month",
};

const HAYSTACK = new Map(TUTORIALS.map((tutorial) => [
  tutorial.slug,
  normal([
    tutorial.title,
    tutorial.summary,
    ...tutorial.steps,
    ...lessonParts(tutorial).flatMap((part) => [part.title, part.detail ?? ""]),
    ALSO_KNOWN_AS[tutorial.slug] ?? "",
  ].join(" ")),
]));

/** Every word must start a word somewhere in the lesson. Inside a phrase, short
 * words must match whole, so "clock out" does not find "outcome". */
export function lessonMatches(slug: string, query: string): boolean {
  const words = normal(query).split(" ").filter(Boolean);
  const text = ` ${HAYSTACK.get(slug) ?? ""} `;
  return words.every((word) => text.includes(words.length > 1 && word.length < 4 ? ` ${word} ` : ` ${word}`));
}
