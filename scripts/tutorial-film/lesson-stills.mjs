#!/usr/bin/env node
/**
 * Lesson previews for the public tutorials.
 *
 * Reads the published films and their caption tracks, then writes:
 *  - src/modules/work-os/marketing/lesson-notes.ts     timed notes, verbatim from the captions
 *  - public/site/work-os/tutorials/stills/<slug>.webp  a strip of real frames, one per note
 *  - public/site/work-os/tutorials/stills/<slug>-cover.webp  one closer frame for the cover
 *  - public/site/work-os/tutorials/posters/<slug>.jpg  the film's poster: that frame on its time of day
 *
 * Frames come straight from the recordings; nothing is redrawn.
 * Usage: node --import tsx scripts/tutorial-film/lesson-stills.mjs
 */
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { promisify } from "node:util";
import sharp from "sharp";
import { TUTORIALS } from "../../src/modules/work-os/tutorials.ts";
import { lightAt, SCENE, SCENE_PALETTES, SCENE_PATHS, STILL } from "../../src/modules/work-os/marketing/lesson-scene.ts";
import { momentOf } from "../../src/modules/work-os/marketing/lessons.ts";

const run = promisify(execFile);
const root = path.resolve(import.meta.dirname, "../..");
const out = path.join(root, "public/site/work-os/tutorials/stills");
const posters = path.join(root, "public/site/work-os/tutorials/posters");
const FRAME = { width: 640, height: 400 };
const MAX_FRAMES = 6;

/** Where the useful part of the 1440×900 recording sits, and when to look. */
const COVERS = {
  "getting-set-up": { at: 23.5, x: 0, y: 265, w: 960 },
  "plan-your-day": { at: 25, x: 360, y: 165, w: 720 },
  tasks: { at: 21, x: 400, y: 80, w: 640 },
  "activity-recaps": { at: 11, x: 763, y: 385, w: 534 },
  "clock-in-out": { at: 16, x: 930, y: 90, w: 500 },
  "eod-draft": { at: 37, x: 530, y: 156, w: 840 },
  "eod-submit": { at: 33, x: 340, y: 172, w: 980 },
  insights: { at: 19, x: 262, y: 153, w: 800 },
  settings: { at: 23, x: 270, y: 150, w: 830 },
  "companion-chat": { at: 26, x: 763, y: 357, w: 534 },
  "otto-extended": { at: 100, x: 770, y: 446, w: 640 },
};

const seconds = (stamp) => stamp.split(":").reduce((total, part) => total * 60 + Number(part), 0);

function notesFrom(vtt) {
  return vtt.replace(/\r\n?/g, "\n").split(/\n\n+/).slice(1).filter((block) => block.includes("-->")).map((block) => {
    const lines = block.trim().split("\n");
    const at = lines.findIndex((line) => line.includes("-->"));
    const [start, rest] = lines[at].split(" --> ");
    return { start: seconds(start), end: seconds(rest.split(" ")[0]), title: lines[at + 1], detail: lines.slice(at + 2).join(" ") };
  }).reduce((notes, note) => {
    // A caption that only moves on screen is still one note.
    const last = notes.at(-1);
    if (last?.title === note.title && last.detail === note.detail) last.end = note.end;
    else notes.push(note);
    return notes;
  }, []);
}

async function frame(video, at, crop, file) {
  const filter = crop
    ? `crop=${crop.w}:${Math.round(crop.w / 1.6)}:${crop.x}:${crop.y},scale=960:600:flags=lanczos`
    : `scale=${FRAME.width}:${FRAME.height}:flags=lanczos`;
  await run("ffmpeg", ["-v", "error", "-y", "-ss", String(at), "-i", video, "-frames:v", "1", "-vf", filter, file]);
}

