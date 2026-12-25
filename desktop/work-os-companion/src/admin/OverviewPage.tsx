import { useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { RefreshCw } from "lucide-react";
import { useNotifications } from "../NotificationFlyouts";
import { ADMIN_OVERVIEW_STALE_KEY, overviewStaleMessage } from "./adminNotifications";
import { adminKeys, adminReadinessQueryOptions, fetchAdminOverview, normalizeAdminOverview, todayIso } from "./data";
import Dispatch, { DispatchSkeleton } from "./Dispatch";
import type { SectionMemory } from "./sectionMemory";
import type { AdminConcernSummary, AdminOverview, AdminSection, AdminSectionFocus } from "./types";
import { Button } from "../ui/Button";
import { readinessAttention } from "@wrazy/work-os-shared/admin-readiness";

export default function OverviewPage({ onOpenSection, onOpenPerson, onOpenRecaps, concerns, viewer, memory }: {
  onOpenSection: (section: AdminSection, focus?: AdminSectionFocus) => void;
  onOpenPerson: (personId: string) => void;
  onOpenRecaps: () => void;
  /** The shell already reads this for the rail badge; the page adds no request. */
  concerns?: AdminConcernSummary | null;
  viewer?: { personId: string | null; avatarUrl: string | null };
  memory?: SectionMemory;
}) {
  const notifications = useNotifications();
  const readiness = useQuery(adminReadinessQueryOptions());
  const overview = useQuery<AdminOverview>({
    queryKey: adminKeys.overview(todayIso()),
    queryFn: () => fetchAdminOverview(),
    // The cache can hold a record a previous build persisted; the page reads
    // the normalized shape either way.
    select: normalizeAdminOverview,
    staleTime: 30_000,
    // The dashboard's one deliberate poll: every 60 seconds while the window
    // is focused, so a hidden window never revalidates the snapshot unseen.
    refetchInterval: 60_000,
    refetchIntervalInBackground: false,
  });

  // A snapshot that stopped refreshing is a standing condition the page cannot
  // otherwise show: one persistent card under a stable key, cleared when a
  // fresh snapshot lands.
  const generatedAt = overview.data?.generatedAt ?? null;
  useEffect(() => {
    const message = overviewStaleMessage(generatedAt);
    if (!message) {
      notifications.clearPersistent(ADMIN_OVERVIEW_STALE_KEY);
      return;
    }
    notifications.persistent(ADMIN_OVERVIEW_STALE_KEY, message, "Overview is out of date", "info");
  }, [generatedAt, notifications]);

  // A failed refresh keeps the last snapshot on the desk, labelled as such.
  // Only a first load with nothing to show becomes a full-page error.
  const data = overview.data;
  if (!data) {
    if (overview.isPending && !overview.isError) return <DispatchSkeleton />;
    return (
      <div className="dispatch">
        <div className="dp-unavailable" role="alert">
          <h2>The overview didn’t load</h2>
          <p>Decisions, attendance and activity aren’t available yet, so nothing here can be counted as clear. Check your connection, then try again.</p>
          <Button kind="primary" trailingIcon={RefreshCw} className="dp-action" disabled={overview.isFetching} onClick={() => void overview.refetch()}>{overview.isFetching ? "Trying again" : "Try again"}</Button>
        </div>
      </div>
    );
  }

  return (
    <Dispatch
      data={data}
      attention={[
        ...data.attention.filter((item) => item.code !== "readiness_blocked"),
        ...readinessAttention(readiness.data),
      ]}
      readiness={{
        report: readiness.data ?? null,
        pending: readiness.isPending,
        // Setup that loaded once stays usable when its own refresh fails.
        error: readiness.isError && !readiness.data,
        onRetry: () => void readiness.refetch(),
      }}
      concerns={concerns}
      failed={overview.isError}
      refreshing={overview.isFetching}
      onRefresh={() => void overview.refetch()}
      viewer={viewer}
      memory={memory}
      onOpenSection={onOpenSection}
      onOpenPerson={onOpenPerson}
      onOpenRecaps={onOpenRecaps}
    />
  );
}
