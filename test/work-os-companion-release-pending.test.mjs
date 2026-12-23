import assert from "node:assert/strict";
import { test } from "node:test";
import { existsSync, mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { tmpdir } from "node:os";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

import * as gate from "../scripts/work-os-companion-release-gate.mjs";
import { assembleChangelog } from "../scripts/work-os-companion-release-prepare.mjs";

const COMPANION = "desktop/work-os-companion";
const QUEUE = `${COMPANION}/release-queue.json`;
const CHANGELOG = `${COMPANION}/CHANGELOG.md`;
const PENDING = `${COMPANION}/release-pending`;
const scriptPath = (name) => fileURLToPath(new URL(`../scripts/${name}`, import.meta.url));
const repoFile = (path) => readFileSync(new URL(`../${path}`, import.meta.url), "utf8");

const record = (id, type = "feature", more = {}) => ({ id, type, summary: `Employee outcome ${id}`, verification: `node --test test/${id}.test.mjs passed`, ...more });
const pendingFile = (id, type, more) => ({ ...record(id, type, more), notes: [`You can now use ${id}.`] });
const json = (value) => `${JSON.stringify(value, null, 2)}\n`;
const queueOf = (...ids) => ({ schemaVersion: 1, updates: ids.map((id) => record(id)), emergency: null, operatorOverride: null });

/** A real git repository published at 0.5.19 with two consumed outcomes. Only
 * the GitHub API is replaced; the gate, the prepare command and git are real. */
function repository(t) {
  const root = mkdtempSync(join(tmpdir(), "companion-release-pending-"));
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const tryGit = (...args) => spawnSync("git", args, { cwd: root, encoding: "utf8" });
  const git = (...args) => {
    const result = tryGit(...args);
    assert.equal(result.status, 0, result.stderr || result.stdout);
    return result.stdout.trim();
  };
  const write = (path, content) => {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), typeof content === "string" ? content : json(content));
  };
  const read = (path) => readFileSync(join(root, path), "utf8");
  const commit = (message = "work") => { git("add", "-A"); git("commit", "-m", message); };
  const setVersion = (version) => {
    write(`${COMPANION}/package.json`, { version });
    write(`${COMPANION}/src-tauri/tauri.conf.json`, { version });
    write(`${COMPANION}/src-tauri/Cargo.toml`, `[package]\nname = "fixture"\nversion = "${version}"\n`);
  };
  const addPending = (id, type, more) => write(`${PENDING}/${id}.json`, pendingFile(id, type, more));
  const pendingIds = () => readdirSync(join(root, PENDING)).filter((name) => name.endsWith(".json")).map((name) => name.slice(0, -5));

  git("init", "--initial-branch=main");
  git("config", "user.name", "Release pending test");
  git("config", "user.email", "release-test@example.invalid");
  const bin = join(root, ".git", "bin");
  const provider = join(root, ".git", "provider.json");
  mkdirSync(bin);
  writeFileSync(join(bin, "gh"), `#!${process.execPath}
import fs from 'node:fs';
const data = JSON.parse(fs.readFileSync(process.env.TEST_PROVIDER, 'utf8'));
const path = process.argv[3];
if (path.includes('/releases?')) console.log(JSON.stringify([data.releases]));
else if (path.includes('/contents/')) console.log(JSON.stringify({ encoding: 'base64', content: Buffer.from(data.snapshot).toString('base64') }));
else process.exit(5);
`, { mode: 0o755 });
  const publish = (version) => writeFileSync(provider, JSON.stringify({
    releases: [{ tag_name: `work-os-companion-nightly-v${version}`, draft: false, published_at: "2026-12-01T00:00:00Z" }],
    snapshot: read(QUEUE),
  }));

  write(QUEUE, queueOf("shipped-one", "shipped-two"));
  write(CHANGELOG, "# Changes\n\nGuidance.\n\n## Unreleased\n\n## 0.5.19 — 2026-12-01\n\n- Shipped one.\n- Shipped two.\n");
  write(`${PENDING}/README.md`, "How to add an update.\n");
  setVersion("0.5.19");
  commit("published 0.5.19");
  publish("0.5.19");
  git("remote", "add", "origin", root);

  const run = (script, args, env = {}) => {
    const output = join(root, ".git", "outputs");
    writeFileSync(output, "");
    const result = spawnSync(process.execPath, [scriptPath(script), ...args], { cwd: root, encoding: "utf8", env: {
      ...process.env, PATH: `${bin}:${process.env.PATH}`, TEST_PROVIDER: provider, GITHUB_REPOSITORY: "WrazyAI/work-os",
      GITHUB_OUTPUT: output, GITHUB_STEP_SUMMARY: "", GITHUB_EVENT_NAME: "push", GITHUB_REF: "refs/heads/main", GITHUB_RUN_ATTEMPT: "1",
      DISPATCH_VERSION: "", DISPATCH_INCLUDE_MACOS: "", ...env,
    } });
    return { ...result, output: readFileSync(output, "utf8") };
  };
  const runGate = (mode, env) => run("work-os-companion-release-gate.mjs", [mode], env);
  const status = () => {
    const result = runGate("status");
    assert.equal(result.status, 0, result.stderr);
    return JSON.parse(result.stdout);
  };
  const prepare = (...args) => run("work-os-companion-release-prepare.mjs", args.length ? args : ["--date", "2026-12-23"]);
  return { root, git, tryGit, write, read, commit, setVersion, addPending, pendingIds, publish, runGate, status, prepare };
}

