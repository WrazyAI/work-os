"use client";

import { useSyncExternalStore } from "react";
import { detectPlatform, type DetectedPlatform } from "@/lib/work-os-installers";

/** Browser identity is fixed for this visit. A server snapshot avoids both a
 * hydration mismatch and an effect that copies external state into React. */
const subscribe = () => () => {};
const serverPlatform = () => "unknown" as const;
const serverHandheld = () => false;

function browserPlatform(): DetectedPlatform {
  const nav = navigator as Navigator & { userAgentData?: { platform?: string } };
  return detectPlatform({
    platform: nav.userAgentData?.platform || navigator.platform,
    userAgent: navigator.userAgent,
  });
}

/** Phones and tablets borrow desktop names ("like Mac OS X", "Linux;
 * Android", iPad as "Macintosh"), and Work OS cannot be installed on any of
 * them. */
function browserHandheld(): boolean {
  const agent = navigator.userAgent;
  return /Android|iPhone|iPad|iPod/i.test(agent)
    || (/Macintosh/i.test(agent) && navigator.maxTouchPoints > 1);
}

export function useVisitorPlatform(): { os: DetectedPlatform; handheld: boolean } {
  const os = useSyncExternalStore(subscribe, browserPlatform, serverPlatform);
  const handheld = useSyncExternalStore(subscribe, browserHandheld, serverHandheld);
  return { os, handheld };
}
