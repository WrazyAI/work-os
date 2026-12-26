# Tutorial films

These scripts drive the real companion with made-up data and record it. Nothing
here talks to a server on the internet or opens an employee account. If a button
is renamed or missing, the take stops with an error instead of filming something
that is no longer true.

| File | Job |
|---|---|
| `stories.mjs` | The ten short films: scenes, captions and the actions in each |
| `otto-story.mjs` | The long film, in eight parts, each with a floating and an in-app scene |
| `film-look.mjs` | The shared look: landscape, title, caption card, sun arc, pointer, end card |
| `film-server.mjs`, `otto-fixtures.mjs`, `otto-seed.mts` | The made-up workspace (Alex Morgan, 4 November 2026) |
| `shoot.mjs`, `batch.mjs` | Record short films; `batch.mjs` also adds music and a contact sheet |
| `otto-shoot.mjs`, `otto-finish.mjs` | Record the long film in real time, then join it and mix the voice |
| `score.mjs`, `music/` | One track per short film and per chapter of the long one; puts them under the picture |
| `publish.mjs` | Copy finished films into the site and update their durations and chapters |
| `lesson-stills.mjs` | Covers, posters, strips and on-page notes, cut from the published films |

## Set up

You need Node, FFmpeg and Playwright with its headless
Chromium. No display server is needed.

```sh
cd desktop/work-os-companion
node_modules/.bin/vite build --config vite.film.config.ts
node_modules/.bin/vite build --config vite.otto-film.config.ts
cp ../../scripts/tutorial-film/InterVariable.woff2 dist-film/assets/film-Inter.woff2
cp ../../scripts/tutorial-film/InterVariable.woff2 dist-otto-film/assets/film-Inter.woff2
cd ../..
node --import tsx scripts/tutorial-film/otto-seed.mts /path/to/seed.json
```

Those builds are for filming only. They include development fixtures, so never
ship them as an installer or a website. Then set:

```sh
export FILM_APP=desktop/work-os-companion/dist-film
export FILM_SERVICE_APP=desktop/work-os-companion/dist-otto-film
export FILM_SEED=/path/to/seed.json FILM_OUT=/path/to/output
export PLAYWRIGHT_PATH=/path/to/node_modules/playwright
export FILM_CHROMIUM=/path/to/chrome-headless-shell   # optional
```

## Short films

```sh
node scripts/tutorial-film/shoot.mjs tasks --preflight   # every action, stills only
node scripts/tutorial-film/batch.mjs tasks insights      # the finished films
```

Stories with a `service` use the made-up workspace on a fixed port, so record
those one at a time. The others can run side by side. The app clock follows film
time, so animations and timers stay at their real speed however long a frame
takes to render.

## The long film

```sh
export FILM_APP=desktop/work-os-companion/dist-otto-film
node scripts/tutorial-film/otto-shoot.mjs --preflight    # add --part eod for one part
node scripts/tutorial-film/otto-shoot.mjs
node scripts/tutorial-film/otto-finish.mjs
```

Otto speaks in this one, so it is filmed live rather than frame by frame. While
the camera is on, the page's clocks, timers, animations and voice all run four
times slower than life (`FILM_SLOW`), and the film is laid back at normal speed.
That keeps it smooth on a busy computer. Expect about twenty minutes, and check
`capturedFrames` in the evidence: divided by `duration`, it should be near 60 in
scenes with movement. The voice
is the app's own recording, mixed back at the moments the player really started
and stopped. In the "Confirm" part Otto has already finished reading before the
take begins, because the part before it played that recap.

Finishing refuses dry runs, missing parts, missing speech, mixed app builds and
anything that is not 60 frames per second.

## Music

Every film has its own lofi track in `music/`, and the long film has one for each
chapter. To change a track, replace its file and lay it under the published film
again. The picture, captions and length stay exactly as they are:

```sh
node scripts/tutorial-film/score.mjs tasks
```

A track must be at least as long as its film, or the script stops. In the long
film the music drops while Otto speaks, using the `speech` times in
`otto-extended.timeline.json`. `music/README.md` says how the tracks were made.

## Before publishing

Watch every film. Check that each promised action really happened, that captions
do not cover what they describe, and that the sound is right. Then name the
films you recorded. With no names, it expects all eleven. If a file is missing it
stops before changing anything.

```sh
node --import tsx scripts/tutorial-film/publish.mjs tasks insights otto-extended
node --import tsx scripts/tutorial-film/lesson-stills.mjs
```

Update the written steps in `src/modules/work-os/tutorials.ts` in the same
change. Leave contact sheets, silent takes and evidence files out of the
repository. The replies in these films are prepared, so never present them as
real employee answers.
