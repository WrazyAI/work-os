/**
 * What each guide shows: one short clip per step, one idea per clip. Selectors
 * name real controls, so a renamed button stops the take. Times are milliseconds.
 */
const OPEN = "?offline&guides=seen";
const LIST = { x: 100, y: 0, width: 800, height: 460 };
const task = (name) => `.dashboard-task-row:has-text("${name}")`;

export const GUIDES = {
  day: {
    1: {
      title: "Set your focus",
      url: `${OPEN}&focus=Pick%20up%20where%20yesterday%20ended`,
      ready: ".day-focus-copy",
      pointer: { x: 700, y: 520 },
      async shots({ click, hold, look, type, page }) {
        await click(".day-focus-copy", { ms: 520, after: 60 });
        await look(".planning-session", { zoom: 1.5, ms: 560 });
        await hold(260);
        await page.keyboard.press("Control+A");
        await type("Get the launch ready", 30);
        await click('.planning-session button:has-text("Build my plan")', { ms: 340, after: 520 });
        await click('.planning-session button:has-text("Confirm my day")', { ms: 220, after: 2000 });
      },
    },
    2: {
      title: "Work your list",
      url: OPEN,
      ready: ".dashboard-task-row",
      pointer: { x: 520, y: 430 },
      async shots({ click, cut, hold, look }) {
        await cut(LIST, { zoom: 1.5 });
        await hold(180);
        await click(`${task("Finish the launch page")} .day-pin`, { ms: 520, after: 620 });
        await click(".up-next .dashboard-task-check", { ms: 520, after: 380 });
        await look(null, { ms: 640 });
        await hold(1150);
      },
    },
    3: {
      title: "Close your day",
      url: `${OPEN}&day=eod_due`,
      at: "2026-11-04T17:20:00",
      ready: ".dashboard-task-row",
      pointer: { x: 420, y: 420 },
      // The report page has been open before, as it has for anyone at 5 PM.
      async before(page) {
        await page.locator("[data-sidebar-nav-option][aria-label^='EOD Review']").click();
        await page.locator(".eod-guided-card").waitFor();
        await page.locator("[data-sidebar-nav-option][aria-label^='My Day']").click();
        await page.locator(".dashboard-task-row").first().waitFor();
        await page.waitForTimeout(800);
      },
      async shots({ click, hold, look }) {
        await hold(160);
        await click("[data-sidebar-nav-option][aria-label^='EOD Review']", { ms: 460, after: 420 });
        await look(".eod-guided-card", { zoom: 1.4, ms: 640, dx: 24 });
        await click('.eod-guided-card button:has-text("Continue")', { ms: 640, after: 1100 });
      },
    },
  },
};
