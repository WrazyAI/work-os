import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { readMainAppSource } from "./app/readMainAppSource";

const read = (path: string) => readFileSync(new URL(path, import.meta.url), "utf8");

describe("the recap read is offered wherever a recap is", () => {
  it("reads in the main window with the same machine as the floating companion", () => {
    const app = readMainAppSource();
    // One player, built from the shared factory, with the browser adapter that
    // keeps the element alive across the press-to-clip gap.
    expect(app).toContain("createRecapSpeechPlayer({");
    expect(app).toContain("createAudio: browserRecapAudio,");
    expect(app).toContain('fetchClip: (input) => apiRequestAudio("/api/work-os/voice/recap", input),');
    // The Tasks tab offers the control, and stops a read when recording starts.
    expect(app).toContain("onListen={voice ? toggleRecapRead : undefined}");
    expect(app).toContain('listeningId={recapSpeech.status !== "idle" ? recapSpeech.intervalId : null}');
    expect(app).toContain('if (voice && voice.state !== "idle")');
    expect(app).toContain("employeeAudioLease.current?.release();");
    expect(app).toContain("requestOttoAudio(requested.scope, requested.epoch");
    // A read that cannot start says why; it is never a silent press.
    expect(app).toContain('{recapSpeechError ? <p className="chat-activity-error" role="alert">{recapSpeechError}</p> : null}');
  });

  it("carries the control through the activity stream the Tasks tab renders", () => {
    const list = read("./ActivityIntervalList.tsx");
    expect(list).toContain("onListen?: (id: string, revision: number | null) => void;");
    expect(list).toContain("listeningId?: string | null;");
    expect(list).toContain("onListen={onListen} listeningId={listeningId}");
  });

  it("uses one player in the floating companion, so two reads can never overlap", () => {
    const avatar = read("./AvatarApp.tsx");
    expect(avatar).toContain("createAudio: browserRecapAudio,");
    expect(avatar).toContain("const [recapPlayer] = useState<RecapSpeechPlayer>");
    // Every identified actor (employee or administrator) takes the speech lease
    // before a read; direct playback remains only for the pre-session window.
    expect(avatar.match(/const requestedContext = currentAvatarAudioContext\(\);/g) ?? []).toHaveLength(2);
    expect(avatar).not.toContain("if (!adminOttoContextRef.current) {");
    expect(avatar).toContain("avatarPlaybackAllowed(recapLease.current, currentAvatarAudioContext())");
    expect(avatar).toContain("avatarPlaybackAllowed(nextStepsLease.current, currentAvatarAudioContext())");
  });

  it("opens the player inside the press, before the clip is awaited", () => {
    const player = read("./recapSpeechPlayer.ts");
    const start = player.indexOf("const start = async");
    const open = player.indexOf("element = deps.createAudio();", start);
    const fetch = player.indexOf("await deps.fetchClip(", start);
    expect(open).toBeGreaterThan(start);
    expect(open).toBeLessThan(fetch);
    expect(player).toContain("reviewKey");
    expect(player).toContain("onReviewChanged");
    // The clip is decoded into that same player after the await.
    expect(player).toContain("await element.load(clip.bytes, clip.mimeType);");
    // Web Audio, not a media element whose gesture would expire.
    expect(player).toContain("new Constructor();");
  });
});

describe("a read that takes too long", () => {
  it("says so past the usual window, offers Cancel, and never suppresses the request", () => {
    const player = read("./recapSpeechPlayer.ts");
    expect(player).toContain("RECAP_SLOW_AFTER_MS = 20_000");
    expect(player).toContain("if (mine === token && snapshot.status === \"loading\") publish({ slow: true });");
    // Cancelling a wait is not an abort: the clip is still wanted for Try again.
    expect(player).toContain("const cancelledWait = snapshot.status === \"loading\" ? snapshot.intervalId : null;");
    expect(player).not.toContain("AbortController");
  });

  it("shows the quiet line and an underlined way out, then Try again with a refresh icon", () => {
    const avatar = read("./AvatarApp.tsx");
    expect(avatar).toContain("Taking longer than usual");
    expect(avatar).toContain('className="avatar-bubble-cancel"');
    expect(avatar).toContain("Try again");
    expect(avatar).toContain("RotateCcw");
    expect(avatar).toContain("const recapRetry = pendingRecap !== null && recapSpeech.retryIntervalId === pendingRecap.id;");
    const css = read("./chat/speech.css");
    expect(css).toMatch(/\.avatar-bubble-cancel \{[^}]*text-decoration: underline/);
  });

  it("flashes the mascot's own warning state for half a second on failure or cancel", () => {
    const avatar = read("./AvatarApp.tsx");
    expect(avatar).toContain("const flashRecapFailure = useCallback(() => {");
    expect(avatar).toContain("setTimeout(() => setRecapFlash(false), 500)");
    expect(avatar).toContain("failed: recapFlash || daySyncState");
    // Only leaving a wait flashes; stopping a read that already plays does not.
    expect(avatar).toContain('if (recapPlayer.snapshot().status === "loading") flashRecapFailure();');
  });
});

