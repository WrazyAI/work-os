// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PORTRAIT_STARTER, type PortraitDirectory } from "@wrazy/work-os-shared/portrait";
import { PersonMark, PortraitProvider } from "@wrazy/work-os-shared/ui/Portrait";
import { attachAdminAssigneeNames } from "./admin/data";
import { PersonPrint } from "./admin/DispatchArt";
import { AssigneeNames, Avatar } from "./admin/ui";
import { ProfileAvatar } from "./ProfileSettings";
import { createWorkOsQueryClient, resetSessionScopedReads, isPersistedQueryKey } from "./queryClient";
import { AssigneeTags } from "./taskSurfaces";
import * as api from "./api";

/** Portrait, then photo, then initials, in every avatar the app draws. */

const config = { ...PORTRAIT_STARTER, hair: "Bun" as const };
const directory: PortraitDirectory = {
  scope: { organizationId: "org-1", userId: "u-1" }, available: true, self: config, members: {},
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
const show = (node: React.ReactNode, value: PortraitDirectory | null = directory) =>
  act(async () => root.render(<PortraitProvider directory={value}>{node}</PortraitProvider>));
const drawn = () => host.querySelectorAll(".portrait-badge").length;

it("draws one identical portrait in every kind of avatar", async () => {
  await show(<>
    <Avatar name="Ada Okafor" personId="p-1" />
    <PersonMark name="Ada Okafor" personId="p-1" />
    <PersonPrint name="Ada Okafor" personId="p-1" />
    <AssigneeNames people={[{ displayName: "Ada Okafor", personId: "p-1" }]} />
    <AssigneeTags task={{ assignees: [{ displayName: "Ada Okafor", personId: "p-1" }] } as never} />
    <ProfileAvatar name="Ada Okafor" avatarUrl="/api/avatar" />
  </>);
  const faces = [...host.querySelectorAll(".portrait-badge svg")].map((node) => node.innerHTML);
  expect(faces).toHaveLength(6);
  expect(new Set(faces).size).toBe(1);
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
