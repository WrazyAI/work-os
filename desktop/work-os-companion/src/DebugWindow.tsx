import { useEffect, useMemo, useRef, useState } from "react";
import { emit, listen } from "./tauriEvents";
import { MascotDebugControls } from "./MascotDebugControls";
import { isTauri } from "@tauri-apps/api/core";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { AlertTriangle, Bug, Check, ChevronRight, Copy, Download, FolderOpen, Minus, Play, RotateCcw, Search, Square, X } from "lucide-react";
import { exportDiagnostics, openLogsDir } from "./diagnostics";
import { DebugTrace, type TraceFilters } from "./DebugTrace";
import { createTraceFixture, type DebugTraceFixture } from "./debugTraceFixture";
import { useNotifications } from "./NotificationFlyouts";
import { SettingsSwitch } from "./SettingsSwitch";
import { DebugChoice, DebugGroup, DebugSelect, DebugToggle } from "./debugParts";
import { DebugSidebar } from "./DebugSidebar";
import { debugSection, type DebugSectionId } from "./debugSections";
import { isMacOS } from "./platform";
import { ALL_ONBOARDING_DETAILS, DEBUG_PRESET_GROUPS, DEBUG_PRESETS, DEFAULT_DEBUG_SCENARIO, activePresetId, hasOverrides, playsScene, type DebugPreset } from "./scenarios";
import type { DebugDayState, DebugScenario } from "./types";

type Options<K extends keyof DebugScenario> = Array<{ value: Extract<DebugScenario[K], string>; label: string }>;

const AUTH_OPTIONS: Options<"authState"> = [
  { value: "real", label: "Saved session" },
  { value: "unauthenticated", label: "Signed out" },
];

const ONBOARDING_OPTIONS: Options<"onboardingState"> = [
  { value: "real", label: "Server state" },
  { value: "complete", label: "Complete" },
  { value: "missing", label: "Missing details" },
];

const SIGN_IN_OPTIONS: Options<"signIn"> = [
  { value: "works", label: "It works" },
  { value: "no_answer", label: "No answer from the browser" },
  { value: "browser", label: "Browser doesn't open" },
  { value: "expired", label: "Approval expired" },
  { value: "mismatch", label: "Approval for another request" },
  { value: "server", label: "Server can't be reached" },
  { value: "offline", label: "Offline" },
];

const LEFT_AT_OPTIONS: Options<"setupLeftAt"> = [
  { value: "start", label: "They're new" },
  { value: "work", label: "Your work" },
  { value: "week", label: "Your week" },
  { value: "privacy", label: "The last page" },
];

const TROUBLE_OPTIONS: Options<"setupTrouble"> = [
  { value: "none", label: "None" },
  { value: "offline", label: "Offline" },
  { value: "save_fails", label: "An answer isn't saved" },
  { value: "conflict", label: "Changed on another device" },
  { value: "submit_fails", label: "Setup can't be finished" },
  { value: "lost_reply", label: "The answer was lost" },
  { value: "wrong_email", label: "Wrong work email" },
];

const SUGGESTION_OPTIONS: Options<"suggestions"> = [
  { value: "works", label: "Sample ideas" },
  { value: "slow", label: "Slow" },
  { value: "down", label: "Unavailable" },
  { value: "none", label: "Not offered by this server" },
];

const PLAYING = { setup: "Playing setup", employee: "Playing welcome", admin: "Playing welcome" } as const;
/** What the main window last said it can show. Null until it answers. */
type Stage = { admin: boolean; scenes: boolean; playing: keyof typeof PLAYING | null };

const SHIFT_OPTIONS: Array<{ value: DebugDayState; label: string }> = [
  { value: "real", label: "Use server state" },
  { value: "no_shift", label: "No shift" },
  { value: "scheduled", label: "Scheduled — clock-in required" },
  { value: "shift_start", label: "Shift start" },
  { value: "clocked_in", label: "Clocked in" },
  { value: "paused", label: "Paused" },
  { value: "catch_up", label: "First-hour follow-up" },
  { value: "optional", label: "Optional hourly check-in" },
  { value: "final_hour", label: "Final-hour suppression" },
  { value: "eod_due", label: "EOD due" },
  { value: "eod", label: "EOD review" },
  { value: "clocked_out", label: "Clocked out" },
];

