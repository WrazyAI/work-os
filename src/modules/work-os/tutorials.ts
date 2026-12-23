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
      "Open the installed companion, choose Connect workspace, and sign in through the browser. The film starts after this connection.",
      "Choose Start setup and check your imported name and work email.",
      "Choose your work scope and review the responsibilities, outputs and evidence signals.",
      "Confirm your timezone, working days and schedule.",
      "Read the screenshot-analysis and retention policy before accepting it.",
      "Choose Connect Work OS, then Enter My Day when setup is complete.",
    ],
    platformNote: "Windows and macOS share the setup flow. The film uses a local demonstration account.",
  },
  {
    slug: "settings", title: "Make Work OS yours",
    summary: "Check your profile, then choose the text and mascot sizes that suit you.",
    status: "published", duration: 40.15,
    poster: `${BASE}/posters/settings.jpg`, video: `${BASE}/settings.mp4`, captions: `${BASE}/settings.vtt`,
    steps: [
      "Open Settings from the bottom of the sidebar, then choose Profile.",
      "Read through your details. Leave without saving if you don’t want to change anything.",
      "Choose Appearance, find Reading & display and pick Medium to enlarge text by 15%.",
      "Try Small and Large for the mascot, then keep the display sizes you prefer.",
    ],
    platformNote: "Appearance preferences apply immediately and stay on this device.",
  },
  {
    slug: "clock-in-out", title: "Clock in, pause, and clock out",
    summary: "Start a shift, confirm a late-start warning, pause, resume and confirm clock-out.",
    status: "published", duration: 40.384,
    poster: `${BASE}/posters/clock-in-out.jpg`, video: `${BASE}/clock-in-out.mp4`, captions: `${BASE}/clock-in-out.vtt`,
    steps: [
      "Read the schedule on My Day and choose Clock in in the Windows companion.",
      "If a late-start warning appears, choose Clock in anyway. No reason is required.",
      "Use Pause and Resume when taking a break; wait for Worktivity to confirm each change.",
      "Choose Clock out and confirm the dialog when the shift ends.",
    ],
    platformNote: "Windows uses the companion. On macOS, use Worktivity’s Mac app. The film simulates provider state locally; it contacts no provider.",
  },
  {
    slug: "plan-your-day", title: "Plan your day",
    summary: "Write a focus, build a draft, review the commitments and confirm your plan.",
    status: "published", duration: 37.084,
    poster: `${BASE}/posters/plan-your-day.jpg`, video: `${BASE}/plan-your-day.mp4`, captions: `${BASE}/plan-your-day.vtt`,
    steps: [
      "Start in My Day and press your focus line to open Plan your day.",
      "Describe the work in your own words, then choose Build my plan.",
      "Read the drafted goal and commitments before choosing Confirm my day.",
      "The plan confirmation records your decision. Planning does not start attendance.",
    ],
    platformNote: "Planning is available in the companion and the web workspace.",
  },
  {
    slug: "tasks", title: "Add and complete work",
    summary: "Create a task with context, find it with search and record completion.",
    status: "published", duration: 49.55,
    poster: `${BASE}/posters/tasks.jpg`, video: `${BASE}/tasks.mp4`, captions: `${BASE}/tasks.vtt`,
    steps: [
      "Choose Tasks from the desktop sidebar, then the Add task icon at the top of the list.",
      "Give the task a clear outcome and a description of what done means.",
      "Choose Create task, then the Search tasks icon to find the new work.",
      "Use the completion checkbox only after the work is finished.",
      "Clear the search to return to your remaining tasks.",
    ],
    platformNote: "Tasks stay in the workspace record, not in a provider.",
  },
  {
    slug: "companion-chat", title: "Use Otto, the floating companion",
    summary: "Open and collapse the mascot, expand a task card and select work for review.",
    status: "published", duration: 43.95,
    poster: `${BASE}/posters/companion-chat.jpg`, video: `${BASE}/companion-chat.mp4`, captions: `${BASE}/companion-chat.vtt`,
    steps: [
      "Collapse companion returns to the mascot without signing out. Click the mascot to reopen the conversation.",
      "Expand or collapse the Pending tasks card to read its task list.",
      "Select a task, then choose Mark selected done to review the proposed action.",
      "Review is separate from confirmation. The film leaves the proposed change unconfirmed.",
      "Collapse the companion when you return to your other work.",
    ],
    platformNote: "The floating window is part of the desktop app, not the browser workspace.",
  },
  {
    slug: "activity-recaps", title: "Review your activity",
    summary: "Open a recap, inspect its notes and sources, then confirm your review.",
    status: "published", duration: 50.417,
    poster: `${BASE}/posters/activity-recaps.jpg`, video: `${BASE}/activity-recaps.mp4`, captions: `${BASE}/activity-recaps.vtt`,
    steps: [
      "Choose View more on the floating recap bubble.",
      "Read the interval headline, activity bullets and observed flow.",
      "Open Extra notes for uncertainty, then the evidence-count button for screenshots and GitHub events.",
      "Close the evidence and choose Looks good only when the recap is accurate. Use Edit instead when it needs a correction.",
      "Any next-step suggestions remain separate decisions; confirming a recap does not complete tasks.",
    ],
    platformNote: "Activity is context, never a productivity score or proof of completion. Unavailable images are labelled honestly.",
  },
  {
    slug: "eod-draft", title: "Draft an EOD report",
    summary: "Build the report from your recorded day, read each part and correct it before you send anything.",
    status: "published", duration: 34.684,
    poster: `${BASE}/posters/eod-draft.jpg`, video: `${BASE}/eod-draft.mp4`, captions: `${BASE}/eod-draft.vtt`,
    steps: [
      "Start in My Day and choose EOD Review from the sidebar.",
      "Use Rebuild from record to refresh the draft from your recorded day.",
      "Read all three parts: what you completed, what is in progress and what comes next.",
      "Correct anything inaccurate, then choose Review report. The film stops there and leaves the draft unsubmitted.",
    ],
    platformNote: "Drafting and submitting are separate decisions. Demonstration data never reaches an employee account.",
  },
  {
    slug: "eod-submit", title: "Submit your EOD report",
    summary: "Check the brief and full record, then submit only after your review.",
    status: "published", duration: 30.517,
    poster: `${BASE}/posters/eod-submit.jpg`, video: `${BASE}/eod-submit.mp4`, captions: `${BASE}/eod-submit.vtt`,
    steps: [
      "Open EOD Review from My Day.",
      "Open Full record to read the detail behind the brief, then return to the summary.",
      "Choose Submit for review only when the report accurately represents your day. Newer builds call the button Send report.",
      "The submitted screen confirms the result. In the connected app, your manager receives the report.",
    ],
    platformNote: "The film submits only inside the offline demonstration. It does not change a live account.",
  },
  {
    slug: "insights", title: "Read your insights",
    summary: "Compare today, 7 days and 30 days, open the sections below and inspect exact daily values.",
    status: "published", duration: 47.517,
    poster: `${BASE}/posters/insights.jpg`, video: `${BASE}/insights.mp4`, captions: `${BASE}/insights.vtt`,
    steps: [
      "Choose Insights from the desktop sidebar.",
      "Choose Today, then 7 days, then 30 days to see the totals and chart recalculate for each range.",
      "Open Compare results for your plan, deadlines and updates.",
      "Open Work rhythm & evidence for session times and observed-app context. These describe your record, not a productivity score.",
      "Open View daily breakdown for exact values and linked records.",
    ],
    platformNote: "Charts are a descriptive record, not a performance score.",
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
      "Ask Otto to summarize your workday in the floating conversation, then ask in the in-app conversation. The film uses prepared demonstration facts, not an employee account.",
      "Ask which tasks are unfinished. Inspect the pending-task tool on both surfaces; a question does not complete work.",
      "Follow Set today's goal from the floating reminder into Plan your day. Build, review and confirm, or open the same flow from in-app Focus.",
      "Choose Listen on the compact recap and hear it read aloud. In the app, open Focus and use the recap's listening control.",
      "After listening, confirm the recap in the compact bubble without opening chat. The alternate in-app route lets you inspect notes before confirming.",
      "Review next-step suggestions individually: mark a task done, edit and add new work, or skip a suggestion. The in-app conversation has the same decisions.",
      "For an earlier recap, open floating Tasks and scroll Recent activity. View in app opens the corresponding Focus stream, not the main Tasks workspace.",
      "Follow Open EOD review into the main app, read the report and submit deliberately. You can also open EOD Review directly. Submitted means sent for review, not approved by a manager.",
    ],
    platformNote: "Floating Otto belongs to the desktop companion. Day summaries use Work Memory when enabled. This film demonstrates existing controls with fictional data; it does not promise a historical EOD-status lookup in chat.",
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
