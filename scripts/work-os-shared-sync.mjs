#!/usr/bin/env node
/**
 * Keeps `packages/work-os-shared` identical between Work OS (the owner) and
 * Agent OS (a read-only consumer).
 *
 *   # In an Agent OS checkout: copy the package from a Work OS commit.
 *   node scripts/work-os-shared-sync.mjs pull --from ../work-os [--ref origin/main]
 *
 *   # In Agent OS CI: fail when the package no longer matches what was pulled.
 *   node scripts/work-os-shared-sync.mjs check
 *
 * `pull` reads the exact tree at the Work OS commit (never the working copy),
 * replaces the local package with it, and records the commit plus a SHA-256 of
 * every file in `sync-manifest.json`. `check` needs no access to Work OS: it
 * only proves that nobody edited the package locally since the last pull.
 * Changes belong in Work OS first, then arrive here through `pull`.
 */
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const PACKAGE_DIR = "packages/work-os-shared";
export const MANIFEST_NAME = "sync-manifest.json";
export const SOURCE_REPOSITORY = "WrazyAI/work-os";

export function sha256(buffer) {
  return createHash("sha256").update(buffer).digest("hex");
}

/** Relative POSIX paths of every file under `dir`, excluding the manifest. */
export function listPackageFiles(dir) {
  const out = [];
  const walk = (current) => {
    for (const entry of readdirSync(current)) {
      const full = path.join(current, entry);
      if (statSync(full).isDirectory()) walk(full);
      else out.push(path.relative(dir, full).split(path.sep).join("/"));
    }
  };
  walk(dir);
  return out.filter((file) => file !== MANIFEST_NAME).sort();
}

export function hashPackage(dir) {
  return Object.fromEntries(listPackageFiles(dir).map((file) => [file, sha256(readFileSync(path.join(dir, file)))]));
}

/** Compares a manifest's recorded hashes with the files on disk. */
export function comparePackage(expected, actual) {
  const changed = [];
  const missing = [];
  const added = [];
  for (const [file, hash] of Object.entries(expected)) {
    if (!(file in actual)) missing.push(file);
    else if (actual[file] !== hash) changed.push(file);
  }
  for (const file of Object.keys(actual)) if (!(file in expected)) added.push(file);
  return { changed: changed.sort(), missing: missing.sort(), added: added.sort() };
}

function git(cwd, args, encoding = "utf8") {
  return execFileSync("git", ["-C", cwd, ...args], { encoding, maxBuffer: 64 * 1024 * 1024 });
}

export function pull({ root, from, ref = "origin/main" }) {
  const commit = git(from, ["rev-parse", "--verify", `${ref}^{commit}`]).trim();
  const sourceFiles = git(from, ["ls-tree", "-r", "--name-only", commit, "--", PACKAGE_DIR])
    .split("\n")
    .filter(Boolean)
    .map((file) => file.slice(PACKAGE_DIR.length + 1))
    .filter((file) => file !== MANIFEST_NAME);
  if (!sourceFiles.length) throw new Error(`${PACKAGE_DIR} is empty at ${commit} in ${from}.`);

  const target = path.join(root, PACKAGE_DIR);
  // The package is wholly owned by Work OS: anything not in the source tree
  // is stale and goes. Nothing outside the package directory is touched.
  rmSync(target, { recursive: true, force: true });
  const files = {};
  for (const file of sourceFiles) {
    const content = git(from, ["show", `${commit}:${PACKAGE_DIR}/${file}`], "buffer");
    const destination = path.join(target, file);
    mkdirSync(path.dirname(destination), { recursive: true });
    writeFileSync(destination, content);
    files[file] = sha256(content);
  }
  const manifest = { source: SOURCE_REPOSITORY, commit, files };
  writeFileSync(path.join(target, MANIFEST_NAME), `${JSON.stringify(manifest, null, 2)}\n`);
  return manifest;
}

export function check({ root }) {
  const target = path.join(root, PACKAGE_DIR);
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(path.join(target, MANIFEST_NAME), "utf8"));
  } catch {
    return {
      ok: false, reason: `${PACKAGE_DIR}/${MANIFEST_NAME} is missing or unreadable; run "pull" first.`,
      commit: null, changed: [], missing: [], added: [],
    };
  }
  const diff = comparePackage(manifest.files ?? {}, hashPackage(target));
  const ok = !diff.changed.length && !diff.missing.length && !diff.added.length;
  return { ok, reason: null, commit: String(manifest.commit ?? ""), ...diff };
}

function parseArgs(argv) {
  const [command, ...rest] = argv;
  const options = { command };
  for (let i = 0; i < rest.length; i += 1) {
    const arg = rest[i];
    if (arg === "--from") options.from = rest[++i];
    else if (arg === "--ref") options.ref = rest[++i];
    else if (arg === "--root") options.root = rest[++i];
    else throw new Error(`Unknown argument "${arg}".`);
  }
  return options;
}

function main() {
  const options = parseArgs(process.argv.slice(2));
  const root = path.resolve(options.root ?? process.cwd());
  if (options.command === "pull") {
    if (!options.from) throw new Error('"pull" needs --from <path to a Work OS checkout>.');
    const manifest = pull({ root, from: path.resolve(options.from), ref: options.ref });
    console.log(`Pulled ${Object.keys(manifest.files).length} files of ${PACKAGE_DIR} from ${SOURCE_REPOSITORY}@${manifest.commit.slice(0, 12)}.`);
    return;
  }
  if (options.command === "check") {
    const result = check({ root });
    if (result.ok) {
      console.log(`${PACKAGE_DIR} matches ${SOURCE_REPOSITORY}@${String(result.commit).slice(0, 12)}.`);
      return;
    }
    if (result.reason) console.error(result.reason);
    for (const [label, files] of [["changed", result.changed], ["missing", result.missing], ["added", result.added]]) {
      for (const file of files) console.error(`  ${label}: ${PACKAGE_DIR}/${file}`);
    }
    if (!result.reason) {
      console.error(`${PACKAGE_DIR} was edited locally. Make the change in ${SOURCE_REPOSITORY}, then run "pull".`);
    }
    process.exitCode = 1;
    return;
  }
  throw new Error('Usage: work-os-shared-sync.mjs pull --from <work-os checkout> [--ref <ref>] | check');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main();
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
