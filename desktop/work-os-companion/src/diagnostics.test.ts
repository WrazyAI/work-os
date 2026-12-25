import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { redactString, redactValue } from "./redact";
import { applyDayScenario, applyOnboardingScenario, DEFAULT_DEBUG_SCENARIO, DEBUG_PRESETS } from "./scenarios";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");

describe("redaction", () => {
  it("strips tokens, headers, transcripts, and emails", () => {
    const redacted = redactValue({
      token: "secret-token",
      Authorization: "Bearer abc",
      nested: { input_text: "finished the report", path: "/api/work-os/me/workday" },
      note: "contact jane@example.com",
    }) as Record<string, unknown>;
    expect(redacted.token).toBe("[redacted]");
    expect(redacted.Authorization).toBe("[redacted]");
    expect((redacted.nested as Record<string, unknown>).input_text).toBe("[redacted]");
    expect((redacted.nested as Record<string, unknown>).path).toBe("/api/work-os/me/workday");
    expect(String(redacted.note)).toContain("[redacted-email]");
    expect(String(redacted.note)).not.toContain("jane@example.com");
  });

  it("redacts bearer strings", () => {
    expect(redactString("Bearer super-secret")).toBe("[redacted]");
  });
});

describe("scenario regression", () => {
  it("does not mutate server-shaped data when disabled", () => {
    const day = { tasks: [{ id: "1" }], evidence: [], proposals: [], session: null, shift: null, prompt: { kind: null, nextPromptAt: null, required: false, reason: "" }, at: "", shiftDate: "", report: null, plan: null };
    expect(applyDayScenario(day as never, DEFAULT_DEBUG_SCENARIO)).toBe(day);
  });

  it("first launch preset requires onboarding and hides the session", () => {
    const scenario = { ...DEFAULT_DEBUG_SCENARIO, ...DEBUG_PRESETS[0].scenario };
    const onboarding = applyOnboardingScenario(null, scenario);
    expect(onboarding?.onboardingRequired).toBe(true);
    expect(scenario.authState).toBe("unauthenticated");
  });

  it("provider outage marks nifty sync as failed without dropping the day", () => {
    const scenario = { ...DEFAULT_DEBUG_SCENARIO, ...DEBUG_PRESETS.find((item) => item.id === "provider_failure")!.scenario };
    const day = applyDayScenario(null, scenario);
    expect(day?.niftySync?.error).toMatch(/Nifty/);
    expect(day?.tasks.length).toBeGreaterThan(0);
  });
});

describe("event schema", () => {
  it("keeps the diagnostic record fields used by the host pipeline", () => {
    const event = {
      id: "1",
      timestamp: new Date().toISOString(),
      level: "info",
      source: "frontend",
      category: "shift.clock_in.completed",
      message: "shift.clock_in",
      sessionId: "session",
      correlationId: "abc",
      durationMs: 48,
      metadata: redactValue({ token: "nope", path: "/api/work-os/me/workday" }),
    };
    expect(Object.keys(event)).toEqual(expect.arrayContaining(["id", "timestamp", "level", "source", "category", "message", "sessionId"]));
    expect((event.metadata as Record<string, unknown>).token).toBe("[redacted]");
  });

  it("keeps native UTC date conversion on the Gregorian century divisor", () => {
    const diagnostics = readFileSync(resolve(root, "src-tauri/src/diagnostics.rs"), "utf8");
    expect(diagnostics).toContain("yoe / 100");
    expect(diagnostics).not.toContain("yoe / 24");
    expect(diagnostics).toContain("civil_from_days(20_689)");
  });
});

