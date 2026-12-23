import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { LinkedText } from "./LinkedText";

const html = (text: string) => renderToStaticMarkup(<LinkedText text={text} />);

describe("LinkedText", () => {
  it("links web addresses and leaves sentence punctuation outside", () => {
    const markup = html("See https://example.com/a_(b)?q=1. Then stop.");
    expect(markup).toContain('href="https://example.com/a_(b)?q=1"');
    expect(markup).toContain("</a>. Then stop.");
  });
  it("never links another scheme or renders markup", () => {
    expect(html("javascript:alert(1) data:text/html,x")).not.toContain("<a");
    expect(html("<img src=x>")).toBe("&lt;img src=x&gt;");
  });
});