const addFive = (fixture) => { for (const id of ["a-one", "b-two", "c-three", "d-four", "e-five"]) fixture.addPending(id); };

test("pending files count beside records already waiting in the queue", (t) => {
  const fixture = repository(t);
  assert.equal(fixture.status().pendingCount, 0);
  fixture.write(QUEUE, queueOf("shipped-one", "shipped-two", "queued-old-way"));
  fixture.commit();
  assert.equal(fixture.status().pendingCount, 1);
  fixture.addPending("new-way", "fix", { macosSpecific: true });
  fixture.commit();
  const status = fixture.status();
  assert.equal(status.pendingCount, 2);
  assert.deepEqual(status.pending.map((entry) => entry.id), ["queued-old-way", "new-way"]);
  assert.deepEqual(status.unassembled, ["new-way"]);
  assert.equal(status.includeMacos, true);
  assert.equal(status.eligible, false);
});

test("two branches add updates in parallel and merge without a conflict", (t) => {
  const fixture = repository(t);
  fixture.git("checkout", "-b", "agent-a");
  fixture.addPending("a-one");
  fixture.commit("agent a");
  fixture.git("checkout", "-b", "agent-b", "main");
  fixture.addPending("b-two");
  fixture.commit("agent b");
  fixture.git("checkout", "main");
  for (const branch of ["agent-a", "agent-b"]) {
    const merge = fixture.tryGit("merge", "--no-ff", "--no-edit", branch);
    assert.equal(merge.status, 0, merge.stdout);
  }
  assert.equal(fixture.status().pendingCount, 2);
});

test("an update that lands while a version is prepared merges cleanly and waits for the next one", (t) => {
  const fixture = repository(t);
  addFive(fixture);
  fixture.commit();
  fixture.git("checkout", "-b", "late", "main");
  fixture.addPending("late-arrival", "fix", { macosSpecific: true });
  fixture.commit();
  fixture.git("checkout", "-b", "release", "main");
  fixture.setVersion("0.5.20");
  assert.equal(fixture.prepare().status, 0);
  fixture.commit("prepare 0.5.20");
  fixture.git("checkout", "main");
  for (const branch of ["late", "release"]) {
    const merge = fixture.tryGit("merge", "--no-ff", "--no-edit", branch);
    assert.equal(merge.status, 0, merge.stdout);
  }
  const check = fixture.runGate("check");
  assert.equal(check.status, 0, check.stderr);
  assert.match(check.output, /eligible=true\n/);
  assert.match(check.output, /include_macos=false\n/, "an update outside the version cannot change its platforms");
  assert.deepEqual(JSON.parse(check.stdout).unassembled, ["late-arrival"]);
  fixture.publish("0.5.20");
  const after = fixture.status();
  assert.deepEqual(after.pending.map((entry) => entry.id), ["late-arrival"]);
  assert.equal(after.includeMacos, true);
});

