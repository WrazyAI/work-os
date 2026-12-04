/** The floating companion re-checks its membership (the administration gate)
 * before personal reads. Membership changes rarely, so one read serves a few
 * minutes instead of one per day poll. Sign-out or an account change clears
 * it, a read that resolves after a clear is never stored, and failures are
 * never cached. */
export const AVATAR_MEMBERSHIP_TTL_MS = 5 * 60_000;

export type MembershipCache<T> = {
  get(fetcher: () => Promise<T>): Promise<T>;
  clear(): void;
};

export function createMembershipCache<T>(ttlMs: number, now: () => number = Date.now): MembershipCache<T> {
  let entry: { value: T; at: number } | null = null;
  let generation = 0;
  return {
    async get(fetcher) {
      if (entry && now() - entry.at < ttlMs) return entry.value;
      const started = generation;
      const value = await fetcher();
      if (started === generation) entry = { value, at: now() };
      return value;
    },
    clear() {
      generation += 1;
      entry = null;
    },
  };
}
