import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readBaseStyles } from "../styles/readStyles";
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
    for (const page of ["OverviewPage.tsx", "TasksPage.tsx", "ReviewPage.tsx", "EvidenceConnections.tsx", "SettingsPage.tsx"]) {
      const source = readFileSync(new URL(`./${page}`, import.meta.url), "utf8");
      expect(source).toContain('from "../NotificationFlyouts"');
      expect(source).toContain("useNotifications()");
    }
  });

  it("shares one card position with the employee view, clear of Otto's corner", () => {
    const admin = readFileSync(new URL("./admin.css", import.meta.url), "utf8");
    expect(admin).not.toContain("notification-flyouts");
    const css = readFileSync(new URL("../styles/notifications.css", import.meta.url), "utf8");
    // Above the closed launcher, beside either open chat, across from a panel.
    expect(css).toContain("body:has(.progress-dock) .notification-flyouts { --nc-bottom: calc(var(--launcher-size, 62px) + var(--launcher-inset, 24px) + 14px); }");
    // No window size may type that offset again, or cards sit on the launcher.
    expect(css.match(/body:has\(\.progress-dock\) \.notification-flyouts/g)).toHaveLength(1);
    expect(css).toContain("body:has(.progress-dock.open, .admin-otto-surface) .notification-flyouts { --nc-right: 516px;");
    expect(css).toMatch(/body:has\(\.work-os-side-panel, \.admin-drawer\) \.notification-flyouts \{[^}]*left: 0;/);
  });

  it("keeps the open notifications panel above the admin receipt stack", () => {
    const css = readFileSync(new URL("../styles/notification-center.css", import.meta.url), "utf8");
    const layer = (source: string, selector: string) => Number(source.match(new RegExp(`\\${selector} \\{[^}]*?z-index: (\\d+)`))?.[1]);
    const shared = readBaseStyles();
    const flyouts = layer(shared, ".notification-flyouts");
    // One rule for both workspaces: receipts < scrim < panel.
    expect(flyouts).toBeGreaterThan(0);
    expect(layer(css, ".notifications-scrim")).toBeGreaterThan(flyouts);
    expect(layer(css, ".notifications-card")).toBeGreaterThan(layer(css, ".notifications-scrim"));
    // Beside Otto in a narrow window the cards rise to 5150, so the scrim and
    // the panel rise with them.
    expect(shared).toContain("body:has(.progress-dock.open, .admin-otto-surface) .notifications-scrim { z-index: 5155; }");
    expect(shared).toContain("body:has(.progress-dock.open, .admin-otto-surface) .notifications-card { z-index: 5160; }");
  });
});
