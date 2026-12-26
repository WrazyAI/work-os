// The companion's recap filter and the composer spacing it depends on. The two
// streams share one control and one rule; the floating window swaps its shift
// block for the control and shows the composer only in Chat.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { OPEN_RECAPS_EVENT } from "./avatarFocus";

const read = (path: string) => readFileSync(new URL(`./${path}`, import.meta.url), "utf8");

describe("companion recap filter", () => {
  it("filters the stream to ready unapproved recaps and names both states", () => {
    const list = read("ActivityIntervalList.tsx");
    expect(list).toContain("isUnreviewedRecap");
    expect(list).toContain("unapprovedOnly");
    expect(list).toContain("No unapproved recaps");
    const filterSource = read("RecapFilter.tsx");
    expect(filterSource).toContain("Showing only unapproved recaps");
    expect(filterSource).toContain("Showing all recaps");
    expect(list).toContain("reviewStatus");
  });

  it("swaps the floating shift block for the filter and hides the composer in Recaps", () => {
    const app = read("AvatarApp.tsx");
    expect(app).toContain('avatarTab === "tasks" ?');
    expect(app).toContain("RecapFilterButton");
    expect(app).toContain("filter={recapFilter}");
    expect(app).toContain('composerVisible(facts, contextualPrompt.action) && avatarTab === "chat"');
    expect(app).toContain('avatarTab === "chat" && contextualPrompt.kind === "check_in"');
  });

  it("styles the active filter, its toast, the orange inferred chip, and the tighter composer", () => {
    const chat = read("chat/chat.css");
    expect(chat).toContain(".recap-filter-button.is-active");
    expect(chat).toContain(".recap-filter-toast");
    expect(chat).toContain(".chat-activity-status.is-inferred");
    expect(chat).toMatch(/\.recap-filter-button \{[^}]*width: 34px;[^}]*height: 34px;/);
    // The filter's receipt hangs over the thread from the one header row.
    expect(read("chat/relay.css")).toMatch(/\.otto-bar \{[^}]*position: relative;[^}]*z-index: 3;/);
    const conversation = read("chat/conversation.css");
    expect(conversation).toMatch(/\.conversation-surface-floating \.avatar-chat \{[^}]*padding: 14px 12px 10px;/);
    expect(conversation).toMatch(/\.conversation-surface-floating \.conversation-scroll-region::after \{[^}]*height: 8px;/);
    expect(conversation).toMatch(/\.conversation-surface-floating \.avatar-composer-v2 \{[^}]*padding: 6px 10px 10px;/);
  });

  it("ports the awaiting-review filter to the desktop evidence recaps list", () => {
    const recaps = read("admin/EvidenceRecaps.tsx");
    expect(recaps).toContain("isUnreviewedRecap");
    expect(recaps).toContain("review_status");
    expect(recaps).toContain("No recaps awaiting employee review");
    expect(recaps).toContain("No ready recaps are awaiting employee review in this range");
    expect(read("admin/EvidencePage.tsx")).toContain('ariaLabel="Recap status"');
  });

  it("puts the filter in the in-app chat header and forwards it to the stream", () => {
    const composer = read("app/views/ProgressComposer.tsx");
    expect(composer).toContain("RecapFilterButton");
    expect(composer).toContain("filter={recapFilter}");
    expect(composer).toContain('panel === "goal"');
    const stream = read("ActivityIntervalList.tsx");
    expect(stream).toContain("filter={filter}");
  });

  it("opens floating Otto on the unapproved queue from every recap reminder", () => {
    const filter = read("RecapFilter.tsx");
    expect(filter).toContain("activate");
    expect(filter).toMatch(/if \(activeRef\.current === next\) return/);
    const app = read("App.tsx");
    // The bell rows in both workspaces and the arrival flyout share one handler,
    // which shows Otto first in case it was hidden.
    expect(app).toContain("onOpenRecap={openRecapReminder}");
    expect(app).toContain("onOpenRecap: openRecapReminder,");
    expect(app).toContain('{ label: "Review", onClick: openRecapReminder }');
    expect(app).toMatch(/invoke\("show_avatar"\)\.then\(\(\) => emit\(OPEN_RECAPS_EVENT\)\)\.catch\(openPage\)/);
    // So does the Windows notification, clicked while the app is in the background.
    const avatar = read("AvatarApp.tsx");
    expect(avatar).toMatch(/title: "Your recap is ready"[\s\S]{0,500}\}, "recaps"\);/);
    const rust = read("../src-tauri/src/lib.rs");
    expect(rust).toContain('"recaps" => "avatar".to_string()');
    expect(rust).toContain('if target == "recaps" { "avatar://open-recaps" } else { "avatar://expand" }');
    expect(OPEN_RECAPS_EVENT).toBe("avatar://open-recaps");
    // Floating Otto answers it, leaving the administration view first.
    expect(avatar).toContain("listen(OPEN_RECAPS_EVENT, () => openRecapReminderRef.current())");
    expect(avatar).toMatch(/const openRecapReminder[\s\S]{0,300}requestView\("employee"\)[\s\S]{0,80}openUnapprovedRecaps\(\);/);
    expect(avatar).toMatch(/const openUnapprovedRecaps[\s\S]{0,120}recapFilter\.activate\(\)/);
    expect(avatar).toContain("open: openRecapReminder, dismiss");
  });

  it("opens the recap a card asked for on the main window's Recaps page", () => {
    expect(read("AvatarApp.tsx")).toContain("emit(VIEW_RECAPS_EVENT, { recapId: recap?.id ?? null })");
    const app = read("App.tsx");
    expect(app).toContain("const recapId = requestedRecapId(event.payload);");
    // Unsaved Profile edits ask first, like every other way out of that page.
    expect(app).toContain("requestProfileLeave(() => { void open(recapId); });");
  });

  it("gives Admin Otto's recap inbox an employee filter", () => {
    const inbox = read("adminOtto/AdminRecapInbox.tsx");
    expect(inbox).toContain("AdminRecapPersonFilter");
    expect(inbox).toContain("Filter recaps by employee");
    expect(inbox).toContain("Clear employee filter");
    expect(inbox).toContain("aria-pressed");
    expect(inbox).toContain("personFilter");
    expect(inbox).toContain('event.key === "Tab"');
    expect(inbox).toContain("tabIndex={-1}");
    expect(read("adminOtto/AdminOttoChat.tsx")).toContain("onPersonFilterChange={setRecapPersonFilter}");
    const css = read("adminOtto/adminOtto.css");
    expect(css).toContain(".admin-recap-filter-menu");
    expect(css).toContain(".admin-otto-inbox-head .recap-filter-button.is-active");
  });
});
