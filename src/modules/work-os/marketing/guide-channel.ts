"use client";

import { useSyncExternalStore } from "react";
import type { DownloadChannel } from "./download-guides";

const subscribe = () => () => {};
const serverChannel = () => "stable" as const;
function browserChannel(): DownloadChannel {
  return new URLSearchParams(window.location.search).get("channel")?.trim().toLowerCase() === "nightly" ? "nightly" : "stable";
}

/** The guides are static pages, so the channel is read in the browser. */
export function useGuideChannel(): DownloadChannel {
  return useSyncExternalStore(subscribe, browserChannel, serverChannel);
}
