// The companion's recap filter and the composer spacing it depends on. The two
// streams share one control and one rule; the floating window swaps its shift
// block for the control and shows the composer only in Chat.
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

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
    expect(read("avatar.css")).toMatch(/\.avatar-recap-filter-head \.recap-filter-button \{ width: 34px; height: 34px; \}/);
    expect(read("avatar.css")).toMatch(/\.avatar-head \{[^}]*position: relative;[^}]*z-index: 2;/);
    const conversation = read("chat/conversation.css");
    expect(conversation).toMatch(/\.conversation-surface-floating \.avatar-chat \{[^}]*padding: 20px 16px 8px;/);
    expect(conversation).toMatch(/\.conversation-surface-floating \.conversation-scroll-region::after \{[^}]*height: 8px;/);
    expect(conversation).toMatch(/\.conversation-surface-floating \.avatar-composer-v2 \{[^}]*padding-top: 6px;/);
  });

  it("ports the awaiting-review filter to the desktop evidence recaps list", () => {
    const page = read("admin/EvidencePage.tsx");
    expect(page).toContain("isUnreviewedRecap");
    expect(page).toContain("RecapFilterButton");
    expect(page).toContain("awaitingOnly");
    expect(page).toContain("review_status");
    expect(page).toContain("No recaps awaiting employee review");
    expect(page).toContain("No ready recaps are awaiting employee review in this range");
    expect(page).toContain("Showing only recaps awaiting employee review");
    expect(page).toContain("Showing all recaps");
    const awaitingBranch = page.indexOf("awaitingOnly && visibleRecapRows.length === 0");
    expect(awaitingBranch).toBeGreaterThan(-1);
    expect(awaitingBranch).toBeLessThan(page.indexOf("recapRows.length === 0"));
  });

  it("puts the filter in the in-app chat header and forwards it to the stream", () => {
    const composer = read("app/views/ProgressComposer.tsx");
    expect(composer).toContain("RecapFilterButton");
    expect(composer).toContain("filter={recapFilter}");
    expect(composer).toContain('panel === "goal"');
    const stream = read("ActivityIntervalList.tsx");
    expect(stream).toContain("filter={filter}");
    expect(read("chat/conversation.css")).toMatch(/\.workos-chat-head \{[^}]*position: relative;[^}]*z-index:/);
  });

  it("applies the unapproved queue when a recap notification opens the stream", () => {
    const filter = read("RecapFilter.tsx");
    expect(filter).toContain("activate");
    expect(filter).toMatch(/if \(activeRef\.current === next\) return/);
    const composer = read("app/views/ProgressComposer.tsx");
    expect(composer).toContain("unapprovedRecapFilterRequest");
    expect(composer).toContain("recapFilter.activate()");
    const avatar = read("AvatarApp.tsx");
    expect(avatar).toContain("openUnapprovedRecaps");
    expect(avatar).toContain("recapFilter.activate()");
    const app = read("App.tsx");
    expect(app).toContain("unapprovedRecapFilterRequest");
    expect(app).toContain("unapprovedRecaps: true");
    // The bell row switches to the employee Day workspace before opening the
    // dock, so Recaps is reachable from every page.
    expect(app).toContain("onOpenRecap={() => requestProfileLeave(openRecapInEmployeeView)}");
    // An administrator's View in app opens the dedicated Recaps page; the
    // unapproved reminder asks the dock to activate its queue. Accounts without
    // administration keep the dock's own filter choice.
    expect(app).toContain("avatarOpenFocusRequest");
    expect(app).toContain("dedicatedRecapsTarget({");
    expect(app).toContain("role: workSessionQuery.data?.role ?? null");
    expect(app).toContain("personId: viewStateRef.current?.personId ?? workSessionQuery.data?.personId ?? null");
    expect(app).toContain('requestWorkspaceMode("admin")');
    expect(app).toContain("navigateAdmin(recapsTarget.section, recapsTarget.focus)");
    expect(app).toContain("openGoalComposer({ unapprovedRecaps: request.unapprovedRecaps })");
    expect(avatar).toContain("unapprovedRecaps: options.unapprovedRecaps === true");
    expect(avatar).toContain("openRecapsPage: options.openRecapsPage === true");
    expect(avatar).toContain("openFocusInApp({ openRecapsPage: true })");
    expect(avatar).toContain("openFocusInApp({ unapprovedRecaps: true })");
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
