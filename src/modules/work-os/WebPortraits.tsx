"use client";

import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { normalizePortraitDirectory } from "@wrazy/work-os-shared/portrait";
import { PortraitProvider } from "@wrazy/work-os-shared/ui/Portrait";

export type WebPortraitScope = { organizationId: string; userId: string };

/** One portrait read for the page's account and workspace. Both are in the
 * cache key, so a switch starts from initials. A failed read keeps initials:
 * a portrait is never worth an error on someone else's page. */
export default function WebPortraits({ scope, children }: { scope: WebPortraitScope | null; children: ReactNode }) {
  const directory = useQuery({
    queryKey: ["work-os", "portraits", scope?.organizationId, scope?.userId],
    enabled: !!scope,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async ({ signal }) => {
      const response = await fetch("/api/work-os/portraits", {
        cache: "no-store", signal, headers: { "x-work-os-organization-id": scope!.organizationId },
      });
      if (!response.ok) throw new Error(`Portraits could not load (${response.status}).`);
      return normalizePortraitDirectory(await response.json(), scope!);
    },
  });
  return <PortraitProvider directory={directory.data ?? null}>{children}</PortraitProvider>;
}