describe("debug window contract", () => {
  it("never overlays the employee UI", () => {
    const app = readFileSync(resolve(root, "src/App.tsx"), "utf8");
    expect(app).not.toContain("debug-overlay");
    expect(app).not.toContain("setDebugOpen");
    expect(app).toContain("openDebuggerWindow");
    expect(app).toContain("Debugger window could not open");
    expect(app).toContain("Open logs folder");
  });

  it("keeps the packaged binary a Windows GUI process", () => {
    const main = readFileSync(resolve(root, "src-tauri/src/main.rs"), "utf8");
    expect(main).toContain('windows_subsystem = "windows"');
  });

  it("keeps the debugger on the app's control vocabulary", () => {
    const debugWindow = readFileSync(resolve(root, "src/DebugWindow.tsx"), "utf8");
    const debugStyles = readFileSync(resolve(root, "src/debug.css"), "utf8");
    const debugEntry = readFileSync(resolve(root, "src/debug.tsx"), "utf8");
    // One switch control for on/off overrides, status chips for the risky state.
    expect(debugWindow).toContain('from "./SettingsSwitch"');
    expect(debugWindow).toContain("SettingsSwitch");
    expect(debugWindow).not.toContain('type="checkbox" checked={scenario.enabled}');
    expect(debugWindow).toContain("debug-status");
    expect(debugStyles).toContain(".debug-status.danger");
    expect(debugStyles).toContain(".debug-status.warn");
    // No vestigial in-app overlay, and the window owns its own sheet.
    expect(debugWindow).not.toContain("debug-overlay");
    expect(debugStyles).not.toContain(".debug-overlay");
    expect(debugEntry).toContain('import "./debug.css"');
    // Presets explain themselves and the trace names an empty result.
    const debugTrace = readFileSync(resolve(root, "src/DebugTrace.tsx"), "utf8");
    expect(debugWindow).toContain("preset.description");
    expect(debugTrace).toContain("No events match these filters.");
    expect(debugStyles).toContain(".trace-row.error");
  });

  it("keeps the debugger's destructive and repeat actions guarded", () => {
    const debugWindow = readFileSync(resolve(root, "src/DebugWindow.tsx"), "utf8");
    const debugStyles = readFileSync(resolve(root, "src/debug.css"), "utf8");
    const scenarios = readFileSync(resolve(root, "src/scenarios.ts"), "utf8");
    // Live writes need a confirm step, never a silent switch flip.
    expect(debugWindow).toContain('role="alertdialog"');
    expect(debugWindow).toContain("Confirm live writes");
    expect(debugWindow).toContain("setConfirmLiveWrites");
    expect(debugWindow).not.toContain("update({ enabled: true, liveWrites: value })");
    // The global `.danger` utility owns its colour with !important, so the solid
    // go-ahead button must not borrow it (red text on red would fail contrast).
    expect(debugWindow).not.toContain('className="danger"');
    expect(debugStyles).toContain(".debug-button.debug-proceed");
    // The active preset is derived from the scenario, not stored separately.
    expect(debugWindow).toContain("activePresetId(scenario)");
    expect(debugWindow).toContain("const current = currentPresetId === preset.id");
    expect(debugWindow).toContain("aria-pressed={current}");
    expect(debugWindow).toContain("debug-preset-current");
    expect(scenarios).toContain("export function activePresetId");
    expect(scenarios).toContain("export function presetScenarioMatches");
    expect(debugStyles).toContain('.debug-presets button[aria-pressed="true"]');
    // Operator conveniences: copy the scenario, copy the loaded trace, and return to newest.
    expect(debugWindow).toContain("Copy scenario JSON");
    const debugTrace = readFileSync(resolve(root, "src/DebugTrace.tsx"), "utf8");
    expect(debugTrace).toContain("copyLoaded");
    expect(debugTrace).toContain("Jump to newest");
    // Arrivals never move a scrolled-away view; they are counted instead.
    expect(debugTrace).not.toContain("Follow newest");
    // The export reports its result in the panel, not only in a flyout.
    expect(debugWindow).toContain("exportResult");
    expect(debugWindow).toContain("Copy path");
    expect(debugWindow).toContain("Try again");
    expect(debugStyles).toContain(".export-result.error");
  });

  it("repaints the window on theme tokens and gives it a workable default size", () => {
    const debugStyles = readFileSync(resolve(root, "src/debug.css"), "utf8");
    const debugWindow = readFileSync(resolve(root, "src-tauri/src/debug_window.rs"), "utf8");
    // The caption is paper like the main window's, from the window's own tokens.
    // Painting it with --ink turned it near-white in the dark material.
    const headerRule = debugStyles.match(/\.debug-header\s*\{([\s\S]*?)\}/)?.[1] ?? "";
    expect(headerRule).toContain("background: var(--ui-ground)");
    // Every token has a dark value, and nothing hard-codes a white field.
    const block = (from: string) => debugStyles.slice(debugStyles.indexOf(from)).match(/\{([\s\S]*?)\}/)?.[1] ?? "";
    const names = (css: string) => [...css.matchAll(/(--d-[a-z-]+):/g)].map((match) => match[1]).filter((name) => name !== "--d-mono").sort();
    expect(names(block(':root[data-theme="dark"] .debug-shell {'))).toEqual(names(block("\n.debug-shell {")));
    expect(debugStyles).not.toMatch(/background:\s*#fff(?:fff)?\b/);
    // The rail and the content-query trace layout are part of the new shell.
    expect(debugStyles).toContain(".debug-rail");
    expect(debugStyles).toContain("@container");
    // The header is the caption bar: Windows drops the native frame, macOS
    // keeps its traffic lights, and both keep the drag region.
    expect(debugStyles).toContain(".debug-window-controls");
    expect(debugStyles).toContain('data-platform="mac"');
    expect(debugWindow).toContain("decorations(false)");
    expect(debugWindow).toContain("TitleBarStyle::Overlay");
    expect(debugWindow).toContain("LogicalPosition::new(19.0, 14.0)");
    expect(debugWindow).toContain(".inner_size(1000.0, 800.0)");
    expect(debugWindow).toContain(".min_inner_size(620.0, 520.0)");
    const debugPermissions = readFileSync(resolve(root, "src-tauri/capabilities/debug.json"), "utf8");
    expect(debugPermissions).toContain("core:window:allow-minimize");
    expect(debugPermissions).toContain("core:window:allow-toggle-maximize");
    expect(debugPermissions).toContain("core:window:allow-start-dragging");
  });

  it("keeps the 35-state mascot matrix compact and responsive", () => {
    const controls = readFileSync(resolve(root, "src/MascotDebugControls.tsx"), "utf8");
    const mascotStyles = readFileSync(resolve(root, "src/mascot-runtime.css"), "utf8");
    expect(controls).toContain("mascot-lab-state-grid debug-mascot-matrix");
    expect(mascotStyles).toContain(".debug-mascot-matrix");
    expect(mascotStyles).not.toContain(".debug-group .mascot-lab-state-grid");
    expect(mascotStyles).toContain("repeat(auto-fill, minmax(150px, 1fr))");
    expect(mascotStyles).toContain("repeat(6, minmax(0, 1fr))");
    expect(mascotStyles).toContain("width: 88px");
  });

  it("splits debug capabilities away from Stronghold", () => {
    const debug = readFileSync(resolve(root, "src-tauri/capabilities/debug.json"), "utf8");
    const mainCap = readFileSync(resolve(root, "src-tauri/capabilities/default.json"), "utf8");
    expect(debug).not.toContain("stronghold");
    expect(debug).not.toContain("deny-get-vault-password");
    expect(debug).toContain('"debug"');
    expect(debug).toContain("allow-debug-commands");
    expect(debug).toContain("core:window:allow-hide");
    expect(mainCap).not.toContain('"debug"');
    expect(mainCap).toContain("allow-vault-store");
    expect(mainCap).not.toContain("stronghold:default");
  });
});

describe("export privacy", () => {
  it("queue summaries may include paths and attempts but not bodies or tokens", () => {
    const summary = redactValue({
      count: 1,
      paths: ["/api/work-os/check-ins"],
      attempts: [1],
      body: { input_text: "secret update", token: "abc" },
    }) as Record<string, unknown>;
    expect(summary.paths).toEqual(["/api/work-os/check-ins"]);
    expect((summary.body as Record<string, unknown>).input_text).toBe("[redacted]");
    expect((summary.body as Record<string, unknown>).token).toBe("[redacted]");
  });
});
