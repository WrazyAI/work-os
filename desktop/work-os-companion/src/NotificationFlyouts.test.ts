import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { appendNotification, MAX_VISIBLE_NOTIFICATIONS, notificationAriaRole, notificationAutoDismissMs, NotificationFlyouts, orderNotifications, visibleNotifications, type AppNotification } from "./NotificationFlyouts";

describe("application notification flyouts", () => {
  it("renders failures as assertive red flyouts and successes as green status flyouts", () => {
    const notifications: AppNotification[] = [
      { id: "failure", tone: "error", title: "Could not save", message: "The workspace rejected the task." },
      { id: "success", tone: "success", title: "Task created", message: "The workspace confirmed the new task." },
    ];
    const markup = renderToStaticMarkup(createElement(NotificationFlyouts, { notifications, onDismiss: () => undefined }));
    expect(markup).toContain('class="notification-flyout error transient"');
    expect(markup).toContain('role="alert"');
    expect(markup).toContain('class="notification-flyout success transient"');
    expect(markup).toContain('role="status"');
    expect(markup).toContain("Dismiss Task created");
  });

  it("renders the post-approval unapproved-recaps message with its queue action", () => {
    const markup = renderToStaticMarkup(createElement(NotificationFlyouts, {
      notifications: [{ id: "recap-queue", tone: "info", title: "You have unapproved recaps", message: "Other recaps are still waiting for your review.", dismissAsAction: true, actions: [{ label: "View recaps", kind: "primary", onClick: () => undefined }] }],
      onDismiss: () => undefined,
    }));
    expect(markup).toContain("You have unapproved recaps");
    expect(markup).toContain("View recaps");
    expect(markup).toContain(">Dismiss</button>");
    expect(markup).not.toContain('class="notification-dismiss"');
  });

  it("keeps persistent flyouts until dismissal, apart from the receipt cap", () => {
    const persistent = appendNotification([], { tone: "info", title: "Work OS ready", message: "Worktivity is syncing.", persistence: "persistent", persistenceKey: "session" }, 2, 2);
    const updated = appendNotification(persistent, { tone: "info", title: "Work OS ready", message: "Activity is still syncing.", persistence: "persistent", persistenceKey: "session" }, 2, 2);
    const stacked = ["one", "two", "three"].reduce((current, message) => appendNotification(current, { tone: "success", title: "Done", message }, 2, 2), updated);
    expect(updated).toHaveLength(1);
    expect(updated[0]?.id).toBe(persistent[0]?.id);
    expect(stacked.filter((item) => item.persistence === "persistent")).toHaveLength(1);
    expect(stacked.filter((item) => item.persistence !== "persistent")).toHaveLength(2);
    const markup = renderToStaticMarkup(createElement(NotificationFlyouts, { notifications: stacked, onDismiss: () => undefined }));
    expect(markup).toContain('class="notification-flyout info persistent"');
    const persistentMarkup = renderToStaticMarkup(createElement(NotificationFlyouts, { notifications: updated, onDismiss: () => undefined }));
    expect(persistentMarkup).not.toContain("<i");
    expect(notificationAutoDismissMs(updated[0]!)).toBeNull();
  });

  it("deduplicates repeated messages and bounds receipts and failures separately", () => {
    const first = appendNotification([], { tone: "error", title: "Failed", message: "Try again." });
    const repeated = appendNotification(first, { tone: "error", title: "Failed", message: "Try again." });
    expect(repeated).toHaveLength(1);
    expect(repeated[0]?.id).not.toBe(first[0]?.id);
    const many = Array.from({ length: 9 }).reduce<AppNotification[]>((current, _, index) => appendNotification(
      appendNotification(current, { tone: "success", title: "Saved", message: `Receipt ${index}` }),
      { tone: "error", title: "Failed", message: `Failure ${index}` },
    ), []);
    expect(many.filter((item) => item.tone === "success").map((item) => item.message)).toEqual(["Receipt 6", "Receipt 7", "Receipt 8"]);
    expect(many.filter((item) => item.tone === "error")).toHaveLength(5);
  });

  it("never evicts a standing notice, however many arrive", () => {
    const standing = Array.from({ length: 7 }).reduce<AppNotification[]>((current, _, index) => appendNotification(current, {
      tone: "info", title: `Notice ${index}`, message: "Waiting.", persistence: "persistent", persistenceKey: `notice-${index}`,
    }), []);
    const busy = Array.from({ length: 6 }).reduce<AppNotification[]>((current, _, index) => appendNotification(current, { tone: "success", title: "Saved", message: `${index}` }), standing);
    expect(busy.filter((item) => item.persistence === "persistent").map((item) => item.title)).toEqual(standing.map((item) => item.title));
  });

  it("keeps failures and warnings until closed, and lets receipts clear", () => {
    const card = (over: Partial<AppNotification>): AppNotification => ({ id: "1", tone: "success", title: "T", message: "M", ...over });
    expect(notificationAutoDismissMs(card({ tone: "error" }))).toBeNull();
    expect(notificationAutoDismissMs(card({ tone: "warning" }))).toBeNull();
    expect(notificationAutoDismissMs(card({}))).toBe(6_000);
    expect(notificationAutoDismissMs(card({ tone: "info" }))).toBe(7_000);
    expect(notificationAutoDismissMs(card({ action: { label: "Attach evidence", onClick: () => undefined } }))).toBe(10_000);
    expect(notificationAutoDismissMs(card({ tone: "error", passing: true }))).toBe(10_000);
    expect(notificationAriaRole("error")).toBe("alert");
    expect(notificationAriaRole("success")).toBe("status");
  });

  it("removes page-level error outcomes from the app and onboarding surfaces", () => {
    const app = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");
    const onboarding = readFileSync(new URL("./welcome/fields.tsx", import.meta.url), "utf8");
    const debuggerWindow = readFileSync(new URL("./DebugWindow.tsx", import.meta.url), "utf8");
    expect(`${app}\n${onboarding}\n${debuggerWindow}`).not.toContain('className="notice error"');
    expect(onboarding).not.toContain("onboarding-error");
    expect(app).toContain("notifications.success");
    expect(app).toContain("notifications.error");
  });

  it("keeps compact rail navigation named when its text labels are visually hidden", () => {
    const sidebar = readFileSync(new URL("./SidebarNav.tsx", import.meta.url), "utf8");
    expect(sidebar).toContain("const accessibleLabel = hasCount ? `${label}, ${count.label}` : label;");
    expect(sidebar).toContain("aria-label={accessibleLabel}");
    expect(sidebar).toContain('aria-current={active ? "page" : undefined}');
    expect(sidebar).toContain("title={collapsed ? undefined : hint ? `${accessibleLabel} (${hint})` : accessibleLabel}");
    expect(sidebar).toContain("data-rail-hint={hasCount ? `${label} · ${count.label}` : label}");
    expect(sidebar).toContain('aria-label={collapsed && !compactNav ? "Expand sidebar" : "Work OS workspace menu"}');
    expect(sidebar).not.toContain('aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}');
  });

  it("renders download progress as an accessible bar without a dismiss while locked", () => {
    const notification: AppNotification = {
      id: "update",
      tone: "info",
      title: "Downloading update",
      message: "Downloading 0.3.03… 2.4 MB of 4.8 MB",
      persistence: "persistent",
      persistenceKey: "work-os-update-available",
      locked: true,
      progress: { value: 50, max: 100, valueText: "2.4 MB of 4.8 MB" },
    };
    const markup = renderToStaticMarkup(createElement(NotificationFlyouts, { notifications: [notification], onDismiss: () => undefined }));
    expect(markup).toContain('class="notification-flyout info persistent locked"');
    expect(markup).toContain('role="progressbar"');
    expect(markup).toContain('aria-label="Download progress"');
    expect(markup).toContain('aria-valuenow="50"');
    expect(markup).toContain('aria-valuetext="2.4 MB of 4.8 MB"');
    expect(markup).toContain("width:50%");
    expect(markup).not.toContain("Dismiss Downloading update");
  });

  it("renders primary and quiet actions side by side once downloaded", () => {
    const notification: AppNotification = {
      id: "update",
      tone: "info",
      title: "Update downloaded",
      message: "Version 0.3.03 is downloaded. Update now, or install it later from Settings.",
      persistence: "persistent",
      persistenceKey: "work-os-update-available",
      actions: [
        { label: "Update now", kind: "primary", onClick: () => undefined },
        { label: "Later", kind: "quiet", onClick: () => undefined },
      ],
    };
    const markup = renderToStaticMarkup(createElement(NotificationFlyouts, { notifications: [notification], onDismiss: () => undefined }));
    expect(markup).toContain("Update now");
    expect(markup).toContain("Later");
    expect(markup).toContain('class="notification-action quiet"');
    expect(markup).toContain("Dismiss Update downloaded");
  });

  it("renders the completion receipt with its attach-evidence action", () => {
    const notification: AppNotification = {
      id: "completion",
      tone: "success",
      title: "Task complete",
      message: "“Ship the drawer” was marked done.",
      action: { label: "Attach evidence", onClick: () => undefined },
    };
    const markup = renderToStaticMarkup(createElement(NotificationFlyouts, { notifications: [notification], onDismiss: () => undefined }));
    expect(markup).toContain("Task complete");
    expect(markup).toContain("Ship the drawer");
    expect(markup).toContain("Attach evidence");
    expect(markup).toContain('class="notification-action"');
  });

  it("replaces a persistent card in place when progress advances", () => {
    const started = appendNotification([], {
      tone: "info",
      title: "Downloading update",
      message: "Downloading 0.3.03… 0.0 MB of 4.8 MB",
      persistence: "persistent",
      persistenceKey: "work-os-update-available",
      progress: { value: 0, max: 100, valueText: "0.0 MB of 4.8 MB" },
      locked: true,
    });
    const advanced = appendNotification(started, {
      tone: "info",
      title: "Downloading update",
      message: "Downloading 0.3.03… 2.4 MB of 4.8 MB",
      persistence: "persistent",
      persistenceKey: "work-os-update-available",
      progress: { value: 50, max: 100, valueText: "2.4 MB of 4.8 MB" },
      locked: true,
    });
    expect(advanced).toHaveLength(1);
    expect(advanced[0]?.id).toBe(started[0]?.id);
    expect(advanced[0]?.progress?.value).toBe(50);
    expect(advanced[0]?.locked).toBe(true);
  });

  it("lists cards in full, receipts above the standing notices that hold the corner", () => {
    const notifications: AppNotification[] = [
      { id: "t-old", tone: "info", title: "Older receipt", message: "First transient." },
      { id: "p-old", tone: "info", title: "Recap ready", message: "1 recap is waiting.", persistence: "persistent", persistenceKey: "recap" },
      { id: "failure", tone: "error", title: "Could not save", message: "Offline." },
      { id: "t-new", tone: "success", title: "Latest receipt", message: "Newest transient." },
    ];
    expect(orderNotifications(notifications).map((item) => item.id)).toEqual(["t-new", "t-old", "failure", "p-old"]);
    const markup = renderToStaticMarkup(createElement(NotificationFlyouts, { notifications, onDismiss: () => undefined }));
    for (const item of notifications) expect(markup).toContain(item.message);
    expect(markup).not.toContain("data-stacked");
    expect(markup).not.toContain("more</button>");
  });

  it("gives receipts one place when standing notices fill the rest", () => {
    const standing = ["a", "b", "c", "d"].map((id): AppNotification => ({ id, tone: "info", title: id, message: id, persistence: "persistent", persistenceKey: id }));
    const receipts = ["x", "y", "z"].map((id): AppNotification => ({ id, tone: "success", title: id, message: id }));
    const shown = visibleNotifications(orderNotifications([...standing, ...receipts]));
    expect(shown.map((item) => item.id)).toEqual(["z", "d", "c", "b"]);
    expect(shown).toHaveLength(MAX_VISIBLE_NOTIFICATIONS);
    expect(visibleNotifications(orderNotifications([...standing, ...receipts]), 3).map((item) => item.id)).toEqual(["z", "d", "c"]);
    const markup = renderToStaticMarkup(createElement(NotificationFlyouts, { notifications: [...standing, ...receipts], onDismiss: () => undefined, onClear: () => undefined }));
    expect(markup).toContain("Show 3 more");
    expect(markup).toContain("Clear all");
  });

  it("wears one material on every page and stops moving under reduced motion", () => {
    const css = readFileSync(new URL("./styles/notifications.css", import.meta.url), "utf8");
    const tasks = readFileSync(new URL("./styles/paper-tasks.css", import.meta.url), "utf8");
    expect(tasks).not.toContain(".notification-flyout");
    const reduced = css.slice(css.indexOf("@media (prefers-reduced-motion: reduce)"));
    expect(reduced).toMatch(/\.update-strip,\s+\.notification-flyout \{ animation: none; \}/);
  });
});
