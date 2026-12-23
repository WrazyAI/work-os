// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PORTRAIT_STARTER, type PortraitDirectory } from "@wrazy/work-os-shared/portrait";
import { PersonMark, PortraitProvider } from "@wrazy/work-os-shared/ui/Portrait";
import { attachAdminAssigneeNames } from "./admin/data";
import { PersonPrint } from "./admin/DispatchArt";
import { AssigneeNames, Avatar } from "./admin/ui";
import { PeopleStudies } from "./admin/PeopleStudies";
import { PersonInk } from "./PersonInk";
import { ProfileAvatar } from "./ProfileSettings";
import { createWorkOsQueryClient, resetSessionScopedReads, isPersistedQueryKey } from "./queryClient";
import { AssigneeTags, TaskComposerModal } from "./taskSurfaces";
import * as api from "./api";

/** Portrait, then photo, then initials, in every avatar the app draws. */

const config = { ...PORTRAIT_STARTER, hair: "Bun" as const };
const directory: PortraitDirectory = {
  scope: { organizationId: "org-1", userId: "u-1" }, available: true, self: config, selfSubject: { personId: "p-1" }, selfPicture: "portrait", members: {}, choices: {}, photos: {},
  people: { "p-1": { config, revision: 1 }, "p-3": { config: null, revision: 2 } },
};
let host: HTMLElement;
let root: Root;
const photo = vi.spyOn(api, "apiRequestBlob");

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  photo.mockReset().mockResolvedValue(new Blob(["x"], { type: "image/png" }));
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => { await act(async () => root.unmount()); host.remove(); vi.unstubAllGlobals(); });
const show = (node: React.ReactNode, value: PortraitDirectory | null = directory, photos?: Record<string, string>) =>
  act(async () => root.render(<PortraitProvider directory={value} photos={photos}>{node}</PortraitProvider>));
const drawn = () => host.querySelectorAll(".portrait-badge").length;

it("draws one identical portrait in every kind of avatar", async () => {
  await show(<>
    <Avatar name="Ada Okafor" personId="p-1" />
    <PersonMark name="Ada Okafor" personId="p-1" />
    <PersonPrint name="Ada Okafor" personId="p-1" />
    <AssigneeNames people={[{ displayName: "Ada Okafor", personId: "p-1" }]} />
    <AssigneeTags task={{ assignees: [{ displayName: "Ada Okafor", personId: "p-1" }] } as never} />
    <ProfileAvatar name="Ada Okafor" avatarUrl="/api/avatar" />
    <PersonInk name="Ada Okafor" personId="p-1" />
  </>);
  const faces = [...host.querySelectorAll(".portrait-badge svg")].map((node) => node.innerHTML);
  expect(faces).toHaveLength(7);
  expect(new Set(faces).size).toBe(1);
});

it("draws the people chosen for a new task", async () => {
  const noop = () => undefined;
  await show(<TaskComposerModal busy={false} title="" description="" assignees={["p-1", "p-3"]} optionsLoading={false}
    options={[{ id: "p-1", displayName: "Ada Okafor" }, { id: "p-3", displayName: "Cleared Person" }] as never}
    onTitle={noop} onDescription={noop} onToggleAssignee={noop} onClose={noop} onSubmit={noop} />);
  const marks = [...host.querySelectorAll(".task-draft-chip > i")];
  expect(marks.map((mark) => [!!mark.querySelector(".portrait-badge"), mark.textContent])).toEqual([[true, ""], [false, "CP"]]);
});

it("prefers a portrait to a photo, and brings the photo back without one", async () => {
  await show(<ProfileAvatar name="Ada Okafor" avatarUrl="/api/avatar" />);
  expect(drawn()).toBe(1);
  expect(photo).not.toHaveBeenCalled();
  await show(<ProfileAvatar name="Ada Okafor" avatarUrl="/api/avatar" />, { ...directory, self: null });
  expect(photo).toHaveBeenCalledTimes(1);
  expect(host.querySelector("img")).not.toBeNull();
  expect(drawn()).toBe(0);
});

