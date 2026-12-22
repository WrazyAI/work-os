import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const read = (relative: string) => readFileSync(path.join(root, relative), "utf8");

test("the Work OS root page is the Daylight landing, not a placeholder", () => {
  const page = read("src/app/work-os/(site)/page.tsx");
  const landing = read("src/modules/work-os/marketing/LandingPage.tsx");
  const hero = read("src/modules/work-os/marketing/DaylightHero.tsx");
  assert.match(page, /<LandingPage\s*\/>/, "the route must render the landing component");
  assert.match(landing, /<DaylightHero\s*\/>/);
  assert.match(landing, /<DaylightDemo\s*\/>/);
  assert.match(landing, /<DaylightTour\s*\/>/);
  assert.match(landing, /<DaylightFilms\s*\/>/);
  assert.match(landing, /<DaylightClosing\s*\/>/);
  assert.match(hero, /A day/);
  assert.match(hero, /with\s*<em[^>]*>Otto\.<\/em>/);
  assert.match(hero, /Get Work OS/);
  assert.equal((hero.match(/<h1/g) ?? []).length, 1, "exactly one h1");
  assert.doesNotMatch(landing, /Good work\.|Good company\./);
  assert.doesNotMatch(landing, /lorem ipsum/i);
  assert.doesNotMatch(landing, /testimonial|trusted by|4\.9\/5/i);
  assert.doesNotMatch(landing, /prototype picker|Prototype picker|01 Daylight|02 Desk|03 Reel/i);
});

test("the product tour uses current Paper Trail captures and never autoplays", () => {
  const tour = read("src/modules/work-os/marketing/DaylightTour.tsx");
  assert.match(tour, /next\/image/);
  assert.match(tour, /my-day\.webp/);
  assert.match(tour, /tasks\.webp/);
  assert.match(tour, /task-details\.webp/);
  assert.match(tour, /eod-review\.webp/);
  assert.match(tour, /eod-report\.webp/);
  assert.match(tour, /aria-pressed/);
  assert.match(tour, /Demonstration data/);
  assert.doesNotMatch(tour, /autoplay/i);
  assert.doesNotMatch(tour, /http:\/\/|https:\/\//, "product captures stay local");
});

test("the field guide uses real tutorial videos and does not advertise the old pilot duration", () => {
  const films = read("src/modules/work-os/marketing/DaylightFilms.tsx");
  assert.match(films, /publishedTutorials/);
  assert.match(films, /<video/);
  assert.match(films, /preload="none"/);
  assert.match(films, /<track/);
  assert.match(films, /seekTutorialChapter/);
  assert.match(films, /\/work-os\/tutorials/);
  assert.doesNotMatch(films, /autoplay/i);
  assert.doesNotMatch(films, /25 seconds|Every film starts on the dashboard/);
});
