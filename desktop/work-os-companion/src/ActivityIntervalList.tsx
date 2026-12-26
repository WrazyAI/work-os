import { useEffect, useMemo, useRef, useState } from "react";
import { useQueryClient, type InfiniteData } from "@tanstack/react-query";
import { isUnreviewedRecap } from "@wrazy/work-os-shared/recap-review";
import { ActivityIntervalCard } from "./ActivityIntervalCard";
import { decideActivityIntervalReview, fetchLatestActivityInterval, useActivityIntervalsQuery } from "./workOsQueries";
import { workOsKeys } from "./queryClient";
import { useNotificationsOrNull } from "./NotificationFlyouts";
import { RecapFilterButton, RecapFilterToast, useRecapFilter, type RecapFilterState } from "./RecapFilter";
import { RecapNextStepsToast, type RecapNextStepsToastState } from "./RecapNextStepsToast";
import type { RecapNextStepsMoment } from "./RecapNextStepsCard";
import { RecapSaveFeedback, recapDecisionPillPhase, type SaveRecap } from "./RecapSaveFeedback";
import type { PreviewResolver } from "./ScreenshotImage";
import type { ActivityIntervalCard as ActivityIntervalModel, ActivityIntervalsData } from "./types";

/** The Tasks tab's Recent activity stream: Activity Interval Reviews newest
 * first, oldest last, each able to reveal the exact frames it was built from.
 * Reads its own cached query so a new recap appears without reopening the tab. */