test("prepare assembles the dated section and the queue, and the gate accepts the result", (t) => {
  const fixture = repository(t);
  const oldQueue = JSON.parse(fixture.read(QUEUE)).updates;
  const oldHistory = fixture.read(CHANGELOG).slice(fixture.read(CHANGELOG).indexOf("## 0.5.19"));
  // An update recorded the old way, with its note under Unreleased, still ships.
  fixture.write(QUEUE, { ...queueOf("shipped-one", "shipped-two"), updates: [...oldQueue, record("queued-old-way")] });
  fixture.write(CHANGELOG, fixture.read(CHANGELOG).replace("## Unreleased\n", "## Unreleased\n\n- Old way note.\n"));
  fixture.commit();
  for (const id of ["a-one", "b-two", "c-three", "d-four"]) fixture.addPending(id);
  fixture.commit();
  assert.equal(fixture.status().pendingCount, 5);
  fixture.setVersion("0.5.20");
  const prepared = fixture.prepare();
  assert.equal(prepared.status, 0, prepared.stderr);
  const changelog = fixture.read(CHANGELOG);
  assert.ok(changelog.includes("## Unreleased\n\n## 0.5.20 — 2026-12-23\n\n- Old way note.\n- You can now use a-one.\n- You can now use b-two.\n- You can now use c-three.\n- You can now use d-four.\n\n## 0.5.19 — 2026-12-01\n"));
  assert.ok(changelog.endsWith(oldHistory), "published history stays byte for byte");
  assert.deepEqual(JSON.parse(fixture.read(QUEUE)).updates, [...oldQueue, record("queued-old-way"), record("a-one"), record("b-two"), record("c-three"), record("d-four")]);
  assert.deepEqual(fixture.pendingIds(), []);
  assert.ok(existsSync(join(fixture.root, PENDING, "README.md")));
  fixture.commit("prepare 0.5.20");
  assert.equal(fixture.status().pendingCount, 5, "assembling neither adds nor loses an update");
  for (const mode of ["check", "verify"]) {
    const result = fixture.runGate(mode);
    assert.equal(result.status, 0, result.stderr);
  }
  assert.match(fixture.runGate("check").output, /eligible=true\n/);
  fixture.publish("0.5.20");
  assert.equal(fixture.status().pendingCount, 0);
});

