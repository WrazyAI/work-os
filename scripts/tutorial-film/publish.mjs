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

let source = readFileSync(manifest, "utf8");
for (const slug of [...Object.keys(stories), LONG].filter((item) => !only.length || only.includes(item))) {
  const from = slug === LONG ? path.join(longFilm, "finished") : path.join(shortFilms, slug);
  for (const extension of ["mp4", "vtt", "jpg"]) {
    const file = path.join(from, `${slug}.${extension}`);
    if (!existsSync(file)) throw Error(`Missing ${file}`);
    copyFileSync(file, path.join(media, `${slug}.${extension}`));
  }
  const duration = Number(execFileSync("ffprobe", ["-v", "error", "-show_entries", "format=duration", "-of", "csv=p=0", path.join(media, `${slug}.mp4`)], { encoding: "utf8" }));
  const start = source.indexOf(`slug: "${slug}"`), end = source.indexOf("\n  },", start);
  if (start < 0) throw Error(`${slug} is not in tutorials.ts`);
  let entry = source.slice(start, end).replace(/duration: [\d.]+/, `duration: ${Number(duration.toFixed(3))}`);
  if (slug === LONG) {
    const timeline = JSON.parse(readFileSync(path.join(from, "chapters.json"), "utf8"));
    writeFileSync(path.join(root, "scripts/tutorial-film/otto-extended.timeline.json"), `${JSON.stringify(timeline, null, 2)}\n`);
    const chapters = timeline.chapters.map((chapter) => `      { title: ${JSON.stringify(chapter.title)}, start: ${Number(chapter.start.toFixed(6))} },\n`).join("");
    entry = entry.replace(/chapters: \[[\s\S]*?\n    \]/, `chapters: [\n${chapters}    ]`);
  }
  source = source.slice(0, start) + entry + source.slice(end);
  console.log(`${slug}: ${duration.toFixed(3)}s`);
}
writeFileSync(manifest, source);
