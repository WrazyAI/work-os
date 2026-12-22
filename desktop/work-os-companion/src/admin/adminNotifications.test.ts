import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import {
  ADMIN_OVERVIEW_STALE_AFTER_MS,
  adminRoleLabel,
  overviewStaleMessage,
  workspaceDegradedNotice,
} from "./adminNotifications";

describe("administration notifications", () => {
  it("reports a stale overview snapshot with its own generation time", () => {
    const now = Date.parse("2026-10-15T12:00:00.000Z");
    expect(overviewStaleMessage("2026-10-15T11:00:00.000Z", now)).toBe("This snapshot was generated 1h ago and may not reflect the current record.");
    expect(overviewStaleMessage(new Date(now - ADMIN_OVERVIEW_STALE_AFTER_MS + 1_000).toISOString(), now)).toBeNull();
    expect(overviewStaleMessage(null, now)).toBeNull();
    expect(overviewStaleMessage("not-a-date", now)).toBeNull();
    // Clock skew never reads as staleness.
    expect(overviewStaleMessage("2026-10-15T12:05:00.000Z", now)).toBeNull();
  });

  it("names only the degraded states the status endpoint reports", () => {
    expect(workspaceDegradedNotice({ schema: { ready: false, migration: "0021" } })?.title).toBe("Work OS schema is not ready");
    expect(workspaceDegradedNotice({ schema: { ready: true, migration: "0021" } })).toBeNull();
    expect(workspaceDegradedNotice(undefined)).toBeNull();
    // The schema caveat comes first: a missing migration is the blocking state.
    expect(workspaceDegradedNotice({ schema: { ready: false, migration: "0021" } })?.title).toBe("Work OS schema is not ready");
  });


  it("uses the role names the workspace's own selects show", () => {
    expect(adminRoleLabel("admin")).toBe("Administrator");
    expect(adminRoleLabel("manager")).toBe("Manager");
    expect(adminRoleLabel("employee")).toBe("Employee");
    expect(adminRoleLabel("")).toBe("member");
  });

  it("runs every administration receipt through the shared notification provider", () => {
    for (const page of ["OverviewPage.tsx", "TasksPage.tsx", "ReviewPage.tsx", "EvidencePage.tsx", "SettingsPage.tsx"]) {
      const source = readFileSync(new URL(`./${page}`, import.meta.url), "utf8");
      expect(source).toContain('from "../NotificationFlyouts"');
      expect(source).toContain("useNotifications()");
    }
  });

  it("keeps the admin flyout stack on the shared top-center position", () => {
    const css = readFileSync(new URL("./admin.css", import.meta.url), "utf8");
    // One position for every surface: the admin stylesheet declares no rule for
    // the shared stack, so an administration receipt lands at the top center of
    // the window exactly as it does in the employee view.
    expect(css).not.toContain("notification-flyouts");
  });

  it("leaves the employee flyout position untouched", () => {
    const css = [
      readFileSync(new URL("../styles/tokens-base.css", import.meta.url), "utf8"),
      readFileSync(new URL("../styles/legacy-surfaces.css", import.meta.url), "utf8"),
    ].join("\n");
    // The base contract the admin workspace now inherits verbatim.
    expect(css).toContain("top: max(18px, env(safe-area-inset-top))");
    expect(css).toContain("left: 50%");
    expect(css).toContain("transform: translateX(-50%)");
    expect(css).toContain("width: min(340px, calc(100vw - 36px))");
    expect(css).toContain("max-height: calc(100vh - 36px)");
    expect(css).toContain(".notification-flyouts { top: 12px; right: 12px; left: 12px; width: auto; transform: none; }");
  });

  it("keeps the open notifications panel above the admin receipt stack", () => {
    const css = readFileSync(new URL("../styles/notification-center.css", import.meta.url), "utf8");
    const layer = (source: string, selector: string) => Number(source.match(new RegExp(`\\${selector} \\{[^}]*?z-index: (\\d+)`))?.[1]);
    const flyouts = layer(readFileSync(new URL("../styles/tokens-base.css", import.meta.url), "utf8"), ".notification-flyouts");
    // One rule for both workspaces: receipts < scrim < panel.
    expect(flyouts).toBeGreaterThan(0);
    expect(layer(css, ".notifications-scrim")).toBeGreaterThan(flyouts);
    expect(layer(css, ".notifications-card")).toBeGreaterThan(layer(css, ".notifications-scrim"));
  });
});