const SHIFT_SUMMARY: Record<DebugDayState, string> = {
  real: "Server state",
  no_shift: "No shift",
  scheduled: "Scheduled",
  shift_start: "Shift start",
  clocked_in: "Clocked in",
  paused: "Paused",
  catch_up: "First-hour follow-up",
  optional: "Optional check-in",
  final_hour: "Final-hour suppression",
  eod_due: "EOD due",
  eod: "EOD review",
  clocked_out: "Clocked out",
};

const PLANNING_OPTIONS: Array<{ value: NonNullable<DebugScenario["planningState"]> | ""; label: string }> = [
  { value: "", label: "Use live behavior" },
  { value: "required", label: "Required plan" },
  { value: "ai_unavailable", label: "AI unavailable" },
  { value: "conflict", label: "Revision conflict" },
  { value: "offline", label: "Offline queue" },
];

const PLANNING_SUMMARY: Record<NonNullable<DebugScenario["planningState"]>, string> = {
  required: "Required plan",
  ai_unavailable: "AI unavailable",
  conflict: "Revision conflict",
  offline: "Offline queue",
};

const COMPANION_FORCE_OPTIONS: Array<{ value: string; label: string }> = [
  { value: "", label: "Auto (evaluate normally)" },
  { value: "clock_in_greeting", label: "Clock-in greeting" },
  { value: "awaiting_plan", label: "Awaiting plan" },
  { value: "progress_check", label: "Progress check" },
  { value: "blocker_follow_up", label: "Blocker follow-up" },
  { value: "eod_due", label: "EOD due" },
  { value: "quiet", label: "Quiet" },
  { value: "offline", label: "Offline" },
];

const MASCOT_ACTIVITY_LABELS: Record<string, string> = {
  idle: "Idle",
  working: "Working",
  "needs-input": "Needs input",
  ready: "Completed",
  blocked: "Failed",
};

function optionLabel<T extends string>(options: Array<{ value: T; label: string }>, value: T): string {
  return options.find((option) => option.value === value)?.label ?? value;
}

