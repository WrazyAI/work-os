import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { test } from "node:test";
import { check, comparePackage, MANIFEST_NAME, PACKAGE_DIR, pull } from "../scripts/work-os-shared-sync.mjs";

function git(cwd: string, ...args: string[]) {
  execFileSync("git", ["-C", cwd, ...args], { stdio: "pipe" });
}

function write(root: string, file: string, content: string) {
  const full = path.join(root, file);
  mkdirSync(path.dirname(full), { recursive: true });
  writeFileSync(full, content);
}

/** A throwaway "Work OS" repository with one committed package version. */
function sourceRepo() {
  const dir = mkdtempSync(path.join(tmpdir(), "work-os-shared-src-"));
  git(dir, "init", "-q");
  git(dir, "config", "user.email", "test@example.invalid");
  git(dir, "config", "user.name", "Test");
  write(dir, `${PACKAGE_DIR}/package.json`, '{"name":"@wrazy/work-os-shared"}\n');
  write(dir, `${PACKAGE_DIR}/src/a.ts`, "export const a = 1;\n");
  write(dir, "src/outside.ts", "not part of the package\n");
  git(dir, "add", "-A");
  git(dir, "commit", "-q", "-m", "v1");
  return dir;
}

test("pull copies the committed package, drops stale files, and records hashes", () => {
  const from = sourceRepo();
  const root = mkdtempSync(path.join(tmpdir(), "work-os-shared-dst-"));
  try {
    write(root, `${PACKAGE_DIR}/src/stale.ts`, "old\n");
    write(root, "src/keep.ts", "consumer file\n");
    // An uncommitted edit in the source checkout must not leak into the pull.
    write(from, `${PACKAGE_DIR}/src/a.ts`, "export const a = 2;\n");

    const manifest = pull({ root, from, ref: "HEAD" });

    assert.deepEqual(Object.keys(manifest.files).sort(), ["package.json", "src/a.ts"]);
    assert.equal(readFileSync(path.join(root, PACKAGE_DIR, "src/a.ts"), "utf8"), "export const a = 1;\n");
    assert.equal(existsSync(path.join(root, PACKAGE_DIR, "src/stale.ts")), false);
    assert.equal(existsSync(path.join(root, "src/keep.ts")), true, "files outside the package are untouched");
    assert.equal(existsSync(path.join(root, "src/outside.ts")), false, "only the package directory is copied");
    assert.match(manifest.commit, /^[0-9a-f]{40}$/);
    assert.equal(check({ root }).ok, true);
  } finally {
    rmSync(from, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test("check reports a local edit, a deletion, and an added file", () => {
  const from = sourceRepo();
  const root = mkdtempSync(path.join(tmpdir(), "work-os-shared-dst-"));
  try {
    pull({ root, from, ref: "HEAD" });
    write(root, `${PACKAGE_DIR}/src/a.ts`, "export const a = 3;\n");
    rmSync(path.join(root, PACKAGE_DIR, "package.json"));
    write(root, `${PACKAGE_DIR}/src/new.ts`, "export {};\n");

    const result = check({ root });
    assert.equal(result.ok, false);
    assert.deepEqual(result.changed, ["src/a.ts"]);
    assert.deepEqual(result.missing, ["package.json"]);
    assert.deepEqual(result.added, ["src/new.ts"]);
  } finally {
    rmSync(from, { recursive: true, force: true });
    rmSync(root, { recursive: true, force: true });
  }
});

test("check fails closed without a manifest", () => {
  const root = mkdtempSync(path.join(tmpdir(), "work-os-shared-dst-"));
  try {
    write(root, `${PACKAGE_DIR}/src/a.ts`, "x\n");
    const result = check({ root });
    assert.equal(result.ok, false);
    assert.match(result.reason ?? "", new RegExp(MANIFEST_NAME));
  } finally {
    rmSync(root, { recursive: true, force: true });
  }
});

test("comparePackage is order-independent", () => {
  assert.deepEqual(comparePackage({ b: "2", a: "1" }, { a: "1", b: "2" }), { changed: [], missing: [], added: [] });
});
