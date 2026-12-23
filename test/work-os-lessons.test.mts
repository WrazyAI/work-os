import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";
import { TUTORIALS } from "../src/modules/work-os/tutorials.ts";
import { lessonMatches, lessonParts, lessonsIn, lessonStills, momentOf, MOMENTS, sinceFilmed } from "../src/modules/work-os/marketing/lessons.ts";

const root = new URL("../", import.meta.url);

test("every lesson sits in exactly one part of the day, in library order", () => {
  const grouped = MOMENTS.flatMap((moment) => lessonsIn(moment.id).map((lesson) => lesson.slug));
  assert.deepEqual([...grouped].sort(), TUTORIALS.map((lesson) => lesson.slug).sort());
  assert.deepEqual(grouped, TUTORIALS.map((lesson) => lesson.slug), "previous and next follow the page order");
  for (const lesson of TUTORIALS) assert.ok(lessonsIn(momentOf(lesson.slug).id).some(({ slug }) => slug === lesson.slug));
});

test("the timed parts beside a film come from that film and stay inside it", () => {
  for (const lesson of TUTORIALS) {
    const parts = lessonParts(lesson);
    assert.ok(parts.length >= 4, `${lesson.slug} has parts`);
    for (const [index, part] of parts.entries()) {
      assert.ok(part.start >= 0 && part.start < lesson.duration!, `${lesson.slug} part ${index + 1} is inside the film`);
      if (index) assert.ok(part.start > parts[index - 1].start);
    }
    if (!lesson.chapters) {
      const captions = readFileSync(new URL(`public${lesson.captions}`, root), "utf8");
      for (const part of parts) assert.ok(captions.includes(part.title), `${lesson.slug}: "${part.title}" is a real caption`);
    }
  }
});

test("every cover uses frames that exist on disk", () => {
  for (const lesson of TUTORIALS) {
    const stills = lessonStills(lesson);
    assert.ok(existsSync(new URL(`public${stills.cover}`, root)), stills.cover);
    assert.ok(existsSync(new URL(`public${stills.strip}`, root)), stills.strip);
  }
});

test("search reads the steps, ignores accidental fragments and can come up empty", () => {
  const find = (query: string) => TUTORIALS.filter((lesson) => lessonMatches(lesson.slug, query)).map((lesson) => lesson.slug);
  assert.deepEqual(find("clock out"), ["clock-in-out"], "“out” does not match “outcome”");
  assert.ok(find("EOD").includes("eod-submit"));
  assert.ok(find("font size").includes("settings"));
  assert.ok(find("Install").includes("getting-set-up"));
  assert.equal(find("  ").length, TUTORIALS.length);
  assert.deepEqual(find("zebra"), []);
});

test("notes about older films only name real lessons", () => {
  const noted = TUTORIALS.filter((lesson) => sinceFilmed(lesson.slug).length > 0).map((lesson) => lesson.slug);
  assert.deepEqual(noted.sort(), ["clock-in-out", "eod-draft", "eod-submit", "insights", "settings", "tasks"]);
  assert.deepEqual(sinceFilmed("not-real"), []);
});
