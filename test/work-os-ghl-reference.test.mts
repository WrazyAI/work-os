import assert from "node:assert/strict";
import test from "node:test";
import {
  createGhlReferenceSource,
  normalizeGhlContact,
  normalizeGhlLocation,
  normalizeGhlPipelines,
  referenceFingerprint,
} from "../src/lib/work-os-ghl-reference";
import type { GhlClient } from "../src/lib/work-os-ghl-client";

test("location reference keeps timezone and name", () => {
  const item = normalizeGhlLocation({ id: "loc-1", location: { id: "loc-1", name: "Wrazy", timezone: "America/New_York" } });
  assert.equal(item?.kind, "location");
  assert.equal(item?.externalId, "loc-1");
  assert.equal(item?.data.timezone, "America/New_York");
  assert.equal(item?.data.name, "Wrazy");
});

test("contact reference keeps core fields and excludes sensitive values", () => {
  const item = normalizeGhlContact({
    id: "c-1",
    name: "Ada Okafor",
    firstName: "Ada",
    email: "ada@example.com",
    phone: "+15551234567",
    assignedTo: "u-1",
    tags: ["lead", "vip"],
    lastActivity: "2026-12-13T10:00:00.000Z",
    ssn: "123-45-6789",
    customFields: [{ id: "f-1", value: "secret" }],
  });
  assert.equal(item?.kind, "contact");
  assert.equal(item?.data.displayName, "Ada Okafor");
  assert.equal(item?.data.assignedTo, "u-1");
  assert.deepEqual(item?.data.tags, ["lead", "vip"]);
  assert.equal("ssn" in (item?.data ?? {}), false);
  assert.equal("customFields" in (item?.data ?? {}), false);
});

test("contact reference falls back to email or id when name is blank", () => {
  const item = normalizeGhlContact({ id: "c-2", firstName: "", lastName: "", email: "nobody@example.com" });
  assert.equal(item?.data.displayName, "nobody@example.com");
});

test("pipeline reference keeps stage ids, names, positions, win probabilities", () => {
  const items = normalizeGhlPipelines({
    pipelines: [{
      id: "p-1",
      name: "Google Ads Checkup",
      stages: [
        { id: "s-1", name: "Red Light", position: 1, stageWinProbability: 10 },
        { id: "s-2", name: "Green Light", position: 2, stageWinProbability: 80 },
      ],
    }],
  });
  assert.equal(items.length, 1);
  assert.equal(items[0]!.kind, "pipeline");
  assert.equal(items[0]!.data.name, "Google Ads Checkup");
  assert.equal((items[0]!.data.stages as Array<{ id: string }>)[1]!.id, "s-2");
});

test("fingerprint is stable for equal data and changes with data", () => {
  assert.equal(referenceFingerprint({ b: 1, a: 2 }), referenceFingerprint({ a: 2, b: 1 }));
  assert.notEqual(referenceFingerprint({ a: 1 }), referenceFingerprint({ a: 2 }));
});

test("reference source reads location, pipelines, and paged contacts", async () => {
  const calls: Parameters<GhlClient["read"]>[0][] = [];
  const client: GhlClient = {
    async read(input) {
      calls.push(input);
      if (input.path === "/locations/location-1") return { location: { id: "location-1", name: "Wrazy", timezone: "America/New_York" } };
      if (input.path === "/opportunities/pipelines") return { pipelines: [] };
      return { contacts: [{ id: `c-${input.body?.page}` }], total: 101 };
    },
  };
  const source = createGhlReferenceSource({ organizationId: "o", connectionId: "conn", locationId: "location-1" }, client);
  await source.location();
  await source.pipelines();
  const page = await source.contacts({ page: 2, limit: 100 });
  assert.equal(page.items.length, 1);
  assert.equal(page.total, 101);
  assert.equal(calls[0]!.path, "/locations/location-1");
  assert.equal(calls[1]!.path, "/opportunities/pipelines");
  assert.equal(calls[1]!.query?.locationId, "location-1");
  assert.equal(calls[2]!.method, "POST");
  assert.equal(calls[2]!.path, "/contacts/search");
  assert.equal(calls[2]!.body?.page, 2);
  assert.equal(calls[2]!.body?.pageLimit, 100);
});
