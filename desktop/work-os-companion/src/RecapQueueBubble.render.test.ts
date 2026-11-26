import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { RecapQueueBubble } from "./RecapQueueBubble";

describe("RecapQueueBubble", () => {
  it("names the unapproved queue and offers the View recaps action", () => {
    let requested = false;
    const markup = renderToStaticMarkup(createElement(RecapQueueBubble, { onViewRecaps: () => { requested = true; }, onDismiss: () => undefined }));
    expect(markup).toContain("Recaps to review");
    expect(markup).toContain("Waiting for your approval.");
    expect(markup).toContain("View recaps");
    expect(markup).toContain("avatar-unapproved-bubble");
    expect(markup).toContain(">Dismiss</button>");
    expect(markup).toContain('aria-label="Dismiss recap reminder"');
    expect(requested).toBe(false);
  });
});
