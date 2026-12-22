import type { Update } from "@tauri-apps/plugin-updater";
import type { UpdateFlow } from "./app/types";

/* DEV-only. `?update-notice=<state>` opens the real shell with a pending
 * update and a scripted installer, so the strip, the title-bar tab, download
 * progress, and both failures can be driven in a browser. Later and the
 * three-day rule run for real, against memory instead of device storage. */

export const UPDATE_FIXTURE_STATES = ["ready", "available", "failed", "install-failed"] as const;
export type UpdateFixtureState = (typeof UPDATE_FIXTURE_STATES)[number];
export type UpdateFixture = { flow: UpdateFlow; installedVersion: string };

const TOTAL_BYTES = 14_708_225;
const STEP_MS = 150;

function scriptedUpdate(state: UpdateFixtureState): Update {
  const wait = (ms: number) => new Promise<void>((resolve) => { window.setTimeout(resolve, ms); });
  const scripted: Pick<Update, "version" | "download" | "install" | "close"> = {
    version: "0.5.74",
    close: async () => undefined,
    install: async () => {
      await wait(1_200);
      if (state === "install-failed") throw new Error("The installer could not be opened");
      await new Promise(() => undefined);
    },
    download: async (onEvent) => {
      onEvent?.({ event: "Started", data: { contentLength: TOTAL_BYTES } });
      for (let step = 1; step <= 20; step += 1) {
        await wait(STEP_MS);
        if (state === "failed" && step === 8) throw new Error("The connection was lost");
        onEvent?.({ event: "Progress", data: { chunkLength: Math.ceil(TOTAL_BYTES / 20) } });
      }
      onEvent?.({ event: "Finished" });
    },
  };
  return scripted as Update;
}

export function updateFixtureFor(search: string, dev: boolean): UpdateFixture | null {
  if (!dev) return null;
  const value = new URLSearchParams(search).get("update-notice");
  const state = UPDATE_FIXTURE_STATES.find((candidate) => candidate === value);
  if (!state) return null;
  const update = scriptedUpdate(state);
  const flow: UpdateFlow = state === "ready" ? { status: "downloaded", update }
    : state === "available" ? { status: "available", update, headers: {} }
    : state === "failed" ? { status: "failed", update, headers: {}, message: "The connection was lost" }
    : { status: "downloaded", update, installError: "The installer could not be opened" };
  return { flow, installedVersion: "0.5.73" };
}
