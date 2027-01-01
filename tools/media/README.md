# Media tools: store art, screenshots and the trailer

Scripts that make the Steam store's pictures and trailer from the game itself. They drive the game in a headless
Chromium on a running dev server, so every ship, character, track and effect you see is the game's own renderer and
models, and every sound is the game's own sound system. Nothing here is part of the game build, and the images and
videos they make aren't kept in the repository.

## What you need

- The dev server: `npm run dev`, then use the port it prints (5173 unless that one is taken).
- [Playwright](https://playwright.dev) with its Chromium: `npm i -g playwright`, then `npx playwright install chromium`.
  The scripts look for it in this repo first and then in the global install.
- ffmpeg (the trailer) and ImageMagick's `convert` and `identify` (the store art) on the PATH.

The browser draws with SwiftShader (WebGL on the CPU), so no graphics card is needed, and a machine with one gives the
same pictures. It is slow: at 1920×1080, about half a second a frame for a cut-scene and a second for a race.

## Store art and screenshots

```bash
node tools/media/store-art.mjs --port 5173 --out ../store-art
```

```bash
node tools/media/screenshots.mjs --port 5173 --out ../store-art/screenshots
```

```bash
node tools/media/icon.mjs --out ../store-art/community_icon.png
```

- `store-art.mjs`: the header, small, main and vertical capsules, the library capsule and hero, and the library logo
  (transparent). All of them are one frozen moment of a real race (the Veil Heart, seed 5, 3.51 s in), drawn again
  from a camera chosen for each size, with the title screen's own logo over the capsules. Each one is drawn at twice
  its size and scaled down (`--scale` changes that); `--only header_capsule,library_logo` makes just those.
- `screenshots.mjs`: eleven 1920×1080 screenshots of the game as it plays, HUD and all: six races, the pre-race intro,
  Choose Your People, the Garage, the opening battle and a Time Trial with its ghost. `--only 01,07` makes the ones
  whose names start so.
- **Graphics preset.** The store art, the screenshots and the trailer are drawn on Ultra, the game's top preset (more
  wreckage, a sharper sky, ambient occlusion), so the store shows the game at its best; `--quality high` (any
  preset) changes that for the store art and screenshots, and `JOB.quality` in `trailer.mjs` for the trailer. Ultra
  takes about three times as long as High to draw in the software renderer. A seeded race is the same at any window
  size but not on another preset (building a track's world draws its own count of the seeded random numbers before
  the rivals are seeded), so find and check moments on the preset you film on: `scan.mjs` uses Ultra unless told
  otherwise, and `screenshots.mjs --scale 0.33` draws the same moments in a smaller window.
- **Time Trials.** `GHOST` in `lib.mjs` flies a lap off-screen with the game's AI, stores it as the track's ghost and
  makes the next race a Time Trial, so a shot can show the ghost (`trial: true` on a trailer race).
- `icon.mjs`: the 184×184 community icon from `public/icon.svg`.

## The pictures of the tracks

Choose Your Track shows each track's 3D model (`src/render/trackModel.ts`): live on the card with focus, and as a picture on the others. The map in a race is a picture of the same model, seen from higher up, with the racers placed on it (`src/render/flightMap.ts`). The pictures come with the game, in `src/assets/maps` and `src/assets/maps/flight`. After a change to a track or to the models, `test/trackMaps.test.ts` says they are out of date. Make them again with a dev server running:

```sh
node tools/media/maps.mjs --port 5199                            # all ten of both (about a minute)
node tools/media/maps.mjs --port 5199 --only 3,7 --out /tmp/look # a few, elsewhere, to look at
```

## The trailer

```bash
node tools/media/trailer.mjs --port 5173 --out ../trailer-work
```

That films every shot, renders their sound, mixes the music and cuts the result to
`../trailer-work/SpaceWasters-Trailer.mp4` (1920×1080, 30 fps, H.264 and AAC, loudness-normalised for a store page).
`trailer.mjs` holds the whole trailer: the shot list, the edit, the words and title cards, and the sound.

- **Steps.** `--step capture`, `--step audio` and `--step cut` run one step at a time. Filming is the slow one (on
  four cores, about two hours on Ultra with three runs, about half an hour on High with four); shots already filmed are skipped unless `--redo` is given, so it can be stopped and
  started again. Several runs with different `--only a,b` lists share the filming between processes.
- **Preview.** `--preview` films every shot at a third of the size and every third frame into `<out>/preview`, with a
  contact sheet of each, in a few minutes. The clock still steps every frame, so the moments match the real thing.
- **Changing it.** Edit the shot list (`SEGMENTS`), the edit (`edit()`) or the words (`GRAPHICS`) and run the steps
  again. A changed shot needs `--redo --only <name>`; a changed edit or card needs only `--step cut`.
- **Finding moments.** `scan.mjs` steps a seeded race without drawing it and prints, every half second, the
  player's place, speed, track section, how many rivals are close, when an ability fires and the hull (R while
  respawning): `node tools/media/scan.mjs --port 5173 track07 vex 2`. The same track, racer and seed give the same
  race when it is filmed on the same preset (`--quality`, Ultra by default, like the trailer).

- **Broken pixels.** `badpixels.mjs` looks for colours that aren't numbers in the picture the glow is made from; one of
  them spreads into a black block over much of the screen. It makes the shaders' maths as strict as a graphics card's
  first, because SwiftShader forgives a power or a root of a number just below zero, puts comets in view on the
  tracks that have them, and destroys your ship once (the crash cam): `node tools/media/badpixels.mjs --port 5173 track02 track03`. Run it after changing a shader.

### How it works

- `capture.mjs` films a job one segment at a time, each in a fresh page on a **virtual clock**: performance.now,
  animation frames, timers and the sound card's clock move only when the script steps them, a thirtieth of a second
  per frame, however long a frame takes to draw. `Math.random` is seeded, so a race plays out the same every time.
  Races are stepped without drawing to the moment wanted, with the game's own AI flying the player's ship, then
  handed back to the game's frame loop (the AI still flying) and filmed, with the chase camera or a camera of the
  script's own. Each segment gives one JPEG a frame and a log of every call into the sound system.
- `replay.mjs` plays each log into the game's own sound system (`src/core/audio.ts`) on an OfflineAudioContext and
  writes the segment's `audio.wav`, so the sound is exact to the frame.
- `compose.mjs` cuts the edit: cards and words drawn by the browser in the game's own fonts and colours, fades by
  ffmpeg, each shot's sound under one bed of the game's music (the Veil Heart's chord loop from its own sequencer) and
  hits from its sound effects, then one encode.
- `lib.mjs` has the shared pieces.

### What the trailer may show

The trailer and screenshots keep to what a new player sees in the first minutes, so the store gives none of the story
away: the opening battle (up to but not including the first volley, then the eruption, Nyla's ejection, the torpedo,
the Dauntless breaking and the same wreck today), a moment of each mentor's first debrief in their own room (captions
off), the menus and races. No ending, no Node 0, none of the later cut-scenes, and nothing that says who fired first
or who blew the Dauntless's bridge off. Its words are the game's own lines where it can ("Nobody agrees on who fired
first.", "First ship to the wreck owns it").
