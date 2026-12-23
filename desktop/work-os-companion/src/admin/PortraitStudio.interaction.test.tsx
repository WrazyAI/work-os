// @vitest-environment happy-dom
import { act } from "react";
import { createRoot, type Root } from "react-dom/client";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { afterEach, beforeEach, expect, it, vi } from "vitest";
import { PORTRAIT_STARTER, type PortraitConfig, type PortraitSaveRequest } from "@wrazy/work-os-shared/portrait";
import { ApiRequestError } from "../api";
import { NotificationProvider } from "../NotificationFlyouts";
import { portraitKeys, WorkOsPortraits, type PortraitScope, type PortraitTransport } from "../portraits";
import { ProfileAvatar } from "../ProfileSettings";
import { PortraitStudio, portraitMembers } from "./PortraitStudio";
import { Avatar } from "./ui";

/** The shipped editor and avatars over one scripted server. */

const SCOPE = { organizationId: "org-1", userId: "admin-1" };
const PEOPLE = [
  { id: "p-1", display_name: "Ada Okafor", email: "ada@example.com", active: true },
  { id: "p-2", display_name: "Luis Moreno", email: "luis@example.com", active: true },
];
const MEMBERS = portraitMembers([
  { id: "m-1", user_id: "admin-1", role: "admin", person_id: "p-1", email: "ada@example.com", person: PEOPLE[0] },
  { id: "m-9", user_id: "u-9", role: "employee", person_id: null, email: "unmapped@example.com", person: null },
] as never, PEOPLE as never);

type Saved = { config: PortraitConfig | null; revision: number };
let server: Record<string, Record<string, Saved>>;
let client: QueryClient;
let host: HTMLElement;
let root: Root;
const load = vi.fn<PortraitTransport["load"]>();
const save = vi.fn<PortraitTransport["save"]>();
const close = vi.fn();
const transport: PortraitTransport = { load, photos: async () => ({}), save };

beforeEach(() => {
  vi.stubGlobal("IS_REACT_ACT_ENVIRONMENT", true);
  Element.prototype.scrollIntoView ??= () => {};
  server = { "org-1": { "p-2": { config: { ...PORTRAIT_STARTER, hair: "Bob" }, revision: 3 } }, "org-2": {} };
  close.mockReset();
  load.mockReset().mockImplementation(async (scope) => ({
    scope, available: true, members: {}, people: structuredClone(server[scope.organizationId]),
    self: structuredClone(server[scope.organizationId]!["p-1"]?.config ?? null),
  }));
  save.mockReset().mockImplementation(async (scope, request) => accept(scope, request));
  client = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  host = document.body.appendChild(document.createElement("div"));
  root = createRoot(host);
});
afterEach(async () => {
  await act(async () => root.unmount());
  client.clear();
  host.remove();
  vi.unstubAllGlobals();
});

function accept(scope: PortraitScope, { subject, expectedRevision, config }: PortraitSaveRequest) {
  const portrait = { config, revision: expectedRevision + 1 };
  if ("personId" in subject) server[scope.organizationId]![subject.personId] = portrait;
  return { subject, portrait, own: "personId" in subject && subject.personId === "p-1" };
}
const render = (scope: PortraitScope | null = SCOPE, open = true) => act(async () => root.render(
  <QueryClientProvider client={client}><NotificationProvider>
    <WorkOsPortraits scope={scope} transport={transport}>
      <div id="surface"><Avatar name="Ada Okafor" personId="p-1" /><Avatar name="Luis Moreno" personId="p-2" /></div>
      <div id="self"><ProfileAvatar name="Ada Okafor" /></div>
      {open ? <PortraitStudio members={MEMBERS} initialKey="person:p-1" onClose={close} /> : null}
    </WorkOsPortraits>
  </NotificationProvider></QueryClientProvider>,
));
async function until(done: () => unknown) {
  const deadline = Date.now() + 3000;
  while (!done()) {
    if (Date.now() > deadline) throw new Error(`Still waiting. Page: ${host.textContent?.slice(0, 500)}`);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 10)); });
  }
}
const find = (name: string, scope: ParentNode = host.querySelector(".mp")!) =>
  [...scope.querySelectorAll("button")].find((node) => (node.getAttribute("aria-label") ?? node.textContent ?? "").trim().startsWith(name));
