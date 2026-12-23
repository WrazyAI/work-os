"use client";

import type { ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { normalizePersonPhotos, normalizePortraitDirectory, photoRetryDelay, type PersonPhotos } from "@wrazy/work-os-shared/portrait";
import { PortraitProvider } from "@wrazy/work-os-shared/ui/Portrait";

export type WebPortraitScope = { organizationId: string; userId: string };

async function read(path: string, scope: WebPortraitScope, signal: AbortSignal): Promise<unknown> {
  const response = await fetch(path, {
    cache: "no-store", signal, headers: { "x-work-os-organization-id": scope.organizationId },
  });
  if (!response.ok) throw new Error(`Portraits could not load (${response.status}).`);
  return response.json();
}

/** One portrait read for the page's account and workspace. Both are in the
 * cache key, so a switch starts from initials. A failed read keeps initials:
 * a portrait is never worth an error on someone else's page. */
export default function WebPortraits({ scope, children }: { scope: WebPortraitScope | null; children: ReactNode }) {
  const directory = useQuery({
    queryKey: ["work-os", "portraits", scope?.organizationId, scope?.userId],
    enabled: !!scope,
    staleTime: 5 * 60_000,
    retry: 1,
    queryFn: async ({ signal }) => normalizePortraitDirectory(await read("/api/work-os/portraits", scope!, signal), scope!),
  });
  // The photos people show. Their versions are in the key, so
  // an unchanged photo is read once. One that did not load is asked for again.
  const versions = JSON.stringify(Object.entries(directory.data?.photos ?? {}).sort(([left], [right]) => left < right ? -1 : 1));
  const photos = useQuery<PersonPhotos>({
    queryKey: ["work-os", "portrait-photos", scope?.organizationId, scope?.userId, versions],
    enabled: !!scope && versions !== "[]",
    staleTime: Infinity,
    refetchInterval: ({ state }) => photoRetryDelay(directory.data?.photos ?? {}, state.data, state.dataUpdateCount + state.errorUpdateCount),
    retry: 1,
    placeholderData: (previous, last) => last?.queryKey[2] === scope?.organizationId && last?.queryKey[3] === scope?.userId ? previous : undefined,
    queryFn: async ({ signal }) =>
      normalizePersonPhotos((await read("/api/work-os/portraits/photos", scope!, signal) as { photos?: unknown } | null)?.photos),
  });
  return <PortraitProvider directory={directory.data ?? null} photos={photos.data}>{children}</PortraitProvider>;
}
