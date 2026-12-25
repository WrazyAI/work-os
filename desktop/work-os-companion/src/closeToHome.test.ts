// @vitest-environment happy-dom
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { hasUnfinishedWork, keepPageWhile, trackEdits } from "./closeToHome";

let stop: () => void;
beforeEach(() => { document.body.innerHTML = ""; stop = trackEdits(); });
afterEach(() => stop());

function show(html: string) { document.body.innerHTML = html; }
function type(selector: string, value?: string) {
  const field = document.querySelector<HTMLInputElement>(selector)!;
  if (value !== undefined) field.value = value;
  field.dispatchEvent(new Event("input", { bubbles: true }));
  return field;
}

describe("unfinished work when the window closes", () => {
  it("is absent on a page the person only read", () => {
    show(`<main><h1>Tasks</h1><textarea>Drafted by Otto</textarea><input value="Saved name" /><dialog>Closed</dialog></main>`);
    expect(hasUnfinishedWork()).toBe(false);
  });

  it("is typed text that is still on screen", () => {
    show("<textarea></textarea>");
    const field = type("textarea", "Called the client");
    expect(hasUnfinishedWork()).toBe(true);
    field.remove();
    expect(hasUnfinishedWork()).toBe(false);
  });

  it("ends when a sent message empties its field", () => {
    show("<textarea></textarea>");
    const field = type("textarea", "Done with the report");
    field.value = "";
    expect(hasUnfinishedWork()).toBe(false);
  });

  it("leaves a form that reports its own unsaved changes to that report", () => {
    show(`<form data-reports-unsaved><input /></form>`);
    type("input", "Saved name");
    expect(hasUnfinishedWork()).toBe(false);
  });

  it("includes changed choices and rich text, but not a search", () => {
    show(`<input type="search" />`);
    type("input", "ada");
    expect(hasUnfinishedWork()).toBe(false);
    show(`<input type="checkbox" />`);
    type("input");
    expect(hasUnfinishedWork()).toBe(true);
    show("<select><option>One</option></select>");
    type("select");
    expect(hasUnfinishedWork()).toBe(true);
    show(`<div contenteditable="true">Plan</div>`);
    type("div");
    expect(hasUnfinishedWork()).toBe(true);
  });

  it("includes a setup or a welcome playing over the page", () => {
    show(`<div class="window-chrome-stage"><main>My Day</main></div>`);
    expect(hasUnfinishedWork()).toBe(false);
    show(`<div class="window-chrome-stage" data-welcome="setup"><main>My Day</main></div>`);
    expect(hasUnfinishedWork()).toBe(true);
  });

  it("includes writing kept for a page that is not on screen", () => {
    show("<main>Overview</main>");
    let note = "Ask about Friday";
    const done = keepPageWhile(() => note !== "");
    expect(hasUnfinishedWork()).toBe(true);
    note = "";
    expect(hasUnfinishedWork()).toBe(false);
    note = "Again";
    done();
    expect(hasUnfinishedWork()).toBe(false);
  });

  it("includes any open panel or dialog", () => {
    for (const html of ["<dialog open></dialog>", `<aside role="dialog"></aside>`, `<section role="alertdialog"></section>`]) {
      show(html);
      expect(hasUnfinishedWork()).toBe(true);
    }
    show(`<dialog role="dialog"></dialog>`);
    expect(hasUnfinishedWork()).toBe(false);
  });
});
