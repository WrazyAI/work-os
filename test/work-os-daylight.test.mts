import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  DEFAULT_AMENDMENT,
  SAMPLE_TASKS,
  buildRecapLines,
  buildReportNext,
  buildReportSummary,
  nextOpenTask,
  type SampleTask,
} from "../src/modules/work-os/marketing/daylight-demo.ts";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative: string) => readFileSync(path.join(root, relative), "utf8");

const tasks = (completed: string[]): SampleTask[] =>
  SAMPLE_TASKS.map((task) => ({ ...task, completed: completed.includes(task.id) }));

test("the sample day starts with one completed task and a clear next task", () => {
  assert.equal(SAMPLE_TASKS.length, 3);
  assert.equal(SAMPLE_TASKS.filter((task) => task.completed).length, 1);
  assert.equal(nextOpenTask(SAMPLE_TASKS)?.id, "cover");
  assert.equal(nextOpenTask(tasks(["guide", "cover", "copy"])), null);
});

test("recap lines stay grounded in the sample tasks that are complete", () => {
  assert.deepEqual(buildRecapLines(tasks(["guide"])), [
    "Completed: Outline the launch guide.",
    "Still open: Review the cover with Priya and Send the final copy.",
  ]);
  assert.deepEqual(buildRecapLines(tasks(["guide", "cover", "copy"])), [
    "Completed: Outline the launch guide, Review the cover with Priya, and Send the final copy.",
    "Everything in this sample list is marked done.",
  ]);
  assert.deepEqual(buildRecapLines(tasks([])), [
    "No tasks are marked complete in this sample block.",
    "Still open: Outline the launch guide, Review the cover with Priya, and Send the final copy.",
  ]);
});

test("the report summary joins completed work and optional employee context", () => {
  const summary = buildReportSummary(tasks(["guide", "cover"]), DEFAULT_AMENDMENT);
  assert.match(summary, /Finished Outline the launch guide and Review the cover with Priya\./);
  assert.match(summary, /Added context: Waiting for feedback on the cover\./);
  assert.match(summary, /Next: Send the final copy\./);
  assert.doesNotMatch(buildReportSummary(tasks(["guide"]), "   "), /Added context:/);
});

test("the report next line follows unchecked tasks", () => {
  assert.equal(buildReportNext(tasks(["guide"])), "Next: Review the cover with Priya and Send the final copy.");
  assert.equal(buildReportNext(tasks(["guide", "cover", "copy"])), "Everything in this sample list is marked done.");
  assert.equal(buildReportNext(tasks([])), "Next: Outline the launch guide, Review the cover with Priya, and Send the final copy.");
});

test("the landing motion control remains accessible and reversible", () => {
  const motion = read("src/modules/work-os/marketing/LandingMotion.tsx");
  const engine = read("src/modules/work-os/marketing/landing-motion.ts");
  assert.match(motion, /data-motion-paused/);
  assert.match(motion, /Pause motion/);
  assert.match(motion, /Resume motion/);
  assert.match(motion, /Reduced motion is on/);
  assert.match(motion, /aria-label=\{label\}/);
  assert.doesNotMatch(motion, /aria-pressed=/);
  assert.match(engine, /gsap\.context/);
  assert.match(engine, /ScrollTrigger/);
});

