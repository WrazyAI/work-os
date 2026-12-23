#!/usr/bin/env node
/**
 * Copies finished films into the public site and writes their exact durations
 * and chapters into tutorials.ts.
 *
 * Usage: FILM_OUT=<short films> OTTO_OUT=<long film> node --import tsx scripts/tutorial-film/publish.mjs [slug…]
 */
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { stories } from "./stories.mjs";

const root = path.resolve(import.meta.dirname, "../..");
const media = path.join(root, "public/site/work-os/tutorials");
const manifest = path.join(root, "src/modules/work-os/tutorials.ts");
const LONG = "otto-extended";
const only = process.argv.slice(2);
const shortFilms = process.env.FILM_OUT, longFilm = process.env.OTTO_OUT ?? shortFilms;
if (!shortFilms) throw Error("Set FILM_OUT to the folder with the finished films");

// Check and prepare everything first, so a missing file changes nothing.
let source = readFileSync(manifest, "utf8");
const copies = [], slugs = [...Object.keys(stories), LONG];
const unknown = only.filter((slug) => !slugs.includes(slug));
if (unknown.length) throw Error(`No such film: ${unknown.join(", ")}`);
let timeline = null;
for (const slug of slugs.filter((item) => !only.length || only.includes(item))) {
  const from = slug === LONG ? path.join(longFilm, "finished") : path.join(shortFilms, slug);
  for (const extension of ["mp4", "vtt", "jpg"]) {
    const file = path.join(from, `${slug}.${extension}`);
    if (!existsSync(file)) throw Error(`Missing ${file}`);
    copies.push([file, path.join(media, `${slug}.${extension}`)]);
  }
  const duration = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path.join(from, `${slug}.mp4`)], { encoding: "utf8" }));
  if (!(duration > 0)) throw Error(`${slug}.mp4 has no duration`);
  const start = source.indexOf(`slug: "${slug}"`), end = source.indexOf("\n  },", start);
  if (start < 0) throw Error(`${slug} is not in tutorials.ts`);
  let entry = source.slice(start, end).replace(/duration: [\d.]+/, `duration: ${Number(duration.toFixed(3))}`);
  if (slug === LONG) {
    timeline = JSON.parse(readFileSync(path.join(from, "chapters.json"), "utf8"));
    const chapters = timeline.chapters.map((chapter) => `      { title: ${JSON.stringify(chapter.title)}, start: ${Number(chapter.start.toFixed(6))} },\n`).join("");
    entry = entry.replace(/chapters: \[[\s\S]*?\n    \]/, `chapters: [\n${chapters}    ]`);
  }
  source = source.slice(0, start) + entry + source.slice(end);
  console.log(`${slug}: ${duration.toFixed(3)}s`);
}
for (const [from, to] of copies) copyFileSync(from, to);
if (timeline) writeFileSync(path.join(root, "scripts/tutorial-film/otto-extended.timeline.json"), `${JSON.stringify(timeline, null, 2)}\n`);
writeFileSync(manifest, source);
