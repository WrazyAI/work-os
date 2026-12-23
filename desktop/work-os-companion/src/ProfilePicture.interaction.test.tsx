// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PORTRAIT_STARTER, type PictureChoice, type PortraitDirectory } from "@wrazy/work-os-shared/portrait";
import { PortraitProvider } from "@wrazy/work-os-shared/ui/Portrait";
import * as api from "./api";
import { NotificationProvider } from "./NotificationFlyouts";
import { WorkOsPortraits, type PortraitTransport } from "./portraits";
import { ProfileSettings } from "./ProfileSettings";
import { profileSettingsFixture } from "./ProfileSettings.fixture";

// Every known timezone is an option; one is enough here and renders far faster.
vi.mock("@wrazy/work-os-shared/timezones", async (original) => ({ ...await original<object>(), supportedTimezones: () => ["Africa/Accra"] }));

/** Profile settings: the portrait, then the photo, then initials by default, a
 * choice among whatever exists, and the person's own portrait editor. */

let host: HTMLElement;
let root: Root;
const onSave = vi.fn(async (..._saved: unknown[]) => undefined);
const onDirtyChange = vi.fn();
vi.spyOn(api, "apiRequestBlob").mockImplementation(async () => new Blob(["x"], { type: "image/png" }));

const show = async ({ portrait = false, photo = false, picture = "portrait" as PictureChoice } = {}) => {
  const directory: PortraitDirectory = {
    scope: { organizationId: "org-1", userId: "u-1" }, available: true, self: portrait ? PORTRAIT_STARTER : null,
    selfSubject: { personId: "p-1" }, selfPicture: picture, people: {}, members: {}, choices: {}, photos: {},
  };
  const data = { ...profileSettingsFixture, profile: { ...profileSettingsFixture.profile, avatarUrl: photo ? "/api/work-os/me/profile/avatar?v=1" : null } };
  await act(async () => root.render(
    <PortraitProvider directory={directory}><ProfileSettings data={data} mode="page" onSave={onSave} onNotify={vi.fn()} onDirtyChange={onDirtyChange} /></PortraitProvider>,
  ));
};
beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); onSave.mockClear(); onDirtyChange.mockClear(); vi.unstubAllGlobals(); });

const preview = () => host.querySelector(".profile-photo-preview")!;
const drawn = () => preview().querySelector(".portrait-badge") !== null;
const radio = (value: PictureChoice) => host.querySelector<HTMLInputElement>(`.profile-picture-pick input[value="${value}"]`);
const press = (label: string) => act(async () => [...host.querySelectorAll("button")].find((node) => node.textContent!.trim() === label)!.click());
const submit = () => act(async () => { host.querySelector("form")!.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true })); });
const upload = () => act(async () => {
  const input = host.querySelector<HTMLInputElement>('input[type="file"]')!;
  Object.defineProperty(input, "files", { configurable: true, value: [new File(["x"], "me.png", { type: "image/png" })] });
  input.dispatchEvent(new Event("change", { bubbles: true }));
});

it("defaults to initials, then to the portrait, when no photo was uploaded", async () => {
  await show();
  expect(preview().textContent).toBe("JM");
  expect(host.textContent).toContain("Upload photo");
  expect(host.textContent).toContain("Your initials show until you upload a photo or design a portrait.");
  await show({ portrait: true });
  expect(drawn()).toBe(true);
  expect(radio("photo")).toBeNull();
  expect(host.textContent).toContain("Upload photo");
});

it("shows a lone photo, and lets its owner choose initials", async () => {
  await show({ photo: true });
  expect(preview().querySelector("img")).not.toBeNull();
  expect(radio("photo")!.checked).toBe(true);
  expect(radio("portrait")).toBeNull();
  expect(host.textContent).toContain("Change photo");
  await act(async () => radio("initials")!.click());
  expect(preview().textContent).toBe("JM");
  await submit();
  expect(onSave.mock.calls[0]!.slice(1)).toEqual([null, false, "initials"]);
});

it("keeps saved initials over a portrait and a photo", async () => {
  await show({ portrait: true, photo: true, picture: "initials" });
  expect(radio("initials")!.checked).toBe(true);
  expect(preview().textContent).toBe("JM");
  await submit();
  expect(onSave.mock.calls[0]!.slice(1)).toEqual([null, false]);
});

