import { describe, expect, it } from "vitest";
import { answerScrollTop } from "./useAnswerFollow";

describe("answerScrollTop", () => {
  it("shows the whole exchange when it fits", () => {
    expect(answerScrollTop({ clientHeight: 500, scrollHeight: 900, questionTop: 640 })).toBe(400);
  });
  it("puts the question at the top when the answer is taller than the window", () => {
    expect(answerScrollTop({ clientHeight: 500, scrollHeight: 1600, questionTop: 700 })).toBe(688);
  });
  it("opens a saved conversation at its end, and never scrolls above the start", () => {
    expect(answerScrollTop({ clientHeight: 500, scrollHeight: 1600, questionTop: null })).toBe(1100);
    expect(answerScrollTop({ clientHeight: 500, scrollHeight: 300, questionTop: 0 })).toBe(0);
  });
});
