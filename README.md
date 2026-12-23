# SpaceWasters: Wreck Racing

Anti-gravity racing through the wreckage of old space battles. The fleets that left the wrecks behind call the people who race them **wasters**. The racers took the name. Buy your way into the **Veil Championship** one circuit at a time, race wrecks for prize money and parts, and piece together what really happened at the Battle of Lyra's Veil.
The whole Veil Championship campaign is playable: ten circuits on ten tracks, four racers, and online races for up to 8. (The game was called SpaceWaste Racer until December 2026. Saves from that version still load.)
- **Track 01: The Veil Graveyard.** A 3-lap circuit through the graveyard of the Battle of Lyra's Veil, beside a purple-and-pink nebula.
- **Track 02: Titan's Fall.** A 3-lap circuit through dreadnoughts blown apart in battle, under a gold-dust star field with comets passing overhead.
- **Track 03: Jadeheart Siege.** A 3-lap circuit in orbit of a giant green gas giant, while two fleets fight a live battle all around the race.
- **Track 04: Ashfall Belt.** A 3-lap circuit through Mining Ring 9, where the Veil's wrecks are broken up: ore-conveyor tunnels, crusher gates that slam shut, an ash storm that blows you off line and blinds your sensors, under a red sun.
- **Track 05: Corvane Station.** A 3-lap circuit round the Coalition 7th Fleet's home anchorage, above a blue ocean world: docking spines, a hangar run through turning blast doors, tractor beams that drag you toward the wall, the Admiralty Archive, a picket line and the launch catapult.
- **Track 06: Thrask Minor.** A 3-lap circuit over Grokk's heavyworld, home of the Clan Marr hauler yards. **Iron Haulers only**: everyone, you included, races a Hauler. The track keeps splitting: four forks, ten routes between divider walls, some short and risky (a scrap-choked slipway, the low, heavy-air Skim, the Hall of Names), some long and clear. The locals shove. It pays the biggest purse yet (×2.5).
- **Track 07: Cinder Crown Forge.** The biggest course yet: a 3-lap circuit through a burning titan towed into the corona of Lyra B, under a ring of girders the size of a moon. Fly the titan's ribcage, thread the Crown Rings' irises, hide from solar flares behind armour plates, run the Molten Heart and break out through the corona. **Scrapper country**: the forge crews fly Scrap Comets, and the forge **pays in parts**, not money.
- **Track 08: The Silent Choir.** A 3-lap circuit through a graveyard of 39 abandoned military interceptors, still networked to a command ship that died at the Veil, under a blue nebula. Their crews are gone and their engines are silent, but their targeting is alive: the moment you enter, 39 sets of targeting lights turn toward you. Pass the parked Final Formation, dodge the gun locks in the Killing Gallery, fly the flagship's Hollow Cathedral, ride the carrier wave through the Choir Rings and survive Dead Command Straight, where Node 0 wakes and every gun fires at once. The grid is a wing of Echo Drones, and the guns shoot them first.
- **Track 09: Halcyon Yards.** *They built the weapons that destroyed the galaxy. Now race through the factory that's still making them.* The longest lap in the Championship, the second-to-last circuit, and the richest purse (×3, plus a ₡3,000 bonus for every finisher). Halcyon's shipyard over an ocean world is alive, enormous and still building warships for whoever pays most, and it doesn't stop for the race: cranes swing engine blocks over the track, welding arms sweep beams across it, new engines fire plasma down the test row, and at the end of every lap a warship launches over the final checkpoint. No asteroids: everything that can hit you is machinery.
- **Track 10: The Veil Heart.** *Twelve years ago, the first shot started the war. Tonight, the last race decides who owns the Veil.* The championship final, back where the war began, in the Lyra Nebula: a giant circular battlefield, the dead Coalition and Thrask lines in a ring round a pulsing violet energy core. Three laps, the longest lap of all, the biggest purse (×4, ₡20,000 for a win) and a ₡5,000 finish bonus. It combines the Championship's challenges (wreck fields, a gun line, a fork, a tunnel), but its own identity is the Heart: it **pulses on a schedule you can learn** (every 15 s on lap 1, 12 s on lap 2, 9 s on the final lap, always with a 3-second warning on the HUD and a ring drawing in round the core), and the battlefield remembers: from lap 2 ghost fire replays the first volley a beat after every pulse. Every ability charges twice a lap here, so all four ships can win it their own way. On the final lap the music fades, a broken transmission from the battle plays, the great wrecks light up one by one, and at the end of the Battle Line the Heart wakes: one huge pulse, and the race finishes in violet light.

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
| `npm run build:site` | Type-check plus production build into `site/`, the copy the web host serves |
| `npm run dev:demo` | The dev server running the free demo edition (see The free demo below) |
| `npm run build:demo` | The demo built into `dist-demo/` and packed as two zips in `release/demo/` |
| `npm run build:site:demo` | The demo built into `site/`, for launch day |
| `npm run preview` | Serve the production build |
| `npm test` | Vitest unit tests: economy, accomplishments, campaign, save migration, tilt maths, boost, full AI races, and flight-difficulty balance |
| `npm run desktop` | Build, then launch in Electron (the desktop/Steam wrapper) |
| `npm run dist:win` | Windows x64 Steam build in `release/win-unpacked/` (run it on Windows) |
| `npm run dist:linux` | Linux x64 / Steam Deck build in `release/linux-unpacked/` (run it on Linux) |
| `npm run dist:demo:win`, `dist:demo:linux` | The same desktop builds of the demo, in `release/demo-desktop/` (for a Steam demo) |

### Web hosting

The hosted game (Shadw) runs no install or build commands. It serves the prebuilt files in `site/` as they are: `fluid.json` points at that folder and `vercel.json` sets empty install and build commands. After changing the game, run `npm run build:site` and commit `site/` with the change, or the site keeps serving the old build.

The page carries a tab icon, a home-screen icon and web manifest, and a link preview (`og:` tags) for when the link is shared. These files live in `public/` (`icon.svg`, the PNG icons, `manifest.webmanifest`, `og.jpg`). The preview's absolute URLs in `index.html` point at `spacewastelandracer.shadw.app`; change them if the game moves. The version on the title screen and in the credits comes from `package.json`.

### The free demo

On Steam launch day the browser version becomes a free demo (the plan, $9.99 with 20% off for the first two weeks, is in [`docs/PRICING.md`](docs/PRICING.md)). The demo is the same game with the campaign held to **circuits 1 and 2** (about an hour) and Quick Race to **their two tracks**. **Online races stay open on all ten tracks**: they fly stock ships and pay no credits, so they give away nothing the campaign sells, and browser players keep the shared rooms full for Steam players. The cut lives in `src/edition.ts`; a build made with `--mode demo` (`.env.demo` sets `VITE_DEMO=1`) is the demo, any other build is the full game.

- **What the player sees.** A FREE DEMO sticker on the title (and in the version corner). On the campaign map circuits 3 to 10 read FULL GAME, and so do Quick Race's tracks 3 to 10 ("race it online in the demo"), the Hangar's three ships earned after circuit 2, and those tracks' accomplishments. Selecting one of them, or **Title › Full game**, opens a screen with what the demo holds, what the full game adds (nothing of the story past circuit 2), how to take a save across (Settings › Save data › Export save, then Import save in the full game) and a **Wishlist on Steam** button. Claiming circuit 2 says the demo ends there.
- **The store link.** `STORE_PAGE` in `src/edition.ts` holds the store page's address; set it the day the Coming Soon page goes public. From then on the demo's button opens it, and the full browser version gets a **Wishlist on Steam** title button that also warns web players the site becomes a demo at launch and how to export their save (the desktop build never shows it). `VITE_STEAM_URL` at build time overrides it. Without either, the demo's button reads "Coming soon to Steam" and does nothing.
- **Saves are never cut down.** A save from the full browser version keeps all of its progress in the demo; the demo just won't race past circuit 2 or on tracks 3 to 10. Exported, it carries everything into the full game.
- **The zips.** `npm run build:demo` writes `release/demo/SpaceWasters-Demo-<version>-shadw.zip` (`fluid.json`, `vercel.json` and `site/`: the same layout Shadw deploys from this repository) and `SpaceWasters-Demo-<version>-web.zip` (the files alone, `index.html` at the top, for any static host). The packer (`tools/demo/zip.mjs`) needs nothing installed, gives the same bytes for the same build, and refuses a build that isn't the demo.
- **Launch day.** The committed `site/` is the full game, and Shadw redeploys it from `main`, so a merge would put the full game back over an uploaded zip. To make the switch stick, run `npm run build:site:demo` and commit `site/`. From then on, build the site that way.
- **A Steam demo** (optional, after launch: Next Fest is out, see [`docs/LAUNCH.md`](docs/LAUNCH.md)). Create the demo in Steamworks (it gets its own App ID), build it with `npm run dist:demo:win` on Windows and `npm run dist:demo:linux` on Linux, and upload `release/demo-desktop/win-unpacked` and `linux-unpacked` to its depots. Steam gives the game the demo's App ID when it starts it; to test outside Steam set `STEAM_APP_ID` to it. Steam features run against that App ID, so achievements, leaderboards and Cloud saves work in the demo only as far as they are set up for the demo app. The Linux demo build was packaged and checked to hold the demo, but not run (the build machine has no GPU).
- **Trying the desktop demo on a PC**, no tools needed: on GitHub, Actions › Desktop builds › Run workflow, pick the branch and **demo**, and when it finishes download **SpaceWasters-Demo-windows-x64** (or `-linux-x64`) from the run's Artifacts. Unzip it anywhere and run `SpaceWasters.exe` (Linux: `spacewasters --no-sandbox`). The build isn't code-signed, so Windows SmartScreen asks first (More info › Run anyway). With no App ID set yet it runs without Steam, which is fine for testing the game. F3 shows the frame rate and, under it, the graphics chip drawing the game; the log is `%APPDATA%\SpaceWasters\logs\main.log` (Linux: `~/.config/SpaceWasters/logs/main.log`), and its `[gpu]` line lists the chips and which one is in use. NVIDIA's performance overlay often shows N/A for the frame rate of Chromium-based apps like this one, so go by F3. **Laptops with two graphics chips:** the game asks for the faster one. If F3 still names the built-in chip (Intel, or AMD Radeon(TM) Graphics), set it by hand in Windows Settings › System › Display › Graphics: add `SpaceWasters.exe` as a desktop app (Browse), set its graphics preference to High performance, and restart the game. That setting belongs to the exe's folder, so an unzipped copy elsewhere starts without it.