it("offers the pick once someone has both, and saves only a changed one", async () => {
  await show({ portrait: true, photo: true });
  expect(radio("portrait")!.checked).toBe(true);
  expect(drawn()).toBe(true);
  await act(async () => radio("photo")!.click());
  expect(drawn()).toBe(false);
  expect(onDirtyChange).toHaveBeenLastCalledWith(true);
  await press("Discard");
  expect(radio("portrait")!.checked).toBe(true);
  expect(onDirtyChange).toHaveBeenLastCalledWith(false);
  await act(async () => radio("photo")!.click());
  await submit();
  expect(onSave.mock.calls[0]!.slice(1)).toEqual([null, false, "photo"]);
});

it("keeps a saved pick, and leaves it out of an unrelated save", async () => {
  await show({ portrait: true, photo: true, picture: "photo" });
  expect(radio("photo")!.checked).toBe(true);
  expect(drawn()).toBe(false);
  await submit();
  expect(onSave.mock.calls[0]!.slice(1)).toEqual([null, false]);
});

it("selects a new photo while keeping the portrait one step away", async () => {
  await show({ portrait: true });
  await upload();
  expect(radio("photo")!.checked).toBe(true);
  expect(drawn()).toBe(false);
  await act(async () => radio("portrait")!.click());
  expect(drawn()).toBe(true);
  await submit();
  expect(onSave.mock.calls[0]!.slice(2)).toEqual([false]);
  expect(onSave.mock.calls[0]![1]).toBeInstanceOf(File);
});

it("returns to the portrait when the photo is removed", async () => {
  await show({ portrait: true, photo: true, picture: "photo" });
  await press("Remove photo");
  expect(drawn()).toBe(true);
  expect(radio("photo")).toBeNull();
  await submit();
  expect(onSave.mock.calls[0]!.slice(1)).toEqual([null, true]);
});

it("lets someone design their own portrait without losing what they typed", async () => {
  const scope = { organizationId: "org-1", userId: "u-1" };
  let own: Awaited<ReturnType<PortraitTransport["save"]>>["portrait"] = { config: null, revision: 0 };
  const save = vi.fn<PortraitTransport["save"]>(async (_scope, request) => {
    own = { config: request.config, revision: request.expectedRevision + 1 };
    return { subject: request.subject, portrait: own, own: true };
  });
  const transport: PortraitTransport = {
    load: async () => ({ scope, available: true, self: own.config, selfSubject: { personId: "p-1" }, selfPicture: "portrait", people: { "p-1": own } }),
    photos: async () => ({}), save,
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  await act(async () => root.render(<QueryClientProvider client={client}><NotificationProvider>
    <WorkOsPortraits scope={scope} transport={transport}>
      <ProfileSettings data={profileSettingsFixture} mode="page" onSave={onSave} onNotify={vi.fn()} onDirtyChange={onDirtyChange} />
    </WorkOsPortraits></NotificationProvider></QueryClientProvider>));
  const until = (done: () => unknown) => vi.waitFor(async () => { await act(async () => { await new Promise((next) => setTimeout(next, 5)); }); expect(done()).toBeTruthy(); }, 4000);
  await until(() => host.textContent!.includes("Design portrait"));
  const name = host.querySelector<HTMLInputElement>('input[autocomplete="name"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(name, "Jo Marsh");
    name.dispatchEvent(new Event("input", { bubbles: true }));
  });
  await press("Design portrait");
  await until(() => host.querySelector(".mp.is-solo"));
  expect(host.querySelector('[aria-label="Members"], [aria-label="Next member"]')).toBeNull();
  await press("Create portrait");
  await press("Save portrait");
  await until(() => host.querySelector(".mp-status")!.textContent === "Portrait saved");
  expect(save.mock.calls[0]![1]).toEqual({ subject: { personId: "p-1" }, expectedRevision: 0, config: PORTRAIT_STARTER });
  await press("Back to profile");
  expect(host.querySelector<HTMLInputElement>('input[autocomplete="name"]')!.value).toBe("Jo Marsh");
  expect(drawn()).toBe(true);
  expect(host.textContent).toContain("Edit portrait");
  client.clear();
});
