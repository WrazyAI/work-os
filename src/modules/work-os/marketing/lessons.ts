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

const SENDS_STRAIGHT_AWAY = "In version 0.5.72, Submit for review sends the report straight away. Newer versions ask once more with Send report.";

/** Where an installed version still in use differs from the film. Films show the
 * newest app; checked against the Stable 0.5.72 source. Remove an entry once
 * Stable has caught up. */
const IN_OTHER_VERSIONS: Readonly<Record<string, readonly string[]>> = {
  "eod-submit": [SENDS_STRAIGHT_AWAY],
  "otto-extended": [SENDS_STRAIGHT_AWAY],
  insights: ["In version 0.5.72, the lower sections are called Compare results, Work rhythm & evidence and View daily breakdown."],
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

export function inOtherVersions(slug: string): readonly string[] {
  return IN_OTHER_VERSIONS[slug] ?? [];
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