Dev helpers:
- `?laps=1` in the URL runs a short race.
- `F3` (or the pad's **View/Back** button) toggles the debug overlay (fps, draw calls, triangles, the resolution and the graphics card's time per frame, and the graphics chip drawing the game; see [Graphics](#graphics)).

## Controls

Throttle is always on. Ships auto-accelerate, and you fly them: the stick turns the nose (yaw and pitch) and the ship goes where it points. You also control braking, boost and your racer's ability.

| Action | Keyboard | Gamepad (standard / Steam Deck) |
| --- | --- | --- |
| Turn the nose (left/right, climb/dive) | WASD / Arrows | Left stick / D-pad |
| Brake | Space | LT or B |
| Boost | Shift, or hold the left mouse button | A, RB or RT |
| Racer ability (once per lap) | E, or the right mouse button | Y or LB |
| Pause | Esc | Start |
| Menus | Arrows + Enter / Esc, or mouse | D-pad/stick + A / B |

Every control is also listed in the game: **Settings › Controls**, with the column for the device you're using highlighted. The keys and buttons above are the defaults: they can all be changed there (see [Changing the keys and buttons](#changing-the-keys-and-buttons)). Before your first Quick Race a **How to play** card shows the controls for your device (campaign pilots get the same in the campaign's explainer cards).

On-screen button prompts switch to whichever device you used last. Controllers **rumble** on hits, scrapes, bumps, wall contact and near misses (and phones vibrate); turn it off with **Vibration** in Settings. The boost meter shows its keys.

**Boost** burns the bar in about 2.5 s. It refills slowly by itself (about 22 s from empty), and faster from gates, boost pads and near misses. It needs a little charge to start (no flickering on an empty bar). Pressing boost when the bar is too low flashes the meter red with **EMPTY** and plays a short buzz, so it's clear why nothing happened.

### Phones and tablets

The game runs in mobile browsers. Touch controls appear automatically when you touch the screen. You steer by **tilting the device**. The thumb stick is optional.

| Action | Touch |
| --- | --- |
| Steer left / right | **Rotate the device like a steering wheel** |
| Climb / dive | **Pull the top edge toward you / push it away**, like a flight stick. *Invert Y* swaps this. |
| Steer with your thumb (optional) | Drag on the left half of the screen. While your thumb is down it overrides tilt. |
| Boost / Brake / Ability | The round buttons at the bottom right. The ability button shows your ability, pulses when it's ready and dims once used this lap. |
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

Checked in emulated iPhone 13 (portrait and landscape), iPhone SE (portrait) and iPad (portrait and landscape) at 1280×800. Tilt was tested with simulated orientation events, and the tilt maths has unit tests (`test/tilt.test.ts`).

### Changing the keys and buttons

**Settings › Controls** has a row for each action (Turn left, Turn right, Climb, Dive, Brake, Boost, Ability) with its keys and its controller buttons. The column for the device you used last is the one you change.

- Pick a row, pick one of its keys (← → moves between them, or click it), press **Enter** or **A**, then press the new key or button. **+** adds another, up to three for each action.
- While it waits: **Esc** or **Start** cancels, **Backspace**, **Delete** or **View** (or **Take it off**) removes that key.
- A key that already belongs to another action moves over to this one. If it was that action's only key, the two swap, so no action is ever left without one. The last key of an action can't be taken off.
- Esc, Tab, the F-keys and the Windows key, and Start, View and the Guide button stay as they are, for pausing and the menus. The menus keep their own keys (arrows, Enter, Esc; D-pad or stick, A, B). The mouse buttons and the touch controls don't change.
- **Reset keys** and **Reset buttons** put the defaults back.
- Key names follow your keyboard layout where the browser reports it (Chromium browsers such as Chrome and Edge); elsewhere a key is named by its place on a US keyboard.

The boost meter, the How to play card and the campaign's explainer cards show your own keys. The bindings are kept in the save and in Steam Cloud. The rules are tested in `test/bindings.test.ts`.

### Accessibility

**Settings › Accessibility** gathers what makes the game easier to take in. Every change shows at once.

- **Text size:** Standard, Large (+15%) or Largest (+30%), for every text in the menus, the HUD and the cut-scene captions. Checked at Largest on 20 screens at 1280×800 (menus, campaign, results, the race HUD, a cut-scene caption) and on the busiest at 1920×1080: no text is cut off. A few screens that fitted now scroll (the championship map, Choose Your People), the button prompts stay clear of them, and the hangar's ship preview shrinks a little so its notes fit.
- **Reduce flashing:** explosions, lightning, flak, the bomb, the Veil Heart's pulse, the gate and finish flashes and the cut-scenes' full-screen flashes are dimmed to about a third and no longer flicker, and no light blinks faster than twice a second (warning lights, a crusher closing, the EMP's static). Until it is turned on or the Accessibility page has been opened, the title screen shows a **Photosensitivity warning** for the first three races; selecting it turns Reduce flashing on.
- **Colour-blind signals:** lights whose meaning is in their colour alone (go, closing, shut: the Ashfall crushers, the Halcyon launch lights and checkpoint, the Cinder Crown's flare warnings) turn blue, yellow and vermilion instead of green, amber and red. These stay apart with every common colour-vision deficiency. The rivals on the minimap are labelled with their place, so they no longer depend on colour either.
- **Camera shake**, **Steering assist**, **Corner calls** and **Race speed** are here as well as in Settings, and **Controls** opens the page above.

The comfort settings are tested in `test/accessibility.test.ts`.

### Graphics

**Settings › Graphics quality** has four presets; **Settings › Resolution** sets how sharp the picture is drawn.

- **Low:** no bloom or edge smoothing, fewer particles and debris, a 512-pixel sky; the textured walls go without their bump maps and the rocks keep their plain faces. For older laptops and the Steam Deck (its first launch picks Low).
- **Medium** (the default): bloom at half size, plated hull detail, cratered rock, more debris; the textured walls go without their bump maps, as on Low.
- **High:** full-size bloom, the most debris of the first three, high-DPI screens drawn at up to twice the pixels, and the textured walls at twice the texture resolution, with their bump maps.
- **Ultra** (1.18.0), for fast graphics cards:
  - 4× multisampled edges through the bloom chain (on the other presets bloom draws the scene without them);
  - ambient occlusion: the creases of hulls, the seams between plates and the undersides of debris darken where light can't reach. The solid parts of the scene are drawn first, the occlusion is worked out from them and multiplied in, and the glows, beams, rings and particles are drawn over it afterwards, so they stay as bright as on High and cast no dark halos (`src/render/ultraAo.ts`);
  - a 2048-pixel sky; 6,500 pieces of loose debris instead of High's 4,000 (half of each on Halcyon Yards and the Veil Heart); 1,200 motes of gold dust and 6 comets where a track has them, against 700 and 4; denser exhaust and boost trails; about 40% more surface detail on the capital ships; and the ships' fine detail kept about 60% farther from the camera.

  Cut-scenes and mentor rooms are built as on High and drawn with Ultra's edges and occlusion. The price is on the
  processor as well as the graphics card: the solid parts are drawn twice (once for the picture, once for the
  occlusion's depth and normals), so F3's draw calls come to about 1.6 times High's and its triangles to twice
  (1,005 calls and 694k triangles against 614 and 340k, on one frozen moment of a Track 10 race), before Ultra's
  extra debris.
- **Resolution: AUTO** (the default) follows the graphics card **both ways**. If a frame takes longer than the screen allows, it lowers the resolution in 5% steps, down to 50%. If the card has time to spare, it raises it above the screen's own (supersampling: smoother edges and finer plating and greebles), until the card is about three-quarters busy. It goes up to two pixels drawn for every pixel the system lays out: 200% on a screen at 100% display scaling, 130% on a laptop screen scaled to 150%. It aims for the screen's refresh rate, at least 60 fps and at most 144: past 144, a sharper picture is worth more than frames the eye can't use. It reads the refresh rate from how quickly frames can come, and keeps the highest reading of the last half minute. In a busy stretch where the game runs slower than the screen, the quickest frames only show the game's own speed, so the aim doesn't drop with them (before 1.21.1, a 240 Hz screen briefly read as 120 Hz). While frames are on time, it steers by how long the graphics card takes over a frame where the browser reports it (`EXT_disjoint_timer_query_webgl2`), and by frame times where it doesn't. A step up that makes frames late is taken back and tried again after 1 minute, then 2, 4, 8 and every 10 minutes, so a card with nothing to spare isn't made to stutter over and over. When frames come late, it tests rather than trusting the card's timer, which can be wrong either way. The timer counts the card's idle gaps while the processor catches up: on a 240 Hz laptop with an RTX 5070 Ti it read up to 6.1 ms of the 6.9 allowed while NVIDIA's overlay showed the card 21–29% busy. And it misses work that built-in laptop graphics share with the processor: on an Iris Xe laptop, before 1.22.0, Low climbed to 115% and ran 41–49 fps while the timer read about 11 ms of the 16.7 allowed. So it drops a step for about a second, goes back for another second, and keeps the step only if frames came quicker during it than on both sides of it. The step is 5% when frames are a little late and bigger the further behind they are. On a 60 Hz screen, a frame that misses a refresh waits for the next one, so at 30 fps a small step shows no gain until a frame's work fits in one refresh again. In 1.25.1, the Iris Xe laptop on Medium held 75% at about 30 fps that way, where it had run 47–56 fps at 50%. While frames run under two-thirds of the aim, each try that shows no gain makes the next one deeper. After a big step down, once frames are on time again, it tries the scales it skipped one at a time and keeps each one that stays on time. Menus, cut-scenes and races each keep their own AUTO resolution, because a light menu lets it climb far higher than a race can hold. A race starts at the resolution the last race ended at (the screen's own for the first), and during the intro and countdown AUTO may lower it but not raise it. A race's load changes from second to second (draw calls went from about 600 to 1,800 within a lap of Track 07), so a step compared only with the moment before it is fooled whenever the track gets lighter just then. Before 1.25.1, that took the 240 Hz laptop to its 50% floor on Ultra and held it there: a softer picture at the same 106–167 fps, because the processor, not the card, set the pace. A step down that doesn't help means the processor is the limit: the resolution stays, and it tries again in 20 seconds. Below the screen's own resolution, it also tries a step back up for two seconds and keeps it if frames come no slower; a step up that costs time waits 10 seconds before the next try, then 20, 40, and at most 80. While frames are late it doesn't go past the screen's own resolution. On phones, tablets and the Steam Deck it never goes past the screen's own resolution, to save battery. The controller is `src/render/autoRes.ts`, tested in `test/autoRes.test.ts`.
- **A lighter preset, when AUTO can do no more** (1.22.0). If a race runs under 55 fps and later than the screen allows, and AUTO can't help (the resolution is at 50% already, or a step down didn't speed frames up), for 20 seconds of racing, a note says so: "Running slow on ULTRA · pause to switch to HIGH". The pause menu then offers **Switch to High** and **Keep Ultra** above the usual buttons, and Settings shows a line under the list. Keep is remembered in the save and that preset isn't suggested again. A switch starts the count again, so a card that is still slow on High is offered Medium later. The time comes back down as fast while the game keeps up, so it takes a race that is slow most of the time, not one heavy moment. Nothing is suggested on Low, with a fixed resolution, or in online races. A preset change builds the track on screen again at once, debris, rocks and wall textures included (1.24.0: before, the track you were on kept the world of the preset it was first built with until you raced a different one, so the switch only lightened the bloom, edges and resolution).
- **Resolution: 50% to 100%** fixes it instead. ◀ from AUTO goes to 100%, ▶ from 100% to AUTO. Saves from before 1.18.0 get AUTO only if they had never moved the old Resolution scale off 100%.

**F3** shows, under the frame rate, the resolution (`RES 140% auto  1.40x`: the scale and the pixels drawn per screen pixel), the screen's refresh rate and the frame rate AUTO aims for, and the graphics card's time per frame (`GPU time 3.2 ms`, or n/a where the browser doesn't report it), then the graphics chip.

## The game

**Campaign: The Veil Championship.** The main mode. The first time you open it you **choose your people**: the Ashfall Belt Union, the Coalition 7th Fleet, the Thrask Hegemony or the Choir. Your people give you your perk, a mentor (Vex, Nyla, Grokk or K-7), a home ship (+1 to every stat when you fly it) and your side of the story. A cut-scene of about 74 seconds then shows the Battle of Lyra's Veil twelve years ago, captioned your people's way and shot in long, slow camera moves so there is time to read each line while its scene plays: two fleets of detailed capital ships (Coalition cruisers either side of the carrier Dauntless, armoured Thrask dreadnoughts either side of the Unbroken Oath), a sky full of flak, and the Thrask torpedo whose blast breaks the flagship Dauntless in two. Five quick cards explain wreck racing, the controls for your device, earning, winning ships, and buying in. Both can be skipped and replayed.
- **Circuit cut-scenes.** Every circuit opens with its own cut-scene, paced like the opening one: every line stays up long enough to read however your people tell it, over slow camera moves that keep the scene playing under the words. Circuits 1 to 3 have *The Claim*, *Names on the Hulls* and *Standing Order* (about 65 seconds each). Circuit 10's, *The First Shot* (about 81 seconds): the battlefield of Lyra's Veil twelve years on, the two battle lines rebuilt exactly where the opening cut-scene put them but dead and tilted in a ring of wreckage; the opening's standoff angle with a ghost of the first volley; the Veil Heart where the talks were, the Dauntless's torn-off bridge turning inside it with Node 0 singing under its floor; a pulse that lights the great wrecks one by one; four racers diving in; and a great pulse over **CIRCUIT 10 · CHAMPIONSHIP FINAL**. **Win the final and the story ends** with *Who Fired First* (about 111 seconds, replayable from the circuit screen once seen): the champion and the Court's tug fly into the Heart, Node 0's log (**ORDER: FIRE · ALL UNITS · BOTH FLEETS · SIGNED: HDS FIELD SUPPORT · HUMAN INPUT: NONE**), the volley replayed across the whole field, the log going out on the open channel, K-7's one note and the Heart going dark; about twenty seconds where your own people hear it (Ring 9's union hall, the reopened court-martial at Corvane, the Hall of Names, or the Choir's red eyes turning blue); then **your own ship, in your colours, flies alone through the formation from the opening cut-scene**, past where the battle line stood, and out into open space. CHAMPION OF THE VEIL. THE END. Each people tells parts of it its own way. Circuit 9's, *The Launch* (about 80 seconds): Halcyon Yards over its ocean world, warships creeping down the assembly line, batch-7 fire-control crates split between a Coalition tug and a Thrask one (**SOLD TO: BOTH**), the pack chased through the works under a swinging crane, past a welding arm and between two engines firing on test, then out of a construction tunnel beside the warship they have raced alongside all lap: its engines light, the gantries swing clear, warning lights flash, the clamps close the corridor, the leaders burst through the green **FINAL CHECKPOINT** under its belly, the last hauler is shut out (**CORRIDOR CLOSED**), and the warship lifts into open space. Circuit 8's, *The First Volley* (about 82 seconds), shows who really shot first at the Veil: forty interceptors in formation, guns safed, beside the flagship; Node 0 sends an order **signed by a key, not by a person**; thirty-nine turn and fire with no hands on the sticks, and one, CH-07, does not; the Thrask fleet replies, and the war begins. Then the same flagship today, dead in the graveyard, and a race of drones where a gun locks on and shoots one down. Circuit 7's, *Long Hooks* (about 79 seconds): the burning Cinder Crown under the forge ring, a dark titan towed into the star by three tugs, the Halcyon courier's **DISPOSAL CONTRACT · PAID IN FULL**, the crews' pay (an engine bell, plating, cells) floating over to a Scrap Comet, a flare wave sweeping past a racer hiding behind a plate, then **a Tow Hook pass**: Vex harpoons Aurelian's gold Phantom, rides the cable as it reels in, swings out and slingshots past, and the grid pours through the forge rings. Circuit 6's, *Heavy Iron* (about 77 seconds), is a look into Grokk's world and where it sat in the war: Thrask Minor's crushing air, the Clan Marr yards with haulers on the slipways, a grey convoy of drafted haulers leaving for a Hegemony warship, a twenty-two-year-old Grokk waiting in an unarmed tug while the guns flash far off, three days of towing lifeboats out of the wreck (blue ones and red ones on the same line), the Hall of Names and the inquiry's finding, a Halcyon courier loading crates into a Hegemony hull under a sealed appendix, and the locals shoving each other through the clan's green gates. Circuit 5's, *The Inquiry* (about 66 seconds), gives the backstory of the Veil inquiry: Corvane Station over its ocean world, the fleet at anchor with half its berths empty, the Admiralty Archive going dark one day at a time, Nyla's Phantom alone on a pad under the finding that blamed her, a Halcyon courier loading forty humming crates at Hangar 3, the annex door coming down, *sealed 99 years*, then the honour guard's pink Phantoms thrown off the launch catapult and the grid coming through the gates with Nyla in front. Circuit 4 opens with *Ring Nine* (about 64 seconds), the first time you enter it: the ring turning in the ash, wreck salvage riding Line 4 into a Thrask crusher, a dock stacked with humming fire-control core crates, a white-and-gold Halcyon courier taking them away, the salvage exchange going up in flames as the ash storm rolls in, and the race gates lighting up into the ring. It's captioned your people's way, too. Replay it from the circuit screen.
- **Who shot first, from every seat.** The first time you open a circuit with a people, you see the minute the war began from inside one of your own people's ships, and only yours: Nyla's cockpit (*Guns Safe*), Admiral Tuvak's bridge and Grokk's tow (*Flag of Parley*), the harmony band where CH-07 holds (*The Note*), or Vex on Ring 9, three systems away (*Three Systems Away*). Switch people and you see theirs. Who signed the order stays hidden until circuit 8. Claim circuit 7 and *Field Support, 02:10* shows Halcyon at work four hours before the talks. Both replay from the menus.
- **Ten circuits**, each a wreck site with an entry fee paid to the Veil Court (free, ₡4,000, ₡8,000, then rising to ₡45,000 for the final). Every circuit has its own track; the final is Track 10, The Veil Heart.
- **A different grid on every circuit:** 6 to 8 rivals plus you. Some legends race, and so do the crews who live there: Ring 9 riggers on the Ashfall Belt, Coalition patrol pilots at Jadeheart, a Halcyon works driver from circuit 3, and at Corvane Station the honour guard: five of the eight on the grid fly the Pink Phantom. At the Silent Choir it's K-7's own wing: Nine, Twelve and five Choir sisters (LYRE, CANTOR, PSALTER, VIGIL, HUSH), all in Echo Drones, and the guns lock onto them first. At the Veil Heart it's all four legends (Vex, Nyla, Grokk and K-7) with Aurelian, TALLY, OATH (Vesh Tuvak, the admiral's granddaughter) and the Choir's PSALTER. At Halcyon Yards it's Halcyon's works team (Aurelian, the test pilot GILT, the gantry tug TONNAGE in an Iron Hauler, and TALLY, a factory-core mind in an Echo Drone) against Nyla, Vex, K-7 and CHIT, a Belt welder off the night shift. At Cinder Crown Forge it's the forge crews (WELD, SPARKS, SOOT and TINDER, plus Moth and Rivet), all in Scrap Comets, with Halcyon's works pilot Aurelian the only Phantom. On Thrask Minor it's the local scrap-iron haulers: every hull on the grid is an Iron Hauler, each in its own clan's paint and setup, and they lean on each other (and you) into the debris. Each circuit screen shows who's **on the grid**, and the buy-in screen says who the new faces are. Quick Race uses the same grid for each track. The standings compact on phones (the top two, then you and whoever is either side of you).
- **Claim race:** finish a circuit's claim race on the podium to claim it, put the next circuit on sale, and recover your people's own Wreck Log for it.
- **Ships:** everyone starts in a **Scrapper** (the Scrap Comet). Each other ship has a **trial**: fly it on loan and master its ability (for example, the Iron Hauler's trial on the Ashfall Belt: smash or shove five things with its Ram Charge and win the race; the Pink Phantom's at Corvane Station: phase through six things and win). Pass, and buy it in the **Hangar**: Iron Hauler ₡6,000, Echo Drone ₡10,000 (it goes on sale as soon as you enter the Silent Choir, circuit 8, and if you win any race there it's yours, free), Pink Phantom **₡28,000**, more than Corvane Station pays out, so you'll race for the rest. Every track suits one ability, which **charges twice a lap** there, and **specialist missions** need your own ship, so new ships send you back to old circuits.
- **Side missions**, briefed by the racers, Pip (Vex's daughter, about to turn 14, on the pit channel) or Veil Court Race Control. Examples: collect 12 salvage pods; finish ahead of Starbreak; jam six rivals with the Echo Drone's EMP and finish on the podium; win Jadeheart without a hit in the Crossfire; cross the Ash Storm without a hit; get through the Crusher Gates clean and beat Grokk. Every campaign race still pays prize money and salvage. A mission's own reward (credits, sometimes a free part upgrade) is paid the first time it's completed.
- **Wreck Logs:** every mission recovers a story slice: court rulings, flight recorders, captain's logs, a hauler manifest, a sponsor contract, K-7's memory, an unsent letter. Your people find their own logs too: a union strike notice, a sealed inquiry annex, an admiral's last order, a decoded song. Every side starts from its own grievance and works toward who really fired the first shot. Read them in the **Wreck Log** on the campaign map.
- The full plan for all ten circuits, the four peoples, the ships and the story is in [`docs/CAMPAIGN.md`](docs/CAMPAIGN.md).

**Racers.** Each racer has a ship, an always-on perk, and a signature **ability** you fire once per lap:

| Racer | Ship | Perk (always on) | Ability (once per lap) |
| --- | --- | --- | --- |
| Vex Corrado "Scrapper" | Scrap Comet | Salvage Magnet: +25% salvage credits, wider pickup | **Tow Hook:** harpoon the racer ahead (within about 1.7 km), reel in on the cable and slingshot past |
| Nyla Vos "Starbreak" | Pink Phantom | Slipstream: boost recharges while drafting | **Phase Dash:** 1.6 s out of phase, a burst of speed straight through debris, lasers and ships |
| Grokk Marr "Bulkhead" | Iron Hauler | Ram Plow: smashes small debris without damage | **Ram Charge:** 3 s of shields-up charging that smashes any debris and shoves rivals off their line |
| K-7 "Whisper" | Echo Drone | Ghost Line: always shows the ideal line through the next gates | **EMP Pulse:** jams every rival close by, with no boost and sluggish engines for 2.6 s |

**The pilots and their ships** (redesigned in 1.3.0) are built in code, in 3D: Vex in his fur-collared bomber with goggles up and a teal-and-gold cyber arm, Nyla in her striped flight suit with her purple-visored helmet in hand, Grokk with his tusks, hazard straps, the Thrask sigil on his chest plate and a wrench at his belt, and K-7, slim and dark with a cyan visor band. Their ships are full hulls: the rounded Scrap Comet with its side pod, the needle-nosed Pink Phantom with twin canted fins, the armoured Iron Hauler with its hazard-striped plow, and the Echo Drone, a pyramid with lit edges and one cyan eye. **Choose Your People** and **Choose Your Racer** show each pilot full height on a lit pad, with their ship turning behind them. The **Garage** and **Hangar** put the ship on a lit turntable: drag across to turn it, up or down to tip it, use the wheel or a pinch to zoom, and double-click to put it back (1.13.0). On the Low graphics setting the menus show still pictures instead. The portraits are rendered from the same 3D pilots. Only the looks changed: handling, perks, progression and balance are the same as before.

**In the race (1.4.0).** Before each race a short intro sweeps the camera over the grid, circles your ship while your pilot's card shows (pilot, ship, ability, perk, and on a campaign mission the brief and its goals), then swoops down into the chase camera as the countdown starts. Press **Enter** or tap to skip ahead, and again to go straight to the countdown, or turn it off with **Race intros** in Settings. Restarts and multiplayer races skip it. Over the finish line (1.13.0) the camera swings slowly round your ship while the rest of the field comes home; **Enter**, **Esc** or pad **A** goes back to the chase view, and **Race intros** turns it off too. Each hull has its own engines:
- **Scrap Comet:** a ragged orange flame that sputters, puffs of oily smoke and the odd backfire; on boost it throws sparks and bangs.
- **Pink Phantom:** two long, steady needle flames with shock diamonds; vapour streams off its wing tips on boost and in hard turns.
- **Iron Hauler:** four short, fat plumes and heavy smoke; on boost a shock ring kicks out behind it and the flames burn blue-white.
- **Echo Drone:** one wide ion vent under its tail that sheds rings; on boost the rings come fast and its lit edges flare.

They bank their own way too: the Phantom rolls hard into turns, the Hauler barely leans and bobs on its thrusters, and the Drone stays level and floats. Damage shows on every ship: sparks from about 70% hull, smoke from 50%, fire and a coughing engine from 25%, the paint scorching darker as it goes, and a hot flash where it's hit. At the Veil Heart (Circuit 10) every ship flies a **championship livery**: a violet sheen, twin stripes in its pilot's colour edged in gold, gold trim and its race number on roundels (Nyla 1, K-7 7, Vex 9, you 10, Grokk 88; every rival has a number of its own). The champion's ship in the ending wears it too. In the story scenes the characters **blink, and their mouths move when they speak** (K-7's visor band and CH-07's light pulse with the words instead). Admiral Tuvak now wears full dress (cape, sash, ribbons, the order star and gold aiguillettes), and the suited salvage crews have tanks, lamps, hazard bands, tool belts and cutting torches. All of this is visual: the race's physics, perks, progression and balance are unchanged.

**Faces and figures (1.6.0).** The pilots were rebuilt closer to their concept art. Faces are carved into the head (brow, eye sockets, cheekbones, nose, lips and chin), with lids that give the eyes an almond shape. Hair is a shaped shell rather than stacked caps: Vex's loose dark curls with the goggles and their strap resting on them, Nyla's silver hair combed over to the right with her fringe down past her brow and the left side shaved and dyed pink. Grokk has his heavy scowl, broad nose, underbite and shorter tusks. Bodies have shaped arms and legs, jointed hands (fists, a grip on Nyla's helmet), boots, knee pads and pouches, and each pilot stands their own way: Vex with his weight on one leg, Grokk squared up with his fists out, K-7 upright on lit hinges. The Echo Drone now has a single cyan vent under its tail, as in the concept art. The portraits were rendered again from the new pilots.

**Told by your mentor (1.7.0).** Once you have a people, your mentor tells the whole story, in the first person and in their own voice: the opener, every circuit's cut-scene, *Field Support* and the ending, with a small TOLD BY tag in the top bar. Vex is warm and blunt and calls you *kid*; Nyla is clipped and dry and calls you *Flight Officer*; Grokk talks about himself as Grokk and calls you *small friend*; K-7 quotes odds and calls you *Unit*. The shots are the same for every people; what changes is who is telling it, what they knew, and what it cost them. After you claim each of circuits 1 to 9 your mentor gives you a **debrief** in their own place, about half a minute: Vex in Ring 9's union hall after hours, pinning your log on the noticeboard while Pip swings her heels on a crate; Nyla in Hangar 3 at Corvane beside her Pink Phantom, taping the page inside her locker door; Grokk in the Clan Marr yards with the Iron Hauler up on blocks, hanging a tow tag on the yard chain; K-7 in the harmony band, where one more of forty lights turns blue. Each debrief is four lines: the race, what your people's log says, what it means to them, and where you go next. Over the nine they open up. Replay any of them from the circuit's screen.

Abilities recharge at each new lap. Every track suits one ability, which recharges **twice a lap** there (at the line and at half distance): EMP Pulse on Track 01, Tow Hook on Track 02, Phase Dash on Tracks 03 and 05, Ram Charge on Track 04. Tow Hook and EMP need a rival in range; if there's none, nothing is used up. A ship that's phasing or ram-charging is immune to EMP. AI rivals use their abilities too (from a few seconds after the start).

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

**Track 04 sections (Ashfall Belt):**
- Tailings Field: the rubble left after the ore is picked out, in a haze of dust.
- Ore Line: a conveyor gallery. Ore buckets ride belts straight across the tube, each line moving its own way. Ram Charge smashes them. Three core crates are hidden here.
- Crusher Gates: seven heavy crushers. Each one's jaws slam shut across the tube, leaving only a narrow slot. Green lights mean open, flashing amber means closing, red means shut. Go through open, thread the slot, or Ram Charge straight through. A shut crusher is solid.
- Ash Storm: gusting wind pushes you off line (heavier armour resists it better; a WIND gauge shows the direction), dark ash cuts visibility, and the minimap goes to static: SENSORS DOWN.
- Mass Driver: copper accelerator coils, boost pads firing in sequence.
- Smelter Run: a smelter's crucibles and pour streams. The inner lane is a shortcut, but the heat drains your hull.
- Mining Ring 9: just before the line, you fly through the turning station ring, past docked ore barges and the burned-out salvage exchange.

**Track 05 sections (Corvane Station):**
- Docking Spines: long spines cross above and below the tube, with frigates clamped to them, and debris drifting between.
- Hangar Run: inside the station's hangar deck. Four blast doors turn across the tube, each a heavy disc with one wide opening outlined in pink. Fly the opening; the rest of the door is solid. Doors turn opposite ways, one after the other. Phase Dash slips straight through.
- Tractor Field: emitters on the wall lock on (their dish flickers), then fire a mint-green beam and **pull you toward their wall** while it lasts. Heavier armour resists the pull; a TRACTOR gauge shows which way you're being dragged. Phasing ships can't be held.
- Admiralty Archive: a tunnel along the archive where the inquiry sat. Three archive drives are hidden here.
- Picket Line: the honour guard's picket ships, guns live.
- Launch Catapult: pink coil rings with chasing lights, boost pads firing in sequence.
- The Anchorage: just before the line, you fly through the launch ring, with Corvane's hub turning across the infield.

**Track 07 sections (Cinder Crown Forge):** forge purse ×0.4, paid in parts.
- Titan's Ribcage: the tube splits three ways through the titan's skeleton. Spine Run (short ×1.3) dives through eight bulkheads: each is a solid wall with one hole, outlined amber, and the hole moves from bulkhead to bulkhead. The Ribcage is the clear middle way under the rib arches. Marrow Duct is short and full of scrap.
- **Crown Rings.** Four forge rings turn across the tube. Each has a gap in its outer ring to fly through, and an **inner iris** at its centre. The iris opens and shuts on a cycle (its rim lights go green, amber, then red). Thread it while it's open for **INNER RING**: a speed kick and a shortcut. Shut, it's a wall (**IRIS SHUT**).
- **Solar Flare Alley.** The star flares about every six seconds. The HUD counts down (**FLARE IN 1.8 · TAKE COVER**) while the alley lights go amber, then a wave of heat sweeps down the alley. Get behind one of the mirrored armour plates on the side away from the sun (**IN THE SHADE**), or burn: the flare costs hull and speed. The plates are solid. A Scrap Comet's patched plating takes half the heat.
- **The Molten Heart.** The titan's dark reactor: pistons that slam shut, and between them molten metal pouring across the tube on a cycle (it drips while it charges, then burns: **MOLTEN POUR**), over rivers of molten metal, with energy flashing in the dark. Three **salvage tags** are hidden here.
- Clinker Field: a shard field of slag cut from the hull.
- Corona Escape: the finale. You come up through a solar eruption under prominence arcs to the exit frames and the finish gate.
- **Forge prize.** On Cinder Crown Forge a win installs two free parts and a podium place installs one, on the upgrade lines you've upgraded least. A maxed line pays ₡2,500 instead.

**Track 08 sections (The Silent Choir):** EMP Pulse country.
- **The Final Formation.** You fly through the parked ranks of the interceptor wing. Every nose turns to follow you, and their eyes wake as you pass.
- **The Killing Gallery.** Gun pylons line the tube. A gun tracks you (a thin red beam, **TARGETED · CH-xx**), then locks (the beam blinks, **LOCKED ON · MOVE**), then fires a white beam where it locked. Move off the line and it misses. An EMP Pulse in range jams the guns and drops their locks.
- **The Hollow Cathedral.** The flagship's empty nave: a twelve-sided hull with torn panels, pointed ribs, the bridge tower and arcs of discharge between the columns.
- **The Choir Rings.** Hoops and dishes on the carrier wave. A pulse runs back down the rings on a cycle (**PULSE IN 1.6**): get out of the centre or take the hit. Between pulses, ride the centre for **CARRIER WAVE**: a speed multiplier and a shortcut.
- **Dead Command Straight.** The finale. Node 0's spire wakes, red threads run to every gun, and **ALL GUNS** lock and fire together. Keep moving.
- **Sister cores.** Three of K-7's sisters' cores are hidden on the track.

**Track 09 sections (Halcyon Yards):** Phase Dash country, war-contract purse ×3, ₡3,000 finish bonus. The **works bonus** pays credits, a speed kick and boost for every stunt the yard's machines allow (shown on the results screen). It's the longest lap of any track, with hard corners between the sections (the HUD calls them).
- **The Assembly Canyon.** Off the line between two unfinished battleships: their C-ribs, keels, scaffolds and cranes. Three ways through: **Frame Gap** (short ×1.3, through bulkhead frames with a hole that moves), **Scaffold Run** (short ×1.2, under the crane loads) and **Canyon Floor** (clear).
- **The Gantry Gauntlet.** Overhead gantries swing crane loads (engine blocks and hull sections) across the tube. Hit one and it hurts (**CRANE LOAD**). Pass just underneath one for a **DIVE**: speed, boost and ₡120.
- **The Welding Storm.** You race inside a warship being welded shut round you. Welding arms on the hull sweep across the tube: a red guide line (**WELD ARMED**) shows where the beam will be, then the white beam fires (**WELD BEAM**). Through an S-bend.
- **Engine Test Row.** New engines fire plasma lanes down the track in sequence; the nozzles glow orange first (**PLASMA IN 0.8**). The white core burns hull and speed and throws you out (**PLASMA · GET OUT**). The blue edge carries you faster: ride it for an **EXHAUST RIDE** (₡150 and a shortcut).
- **Construction Tunnel.** An octagonal tunnel of hull plate and work lights. Then a hard corner, and you come out beside the warship.
- **The Launch Corridor.** The final straight runs under a warship on a 16-second launch cycle. Its belly is the ceiling and its clamps are the walls. While the corridor is open, cross the final checkpoint under its hull for **BEAT THE LAUNCH** (₡600, a big kick and boost; the checkpoint frame is green while you still can, red once you can't). Then the clamps close (**CORRIDOR CLOSING**) and crush anything caught high or wide (**CLAMPS · GET CLEAR**); once shut, stay low (**CORRIDOR SHUT · STAY LOW**); then the warship lifts away and the next hull moves in. A Phase Dash slips through beams, loads and clamps.
- **The sales ledger.** Three pages of Halcyon's sales ledger are blown loose in the Construction Tunnel.

**Track 10 sections (The Veil Heart):** the championship final. Three laps, purse ×4, ₡5,000 finish bonus, every ability twice a lap. The **Heart's beat** shows under the lap counter (HEART ◆ countdown, pink while it charges, white when it fires); its pulses hit the Pulse Corridor and the Heart Orbit's inner lane, and quicken every lap. The laps have names: **The Graveyard** (learn the beat), **The Echo** (ghost fire a beat after every pulse) and **The First Shot** (the Heart is waking).
- **The Coalition Line / The Thrask Line.** Wreck fields of both fleets: great slabs of broken hull reaching in from the wall (**even a Ram Charge won't move them**), small wreckage a Ram Charge ploughs through, and **wreck spars** with a hook ring. With no rival in reach, a Tow Hook catches a spar and slingshots you round it, through the **championship relics** (violet crystals, ₡300 each) that drift by every spar.
- **The Battle Line.** The turrets still answer Node 0: they lock and fire (dodge the red line, or EMP them quiet). From lap 2, ghost fire crosses the line a beat after every pulse. The Heart wakes at the end of it on the final lap.
- **The Pulse Corridor.** Three ways through: the **Pulse Corridor** (shortest, ×1.45, but every pulse slams it; a Phase Dash slips through: **PHASED THE PULSE**), the **Wreck Run** (×1.2, debris) and the **Long Orbit** (safe). Rings over the corridor turn red while a pulse charges.
- **The Heart Orbit.** The track swings round the Heart and the gravity well pulls you in. The inside lane is faster (×1.3): fly most of the orbit there without a pulse catching you for a **GRAVITY SLING** (a shortcut and boost). When the Heart pulses, the inside lane takes it and everyone else is shoved outward.
- **The Dauntless Bridge.** A tunnel through what is left of the flagship, lit violet.
- **First Shot Straight.** The line home runs where the first shot went; from lap 2 the ghost fire crosses it too.
- **The final lap.** The music fades for a transmission from the battle (06:10:40, *"We are here to talk."* … 06:11:00, Node 0's signed order … 06:11:04, *"Return fire."*), the Heart brightens, the great wrecks round the arena light up one by one, and at the end of the Battle Line the Heart wakes for you: a great pulse (a speed surge and a full boost bar), new music, and violet light floods the battlefield to the finish. Win it and the banner reads **CHAMPION OF THE VEIL**.
- **The fire order.** Three pieces of the fire order are scattered through the Dauntless's bridge.
- **Every ship can win it.** Scrap Comet: hook the spars, collect the relics. Pink Phantom: phase the corridor and the pulses. Iron Hauler: ram through the small wreckage (not the great hulls). Echo Drone: the Ghost Line shows the precise path, and EMP jams the Battle Line's guns.

**Track 06 sections (Thrask Minor):** Iron Haulers only, clan purse ×2.5.
- **Forks.** The tube splits between iron divider walls with hazard-striped noses (hitting a nose hurts). Route boards at the entry name each route and mark it **SHORT ×1.3** (orange) or **SAFE · LONG WAY** (green); the HUD calls the fork ahead with an arrow and a **SHORT** tag for each route, and the section banner shows the route you're in. A short route really is shorter: you cover more track per metre flown. Taking one counts as a **SHORTCUT**.
- Yard Split: three ways through. Slipway (short, scrap-choked), Main Yard (clear, boost pads), Crane Alley (crane loads swinging across).
- Hull Boneyard: a shard field of half-broken hauler hulls.
- Heavy Air: High Road above, or The Skim below, the shortest route on the track (×1.4) but the thick air drags at you and wears the hull.
- Tow Rail: tugs haul convoys along the rail beside the tube.
- Clan Hall: the Hall of Names (short, between the name stones, which are solid) or the Outer Ring (clear).
- Pod Field: Pod Line (salvage pods), Muster Lane (clear), Wreck Gap (the shortest, and the most scrap).
- Clan Marr Yards: just before the line, slipways with haulers being built, cranes, and the clan banner.
- **Locals shove.** On Thrask Minor aggressive pilots lean into anyone alongside them, you included. Bumps are weighted by armour, so a heavy setup knocks a light one further.

**Quick Race** lets you pick any track and any racer (**Quick Race → Race → Choose your track**). Track cards show which ability charges twice a lap there. The background flies through whichever track you have selected.

**Time Trial** (1.23.0, **Quick Race → Time Trial**) is just you on the track: no rivals, the same laps, and a see-through **ghost of your best lap** to race. Hot laps behind seven AI ships are mostly luck; here the only thing in your way is the track.
- **The ghost** is your fastest lap on that track at that race speed (one ghost per track and speed, like the leaderboards). It is a pale, see-through copy of the ship you set it in, without engine flames or lights, and it fades as you close on it so it never hides the track. It flies only through a lap: it leaves the line as you cross it and is gone when it finishes. If your ship was out (destroyed and waiting to respawn) during that lap, so is the ghost.
- **The gap** reads under the lap time: **GHOST −0.42** in green when you're ahead of it at the same point on the lap, **+0.42** in red when you're behind. The minimap shows the ghost as a dashed ring. Each lap ends with its time against the ghost (**LAP 00:41.20 −0.38 · NEW GHOST**), and a faster lap becomes the ghost at once, for the next lap.
- **Before there is a ghost** the HUD says **NO GHOST YET**: your first clean lap sets it. Every lap of a Time Trial or a normal Quick Race can set or beat it, whether the ghost is shown or not. Campaign missions and online races never record or show one.
- **What a Time Trial pays:** nothing. No prize money, salvage credits or accomplishments, and it doesn't count toward the career stats or achievements. Your best laps still count: the track cards show your best and the ghost's time, and on the desktop build the race time and best lap post to the Steam leaderboards like a single-player Quick Race.
- **The results** list every lap with the best one marked, the ghost's time and how far ahead or behind you finished on the ghost you started with. **Go again** restarts on the same track.
- **Settings › Ghost:** **Time Trials** (the default), **All Quick Races** (the ghost flies through normal Quick Races too, among the rivals) or **Off**.
- **Where ghosts are kept:** in their own file, not in the save, so the save stays small: `ghosts.json` beside the save on the desktop (and in Steam Cloud), local storage in the browser. A ghost takes about 400 bytes per second of lap (a 48-second lap of Titan's Fall is 19 KB), so all 30 (ten tracks at three race speeds) come to about 0.6 MB at AI lap times. A ghost recorded on a track that a later update has reshaped is dropped the first time you race that track. **Reset progress** clears the ghosts too; **Export save** doesn't include them.
- The recorder, the file format and playback are in `src/game/ghost.ts`, tested in `test/ghost.test.ts` (a lap replays within 0.35 units of where the ship flew).

You must pass through the gates. Miss one and you lose speed and some boost on the spot. The finishing order is always the order racers cross the line: if you cross first, you win.

**The finish line.** The start/finish is a thick checkered ring with strobing gold pylons, a holo banner across the top (**START · FINISH**, then a gold **FINISH** on the last lap) and a faint checkered curtain you fly through. Three checkered rings lead in to it. Each lap gets a big **LAP 2 / 3** banner, and the last one a gold **FINAL LAP**. On the final lap a **FINISH** bar at the top counts down the distance and seconds to the line and fills toward a checkered flag, glowing gold over the last stretch. Crossing it flashes the screen checkered and shows **FINISH** with your place and a fanfare. The minimap marks the line with a checkered flag.

**Where the others are.** Rivals on screen carry a tag with their place, name and gap in metres; closer tags are bigger. Rivals close by but out of view (beside or behind you) show as arrows on the screen edge. The standings at the top left list every racer with the time gap to you, ⚡ when their ability is ready and **JAM** when they're jammed. The minimap labels each dot with the racer's initial.

**Rivals.** Seventeen pilots race beside the legends. Each flies one of the four hulls with that hull's ability and perk, in their own paint, with stats nudged to suit them:

| Rival | Hull | Side | Circuits |
| --- | --- | --- | --- |
| Moth Okafor "Moth": Belt rookie, Vex's apprentice | Scrap Comet | Ashfall Belt Union | 1, 2 |
| Juno Pell "Jackal": claim-jumper who races dirty | Scrap Comet | Independent | 1, 4 |
| Dessa Kain "Rivet": Ring 9 rigging crew boss | Scrap Comet | Ashfall Belt Union | 4 |
| Arlo Hale "Lancer": Coalition academy washout | Pink Phantom | Coalition | 2, 5 |
| Imani Rook "Picket": Coalition patrol ace, Nyla's old wingman | Pink Phantom | Coalition | 3, 5 |
| Sena Okoye "Rapier": leads Corvane's honour guard | Guard Phantom | Coalition | 5 |
| Tomas Ilse "Vesper": flies the archive night patrol | Night Phantom | Coalition | 5 |
| Cade Sterling "Aurelian": Halcyon works pilot, the fastest rival | Halcyon Aurelian (Phantom hull) | Halcyon Drive Systems | 3, 4, 7, 9 |
| Ines Calloway "Gilt": Halcyon test pilot, works number two | Pink Phantom | Halcyon Drive Systems | 9 |
| Bram Hollis "Tonnage": Halcyon yard tug, gantry crew | Iron Hauler | Halcyon Drive Systems | 9 |
| HDS-0B "Tally": Halcyon factory core, on test | Echo Drone | Halcyon Drive Systems | 9 |
| Lou Ferris "Chit": contract welder, Halcyon night shift | Scrap Comet | Ashfall Belt Union | 9 |
| Varga Marr "Anvil": Grokk's cousin | Iron Hauler | Thrask Hegemony | 4, 6 |
| Tesk Ruul "Ironjaw": retired fleet tug pilot | Iron Hauler | Thrask Hegemony | 2, 3, 5, 6 |
| Vesh Tuvak "Oath": Admiral Tuvak's granddaughter | Iron Hauler (plum) | Thrask Hegemony | 6 |
| Bruk Haddar "Slag": breaker's yard foreman, shoves the hardest | Iron Hauler (slag grey) | Thrask Hegemony | 6 |
| Oma Drezz "Kettle": Clan Drezz pod-hauler | Iron Hauler (copper) | Thrask Hegemony | 6 |
| Jask Marr "Bolt": Grokk's nephew, seventeen | Iron Hauler (yellow) | Thrask Hegemony | 6 |
| Hesk Valo "Girder": crane jockey, Clan Marr yards | Iron Hauler (steel blue) | Thrask Hegemony | 6 |
| Unit Nine "Nine": Choir mind from the Dauntless's guns | Echo Drone | The Choir | 3 |
| Sister Twelve "Twelve": Choir mind from the Unbroken Oath | Echo Drone | The Choir | 4 |

Rivals live in `src/data/rivals.ts`, and each circuit's grid is `field` on its `CircuitDef` (`src/data/campaign.ts`).

**Reading the track at speed.**
- **Corner calls:** the HUD calls the next bend about 2.5 s ahead, on the side it turns: chevrons (one for easy, two for medium, three for hard; cyan, amber, red), a call like **EASY LEFT**, **RIGHT**, **HARD RIGHT** or **HAIRPIN LEFT**, and the distance, then **NOW** while you're in it. A bend that follows close behind adds "then ‹". Bends are found from the track's curvature (`Track.bends`, `src/game/track.ts`).
- **Chevron boards:** medium (amber) and hard (red) bends have a row of chevron boards on the outside wall, starting before the turn and pointing the way it goes, with a light chasing along them.
- **Hazard heads-up:** about 2.4 s before a hazard section (debris field, Gun Deck, Crossfire, reactor lane, Crusher Gates, Ash Storm), an amber banner names it, gives the distance and a short hint ("time the jaws").
- **Camera:** the chase camera looks partly into the corner, toward where the track goes, not only where the nose points. Speed widens the view less than before, so things ahead stay larger.
- **Debris warning:** debris on your predicted path glows orange about 1.8 s ahead (it was 1.4 s).
- **Race speed** (Settings): **Relaxed** 80%, **Standard** 90% (the default) or **Full** 100%. It scales every racer's top speed and acceleration alike, so the racing stays fair; it applies from the next race. **Corner calls** can be switched off in Settings.

**Free flight.** The ship flies where its nose points. Hold the stick to swing wide, cut a corner or climb over a wreck; let go and the nose eases back along the track. Bends only partly carry you around: take a corner without turning and you drift to its outside (steering assist carries you a bit more). The flight corridor is wide (radius 70), and its edge is soft: the HUD glows cyan, the nose is nudged back inward, and only the hard wall costs speed and hull. The camera follows your heading.

**Flying through debris.** The game aims for arcade flow, so crashes should feel like your own mistake:
- **Readable debris:** every piece has a glowing outline in the section's rim colour and stays visible through fog. Pieces on your predicted path over the next ~1.8 s pulse **hot orange**, so you know what to dodge.
- **Racing line:** most debris frames the path between gates. Some pieces sit in the lane to weave around, and Shard Rapids is the dense one.
- **Scrapes vs crashes:** hit boxes are a little smaller than the rocks look. Clipping the edge of a rock is a *scrape*: small damage, and you keep most of your speed. Only a solid hit slows you hard.
- **Grace period:** after any hit your ship blinks and can't be hit again for 0.8 s, so you can't chain-crash.
- **Near misses pay:** passing close without touching gives a **NEAR MISS**: credits, boost charge and a **speed kick** (▲ SPEED; bigger as the combo grows, capped a little over top speed), with a controller rumble. Near misses within 2.5 s of each other chain into a combo (up to ×6), and each one pays ₡10 × combo. A hit breaks the chain. The combo meter shows the chain and the time left to extend it.
- **Perfect gates:** threading the centre of a gate pays ₡15 and a little boost.
- The results screen shows your **flying bonus**: credits from near misses and perfect gates, best combo and perfect gates.
- **AI difficulty** (Settings): **Easy**, **Normal** (the default) or **Hard**. It changes only the rivals: on Easy they fly about 6% slower with sloppier lines, on Hard about 4% faster and cleaner. Your own ship is never changed. In a simulated Track 01 race the rivals average 124 s on Easy, 112 s on Normal and 106.5 s on Hard (`test/aiDifficulty.test.ts`).
- **Steering assist** (Settings, on by default): a gentle nudge away from debris you're about to clip. You can still hit things if you steer into them.
- **Tuning:** flight values live in `FLIGHT` and ability values in `ABILITY`, both in `src/game/race.ts`. `test/difficulty.test.ts` races simulated human-like pilots to keep the balance fair; `test/abilities.test.ts` covers abilities, combos and free flight.

**Garage.** Upgrade lines for Engine, Thrusters, Armor, Boost Cell and Nanites, each with ten marks (Mk I–X, +0.4 to the stat per mark; nanites repair 0.25 hull/s more per mark). The shipyards stock one more mark with each Championship circuit you enter, or every 4 race wins, so upgrades last the whole campaign. Settings › Save data › Reset parts puts every line back to stock and keeps everything else. Specials: Shield Mk II and Rad Plating, which cuts the reactor drain.

**Accomplishments.** Feats separate from campaign missions: 43 per-track ones, where progress only counts on the accomplishment's own track, and 9 career ones that count on every track. Every track has a "win a race here" accomplishment.
- Career: Grand Tour (finish on all 10 tracks: ₡5,000), Podium Regular (a podium on all 10: ₡10,000), Ten for Ten (win on all 10: ₡15,000 + Armor and Nanites upgrades), Every Hull (win in each of the four ships: ₡8,000), Untouchable (win without taking a hit: ₡6,000), Record Keeper (finish all 9 recovery hunts: ₡10,000), Close Shaves (300 near misses in total: ₡4,000), Salvage Baron (250 salvage pods in total: ₡4,000), Waster Legend (unlock every other accomplishment: ₡50,000). Saves from before these existed start Grand Tour from the tracks you hold a best lap on, and Ten for Ten and Podium Regular from the tracks whose win accomplishment you hold.
- Track 01: Black Box Hunt, Scavenger, Clean Run, Hot Lap, Graveyard Shift (win on the Veil Graveyard: ₡3,000).
- Track 02: Captain's Logs (recover all 3), Gun Runner (finish without a single hit in the Gun Deck), Comet Rider (12 boost pads in one race), Titan Slayer (win on Titan's Fall).
- Track 03: Distress Calls (recover all 3 beacons), Beam Dancer (finish without a hit in the Crossfire), Danger Close (15 near misses in one race), Siege Breaker (win on Jadeheart Siege).
- Track 04: Core Crates (recover all 3), Bite Proof (finish without a hit in the Crusher Gates), Ore Breaker (smash 20 ore buckets or pieces of debris in one race), Belt Champion (win on the Ashfall Belt).
- Track 05: Archive Drives (recover all 3), Doorman (finish without touching a blast door in the Hangar Run), Dead Centre (14 gates dead centre in one race), Home Port (win on Corvane Station).
- Track 07: Salvage Tags (recover all 3: ₡800 + Armor upgrade), Eye of the Crown (thread 4 irises in one race: ₡1,000 + Thrusters), In the Shade (finish without a flare burn: ₡1,000 + Nanites), Forge Champion (win on Cinder Crown Forge: ₡2,500 + Engine and Boost). Track 07's accomplishments install parts as well as paying credits.
- Track 08: Sister Cores (recover all 3: ₡3,000 + Armor upgrade), Gun Shy (finish without a hit from a locked gun: ₡3,500), Carrier Wave (ride the carrier wave twice in one race: ₡3,000), Choir Master (win on the Silent Choir: ₡7,500).
- Track 09: Sales Ledger (recover all 3 pages: ₡5,000 + Armor upgrade), Under the Hook (6 dives in one race: ₡4,500), Exhaust Rider (3 exhaust rides in one race: ₡4,500), Launch Window (beat the launch 3 times in one race: ₡6,000), Works Champion (win on Halcyon Yards: ₡10,000 + Engine and Thrusters upgrades).
- Track 10: The Fire Order (recover all 3 pieces: ₡6,000 + Armor upgrade), Relic Hunter (8 relics in one race: ₡5,000), On the Beat (finish without being caught by a pulse: ₡5,000), Gravity Well (a gravity sling every lap of one race: ₡5,000), Champion of the Veil (win the final: ₡20,000 + Engine, Thrusters and Boost upgrades).
- Track 06: The Short Way (10 shortcuts in one race), Map Maker (fly all 10 routes, over any number of races), Love Tap (shove 5 rivals with Ram Charge in one race), Homeworld Hero (win on Thrask Minor).

Rewards pay out once.

**Prizes.** 1st–4th pay ₡5000 / 3000 / 1500 / 250 (5th in a campaign race also pays ₡250), plus ₡60 per salvage pod. Some tracks multiply the prize money (the **purse**): Thrask Minor ×2.5, Halcyon Yards ×3 (₡15,000 for a win), the Veil Heart ×4 (₡20,000 for a win), Cinder Crown Forge ×0.4 paid in parts. Halcyon Yards also pays every finisher a ₡3,000 **finish bonus**, on top of its works bonus, and the Veil Heart ₡5,000.

## Multiplayer

**Title › Multiplayer** races other players online, up to 8 in a room, on any of the ten tracks (in the free demo too).

- **Quick match** puts you in a public room with whoever is waiting. It starts by itself once two or more players are all ready.
- **Create a room** gives you a four-character code to share. You pick the track and start the race once everyone is ready. Friends use **Join room** with the code.
- **Bots (1.8.0).** The host can fill empty seats with up to 7 AI racers and pick how well they fly (**Bot skill**: Easy, Normal or Hard, as in single player). They are wasters from the campaign (Rivet, Lancer, Anvil, Lyre and others), each in their own people's ship, picked so the room gets a spread of ships. A bot gives its seat up whenever a player joins, and comes back when a player leaves. A host on their own can race the bots. Bots are marked BOT in the lobby and the results, and a win only counts in your online wins when you beat another player.
- Pick your racer in the lobby. Every ship flies **stock** at the standard race speed (no Garage upgrades), so the race is decided by flying. Online races pay no credits and don't count for accomplishments; Multiplayer keeps your online races and wins.
- Abilities work between players: K-7's **EMP** jams the players it reaches, Vex's **Tow Hook** catches them, Grokk's **Ram Charge** shoves them and Nyla's **Phase Dash** passes through them.
- **Esc** opens a menu, but the race doesn't stop: your ship coasts until you're back. A player who drops out is taken off the grid.

How it works: each game flies its own ship and sends its position 20 times a second. The server ([SpaceWastersServer](https://github.com/Lpierzina/SpaceWastersServer)) starts every race on one shared clock, relays the ships, effects and finishes, and settles the results. Other players' ships are drawn about a tenth of a second behind, blended between their last two positions, so they move smoothly. Bumps are worked out by each game for its own ship.

The host's game flies the bots with the single-player AI (without its rubber band: online there is no one player for it to stay close to) and sends their positions along with its own ship, so everyone sees them like any other player. EMPs between players and bots go through the host's game. If the host leaves mid-race, the server makes another player host and that player's game takes the bots over from where they were (`Race.adopt` works out which gate each one is due at). Once every player has finished, bots still flying get 10 seconds to cross the line. This needs the server's protocol 2 (server 1.2.0); older games can still join a room with bots and see them as players.

The game connects to `wss://spacewastersserver.shadw.app`. If a WebSocket can't get through (some hosts' edges block them), it switches to HTTP long-polling on the same server within a few seconds and stays on it for the rest of the visit. Polling keeps each player to about three requests a second (hosts limit requests per IP address: Shadw allows 100 per 10 seconds, shared by everyone on that address), so other ships are drawn about 0.7 s behind instead of 0.13 s. To use another server, set **Multiplayer › Server**, or open the game with `?server=ws://localhost:8080` (for a server running on your own computer: `node server.mjs` in the server repo).

## Code layout

```
src/
  core/      input (keyboard + Gamepad API), procedural Web Audio, save format + migration, rng
  data/      racers, parts, prizes, accomplishments, campaign (circuits, missions, wreck logs), factions, narration (every scene as each mentor tells it, and the debriefs), ships, cut-scene scripts, tracks  (pure data)
  game/      track spline model, race simulation, AI pilots, ship stats, economy, accomplishments, campaign rules  (pure, no DOM/three)
  net/       multiplayer: the wire protocol, the WebSocket client (with an HTTP long-polling fallback) and server clock, other players' ships (snapshot blending), the room session
  render/    three.js world, ship meshes (full 3D hulls built in code, with the painted art on their decks), the pilots and story characters (jointed rigs built in code, with blinking and talking faces), each hull's exhaust, boost, banking and damage effects, the pre-race intro camera, the menus' 3D stage (pilot and ship previews), skies and themes, titan wrecks, the Ashfall Belt's machinery (ore lines, crushers, storm, Ring 9), Corvane Station (hub, blast doors, tractor emitters, catapult), Thrask Minor (fork walls and route boards, the Hall of Names, cranes, the Skim, tow rail, Clan Marr yards), Cinder Crown Forge (the forge ring truss and burning titan, ribs and bulkheads, Crown Rings and their irises, flare plates and waves, the Molten Heart, the corona), the Silent Choir (the interceptor graveyard and its tracking eyes, gun pylons and lock beams, the Hollow Cathedral, the Choir Rings, Node 0), Halcyon Yards (dry docks and warships, the Assembly Canyon's battleship frames, gantries and crane loads, welding arms, the test engines and their plasma, the construction tunnel, the launching warship and its clamps), the Veil Heart (the Heart and its pulse rings, both dead fleets and the final lap's awakening, wreck slabs and hook spars, relics, ghost fire, the Pulse Corridor), comets, the background battle, the campaign cut-scenes, the capital-ship registry (`capitalRegistry.ts`: the Coalition, Thrask, Choir and Ashfall Belt families, each hull intact, battle-damaged or a twelve-year-old wreck, with attachment points, collision boxes and levels of detail, built with the lofted hull kit in `hullKit.ts`, damaged by `capitalDamage.ts` and placed in scenes and on tracks with `capitalScene.ts`), the opening's escape pod and Thrask torpedo, hull fragments for the battlefields' debris (`fragments.ts`), nebula banks for depth (`nebulaBanks.ts`), the mentors' rooms (`mentorRooms.ts`), effects
  ui/        DOM menus / garage / campaign screens / HUD / cut-scene captions, focus navigation for pad + mouse
  assets/    pilot portraits (rendered from the 3D pilots)
  platform/  Platform interface: web (localStorage) and desktop (Electron bridge → Steam), plus the Rich Presence and leaderboard wording
  main.ts    app state machine and frame loop
electron/    main process (window, save file, logs), preload bridge, Steamworks (steam.cjs) and the App ID
steam/       Rich Presence tokens and the SteamPipe build script for Steamworks
scripts/     build helpers (the native-module check before packaging)
tools/media/ the Steam store art, screenshots and trailer, drawn and filmed from the game itself (see its README)
test/        Vitest suites
docs/        concept art, the original build prompt, the campaign plan (CAMPAIGN.md), the visual overhaul's audit, numbers and plan (VISUAL_OVERHAUL.md), the Steam store page's words (STORE_PAGE.md), the price study (PRICING.md)
```

Design notes:
- **Simulation is separate from rendering.** The race runs at a fixed 120 Hz step in track-local coordinates: distance along the spline, plus lateral and vertical offsets inside the tube. Rendering interpolates between steps. The whole race (AI included) runs headless in Node, and the tests run complete 4-ship races that way.
- **The platform layer is the only thing that knows about Steam.** Game code calls `platform.save`, `platform.achievements` and `platform.info` only.
- **Steam Deck target:** 1280×800 at 60 fps. Quality presets (low/medium/high/ultra) scale bloom, edge smoothing, ambient occlusion, debris count and pixel ratio, and automatic resolution follows the card both ways (see [Graphics](#graphics)).

## Path to Steam

### What the desktop build does

`electron/main.cjs` wraps the game for Windows and Linux (which covers the Steam Deck). It uses [steamworks-ffi-node](https://github.com/ArtyProf/steamworks-ffi-node) to talk to Steam:

- **Achievements.** All 28 go to Steam as they unlock. Any earned before Steam was available are sent again at the next launch.
- **Rich Presence.** Friends see what you're doing, for example *Racing The Veil Graveyard · Lap 2/3 · P4*. The wording is in `steam/rich_presence_english.vdf`.
- **Leaderboards.** Every finished single-player race (Time Trials included) posts your race time and best lap. There is one board per track and race speed (`track01_race_90`, `track01_lap_90`, …), so times at different speeds never mix. The results screen shows your global rank.
- **Steam Cloud.** The save is written to Steam Cloud through the API as `save.json`. At launch the newer of the local and the Cloud copy is used. Time Trial ghosts go in a file of their own, `ghosts.json` (under 1 MB for all 30), so the save stays small. Ghosts are merged, not replaced: at launch the local and Cloud copies are combined, keeping the fastest ghost for each track and speed (a progress reset on either machine clears the older ones).
- **Steam Deck.** On the Deck, the first launch picks the Low graphics preset and goes fullscreen (see Steam Deck below).
- **Text boxes with a controller.** Selecting the multiplayer name, room code or server box with a controller asks Steam for its floating keyboard over the box (Steam shows it on the Deck and in Big Picture). Where Steam doesn't, the game shows its own (below).
- **Suspend.** The race pauses when the computer suspends or the screen locks (the Deck's power button).
- **Overlay.** Opening the Steam overlay (Shift+Tab) pauses the race. On Windows the overlay fixes for Electron are switched on.
- **Launching from outside Steam.** In a release build, the game relaunches through Steam if it was started outside it.
- **Without Steam,** the build runs as a plain desktop game: no App ID or no Steamworks library simply means no Steam features. The reason is written to the log.

### Steam Deck

- **Screen.** The window opens at 1280×800 (the Deck's screen; 960×600 at the smallest) and every screen is laid out for it. On a screen that size or larger no text is smaller than 12 px (Valve asks for at least 9 px and recommends 12). A check at 1280×800 with a controller covers 30 screens, from the title to the results and the cut-scenes: nothing under 12 px except where something is scaled down a little (a focused card, a marker that shrinks with distance: 11.6 px at the smallest), nothing cut off, no keyboard or mouse wording outside the Controls page (which lists all three devices, with yours highlighted). Phones keep their own sizes.
- **Prompts** show whichever device you used last: A, B, Y and Start with a controller.
- **Pausing.** The race pauses when the window loses focus or is hidden, when the Steam overlay opens, and when the Deck sleeps.
- **Typing with a controller.** Steam's floating keyboard where Steam offers it, otherwise the game's own keyboard: the d-pad or stick moves, A types, B deletes (and closes it when the box is empty), Start or **Done** finishes. Done on the room code joins the room. Names get both cases, space and `. _ -`; room codes capitals and digits; the server box the characters of a web address.
- **Save export and import** (Settings › Save data) use the system file dialog. On the Deck that is easiest with the touchscreen.

### Steam Input

The game reads the standard gamepad layout (the browser Gamepad API), which Steam Input provides for every controller it supports. In Steamworks, under Steam Input, set the default configuration to Valve's standard **gamepad** template, so Steam presents every controller (Xbox, PlayStation, Switch, the Deck) as one standard pad. That gives: left stick and d-pad steer, A boosts, B brakes, Y uses your racer's ability, RB/RT boost, LT brakes, LB is the ability, Start pauses (the table under Controls has them all). No custom layout file is needed. The exact names of the Steamworks options couldn't be checked from here, so pick the gamepad template by its description.

### Store art

The capsules (header 920×430, small 462×174, main 1232×706, vertical 748×896), the library art (capsule 600×900, hero 3840×1240 with no text, logo as a transparent PNG), the 184×184 community icon and ten 1920×1080 screenshots were all drawn by the game itself: one moment of a real race on the Veil Heart for the capsules and the hero, with the title screen's own logo laid over them, and the game as it plays (HUD and all) for the screenshots. The trailer (about 80 seconds, 1920×1080) is cut from the game the same way: the opening battle, the four mentors in their rooms, the menus and races, with the game's own sound and music. Of the story, only the opening cut-scene and a glimpse of each mentor's first debrief (captions off) appear, so the store gives no part of it away. The scripts that make all of it are in `tools/media` (its README says how to run them); the images and video aren't kept in this repository; the sizes are the ones third-party guides give for Valve's list (Valve's own page couldn't be opened from the build machine), and Steamworks says so when an upload has the wrong size.

The save and the log (`logs/main.log`) are in `%APPDATA%\SpaceWasters` on Windows and `~/.config/SpaceWasters` on Linux. On laptops with two graphics chips the game asks for the faster one (Chromium's `force_high_performance_gpu`); the log's `[gpu]` line says which chip was used. To run on the built-in chip instead (to save battery, or if the faster one gives trouble), start the game with the environment variable `SPACEWASTERS_LOW_POWER_GPU=1` (on Linux through Steam, launch options `SPACEWASTERS_LOW_POWER_GPU=1 %command%`).

### Setting it up

1. **Steamworks SDK.** Valve's licence doesn't allow the SDK in a public repository, so it isn't here. Sign in at partner.steamgames.com with your Steam account and use **Download latest SDK** on the home page (this needs no fee). Copy the zip's `sdk/redistributable_bin` folder to `steamworks_sdk/redistributable_bin/` in this repo (the folder is git-ignored). The builds then include `steam_api64.dll` (Windows) or `libsteam_api.so` (Linux). Tested with SDK 1.65.
2. **App ID.** Put your App ID in `electron/steamAppId.cjs`. To test before you have one, run with the environment variable `STEAM_APP_ID=480` (Valve's Spacewar test app) while the Steam client is running. In Windows PowerShell, in the game's folder: `$env:STEAM_APP_ID=480; .\SpaceWasters.exe`. Spacewar has its own achievements and no Rich Presence text, so with 480 you can check that Steam starts, the overlay, the leaderboards and the Cloud save, but not our achievements or presence. The log says what happened.
3. **Build.** Run `npm run dist:win` on Windows and `npm run dist:linux` on Linux. Each build has to be made on its own operating system, because the module that calls Steam has a native part for each one. A Windows build made on Linux would stop with a message that says so. The **Desktop builds** workflow on GitHub (Actions › Desktop builds › Run workflow) builds both and keeps them for 30 days; its **edition** choice builds the full game, the free demo or both. Those builds have no Steamworks SDK. Put the SDK file beside the executable as `steamworks_sdk/redistributable_bin/win64/steam_api64.dll` (Windows) or `steamworks_sdk/redistributable_bin/linux64/libsteam_api.so` (Linux) before you upload.
4. **Upload.** Fill in your App ID and depot IDs in `steam/app_build.vdf`, then run `steamcmd +login <builder account> +run_app_build <full path>/steam/app_build.vdf +quit`.

### In Steamworks

- **Achievements:** create the 28 achievements with the IDs in `src/platform/types.ts`: `FIRST_FINISH`, `FIRST_WIN`, `FIRST_PART`, `CLEAN_RACE`, `FULL_UPGRADE`; a win and an all-accomplishments achievement for each of the ten tracks (`TRACK_ACHIEVEMENTS` in the same file); and the career ones `GRAND_TOUR`, `TEN_FOR_TEN`, `WASTER_LEGEND`.
- **Leaderboards:** nothing to set up. The game creates each board the first time a time is posted to it (ascending, shown as times).
- **Rich Presence:** upload `steam/rich_presence_english.vdf` on the Rich Presence localization page (in the Community section of the Steamworks settings).
- **Steam Cloud:** use the Steam Cloud API, not Auto-Cloud, with a quota of 2 files and 4 MB (`save.json` and `ghosts.json`).
- **Launch options:** Windows `SpaceWasters.exe`; Linux and Steam Deck `spacewasters` with the argument `--no-sandbox`.
- **Depots:** one for Windows (from `release/win-unpacked/`) and one for Linux (from `release/linux-unpacked/`), as in `steam/app_build.vdf`.

### Still to do

1. **Steam Input:** choose the gamepad template in Steamworks (see Steam Input above).
2. **On a real Steam Deck:** the layout, text sizes, prompts, pausing and keyboard are done and checked in a browser at the Deck's size. Still to check on the Deck itself: 60 fps on the Low preset, sleep and wake mid-race, and Steam's floating keyboard on the multiplayer boxes. Then ask Valve for the Deck review in Steamworks.
3. **Store page:** upload the capsules, library art, screenshots and trailer (`tools/media` makes them all), and paste in the words from [`docs/STORE_PAGE.md`](docs/STORE_PAGE.md): descriptions, tags, features, accessibility, the Content Survey and the system requirements. It lists the decisions left to you (the release date, the developer name); the minimum graphics card is measured (Intel Iris Xe), the recommended one is still an estimate; the AI disclosure is decided (disclose), with its text there. The price is decided too: $9.99, with 20% off ($7.99) for the first two weeks ([`docs/PRICING.md`](docs/PRICING.md) sources every figure).
4. **Launch:** as soon as Steam allows. [`docs/LAUNCH.md`](docs/LAUNCH.md) puts every step in order with its date: the Steamworks account and App ID, the store page and its review, the build upload and review, the wishlist button, the launch discount, and switching the browser version to the free demo on launch day (`npm run build:site:demo`).

## Status

**Done.** Playable in the browser and as a Windows and Linux desktop build, version 1.25.3:
- Ten tracks, each with its own sections and hazards, a track select screen, 4 racers with perks and once-per-lap abilities, 30 rival pilots, and AI opponents that use their abilities.
- The Veil Championship campaign, complete: opening cut-scene and explainer, four peoples with their own side of the story, ships won by trials and bought in the Hangar, entry fees, claim races, missions and Wreck Logs over all ten circuits, cut-scenes for every circuit, each people's Seat, *Field Support, 02:10*, and the championship ending followed by the credits. The whole story is told by your people's mentor, with a debrief in the mentor's own place after each of circuits 1 to 9.
- A visual overhaul in seven phases (see `docs/VISUAL_OVERHAUL.md`): the warships of the Battle of Lyra's Veil, alive in the opening and the story scenes and wrecked on the tracks, and the battle lines of the Jadeheart Siege come from one capital-ship registry (Coalition, Thrask, Choir and Ashfall Belt families, each intact, battle-damaged or a twelve-year-old wreck), so the wrecks you race through are the ships that fought (Track 07's burning titan is the Cinder Crown herself, and the warships fitting out at Halcyon Yards are registry hulls too); Nyla's escape pod and the Thrask torpedo that broke the Dauntless are rebuilt to match. The characters share one rig and one animation path (breathing, weight shifts, heads that turn toward what they look at, hands that move with the words, each in their own manner), Vex and K-7 have articulated machine hands, and the cast's costumes, faces and the supporting crews are refined, with Nyla's helmet carried, worn or left behind as a scene asks. The racing ships are rebuilt on the same hitboxes and handling: engine bells blued by their heat, armour and patch plates, pipes, the Hauler's ram plow and cab, the Drone's circuits and sensor eye, flank art with each people's mark and a hull number of its own on every rival, control surfaces that answer the stick, a hull that shakes with its engines, manoeuvring-thruster puffs, and damage that shows on the hull and goes again when it is mended. The opening battle is rebuilt shot by shot (the nebula in depth, the interceptor wing in its flights, the Dauntless's flag bridge blown off in the first minute, the torpedo, and a cut to the same wreck today with the salvage racers diving for it). The mentors are in rooms of their own (Vex's salvage workshop, Nyla's flight deck, Grokk's engineering bay, K-7's control assembly), the circuits' debris and background wrecks are pieces of the ships that fought, and the Veil Heart's dead fleets lie broken round it. The last phase tested every system again against the build from before the overhaul (the same seeded races give the same results, old saves load, old and new builds race each other online) and measured both: the battle scenes build up to five times faster than they did after Phase 6 (all the story scenes together in 5.4 s, not 9.1 s), damaged hulls render faster close up, the circuits draw fewer debris triangles, ships share their painted textures (up to 21 MB less texture memory in a race), and one Escape press now skips one scene, not two. Under a software renderer the races run within 3 % of the pre-overhaul build overall; the numbers and their limits are in the doc.
- Pilots, ships and story characters built in 3D, with live previews in the menus, a pre-race intro, engines, banking and damage of each hull's own, Circuit 10 championship liveries, and faces that blink and talk in the story scenes.
- Quick Race against the grid or a Time Trial against the ghost of your best lap, one ghost per track and race speed, kept beside the save (1.23.0).
- Fork walls with real plating (1.23.1): the divider walls between fork routes on Tracks 06, 07, 09 and 10, which can fill half the screen as you fly beside them, are plated hull now (panels, frame ribs, rows of window lights, scorch and a lit trim along both edges), with each track's own look: rusted yard iron on Thrask Minor, scorched and torn on the Cinder Crown, clean and lit at Halcyon Yards, and the side of a dead warship in the Veil Heart's Pulse Corridor, with torn plating and a few lights still on. The central column the walls meet at is plated too. The walls collide exactly as before; on Low they go without the bump map. An audit flew every track and every fork route and checked what fills the screen. Besides the walls and column it found one more plain surface: Crane Alley's swinging loads, girders that pass a few metres from the camera, so every girder (on every track) is a built-up beam now, with plate sections in worn tones, splice plates and lightening holes, on the same hitbox.
- Rival arrows clear of the corners (1.23.2): the arrow for a rival behind you, pinned to the bottom of the screen, could land on the boost and hull meters or the minimap and cover their text. It now slides along the edge to the inner side of those panels (or up a side edge, above them), wherever the layout puts them, touch layouts included.
- The Choir's card without the answer (1.23.3): on Choose Your People, the Choir's line said Node 0 sang and thirty-nine fired, which every player saw on the first screen and which is what the other peoples' stories (and the trailer's question) only answer in Circuits 2, 3 and 8. It now reads *"Forty of us aimed for the fleets. We only ever sang what we were given. We want to know who wrote the song."*
- Textured tunnels, set pieces and debris (1.24.0), after the 1.23.1 fork walls: an audit flew all ten tracks again and ranked what fills the screen without texture. Every tunnel wall is a textured interior now, each in its own look: lit hall panels with trim, status lamps, stencils and scorch for the Dauntless Tunnel (Track 01), the Hangar Bay (02), the Frigate Breach (03), the Ore Line's mine hall (04), Corvane's Hangar Run and Admiralty Archive (05), the dark nave of the Hollow Cathedral (08) and the Dauntless Bridge (10); and plated hull, with window lights, scorch and a few torn plates, for the Gun Deck and the carrier's outside (02), the Ore Line's outer shell (04), the Molten Heart (07, scorched, its tears glowing), the Construction Tunnel and the Launch Corridor's belly (09). Rocks are rock now, not grey metal: a lumpier shape with cleavage faces, craters, strata and mottling, on the race debris and the loose debris round every track and on the Ashfall Belt's big rocks; the pieces of hull among them wear plating laid out on the piece itself, so it turns with a tumbling piece. Each track's set pieces have plates sized to the structure (small on a girder, large on a hull), and plates far away fade to an even tone instead of speckling, which also steadies the plating on ships and wrecks. High and Ultra draw the textured walls at twice the texture resolution and with their bump maps; Low and Medium draw them without the bump maps (the fork walls too, which had theirs on Medium in 1.23.1), which takes most of their cost away, and Low keeps the plain rocks. Far-off rocks skip the crater work in their shader, which has faded out at that distance anyway. Every hitbox and every seeded layout is as it was. Measured against 1.23.3 on frozen moments of races under the container's software renderer (a relative figure, not a real graphics card's): draw calls are the same everywhere; on Low the triangles are the same too and the frame time over 13 moments on nine tracks came out the same in total (single moments within ±30% either way); on Medium, five of the heaviest moments take 7% longer in total (up to 14% where the screen is full of rock, the tunnels −3 to +9%), with 2–21% more triangles; on Ultra, 14 moments on nine tracks take 13% longer in total (−16% to +32%), with 2–33% more triangles from the rocks. Building a track takes up to 0.15 s longer, and each kind of tunnel builds its textures once however many sections use it. Fixed alongside: changing the graphics preset builds the track on screen again at once (before, the track you were on kept the debris and set pieces of the preset it was first built with until you raced a different track, the in-race switch to a lighter preset included).
- The Dauntless breaks harder (1.25.0): when the torpedo breaks her in two, her air blows out of both broken ends in plumes that glitter with ice, with sparks off severed lines and red strobes in the open decks, and it carries out crates, lockers, crew seats, pipe, loose paper and her crew. The camera pushes in on the bow's burning end as they tumble out (one of them past the lens), holds close on one of her dead adrift in a pressure suit, its beacon still blinking and a snapped tether trailing, over the line about the dead nobody came back for, then pulls back to the rest of them strewn between the halves. Nothing graphic: whole figures, limp, most of them helmeted. Up close the cut faces are charred metal with embers glowing in the cracks instead of a flat orange. The opener runs about 77 seconds now (was 74); everything before the break is as it was.
- AUTO keeps the resolution when the processor is the limit (1.25.1): on a 240 Hz laptop with an RTX 5070 Ti, Ultra on Track 07 ran 106–167 fps at 50% resolution with the card a quarter busy. Lowering the resolution couldn't speed it up, but a step down tried during a lighter stretch of track looked like it had, and nothing brought the resolution back. AUTO now judges each step down against the frames before and after it, and climbs back towards the screen's own resolution when lower doesn't help (see Graphics, Resolution: AUTO). On that laptop with 1.25.1, Ultra on Track 06 held 115% (1.72 pixels per screen pixel, over five times the pixels of 50%) for nearly the whole race at 110–176 fps, with the card 39–95% busy. In simulated races with the load jumping as it does on Track 07, it averages 91–110% of the screen there, against 50% before; cards that do lose speed to pixels still go down about as far as before.
- AUTO steps further when frames are far behind (1.25.2): on the Iris Xe laptop, Medium on Track 09 with 1.25.1 held 65–85% resolution at 24–42 fps, mostly about 30. With the 60 Hz screen's sync, a 5% step down rarely let a frame fit in one refresh, so the test saw no gain. That laptop had run Medium at 50% at 47–56 fps before. Steps now grow with how far behind frames are, a try that shows no gain makes the next one deeper, and scales skipped on the way down are tried again once frames are on time. In simulations fitted to that laptop, Medium settles near 50% at about 46 fps (1.25.1: 39, worst 30), and Low coming down from 130% gets under 80% within about 4 seconds (the 1.25.1 recording took 16 seconds to reach 75%). The processor-bound gaming laptop's cases are unchanged. Measured on that laptop with 1.25.2, Medium on Track 09 held 50% at 39–53 fps, 48–53 in most readings (1.25.1: 65–85% at mostly 27–35).
- Races keep their own AUTO resolution (1.25.3): on the Iris Xe laptop with 1.25.2, the menus before a race on Low had raised AUTO to 150%, so the race began there: 46 fps at the countdown, then 46 and 32 fps over the first seconds of racing while AUTO came down to 65%. Now menus, cut-scenes and races each keep their own resolution, a race starts where the last race ended (the screen's own resolution for the first), and the intro and countdown can lower it but not raise it. Pausing, finishing and the results screen leave it as it is. The controller is otherwise unchanged: the simulation results are the same as 1.25.2's. One trade-off: the 240 Hz laptop raced Track 06 at 115% on Ultra with 1.25.1 because its races began at the scale the menus had reached. AUTO doesn't raise the resolution while frames miss their aim, and that laptop misses 144 fps much of the time, so its races should now stay near 100% (the screen's own resolution). Letting AUTO climb past 100% there was tried in simulations and not kept: with that laptop's GPU timer, the resolution swung between 65% and 130%.
- Garage with persistent upgrades, 52 accomplishments (43 on the tracks, 9 career), results and prizes.
- Settings: audio, graphics (Low, Medium, High, Ultra; resolution automatic or fixed), race speed, AI difficulty, steering assist, corner calls, race intros, ghost, vibration, touch steering, Controls (change any key or button), Accessibility (text size, reduce flashing, colour-blind signals), and Save data (export to a file, import, reset progress).
- A How to play card before the first race, a Credits screen (the names are in `src/data/credits.ts`), and a clear message (instead of a stuck loading screen) when the browser has 3D graphics switched off.
- Saves with versioned migration, gamepad, keyboard, mouse and touch input, procedural music and SFX, and 28 achievements.
- Desktop builds for Windows and Linux / Steam Deck with Steam achievements, Rich Presence, leaderboards for every track, Steam Cloud saves and overlay pause (see Path to Steam). Ready for the Deck: 12 px text at its size and up, pad prompts, a pause on sleep, and a keyboard for typing with a controller (Steam's, or the game's own). Store and library art and screenshots, all rendered from the game.
- Online multiplayer: quick match and private rooms of up to 8, with a lobby, bots for empty seats, a synchronised start, abilities between players, and results (server: [SpaceWastersServer](https://github.com/Lpierzina/SpaceWastersServer)).
- A free demo edition (1.17.0) for the browser on Steam launch day and for a Steam demo: campaign circuits 1 and 2, Quick Race on their two tracks, online races on all ten, a Full game screen with the Wishlist button, and zips for the web host (see The free demo).
- Unit tests, including full AI races on every track.

**Not yet tested on Steam itself:** the Steam calls (Steam's floating keyboard included) are covered by tests against a stand-in Steam library, and the desktop build was run without Steam. They need a first run with a real App ID and the Steam client, and the Deck items above a run on a Deck.

**Next ideas:**
- More tracks after the Championship. A new track is a `TrackDef` in `src/data/` added to `TRACKS`; `test/difficulty.test.ts` checks every track's balance automatically.
- Other players' ghosts: download a leaderboard rival's lap (Steam's user-generated content, attached to the leaderboard entry) and race it in Time Trial. It waits for a first real run on Steam.
- Split-screen.
- Online: rejoining a race after a dropped connection, and spectating.
- Cosmetic paint and patina options.
