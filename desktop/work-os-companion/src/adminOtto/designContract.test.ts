import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

/** One plain CSS rule, scoped to its selector block. */
function ruleBlock(source: string, selector: string): string {
  const start = source.indexOf(`${selector} {`);
  expect(start, `missing rule ${selector}`).toBeGreaterThan(-1);
  const end = source.indexOf("}", start);
  return source.slice(start, end + 1);
}

/** One media-query block, including nested rules. */
function mediaBlock(source: string, query: string): string {
  const start = source.indexOf(query);
  expect(start, `missing media query ${query}`).toBeGreaterThan(-1);
  const open = source.indexOf("{", start);
  let depth = 1;
  let index = open + 1;
  while (index < source.length && depth > 0) {
    if (source[index] === "{") depth += 1;
    else if (source[index] === "}") depth -= 1;
    index += 1;
  }
  return source.slice(start, index);
}

/**
 * Visual/layout regression for the administration refinement.
 *
 * The behavior suites prove state and data handling. These guards keep the
 * administration surface on the employee conversation material and cover the
 * two regressions that static render assertions cannot see: the compact
 * desktop sheet must clear the standing notification band, and every narrow
 * touch action must keep the 40px blueprint minimum. They are intentionally
 * scoped to the rule blocks that own the contract.
 */
