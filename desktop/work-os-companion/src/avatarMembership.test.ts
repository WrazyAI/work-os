import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { AVATAR_MEMBERSHIP_TTL_MS, createMembershipCache } from "./avatarMembership";

describe("createMembershipCache", () => {
  it("reuses a fresh value and refetches after the TTL", async () => {
    let t = 0; let calls = 0;
    const cache = createMembershipCache<number>(1_000, () => t);
    const fetcher = async () => ++calls;
    expect(await cache.get(fetcher)).toBe(1);
    t = 999; expect(await cache.get(fetcher)).toBe(1);
    t = 1_000; expect(await cache.get(fetcher)).toBe(2);
  });

  it("does not cache failures", async () => {
    const cache = createMembershipCache<number>(1_000, () => 0);
    await expect(cache.get(async () => { throw new Error("401"); })).rejects.toThrow("401");
    expect(await cache.get(async () => 7)).toBe(7);
  });

  it("never stores a value that resolves after clear (account switch)", async () => {
    const cache = createMembershipCache<string>(1_000, () => 0);
    let release!: (value: string) => void;
    const pending = cache.get(() => new Promise((resolve) => { release = resolve; }));
    cache.clear();
    release("old-account");
    expect(await pending).toBe("old-account");
    expect(await cache.get(async () => "new-account")).toBe("new-account");
  });

  it("refreshes the gate every few minutes", () => {
    expect(AVATAR_MEMBERSHIP_TTL_MS).toBe(5 * 60_000);
  });
});

describe("AvatarApp membership cache wiring", () => {
  const source = readFileSync(resolve(import.meta.dirname, "AvatarApp.tsx"), "utf8").replace(/\r\n/g, "\n");

  it("clears the cached membership on sign-out, not only on a 401 or session change", () => {
    const signOut = source.match(/listen\(OTTO_CONTEXT_CLEARED_EVENT, \(\) => \{([\s\S]*?)\}\)\.then/);
    expect(signOut?.[1]).toContain("membershipCache.clear();");
    expect(source.indexOf("const [membershipCache]")).toBeLessThan(source.indexOf("listen(OTTO_CONTEXT_CLEARED_EVENT"));
  });
});
