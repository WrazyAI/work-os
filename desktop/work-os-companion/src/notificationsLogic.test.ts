import { describe, expect, it } from "vitest";
import { employeeBellItemKeys, latestReadyRecap, memoryCandidateIds, mergeSeenIds, notificationsBadgeCount, overdueDigestCandidate, overdueDigestDecision, overdueSummary, parseOverdueDigestState, readyRecap, recapSurfaceDecision, reduceRecapQueueBubble, unapprovedRecapsBubbleVisible, unreadBellCount, unseenMemoryIds } from "./notificationsLogic";
import type { ActivityInterval, MemoryFact } from "./types";
import { scopedPendingRecap } from "./notificationsLogic";

function fact(id: string, review_status: MemoryFact["review_status"]): MemoryFact {
  return { id, content: `Fact ${id}`, review_status, fact_key: null, local_date: null, occurred_at: "2026-10-07T09:00:00Z" };
}

function interval(id: string, windowStart: string, generationStatus: ActivityInterval["generationStatus"], reviewStatus: ActivityInterval["reviewStatus"]): ActivityInterval {
  return {
    id,
    windowStart,
    windowEnd: windowStart,
    label: `${id} label`,
    promptKind: "follow_up",
    generationStatus,
    reviewStatus,
    headline: null,
    detail: null,
    employeeFeedback: null,
    failureReason: null,
    generatedAt: null,
    reviewedAt: null,
    evidenceExpired: false,
    evidenceCount: 0,
    evidence: [],
  };
}

describe("recap launch selection", () => {
  it("an account boundary fences the previous prompt and restored recap turns", () => {
    const prompt = interval("private-a", "2026-11-12T15:00Z", "ready", "inferred");
    expect(scopedPendingRecap("org:a", "org:a", prompt, [prompt])?.id).toBe("private-a");
    expect(scopedPendingRecap("org:b", "org:a", prompt, [prompt])).toBeNull();
    expect(scopedPendingRecap("org:b", null, null, [prompt])).toBeNull();
  });
  it("uses server window-end and ID order and suppresses older pending recaps", () => {
    const older = { ...interval("a", "2026-11-12T14:30Z", "ready", "inferred"), windowEnd: "2026-11-12T15:00:00Z" };
    const approved = { ...interval("b", "2026-11-12T14:00Z", "ready", "confirmed"), windowEnd: "2026-11-12T15:00:00Z" };
    expect(latestReadyRecap([older, approved])?.id).toBe("b");
    expect(readyRecap([older, approved])).toBeNull();
    const watermark = { windowEnd: approved.windowEnd, id: approved.id };
    expect(recapSurfaceDecision({ latest: older, watermark, pendingRecap: null }).surface).toBe(false);
    expect(recapSurfaceDecision({ latest: { ...approved, id: "c", reviewStatus: "inferred" }, watermark, pendingRecap: null }).surface).toBe(true);
    expect(recapSurfaceDecision({ latest: older, watermark: null, pendingRecap: null }).surface, "a fresh launch can announce again").toBe(true);
  });
  it("selects the newest ready recap even when it is already approved", () => {
    const confirmed = interval("confirmed-newest", "2026-11-12T15:00:00.000Z", "ready", "confirmed");
    const olderPending = interval("older-pending", "2026-11-12T14:00:00.000Z", "ready", "inferred");
    expect(latestReadyRecap([olderPending, confirmed])?.id).toBe("confirmed-newest");
  });

  it("surfaces only an inferred newest recap that is newer than the session watermark", () => {
    const latest = interval("latest", "2026-11-12T15:00:00.000Z", "ready", "inferred");
    expect(recapSurfaceDecision({ latest, watermark: null, pendingRecap: null }).surface).toBe(true);
    expect(recapSurfaceDecision({ latest, watermark: { windowEnd: latest.windowEnd, id: latest.id }, pendingRecap: null }).surface).toBe(false);
    expect(recapSurfaceDecision({ latest: { ...latest, reviewStatus: "confirmed" }, watermark: null, pendingRecap: null })).toMatchObject({ surface: false, reason: "approved" });
    expect(recapSurfaceDecision({ latest, watermark: null, pendingRecap: { id: "newer-chat", windowEnd: "2026-11-12T16:00:00.000Z" } })).toMatchObject({ surface: false, reason: "already_pending" });
  });

  it("never moves the session watermark backward", () => {
    const approvedOlder = interval("approved-older", "2026-11-12T15:00:00.000Z", "ready", "confirmed");
    const watermark = { windowEnd: "2026-11-12T16:00:00.000Z", id: "newer" };
    expect(recapSurfaceDecision({ latest: approvedOlder, watermark, pendingRecap: null }).watermark).toEqual(watermark);
    const pendingOlder = interval("pending-older", "2026-11-12T15:00:00.000Z", "ready", "inferred");
    expect(recapSurfaceDecision({ latest: pendingOlder, watermark, pendingRecap: pendingOlder }).watermark).toEqual(watermark);
  });
});

