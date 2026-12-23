/** Public lessons. Films use the real desktop app with demonstration data;
 * their durations, captions and steps describe the verified recording. */
export type TutorialStatus = "published" | "in-production";

export interface Tutorial {
  chapters?: readonly { title: string; start: number }[];
  slug: string;
  title: string;
  summary: string;
  status: TutorialStatus;
  duration: number | null;
  poster: string | null;
  video: string | null;
  captions: string | null;
  steps: readonly string[];
  platformNote: string;
}

const BASE = "/site/work-os/tutorials";

/** In the order of a working day, which is also the previous/next order. */
export const TUTORIALS: readonly Tutorial[] = [
  {
    slug: "getting-set-up", title: "Get set up with your companion",
    summary: "Walk through your profile, work scope, schedule and privacy choices.",
    status: "published", duration: 54.517,
    poster: `${BASE}/posters/getting-set-up.jpg`, video: `${BASE}/getting-set-up.mp4`, captions: `${BASE}/getting-set-up.vtt`,
    steps: [
      "Open the installed companion, choose Connect workspace and sign in through your browser. The film starts right after that.",
      "Choose Start setup, then check your name and work email.",
      "Choose what you work on, then review the responsibilities, outputs and signals Otto listens for.",
      "Check your timezone, working days and hours.",
      "Read how your screen is used and how long it is kept before you accept anything.",
      "Tick the box, choose Connect Work OS, then Enter My Day.",
    ],
    platformNote: "Windows and macOS share the same setup. The film uses a made-up employee.",
  },
  {
    slug: "settings", title: "Make Work OS yours",
    summary: "Check your profile, then choose the text and mascot sizes that suit you.",
    status: "published", duration: 40.15,
    poster: `${BASE}/posters/settings.jpg`, video: `${BASE}/settings.mp4`, captions: `${BASE}/settings.vtt`,
    steps: [
      "Open Settings from the bottom of the sidebar, then choose your name to see your profile.",
      "Read through your details. Leave without saving if you don’t want to change anything.",
      "Choose Appearance, then pick Medium to make the text 15% larger.",
      "Try Small and Large for Otto, then keep the sizes you prefer.",
    ],
    platformNote: "Appearance preferences apply immediately and stay on this device.",
  },
  {
    slug: "clock-in-out", title: "Clock in, pause, and clock out",
    summary: "Start a shift, answer the late-start check, take a break and clock out.",
    status: "published", duration: 40.384,
    poster: `${BASE}/posters/clock-in-out.jpg`, video: `${BASE}/clock-in-out.mp4`, captions: `${BASE}/clock-in-out.vtt`,
    steps: [
      "Check the schedule on My Day, then choose Clock in in the Windows companion.",
      "If you’re starting late, choose Clock in anyway. You don’t need to give a reason.",
      "Use Pause and Resume around a break, and wait for the status to change each time.",
      "Choose Clock out and confirm when your shift ends.",
    ],
    platformNote: "Windows uses the companion. On macOS, use Worktivity’s Mac app. The film uses a made-up shift and contacts no provider.",
  },
  {
    slug: "plan-your-day", title: "Plan your day",
    summary: "Write a focus, build a draft, review the commitments and confirm your plan.",
    status: "published", duration: 37.084,
    poster: `${BASE}/posters/plan-your-day.jpg`, video: `${BASE}/plan-your-day.mp4`, captions: `${BASE}/plan-your-day.vtt`,
    steps: [
      "On My Day, press your focus line to open Plan your day.",
      "Describe the work in your own words, then choose Build my plan.",
      "Read the drafted goal and commitments, and fix anything that isn’t right.",
      "Choose Confirm my day. This saves the plan. It doesn’t clock you in.",
    ],
    platformNote: "Planning is available in the companion and the web workspace.",
  },
  {
    slug: "tasks", title: "Add and complete work",
    summary: "Create a task with context, find it with search and record completion.",
    status: "published", duration: 49.55,
    poster: `${BASE}/posters/tasks.jpg`, video: `${BASE}/tasks.mp4`, captions: `${BASE}/tasks.vtt`,
    steps: [
      "Choose Tasks from the sidebar. My day shows today, and All tasks shows everything.",
      "Choose the Add task icon at the top of the list and give the task a clear name.",
      "Say what done looks like in the notes, then choose Create task.",
      "Choose the Search tasks icon to find it again. Searching doesn’t change your tasks.",
      "Tick the task once the work is really finished.",
    ],
    platformNote: "Tasks stay in the workspace record, not in a provider.",
  },
  {
    slug: "companion-chat", title: "Use Otto, the floating companion",
    summary: "Tuck Otto away, bring it back, and check your tasks beside your work.",
    status: "published", duration: 43.95,
    poster: `${BASE}/posters/companion-chat.jpg`, video: `${BASE}/companion-chat.mp4`, captions: `${BASE}/companion-chat.vtt`,
    steps: [
      "Choose Collapse companion to leave only Otto on your desktop. You stay signed in.",
      "Click Otto to open the same conversation again.",
      "Fold or unfold the Pending tasks card to read your list.",
      "Select a task, then choose Mark selected done to see what Otto will do.",
      "Nothing changes until you confirm. The film stops before that.",
    ],
    platformNote: "The floating window is part of the desktop app, not the browser workspace.",
  },
  {
    slug: "activity-recaps", title: "Review your activity",
    summary: "Read a recap, check what it is based on, then have the last word.",
    status: "published", duration: 50.417,
    poster: `${BASE}/posters/activity-recaps.jpg`, video: `${BASE}/activity-recaps.mp4`, captions: `${BASE}/activity-recaps.vtt`,
    steps: [
      "Choose View on Otto’s recap bubble.",
      "Read the headline, then the details in order.",
      "Open Extra notes to see what Otto wasn’t sure about.",
      "Open the evidence button for the screenshots and GitHub events behind the recap.",
      "Next to “Sounds good?”, choose the check mark if it’s accurate, or the pencil to correct it.",
      "Any next steps Otto suggests are separate. Confirming a recap doesn’t complete tasks.",
    ],
    platformNote: "Activity is context, never a productivity score or proof of completion. Unavailable images are labelled honestly.",
  },
  {
    slug: "eod-draft", title: "Draft an EOD report",
    summary: "Start from what Work OS recorded, correct each part and let Otto write the summary.",
    status: "published", duration: 34.684,
    poster: `${BASE}/posters/eod-draft.jpg`, video: `${BASE}/eod-draft.mp4`, captions: `${BASE}/eod-draft.vtt`,
    steps: [
      "Choose EOD Review from the sidebar. Your report is ready near the end of your shift.",
      "Check what you completed and add anything Otto missed.",
      "Open Evidence to see the tasks, recaps and GitHub work behind the draft.",
      "Continue to what is in progress, then to what comes next.",
      "Choose Review report and read the summary. The film stops there, with nothing sent.",
    ],
    platformNote: "Drafting and sending are separate choices. The film never touches an employee account.",
  },
  {
    slug: "eod-submit", title: "Submit your EOD report",
    summary: "Read the summary once more, check the evidence and send your day.",
    status: "published", duration: 30.517,
    poster: `${BASE}/posters/eod-submit.jpg`, video: `${BASE}/eod-submit.mp4`, captions: `${BASE}/eod-submit.vtt`,
    steps: [
      "Open EOD Review and go to the Review step.",
      "Read the summary and ask whether that’s how you’d describe your day.",
      "Open Evidence if something looks off.",
      "Choose Submit for review, take one more look, then choose Send report.",
      "The submitted screen confirms it. In the connected app, your manager receives the report.",
    ],
    platformNote: "The film sends its report only inside a made-up demonstration.",
  },
  {
    slug: "insights", title: "Read your insights",
    summary: "Compare a day, a week and a month, then open the exact numbers for each day.",
    status: "published", duration: 47.517,
    poster: `${BASE}/posters/insights.jpg`, video: `${BASE}/insights.mp4`, captions: `${BASE}/insights.vtt`,
    steps: [
      "Choose Insights from the sidebar.",
      "Choose Today, then 7 days, then 30 days. The totals and the chart change together.",
      "Scroll down to read about your plan, your work rhythm and the sources behind them.",
      "Open the daily breakdown for the exact numbers for each day.",
    ],
    platformNote: "Insights is a record of your work, not a score.",
  },
  {
    slug: "otto-extended", title: "A workday with Otto",
    summary: "An extended look at one day: ask about your work, plan with Otto, confirm recaps, decide next steps and submit your EOD.",
    status: "published", duration: 200.684,
    poster: `${BASE}/posters/otto-extended.jpg`, video: `${BASE}/otto-extended.mp4`, captions: `${BASE}/otto-extended.vtt`,
    chapters: [
      { title: "Ask about your workday", start: 0 },
      { title: "Find what is still unfinished", start: 22.516666 },
      { title: "Start with a clear plan", start: 47.666666 },
      { title: "Listen to your recap", start: 73.4 },
      { title: "Confirm without opening chat", start: 109.2 },
      { title: "Decide what comes next", start: 128.033333 },
      { title: "Catch an earlier recap", start: 151.599999 },
      { title: "Close the day with your EOD", start: 178.649999 },
    ],
    steps: [
      "Ask Otto to summarize your workday, first from the floating window and then from the app.",
      "Ask what is still unfinished and look through the list. Asking never completes work.",
      "Follow Set today’s goal from Otto’s reminder into your plan. Build it, read it and confirm it, or start the same plan from the app.",
      "Choose Listen to hear a recap read aloud. In the app, you’ll find the same button under Recaps.",
      "Confirm a recap from the bubble without opening chat, or read its notes in the app first.",
      "Answer each suggested next step on its own: mark a task done, reword and add a new one, or skip it.",
      "For a recap you missed, open Recaps in the floating window. View in app takes you to the same list there.",
      "Follow Open EOD review, read the report and send it yourself. All EODs shows earlier days and anything that needs a change.",
    ],
    platformNote: "Floating Otto belongs to the desktop companion. Day summaries use Work Memory when it is turned on. The answers in this film are prepared demonstration data.",
  },
] as const;

export function tutorialBySlug(slug: string): Tutorial | null {
  return TUTORIALS.find((tutorial) => tutorial.slug === slug) ?? null;
}

/** The lesson before and after this one in the library's reading order. */
export function adjacentTutorials(slug: string): { previous: Tutorial | null; next: Tutorial | null } {
  const index = TUTORIALS.findIndex((tutorial) => tutorial.slug === slug);
  if (index === -1) return { previous: null, next: null };
  return {
    previous: TUTORIALS[index - 1] ?? null,
    next: TUTORIALS[index + 1] ?? null,
  };
}

export function publishedTutorials(): Tutorial[] {
  return TUTORIALS.filter((tutorial) => tutorial.status === "published");
}
