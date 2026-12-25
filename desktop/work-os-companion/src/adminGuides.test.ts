import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { ADMIN_GUIDE_VIEWS } from "./guideState";

const workspace = readFileSync(new URL("./admin/AdminWorkspace.tsx", import.meta.url), "utf8");
const adminStyles = readFileSync(new URL("./admin/admin.css", import.meta.url), "utf8");
const app = readFileSync(new URL("./App.tsx", import.meta.url), "utf8");

/**
 * The administration workspace's page guide is the employee one: same modal,
 * same state seam, same masthead contract. These read the sources because the
 * contract is about wiring that a page-level render test cannot see.
 */
describe("administration page guides", () => {
  it("mount one header control named for the page, reusing the employee contract", () => {
    expect(workspace).toContain("label: `How ${meta.title} works`, onOpen: () => onOpenGuide(guideView)");
    // The control only exists for an administrator and only while the guide
    // seam has something to open.
    expect(workspace).toContain('session.role === "admin" && guideView && onOpenGuide');
  });

  it("puts both workspaces' page title and guide in the one shared header", () => {
    for (const source of [workspace, app]) {
      expect(source).toContain("<PageHeader");
      expect(source).toMatch(/help=\{/);
      expect(source).not.toContain("guide-launch");
    }
  });

  it("never keeps a second copy of the guide state inside the workspace", () => {
    expect(workspace).not.toContain("usePageGuides");
    // The app owns the one hook; the workspace only receives what it renders.
    expect((app.match(/usePageGuides\(/g) ?? []).length).toBe(1);
    expect(app).toContain("guideView={pageGuideView}");
    expect(app).toContain("onOpenGuide={openGuide}");
  });

  it("keys the admin section into the guide state and walks it with the admin tour", () => {
    expect(app).toContain("guideViewForAdminSection(adminSection)");
    expect(app).toContain("pages={ADMIN_TOUR_PAGES}");
    expect(app).toContain('tourScope === "admin" && adminWorkspaceBranch');
    // The tour drives the real workspace and lands on each section.
    expect(app).toContain("navigateAdminGuide");
  });

  it("holds a guide back while setup or a welcome is over the page", () => {
    expect(app).toMatch(/const openPageGuide = sceneBusy \? null : pageGuide;/);
    expect(app).toMatch(/\n    open: pageGuide,/);
    expect(app.match(/\bpageGuide\b/g)).toHaveLength(2);
    // State, not a ref: the end of a scene has to draw again, or the guide never comes.
    expect(app).toMatch(/if \(scenePlaying !== sceneBusy\) setScenePlaying\(sceneBusy\);/);
    expect(app).toMatch(/blocked: [^\n]*\|\| scenePlaying,/);
  });

  it("counts every page a tour shows as seen, so its guide does not open again", () => {
    for (const name of ["navigateAdminGuide", "navigateEmployeeGuide"]) {
      const body = app.slice(app.indexOf(`const ${name} = useCallback`)).split("}, [")[0];
      expect(body, name).toContain("markSeen(guide);");
    }
  });

  it("films the administration sections like the employee pages", () => {
    // Every administration guide carries one clip per step, shot through the
    // admin-shell fixtures boot, and the drawn scene vocabulary is gone.
    expect(adminStyles).not.toContain(".guide-art");
    expect(adminStyles).not.toContain(".guide-phase");
    const films = readFileSync(new URL("./guideFilms.ts", import.meta.url), "utf8");
    for (const view of ADMIN_GUIDE_VIEWS) expect(films).toContain(`  ${view}: [`);
  });
});