const click = async (name: string) => {
  const target = find(name);
  if (!target) throw new Error(`No button "${name}". Page: ${host.textContent?.slice(0, 500)}`);
  await act(async () => target.click());
};
const row = (key: string) => host.querySelector<HTMLButtonElement>(`[data-portrait-row="${key}"]`)!;
const choose = (key: string) => act(async () => row(key).click());
const status = () => host.querySelector(".mp-status")?.textContent;
const pressed = (name: string) => find(name)?.getAttribute("aria-pressed");
const faces = () => [...host.querySelectorAll("#surface .admin-avatar")].map((node) => node.querySelector("svg") ? "portrait" : node.textContent);

it("creates a portrait for someone with initials and shows it everywhere without a second read of each avatar", async () => {
  await render();
  await until(() => find("Create portrait"));
  expect(faces()).toEqual(["AO", "portrait"]);
  await click("Create portrait");
  await click("Coils");
  expect(status()).toBe("Unsaved changes");
  // A draft is private to the editor until the server confirms it.
  expect(faces()).toEqual(["AO", "portrait"]);
  await click("Save portrait");
  await until(() => status() === "Portrait saved");
  expect(save).toHaveBeenCalledWith(SCOPE, { subject: { personId: "p-1" }, expectedRevision: 0, config: { ...PORTRAIT_STARTER, hair: "Coils" } });
  expect(faces()).toEqual(["portrait", "portrait"]);
  expect(host.querySelector("#self .has-portrait svg")).not.toBeNull();
  expect(load.mock.calls.length).toBeLessThanOrEqual(2);
});

it("keeps one draft per person, and leaves both alone when the editor closes", async () => {
  await render();
  await until(() => find("Create portrait"));
  await click("Create portrait");
  await click("Bald");
  await choose("person:p-2");
  expect(pressed("Bob")).toBe("true");
  expect(find("Save portrait")!.getAttribute("aria-disabled")).toBe("true");
  await click("Long");
  expect(row("person:p-1").textContent).toContain("Unsaved changes");
  await choose("person:p-1");
  expect(pressed("Bald")).toBe("true");
  await render(SCOPE, false);
  await render();
  expect(pressed("Bald")).toBe("true");
  await choose("person:p-2");
  expect(pressed("Long")).toBe("true");
  await click("Revert");
  expect(pressed("Bob")).toBe("true");
  expect(save).not.toHaveBeenCalled();
});

it("keeps the draft and says so when a save fails, then saves on retry", async () => {
  save.mockRejectedValueOnce(new ApiRequestError("Failed to fetch", null, true));
  await render();
  await until(() => find("Create portrait"));
  await choose("person:p-2");
  await click("Crop");
  await click("Save portrait");
  await until(() => host.querySelector('[role="alert"]'));
  expect(host.querySelector('[role="alert"]')!.textContent).toContain("Your changes are not saved.");
  expect(status()).toBe("Unsaved changes");
  expect(pressed("Crop")).toBe("true");
  expect(server["org-1"]!["p-2"]!.revision).toBe(3);
  await click("Save portrait");
  await until(() => status() === "Portrait saved");
  expect(host.querySelector('[role="alert"]')).toBeNull();
});

it("does not overwrite another administrator's newer portrait unseen", async () => {
  await render();
  await until(() => find("Create portrait"));
  await choose("person:p-2");
  await click("Crop");
  const theirs = { config: { ...PORTRAIT_STARTER, hair: "Bun" as const }, revision: 4 };
  save.mockImplementationOnce(async () => {
    server["org-1"]!["p-2"] = theirs;
    throw new ApiRequestError("Changed", 409, false, true, "portrait_changed", { current: theirs });
  });
  await click("Save portrait");
  await until(() => host.querySelector('[role="alert"]'));
  expect(pressed("Crop")).toBe("true");
  await click("Save portrait");
  await until(() => status() === "Portrait saved");
  expect(save.mock.calls[1]![1]).toMatchObject({ expectedRevision: 4, config: { hair: "Crop" } });
});

