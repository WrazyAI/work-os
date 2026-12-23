import { isoDaysAgo } from "./data";
import { PEOPLE } from "./adminFixtures";

export const sources = ["GitHub", "GoHighLevel", "Worktivity", "Loom"] as const;
export const kinds = ["Work", "Calls", "Emails", "Texts", "Context"] as const;
type Source = (typeof sources)[number];
type Kind = (typeof kinds)[number];

export type Entry = {
  id: string;
  day: string;
  time: string;
  person: string;
  name: string;
  source: Source;
  kind: Kind;
  title: string;
  note: string;
  status: string;
  origin: string;
  disputed: boolean;
};
const events: [number, Source, Kind, string, string, string, string][] = [
  [
    1,
    "GitHub",
    "Work",
    "Pull request merged",
    "Merged the checkout retry fix into the main branch. Two files changed and the release checks passed.",
    "Merged",
    "wrazy/portal · #482",
  ],
  [
    0,
    "Loom",
    "Work",
    "Client portal walkthrough",
    "A four-minute walkthrough of the revised onboarding screens and the remaining design questions.",
    "Shared",
    "Design · Portal",
  ],
  [
    5,
    "GoHighLevel",
    "Calls",
    "Outbound call",
    "Connected with the contact for 6 minutes and 12 seconds. Only call metadata is available.",
    "Completed",
    "Support · Calls",
  ],
  [
    2,
    "Worktivity",
    "Context",
    "Design session observed",
    "Figma and Notion activity was recorded in the same session. Activity alone does not establish completion.",
    "Observed",
    "Desktop · App activity",
  ],
  [
    3,
    "GoHighLevel",
    "Emails",
    "Follow-up email sent",
    "The provider recorded an outgoing email. Message content is unavailable in this sample.",
    "Sent",
    "Operations · Email",
  ],
  [
    4,
    "GitHub",
    "Work",
    "Review submitted",
    "Reviewed the navigation changes and requested a keyboard focus fix.",
    "Reviewed",
    "wrazy/portal · #479",
  ],
  [
    -1,
    "GoHighLevel",
    "Texts",
    "Reminder text sent",
    "An automated appointment reminder was sent. No employee is credited for this action.",
    "Automation",
    "Workflow · Reminders",
  ],
  [
    6,
    "Worktivity",
    "Context",
    "Research session observed",
    "A browsing session was recorded. The employee disputed attribution of this interval.",
    "Disputed",
    "Desktop · Activity",
  ],
  [
    7,
    "GitHub",
    "Work",
    "Release notes updated",
    "Pushed the release notes and corrected two deployment instructions.",
    "Pushed",
    "wrazy/docs · main",
  ],
  [
    0,
    "GoHighLevel",
    "Calls",
    "Outbound call",
    "The contact did not answer. No conversation was recorded.",
    "No answer",
    "Design · Calls",
  ],
  [
    2,
    "GitHub",
    "Work",
    "API checks passed",
    "The test workflow finished for the billing webhook update. This is a repository event.",
    "Passed",
    "wrazy/api · #203",
  ],
  [
    -1,
    "GoHighLevel",
    "Calls",
    "Inbound call",
    "No agent was identified. The contact owner is not treated as the caller.",
    "Unattributed",
    "Support · Calls",
  ],
  [
    1,
    "Worktivity",
    "Context",
    "Editor activity recorded",
    "The activity provider recorded an editor and a terminal during this interval.",
    "Observed",
    "Desktop · App activity",
  ],
  [
    4,
    "Loom",
    "Work",
    "Prototype handoff",
    "Shared a short design walkthrough with the engineering team.",
    "Shared",
    "Design · Library",
  ],
  [
    3,
    "GoHighLevel",
    "Texts",
    "Confirmation text sent",
    "An outgoing message was recorded for a scheduled appointment.",
    "Sent",
    "Operations · Messages",
  ],
  [
    5,
    "GoHighLevel",
    "Emails",
    "Support reply sent",
    "An outgoing support reply was recorded. The body is not included.",
    "Sent",
    "Support · Email",
  ],
];
export function sampleEntries(at: Date, state: string | null) {
  const days = Array.from({ length: 14 }, (_, i) => isoDaysAgo(i, at));
  const rows: Entry[] = [];
  days.forEach((day, d) => {
    const n = d === 0 ? 12 : [7, 10, 4, 0, 8, 12, 6, 9, 3, 11, 0, 5, 8][d - 1];
    for (let j = 0; j < n; j++) {
      const [index, source, kind, title, note, status, origin] = events[(j + d * 5) % events.length];
      const person = PEOPLE[index];
      const t = 1012 - j * 43 - d * 3;
      rows.push({
        id: "EV-" + (4821 - d * 18 - j),
        day,
        time: String(Math.floor(t / 60)).padStart(2, "0") + ":" + String(t % 60).padStart(2, "0"),
        source,
        kind,
        title,
        note,
        status,
        origin,
        name: person?.name ?? (status === "Automation" ? "Automation" : "Unknown actor"),
        person: person?.id ?? "other",
        disputed: status === "Disputed",
      });
    }
  });
  return { days, rows: state === "empty" ? [] : state === "sparse" ? rows.slice(0, 1) : rows };
}