export function ActivityIntervalList({ date, enabled, timezone, onDecide, decidingId, pollMs, resolveSrc, onViewInApp, onListen, listeningId, filter, nextSteps, onRecapSaved, reveal = false, onRevealed }: {
  date: string | null;
  enabled: boolean;
  timezone?: string | null;
  onDecide: SaveRecap;
  decidingId?: string | null;
  pollMs?: number;
  resolveSrc?: PreviewResolver;
  /** Floating companion only: the main window's Recaps page, on one recap when
   * its card asks. */
  onViewInApp?: (interval?: ActivityIntervalModel) => void;
  /** Readings are offered on the companion's own cards. */
  onListen?: (id: string, revision: number | null) => void;
  listeningId?: string | null;
  /** The floating window lifts the control into its header; every other
   * surface lets the stream own it beside the title. */
  filter?: Pick<RecapFilterState, "unapprovedOnly" | "toggle"> & { toast?: string | null };
  /** The active post-approval next-steps moment, rendered as the in-window
   * decision toast. Generation status still drives the progress pill. */
  nextSteps?: RecapNextStepsToastState | null;
  /** Fired after any recap decision succeeds, so the host can start the same
   * next-steps pass for that recap (including older unapproved recaps). */
  onRecapSaved?: (interval: { id: string; label: string }) => void;
  /** A reminder asked for these recaps: once loaded, the stream comes to the
   * top, past however many tasks lead it. `onRevealed` spends the request, so
   * a later filter or visit leaves the reader where they are. */
  reveal?: boolean;
  onRevealed?: () => void;
}) {
  const streamRef = useRef<HTMLElement>(null);
  const localFilter = useRecapFilter();
  const filterState = filter ?? localFilter;
  const query = useActivityIntervalsQuery({
    enabled,
    date,
    pollMs,
    reviewStatus: filterState.unapprovedOnly ? "inferred" : "",
  });
  const settled = !query.isPending;
  useEffect(() => {
    if (!reveal || !settled) return;
    streamRef.current?.scrollIntoView({ block: "start" });
    onRevealed?.();
  }, [onRevealed, reveal, settled]);
  const queryClient = useQueryClient();
  const saveInFlight = useRef(false);
  const [saveFeedback, setSaveFeedback] = useState<{ date: string | null; phase: "saving" | "saved" | "failed"; error?: string } | null>(null);
  const currentFeedback = saveFeedback?.date === date ? saveFeedback : null;
  const saving = currentFeedback?.phase === "saving" || !!decidingId;
  const [savedHoldElapsed, setSavedHoldElapsed] = useState(false);
  const [lastApprovedId, setLastApprovedId] = useState<string | null>(null);
  const [lastNextStepsStatus, setLastNextStepsStatus] = useState<RecapNextStepsMoment["status"] | null>(null);
  const liveNextStepsStatus = lastApprovedId && nextSteps?.moment.intervalId === lastApprovedId
    ? nextSteps.moment.status
    : null;
  useEffect(() => {
    if (liveNextStepsStatus) setLastNextStepsStatus(liveNextStepsStatus);
  }, [liveNextStepsStatus]);
  // A drafting status is only meaningful while its live moment exists; if the
  // host withdraws that moment, fall back to the receipt so the pill clears.
  const retainedNextStepsStatus = lastNextStepsStatus && lastNextStepsStatus !== "drafting" ? lastNextStepsStatus : null;
  const activeNextStepsStatus = liveNextStepsStatus ?? (lastApprovedId ? retainedNextStepsStatus : null);
  useEffect(() => {
    if (currentFeedback?.phase !== "saved") {
      setSavedHoldElapsed(false);
      return undefined;
    }
    setSavedHoldElapsed(false);
    const timeout = window.setTimeout(() => setSavedHoldElapsed(true), 900);
    return () => window.clearTimeout(timeout);
  }, [currentFeedback?.phase, saveFeedback]);
  useEffect(() => {
    if (saveFeedback?.phase !== "saved") return undefined;
    // While generation is still running the pill stays until the pass settles;
    // terminal states keep the receipt briefly and then clear.
    if (activeNextStepsStatus === "drafting") return undefined;
    const timeout = window.setTimeout(() => setSaveFeedback(null), 4000);
    return () => window.clearTimeout(timeout);
  }, [activeNextStepsStatus, saveFeedback]);

  const decide: SaveRecap = async (id, action, feedback, expectedReviewVersion) => {
    if (saveInFlight.current || decidingId) return { saved: false };
    saveInFlight.current = true;
    setLastApprovedId(null);
    setLastNextStepsStatus(null);
    setSavedHoldElapsed(false);
    setSaveFeedback({ date, phase: "saving" });
    let result: Awaited<ReturnType<SaveRecap>>;
    try {
      result = await onDecide(id, action, feedback, expectedReviewVersion);
    } catch (value) {
      result = { saved: false, error: value instanceof Error ? value.message : "The recap decision could not be saved." };
    } finally {
      saveInFlight.current = false;
    }
    if (!result.saved) {
      setSaveFeedback(result.error ? { date, phase: "failed", error: result.error } : null);
      return result;
    }

    // Update both views from the completed decision, even if the filter
    // changed while saving. Independent reads can finish in the background.
    const cacheKey = workOsKeys.activityIntervals(date ?? "none");
    const saved = result.interval;
    if (saved) {
      queryClient.setQueryData<InfiniteData<ActivityIntervalsData>>(cacheKey, (current) => current && ({
        ...current,
        pages: current.pages.map((page) => ({
          ...page,
          intervals: page.intervals.map((entry) =>
            entry.id === id && (entry.reviewVersion ?? 0) <= (saved.reviewVersion ?? 0) ? { ...entry, ...saved } : entry),
        })),
      }));
    }
    queryClient.setQueryData<InfiniteData<ActivityIntervalsData>>([...cacheKey, "inferred"], (current) => {
      const containsRecap = current?.pages.some((page) => page.intervals.some((entry) => entry.id === id && isUnreviewedRecap(entry)));
      if (!current || !containsRecap) return current;
      return {
        ...current,
        pages: current.pages.map((page, index) => ({
          ...page,
          total: index === 0 ? Math.max(0, (page.total ?? page.intervals.length) - 1) : page.total,
          intervals: page.intervals.filter((entry) => entry.id !== id),
        })),
      };
    });
    setLastApprovedId(id);
    setSaveFeedback({ date, phase: "saved" });
    if (saved) onRecapSaved?.({ id: saved.id, label: saved.label });
    return result;
  };
  // A retry after the save receipt expired still reports generation progress
  // independently, until the poll settles on ready, empty, or failed.
  const retryingFollowUps = !saving && currentFeedback?.phase !== "saved" && liveNextStepsStatus === "drafting";
  const pillPhase = retryingFollowUps
    ? "suggesting" as const
    : recapDecisionPillPhase({
      saving,
      saved: currentFeedback?.phase === "saved",
      savedHoldElapsed,
      nextStepsStatus: activeNextStepsStatus,
    });
  const intervals = useMemo(() => query.data?.pages.flatMap((page) => page.intervals) ?? [], [query.data]);
  const visibleIntervals = filterState.unapprovedOnly ? intervals.filter(isUnreviewedRecap) : intervals;
  // The badge states the complete range (design §6.4); the open edge reports
  // the loaded window whenever more history exists.
  const total = query.data?.pages[0]?.total ?? intervals.length;

  return (
    <section ref={streamRef} className="chat-activity-stream" aria-label="Recent activity">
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
          {onViewInApp ? <button type="button" className="chat-activity-view" aria-label="View all recaps in the app" onClick={() => onViewInApp()}>View in app</button> : null}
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
              deciding={saving}
              showSavingFeedback={false}
              resolveSrc={resolveSrc}
              onListen={onListen}
              listening={listeningId === interval.id}
              onViewInApp={onViewInApp}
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
      <div className="chat-activity-save-dock">
        <RecapNextStepsToast nextSteps={nextSteps} />
        <RecapSaveFeedback phase={pillPhase} />
        {!saving && currentFeedback?.phase === "failed" ? <p className="chat-activity-error" role="alert">{currentFeedback.error}</p> : null}
      </div>
    </section>
  );
}