it("returns someone to initials only after the removal is saved", async () => {
  await render();
  await until(() => find("Create portrait"));
  await choose("person:p-2");
  await click("Use initials");
  expect(status()).toBe("Unsaved: portrait will be removed");
  expect(faces()[1]).toBe("portrait");
  await click("Remove portrait");
  await until(() => status() === "Portrait removed");
  expect(faces()[1]).toBe("LM");
  expect(save.mock.calls[0]![1]).toMatchObject({ config: null, expectedRevision: 3 });
});

it("drops portraits and drafts when the workspace or account changes", async () => {
  await render();
  await until(() => find("Create portrait"));
  await click("Create portrait");
  let answer = () => {};
  load.mockImplementationOnce((scope) => new Promise((resolve) => { answer = () => resolve({ scope, available: true, self: null, people: {}, members: {} }); }));
  await render({ organizationId: "org-2", userId: "admin-1" });
  // Before the new workspace answers, nobody from the old one is drawn.
  expect(faces()).toEqual(["AO", "LM"]);
  await act(async () => answer());
  await until(() => find("Create portrait"));
  expect(row("person:p-1").textContent).not.toContain("Unsaved");
  await render(null, false);
  expect(faces()).toEqual(["AO", "LM"]);
});

it.each(["confirmed", "refused"])("leaves a new draft alone when a save from before a workspace switch is %s", async (outcome) => {
  await render();
  await until(() => find("Create portrait"));
  await choose("person:p-2");
  await click("Long");
  let finish = () => {};
  save.mockImplementationOnce((scope, request) => new Promise((resolve, reject) => {
    finish = () => outcome === "confirmed" ? resolve(accept(scope, request)) : reject(new ApiRequestError("Failed to fetch", null, true));
  }));
  await click("Save portrait");
  await render({ organizationId: "org-2", userId: "admin-1" });
  await render();
  await until(() => pressed("Bob") === "true");
  await click("Crop");
  await act(async () => finish());
  await act(async () => { await new Promise((resolve) => setTimeout(resolve, 30)); });
  expect(pressed("Crop")).toBe("true");
  expect(status()).toBe("Unsaved changes");
  expect(host.querySelector('[role="alert"]')).toBeNull();
  // Nor does it announce someone from the workspace that was left.
  expect(document.body.textContent).not.toMatch(/now shows across Work OS|still in the portrait editor/);
});

it("ignores a directory that answers for another workspace", async () => {
  load.mockImplementation(async () => ({ scope: { organizationId: "org-2", userId: "admin-1" }, available: true, self: null, members: {}, people: server["org-1"] }));
  await render();
  await until(() => host.querySelector('[role="alert"]'));
  expect(faces()).toEqual(["AO", "LM"]);
  expect(client.getQueryData(portraitKeys.directory(SCOPE))).toBeUndefined();
});

it("lists unmapped accounts, filters by name, and steps only through matches", async () => {
  await render();
  await until(() => find("Create portrait"));
  expect(host.querySelectorAll("[data-portrait-row]")).toHaveLength(3);
  const search = host.querySelector<HTMLInputElement>('input[type="search"]')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")!.set!.call(search, "luis");
    search.dispatchEvent(new Event("input", { bubbles: true }));
  });
  expect(host.querySelectorAll("[data-portrait-row]")).toHaveLength(1);
  const escape = () => act(async () => { search.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true, cancelable: true })); });
  await escape();
  expect(close).not.toHaveBeenCalled();
  expect(host.querySelectorAll("[data-portrait-row]")).toHaveLength(3);
  await escape();
  expect(close).toHaveBeenCalledWith("person:p-1");
});
