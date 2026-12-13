# SpaceWaste Racer

Anti-gravity racing through the wreckage of old space battles. Win races, finish salvage missions, and spend the credits on parts in the garage.
This is the first playable slice. It has three tracks, and four racers are playable:
- **Track 01: The Veil Graveyard.** A 3-lap circuit through the graveyard of the Battle of Lyra's Veil, beside a purple-and-pink nebula.
- **Track 02: Titan's Fall.** A 3-lap circuit through dreadnoughts blown apart in battle, under a gold-dust star field with comets passing overhead.
- **Track 03: Jadeheart Siege.** A 3-lap circuit in orbit of a giant green gas giant, while two fleets fight a live battle all around the race.

It runs in the browser for quick testing. It is built to ship on **Steam** (desktop via Electron, controller-first, Steam Deck sized).

![concept](docs/concept/images/hero.png)

## Run it

Requires Node 20+.

```bash
npm install
```

```bash
npm run dev
```

Open the printed URL (default http://localhost:5173).

| Command | What it does |
| --- | --- |
| `npm run dev` | Vite dev server with hot reload |
| `npm run dev:mobile` | Same, but over https on your local network, so phones can use tilt steering |
| `npm run build` | Type-check plus production build into `dist/` |
| `npm run preview` | Serve the production build |
| `npm test` | Vitest unit tests: economy, missions, save migration, tilt maths, full AI races, and flight-difficulty balance |
| `npm run desktop` | Build, then launch in Electron (the desktop/Steam wrapper) |

Dev helpers:
- `?laps=1` in the URL runs a short race.
- `F3` (or the pad's **View/Back** button) toggles the debug overlay (fps, draw calls, triangles).

## Controls

Throttle is always on. Ships auto-accelerate, and you control steering, braking, boost and your perk.

| Action | Keyboard | Gamepad (standard / Steam Deck) |
| --- | --- | --- |
| Steer (left/right, up/down in the tube) | WASD / Arrows | Left stick / D-pad |
| Brake | Space | LT or B |
| Boost | Shift | A, RB or RT |
| Racer perk | E | Y or LB |
| Pause | Esc | Start |
| Menus | Arrows + Enter / Esc, or mouse | D-pad/stick + A / B |

On-screen button prompts switch to whichever device you used last.

### Phones and tablets

The game runs in mobile browsers. Touch controls appear automatically when you touch the screen. You steer by **tilting the device**. The thumb stick is optional.

| Action | Touch |
| --- | --- |
| Steer left / right | **Rotate the device like a steering wheel** |
| Climb / dive | **Pull the top edge toward you / push it away**, like a flight stick. *Invert Y* swaps this. |
| Steer with your thumb (optional) | Drag on the left half of the screen. While your thumb is down it overrides tilt. |
| Boost / Brake / Perk | The round buttons at the bottom right |
| Pause | **II** at the top centre |
| Menus | Tap. Racer cards and garage parts need two taps (select, then confirm). **‹ Back** goes back. |

Tilt details:
- **Centring:** tilt re-centres to however you are holding the device during the countdown, and again whenever you resume from pause. Hold it comfortably at GO.
- **Indicator:** the dashed "TILT" ring at the bottom left shows your current tilt.
- **Settings:** *Touch steering* switches between **TILT** and **STICK** (thumb stick only). *Tilt sensitivity* ranges from 50% to 200%.
- **Portrait or landscape:** tilt works either way. On Android the screen orientation is locked during a race where the browser allows it; on iOS, turn on Rotation Lock.
- **iPhone/iPad:** Safari asks for motion access when you start the first race. If it's denied or unavailable, the game falls back to the thumb stick.

Motion sensors only work on **https://** pages. To test on a phone, run the line below and open the printed `https://<your-ip>:5173` address from a phone on the same Wi-Fi. Accept the self-signed certificate warning.

```bash
npm run dev:mobile
```

How it adapts to the screen:
- Landscape is the best way to play, but portrait works too. The camera widens its view on tall screens, and the HUD rearranges around your thumbs.
- Menus scroll when they don't fit, and racer cards swipe sideways.
- Layouts adapt from small phones (about 360 px wide) up to tablets and desktop, and avoid notches and safe areas.
- On a phone or tablet's first launch, graphics start on **Low**.

Checked in emulated iPhone 13 (portrait and landscape) and iPad (portrait and landscape) at 1280×800. Tilt was tested with simulated orientation events, and the tilt maths has unit tests (`test/tilt.test.ts`).

## The game

**Racers.** Each racer has a ship class and a perk:

| Racer | Ship | Perk |
| --- | --- | --- |
| Vex "Rustbucket" Okoro | Scrapper | Salvage Magnet: pulls in salvage pods and adds bonus credits |
| Nyla Sorn | Phantom | Slipstream: drafting behind a rival charges boost fast |
| Grokk Mar-Tuul | Hauler | Ram Plow: smashes small debris instead of taking damage |
| K-7 "Kay" | Drone | Ghost Line: shows the optimal racing line for a few seconds |

**Track 01 sections:**
- Launch Straight.
- Shard Rapids: a dense debris field.
- The Hull Tunnel, through a burning dreadnought. Three black boxes are hidden here.
- The Veil: the nebula, with low visibility and HUD flicker.
- Ion Rail: boost pads.
- Reactor Core. The inner lane is a shortcut, but radiation drains your hull.

**Track 02 sections (Titan's Fall):**
- Through the *Sovereign*: right after the start, the track flies between the two burning halves of a dreadnought broken in two. A second, the *Unbroken Oath*, comes later in the lap.
- Hull Shatter: a field of hull plates and girders.
- Gun Deck: a battleship's flank runs beside the track, and its cannon barrels lie across the tube. Weave over and under them.
- Hangar Bay, through a carrier's flight deck. Three captain's logs are hidden here.
- Comet Tail: boost pads inside the icy tail of a passing comet.
- Drive Core: a breached hyperdrive core. The inner lane is a shortcut, but radiation drains your hull.

**Track 03 sections (Jadeheart Siege):**
- The battle never stops:
  - Two fleets of capital ships trade turbolaser fire, beams and missile salvos overhead.
  - Fighters dogfight beside the track.
  - Stray shots streak across the course.
  - Explosions close to you shake the camera.
  - Lightning flickers on the planet.
- Flak Field: fresh wreckage with flak bursting around it.
- Crossfire: laser batteries fire beams straight across the track. A beam glows thin while it charges, then fires for about a second. It only hurts while it's firing, so time it or dodge it.
- Cloud Skim: a dive into the planet's green cloud tops, with low visibility and lightning.
- Frigate Breach, through a frigate being shot apart. Three distress beacons are hidden here.
- Ring Run: boost pads through the planet's ring of ice and rock.
- The *Iron Psalm*: just before the line, you fly between the halves of a cruiser that was cut in two.

Pick a track from **Race → Choose your track**. The background flies through whichever track you have selected.

You must pass through the gates. Each missed gate adds +2s.

**Flying through debris.** The game aims for arcade flow, so crashes should feel like your own mistake:
- **Racing line:** most debris frames the path between gates. Some pieces sit in the lane to weave around, and Shard Rapids is the dense one.
- **Scrapes vs crashes:** hit boxes are a little smaller than the rocks look. Clipping the edge of a rock is a *scrape*: small damage, and you keep most of your speed. Only a solid hit slows you hard.
- **Grace period:** after any hit your ship blinks and can't be hit again for 0.8 s, so you can't chain-crash.
- **Near misses:** passing close without touching gives a **NEAR MISS** and boost charge. Chains add up to a ×combo.
- **Steering assist** (Settings, on by default): a gentle nudge away from debris you're about to clip. You can still hit things if you steer into them.
- **Tuning:** all values live in `FLIGHT` in `src/game/race.ts`. `test/difficulty.test.ts` races simulated human-like pilots to keep the balance fair.

**Garage.** Upgrade lines for Engine, Thrusters, Armor, Boost Cell and Nanites, each with tiers I–III. Specials: Shield Mk II and Rad Plating, which cuts the reactor drain.

**Missions.** Progress only counts on the mission's own track.
- Track 01: Black Box Hunt, Scavenger, Clean Run, Hot Lap.
- Track 02: Captain's Logs (recover all 3), Gun Runner (finish without a single hit in the Gun Deck), Comet Rider (12 boost pads in one race), Titan Slayer (win on Titan's Fall).
- Track 03: Distress Calls (recover all 3 beacons), Beam Dancer (finish without a hit in the Crossfire), Danger Close (15 near misses in one race), Siege Breaker (win on Jadeheart Siege).

Rewards pay out once.

**Prizes.** 1st–4th pay ₡5000 / 3000 / 1500 / 250, plus ₡60 per salvage pod.

## Code layout

```
src/
  core/      input (keyboard + Gamepad API), procedural Web Audio, save format + migration, rng
  data/      racers, parts, missions, tracks (control points, sections, theme, wrecks)  (pure data)
  game/      track spline model, race simulation, AI pilots, ship stats, economy, missions  (pure, no DOM/three)
  render/    three.js world, ship meshes (extruded from the concept silhouettes and textured with the painted art), skies and themes, titan wrecks, comets, the background battle, effects
  ui/        DOM menus / garage / HUD, focus navigation for pad + mouse
  platform/  Platform interface: web (localStorage) and desktop (Electron bridge → Steam)
  main.ts    app state machine and frame loop
electron/    main process, preload bridge, Steamworks stub
test/        Vitest suites
docs/        concept art and the original build prompt
```

Design notes:
- **Simulation is separate from rendering.** The race runs at a fixed 120 Hz step in track-local coordinates: distance along the spline, plus lateral and vertical offsets inside the tube. Rendering interpolates between steps. The whole race (AI included) runs headless in Node, and the tests run complete 4-ship races that way.
- **The platform layer is the only thing that knows about Steam.** Game code calls `platform.save`, `platform.achievements` and `platform.info` only.
- **Steam Deck target:** 1280×800 at 60 fps. Quality presets (low/medium/high) scale bloom, debris count and pixel ratio. A resolution-scale slider is included.

## Path to Steam

What exists today:
- An Electron wrapper (`electron/main.cjs`) loads `dist/`.
- The save file is written atomically to the OS user-data folder.
- Fullscreen and quit are wired.
- Achievements route through `electron/steam.cjs`.

Remaining steps:

1. **Steamworks.** `npm i steamworks.js`, then run with `STEAM_APP_ID=480` (Spacewar) to test. `steam.cjs` already initialises it, enables the overlay and forwards achievements. Create the ten achievements in Steamworks with the IDs in `src/platform/types.ts` (`FIRST_FINISH`, `FIRST_WIN`, `FIRST_PART`, `CLEAN_RACE`, `ALL_MISSIONS`, `TITAN_SLAYER`, `ALL_TITAN_MISSIONS`, `SIEGE_BREAKER`, `ALL_SIEGE_MISSIONS`, `FULL_UPGRADE`).
2. **Steam Cloud.** Use Auto-Cloud on `save.json` in the app's userData folder. No code changes are needed.
3. **Packaging.** Add electron-builder (or Electron Forge). Ship Windows x64 and Linux x64 builds, plus macOS if wanted, and upload them with SteamPipe depots.
4. **Steam Input.** Publish a default controller config: gamepad template, A=boost, B=brake, Y=perk. The game reads the standard Gamepad API layout, which Steam Input provides.
5. **Steam Deck verification:**
   - It starts at 1280×800, all UI is navigable with the pad, and text is at least 9px at 800p.
   - Prompts show pad glyphs.
   - It pauses on focus loss and suspend.
   - Test on the Deck with the "low" preset.
6. **Store assets:** capsules, screenshots and a trailer. `docs/concept/` has key art to start from.

## Status

**Done.** Playable in the browser:
- Three tracks with all sections, a track select screen, 4 racers with perks, and AI opponents.
- Garage with persistent upgrades, 12 missions (4 per track), results and prizes.
- Saves with versioned migration, settings, gamepad and keyboard input, procedural music and SFX, and achievements.
- Unit tests.

**Stubbed:**
- Steamworks calls, which are no-ops until `steamworks.js` is installed and `STEAM_APP_ID` is set.
- Electron packaging.

**Next ideas:**
- More tracks (other battle sites). A new track is a `TrackDef` in `src/data/` added to `TRACKS`; `test/difficulty.test.ts` checks every track's balance automatically.
- Ghost replays.
- Split-screen.
- Cosmetic paint and patina options.
- Online leaderboards via Steam.
