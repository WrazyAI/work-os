import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { OttoBar } from "./OttoBar";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");
const noop = () => undefined;

describe("Otto's one header row", () => {
  const html = renderToStaticMarkup(createElement(OttoBar, {
    leading: createElement("i"),
    context: "1h 30m",
    status: "On shift. Next check-in at 3 PM.",
    tabs: [{ id: "chat", label: "Chat" }, { id: "tasks", label: "Recaps", count: 6 }],
    active: "chat",
    onSelect: noop,
    tabsLabel: "Companion view",
    actions: createElement("button", { type: "button", "aria-label": "Close" }),
  }));

  it("holds the identity, the peer tabs, and the window actions together", () => {
    expect(html.match(/<header/g)).toHaveLength(1);
    const header = html.match(/<header.*?<\/header>/s)![0];
    expect(header).toMatch(/role="tablist"[^>]*aria-label="Companion view"|aria-label="Companion view"[^>]*role="tablist"/);
    expect(header).toContain('aria-label="Close"');
    expect(header).toContain("Recaps");
    expect(header).toContain("6");
  });

  it("announces the full state behind the short context", () => {
    expect(html).toMatch(/class="sr-only" aria-live="polite">On shift\. Next check-in at 3 PM\.</);
  });

  it("is the only navigation in every Otto window", () => {
    for (const path of ["../app/views/ProgressComposer.tsx", "../adminOtto/AdminOttoChat.tsx", "../AvatarApp.tsx"]) {
      const source = read(path);
      expect(source, path).toContain("<OttoBar");
      expect(source, path).not.toContain("<ChatTabs");
      expect(source, path).not.toMatch(/<header className="(workos-chat-head|avatar-head)/);
    }
  });
});