test("preparing an unpublished version again folds later updates into the same section", (t) => {
  const fixture = repository(t);
  addFive(fixture);
  fixture.commit();
  fixture.setVersion("0.5.20");
  assert.equal(fixture.prepare().status, 0);
  fixture.commit();
  fixture.addPending("f-six");
  fixture.commit();
  const again = fixture.prepare("--date", "2026-12-24");
  assert.equal(again.status, 0, again.stderr);
  const changelog = fixture.read(CHANGELOG);
  assert.equal(changelog.match(/^## 0\.5\.20/gm).length, 1);
  assert.match(changelog, /^## 0\.5\.20 — 2026-12-24$/m);
  assert.match(changelog, /- You can now use e-five\.\n- You can now use f-six\.\n\n## 0\.5\.19/);
  fixture.commit();
  assert.equal(fixture.status().pendingCount, 6);
  assert.equal(fixture.prepare("--date", "2026-12-24").status, 0);
  assert.equal(fixture.git("status", "--porcelain"), "", "nothing new to assemble changes nothing");
});

test("prepare refuses and writes nothing before the version bump, below five, or on a skipped patch", (t) => {
  const fixture = repository(t);
  addFive(fixture);
  fixture.commit();
  const snapshot = () => [fixture.read(CHANGELOG), fixture.read(QUEUE), fixture.pendingIds().join()].join("\0");
  const before = snapshot();
  const refuse = (pattern) => {
    const result = fixture.prepare();
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, pattern);
    assert.equal(snapshot(), before);
  };
  refuse(/already published/i);
  fixture.setVersion("0.5.21");
  refuse(/next patch/i);
  fixture.setVersion("0.5.20");
  const badDate = fixture.prepare("--date", "2026-02-31");
  assert.notEqual(badDate.status, 0);
  assert.match(badDate.stderr, /date/i);
  assert.equal(snapshot(), before);

  const few = repository(t);
  few.addPending("a-one");
  few.commit();
  few.setVersion("0.5.20");
  const result = few.prepare();
  assert.notEqual(result.status, 0);
  assert.match(result.stderr, /fewer than five/i);
  assert.deepEqual(few.pendingIds(), ["a-one"]);
});

test("operator override and emergency records may name an update that is still a file", (t) => {
  for (const exception of [
    { operatorOverride: { version: "0.5.20", updateId: "a-one", approvedBy: "operator", reason: "Operator asked for an early Nightly.", approvedAt: "2026-12-23" } },
    { emergency: { version: "0.5.20", updateId: "a-one", brokenBehavior: "The app does not open.", restoredBehavior: "The app opens again." } },
  ]) {
    const fixture = repository(t);
    fixture.addPending("a-one", "fix");
    fixture.write(QUEUE, { ...queueOf("shipped-one", "shipped-two"), ...exception });
    fixture.setVersion("0.5.20");
    assert.equal(fixture.status().eligible, false, "nothing is assembled into the version yet");
    const prepared = fixture.prepare();
    assert.equal(prepared.status, 0, prepared.stderr);
    fixture.commit();
    const check = fixture.runGate("check");
    assert.equal(check.status, 0, check.stderr);
    assert.match(check.output, /eligible=true\n/);
  }
});

test("a version bump without assembling stops the release with the command to run", (t) => {
  const fixture = repository(t);
  addFive(fixture);
  fixture.setVersion("0.5.20");
  fixture.write(CHANGELOG, fixture.read(CHANGELOG).replace("## Unreleased\n", "## Unreleased\n\n## 0.5.20 — 2026-12-23\n\n- Written by hand.\n"));
  fixture.commit();
  assert.equal(fixture.status().eligible, false);
  for (const mode of ["check", "verify"]) {
    const result = fixture.runGate(mode);
    assert.notEqual(result.status, 0);
    assert.match(result.stderr, /companion:release:prepare/);
    assert.equal(result.output, "");
  }
});

test("a pending record is immutable once it is in history, but its note can be corrected", (t) => {
  for (const [label, change] of [
    ["removed", (fixture) => rmSync(join(fixture.root, PENDING, "a-one.json"))],
    ["renamed", (fixture) => { rmSync(join(fixture.root, PENDING, "a-one.json")); fixture.addPending("renamed"); }],
    ["reworded", (fixture) => fixture.addPending("a-one", "feature", { summary: "Another outcome" })],
    ["re-evidenced", (fixture) => fixture.addPending("a-one", "feature", { verification: "Other evidence" })],
    ["re-flagged", (fixture) => fixture.addPending("a-one", "feature", { macosSpecific: true })],
  ]) {
    const fixture = repository(t);
    fixture.addPending("a-one");
    fixture.commit();
    change(fixture);
    for (const committed of [false, true]) {
      if (committed) fixture.commit();
      const result = fixture.runGate("status");
      assert.notEqual(result.status, 0, `${label}, committed=${committed}`);
      assert.match(result.stderr, /append-only|immutable/i);
    }
  }
  const fixture = repository(t);
  fixture.addPending("a-one");
  fixture.commit();
  fixture.write(`${PENDING}/a-one.json`, { ...pendingFile("a-one"), notes: ["A clearer note.", "And a second one."] });
  fixture.commit();
  assert.equal(fixture.status().pendingCount, 1);
});

test("an assembled record can neither return to a file nor count twice", (t) => {
  const fixture = repository(t);
  addFive(fixture);
  fixture.commit();
  const before = fixture.read(QUEUE);
  fixture.setVersion("0.5.20");
  assert.equal(fixture.prepare().status, 0);
  fixture.commit();
  fixture.addPending("a-one");
  const twice = fixture.runGate("status");
  assert.notEqual(twice.status, 0);
  assert.match(twice.stderr, /duplicate/i);
  fixture.commit("a merge kept the assembled file");
  assert.notEqual(fixture.runGate("status").status, 0);
  rmSync(join(fixture.root, PENDING, "a-one.json"));
  fixture.commit("remove it again");
  assert.equal(fixture.status().pendingCount, 5, "removing the leftover file is enough to recover");
  fixture.write(QUEUE, before);
  addFive(fixture);
  const returned = fixture.runGate("status");
  assert.notEqual(returned.status, 0);
  assert.match(returned.stderr, /append-only/i);
});

test("malformed or misplaced pending files fail closed instead of being ignored", (t) => {
  const valid = pendingFile("a-one");
  for (const [name, content] of [
    ["a-one.json", "{ not json"],
    ["a-one.json", []],
    ["other-name.json", valid],
    ["a-one.json", { ...valid, notes: [] }],
    ["a-one.json", { ...valid, notes: "One note" }],
    ["a-one.json", { ...valid, notes: ["- Already a bullet"] }],
    ["a-one.json", { ...valid, notes: ["Two\nlines"] }],
    ["a-one.json", { ...valid, notes: ["x".repeat(161)] }],
    ["a-one.json", { ...valid, macOSSpecific: true }],
    ["a-one.json", { ...valid, macosSpecific: "yes" }],
    ["a-one.json", { ...valid, type: "chore" }],
    ["a-one.json", { ...valid, verification: "" }],
    ["a-one.md", "- A note in the wrong format\n"],
  ]) {
    assert.throws(() => gate.parsePendingFile(name, typeof content === "string" ? content : json(content)), /pending update/i, `${name}: ${JSON.stringify(content).slice(0, 80)}`);
  }
  for (const [name, content] of [["a-one.md", "- A note in the wrong format\n"], ["nested/a-one.json", valid], ["a-one.json", "{ not json"]]) {
    const fixture = repository(t);
    fixture.write(`${PENDING}/${name}`, content);
    const result = fixture.runGate("status");
    assert.notEqual(result.status, 0, name);
    assert.match(result.stderr, /pending update/i);
  }
});

test("a file broken in one commit and repaired in the next does not block later releases", (t) => {
  const fixture = repository(t);
  fixture.addPending("a-one");
  fixture.write(`${PENDING}/b-two.json`, "{ not json");
  fixture.commit();
  fixture.addPending("b-two");
  fixture.commit();
  assert.equal(fixture.status().pendingCount, 2);
  fixture.addPending("a-one", "feature", { summary: "Changed under cover of the broken commit" });
  assert.match(fixture.runGate("status").stderr, /append-only|immutable/i);
});

test("the changelog assembler needs one Unreleased heading and at least one note", () => {
  const options = { version: "0.5.20", date: "2026-12-23", notes: ["A note."] };
  assert.throws(() => assembleChangelog("# Changes\n", options), /Unreleased/);
  assert.throws(() => assembleChangelog("## Unreleased\n\n## Unreleased\n", options), /Unreleased/);
  assert.throws(() => assembleChangelog("## Unreleased\n", { ...options, notes: [] }), /note/i);
  assert.throws(() => assembleChangelog("## Unreleased\n\n## 0.5.21 — 2026-12-24\n\n- Later.\n\n## 0.5.20 — 2026-12-23\n\n- Older.\n", options), /newest/i);
  assert.equal(assembleChangelog("## Unreleased\n", options), "## Unreleased\n\n## 0.5.20 — 2026-12-23\n\n- A note.\n");
  assert.equal(
    assembleChangelog("## Unreleased\r\n\r\n- A note.\r\n\r\n## 0.5.19 — 2026-12-01\r\n\r\n- Old.\r\n", options),
    "## Unreleased\r\n\r\n## 0.5.20 — 2026-12-23\r\n\r\n- A note.\r\n\r\n## 0.5.19 — 2026-12-01\r\n\r\n- Old.\r\n",
    "a note already under Unreleased is not repeated, and Windows line endings survive",
  );
});

test("the checked-in queue and pending files are valid together", () => {
  const files = gate.readPendingFiles(fileURLToPath(new URL(`../${PENDING}`, import.meta.url)));
  const text = repoFile(QUEUE);
  gate.validateQueue(gate.withPending(JSON.parse(text), files));
  assert.equal(json(JSON.parse(text)), text, "assembling appends without reformatting existing records");
});
