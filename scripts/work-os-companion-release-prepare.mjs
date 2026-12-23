#!/usr/bin/env node
/**
 * Assembles every pending companion update into the version being prepared:
 * notes into the dated CHANGELOG.md section, records onto the end of
 * release-queue.json, and the pending files removed. Run it after bumping the
 * version metadata. It never bumps, commits, tags, builds, or publishes.
 */
import { readFileSync, rmSync, writeFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { parseArgs } from "node:util";
import { fileURLToPath } from "node:url";
import {
  CHANGELOG_PATH,
  PENDING_DIRECTORY,
  QUEUE_PATH,
  metadataVersion,
  readReleaseState,
  resolveRepository,
  withPending,
} from "./work-os-companion-release-gate.mjs";

function isCalendarDate(value) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** Moves the Unreleased notes and the pending notes into the version's dated
 * section, creating it or extending the one an earlier attempt left. Text
 * outside those two sections is sliced through unchanged. */
export function assembleChangelog(markdown, { version, date, notes }) {
  const crlf = markdown.includes("\r\n");
  const text = crlf ? markdown.replaceAll("\r\n", "\n") : markdown;
  const headings = [...text.matchAll(/^##? .*$/gm)];
  const unreleased = headings.filter((heading) => heading[0].trim() === "## Unreleased");
  if (unreleased.length !== 1) throw new Error("CHANGELOG.md needs exactly one ## Unreleased heading");
  const position = headings.indexOf(unreleased[0]);
  const bodyOf = (index) => text.slice(headings[index].index + headings[index][0].length, headings[index + 1]?.index).trim();

  const existing = headings.findIndex((heading) => heading[0].split(/\s+/)[1] === version);
  if (existing >= 0 && existing !== position + 1) throw new Error(`The ${version} section must be the newest one, directly below ## Unreleased`);
  const lines = [bodyOf(position), existing >= 0 ? bodyOf(existing) : ""].reverse().filter(Boolean).join("\n").split("\n").filter(Boolean);
  for (const note of notes) if (!lines.includes(`- ${note}`)) lines.push(`- ${note}`);
  if (!lines.some((line) => /^\s*[-*]\s+\S/.test(line))) throw new Error(`Version ${version} has no employee-facing notes`);

  const rest = text.slice(headings[(existing >= 0 ? existing : position) + 1]?.index ?? text.length);
  const assembled = `${text.slice(0, unreleased[0].index)}## Unreleased\n\n## ${version} — ${date}\n\n${lines.join("\n")}\n${rest && `\n${rest}`}`;
  return crlf ? assembled.replaceAll("\n", "\r\n") : assembled;
}

function main() {
  const { values } = parseArgs({ options: { date: { type: "string", default: new Date().toISOString().slice(0, 10) } } });
  if (!isCalendarDate(values.date)) throw new Error("The ship date must be a real date as YYYY-MM-DD");
  const version = metadataVersion();
  const { published, queue, files, result } = readReleaseState(resolveRepository(), version);
  if (version === published.version) {
    throw new Error(`Version ${version} is already published; bump the companion version files to the next patch first`);
  }
  if (!result.eligibleOnceAssembled) {
    throw new Error(`Version ${version} has fewer than five pending updates (${result.pending.length}) and no operator override or emergency record`);
  }
  // Work everything out before the first write, so a refusal changes nothing.
  const changelog = assembleChangelog(readFileSync(CHANGELOG_PATH, "utf8"), { version, date: values.date, notes: files.flatMap((file) => file.notes) });
  writeFileSync(CHANGELOG_PATH, changelog);
  if (files.length) writeFileSync(QUEUE_PATH, `${JSON.stringify(withPending(queue, files), null, 2)}\n`);
  for (const file of files) rmSync(join(PENDING_DIRECTORY, `${file.record.id}.json`));
  console.log(`Prepared ${version} (${values.date}): ${result.pending.length} updates, ${files.length} assembled from ${PENDING_DIRECTORY}/.`);
  console.log(`Review the wording and order in ${CHANGELOG_PATH}, then commit all of it together.`);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { main(); } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
