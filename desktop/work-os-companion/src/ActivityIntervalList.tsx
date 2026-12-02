import { useMemo, useState } from "react";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { isUnreviewedRecap } from "@wrazy/work-os-shared/recap-review";
import { ActivityIntervalCard } from "./ActivityIntervalCard";
import { decideActivityIntervalReview, fetchLatestActivityInterval, useActivityIntervalsQuery } from "./workOsQueries";
import { workOsKeys } from "./queryClient";
import { useNotificationsOrNull } from "./NotificationFlyouts";
import { RecapFilterButton, RecapFilterToast, useRecapFilter, type RecapFilterState } from "./RecapFilter";
import type { PreviewResolver } from "./ScreenshotGallery";
import type { ActivityIntervalsData } from "./types";

/** The Tasks tab's Recent activity stream: Activity Interval Reviews newest
 * first, oldest last, each able to reveal the exact frames it was built from.
 * Reads its own cached query so a new recap appears without reopening the tab. */
export function ActivityIntervalList({ date, enabled, timezone, onDecide, decidingId, pollMs, resolveSrc, onViewInApp, onListen, listeningId, filter }: {
  date: string | null;
  enabled: boolean;
  timezone?: string | null;
  onDecide: (id: string, action: "confirm" | "amend", feedback?: string, expectedReviewVersion?: number) => Promise<void>;
  decidingId: string | null;
  pollMs?: number;
  resolveSrc?: PreviewResolver;
  /** Floating companion only: jump to the Focus tab in the main window. */
  onViewInApp?: () => void;
  /** Readings are offered on the companion's own cards. */
  onListen?: (id: string, revision: number | null) => void;
  listeningId?: string | null;
  /** The floating window lifts the control into its header; every other
   * surface lets the stream own it beside the title. */
  filter?: Pick<RecapFilterState, "unapprovedOnly" | "toggle"> & { toast?: string | null };
}) {
  const localFilter = useRecapFilter();
  const filterState = filter ?? localFilter;
  const query = useActivityIntervalsQuery({
    enabled,
    date,
    pollMs,
    reviewStatus: filterState.unapprovedOnly ? "inferred" : "",
  });
  const queryClient = useQueryClient();
  const cacheKey = filterState.unapprovedOnly
    ? [...workOsKeys.activityIntervals(date ?? "none"), "inferred"]
    : workOsKeys.activityIntervals(date ?? "none");
  // The decision is already durable when this resolves. Reflect it in the open
  // stream immediately: the refetch can walk several pages, and leaving the
  // card looking unreviewed makes a successful approval read as a failure.
  const decide = async (id: string, action: "confirm" | "amend", feedback?: string, expectedReviewVersion?: number) => {
    await onDecide(id, action, feedback, expectedReviewVersion);
    queryClient.setQueryData<InfiniteData<ActivityIntervalsData>>(cacheKey, (current) => {
      if (!current) return current;
      return {
        ...current,
        pages: current.pages.map((page, index) => ({
          ...page,
          total: filterState.unapprovedOnly && index === 0 ? Math.max(0, (page.total ?? page.intervals.length) - 1) : page.total,
          intervals: filterState.unapprovedOnly
            ? page.intervals.filter((entry) => entry.id !== id)
            : page.intervals.map((entry) => entry.id === id ? {
              ...entry,
              reviewStatus: action === "confirm" ? "confirmed" as const : "amended" as const,
              reviewSource: "employee" as const,
              reviewVersion: (entry.reviewVersion ?? 0) + 1,
              employeeFeedback: action === "amend" ? (feedback ?? entry.employeeFeedback) : entry.employeeFeedback,
              reviewedAt: new Date().toISOString(),
            } : entry),
        })),
      };
    });
  };
  const intervals = useMemo(() => query.data?.pages.flatMap((page) => page.intervals) ?? [], [query.data]);
  const visibleIntervals = filterState.unapprovedOnly ? intervals.filter(isUnreviewedRecap) : intervals;
  // The badge states the complete range (design §6.4); the open edge reports
  // the loaded window whenever more history exists.
  const total = query.data?.pages[0]?.total ?? intervals.length;

  return (
    <section className="chat-activity-stream" aria-label="Recent activity">
      <header className="chat-activity-stream-head">
        <span className="chat-activity-eyebrow">Recent activity</span>
        {total > 0 ? <span className="chat-activity-count">{total}</span> : null}
        <span className="chat-activity-actions">
          {!filter ? (
            <span className="recap-filter-anchor">
              <RecapFilterButton state={filterState} />
              <RecapFilterToast message={filterState.toast ?? null} />
            </span>
          ) : null}
          {onViewInApp ? <button type="button" className="chat-activity-view" onClick={onViewInApp}>View in app</button> : null}
        </span>
      </header>
      {!date || query.isPending ? (
        <div className="chat-activity-skeletons" aria-hidden="true">
          <div className="chat-activity-skeleton" />
          <div className="chat-activity-skeleton" />
        </div>
      ) : query.isError ? (
        <div className="chat-activity-empty">
          <p>Activity recaps could not be loaded.</p>
          <button type="button" className="chat-activity-quiet" onClick={() => void query.refetch()}>Retry</button>
        </div>
      ) : filterState.unapprovedOnly && visibleIntervals.length === 0 ? (
        <div className="chat-activity-empty">
          <p>No unapproved recaps.</p>
          <small>No ready recap is waiting for your review.</small>
          <button type="button" className="chat-activity-quiet" onClick={filterState.toggle}>Show all recaps</button>
        </div>
      ) : intervals.length === 0 ? (
        <div className="chat-activity-empty">
          <p>No activity recaps yet.</p>
          <small>Otto will summarize each work interval after your next check-in.</small>
        </div>
      ) : (
        <div className="chat-activity-list">
          {visibleIntervals.map((interval) => (
            <ActivityIntervalCard
              key={interval.id}
              interval={interval}
              timezone={timezone}
              currentDate={query.data?.pages[0]?.date ?? date}
              onDecide={decide}
              deciding={decidingId === interval.id}
              resolveSrc={resolveSrc}
              onListen={onListen}
              listening={listeningId === interval.id}
            />
          ))}
        </div>
      )}
      {query.isFetchingNextPage ? (
        <div className="chat-activity-skeletons" aria-hidden="true">
          <div className="chat-activity-skeleton" />
          <div className="chat-activity-skeleton" />
        </div>
      ) : null}
      {query.hasNextPage ? (
        <div className="chat-activity-more">
          <small>{`Showing ${intervals.length} of ${total}`}</small>
          <button
            type="button"
            className="chat-activity-more-button"
            disabled={query.isFetchingNextPage}
            onClick={() => void query.fetchNextPage()}
          >
            {query.isFetchingNextPage ? "Loading recaps…" : query.isFetchNextPageError ? "Retry load more" : "Load more"}
          </button>
        </div>
      ) : null}
    </section>
  );
}

