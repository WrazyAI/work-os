import { activityIntervalFullView, getActivityIntervalForPerson, isoInstant, type ActivityIntervalView } from "./work-os-activity-intervals";
import type { WorkOsAccess } from "./work-os-api";
import { ghlActivityDescription, listGhlActivity, resolveGhlScope } from "./work-os-ghl-activity";
import { listGithubActivity } from "./work-os-github-activity";

type Citation = NonNullable<ActivityIntervalView["recordedActivity"]>[number];

export type RecordedEvidenceEvent = {
  /** Null only for a cited event that can no longer be read. */
  eventId: string | null;
  source: "github" | "ghl";
  relation: "performed" | "triggered";
  description: string;
  url: string | null;
  at: string | null;
};
export type RecordedEvidence = RecordedEvidenceEvent & {
  /** The recap cites this event. */
  used: boolean;
};
/** `failed` is never shown as an empty hour; `off` means the organization does
 * not collect this source. */
export type RecordedEvidenceSource = { state: "ready" | "off" | "failed"; capped: boolean };
export type RecapEvidence = {
  interval: ActivityIntervalView;
  recorded: RecordedEvidence[];
  sources: { github: RecordedEvidenceSource; ghl: RecordedEvidenceSource };
};

const words = (value: string) => value.toLowerCase().replace(/\s+/g, " ").trim();

/** Marks the events a recap cites. GitHub citations carry no event id and one
 * link can hold several events, so each citation claims one event: the one with
 * its words, otherwise the first with its link. */
export function markRecordedEvidence(events: readonly RecordedEvidenceEvent[], cited: readonly Citation[]): RecordedEvidence[] {
  const used = new Set<number>();
  const unread: RecordedEvidence[] = [];
  for (const citation of cited) {
    const source = citation.source === "ghl" ? "ghl" : "github";
    const text = words(citation.description);
    const open = events.flatMap((event, index) =>
      !used.has(index) && event.source === source && event.relation === citation.relation ? [{ event, index }] : []);
    const sameWords = ({ event }: { event: RecordedEvidenceEvent }) => {
      const own = words(event.description);
      return own.includes(text) || text.includes(own);
    };
    const linked = citation.url ? open.filter(({ event }) => event.url === citation.url) : [];
    const match = citation.eventId
      ? open.find(({ event }) => event.eventId === citation.eventId)
      : linked.find(sameWords) ?? linked[0] ?? (citation.url ? undefined : open.find(sameWords));
    if (match) used.add(match.index);
    else unread.push({ eventId: null, source, relation: citation.relation, description: citation.description, url: citation.url, at: null, used: true });
  }
  return [...events.map((event, index) => ({ ...event, used: used.has(index) })), ...unread];
}

const defaultDeps = {
  loadInterval: getActivityIntervalForPerson,
  view: activityIntervalFullView,
  listGithub: listGithubActivity,
  ghlScope: resolveGhlScope,
  listGhl: listGhlActivity,
};
export type RecapEvidenceDeps = typeof defaultDeps;

type SourceRead = RecordedEvidenceSource & { events: RecordedEvidenceEvent[] };
const OFF: SourceRead = { state: "off", capped: false, events: [] };

async function readSource(name: string, read: () => Promise<SourceRead>): Promise<SourceRead> {
  try {
    return await read();
  } catch (error) {
    console.warn(`recap ${name} evidence read failed`, error instanceof Error ? error.message : error);
    return { state: "failed", capped: false, events: [] };
  }
}

/** One of the signed-in person's own recaps with everything recorded for them
 * in its window. Read only, so an older recap can show what it missed without
 * being rewritten. Another person's id answers null, like one that never was. */
export async function recapEvidence(access: WorkOsAccess, intervalId: string, deps: RecapEvidenceDeps = defaultDeps): Promise<RecapEvidence | null> {
  const personId = access.personId;
  if (!personId || !/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(intervalId)) return null;
  const row = await deps.loadInterval(access, intervalId);
  if (!row) return null;
  const from = isoInstant(row.window_start) ?? "";
  const through = isoInstant(row.window_end) ?? "";
  const [interval, github, ghl] = await Promise.all([
    deps.view(row),
    access.featureFlags.github_evidence !== true ? OFF : readSource("GitHub", async () => {
      const activity = await deps.listGithub({ organizationId: access.organizationId, personId, windowStart: from, windowEnd: through });
      return {
        state: "ready", capped: activity.capped,
        events: activity.items.map((item) => ({
          eventId: item.eventId ?? null, source: "github" as const, relation: item.relation,
          description: item.description, url: item.url, at: isoInstant(item.at),
        })),
      };
    }),
    access.featureFlags.ghl_evidence !== true ? OFF : readSource("GHL", async () => {
      const scope = await deps.ghlScope(access.organizationId);
      if (!scope) return OFF;
      const activity = await deps.listGhl({ scope, personId, from, through, includeOrganizationContext: false });
      return {
        state: "ready", capped: activity.capped,
        // The same rule the recap writer follows: only what this person did.
        // Message excerpts stay on the server.
        events: activity.items.filter((item) => item.relation === "performed" && !item.snapshot && item.occurredAt).map((item) => ({
          eventId: item.eventId, source: "ghl" as const, relation: "performed" as const,
          description: ghlActivityDescription(item), url: item.sourceUrl, at: isoInstant(item.occurredAt),
        })),
      };
    }),
  ]);
  const events = [...github.events, ...ghl.events].sort((left, right) => String(left.at).localeCompare(String(right.at)));
  return {
    interval,
    recorded: markRecordedEvidence(events, interval.recordedActivity ?? []),
    sources: { github: { state: github.state, capped: github.capped }, ghl: { state: ghl.state, capped: ghl.capped } },
  };
}
