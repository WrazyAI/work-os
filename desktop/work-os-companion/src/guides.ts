import type { GuideView } from "./guideState";

export interface GuideDefinition {
  /** Header title, e.g. "How My Day works". */
  title: string;
  /** One sentence under the title: what the page is for. */
  promise: string;
  /** The steps, in order. Each has a clip in guideFilms.ts with the same title. */
  steps: { title: string; body: string }[];
}

/** One guide per workspace page. Copy says what the page does, in one short
 * sentence a step, and never scores or promises. */
export const PAGE_GUIDES: Record<GuideView, GuideDefinition> = {
  day: {
    title: "How My Day works",
    promise: "Plan it, work it, wrap it up.",
    steps: [
      { title: "Set your focus", body: "Write one line about today. Otto shapes a plan, and you confirm it." },
      { title: "Work your list", body: "Pin what comes next, then tick it off when it’s done." },
      { title: "Close your day", body: "Near the end of your shift, your report is drafted. Check it, then submit." },
    ],
  },
  tasks: {
    title: "How Tasks works",
    promise: "Everything on your plate, and everything you’ve finished.",
    steps: [
      { title: "Pick a view", body: "My Day, Unfinished, Overdue, Completed or All tasks." },
      { title: "Add a task", body: "Give it a name and a due date." },
      { title: "Open the details", body: "Add subtasks, change the date or attach evidence." },
    ],
  },
  review: {
    title: "How EOD Review works",
    promise: "Your day, already written up. You check it and send it.",
    steps: [
      { title: "Check the draft", body: "Fix a line, remove one, or add a suggestion." },
      { title: "See where it came from", body: "Evidence lists the tasks and activity behind the draft." },
      { title: "Submit it", body: "Read the summary, then send it to your manager." },
    ],
  },
  insights: {
    title: "How Insights works",
    promise: "Your own record. It never turns into a score.",
    steps: [
      { title: "Choose the range", body: "Today, 7 days or 30. Step back to see earlier periods." },
      { title: "Switch the measure", body: "See finished tasks, session time or check-ins." },
      { title: "Open a day", body: "Pick a day to see what was recorded." },
    ],
  },
  settings: {
    title: "How Settings works",
    promise: "Your details, this device and how Otto works with you.",
    steps: [
      { title: "Find any setting", body: "Type what you’re after and press Enter." },
      { title: "Make it yours", body: "Choose light or dark, the text size and Otto’s size." },
      { title: "Keep your details right", body: "Your name, working hours and privacy are in Profile." },
    ],
  },
  admin_overview: {
    title: "How Overview works",
    promise: "What needs you, and how the team is doing.",
    steps: [
      { title: "Start with what needs you", body: "Step through the open issues and go straight to each one." },
      { title: "See who’s on", body: "Open the team list to see who is working, paused or off." },
      { title: "Catch up on the day", body: "Updates, finished tasks and reports as they come in." },
    ],
  },
  admin_people: {
    title: "How People works",
    promise: "Everyone on the team, one click from their day.",
    steps: [
      { title: "Find someone", body: "Search by name, email or role, or filter by status." },
      { title: "Read their day", body: "Pick a person to see today’s recaps, tasks and report." },
      { title: "Open the full record", body: "Their schedule, recent days, reports and recaps." },
    ],
  },
  admin_tasks: {
    title: "How Tasks & Recaps works",
    promise: "Every task in the workspace, and the team’s recaps.",
    steps: [
      { title: "Narrow the list", body: "Jump to what’s overdue, or filter by person and project." },
      { title: "See the week", body: "Calendar shows what is due each day." },
      { title: "Add work for someone", body: "Name it, choose who does it and when it’s due." },
    ],
  },
  admin_review: {
    title: "How EOD Review works",
    promise: "Read each report, check it, then decide.",
    steps: [
      { title: "Work through the queue", body: "Reports wait here, by day, until you decide." },
      { title: "Check the evidence", body: "See the work behind a report without leaving it." },
      { title: "Decide", body: "Approve it, or ask for changes with a note." },
    ],
  },
  admin_payroll: {
    title: "How Payroll works",
    promise: "Check the hours, then approve them.",
    steps: [
      { title: "Start with what’s flagged", body: "Needs review holds the audits waiting on you." },
      { title: "Open an audit", body: "See each day’s hours and any question about them." },
      { title: "Run a new one", body: "Choose a person and a pay period." },
    ],
  },
  admin_insights: {
    title: "How Insights works",
    promise: "How the team’s work is going, without scores.",
    steps: [
      { title: "Set the range", body: "Compare 7, 30 or 90 days with the period before." },
      { title: "Switch the measure", body: "Tasks, session time, check-ins or reports." },
      { title: "Look at one person", body: "Open someone’s own numbers from the list." },
    ],
  },
  admin_evidence: {
    title: "How Evidence works",
    promise: "The record behind the work, and what’s missing from it.",
    steps: [
      { title: "Filter the record", body: "By kind, person, source or date." },
      { title: "Open a record", body: "See what happened, when, and whose work it was." },
      { title: "Find the gaps", body: "Coverage shows the days with nothing recorded." },
    ],
  },
  admin_settings: {
    title: "How Settings works",
    promise: "Your settings, and the workspace’s.",
    steps: [
      { title: "Yours or the workspace’s", body: "Personal is just for you. Workspace applies to everyone." },
      { title: "Choose who counts", body: "In People, switch off test accounts and shared inboxes." },
      { title: "Manage access", body: "Members decides who can sign in. Teams decides who reviews whom." },
    ],
  },
};
