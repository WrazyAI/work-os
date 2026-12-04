import { describe, expect, it } from "vitest";
import { engagementEvent, mergeEngagementBatch, readOrCreateDeviceId } from "./engagement";

function storage(initial: Record<string, string> = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem: (key: string) => values.get(key) ?? null,
    setItem: (key: string, value: string) => { values.set(key, value); },
  };
}

describe("engagement client identity", () => {
  it("creates one stable device id and reuses it", () => {
    const store = storage();
    const first = readOrCreateDeviceId(store);
    const second = readOrCreateDeviceId(store);
    expect(first).toMatch(/^[0-9a-f-]{20,}$/i);
    expect(second).toBe(first);
  });

  it("uses an existing device id", () => {
    expect(readOrCreateDeviceId(storage({ "work-os.device-id.v1": "device-1" }))).toBe("device-1");
  });
});

describe("engagement event drafting", () => {
  it("fills the event identity fields once", () => {
    const event = engagementEvent("prompt.fired", {
      promptKey: "eod:2026-12-04",
      surface: "desktop_toast",
      permissionState: "granted",
    });
    expect(event.eventType).toBe("prompt.fired");
    expect(event.promptKey).toBe("eod:2026-12-04");
    expect(event.surface).toBe("desktop_toast");
    expect(event.permissionState).toBe("granted");
    expect(Date.parse(event.occurredAt)).toBeGreaterThan(0);
    expect(event.idempotencyKey).toMatch(/^[0-9a-z-]{20,}$/i);
  });

  it("caps a batch and keeps the newest events", () => {
    const events = Array.from({ length: 55 }, (_, index) => engagementEvent("bell.opened", { metadata: { index } }));
    const batch = mergeEngagementBatch([], events, 50);
    expect(batch).toHaveLength(50);
    expect(batch[0]?.metadata).toEqual({ index: 5 });
    expect(batch[49]?.metadata).toEqual({ index: 54 });
  });
});
