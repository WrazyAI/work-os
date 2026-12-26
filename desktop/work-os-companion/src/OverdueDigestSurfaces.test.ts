// The overdue count, the bell row's daily key, and the Tasks destination share
// one workday source. These guards keep the App wiring from drifting apart.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(`./${path}`, import.meta.url), "utf8");
const readRust = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

describe("overdue surfaces", () => {
  it("routes every overdue surface into the Overdue view", () => {
    const app = read("App.tsx");
    expect(app).toContain("sharedStatusQuery.data?.shiftDate ?? dayMonitor.sharedDay?.shiftDate ?? visibleDay?.shiftDate");
    expect(app).toContain("notificationKeysQuery.data?.overdueCount");
    expect(app).toContain("backlogQuery.data?.counts?.overdue");
    expect(app).toContain('setTaskView("overdue")');
    expect(app).toContain('status: "overdue"');
    expect(app).toContain("openOnly: true");
    expect(app).toContain("overdueHistory={");
    expect(app).toContain("overdueCount={overdueTaskCount}");
    expect(app).toContain("taskViewFocusRequest");
    expect(app).toContain("overdueDigestKey={");
    expect(app).toContain('taskView !== "overdue" && visibleDay?.shiftDate');
    expect(read("app/hooks/useTaskCacheMutations.ts")).toContain('["work-os", "notification-keys"]');
  });

  it("delivers a hidden-window overdue toast that opens the view", () => {
    expect(read("scheduler.ts")).toContain('"main" | "avatar" | "eod" | "memory" | "overdue"');
    expect(readRust("src-tauri/src/lib.rs")).toMatch(/"eod" \| "memory" \| "overdue" => "main"[\s\S]*target == "overdue"/);
    expect(readRust("src-tauri/src/lib.rs")).toContain('work-os://avatar-open-overdue');
    expect(read("App.tsx")).toContain('listen("work-os://avatar-open-overdue"');
  });

  it("shows one persistent digest and removes the per-task announcement", () => {
    const app = read("App.tsx");
    expect(app).not.toContain("OVERDUE_NOTIFIED_KEY");
    expect(app).not.toContain("unseenOverdueKeys");
    expect(app).toContain("overdueDigestCandidate");
    expect(app).toContain("overdueDigestDecision");
    expect(app).toContain("readOverdueDigestState");
    expect(app).toContain('notifications.persistent("overdue-digest"');
    expect(app).toContain('target: "overdue"');
  });
});
