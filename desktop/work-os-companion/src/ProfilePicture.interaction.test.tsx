// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PORTRAIT_STARTER, type PictureChoice, type PortraitDirectory } from "@wrazy/work-os-shared/portrait";
import { PortraitProvider } from "@wrazy/work-os-shared/ui/Portrait";
import * as api from "./api";
import { ProfileSettings } from "./ProfileSettings";
import { profileSettingsFixture } from "./ProfileSettings.fixture";

// Every known timezone is an option; one is enough here and renders far faster.
vi.mock("@wrazy/work-os-shared/timezones", async (original) => ({ ...await original<object>(), supportedTimezones: () => ["Africa/Accra"] }));

/** Profile settings: initials or the portrait by default, and a pick between
 * the portrait and the photo once someone has both. */

let host: HTMLElement;
let root: Root;
const onSave = vi.fn(async (..._saved: unknown[]) => undefined);
const onDirtyChange = vi.fn();
vi.spyOn(api, "apiRequestBlob").mockImplementation(async () => new Blob(["x"], { type: "image/png" }));

const show = async ({ portrait = false, photo = false, picture = "portrait" as PictureChoice } = {}) => {
  const directory: PortraitDirectory = {
    scope: { organizationId: "org-1", userId: "u-1" }, available: true, self: portrait ? PORTRAIT_STARTER : null,
    selfPicture: picture, people: {}, members: {}, photos: {},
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
  expect(host.textContent).toContain("Your initials show until you upload a photo.");
  await show({ portrait: true });
  expect(drawn()).toBe(true);
  expect(radio("photo")).toBeNull();
  expect(host.textContent).toContain("Upload photo");
});

it("shows a lone photo without asking anything", async () => {
  await show({ photo: true });
  expect(preview().querySelector("img")).not.toBeNull();
  expect(radio("photo")).toBeNull();
  expect(host.textContent).toContain("Change photo");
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
  await press("Remove");
  expect(drawn()).toBe(true);
  expect(radio("photo")).toBeNull();
  await submit();
  expect(onSave.mock.calls[0]!.slice(1)).toEqual([null, true]);
});