describe("post-approval recap queue bubble", () => {
  it("stays up when the latest poll reports the approved newest recap", () => {
    let state = reduceRecapQueueBubble({ prompt: false, awaitingBeat: false }, { type: "approved" });
    state = reduceRecapQueueBubble(state, { type: "celebration-ended", pendingCount: 2 });
    expect(state.prompt).toBe(true);
    state = reduceRecapQueueBubble(state, { type: "pending-count", pendingCount: 2 });
    expect(state.prompt).toBe(true);
  });

  it("hides when the queue is empty or the employee opens it", () => {
    const shown = reduceRecapQueueBubble({ prompt: true, awaitingBeat: false }, { type: "pending-count", pendingCount: 0 });
    expect(shown.prompt).toBe(false);
    expect(reduceRecapQueueBubble({ prompt: true, awaitingBeat: false }, { type: "opened" }).prompt).toBe(false);
    expect(reduceRecapQueueBubble({ prompt: true, awaitingBeat: false }, { type: "surfaced" }).prompt).toBe(false);
  });

  it("renders only with remaining recaps and no other bubble", () => {
    expect(unapprovedRecapsBubbleVisible({ prompt: true, awaitingBeat: false }, 2, null)).toBe(true);
    expect(unapprovedRecapsBubbleVisible({ prompt: true, awaitingBeat: false }, 0, null)).toBe(false);
    expect(unapprovedRecapsBubbleVisible({ prompt: true, awaitingBeat: false }, 2, "recap")).toBe(false);
  });
});

describe("memory candidate notifications", () => {
  it("tracks only candidates, in stable order", () => {
    expect(memoryCandidateIds([fact("b", "candidate"), fact("a", "confirmed"), fact("c", "candidate")])).toEqual(["b", "c"]);
    expect(memoryCandidateIds(undefined)).toEqual([]);
  });

  it("announces only ids the registry has never seen", () => {
    expect(unseenMemoryIds(["a", "b"], ["a"])).toEqual(["b"]);
    expect(unseenMemoryIds(["a"], ["a", "b"])).toEqual([]);
    expect(unseenMemoryIds([], [])).toEqual([]);
  });

  it("merges without duplicates and bounds the registry", () => {
    expect(mergeSeenIds(["a"], ["a", "b"])).toEqual(["a", "b"]);
    const many = Array.from({ length: 130 }, (_, index) => `id-${index}`);
    expect(mergeSeenIds([], many)).toHaveLength(120);
    expect(mergeSeenIds([], many).at(-1)).toBe("id-129");
  });
});

describe("ready recap selection", () => {
  it("picks the newest ready interval still awaiting review", () => {
    const recap = readyRecap([
      interval("older", "2026-10-07T13:00:00Z", "ready", "inferred"),
      interval("newer", "2026-10-07T14:00:00Z", "ready", "inferred"),
      interval("confirmed", "2026-10-07T15:00:00Z", "ready", "confirmed"),
      interval("preparing", "2026-10-07T16:00:00Z", "preparing", "inferred"),
    ]);
    expect(recap).toBeNull();
  });

  it("has nothing to surface when every recap is decided or unfinished", () => {
    expect(readyRecap([interval("confirmed", "2026-10-07T15:00:00Z", "ready", "confirmed")])).toBeNull();
    expect(readyRecap([interval("failed", "2026-10-07T15:00:00Z", "failed", "inferred")])).toBeNull();
    expect(readyRecap(undefined)).toBeNull();
  });

});

describe("overdue summary", () => {
  it("names the count in the singular and plural", () => {
    expect(overdueSummary(1)).toBe("1 task is overdue");
    expect(overdueSummary(3)).toBe("3 tasks are overdue");
  });
});

