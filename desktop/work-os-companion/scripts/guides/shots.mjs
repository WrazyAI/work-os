/**
 * What each guide shows: one short clip per step, one idea per clip. Selectors
 * name real controls, so a renamed button stops the take. Times are milliseconds.
 */
const OPEN = "?offline&guides=seen";
const admin = (section) => `?preview-admin&section=${section}`;
const ADMIN = ".admin-stage";
const DIALOG = '[role="dialog"][aria-modal="true"]';
const rail = (name) => `[data-sidebar-nav-option][aria-label^="${name}"]`;
const button = (name, inside = "") => `${inside} button:has-text("${name}")`.trim();
const WIDE = { width: 1440, height: 810 };
const LIST = { x: 100, y: 0, width: 800, height: 460 };
const task = (name) => `.dashboard-task-row:has-text("${name}")`;
/** Opens a page before the take, the way someone already in the app would be on it. */
const open = (name, ready, then) => async (page) => {
  await page.locator(rail(name)).first().click();
  await page.locator(ready).first().waitFor();
  if (then) await page.locator(then).first().click();
  await page.waitForTimeout(1000);
  for (const card of await page.locator(".notification-dismiss").all()) await card.click();
};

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

  tasks: {
    1: {
      title: "Pick a view", url: `${OPEN}&more`, ready: ".page-header", pointer: { x: 640, y: 560 }, before: open("Tasks", "[role=tab]"),
      async shots({ click, hold }) {
        await hold(180);
        await click('[role=tab]:has-text("Unfinished")', { ms: 480, after: 900 });
        await click('[role=tab]:has-text("All tasks")', { ms: 420, after: 1100 });
      },
    },
    2: {
      title: "Add a task", url: `${OPEN}&more`, ready: ".page-header", pointer: { x: 640, y: 560 }, before: open("Tasks", "[role=tab]"),
      async shots({ click, hold, look, type }) {
        await click('.page-header button:has-text("Add task")', { ms: 460, after: 60 });
        await look(".task-draft-modal", { zoom: 1.3, ms: 520 });
        await hold(260);
        await type("Plan the launch email", 28);
        await click(".task-draft-date", { ms: 300, after: 260 });
        await click(".paper-datepicker [aria-current=date]", { ms: 300, after: 240 });
        await click(button("Create task", ".task-draft-modal"), { ms: 300, after: 60 });
        await look(null, { ms: 560 });
        await hold(1100);
      },
    },
    3: {
      title: "Open the details", url: `${OPEN}&more`, ready: ".page-header", pointer: { x: 640, y: 560 }, before: open("Tasks", "[role=tab]"),
      async shots({ click, hold, look }) {
        await hold(160);
        await click('.task-open:has-text("Reply to design feedback")', { ms: 480, after: 160 });
        await look(".task-detail-modal", { zoom: 1.3, ms: 620 });
        await hold(1400);
      },
    },
  },

  review: {
    1: {
      title: "Check the draft", url: `${OPEN}&day=eod_due`, at: "2026-11-04T17:20:00", ready: ".page-header", pointer: { x: 700, y: 560 }, before: open("EOD Review", ".eod-guided-card"),
      async shots({ click, cut, hold }) {
        await cut(".eod-guided-card", { zoom: 1.4, dx: 24 });
        await hold(260);
        await click(".eod-desk-suggest-toggle", { ms: 460, after: 360 });
        await click(".eod-desk-chip", { ms: 380, after: 1100 });
      },
    },
    2: {
      title: "See where it came from", url: `${OPEN}&day=eod_due`, at: "2026-11-04T17:20:00", ready: ".page-header", pointer: { x: 700, y: 560 }, before: open("EOD Review", ".eod-guided-card"),
      async shots({ click, hold, look }) {
        await hold(180);
        await click(".eod-evidence-launcher", { ms: 520, after: 160 });
        await look(".eod-evidence-drawer", { zoom: 1.35, ms: 620 });
        await hold(1400);
      },
    },
    3: {
      title: "Submit it", url: `${OPEN}&day=eod_due`, at: "2026-11-04T17:20:00", ready: ".page-header", pointer: { x: 700, y: 560 }, before: open("EOD Review", ".eod-guided-card"),
      async shots({ click, hold, look }) {
        await click(".eod-guided-steps li:last-child button", { ms: 460, after: 800 });
        await click(".eod-guided-submit", { ms: 520, after: 120 });
        await look(".eod-guided-dialog", { zoom: 1.4, ms: 480 });
        await hold(300);
        await click(".eod-guided-dialog-primary", { ms: 360, after: 300 });
        await look(null, { ms: 520 });
        await hold(1300);
      },
    },
  },

  insights: {
    1: {
      title: "Choose the range", url: OPEN, ready: ".page-header", pointer: { x: 760, y: 560 }, before: open("Insights", ".ip-day-button"),
      async shots({ click, hold }) {
        await hold(200);
        await click(button("30 days"), { ms: 520, after: 1500 });
      },
    },
    2: {
      title: "Switch the measure", url: OPEN, ready: ".page-header", pointer: { x: 760, y: 560 }, before: open("Insights", ".ip-day-button"),
      async shots({ click, hold }) {
        await hold(160);
        await click(button("Session time", ".stage"), { ms: 460, after: 1000 });
        await click(button("Check-ins", ".stage"), { ms: 340, after: 1200 });
      },
    },
    3: {
      title: "Open a day", url: OPEN, ready: ".page-header", pointer: { x: 760, y: 560 }, before: open("Insights", ".ip-day-button"),
      async shots({ click, hold, look }) {
        await hold(160);
        await click('.ip-day-button:has-text("Tue")', { ms: 440, after: 480 });
        await click(".ip-open", { ms: 460, after: 140 });
        await look(DIALOG, { zoom: 1.35, ms: 600 });
        await hold(1400);
      },
    },
  },

  settings: {
    1: {
      title: "Find any setting", url: OPEN, ready: ".page-header", pointer: { x: 760, y: 560 }, before: open("Settings", ".settings-find"),
      async shots({ click, hold, type, page }) {
        await click(".settings-find", { ms: 480, after: 320 });
        await type("text size", 45);
        await hold(420);
        await page.keyboard.press("Enter");
        await hold(1300);
      },
    },
    2: {
      title: "Make it yours", url: OPEN, ready: ".page-header", pointer: { x: 760, y: 600 }, before: open("Settings", ".settings-find", '.settings-nav-item:has-text("Appearance")'),
      async shots({ click, hold }) {
        await hold(160);
        await click('[role="radio"]:has-text("Dark")', { ms: 480, after: 1500 });
      },
    },
    3: {
      title: "Keep your details right", url: OPEN, ready: ".page-header", pointer: { x: 760, y: 560 }, before: open("Settings", ".settings-find"),
      async shots({ click, hold }) {
        await hold(160);
        await click('.settings-nav-item:has-text("Profile")', { ms: 480, after: 800 });
        await click('.stage button:has-text("Workday")', { ms: 460, after: 1200 });
      },
    },
  },

  admin_overview: {
    1: {
      title: "Start with what needs you", url: admin("overview"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold }) {
        await hold(180);
        await click('.dp-round[aria-label="Next issue"]', { ms: 460, after: 900 });
        await click(".dp-action", { ms: 460, after: 1500 });
      },
    },
    2: {
      title: "See who’s on", url: admin("overview"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold, look }) {
        await hold(180);
        await click('.dp-round[aria-label="View everyone"]', { ms: 500, after: 120 });
        await look(DIALOG, { zoom: 1.35, ms: 620 });
        await hold(1500);
      },
    },
    3: {
      title: "Catch up on the day", url: admin("overview"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold, look }) {
        await hold(180);
        await look(".dp-activity", { zoom: 1.45, ms: 640 });
        await click(".dp-activity-row", { ms: 520, after: 620 });
        await click(".dp-activity-detail .dp-link", { ms: 420, after: 100 });
        await look(null, { ms: 520 });
        await hold(1100);
      },
    },
  },

  admin_people: {
    1: {
      title: "Find someone", url: admin("people"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold, type }) {
        await hold(180);
        await click('input[aria-label="Search people"]', { ms: 460, after: 160 });
        await type("chloe", 70);
        await hold(1300);
      },
    },
    2: {
      title: "Read their day", url: admin("people"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold }) {
        await hold(180);
        await click(`${ADMIN} button:has-text("Ben Sato")`, { ms: 460, after: 800 });
        await click(`${ADMIN} button:has-text("Daniel Osei")`, { ms: 360, after: 1200 });
      },
    },
    3: {
      title: "Open the full record", url: admin("people"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold, look }) {
        await hold(180);
        await click(".pi-open", { ms: 480, after: 160 });
        await look(".admin-drawer", { zoom: 1.35, ms: 640 });
        await hold(1500);
      },
    },
  },

  admin_tasks: {
    1: {
      title: "Narrow the list", url: admin("tasks"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold }) {
        await hold(180);
        await click(".dk-hero-action", { ms: 500, after: 1600 });
      },
    },
    2: {
      title: "See the week", url: admin("tasks"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold }) {
        await hold(180);
        await click(`${ADMIN} button:has-text("Calendar")`, { ms: 480, after: 1600 });
      },
    },
    3: {
      title: "Add work for someone", url: admin("tasks"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold, type, look }) {
        await hold(180);
        await click(".dk-add", { ms: 480, after: 160 });
        await look(".admin-drawer", { zoom: 1.35, ms: 560 });
        await hold(260);
        await click('[aria-label="Task name"]', { ms: 300, after: 80 });
        await type("Update the pricing page", 34);
        await click('.admin-drawer button:has-text("Unassigned")', { ms: 340, after: 260 });
        await click('[role="option"]:has-text("Ben Sato")', { ms: 320, after: 220 });
        await click('[aria-label="Task name"]', { ms: 260, after: 140 });
        await look(null, { ms: 420 });
        await click(".admin-drawer button:has-text('Add task')", { ms: 380, after: 120 });
        await look(null, { ms: 560 });
        await hold(1100);
      },
    },
  },

  admin_review: {
    1: {
      title: "Work through the queue", url: admin("review"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold, look }) {
        await hold(180);
        await click(`${ADMIN} button:has-text("Amara Okafor")`, { ms: 480, after: 700 });
        await click(`${ADMIN} button:has-text("Hugo Berg")`, { ms: 320, after: 1200 });
      },
    },
    2: {
      title: "Check the evidence", url: admin("review"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold }) {
        await hold(180);
        await click(`${ADMIN} [role="tab"]:has-text("Evidence")`, { ms: 480, after: 1600 });
      },
    },
    3: {
      title: "Decide", url: admin("review"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold, look }) {
        await hold(180);
        await click('.ui-button:has-text("Approve")', { ms: 480, after: 160 });
        await look(DIALOG, { zoom: 1.4, ms: 520 });
        await hold(300);
        await click(button("Approve report", DIALOG), { ms: 380, after: 100 });
        await look(null, { ms: 560 });
        await hold(1200);
      },
    },
  },

  admin_payroll: {
    1: {
      title: "Start with what’s flagged", url: admin("payroll"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold }) {
        await hold(180);
        await click('button:has-text("Review audits")', { ms: 500, after: 1600 });
      },
    },
    2: {
      title: "Open an audit", url: admin("payroll"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold, look }) {
        await hold(180);
        await click('.pr-open:has-text("Amara Okafor")', { ms: 500, after: 2000 });
      },
    },
    3: {
      title: "Run a new one", url: admin("payroll"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold, look }) {
        await hold(180);
        await click(".pr-new", { ms: 480, after: 160 });
        await look(".admin-drawer", { zoom: 1.35, ms: 620 });
        await hold(1500);
      },
    },
  },

  admin_insights: {
    1: {
      title: "Set the range", url: admin("insights"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold }) {
        await hold(180);
        await click(`${ADMIN} button:has-text("30 days")`, { ms: 500, after: 1600 });
      },
    },
    2: {
      title: "Switch the measure", url: admin("insights"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold }) {
        await hold(180);
        await click(`${ADMIN} button:has-text("Session time")`, { ms: 460, after: 1000 });
        await click(`${ADMIN} button:has-text("Reports")`, { ms: 340, after: 1200 });
      },
    },
    3: {
      title: "Look at one person", url: admin("insights"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold, look }) {
        await hold(180);
        await click('.sg-person:has-text("Amara Okafor")', { ms: 480, after: 160 });
        await look(DIALOG, { zoom: 1.35, ms: 640 });
        await hold(1500);
      },
    },
  },

  admin_evidence: {
    1: {
      title: "Filter the record", url: admin("evidence"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold, look }) {
        await hold(180);
        await click(`${ADMIN} button:has-text("Work")`, { ms: 480, after: 700 });
        await click(`${ADMIN} button:has-text("Calls")`, { ms: 340, after: 1200 });
      },
    },
    2: {
      title: "Open a record", url: admin("evidence"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold, look }) {
        await hold(180);
        await click('.cf-row:has-text("Pull request opened")', { ms: 440, after: 760 });
        await click('button:has-text("Inspect record")', { ms: 480, after: 160 });
        await look(DIALOG, { zoom: 1.35, ms: 620 });
        await hold(1300);
      },
    },
    3: {
      title: "Find the gaps", url: admin("evidence"), ready: "h1", window: WIDE, pointer: { x: 760, y: 620 },
      async shots({ click, hold }) {
        await hold(180);
        await click(`${ADMIN} button:has-text("Coverage")`, { ms: 480, after: 1700 });
      },
    },
  },

  admin_settings: {
    1: {
      title: "Yours or the workspace’s", url: "?admin-shell&guides=seen", ready: "h1", window: WIDE, pointer: { x: 860, y: 620 }, before: open("Settings", ".settings-find", '.settings-nav-item:has-text("Features")'),
      async shots({ click, hold }) {
        await hold(180);
        await click('button[aria-pressed]:has-text("Personal")', { ms: 520, after: 1700 });
      },
    },
    2: {
      title: "Choose who counts", url: "?admin-shell&guides=seen", ready: "h1", window: WIDE, pointer: { x: 860, y: 620 }, before: open("Settings", ".settings-find", '.settings-nav-item:has-text("Features")'),
      async shots({ click, hold }) {
        await hold(180);
        await click('.settings-nav-item:has-text("People")', { ms: 480, after: 1700 });
      },
    },
    3: {
      title: "Manage access", url: "?admin-shell&guides=seen", ready: "h1", window: WIDE, pointer: { x: 860, y: 620 }, before: open("Settings", ".settings-find", '.settings-nav-item:has-text("Features")'),
      async shots({ click, hold }) {
        await hold(180);
        await click('.settings-nav-item:has-text("Members")', { ms: 480, after: 900 });
        await click('.settings-nav-item:has-text("Teams")', { ms: 340, after: 1200 });
      },
    },
  },
};