test("the daylight header and footer keep every public destination", () => {
  const chrome = read("src/modules/work-os/marketing/SiteChrome.tsx");
  assert.match(chrome, /daylight/);
  assert.match(chrome, /LandingMotionControl/);
  assert.match(chrome, /WORK_OS_SITE\.workspace/);
  assert.match(chrome, /WORK_OS_SITE\.privacy/);
  assert.match(chrome, /WORK_OS_SITE\.terms/);
  assert.match(chrome, /\/tutorials\/getting-set-up/);
  assert.match(chrome, /WORK_OS_SITE\.tutorials/);
  assert.match(chrome, /WORK_OS_SITE\.downloads/);
  assert.doesNotMatch(chrome, /\/work-os\/welcome/);
  assert.doesNotMatch(chrome, /href="\/work-os\//);
});

test("the hero keeps the approved headline, actions and three time states accessible", () => {
  const landing = read("src/modules/work-os/marketing/LandingPage.tsx");
  const hero = read("src/modules/work-os/marketing/DaylightHero.tsx");
  const otto = read("src/modules/work-os/marketing/DaylightOtto.tsx");
  assert.match(landing, /<DaylightHero\s*\/>/);
  assert.match(hero, /A day/);
  assert.match(hero, /with\s*<em[^>]*>Otto\.<\/em>/);
  assert.match(hero, /Morning/);
  assert.match(hero, /Afternoon/);
  assert.match(hero, /Evening/);
  assert.match(hero, /type="range"/);
  assert.match(hero, /aria-live="polite"/);
  assert.match(hero, /href="\/downloads"/);
  assert.match(hero, /href="#inside-work-os"/);
  assert.match(otto, /studio-otto\.svg/);
  assert.match(otto, /IntersectionObserver/);
  assert.match(otto, /visibilitychange/);
  assert.match(otto, /site-ready-face/);
});

test("the interactive day keeps planning, recap and report flows local and explicit", () => {
  const landing = read("src/modules/work-os/marketing/LandingPage.tsx");
  const demo = read("src/modules/work-os/marketing/DaylightDemo.tsx");
  assert.match(landing, /<DaylightDemo\s*\/>/);
  assert.match(demo, /Start with a plan/);
  assert.match(demo, /Keep the thread/);
  assert.match(demo, /Finish with a report/);
  assert.match(demo, /type="checkbox"/);
  assert.match(demo, /Looks right/);
  assert.match(demo, /Add to recap/);
  assert.match(demo, /Preview the letter/);
  assert.match(demo, /Nothing is sent/);
  assert.match(demo, /<dialog/);
  assert.doesNotMatch(demo, /fetch\(|\/api\//);
  assert.doesNotMatch(demo, /auto-submit|submits automatically/i);
});

test("the product tour uses local current Paper Trail captures with keyboard and enlargement", () => {
  const landing = read("src/modules/work-os/marketing/LandingPage.tsx");
  const tour = read("src/modules/work-os/marketing/DaylightTour.tsx");
  assert.match(landing, /<DaylightTour\s*\/>/);
  assert.match(tour, /next\/image/);
  assert.match(tour, /my-day\.webp/);
  assert.match(tour, /tasks\.webp/);
  assert.match(tour, /task-details\.webp/);
  assert.match(tour, /eod-review\.webp/);
  assert.match(tour, /eod-report\.webp/);
  assert.match(tour, /<dialog/);
  assert.match(tour, /aria-live="polite"/);
  assert.match(tour, /ArrowLeft/);
  assert.match(tour, /ArrowRight/);
  assert.doesNotMatch(tour, /autoplay/i);
  assert.doesNotMatch(tour, /https?:\/\//);
});

test("the film library plays real tutorial videos with captions, chapters and destinations", () => {
  const landing = read("src/modules/work-os/marketing/LandingPage.tsx");
  const films = read("src/modules/work-os/marketing/DaylightFilms.tsx");
  assert.match(landing, /<DaylightFilms\s*\/>/);
  assert.match(films, /publishedTutorials/);
  assert.match(films, /<video/);
  assert.match(films, /controls/);
  assert.match(films, /preload="none"/);
  assert.match(films, /<track/);
  assert.match(films, /kind="captions"/);
  assert.match(films, /seekTutorialChapter/);
  assert.match(films, /\/tutorials\/\$\{active\.slug\}/);
  assert.doesNotMatch(films, /autoplay/i);
});

test("the closing returns to the dusk landscape and keeps download, workspace and legal paths", () => {
  const landing = read("src/modules/work-os/marketing/LandingPage.tsx");
  const closing = read("src/modules/work-os/marketing/DaylightClosing.tsx");
  assert.match(landing, /<DaylightClosing\s*\/>/);
  assert.match(closing, /Take/);
  assert.match(closing, /Otto/);
  assert.match(closing, /Get Work OS/);
  assert.match(closing, /WORK_OS_SITE\.downloads/);
  assert.match(closing, /WORK_OS_SITE\.workspace/);
  assert.match(closing, /SiteFooter/);
  assert.doesNotMatch(closing, /tone=/, "the site has one chrome, so there is no tone to choose");
  assert.doesNotMatch(landing, /Good work\.|Good company\./);
});

test("public site docs record Daylight and the public subdomain direction", () => {
  const doc = read("docs/design/areas/public-site.md");
  assert.match(doc, /Daylight/);
  assert.match(doc, /Instrument Serif/);
  assert.match(doc, /stationery/i);
  assert.match(doc, /work-os\.wrazyhq\.com/);
});

test("report summary adds terminal punctuation when the employee context has none", () => {
  const summary = buildReportSummary(tasks(["guide"]), "Waiting on Priya");
  assert.match(summary, /Added context: Waiting on Priya\. Next:/);
  const alreadyPunctuated = buildReportSummary(tasks(["guide"]), "Waiting on Priya!");
  assert.match(alreadyPunctuated, /Added context: Waiting on Priya! Next:/);
  assert.doesNotMatch(alreadyPunctuated, /Priya!\./);
});
