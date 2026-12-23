import { readFileSync } from "node:fs";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { StudioOtto } from "./StudioOtto";
import { MASCOT_POSES } from "./mascotTypes";
import { MASCOT } from "./mascot";
import { MascotPet } from "./MascotPet";
import { studioOttoPalette } from "./studioOttoPalette";
import { MascotMark } from "./chat/MascotMark";

const render = (pose: (typeof MASCOT_POSES)[number], crop: "full" | "head" = "full", tone: "signal" | "late" = "signal") =>
  renderToStaticMarkup(<StudioOtto pose={pose} crop={crop} tone={tone} />);

describe("Studio Otto", () => {
  it("is the configured mark and pet without changing stored identity", () => {
    expect(MASCOT.id).toBe("otto");
    expect(MASCOT.name).toBe("Otto");
    expect(MASCOT.Mark).toBe(StudioOtto);
    expect(MASCOT.Pet).toBe(StudioOtto);
  });

  it.each(MASCOT_POSES)("renders %s across both crops and tones", (pose) => {
    for (const crop of ["full", "head"] as const) {
      for (const tone of ["signal", "late"] as const) {
        const html = render(pose, crop, tone);
        expect(html).toContain(`data-pose="${pose}"`);
        expect(html).toContain(`data-tone="${tone}"`);
        expect(html).toContain(`data-crop="${crop}"`);
        expect(html).toContain('role="img"');
        expect(html).toContain('focusable="false"');
        expect(html).not.toMatch(/NaN|undefined|<image\b|<text\b/);
      }
    }
  });

  it("uses neutral/yellow/green/red without recoloring the entire casing", () => {
    expect(studioOttoPalette("idle")).toBe("neutral");
    expect(studioOttoPalette("focus")).toBe("neutral");
    expect(studioOttoPalette("rest")).toBe("neutral");
    expect(studioOttoPalette("think")).toBe("working");
    expect(studioOttoPalette("alert")).toBe("working");
    expect(studioOttoPalette("celebrate")).toBe("ready");
    expect(studioOttoPalette("recover")).toBe("blocked");
  });

  it.each(MASCOT_POSES)("keeps %s readable in both attire modes, crops and tones", (pose) => {
    for (const mode of ["employee", "admin"] as const) {
      for (const crop of ["full", "head"] as const) {
        for (const tone of ["signal", "late"] as const) {
          const html = renderToStaticMarkup(<StudioOtto pose={pose} crop={crop} tone={tone} mode={mode} />);
          expect(html).toContain(`data-mode="${mode}"`);
          expect(html).toContain("studio-admin-specs");
          expect(html).toContain('fill="none"');
          expect(html).toContain("studio-terminal-");
          expect(html).not.toMatch(/NaN|undefined|<image\b|<text\b/);
          if (crop === "full") {
            expect(html).toContain("studio-admin-blazer");
            expect(html).toContain("studio-admin-sleeve");
            expect(html).toContain("studio-admin-lapel");
            expect(html).toContain("studio-admin-pocket");
            expect(html).toContain("studio-admin-pin");
            expect(html).toContain("studio-power");
            if (pose === "think") expect(html).toContain("studio-taskpad");
          } else {
            expect(html).toContain('viewBox="-1 1 162 118"');
            expect(html).toContain("studio-admin-collar");
            expect(html).not.toMatch(/studio-chassis|studio-taskpad|studio-admin-blazer|studio-arm|<filter/);
          }
          const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
          expect(new Set(ids).size).toBe(ids.length);
          for (const match of html.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(match[1]);
        }
      }
    }
  });

  it.each(MASCOT_POSES)("dresses Otto for winter in %s, in employee and Administration views", (pose) => {
    for (const mode of ["employee", "admin"] as const) {
      for (const crop of ["full", "head"] as const) {
        const html = renderToStaticMarkup(<StudioOtto pose={pose} crop={crop} mode={mode} winter />);
        expect(html).toContain('data-winter="true"');
        expect(html).toContain("studio-beanie");
        expect(html).toContain("studio-scarf");
        expect(html).toContain("studio-admin-specs");
        // The scarf hangs over the pocket and must cover the collar.
        expect(html).not.toContain("studio-admin-pocket");
        if (crop === "head") expect(html.indexOf("studio-scarf")).toBeGreaterThan(html.indexOf("studio-admin-collar"));
        expect(html).not.toMatch(/NaN|undefined|<image\b|<text\b/);
        expect(renderToStaticMarkup(<StudioOtto pose={pose} crop={crop} mode={mode} />)).not.toMatch(/studio-winter|data-winter/);
      }
    }
  });

  it("defaults to employee, forwards admin through shared seams and keeps marks static", () => {
    expect(render("idle")).toContain('data-mode="employee"');
    for (const component of [<MascotMark key="mark" mode="admin" />, <MascotPet key="pet" isolated mode="admin" animateAttire />]) {
      const html = renderToStaticMarkup(component);
      expect(html).toContain('data-mode="admin"');
      expect(html).not.toContain('data-attire-transition="');
    }
    expect(renderToStaticMarkup(<MascotMark />)).toContain('data-mode="employee"');
  });

  it("exposes both bounded transition directions without owning a renderer timer", () => {
    for (const attireTransition of ["on", "off"] as const) {
      const html = renderToStaticMarkup(<StudioOtto mode={attireTransition === "on" ? "admin" : "employee"} attireTransition={attireTransition} />);
      expect(html).toContain(`data-attire-transition="${attireTransition}"`);
      expect(html).toContain("studio-admin-blazer");
      expect(html).toContain("studio-admin-specs");
    }
  });

  it("keeps late as a badge and never turns his face red for it", () => {
    expect(render("focus", "full", "late")).toContain('data-palette="neutral"');
    expect(render("focus", "full", "late")).toContain("studio-late");
    expect(render("think", "full", "late")).toContain("studio-late");
  });

  it("omits limbs, props, blur filters, texture and clock badges from compact marks", () => {
    for (const pose of MASCOT_POSES) {
      const html = render(pose, "head", "late");
      expect(html).toContain('viewBox="-1 1 162 118"');
      expect(html).toContain("studio-head");
      expect(html).not.toMatch(/studio-chassis|studio-taskpad|studio-late|studio-break-clock|studio-shadow|studio-screen-texture|<filter/);
    }
  });

  it("keeps his eyes in every waking pose", () => {
    for (const pose of ["idle", "focus", "think", "alert", "recover"] as const) {
      for (const crop of ["full", "head"] as const) expect(render(pose, crop).match(/class="studio-eye /g)).toHaveLength(2);
    }
  });

  it("stays a flat ink cartoon with two-part arms", () => {
    for (const pose of MASCOT_POSES) {
      const html = render(pose);
      expect(html).not.toMatch(/Gradient|<filter|url\(#/);
      expect(html).toContain('stroke="#191b16"');
      expect(html.match(/class="studio-upper"/g)).toHaveLength(2);
      expect(html.match(/class="studio-fore"/g)).toHaveLength(2);
    }
  });

  it("layers a moment on the resolved pose without changing it", () => {
    const recap = renderToStaticMarkup(<StudioOtto pose="focus" moment="recap" />);
    expect(recap).toContain('data-pose="focus"');
    expect(recap).toContain('data-moment="recap"');
    expect(recap).toContain("studio-sheet");
    const bye = renderToStaticMarkup(<StudioOtto pose="sleep" moment="farewell" />);
    expect(bye).toContain("studio-terminal-greeting");
    expect(bye).not.toContain("studio-sleep-zs");
    const head = renderToStaticMarkup(<StudioOtto crop="head" moment="lift" />);
    expect(head).not.toContain("data-moment");
  });

  it("limits ambient life to the companion that asks for it", () => {
    expect(renderToStaticMarkup(<MascotPet isolated ambient />)).toContain('data-ambient="true"');
    expect(renderToStaticMarkup(<MascotPet isolated />)).not.toContain("data-ambient");
    expect(renderToStaticMarkup(<MascotPet isolated ambient reducedMotion />)).not.toContain("data-ambient");
    const css = readFileSync(new URL("./studio-otto.css", import.meta.url), "utf8");
    for (const line of css.split("\n").filter((line) => /animation: studio-(breathe|glance)/.test(line))) {
      expect(line).toContain('[data-ambient="true"]');
    }
  });

  it("conveys activity with glyphs and gestures, not color alone", () => {
    expect(render("think")).toContain("studio-terminal-working");
    expect(render("think")).toContain("studio-taskpad");
    expect(render("alert")).toContain("studio-terminal-question");
    expect(render("celebrate")).toContain("studio-terminal-ready");
    expect(render("recover")).toContain("studio-terminal-error");
    expect(render("sleep")).toContain("studio-terminal-rest");
  });

  it("distinguishes breaks from off-shift sleep on full figures", () => {
    const sleep = render("sleep");
    expect(sleep).toContain("studio-sleep-zs");
    expect(sleep).toContain('d="M132 22h9l-9 10h9"');
    expect(sleep).toContain('d="M152-12h13l-13 14h13"');
    expect(sleep).not.toContain("studio-break-clock");
    const rest = render("rest");
    expect(rest).toContain("studio-terminal-rest");
    expect(rest).toContain('class="studio-break-clock" aria-hidden="true"');
    expect(rest).toContain('aria-label="Studio Otto, on break"');
    expect(rest).not.toContain("studio-sleep-zs");
    for (const pose of MASCOT_POSES.filter((pose) => pose !== "rest" && pose !== "sleep")) {
      expect(render(pose)).not.toMatch(/studio-sleep-zs|studio-break-clock/);
    }
    expect(render("sleep", "head")).not.toContain("studio-sleep-zs");
    expect(render("rest", "head")).not.toContain("studio-break-clock");
    const paused = renderToStaticMarkup(<MascotPet isolated agent="idle" workday="paused" reducedMotion />);
    expect(paused).toContain('data-pose="rest"');
    expect(paused).toContain('data-reduced-motion="true"');
    expect(paused).toContain("studio-break-clock");
    expect(paused).toContain("On break");
    expect(paused).not.toContain("studio-sleep-zs");

    const css = readFileSync(new URL("./studio-otto.css", import.meta.url), "utf8");
    expect(css).toContain("--studio-sleep-blue: #2f54d7");
    expect(css).toContain("stroke-width: 3.6");
    expect(css).toContain("studio-sleep-drift 4.8s ease-in-out infinite");
  });

  it("has unique SVG resource ids for multiple instances", () => {
    const html = renderToStaticMarkup(<><StudioOtto /><StudioOtto pose="think" /><StudioOtto crop="head" /></>);
    const ids = [...html.matchAll(/\bid="([^"]+)"/g)].map((match) => match[1]);
    expect(new Set(ids).size).toBe(ids.length);
    for (const match of html.matchAll(/url\(#([^)]+)\)/g)) expect(ids).toContain(match[1]);
  });

  it("preserves caller sizing, class and accessible label", () => {
    const html = renderToStaticMarkup(<StudioOtto style={{ width: 96, height: 108 }} className="custom-art" ariaLabel="Otto is working" />);
    expect(html).toContain("custom-art");
    expect(html).toContain("width:96px;height:108px");
    expect(html).toContain('aria-label="Otto is working"');
  });

  it("integrates through the reviewed state adapter", () => {
    const html = renderToStaticMarkup(<MascotPet agent="working" workday="late" />);
    expect(html).toContain('data-motion="renderer"');
    expect(html).toContain('data-activity="working"');
    expect(html).toContain('data-workday="late"');
    expect(html).toContain('data-palette="working"');
    expect(html).toContain("studio-late");
  });

  it("ships self-contained static art and guards against animation regressions", () => {
    for (const path of [MASCOT.assets.mark, MASCOT.assets.companion]) {
      const svg = readFileSync(new URL(`../public${path}`, import.meta.url), "utf8");
      expect(svg).toContain('data-static="true"');
      expect(svg).toContain("studio-head");
      expect(svg).not.toMatch(/<script|<image|@import/);
    }
    const css = readFileSync(new URL("./studio-otto.css", import.meta.url), "utf8");
    expect(css).toContain("prefers-reduced-motion: reduce");
    expect(css).toContain(".mascot-lab.reduced-motion");
    expect(css).toContain('[data-crop="head"]:not([data-live="true"]) *');
    expect(css).toContain('data-motion="renderer"');
    expect(css).not.toMatch(/will-change:\s*transform/);
  });
});