/** Self-contained stream for the in-app Focus tab: owns its decision calls and
 * cache invalidation so the dock can embed the same list without App-level
 * wiring. Renders only while a workday date is available. */
export function ActivityIntervalStream({ date, enabled = true, timezone, pollMs, onListen, listeningId, onViewRecaps, filter }: {
  date: string | null;
  enabled?: boolean;
  timezone?: string | null;
  pollMs?: number;
  /** Read a recap aloud. Offered on both surfaces, so both wire the control. */
  onListen?: (id: string, revision: number | null) => void;
  listeningId?: string | null;
  /** Opens the recap stream after a decision leaves older recaps waiting. */
  onViewRecaps?: () => void;
  /** The in-app header lifts the control, matching the floating window. */
  filter?: RecapFilterState;
}) {
  const queryClient = useQueryClient();
  const notifications = useNotificationsOrNull();
  const [decidingId, setDecidingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const decide = async (id: string, action: "confirm" | "amend", feedback?: string, expectedReviewVersion?: number) => {
    setDecidingId(id);
    setError(null);
    try {
      await decideActivityIntervalReview(id, action, feedback, expectedReviewVersion);
      void queryClient.invalidateQueries({ queryKey: workOsKeys.activityIntervalLatest() });
      // The decision is settled; the optional queue-count read must not keep
      // the card in its Saving state.
      setDecidingId(null);
      let remaining = false;
      try {
        remaining = (await fetchLatestActivityInterval()).pendingCount > 0;
      } catch {
        const cached = queryClient.getQueryData<InfiniteData<ActivityIntervalsData>>(workOsKeys.activityIntervals(date ?? "none"));
        remaining = Boolean(cached?.pages.some((page) => page.intervals.some((interval) =>
          interval.id !== id && interval.generationStatus === "ready" && interval.reviewStatus === "inferred")));
      }
      if (remaining && onViewRecaps && notifications) {
        notifications.info(
          "Other recaps are still waiting for your review.",
          "You have unapproved recaps",
          { label: "View recaps", onClick: onViewRecaps },
          { icon: "otto", dismissAsAction: true },
        );
      }
      await queryClient.invalidateQueries({ queryKey: workOsKeys.activityIntervals(date ?? "none") });
    } catch (value) {
      setError(value instanceof Error ? value.message : "The recap decision could not be saved.");
    } finally {
      setDecidingId(null);
    }
  };
  return <>
    {error ? <p className="chat-activity-error" role="alert">{error}</p> : null}
    <ActivityIntervalList date={date} enabled={enabled} timezone={timezone} onDecide={decide} decidingId={decidingId} pollMs={pollMs} onListen={onListen} listeningId={listeningId} filter={filter} />
  </>;
}