describe("admin Otto design contract", () => {
  const css = read("./adminOtto.css");
  const relay = read("../chat/relay.css");
  const styles = [read("../styles/tokens-base.css"), read("../styles/legacy-surfaces.css")].join("\n");
  const chat = read("./AdminOttoChat.tsx");
  const inbox = read("./AdminRecapInbox.tsx");
  const recap = read("./AdminRecapView.tsx");
  const settings = read("./AdminOttoSettings.tsx");

  it("uses the employee conversation sheet and one shared header", () => {
    const surface = ruleBlock(css, ".admin-otto-surface");
    expect(surface).toContain("width: min(480px, calc(100vw - 48px))");
    expect(surface).toContain("height: min(680px, calc(100dvh - 160px))");
    expect(surface).toContain("max-height: calc(100dvh - 160px)");
    const sheet = ruleBlock(css, ".admin-otto-surface .admin-otto-sheet");
    expect(sheet).toContain("border-radius: var(--conversation-radius)");
    expect(sheet).toContain("background: var(--conversation-paper)");
    expect(sheet).toContain("box-shadow: var(--conversation-shadow)");
    // One header component for both roles and both windows.
    expect(chat).toContain("<OttoBar");
    expect(chat).not.toContain("<header");
    expect(chat).toContain("Administration");
    expect(chat).not.toContain("admin-otto-tabs-row");
    expect(chat).not.toContain("admin-otto-eyebrow");
    expect(chat).not.toContain("admin-otto-readonly-note");
  });

  it("fills the avatar surface with the one shared admin conversation", () => {
    const floating = ruleBlock(css, '.admin-otto-surface[data-conversation-surface="floating"]');
    expect(floating).toContain("position: fixed");
    expect(floating).toContain("inset: 0");
    expect(floating).toContain("max-height: none");
    // The floating header is the shared one, not an administration override.
    expect(css).not.toContain(".admin-otto-head .chat-tabs");
    expect(chat).toContain('surface: presentationSurface = "in-app"');
    expect(chat).toContain('data-admin-otto-surface={presentationSurface}');
    expect(chat).toContain("headerLeading");
    expect(chat).toContain("Collapse companion");
    expect(chat).not.toContain("new AdminOttoChat");
  });

  it("keeps the admin header on one row and mirrors the employee entrance", () => {
    expect(ruleBlock(relay, ".otto-bar")).toContain("height: 60px");
    expect(ruleBlock(relay, ".conversation-surface-floating .otto-bar")).toContain("height: 56px");
    expect(relay).not.toMatch(/\.otto-bar[^{]*\{[^}]*flex-wrap: wrap/);
    const sheet = ruleBlock(css, '.admin-otto-surface[data-conversation-surface="floating"] .admin-otto-sheet');
    expect(sheet).toContain("animation: panelIn");
    const inAppSheet = ruleBlock(css, '[data-conversation-surface="in-app"] .admin-otto-sheet');
    expect(inAppSheet).toContain("animation: conversation-panel-in");
    expect(chat).toContain("admin-otto-new-chat");
    expect(chat).not.toContain('resetting ? "Clearing…" : "New chat"');
  });

  it("uses the shared thinking, streamed reply, and composer sweep states", () => {
    expect(chat).toContain("AvatarThinking");
    expect(chat).toContain('text={turn.role === "assistant" ? turn.text : undefined}');
    expect(chat).toContain('stream={turn.id === streamTurnId && turn.role === "assistant"}');
    expect(chat).toContain("sweepSignal={sweepSignal}");
    expect(chat).toContain("onSettled={settleStream}");
  });

  it("keeps the compact desktop sheet clear of the standing notification band", () => {
    const surface = ruleBlock(css, ".admin-otto-surface");
    expect(surface).toContain("height: min(680px, calc(100dvh - 160px))");
    expect(surface).toContain("max-height: calc(100dvh - 160px)");
    // The 1024px inset adjustment must not restore a taller sheet and re-cover
    // the standing notification card.
    const compactDesktop = mediaBlock(css, "@media (max-width: 1024px)");
    expect(compactDesktop).toContain("right: 12px");
    expect(compactDesktop).toContain("bottom: 12px");
    expect(compactDesktop).not.toMatch(/(^|\n)\s*(height|max-height):/);
  });

  it("keeps every action at the 40px minimum, at every width", () => {
    // One size everywhere, so a narrow window has nothing left to enlarge.
    for (const selector of [".admin-otto-secondary", ".admin-otto-listen", ".admin-otto-refresh", ".admin-otto-back", ".admin-otto-record-link"]) {
      const owner = css.split("}").find((block) => block.includes("min-height: 40px") && block.split("{")[0].includes(selector));
      expect(owner, selector).toBeTruthy();
    }
    expect(css).not.toMatch(/min-height: (2\d|3[0-8])px/);

    const settingsNarrow = mediaBlock(styles, "@media (max-width: 700px)");
    expect(settingsNarrow).toContain(".settings-follow .settings-choice button { min-width: 40px; min-height: 40px; }");
    expect(settingsNarrow).toContain(".settings-follow-search input { min-height: 40px; }");
    expect(settingsNarrow).toContain(".settings-follow-person { min-height: 40px; }");
    expect(settingsNarrow).toContain(".settings-panel .settings-follow-save { min-height: 40px; }");
  });

  it("keeps the chat and follow scales on whole pixels", () => {
    expect(css).not.toMatch(/font-size:\s*\d+\.\d+px/);
    // Nothing in the conversation is set below 12px.
    expect(css).not.toMatch(/font-size:\s*(\d|1[01])px/);
    expect(settings).not.toMatch(/font-size:\s*\d+\.\d+px/);
    const followCss = styles.slice(styles.indexOf(".settings-follow {"), styles.indexOf("/* Profile settings use"));
    expect(followCss).not.toMatch(/font-size:\s*\d+\.\d+px/);
  });

  it("keeps the recap inbox ruled and names every playback state", () => {
    // The inbox is a record: ruled entries on the paper, never a stack of cards.
    expect(ruleBlock(css, ".admin-otto-inbox-item")).not.toMatch(/box-shadow|border-radius: 1[0-9]px/);
    expect(css).toMatch(/\.admin-otto-inbox-item\[data-unread="true"\]/);
    expect(inbox).toContain('data-unread={item.seenAt ? undefined : "true"}');
    expect(css).toContain(".admin-otto-recap-section.is-correction");
    expect(css).not.toContain(".admin-otto-eyebrow");
    expect(inbox).toContain("admin-otto-inbox-actions");
    expect(inbox).toContain("Not listened");
    expect(recap).toContain("admin-otto-recap-kicker");
    expect(recap).toContain("Getting your recap…");
    expect(recap).toContain("Otto is reading");
    expect(recap).toContain("Taking longer than usual");
    expect(recap).toContain("Read complete");
    expect(recap).toContain("Listen again");
  });

  it("renders follow settings as the shared group, not a nested form", () => {
    expect(settings).toContain("<Setting");
    expect(settings).toContain("<SettingsChoice");
    expect(settings).toContain('className="settings-group"');
    expect(settings).toContain("settings-follow-list");
    expect(settings).toContain("settings-follow-state");
    expect(settings).not.toContain("settings-follow-option");
    expect(settings).not.toContain("settings-follow-list-wrap");
  });

  it("applies an explicit tab request only after mount", () => {
    // A remount must honor its initialTab, not replay the last request that
    // opened Chat; only a request that arrives after mount moves the surface.
    expect(chat).toContain("useRef(tabRequest?.token ?? 0)");
    expect(chat).toContain("surface.selectTab(tabRequest.tab)");
  });
});
