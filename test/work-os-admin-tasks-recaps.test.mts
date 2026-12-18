import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "..");
const read = (path: string) => readFile(resolve(root, path), "utf8");

test("admin interval reads carry the employee's local day and timezone and can resolve one recap directly", async () => {
  const lib = await read("src/lib/work-os-activity-intervals.ts");
  const adminList = lib.slice(lib.indexOf("export async function listAdminActivityIntervals"));
  assert.match(adminList, /localDate:\s*[^\n]*row\.local_date/);
  assert.match(adminList, /timezone:\s*[^\n]*row\.timezone/);
  assert.match(adminList, /options\.intervalId/);
  const route = await read("src/app/api/work-os/admin/activity-intervals/route.ts");
  assert.match(route, /params\.get\("intervalId"\)/);
  assert.match(route, /params\.get\("offset"\)/);
  assert.match(adminList, /\.range\(offset, offset \+ limit - 1\)/);
});

test("the web administration Tasks & Recaps page exposes both views and keeps the task record contract", async () => {
  const shell = await read("src/modules/work-os/admin/AdminShell.tsx");
  assert.match(shell, /tasks:\s*\{\s*title:\s*"Tasks & Recaps"\s*\}/);
  const tasks = await read("src/modules/work-os/admin/AdminTasks.tsx");
  assert.match(tasks, /\bGroup\b/);
  assert.match(tasks, /overdueRecorded/);
  assert.match(tasks, /role="columnheader"/);
  assert.match(tasks, /Tasks & Recaps|Tasks/);
  assert.match(tasks, /AdminRecaps/);
  assert.match(tasks, /searchParams\.get\("recap"\)|searchParams\.get\('recap'\)/);
  const recaps = await read("src/modules/work-os/admin/AdminRecaps.tsx");
  assert.match(recaps, /\/api\/work-os\/admin\/activity-intervals/);
  assert.match(recaps, /groupAdminRecaps/);
  assert.match(recaps, /pageParams\.set\("offset"/);
  assert.match(recaps, /Screenshots/);
  assert.match(recaps, /GitHub/);
  assert.match(recaps, /GoHighLevel/);
  assert.match(recaps, /Provenance/);
  assert.doesNotMatch(recaps, />\s*(Recap folio|Recap detail|Details & evidence|Work record|Source & provenance)/);
});

test("the desktop administration Tasks & Recaps page fetches recap intervals and shares the ledger model", async () => {
  const workspace = await read("desktop/work-os-companion/src/admin/AdminWorkspace.tsx");
  assert.match(workspace, /tasks:\s*\{\s*title:\s*"Tasks & Recaps"\s*\}/);
  assert.match(workspace, /<TasksPage/);
  const sidebar = await read("desktop/work-os-companion/src/SidebarNav.tsx");
  assert.match(sidebar, /\{ id: "tasks", label: "Tasks & Recaps", icon: ListChecks \}/);
  const data = await read("desktop/work-os-companion/src/admin/data.ts");
  assert.match(data, /\/api\/work-os\/admin\/activity-intervals/);
  assert.match(data, /normalizeIntervals/);
  const ledger = await read("desktop/work-os-companion/src/admin/RecapLedger.tsx");
  assert.match(ledger, /@wrazy\/work-os-shared\/admin-recap-ledger/);
  assert.match(ledger, /fetchAllAdminIntervals/);
  const taskRecordView = await read("desktop/work-os-companion/src/admin/TaskRecordView.tsx");
  assert.match(taskRecordView, /is-icon-only|iconOnly/);
  assert.match(workspace, /taskRecordViewFits/);
  assert.match(workspace, /admin-record-view-probe/);
  const preview = await read("desktop/work-os-companion/src/admin/TaskPreview.tsx");
  assert.match(preview, /RecapLedger/);
  assert.match(preview, /useTaskRecordView/);
  assert.match(ledger, /Screenshots/);
  assert.match(ledger, /GitHub/);
  assert.match(ledger, /GoHighLevel/);
  assert.match(ledger, /Provenance/);
  assert.doesNotMatch(ledger, />\s*(Recap folio|Recap detail|Details & evidence|Work record|Source & provenance)/);
});

test("Admin Otto recap cards offer View in App with an external-link icon and wire through both surfaces", async () => {
  const inbox = await read("desktop/work-os-companion/src/adminOtto/AdminRecapInbox.tsx");
  assert.match(inbox, /onViewInApp/);
  assert.match(inbox, /ExternalLink/);
  assert.match(inbox, /View in App/);
  const chat = await read("desktop/work-os-companion/src/adminOtto/AdminOttoChat.tsx");
  assert.match(chat, /onViewInApp/);
  assert.match(chat, /adminRecapLedgerHref/);
});
