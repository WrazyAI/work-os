/**
 * Platform feature flags. The employee Evidence page is fully built, but stays
 * out of the employee workspace until its privacy acceptance gate passes (see
 * docs/design-exceptions.md). This flag is that gate: the rail, the Go menu,
 * and Insights references all read it, so `true` restores every way in.
 */
export const FEATURES = {
  evidence: false,
} as const;