export default function DebugWindow() {
  const notifications = useNotifications();
  /* A browser cannot draw Tauri's native macOS lights, so DEV accepts the same
     `?mac-chrome` switch the shell uses and rehearses them over the reserved
     track. Real macOS builds keep the system controls and draw nothing here. */
  const macPreview = import.meta.env.DEV && typeof window !== "undefined"
    && new URLSearchParams(window.location.search).has("mac-chrome");
  const mac = isMacOS() || macPreview;
  const showTrafficLights = mac && !isTauri();
  const appWindow = useMemo(() => (isTauri() ? getCurrentWindow() : null), []);
  const [maximized, setMaximized] = useState(false);
  const [section, setSection] = useState<DebugSectionId>("overview");
  const [scenario, setScenario] = useState<DebugScenario>(DEFAULT_DEBUG_SCENARIO);
  const scenarioRef = useRef(scenario);
  scenarioRef.current = scenario;
  // Trace filters and pause live here so they survive switching sections. The
  // trace itself unmounts with its category, which releases its rows.
  const [traceFilters, setTraceFilters] = useState<TraceFilters>({ query: "", level: "all", source: "all" });
  const [traceClearFloor, setTraceClearFloor] = useState<number | null>(null);
  const previewTrace = import.meta.env.DEV && typeof window !== "undefined" && new URLSearchParams(window.location.search).has("preview-trace");
  const [traceFixture] = useState<DebugTraceFixture | null>(() => previewTrace ? createTraceFixture() : null);
  const [paused, setPaused] = useState(false);
  const [confirmLiveWrites, setConfirmLiveWrites] = useState(false);
  const [flash, setFlash] = useState<"scenario" | "path" | null>(null);
  const [exportResult, setExportResult] = useState<null | { tone: "ok" | "error"; title: string; detail: string; path?: string }>(null);
  const [stage, setStage] = useState<Stage | null>(null);
  const [presetQuery, setPresetQuery] = useState("");
  const [guideReplayStatus, setGuideReplayStatus] = useState<"opened" | "unavailable" | null>(null);

  useEffect(() => {
    let disposed = false;
    const cleaners: Array<() => void> = [];
    const register = (off: () => void) => { if (disposed) off(); else cleaners.push(off); };
    void listen<DebugScenario>("work-os://debug-current", (event) => {
      if (disposed || !event.payload || typeof event.payload.enabled !== "boolean") return;
      const next = { ...DEFAULT_DEBUG_SCENARIO, ...event.payload };
      scenarioRef.current = next;
      setScenario(next);
    }).then((off) => {
      register(off);
      if (!disposed) void emit("work-os://debug-request");
    }).catch(() => undefined);
    void listen<{ opened: boolean }>("work-os://debug-page-guide-result", (event) => {
      if (disposed) return;
      setGuideReplayStatus(event.payload?.opened ? "opened" : "unavailable");
    }).then(register).catch(() => undefined);
    void listen<Stage>("work-os://debug-stage", (event) => {
      if (!disposed && event.payload) setStage(event.payload);
    }).then(register).catch(() => undefined);
    return () => { disposed = true; cleaners.forEach((off) => off()); };
  }, []);

  const currentPresetId = useMemo(() => activePresetId(scenario), [scenario]);
  const currentPreset = useMemo(() => DEBUG_PRESETS.find((preset) => preset.id === currentPresetId) ?? null, [currentPresetId]);
  const presetLabel = currentPreset?.label ?? (scenario.enabled ? "Custom overrides" : "No scenario loaded");
  const idleOverrides = !scenario.enabled && hasOverrides(scenario);

  useEffect(() => {
    if (!flash) return;
    const timer = window.setTimeout(() => setFlash(null), 2200);
    return () => window.clearTimeout(timer);
  }, [flash]);

  useEffect(() => {
    if (!appWindow) return;
    let disposed = false;
    let stop: (() => void) | null = null;
    const sync = () => {
      void appWindow.isMaximized().then((value) => {
        if (!disposed) setMaximized(value);
      }).catch(() => undefined);
    };
    sync();
    void appWindow.onResized(sync).then((off) => {
      if (disposed) off();
      else stop = off;
    }).catch(() => undefined);
    return () => {
      disposed = true;
      stop?.();
    };
  }, [appWindow]);

  // Closing destroys the window; `open_debug_window` recreates it on demand, and the
  // scenario is re-requested from the host on mount.
  function closeWindow() {
    if (!appWindow) { window.close(); return; }
    void appWindow.close().catch(() => undefined);
  }

  function minimizeWindow() {
    void appWindow?.minimize().catch(() => undefined);
  }

  function toggleMaximizeWindow() {
    void appWindow?.toggleMaximize().catch(() => undefined);
  }

  function update(patch: Partial<DebugScenario>) {
    const next = { ...scenarioRef.current, ...patch };
    scenarioRef.current = next;
    setScenario(next);
    void emit("work-os://debug-scenario", next).catch(() => undefined);
  }

  /** Every start counts, so a scene that is already loaded plays again. */
  function load(preset: DebugPreset) {
    setConfirmLiveWrites(false);
    update({ ...DEFAULT_DEBUG_SCENARIO, ...preset.scenario, run: scenarioRef.current.run + 1 });
  }

  function openSection(next: DebugSectionId, focusHeading = false) {
    setSection(next);
    if (focusHeading) window.requestAnimationFrame(() => document.getElementById("debug-page-title")?.focus());
  }

  async function copyScenario() {
    await navigator.clipboard.writeText(JSON.stringify(scenario, null, 2));
    setFlash("scenario");
  }

  async function copyExportPath() {
    if (!exportResult?.path) return;
    await navigator.clipboard.writeText(exportResult.path);
    setFlash("path");
  }

  async function runExport() {
    notifications.info("Preparing a redacted diagnostics bundle.", "Exporting diagnostics");
    try {
      const path = await exportDiagnostics({
        runtimeHealth: { online: navigator.onLine, userAgent: navigator.userAgent, href: window.location.href },
        queueSummary: { note: "Queue bodies are never exported." },
        sanitizedConfig: { window: "debug" },
      });
      setExportResult({ tone: "ok", title: path, detail: "Redacted bundle saved. Nothing secret leaves this machine.", path });
      notifications.success(`Saved to ${path}`, "Diagnostics exported");
    } catch (error) {
      const detail = isTauri()
        ? (error instanceof Error ? error.message : "Export failed")
        : "The diagnostics ZIP is written by the desktop app; a browser preview cannot save it.";
      setExportResult({ tone: "error", title: "The bundle could not be written.", detail });
      notifications.error(detail, "Diagnostics export failed", { label: "Open logs folder", onClick: () => void openLogsDir() });
    }
  }

  const statuses = [
    ...(stage?.playing ? [{ key: "playing", label: PLAYING[stage.playing], tone: "play" }] : []),
    ...(scenario.enabled && scenario.liveWrites ? [{ key: "live", label: "Live writes", tone: "danger" }] : []),
    ...(scenario.enabled && scenario.syncBypass ? [{ key: "bypass", label: "Offline", tone: "warn" }] : []),
    { key: "enabled", label: scenario.enabled ? "Scenario on" : "Scenario off", tone: scenario.enabled ? "on" : "off" },
  ];

  const meta = debugSection(section);
  const settingUp = scenario.onboardingState === "missing", signedOut = scenario.authState === "unauthenticated";
  /** Why a welcome can't play here, once the main window has said what it can show. */
  const noWelcome = (which: DebugScenario["welcome"]) => !stage || !which ? null
    : which !== "setup" && !stage.scenes ? "The main window can't draw scenes here."
      : which !== "employee" && !stage.admin ? "Needs an account that can open Administration." : null;
  const sessionValue = [optionLabel(AUTH_OPTIONS, scenario.authState), settingUp ? `Setup needed, ${scenario.setupLeftAt === "start" ? "from the start" : `left at ${optionLabel(LEFT_AT_OPTIONS, scenario.setupLeftAt).toLowerCase()}`}` : `Setup ${scenario.onboardingState === "real" ? "from server" : "complete"}`, ...(scenario.setupTrouble !== "none" ? [optionLabel(TROUBLE_OPTIONS, scenario.setupTrouble)] : []), ...(signedOut && scenario.signIn !== "works" ? [optionLabel(SIGN_IN_OPTIONS, scenario.signIn)] : [])].join(" · ");
  const workdayValue = `${SHIFT_SUMMARY[scenario.dayState]} · Planning ${scenario.planningState ? PLANNING_SUMMARY[scenario.planningState].toLowerCase() : "live"}${scenario.queuedUpdates > 0 ? ` · ${scenario.queuedUpdates} queued` : ""}`;
  const companionValue = `${scenario.companionForce ? optionLabel(COMPANION_FORCE_OPTIONS, scenario.companionForce) : "Auto"}${scenario.mascotActivity ? ` · Mascot ${(MASCOT_ACTIVITY_LABELS[scenario.mascotActivity] ?? scenario.mascotActivity).toLowerCase()}` : ""}`;
  const reachValue = `${scenario.syncBypass ? "Offline only" : "Backend access allowed"} · ${scenario.liveWrites ? "Live writes on" : "Live writes off"}`;
  const summaryRows: Array<{ id: DebugSectionId; label: string; value: string }> = [
    { id: "presets", label: "Preset", value: idleOverrides ? "Custom overrides, turned off" : presetLabel },
    { id: "session", label: "Sign-in & setup", value: sessionValue },
    { id: "scenes", label: "Welcome", value: scenario.welcome === "setup" ? "New administrator" : scenario.welcome === "admin" ? "Administration" : scenario.welcome === "employee" ? "My Day" : "None" },
    { id: "workday", label: "Workday", value: workdayValue },
    { id: "companion", label: "Companion", value: companionValue },
    { id: "backend", label: "Reach", value: reachValue },
  ];
  const wanted = presetQuery.trim().toLowerCase();
  const found = DEBUG_PRESETS.filter((preset) => !wanted || `${preset.label} ${preset.description} ${preset.group}`.toLowerCase().includes(wanted));
  const startAgain = <button type="button" className="debug-button" onClick={() => update({ enabled: true, run: scenarioRef.current.run + 1 })}><Play size={14} aria-hidden="true" /> {stage?.playing ? "Start again" : "Play"}</button>;

  return <main className="debug-shell">
    <header className="debug-header" data-tauri-drag-region data-platform={mac ? "mac" : "windows"}>
      {showTrafficLights && <span className="debug-traffic" aria-hidden="true">
        <i className="debug-traffic-close" /><i className="debug-traffic-min" /><i className="debug-traffic-zoom" />
      </span>}
      <div className="debug-title" data-tauri-drag-region="deep"><Bug size={16} aria-hidden="true" /><strong>Work OS debugger</strong></div>
      <div className="debug-header-actions">
        {statuses.map((status) => <span className={`debug-status ${status.tone}`} key={status.key}>{status.label}</span>)}
        {!mac && <div className="debug-window-controls">
          <button type="button" aria-label="Minimize" title="Minimize" onClick={minimizeWindow}><Minus size={14} aria-hidden="true" /></button>
          <button type="button" aria-label={maximized ? "Restore" : "Maximize"} title={maximized ? "Restore" : "Maximize"} onClick={toggleMaximizeWindow}>{maximized ? <Copy size={12} aria-hidden="true" /> : <Square size={12} aria-hidden="true" />}</button>
          <button type="button" aria-label="Close window" title="Close window" className="debug-window-close" onClick={closeWindow}><X size={15} aria-hidden="true" /></button>
        </div>}
      </div>
    </header>

    <div className="debug-body">
      <DebugSidebar active={section} onSelect={openSection} exportState={exportResult ? exportResult.tone : null} />

      <section className="debug-content" aria-labelledby="debug-page-title">
        <header className="debug-page-head">
          <div><h1 id="debug-page-title" tabIndex={-1}>{meta.label}</h1><p>{meta.detail}</p></div>
          {section === "presets" && <label className="debug-find"><Search size={15} aria-hidden="true" /><input type="search" value={presetQuery} onChange={(event) => setPresetQuery(event.target.value)} placeholder="Find a preset" aria-label="Find a preset" /></label>}
        </header>

        {section === "overview" && <div className="debug-page-body">
          <div className="debug-sheet">
            <section className="debug-group">
              <DebugToggle label="Enable debug scenario" note="Applies the overrides on this device. They reset when the app closes." checked={scenario.enabled} onChange={(value) => { setConfirmLiveWrites(false); update({ enabled: value }); }} />
            </section>
            <DebugGroup title="Current scenario">
              <div className="debug-summary">
                {summaryRows.map((row) => <button key={row.id} type="button" className="debug-summary-row" onClick={() => openSection(row.id, true)}>
                  <strong>{row.label}</strong><span>{row.value}</span>
                  <ChevronRight size={15} aria-hidden="true" />
                </button>)}
              </div>
            </DebugGroup>
          </div>
          <p className="debug-foot">A scenario only changes what this device shows. Signing in and setup are always simulated, and work is filed for real only with live writes on.</p>
        </div>}

        {section === "presets" && <div className="debug-page-body">
          {found.length ? <div className="debug-sheet">
            {DEBUG_PRESET_GROUPS.map((group) => {
              const presets = found.filter((preset) => preset.group === group);
              if (!presets.length) return null;
              return <DebugGroup title={group} key={group}>
                <div className="debug-presets">{presets.map((preset) => {
                  const current = currentPresetId === preset.id, off = noWelcome(preset.scenario.welcome ?? null);
                  return <button key={preset.id} type="button" data-preset={preset.id} aria-pressed={current} disabled={!!off} onClick={() => load(preset)}>
                    <strong>{preset.label}</strong>
                    <small>{off ?? preset.description}</small>
                    {current && <span className="debug-preset-current">Current</span>}
                    {current && playsScene(preset) && <span className="debug-preset-again">Play again</span>}
                  </button>;
                })}</div>
              </DebugGroup>;
            })}
          </div> : <p className="debug-empty">No preset matches “{presetQuery.trim()}”.</p>}
        </div>}

        {section === "session" && <div className="debug-page-body">
          <div className="debug-sheet">
            <DebugGroup title="Sign-in" note="No browser opens and no session is created or ended." action={signedOut || settingUp ? startAgain : undefined}>
              <DebugChoice label="Session" value={scenario.authState} options={AUTH_OPTIONS} onChange={(value) => update({ authState: value })} />
              <DebugSelect label="When they connect" note={signedOut ? "A failure happens once, so trying again works." : "Choose Signed out to use this."} disabled={!signedOut} value={scenario.signIn} options={SIGN_IN_OPTIONS} onChange={(value) => update({ signIn: value })} />
              <DebugToggle label="Used this computer before" note="Greets them as someone coming back." checked={scenario.returning} onChange={(value) => update({ returning: value })} />
            </DebugGroup>
            <DebugGroup title="Setup" note="Answers stay in this scenario. Nothing is saved to an account.">
              <DebugChoice label="Onboarding state" value={scenario.onboardingState} options={ONBOARDING_OPTIONS} onChange={(value) => update(value === "missing" && !scenario.missingDetails.length ? { onboardingState: value, missingDetails: ALL_ONBOARDING_DETAILS.map((item) => item.key) } : { onboardingState: value })} />
              <fieldset className="debug-fields" disabled={!settingUp && scenario.welcome !== "setup"}>
                <legend className="debug-visually-hidden">While setup is needed</legend>
                <DebugSelect label="They left at" disabled={!settingUp} note={settingUp ? undefined : "Choose Missing details to use these."} value={scenario.setupLeftAt} options={LEFT_AT_OPTIONS} onChange={(value) => update({ setupLeftAt: value })} />
                <DebugSelect label="Trouble" note="Offline lasts until you change it. The rest happen once." value={scenario.setupTrouble} options={TROUBLE_OPTIONS} onChange={(value) => update({ setupTrouble: value })} />
                <DebugSelect label="Otto's suggestions" note="For a role described by hand. The AI is never asked." disabled={!settingUp} value={scenario.suggestions} options={SUGGESTION_OPTIONS} onChange={(value) => update({ suggestions: value })} />
              </fieldset>
            </DebugGroup>
            <DebugGroup title="Missing details" note="Which answers setup still needs." action={<button type="button" className="debug-button" onClick={() => update({ enabled: true, authState: "real", onboardingState: "missing", invalidateOnboardingData: true, missingDetails: ALL_ONBOARDING_DETAILS.filter((item) => item.owner === "employee").map((item) => item.key) })}>Blank every answer</button>}>
              <div className="debug-checks">{ALL_ONBOARDING_DETAILS.map((item) => <label key={item.key}><input type="checkbox" checked={scenario.missingDetails.includes(item.key)} onChange={() => update({ missingDetails: scenario.missingDetails.includes(item.key) ? scenario.missingDetails.filter((entry) => entry !== item.key) : [...scenario.missingDetails, item.key] })} /><span>{item.label}</span><small>{item.owner === "employee" ? "Employee" : "Manager"}</small></label>)}</div>
            </DebugGroup>
          </div>
        </div>}

        {section === "scenes" && <div className="debug-page-body">
          <div className="debug-sheet">
            <DebugGroup title="Welcome" note="Plays over the page it belongs to. It isn't recorded as seen, and changes nothing." action={scenario.welcome ? startAgain : undefined}>
              <DebugChoice label="Play over" note={noWelcome("employee") ?? (noWelcome("admin") ? "Administration needs an account that can open it." : "Administration opens in the main window if it isn't already.")} value={scenario.welcome ?? ""}
                options={[{ value: "", label: "None" }, { value: "employee", label: "My Day", disabled: !!noWelcome("employee") }, { value: "admin", label: "Administration", disabled: !!noWelcome("admin") }, { value: "setup", label: "New administrator", disabled: !!noWelcome("setup") }]}
                onChange={(value) => { const preset = DEBUG_PRESETS.find((entry) => entry.scenario.welcome === value); if (preset) load(preset); else update({ welcome: null }); }} />
            </DebugGroup>
            <DebugGroup title="Page guide" note="Replays the guide for the page open in the main window.">
              <div className="debug-row">
                <span className="debug-row-name" aria-live="polite">{guideReplayStatus === "opened"
                  ? "Guide opened in the main window. Its seen state will not change."
                  : guideReplayStatus === "unavailable"
                    ? "No guide for this page."
                    : "Whether it has been seen doesn't change."}</span>
                <button type="button" className="debug-button" onClick={() => {
                  setGuideReplayStatus(null);
                  void emit("work-os://debug-show-page-guide").catch(() => setGuideReplayStatus("unavailable"));
                }}>Show current page guide</button>
              </div>
            </DebugGroup>
          </div>
        </div>}

        {section === "workday" && <div className="debug-page-body">
          <div className="debug-sheet">
            <DebugGroup title="Shift and planning" note="Sessions and attendance on the server are never rewritten.">
              <DebugSelect label="Shift state" value={scenario.dayState} options={SHIFT_OPTIONS} onChange={(value) => update({ dayState: value })} />
              <DebugSelect label="Planning session" value={scenario.planningState ?? ""} options={PLANNING_OPTIONS} onChange={(value) => update({ planningState: value || null })} />
              <label className="debug-row"><span className="debug-row-name"><strong>Queued updates</strong></span><input type="number" min="0" max="99" value={scenario.queuedUpdates} onChange={(event) => update({ queuedUpdates: Math.max(0, Math.min(99, Number(event.target.value) || 0)) })} /></label>
            </DebugGroup>
            <DebugGroup title="Empty and failed states" note="Hides or breaks what the workspace shows, not the record behind it.">
              <DebugToggle label="Task load failure" checked={scenario.niftyFailure} onChange={(value) => update({ niftyFailure: value })} />
              <DebugToggle label="No tasks" checked={scenario.emptyTasks} onChange={(value) => update({ emptyTasks: value })} />
              <DebugToggle label="No evidence" checked={scenario.emptyEvidence} onChange={(value) => update({ emptyEvidence: value })} />
              <DebugToggle label="No proposals" checked={scenario.emptyProposals} onChange={(value) => update({ emptyProposals: value })} />
            </DebugGroup>
          </div>
        </div>}

        {section === "companion" && <div className="debug-page-body">
          <div className="debug-sheet">
            <DebugGroup title="Machine state" note="The prompt the companion believes it owes. Offline beats every other choice.">
              <DebugSelect label="Force state" value={scenario.companionForce ?? ""} options={COMPANION_FORCE_OPTIONS} onChange={(value) => update({ companionForce: value || null })} />
            </DebugGroup>
            <MascotDebugControls scenario={scenario} onChange={update} />
          </div>
        </div>}

        {section === "backend" && <div className="debug-page-body">
          <div className="debug-sheet">
            <DebugGroup title="Reach" note="Live writes file real approvals on the real server. Everything else in this window is local.">
              <DebugToggle label="Offline sync bypass" note="Never contacts the backend. Tasks, chat and shift actions are simulated on this device." checked={scenario.syncBypass} onChange={(value) => update({ enabled: true, syncBypass: value })} />
              <DebugToggle label="Live writes in scenario" note="Approvals are filed on the real server. Sign-in and setup stay simulated." checked={!!scenario.liveWrites && !confirmLiveWrites} onChange={(value) => { if (value) { setConfirmLiveWrites(true); return; } setConfirmLiveWrites(false); update({ liveWrites: false }); }} />
              {confirmLiveWrites && <div className="debug-confirm" role="alertdialog" aria-label="Confirm live writes">
                <p><AlertTriangle size={16} aria-hidden="true" /><span><strong>Confirm live writes.</strong> From here on, approvals are filed on the real server. Only continue on one you intend to change{scenario.syncBypass ? ", and switch off Offline sync bypass first: it currently keeps every write on this device" : ""}.</span></p>
                <div className="debug-actions">
                  <button type="button" className="debug-button debug-proceed" onClick={() => { setConfirmLiveWrites(false); update({ enabled: true, liveWrites: true }); }}>Confirm live writes</button>
                  <button type="button" className="debug-button" onClick={() => setConfirmLiveWrites(false)}>Cancel</button>
                </div>
              </div>}
            </DebugGroup>
          </div>
        </div>}

        {section === "trace" && <div className="debug-page-body debug-page-body-flush">
          <DebugTrace
            filters={traceFilters}
            onFiltersChange={setTraceFilters}
            fixture={traceFixture}
            clearFloor={traceClearFloor}
            onClear={setTraceClearFloor}
            paused={paused}
            onPausedChange={setPaused}
          />
        </div>}

        {section === "export" && <div className="debug-page-body">
          <div className="debug-sheet">
            <DebugGroup title="What the bundle holds" note="Tokens, cookies, saved sign-ins, transcripts, screenshots, and raw task or update text are left out.">
              <ul className="export-list">
                <li><code>manifest.json</code><span>App, session, export time</span></li>
                <li><code>app-events.jsonl</code><span>Redacted structured events</span></li>
                <li><code>runtime-health.json</code><span>Online state and WebView info</span></li>
                <li><code>queue-summary.json</code><span>Counts only, never bodies</span></li>
                <li><code>sanitized-config.json</code><span>Non-secret settings</span></li>
              </ul>
              <div className="debug-actions">
                <button type="button" className="debug-button primary" onClick={() => void runExport()}><Download size={15} aria-hidden="true" /> Export diagnostics ZIP</button>
                <button type="button" className="debug-button" onClick={() => void openLogsDir()}><FolderOpen size={15} aria-hidden="true" /> Open logs folder</button>
              </div>
            </DebugGroup>
          </div>
          {exportResult && <div className={`export-result ${exportResult.tone}`} role="status">
            <span><strong>{exportResult.tone === "ok" ? "Exported" : "Export failed"}</strong><code>{exportResult.title}</code><small>{exportResult.detail}</small></span>
            {exportResult.tone === "ok" && <button type="button" className="debug-button" onClick={() => void copyExportPath()}>{flash === "path" ? "Copied" : "Copy path"}</button>}
            {exportResult.tone === "error" && <button type="button" className="debug-button" onClick={() => void runExport()}>Try again</button>}
          </div>}
        </div>}
      </section>
    </div>

    <footer className="debug-actionbar">
      <div className="debug-actionbar-state">
        <span className={`debug-dot${scenario.enabled ? " is-on" : ""}`} aria-hidden="true" />
        <strong title={presetLabel}>{idleOverrides ? "Overrides are off" : presetLabel}</strong>
        <small>{scenario.enabled ? "Applied on this device" : idleOverrides ? "Your choices are kept but not applied" : "Nothing is overridden"}</small>
        {idleOverrides && <button type="button" className="debug-link" onClick={() => update({ enabled: true })}>Turn on</button>}
      </div>
      <div className="debug-actions">
        <button type="button" className="debug-button" onClick={() => void copyScenario()}>{flash === "scenario" ? <Check size={15} aria-hidden="true" /> : <Copy size={15} aria-hidden="true" />} {flash === "scenario" ? "Scenario copied" : "Copy scenario JSON"}</button>
        <button type="button" className="debug-button" onClick={() => { setConfirmLiveWrites(false); update(DEFAULT_DEBUG_SCENARIO); }}><RotateCcw size={15} aria-hidden="true" /> Reset all overrides</button>
      </div>
    </footer>
  </main>;
}
