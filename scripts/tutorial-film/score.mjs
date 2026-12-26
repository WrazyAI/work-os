#!/usr/bin/env node
/**
 * Puts each film's own music under it. The picture is copied, never re-encoded.
 *
 * Usage: node scripts/tutorial-film/score.mjs [slug…]   replace the music in the published films
 *
 * Every short film has one track, music/<slug>.m4a. The long film has one per
 * chapter, music/otto-extended-<n>.m4a, joined where the chapters change and
 * lowered while Otto speaks.
 */
import { execFileSync, spawnSync } from "node:child_process";
import { existsSync, readFileSync, renameSync, rmSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const rig = import.meta.dirname, root = path.resolve(rig, "../..");
const media = path.join(root, "public/site/work-os/tutorials");
export const LONG = "otto-extended";
const VOICE = path.join(root, "desktop/work-os-companion/public/voices/warm.mp3");
const FADE_IN = 0.4, FADE_OUT = 2.2, CROSSFADE = 1.6;
const ENCODE = ["-c:a", "aac", "-b:a", "160k", "-ar", "48000", "-ac", "2", "-movflags", "+faststart"];

const ffmpeg = (args) => execFileSync("ffmpeg", ["-nostdin", "-y", "-v", "error", ...args], { stdio: "inherit" });
const seconds = (file, stream) => Number(execFileSync("ffprobe", ["-v", "error", ...(stream ? ["-select_streams", stream] : []), "-show_entries", stream ? "stream=duration" : "format=duration", "-of", "csv=p=0", file], { encoding: "utf8" }).trim());

export function trackFor(slug, chapter) {
  const file = path.join(rig, "music", `${slug}${chapter === undefined ? "" : `-${chapter + 1}`}.m4a`);
  if (!existsSync(file)) throw Error(`No music for ${slug}: expected ${file}`);
  return file;
}

function longEnough(file, needed) {
  const length = seconds(file);
  if (length + 0.05 < needed) throw Error(`${path.basename(file)} lasts ${length.toFixed(1)}s but its film needs ${needed.toFixed(1)}s`);
}

/** Measure first, then apply one steady gain, so the beat never pumps. */
function level(file, needed, target, ceiling = -1.5) {
  const run = spawnSync("ffmpeg", ["-nostdin", "-hide_banner", "-t", String(needed), "-i", file, "-vn", "-af", `loudnorm=I=${target}:TP=-2:LRA=11:print_format=json`, "-f", "null", "-"], { encoding: "utf8" });
  const measured = JSON.parse(run.stderr.slice(run.stderr.lastIndexOf("{"), run.stderr.lastIndexOf("}") + 1));
  return Math.min(target - Number(measured.input_i), ceiling - Number(measured.input_tp)).toFixed(2);
}

export function scoreShort(slug, silent, out) {
  const track = trackFor(slug), length = seconds(silent, "v:0");
  longEnough(track, length);
  ffmpeg(["-i", silent, "-i", track, "-map", "0:v:0", "-map", "1:a:0", "-c:v", "copy",
    "-af", `volume=${level(track, length, -16)}dB,atrim=duration=${length},afade=t=in:d=${FADE_IN},afade=t=out:st=${(length - FADE_OUT).toFixed(3)}:d=${FADE_OUT}`,
    ...ENCODE, out]);
}

/** `timeline` holds the chapters and the moments Otto really speaks. */
export function scoreLong(silent, timeline, out, voice = VOICE) {
  const length = seconds(silent, "v:0"), { chapters, speech } = timeline;
  if (!Array.isArray(speech)) throw Error("The long film's timeline has no speech");
  const inputs = ["-i", silent], filters = [], names = [];
  chapters.forEach((chapter, index) => {
    const last = index === chapters.length - 1, start = index ? chapter.start - CROSSFADE / 2 : 0;
    const end = last ? length : chapters[index + 1].start + CROSSFADE / 2, lasts = end - start;
    const track = trackFor(LONG, index), tail = last ? FADE_OUT : CROSSFADE;
    longEnough(track, lasts);
    inputs.push("-i", track);
    filters.push(`[${index + 1}:a]volume=${level(track, lasts, -20)}dB,atrim=duration=${lasts.toFixed(3)},afade=t=in:d=${index ? CROSSFADE : FADE_IN}:curve=qsin,afade=t=out:st=${(lasts - tail).toFixed(3)}:d=${tail}:curve=qsin,adelay=${Math.round(start * 1000)}:all=1[m${index}]`);
    names.push(`[m${index}]`);
  });
  // Glide down before a voice clip and back up after it.
  const near = speech.map(({ at, duration }) => `clip(min((t-${(at - 0.6).toFixed(3)})/0.6\\,(${(at + duration + 0.9).toFixed(3)}-t)/0.9)\\,0\\,1)`).join("+") || "0";
  filters.push(`${names.join("")}amix=inputs=${names.length}:normalize=0:duration=longest,volume='1-0.8*(${near})':eval=frame[music]`);
  speech.forEach(({ at, duration }, index) => {
    inputs.push("-i", voice);
    filters.push(`[${chapters.length + 1 + index}:a]atrim=duration=${duration.toFixed(3)},afade=t=out:st=${(duration - 0.06).toFixed(3)}:d=0.06,aformat=channel_layouts=stereo,volume=${level(voice, 60, -14, 1)}dB,adelay=${Math.round(at * 1000)}:all=1[v${index}]`);
  });
  filters.push(`[music]${speech.map((_, index) => `[v${index}]`).join("")}amix=inputs=${speech.length + 1}:normalize=0:duration=longest,alimiter=limit=0.9:level=0,apad,atrim=duration=${length}[audio]`);
  ffmpeg([...inputs, "-filter_complex", filters.join(";"), "-map", "0:v:0", "-map", "[audio]", "-c:v", "copy", ...ENCODE, out]);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { stories } = await import("./stories.mjs");
  const all = [...Object.keys(stories), LONG], slugs = process.argv.length > 2 ? process.argv.slice(2) : all;
  const unknown = slugs.filter((slug) => !all.includes(slug));
  if (unknown.length) throw Error(`No such film: ${unknown.join(", ")}`);
  for (const slug of slugs) {
    const film = path.join(media, `${slug}.mp4`), next = path.join(media, `.${slug}.next.mp4`);
    try {
      if (slug === LONG) scoreLong(film, JSON.parse(readFileSync(path.join(rig, "otto-extended.timeline.json"), "utf8")), next);
      else scoreShort(slug, film, next);
      renameSync(next, film);
    } finally { rmSync(next, { force: true }); }
    console.log(`${slug}: new music`);
  }
}