it("keeps initials for a cleared, unknown, or unmapped person, never matching by name", async () => {
  await show(<>
    <Avatar name="Cleared Person" personId="p-3" />
    <Avatar name="Ada Okafor" personId="p-404" />
    <Avatar name="Ada Okafor" />
  </>);
  expect(drawn()).toBe(0);
  expect([...host.querySelectorAll(".admin-avatar")].map((node) => node.textContent)).toEqual(["CP", "AO", "AO"]);
});

it("shows the photo a person picked instead of their portrait, and never flashes the portrait first", async () => {
  const picked: PortraitDirectory = { ...directory, selfPicture: "photo", choices: { "p-1": "photo" }, photos: { "p-1": "7" } };
  const faces = <>
    <Avatar name="Ada Okafor" personId="p-1" />
    <PersonMark name="Ada Okafor" personId="p-1" />
    <PersonPrint name="Ada Okafor" personId="p-1" />
    <PersonInk name="Ada Okafor" personId="p-1" />
  </>;
  await show(faces, picked);
  expect(drawn()).toBe(0);
  expect(host.querySelector(".admin-avatar")!.textContent).toBe("AO");
  await show(faces, picked, { "p-1": "data:image/webp;base64,AAAA" });
  expect(host.querySelectorAll('img[src="data:image/webp;base64,AAAA"]')).toHaveLength(4);
  await show(<ProfileAvatar name="Ada Okafor" avatarUrl="/api/avatar" />, picked);
  expect(photo).toHaveBeenCalledTimes(1);
  expect(drawn()).toBe(0);
});

it("shows an uploaded photo for someone without a portrait, and initials when they are chosen", async () => {
  const image = { "p-1": "data:image/webp;base64,AAAA", "p-3": "data:image/webp;base64,BBBB" };
  await show(<><Avatar name="Cleared Person" personId="p-3" /><Avatar name="Ada Okafor" personId="p-1" /></>, { ...directory, photos: { "p-3": "2" } }, image);
  expect(host.querySelector("img")!.getAttribute("src")).toBe(image["p-3"]);
  expect(drawn()).toBe(1);
  const initials: PortraitDirectory = { ...directory, selfPicture: "initials", choices: { "p-1": "initials" } };
  await show(<><Avatar name="Ada Okafor" personId="p-1" /><PersonMark name="Ada Okafor" self /><ProfileAvatar name="Ada Okafor" avatarUrl="/api/avatar" /></>, initials, image);
  expect(host.textContent).toBe("AOAOAO");
  expect(host.querySelector("img, .portrait-badge")).toBeNull();
  expect(photo).not.toHaveBeenCalled();
});

it.each(["Passes", "Index", "Roundtable"] as const)("draws only saved portraits in the People %s layout", async (study) => {
  const rows = [{ id: "p-1", display_name: "Ada Okafor" }, { id: "p-404", display_name: "Bea Lindqvist" }] as never;
  await show(<PeopleStudies study={study} rows={rows} statusById={new Map()} roleName={() => "Design"} open={() => undefined} />);
  const row = (name: string) => [...host.querySelectorAll(study === "Passes" ? ".ps-pass" : ".ps-roster button")].find((node) => node.textContent!.includes(name))!;
  expect(row("Ada").querySelector('.ps-face svg[viewBox="0 0 120 116"]')).not.toBeNull();
  expect(row("Bea").querySelector(".ps-face")!.textContent).toBe("BL");
  expect(row("Bea").querySelectorAll('svg[viewBox="0 0 120 116"]')).toHaveLength(0);
});

it("keeps the employee id when an administration task's assignees are named", () => {
  const [task] = attachAdminAssigneeNames([{ id: "t", assignee_person_ids: ["p-1", "gone"] } as never], [{ id: "p-1", display_name: "Ada Okafor" }]);
  expect(task!.assignees).toEqual([{ personId: "p-1", displayName: "Ada Okafor" }]);
});

it("never writes portraits to disk, and drops them when the account changes", () => {
  const client = createWorkOsQueryClient();
  const key = ["work-os", "portraits", "org-1", "u-1"];
  client.setQueryData(key, directory);
  expect(isPersistedQueryKey(key)).toBe(false);
  resetSessionScopedReads(client);
  expect(client.getQueryData(key)).toBeUndefined();
  client.clear();
});