describe("the bubble and its window", () => {
  it("measures whichever bubble is open and lets one owner size the window", () => {
    const avatar = read("./AvatarApp.tsx");
    expect(avatar).toContain('className="avatar-bubble-slot" ref={bubbleSlot}');
    expect(avatar).toContain("await resizePanel(open);");
    // Position and size are native calls in one queue; a second writer is what
    // used to leave the companion resized around a position it had left.
    expect(avatar).not.toContain(".setSize(");
    const hook = read("./useFigureWindow.ts");
    expect(hook).toContain("queue.current = queue.current.then(operation)");
    expect(hook).toContain("placeBubble(bubbleHeight, resting, screen, headroom())");
  });

  it("scrolls the decision list instead of clipping the card", () => {
    const css = read("./chat/speech.css");
    expect(css).toMatch(/\.avatar-prompt-bubble,\s*\.avatar-next-steps \{[^}]*max-height: var\(--bubble-max/);
    expect(css).toMatch(/\.avatar-next-steps-scroll \{[^}]*min-height: 0;/);
    expect(css).toMatch(/\.avatar-next-steps-list \{[^}]*min-height: 0;[^}]*overflow-y: auto;/);
  });

  it("keeps one marker, for attention only — no shift-progress wedge", () => {
    expect(read("./avatar.css")).not.toContain("avatar-badge-progress");
    expect(read("./AvatarApp.tsx")).toContain('{showBadge && <span className="avatar-badge" aria-hidden="true" />}');
  });

  it("counts a snooze once, so the first one ends in a reminder and not a miss", () => {
    const avatar = read("./AvatarApp.tsx");
    expect(avatar).toContain("snoozeRanOut({ count, returned: snooze.returned === true }, Date.now())");
    expect(avatar).toContain("quietUntil: until");
  });

  it("lets the card own the pose while a queued prompt waits behind it", () => {
    const avatar = read("./AvatarApp.tsx");
    // The prompt is behind the card, so it must not make the orb alert for an
    // ask that is not on screen; it takes the pose back when the card closes.
    expect(avatar).toContain("const nextStepsOpen = nextStepsMoment !== null;");
    expect(avatar).toContain("const promptLeads = attentionDue && !nextStepsOpen && !promptDismissed && !checkInSnoozed;");
    expect(avatar).toContain("promptRequired: promptLeads, eodOutstanding: eodDue");
    expect(avatar).toContain("avatarAttentionFixture || promptLeads");
  });

  it("ends a moment with nothing actionable in the success beat", () => {
    const avatar = read("./AvatarApp.tsx");
    const empty = avatar.indexOf('if (nextStepsMoment.status === "empty")');
    const close = avatar.indexOf("setNextStepsCelebration(true);", empty);
    expect(empty).toBeGreaterThan(0);
    expect(close).toBeGreaterThan(empty);
    // The beat leads over a queued ask; the ask keeps its own surface and
    // returns as soon as the 2.9s celebration is over.
    expect(avatar).toContain("needsInput: !nextStepsCelebration && (");
  });
});

describe("the floating companion surfaces the latest recap and the remaining queue", () => {
  it("wires the launch recap query and the unapproved-recaps bubble", () => {
    const avatar = read("./AvatarApp.tsx");
    expect(avatar).toContain("useLatestActivityIntervalQuery");
    expect(avatar).toContain("recapSurfaceDecision");
    expect(avatar).toContain("RecapQueueBubble");
    expect(avatar).toContain("avatarUnapprovedRecapsFixtureRequested");
    expect(read("./RecapQueueBubble.tsx")).toContain("Recaps to review");
    expect(read("./RecapQueueBubble.tsx")).toContain("View recaps");
  });
});
