import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readMainAppSource } from "./app/readMainAppSource";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("recap next-steps feedback in both recap windows", () => {
  it("shows the progress pill and decision toast inside the recap stream", () => {
    const list = read("./ActivityIntervalList.tsx");
    expect(list).toContain("recapDecisionPillPhase");
    expect(list).toContain("<RecapNextStepsToast nextSteps={nextSteps} />");
    expect(list).toContain("onRecapSaved?.({ id: saved.id, label: saved.label })");
    const pill = read("./RecapSaveFeedback.tsx");
    expect(pill).toContain("Suggesting next steps…");
    expect(pill).toContain("Next steps ready");
    expect(pill).toContain("No follow-up tasks suggested");
    expect(read("./chat/chat.css")).toContain(".chat-activity-next-steps-toast");
    expect(read("./chat/chat.css")).toContain("@keyframes recap-next-steps-enter");
    expect(read("./chat/chat.css")).toMatch(/prefers-reduced-motion: reduce[\s\S]{0,240}chat-activity-next-steps-toast/);
  });

  it("wires the floating Recaps tab to the shared next-steps moment", () => {
    const avatar = read("./AvatarApp.tsx");
    expect(avatar).toContain("const recapToastNextSteps");
    expect(avatar).toContain("nextSteps={recapToastNextSteps}");
    expect(avatar).toContain("setRecapToastEntryId(entryId)");
    expect(avatar).toContain("toast: false");
  });

  it("starts next steps for whichever recap was approved in the in-app Recaps tab", () => {
    const app = readMainAppSource();
    expect(app).toContain("startRecapNextStepsMoment");
    expect(app).toContain("waitForRecapNextSteps");
    expect(app).toContain("onRecapSaved={(interval)");
    expect(app).toContain("recapNextStepsEntryId={recapNextStepsEntryId}");
    const composer = read("./app/views/ProgressComposer.tsx");
    expect(composer).toContain("nextSteps={recapToastNextSteps}");
    expect(composer).toContain("onRecapSaved={onRecapSaved}");
  });
});
