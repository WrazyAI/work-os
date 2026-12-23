import test from "node:test";
import assert from "node:assert/strict";
import { formatFileSize, formatReleaseDate, parseReleaseNotes } from "../src/modules/work-os/marketing/release-info.ts";
import { createCatalogReader, readReleaseCatalog } from "../src/lib/work-os-release-catalog.ts";

const WINDOWS = "Work-OS-Companion-Setup-UNSIGNED.exe";
const MACOS = "Work-OS-Companion-macOS-Universal-UNSIGNED.dmg";
const NIGHTLY_WINDOWS = "Work-OS-Companion-Nightly-Setup-UNSIGNED.exe";

const release = (tag: string, assets: string[], body: string, extra = {}) => ({
  draft: false,
  prerelease: true,
  tag_name: tag,
  body,
  published_at: "2026-12-19T10:00:00Z",
  assets: assets.map((name, index) => ({ name, url: `https://api.github.com/secret/${index}`, size: 14_211_094, content_type: "x" })),
  ...extra,
});
const notes = (version: string, ...lines: string[]) => `## Unsigned build\n\nBoilerplate.\n\n## What's new in ${version}\n\n${lines.join("\n")}\n`;
const listing = [
  release("work-os-companion-internal-v9.9.99", [WINDOWS], notes("9.9.99", "- Not published"), { draft: true }),
  release("work-os-companion-nightly-v0.5.74", [NIGHTLY_WINDOWS], notes("0.5.74", "- Newest **Nightly** work")),
  release("work-os-companion-nightly-v0.5.72", [NIGHTLY_WINDOWS], notes("0.5.72", "- Nightly wording")),
  release("work-os-companion-internal-v0.5.72", [WINDOWS, MACOS], notes("0.5.72", "### 0.5.72", "", "- Two", "### 0.5.71", "- One")),
  release("work-os-companion-internal-v0.5.09", [WINDOWS, MACOS], notes("0.5.9", "- Earlier")),
  release("work-os-companion-internal-v0.4.01", [WINDOWS], "No notes here"),
];
const catalog = (items: unknown = listing) => readReleaseCatalog("token", (async () => Response.json(items)) as typeof fetch);

test("release notes keep the written list and drop build boilerplate and Markdown", () => {
  assert.deepEqual(
    parseReleaseNotes(notes("0.5.72", "### 0.5.72", "- A **bold** `code` [link](https://x.test)", "  continued", "", "### 0.5.71", "- <b>text</b>", "## Files", "- hidden"), "0.5.72"),
    [
      { version: "0.5.72", notes: ["A bold code link continued"] },
      { version: "0.5.71", notes: ["<b>text</b>"] },
    ],
  );
  assert.deepEqual(parseReleaseNotes("## Files\n- a", "1.0.0"), []);
  assert.deepEqual(parseReleaseNotes(null, "1.0.0"), []);
});

test("the pages describe the same file each download button serves", async () => {
  const { files } = await catalog();
  assert.equal(files.stable.windows?.version, "0.5.72");
  assert.equal(files.stable.macos?.version, "0.5.72");
  assert.equal(files.nightly.windows?.version, "0.5.74");
  assert.deepEqual([files.nightly.macos?.version, files.nightly.macos?.channel], ["0.5.72", "stable"], "no newer Mac Nightly exists, and the page must be able to say so");
});

test("the log lists published versions once, newest first, without drafts or private fields", async () => {
  const result = await catalog();
  assert.deepEqual(result.entries.map((entry) => [entry.version, entry.channel]), [["0.5.74", "nightly"], ["0.5.72", "stable"], ["0.5.09", "stable"]]);
  assert.deepEqual(result.entries[0].platforms, ["windows"]);
  assert.equal(result.entries[1].sections.length, 2);
  assert.doesNotMatch(JSON.stringify(result), /api\.github\.com|token|Not published/);
});

test("a promoted version stays Stable when only its Nightly carries the notes", async () => {
  const stable = release("work-os-companion-internal-v0.5.72", [WINDOWS, MACOS], "", { published_at: "2026-12-21T10:00:00Z" });
  const nightly = release("work-os-companion-nightly-v0.5.72", [NIGHTLY_WINDOWS], notes("0.5.72", "- Nightly wording"));
  for (const order of [[stable, nightly], [nightly, stable]]) {
    const { entries } = await catalog(order);
    assert.deepEqual(entries, [{
      version: "0.5.72",
      channel: "stable",
      publishedAt: "2026-12-21T10:00:00Z",
      platforms: ["windows", "macos"],
      sections: [{ version: "0.5.72", notes: ["Nightly wording"] }],
    }]);
  }
});

test("a missing build is null rather than invented, and an unreachable catalogue throws for the cache to skip", async () => {
  const { files, entries } = await catalog([]);
  assert.equal(files.stable.windows, null);
  assert.equal(entries.length, 0);
  await assert.rejects(readReleaseCatalog("token", (async () => new Response("", { status: 500 })) as typeof fetch));
  await assert.rejects(readReleaseCatalog("", (async () => Response.json([])) as typeof fetch));
});

test("dates and sizes read the same for every visitor", () => {
  assert.equal(formatReleaseDate("2026-12-19T23:59:00Z"), "19 December 2026");
  assert.equal(formatReleaseDate(null), null);
  assert.equal(formatFileSize(14_211_094), "14.2 MB");
  assert.equal(formatFileSize(0), null);
});

const emptyCatalog = (version: string) => ({
  files: { stable: { windows: { version, channel: "stable" as const, publishedAt: null, bytes: 1 }, macos: null }, nightly: { windows: null, macos: null } },
  entries: [],
});

test("a slow release lookup never holds the page up, and serves the next visitor", async () => {
  let finish: (catalog: ReturnType<typeof emptyCatalog>) => void = () => {};
  let calls = 0;
  const read = createCatalogReader(() => { calls += 1; return new Promise((resolve) => { finish = resolve; }); }, { waitMs: 20 });
  const started = Date.now();
  assert.deepEqual(await Promise.all([read(), read(), read()]), [null, null, null]);
  assert.ok(Date.now() - started < 1000, "the page moved on without the details");
  assert.equal(calls, 1, "visitors share one lookup");
  finish(emptyCatalog("0.5.72"));
  assert.equal((await read())?.files.stable.windows?.version, "0.5.72");
});

test("an outage keeps the last good details and is not retried on every visit", async (t) => {
  t.mock.method(console, "warn", () => {});
  let clock = 0;
  let calls = 0;
  let down = false;
  const read = createCatalogReader(async () => {
    calls += 1;
    if (down) throw new Error("unavailable");
    return emptyCatalog("0.5.72");
  }, { retryMs: 30_000, now: () => clock });
  assert.equal((await read())?.files.stable.windows?.version, "0.5.72");
  down = true;
  for (let visit = 0; visit < 5; visit += 1) assert.equal((await read())?.files.stable.windows?.version, "0.5.72");
  assert.equal(calls, 2, "one failed lookup, then quiet");
  clock = 30_000;
  down = false;
  await read();
  assert.equal(calls, 3, "asks again once the pause is over");
});