/** The same plate as LessonCover, printed for the video element's poster. */
async function poster(slug, still, file) {
  const moment = momentOf(slug);
  const { sky, far, near, line, light: fill, moon } = SCENE_PALETTES[moment.id];
  const light = lightAt(moment.arc);
  const rays = moon ? "" : Array.from({ length: 28 }, (_, index) =>
    `<path d="${index % 2 ? "M-6 -102 0 -140 6 -102Z" : "M-7 -102 0 -168 7 -102Z"}" transform="rotate(${(index * 360) / 28})"/>`).join("");
  const plate = `<svg xmlns="http://www.w3.org/2000/svg" width="${SCENE.width}" height="${SCENE.height}">
    <rect width="100%" height="100%" fill="${sky}"/>
    <g transform="translate(${light.x} ${light.y})" fill="${fill}">${rays}<circle r="96"/></g>
    <path d="${SCENE_PATHS.far}" fill="${far}"/><path d="${SCENE_PATHS.near}" fill="${near}"/>
    <g fill="none" stroke="${line}" stroke-width="2.5" opacity=".5">${SCENE_PATHS.contours.map((d) => `<path d="${d}"/>`).join("")}</g>
    <rect x="${STILL.x}" y="${STILL.y + 16}" width="${STILL.width}" height="${STILL.height}" rx="${STILL.radius}" fill="#111026" opacity=".32"/>
  </svg>`;
  const mask = Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="${STILL.width}" height="${STILL.height}"><rect width="100%" height="100%" rx="${STILL.radius}"/></svg>`);
  const picture = await sharp(still).resize(STILL.width, STILL.height).composite([{ input: mask, blend: "dest-in" }]).png().toBuffer();
  await sharp(Buffer.from(plate)).composite([{ input: picture, left: STILL.x, top: STILL.y }])
    .jpeg({ quality: 80, mozjpeg: true }).toFile(file);
}

mkdirSync(out, { recursive: true });
mkdirSync(posters, { recursive: true });
const work = mkdtempSync(path.join(os.tmpdir(), "lesson-stills-"));
try {
  const notes = {};
  for (const lesson of TUTORIALS) {
    const video = path.join(root, "public", lesson.video);
    const captions = notesFrom(readFileSync(path.join(root, "public", lesson.captions), "utf8"));
    // The extended film's captions are only its spoken recap; its parts are
    // the committed chapters, so preview those instead.
    const marks = lesson.chapters
      ? lesson.chapters.map((chapter, index) => ({ start: chapter.start, end: lesson.chapters[index + 1]?.start ?? lesson.duration }))
      : captions;
    if (!lesson.chapters) notes[lesson.slug] = captions.map(({ start, title, detail }) => ({ start, title, detail }));
    const picks = marks.length <= MAX_FRAMES ? marks : marks.slice(0, MAX_FRAMES);
    const files = await Promise.all(picks.map(async (mark, index) => {
      const file = path.join(work, `${lesson.slug}-${index}.png`);
      await frame(video, mark.start + (mark.end - mark.start) * 0.62, null, file);
      return file;
    }));
    await sharp({ create: { width: FRAME.width * files.length, height: FRAME.height, channels: 3, background: "#fffdf6" } })
      .composite(files.map((input, index) => ({ input, left: index * FRAME.width, top: 0 })))
      .webp({ quality: 62, effort: 5 }).toFile(path.join(out, `${lesson.slug}.webp`));
    const cover = path.join(work, `${lesson.slug}-cover.png`);
    await frame(video, COVERS[lesson.slug].at, COVERS[lesson.slug], cover);
    await sharp(cover).webp({ quality: 74, effort: 5 }).toFile(path.join(out, `${lesson.slug}-cover.webp`));
    await poster(lesson.slug, cover, path.join(posters, `${lesson.slug}.jpg`));
  }
  writeFileSync(path.join(root, "src/modules/work-os/marketing/lesson-notes.ts"), `/** Generated by scripts/tutorial-film/lesson-stills.mjs from the published
 * caption tracks. Titles and details are the captions verbatim. */
export interface LessonNote {
  readonly start: number;
  readonly title: string;
  readonly detail: string;
}

export const LESSON_NOTES: Readonly<Record<string, readonly LessonNote[]>> = ${JSON.stringify(notes, null, 2)};
`);
} finally {
  rmSync(work, { recursive: true, force: true });
}
