import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChatTurn } from "./ChatTurn";

describe("ChatTurn mascot mode", () => {
  it("defaults employee turns to the employee mark", () => {
    const html = renderToStaticMarkup(createElement(ChatTurn, { role: "assistant", text: "Hello" }));
    expect(html).toContain('data-mode="employee"');
  });

  it("admin_turn_marks_use_configured_admin_crop", () => {
    const html = renderToStaticMarkup(createElement(ChatTurn, { role: "assistant", text: "Hello", mascotMode: "admin" }));
    expect(html).toContain('data-mode="admin"');
    expect(html).toContain("studio-admin-specs");
  });
});

describe("ChatTurn action row", () => {
  it("sits inside space the turn reserves, so it never covers a bubble or the next turn", () => {
    const css = readFileSync(resolve(process.cwd(), "src/chat/conversation.css"), "utf8");
    const rule = (selector: string) => css.slice(css.indexOf(`${selector} {`)).split("}")[0];
    const reserved = Number(/padding-bottom: (\d+)px/.exec(rule(".conversation-surface .chat-turn-shell:has(> .chat-copy-row)"))?.[1]);
    const row = rule(".conversation-surface .chat-copy-row");
    expect(row).toContain("bottom: 0;");
    expect(Number(/ height: (\d+)px/.exec(row)?.[1])).toBeLessThanOrEqual(reserved);
  });
});
