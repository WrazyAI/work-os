import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { describe, expect, it } from "vitest";
import { isAvatarWindow } from "./windowKind";

const read = (name: string) => readFileSync(resolve(import.meta.dirname, name), "utf8");

describe("window entry split", () => {
  it("detects the floating companion window from the query string", () => {
    expect(isAvatarWindow("?window=avatar")).toBe(true);
    expect(isAvatarWindow("?window=avatar&avatar-fixture=recap")).toBe(true);
    expect(isAvatarWindow("?preview-chat")).toBe(false);
    expect(isAvatarWindow("")).toBe(false);
  });

  it("keeps the boot router free of static app imports and stylesheets", () => {
    const main = read("../main.tsx");
    expect(main).not.toMatch(/import\s+App\s+from/);
    expect(main).not.toMatch(/import\s+AvatarApp\s+from/);
    expect(main).not.toMatch(/import\s+"[^"]+\.css"/);
    expect(main).toContain('import("./entries/avatarEntry")');
    expect(main).toContain('import("./entries/appEntry")');
  });

  it("never pulls the main workspace into the floating companion", () => {
    const avatar = read("avatarEntry.tsx");
    const avatarStyles = read("avatar-entry.css");
    expect(avatar).not.toMatch(/from "\.\.\/App"/);
    expect(avatar).not.toMatch(/import "\.\.\/[^"]+\.css"/);
    expect(avatar).toContain('import "./avatar-entry.css"');
    for (const css of ["workspace-shell.css", "workspace-surfaces.css", "dashboard.css", "settings-workspace.css", "legacy-surfaces.css", "sidebar.css"]) {
      expect(avatarStyles).not.toContain(`/${css}"`);
    }
  });

  it("keeps the Lottie player out of every eager chunk", () => {
    const moment = read("../CheckedMoment.tsx");
    expect(moment).not.toContain("@lottiefiles/");
    expect(moment).toContain('lazy(() => import("./CheckedMomentPlayer"))');
  });

  it("loads secondary workspace views on demand", () => {
    const app = read("../App.tsx");
    expect(app).toMatch(/const PersonalInsights = lazy\(\(\) => import\("\.\/InsightsView"\)/);
    expect(app).toMatch(/const EodReviewView = lazy\(\(\) => import\("\.\/app\/views\/EodReviewView"\)/);
    expect(app).toMatch(/const EvidenceView = lazy\(\(\) => import\("\.\/app\/views\/EvidenceView"\)/);
    expect(app).not.toMatch(/import \{ (PersonalInsights|EodReviewView|EvidenceView) \}/);
  });

  it("matches the companion entry by a forward-slash module id on Windows too", () => {
    const config = read("../../vite.config.ts");
    expect(config).toMatch(/const COMPANION_ENTRY = normalizePath\(resolve\(/);
  });
});
