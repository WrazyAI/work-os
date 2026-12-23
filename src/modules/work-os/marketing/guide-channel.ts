"use client";

import { useEffect, useSyncExternalStore } from "react";
import { useSearchParams } from "next/navigation";
import type { DownloadChannel } from "./download-guides";

const listeners = new Set<() => void>();
const subscribe = (onChange: () => void) => {
  listeners.add(onChange);
  return () => { listeners.delete(onChange); };
};
const serverChannel = () => "stable" as const;
function browserChannel(): DownloadChannel {
  return new URLSearchParams(window.location.search).get("channel")?.trim().toLowerCase() === "nightly" ? "nightly" : "stable";
}

/** The guides are static pages, so the channel is read in the browser. */
export function useGuideChannel(): DownloadChannel {
  return useSyncExternalStore(subscribe, browserChannel, serverChannel);
}

/** Moving between the Nightly and Stable guide only changes the query, which
 * leaves the page mounted. This tells every reader to look again. Render it
 * once, inside Suspense, so the guide itself stays in the static HTML. */
export function GuideChannelSync() {
  const query = useSearchParams().toString();
  useEffect(() => { listeners.forEach((listener) => listener()); }, [query]);
  return null;
}
