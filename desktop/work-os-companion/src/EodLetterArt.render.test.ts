import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { EodLetterStamp } from "./EodLetterArt";

describe("EodLetterStamp", () => {
  it("is decorative, crisp vector artwork with unique definition ids", () => {
    const html = renderToStaticMarkup(createElement("div", null,
      createElement(EodLetterStamp),
      createElement(EodLetterStamp),
    ));
    expect(html).toContain('aria-hidden="true"');
    expect(html).not.toContain("<img");
    const ids = [...html.matchAll(/id="([^"]+)"/g)].map((match) => match[1]);
    expect(ids.length).toBeGreaterThanOrEqual(4);
    expect(new Set(ids).size).toBe(ids.length);
    expect(html).toContain("eod-letter-stamp-paper");
    expect(html).toContain("eod-letter-postmark");
  });
});