describe("overdue digest", () => {
  it("announces once per account and workday, only for an unread positive count", () => {
    const base = {
      account: "org:person",
      date: "2026-12-10",
      count: 3,
      digestKey: "overdue:digest:2026-12-10",
      readKeys: new Set<string>(),
      state: null,
    };
    expect(overdueDigestDecision(base)).toBe(true);
    expect(overdueDigestDecision({ ...base, state: { account: "org:person", date: "2026-12-10" } })).toBe(false);
    expect(overdueDigestDecision({ ...base, date: "2026-12-11", digestKey: "overdue:digest:2026-12-11", state: { account: "org:person", date: "2026-12-10" } })).toBe(true);
    expect(overdueDigestDecision({ ...base, readKeys: new Set(["overdue:digest:2026-12-10"]) })).toBe(false);
    expect(overdueDigestDecision({ ...base, count: 0 })).toBe(false);
    expect(overdueDigestDecision({ ...base, account: null })).toBe(false);
    expect(overdueDigestDecision({ ...base, digestKey: null })).toBe(false);
  });

  it("falls back to the local workday and backlog count on an older server", () => {
    expect(overdueDigestCandidate({ keys: undefined, workdayDate: "2026-12-10", backlogCount: 2 })).toEqual({ digestKey: "overdue:digest:2026-12-10", digestDate: "2026-12-10", count: 2 });
    expect(overdueDigestCandidate({ keys: { overdueCount: 3 }, workdayDate: "2026-12-10", backlogCount: 2 })).toEqual({ digestKey: "overdue:digest:2026-12-10", digestDate: "2026-12-10", count: 3 });
    expect(overdueDigestCandidate({ keys: undefined, workdayDate: null, backlogCount: 2 })).toEqual({ digestKey: null, digestDate: null, count: 2 });
  });

  it("parses only a bounded account and calendar date", () => {
    expect(parseOverdueDigestState({ account: "org:person", date: "2026-12-10" })).toEqual({ account: "org:person", date: "2026-12-10" });
    expect(parseOverdueDigestState({ account: "", date: "2026-12-10" })).toBeNull();
    expect(parseOverdueDigestState({ account: "org:person", date: "12/10/2026" })).toBeNull();
    expect(parseOverdueDigestState(null)).toBeNull();
  });
});

describe("badge counts", () => {
  it("counts memories, one recap slot, overdue tasks, and outstanding days together", () => {
    expect(notificationsBadgeCount({ memoryCandidates: 3, recapReady: true, overdueTasks: 2, outstandingEodDays: 2 })).toBe(8);
    expect(notificationsBadgeCount({ memoryCandidates: 0, recapReady: false, overdueTasks: 0, outstandingEodDays: 0 })).toBe(0);
  });
});

describe("bell read state", () => {
  it("counts only unread keys while preserving the current item order", () => {
    const keys = {
      memory: ["memory:1", "memory:2"],
      recap: "recap:r1:1",
      overdue: ["overdue:t1:2026-12-04"],
      overdueDigest: "overdue:digest:2026-12-04",
      eod: ["eod:2026-12-03:no_draft", "eod:2026-12-02:draft_unsubmitted"],
    };
    expect(employeeBellItemKeys(keys)).toEqual([
      "memory:1", "memory:2", "recap:r1:1", "overdue:t1:2026-12-04", "overdue:digest:2026-12-04",
      "eod:2026-12-03:no_draft", "eod:2026-12-02:draft_unsubmitted",
    ]);
    expect(unreadBellCount(keys, new Set(["memory:1", "recap:r1:1"]))).toBe(4);
    expect(unreadBellCount(keys, new Set(employeeBellItemKeys(keys)))).toBe(0);
    expect(unreadBellCount({ memory: [], recap: null, overdue: [], eod: [] }, new Set())).toBe(0);
  });

  it("keeps the daily row key from inflating the overdue badge", () => {
    const overdue = ["overdue:a:2026-12-01", "overdue:b:2026-12-01", "overdue:c:2026-12-01"];
    const digest = "overdue:digest:2026-12-10";
    expect(unreadBellCount({ memory: [], recap: null, overdue, eod: [], overdueDigest: digest }, new Set())).toBe(3);
    expect(unreadBellCount({ memory: [], recap: null, overdue, eod: [], overdueDigest: digest }, new Set(overdue))).toBe(1);
    expect(unreadBellCount({ memory: [], recap: null, overdue, eod: [], overdueDigest: digest }, new Set([...overdue, digest]))).toBe(0);
  });

  it("counts a large returned overdue key set without overflow", () => {
    const overdue = Array.from({ length: 501 }, (_, index) => `overdue:task-${index}:2026-12-01`);
    expect(unreadBellCount({ memory: [], recap: null, overdue, eod: [], overdueDigest: "overdue:digest:2026-12-10" }, new Set())).toBe(501);
  });
});
