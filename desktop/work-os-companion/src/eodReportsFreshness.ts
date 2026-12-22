import type { QueryClient } from "@tanstack/react-query";
import { workOsKeys } from "./queryClient";

/** An autosave changes a row in the EOD archive. The archive is not on screen
 * while someone writes, so note it as out of date without fetching each time. */
export function markEodReportsStale(client: QueryClient): void {
  void client.invalidateQueries({ queryKey: workOsKeys.eodReports(), refetchType: "none" });
}

/** Loads the archive again when it opens, only if something changed. */
export function refreshStaleEodReports(client: QueryClient): Promise<void> {
  return client.refetchQueries({ queryKey: workOsKeys.eodReports(), stale: true });
}
