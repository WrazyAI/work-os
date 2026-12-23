"use client";

import type { ReactNode } from "react";
import { PortraitBadge, usePortrait } from "@wrazy/work-os-shared/ui/Portrait";

/** A colleague's portrait inside a small chip or row that already prints their
 * name. Nothing is drawn, or the given fallback, when none is saved. */
export function PortraitDot({ personId, size, fallback = null }: {
  personId?: string | null; size: number; fallback?: ReactNode;
}) {
  const portrait = usePortrait({ personId });
  if (!portrait) return fallback;
  return <span aria-hidden="true" style={{ display: "inline-flex", flex: "none", width: size, height: size }}><PortraitBadge value={portrait} /></span>;
}