/** Self-contained stream for the in-app Focus tab: owns its decision calls and
 * cache invalidation so the dock can embed the same list without App-level
 * wiring. Renders only while a workday date is available. */
export function ActivityIntervalStream({ date, enabled = true, timezone, pollMs, onListen, listeningId, onViewRecaps, filter, nextSteps, onRecapSaved }: {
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
  /** Active next-steps moment shown in the in-app Recaps window. */
  nextSteps?: RecapNextStepsToastState | null;
  /** Starts next-step suggestions for whichever recap was approved. */
  onRecapSaved?: (interval: { id: string; label: string }) => void;
}) {
  const queryClient = useQueryClient();
  const notifications = useNotificationsOrNull();
  const decide: SaveRecap = async (id, action, feedback, expectedReviewVersion) => {
    let saved;
    try {
      saved = await decideActivityIntervalReview(id, action, feedback, expectedReviewVersion);
    } catch (value) {
      return { saved: false, error: value instanceof Error ? value.message : "The recap decision could not be saved." };
    }
    void queryClient.invalidateQueries({ queryKey: workOsKeys.activityIntervalLatest() });
    void queryClient.invalidateQueries({ queryKey: workOsKeys.activityIntervals(date ?? "none") });
    if (onViewRecaps && notifications) {
      void fetchLatestActivityInterval().then(({ pendingCount }) => pendingCount > 0, () => {
        const cached = queryClient.getQueryData<InfiniteData<ActivityIntervalsData>>(workOsKeys.activityIntervals(date ?? "none"));
        return Boolean(cached?.pages.some((page) => page.intervals.some((interval) => interval.id !== id && isUnreviewedRecap(interval))));
      }).then((remaining) => {
        if (remaining) {
          notifications.info(
            "Other recaps are still waiting for your review.",
            "You have unapproved recaps",
            { label: "View recaps", onClick: onViewRecaps },
            { icon: "otto", dismissAsAction: true },
          );
        }
      });
    }
    return { saved: true, interval: saved.interval };
  };
  return <ActivityIntervalList date={date} enabled={enabled} timezone={timezone} onDecide={decide} pollMs={pollMs} onListen={onListen} listeningId={listeningId} filter={filter} nextSteps={nextSteps} onRecapSaved={onRecapSaved} />;
}
