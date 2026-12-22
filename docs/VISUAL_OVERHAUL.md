# Visual overhaul: capital ships, racers, characters, cinematics

A staged visual evolution of SpaceWasters, not a rewrite. Gameplay, physics, hitboxes, handling, saves, multiplayer,
dialogue, narration, subtitles and cut-scene skipping stay exactly as they are. Every stage ships a working game.

## What this environment can and cannot make

Everything in the game is built in code with Three.js: hulls, characters, stations and effects are procedural
geometry, canvas textures and shader patches. There are no model files, and none are added by this work: no
downloaded or licensed assets, no external model URLs.

- **Can:** lofted and chamfered hulls, layered armour, paint and lettering, lit windows, greebles, engine bells and
  glows, damage states, levels of detail, attachment points, procedural animation of the existing character rigs.
- **Cannot:** sculpted, skinned, motion-captured character models of the kind a studio pipeline produces. The
  characters are jointed rigs built from primitives (`render/characters.ts`). They can be refined, re-proportioned
  and better animated, but they will stay stylised. Concept art for the characters and racers is reference only: no
  part of it is an implemented 3D model unless this document says so.

## Phase 1: audit and baseline

### What draws what

| Area | Files | How it is built today |
| --- | --- | --- |
| Capital ships (battle, story scenes) | `capitalShips.ts` (removed in Phase 3), `battle.ts`, `titans.ts` | Boxes and cylinders merged per material; every hull face wears a tiled window texture; a Coalition carrier and a Thrask needle-bowed warship. The opening's Dauntless was two `titanHalf` box sections with extra ribs and turrets. |
| Wrecks on the tracks | `titans.ts`, `world.ts`, per-track files | `titanHalf` boxes split around the racing tube, with collision kept separate (`pushClear`). |
| Racing ships | `shipMesh.ts`, `exhaust.ts` | Full 3D hulls built in code (Stage 1 of the character redesign), with each hull's own exhaust, boost, banking and damage. |
| Characters | `characters.ts`, `mentorScene.ts`, the seat scenes | Jointed rigs of primitives, with blinking and talking faces; a chunky, toy-like style. |
| Cinematics | `cutscene.ts` and one file per scene | Scripted cameras over procedural sets; captions and the letterbox are DOM. |
| Menus and garage | `showcase.ts`, `ui/*` | A live 3D stage behind DOM screens. |
| Quality | `view.ts`, `surfaceDetail.ts`, `greeble.ts` | Low, medium and high: pixel ratio (1, 1.25, 2), antialiasing, bloom, particle counts; hull plating shader and greebles on medium and high. |

### Findings

- **Capital ships read as stacked blocks.** Every face is axis-aligned, and the window texture covers the whole hull,
  so a 2 km warship looks like a lit city block rather than an armoured hull. There are no bevels, no layered
  armour, no markings.
- **The factions are not distinct enough, and the Thrask design misses the brief.** The Thrask warship was a needle
  with three blades; the direction calls for broad armoured bows, ribs, segmented hulls, exposed engineering and
  huge amber engines.
- **The Dauntless had no identity.** She was two plain titan halves: no flight decks, no island, no name. Nothing
  about her survives to be recognised in the wrecks on the tracks.
- **No registry.** Each scene builds its own ships with its own sizes and seeds; wrecks on the tracks use another
  builder entirely.
- **Characters** are consistent and readable but toy-like next to the redesign board (see the limits above).
- **Racing ships** were rebuilt in the redesign's Stage 1 and are in better shape than the capital ships.

### Baseline numbers

Measured in headless Chromium with SwiftShader (software rendering on the CPU), 1280×720 viewport, before any change.
These numbers are only good for comparing one build with another on the same machine: a real GPU is many times
faster. SwiftShader time is dominated by per-pixel work (bloom, resolution), not by triangles, so draw calls and
triangles are the portable numbers. Draw calls include the post-processing passes.

| Opening battle (9 frames from 3 s to 33 s) | Low (1280×720) | Medium (1280×720) | High (2560×1440) |
| --- | --- | --- | --- |
| Draw calls | 141 to 250 | 151 to 264 | 149 to 264 |
| Triangles | 55k to 67k | 109k to 129k | 109k to 129k |
| Render time per frame (SwiftShader) | 33 to 84 ms | 101 to 149 ms | 355 to 539 ms |
| Whole frame in the app loop | 37 ms | 105 ms | 383 ms |
| Building the scene, then the first frame | 156 + 232 ms | 192 + 316 ms | 187 + 319 ms |

| Medium quality, other scenes | Draw calls | Triangles | SwiftShader frame |
| --- | --- | --- | --- |
| Mentor debriefs (Belt, Coalition, Thrask, Choir) | 117 to 239 | 33k to 89k | 96 to 178 ms render |
| Thrask seat, Tuvak on the bridge | 224 to 583 | 120k to 260k | 143 to 155 ms render |
| Circuit scenes c1, c2, c6, c10 | 89 to 252 | 6k to 154k | 98 to 143 ms render |
| Choose your racer, Garage | 51, 58 | 101k, 102k | 114, 105 ms loop |
| Racing: tracks 1, 2, 3, 10 | 308, 598, 496, 661 | 124k, 163k, 130k, 305k | 119, 202, 134, 154 ms loop |
| Title screen load | | | 11.7 s (dev server, software GL) |

## The plan

| Phase | Work | Systems |
| --- | --- | --- |
| 2 | A capital-ship registry; the Dauntless and a Thrask benchmark hull; the opening battle built from them | new `capitalRegistry.ts`, `hullKit.ts`, `capitalCoalition.ts`, `capitalThrask.ts`; `cutscene.ts` |
| 3 | Every family and damage state: Coalition and Thrask damaged and wrecked, the Choir's black geometric ships, Ashfall salvage carriers (never in the historical battle); move every story scene to the registry; rebuild the track wrecks from the same hulls so the twelve-year-old wrecks match the ships that fought, keeping every collision volume and the racing tube clear | `titans.ts`, `world.ts`, `veilHeart.ts`, `corvane.ts`, every `*Cutscene.ts` and seat scene |
| 4 | Characters, Vex first: proportions, materials, faces, costume detail and animation on the existing rigs; then Nyla, Grokk, K-7, Tuvak and the crews | `characters.ts`, `mentorScene.ts` |
| 5 | Racing ships: the Scrap Comet, Pink Phantom, Iron Hauler and Echo Drone, then the rest of the field, same hitboxes and handling | `shipMesh.ts`, `exhaust.ts` |
| 6 | Cinematics and places: the Lyra Nebula battle shot by shot, the mentors' rooms, wreckage on each circuit, Circuit 10, menus and garage | the scene files, `showcase.ts`, `sky.ts` |
| 7 | Testing and optimisation: instancing, levels of detail and quality presets checked scene by scene against these numbers | `view.ts`, the registry |

## Phase 2: delivered

- **Registry** (`render/capitalRegistry.ts`). Each entry has an id, faction, class, display name, length, the damage
  states it can be built in today, and whether it fought at Lyra's Veil. `buildCapital(id, options)` returns the
  ship with its attachment points (engines, guns, flak, fire points, running lights, four camera poses), its
  simplified collision (boxes from the main hull sections), blinking lights, and a far level of detail above low
  quality. Entries today: `coalition.dauntless`, `coalition.cruiser`, `thrask.unbroken-oath`, `thrask.dreadnought`.
  The Choir and Ashfall families come in Phase 3, and are not listed until they exist.
- **Hull kit** (`render/hullKit.ts`). Lofted, chamfered sections swept through stations, chamfered plates, engine
  bells, clipped strips, lit window strips and painted lettering, all merged into one mesh per material. Any ship
  can be built whole or as one half: a section cut by the half gets a burning cap. That is how the Dauntless breaks.
- **CSV Dauntless.** A long armoured spine with a chamfered keel and a stepped prow, two flight decks layered over it
  with runways, hangar galleries between them, an island to port with a twin mast and dish, white runway lines, prow
  chevrons and fleet bands, *DAUNTLESS* on both bows, and a blue-white engine block of three big bells and four
  small. Steel-blue plate, white markings, gunmetal machinery.
- **Hegemony dreadnought, TSV Unbroken Oath.** A broad armoured bow half again as wide as the body, built of layered
  slabs with a bronze ram, a red crest and a visor slit; four segments that flare at the front like overlapping
  plates, with the engineering showing in the gaps (the core, amber coolant rings, radiator fins, pipe runs) and a
  frame rib standing proud round each gap; a squat citadel instead of a tower; two great amber engines and a third
  above. Iron, bronze and red.
- **The opening** (`cutscene.ts`) now builds both battle lines and the Dauntless from the registry, with the
  Unbroken Oath at the centre of the Hegemony line. The timings, captions, narration and skip are unchanged. One
  shot is new: from 19.7 to 21.4 s, where the narration is silent in every people's telling, the camera rides with
  the torpedo from the Oath's bow, then cuts back to the wide shot for the hit.
- **Nyla's escape pod** (`render/escapePod.ts`) replaces a plain capsule: a ten-sided armoured Coalition lifeboat in
  white ceramic with steel-blue collars, a rescue-orange band, a dark heat shield on the nose, a lit viewport each
  side, *SB-2* on its flanks, four stabiliser fins, attitude thrusters, a beacon mast and a strobe. Its ejection
  motor burns for about a second and a half and gutters out; it flies nose first, rolling slowly, and the thrusters
  puff to steady it.
- **The Thrask heavy torpedo** (`render/torpedo.ts`) replaces a glowing dot, built like the ships that fire it: a
  broad armoured warhead with a bronze ram, bronze bands and a red crest, its payload glowing white-blue through the
  seams; three armoured segments with amber coolant rings and pipe runs showing between them; four cruciform fins;
  one great amber engine flanked by two small ones. It flies nose first along its curve. Point-defence flak chases
  it and falls behind. The shot's camera checks each side of the torpedo against every hull at launch, because the
  fleets are laid out at random and a fixed camera can end up inside the next ship in the line.
- **Tests** (`test/capitalShips.test.ts`): every hull builds at every quality with finite geometry at about its
  stated length, with attachment points and collision; lower quality never costs more triangles; the Dauntless
  halves meet at the cut with burning faces; the Thrask bow is more than 1.3 times as wide as its body while the
  Coalition prow narrows; the Ashfall Belt is never marked as historical. `test/podTorpedo.test.ts`: the pod and
  the torpedo build with finite geometry (the plumes' fade colours included: a NaN there blacks out the bloom), at
  their stated lengths; the pod's motor burns and goes out and its beacon blinks; the torpedo's warhead is more than
  1.3 times as wide as its body, and its engine glow grows with distance so it still reads across the battle.

### Phase 2 numbers

Same machine, same method and the same nine frames as the baseline, taken after the change. The baseline is in
brackets.

The scene kept playing while each of these frames was captured, so each landed about 0.8 to 0.9 s after its label
(measured at medium and high). The baseline was captured the same way, so before and after still compare like for
like. The escape-pod and torpedo numbers further down freeze the scene, so they land on their exact times.

| Opening battle | Low (1280×720) | Medium (1280×720) | High (2560×1440) |
| --- | --- | --- | --- |
| Draw calls | 119 to 214 (141 to 250) | 148 to 208 (151 to 264) | 146 to 208 (149 to 264) |
| Triangles | 38k to 80k (55k to 67k) | 82k to 99k (109k to 129k) | 103k to 122k (109k to 129k) |
| Render time per frame (SwiftShader) | 31 to 86 ms (33 to 84) | 100 to 177 ms (101 to 149) | 351 to 522 ms (355 to 539) |
| Whole frame in the app loop | 37 ms (37) | 106 ms (105) | 375 ms (383) |
| Building the scene, then the first frame | 199 + 211 ms (156 + 232) | 365 + 314 ms (192 + 316) | 353 + 284 ms (187 + 319) |

- Draw calls fell at every quality, and triangles fell at medium and high. At low, the peak rose from 67k to 80k
  triangles, in the last shot, where both Dauntless halves fill the frame.
- Building the opening takes about 40 to 170 ms longer, once, before the first frame: lofting the hulls, the
  greebles and the lettering textures.
- Frame times on SwiftShader vary by tens of milliseconds from run to run. The medium 177 ms is one frame (23.2 s);
  an earlier run of the same build measured 137 ms there. The loop averages are the steadier number, and they are
  unchanged.
- None of this was measured on a real GPU.

One ship alone, seen from the quarter, as draw calls / triangles:

| Ship | Low | Medium | High |
| --- | --- | --- | --- |
| Coalition line ship, before | 21 / 7.8k | 35 / 16.1k | 35 / 16.1k |
| Coalition cruiser, after | 22 / 7.7k | 39 / 18.2k | 39 / 22.8k |
| Thrask warship, before | 19 / 5.3k | 33 / 10.7k | 33 / 10.7k |
| Hegemony dreadnought, after | 15 / 7.2k | 32 / 13.6k | 32 / 17.9k |
| TSV Unbroken Oath, after | 17 / 7.2k | 34 / 13.6k | 34 / 17.9k |
| Dauntless, before (two titan halves) | 63 / 6.3k | 77 / 8.1k | 77 / 8.1k |
| CSV Dauntless, after | 27 / 9.2k | 44 / 19.6k | 44 / 24.2k |

The new hulls carry more triangles each but fewer draw calls, because each is merged into one mesh per material. In
the battle the totals still fell at medium and high. Distant hulls there switch to their far level of detail; how
much of the drop that accounts for was not measured separately.

### Escape pod and torpedo numbers

High quality (2560×1440), the scene frozen at each time, before and after the pod and torpedo:

| Time | Before | After |
| --- | --- | --- |
| 17.5 s, the pod launches | 169 calls, 114k triangles, 337 ms | 181 calls, 116k triangles, 422 ms |
| 18.3 s, the pod's motor | 145 calls, 111k triangles, 354 ms | 147 calls, 102k triangles, 419 ms |
| 19.3 s, the pod | 154 calls, 111k triangles, 332 ms | 153 calls, 113k triangles, 355 ms |
| 19.8 to 21.3 s, the torpedo shot (new) | 236 to 238 calls, 109k triangles, 353 to 435 ms (the wide shot) | 91 to 169 calls, 71k to 119k triangles, 441 to 610 ms |
| 21.6 s, wide | 197 calls, 106k triangles, 359 ms | 229 calls, 110k triangles, 362 ms |
| 22.3 s, the hit | 211 calls, 111k triangles, 396 ms | 215 calls, 113k triangles, 473 ms |
| Building the scene, then the first frame | 374 + 321 ms | 430 + 381 ms |

The torpedo shot draws fewer calls and triangles than the wide shot it replaces, but SwiftShader takes longer over
it: the hull and the plume close up cover far more pixels, and SwiftShader's cost is per pixel.

### Not in Phase 2

- The other story scenes and the track wrecks still use the older builders (`capitalShips.ts`, `titans.ts`), so a
  Thrask ship in a later circuit's scene still has the old needle bow until Phase 3 moves it. (Done in Phase 3.)
- Damaged states for the escorts, and the Choir and Ashfall families. (Done in Phase 3.)
- Characters, racing ships, the mentors' rooms, the circuits and the menus: Phases 4 to 6.

## Phase 3: delivered

- **Every family** (`render/capitalRegistry.ts`). Ten hulls now:
  - **Coalition:** the CSV Dauntless (2.2 km), a titan-class battleship (1.5 km), a line cruiser (1 km) and a frigate
    (500 m).
  - **Thrask Hegemony:** the TSV Unbroken Oath (1.6 km), the Hegemony dreadnought (1 km) and a battery cruiser
    (1.1 km). The battery cruiser is the Iron Psalm's class: a narrower bow, three segments, one great engine and two
    small ones.
  - **The Choir** (`capitalChoir.ts`): a drone carrier (1.4 km), built for minds, not crews. It has an obsidian
    triangular keel with cyan channels along its edges and an open lattice round a lit core where a bridge would be. Two
    outriggers carry drone racks, and a grid of small engines replaces a few big ones. It has no bridge and no
    windows.
  - **The Ashfall Belt Union** (`capitalBelt.ts`), unarmed working ships:
    - a salvage mothership: an old Coalition frigate prow on an open truss, mismatched containers, cranes, grapples, a
      slab of wreck in its cradle, and three engines from three different ships;
    - a mining hauler: a drill head, open ore hoppers and a cab on top.

  The Choir and the Belt are marked as never in the historical battle (at the Veil the Choir was the 7th Fleet's
  interceptor wing, and the Belt came afterwards to clean up), and no scene set at the Veil builds them.
- **Three states for every hull** (`render/capitalDamage.ts`), as the brief sets them:
  - **Intact:** the ship in service.
  - **Battle-damaged:** breaches with torn armour curling out, burning rims, exposed ribs, fires, venting atmosphere,
    electrical arcs, loose plates drifting off and engines that falter.
  - **Twelve years later:** bigger, cold breaches with severed ribs, scorch and soot, missing armour, floating
    fragments, the Belt's salvage cut-marks with a beacon, and the odd emergency light still blinking. No rust.

  Breach sites are found by casting rays at the built hull, so they sit on its real surface whatever its shape. The
  scorch is painted in the hull shader from each breach, on the faces that took the hit. A broken half gets torn plates
  and severed ribs at the cut.

  Two options cover the story's in-between ships:
  - `powered: false` builds a ship with its lights out. The Cinder Crown under tow is built this way.
  - A damaged ship days later with nobody aboard keeps the battle's breaches but no fires. This is the Dauntless a
    week on, in the Belt's seat scene.
- **Continuity rules**, so the wreck you race past is the ship that fought:
  - A build takes exactly one number from its scene's random stream, whatever its state, half or power. Changing
    one ship's state never reshuffles the rest of the scene.
  - Named ships carry their own seed: the Dauntless and the Unbroken Oath always have the same hull.
  - Named wrecks are seeded by their name (`namedRand` in `capitalScene.ts`). The Sovereign is the same hull in the
    Circuit 2 scene and on Track 02. The Cinder Crown is the same hull at 02:10 in Field Support, intact and dark
    under tow in Circuit 7's flashback, and wrecked and being cut up in Circuit 7 today.
  - The Veil battle lines have one layout (`battleLines`). The opening builds it alive, and Circuit 10 and the ending
    build it dead from the same seed, so every wreck there is the ship that fought in that place.
  - Track 02's far wreck called *Cinder Crown* (named so before this phase) is renamed *Resolute*. The Cinder Crown
    has been in Lyra B's corona since eight days after the battle (Circuit 7), and with names now seeding hulls, the
    old name made it the same ship in two places.
- **Where each scene's ships come from:**

  | Scene | Ships |
  | --- | --- |
  | The opening | Both Veil lines through `battleLines`. The Dauntless is damaged after the hit, in two halves. |
  | Circuit 1 | The Dauntless's halves, wrecked. Today's Coalition and Hegemony ships far off, intact. |
  | Circuit 2 | The Sovereign and the Unbroken Oath in halves, and the Aurelian far off, all wrecked by name. The Sovereign and the Oath are unsalvaged. |
  | Circuit 5 | Coalition frigates at the Corvane anchorage. |
  | Circuit 6 | A Hegemony dreadnought and a battery cruiser. |
  | Circuit 7 | The Cinder Crown, as above, and a Belt salvage mothership standing off her back. |
  | Circuit 8 | The Dauntless whole and broken, the Unbroken Oath and a dreadnought. In the top-down shot the Dauntless's plate is toned down so Node 0's red reads. |
  | Circuit 10 and the ending | Both lines dead, and the Dauntless's halves wrecked. |
  | Field Support | Both fleets alive at 02:10, the Cinder Crown by name. |
  | The seat scenes | The Coalition and Thrask lines through the canopy and bridge windows. In the Belt's telling, the Dauntless a week later: broken, cold and unpowered. |
  | Track 02 | The Sovereign and the Unbroken Oath split round the racing tube, and the Aurelian, Last Light and Resolute far off. |
  | Track 03 | The Iron Psalm split round the tube. The Jadeheart Siege's battle lines (`battle.ts`, a battle still being fought) are registry battleships, cruisers and dreadnoughts at low detail, the second ship of each line damaged. |
  | Track 05 | Coalition frigates on the anchorage arms and the moored fleet. |
  | Track 10 | Both dead fleets, wrecked. |
- **Keeping the racing tube clear** (`render/clearance.ts`).
  - Each wreck's clearance proxy is now a box in the wreck's own frame, measured exactly against the track's
    centreline (`Track.centreline`) rather than by sampling the mesh. Track 02 took 5.3 s to start a race with the new
    hulls measured the old way; it now takes under 0.9 s.
  - A far wreck on the inside of a lap cannot be pushed outward, because it only meets the other side of the track.
    `pushClearShortest` tries several directions and keeps the shortest move that clears.
  - The old capital-ship builder, `capitalShips.ts`, is removed.
- **Three older bugs fixed along the way** (the first two show in main's capture as well):
  - **The ending dropped parts of the union-hall audience.** `characters.ts` merged geometries with different
    attributes, `mergeGeometries` failed, and main's capture logs that error on every frame of the ending. Every part
    now gets normals and texture coordinates before merging.
  - **The Coalition seat whited out between 25 and 38 s.** A bolt's impact callback read a shared scratch vector after
    it had been reused, so the explosions went off at the camera's look point inside the cockpit.
  - **The hull plating shader could produce a NaN** (`surfaceDetail.ts`), and bloom spreads a single bad pixel across
    the whole frame. The flaw is on main, though no frame captured on main showed it. During this phase it blacked
    out Circuit 6 at 7.5 s, where the new dreadnought fills the view. The shader now guards its normalisations and
    its screen-space derivatives.
- **Tests:**
  - `test/capitalDamage.test.ts`: every hull builds in every state with finite geometry and breaches on its surface.
    Wrecks carry beacons and no fires; damaged ships carry fires and no beacons. Broken halves are torn at the cut,
    wrecks have lost armour, and damage never shrinks with quality.
  - `test/capitalShips.test.ts`: each family has its own silhouette. The Belt is unarmed and the Choir has no bridge or
    windows. Neither appears in the historical battle.
  - `test/capitalContinuity.test.ts`:
    - the one-draw rule, for every hull, state, half and power;
    - named and unnamed hulls;
    - a wreck keeps the ship's bow and stern within 5 %;
    - named wrecks are repeatable, and no present-day track holds the Cinder Crown;
    - the battle lines are identical alive and dead;
    - the exact clearance measure agrees with the sampled mesh, and `pushClear` clears.

### Phase 3 numbers

Medium quality, 1280×720, headless Chromium with SwiftShader, the same machine and method for both columns.

- Each scene is frozen every 3 s from 1.5 s on a virtual clock.
- Draw calls and triangles come from the renderer for one render of the frame. The render time is a second render,
  timed with a pixel read.
- Main (d302966) is in brackets.
- The cut-scenes' white flash and fade are CSS, so a frozen frame can catch them partway; they are not in these
  numbers.

| Scene | Draw calls | Triangles | Render, median | Building the scene |
| --- | --- | --- | --- | --- |
| The opening | 137 to 266 | 97k to 149k | 130 ms | 406 ms |
| Circuit 1 | 64 to 301 (72 to 303) | 12k to 72k (21k to 43k) | 121 ms (109) | 362 ms (340) |
| Circuit 2 | 68 to 281 (47 to 293) | 59k to 96k (2k to 20k) | 221 ms (139) | 686 ms (169) |
| Circuit 5 | 102 to 749 (116 to 791) | 65k to 105k (122k to 183k) | 113 ms (129) | 267 ms (331) |
| Circuit 6 | 60 to 401 (60 to 404) | 11k to 48k (15k to 57k) | 101 ms (111) | 187 ms (179) |
| Circuit 7 | 70 to 261 (63 to 261) | 4k to 53k (4k to 40k) | 98 ms (97) | 335 ms (204) |
| Circuit 8 | 53 to 157 (50 to 177) | 20k to 59k (23k to 45k) | 103 ms (100) | 392 ms (182) |
| Circuit 10 | 125 to 402 (124 to 406) | 126k to 251k (123k to 168k) | 158 ms (132) | 868 ms (225) |
| The ending | 39 to 762 (39 to 725) | 4k to 897k (4k to 737k) | 165 ms (131) | 1506 ms (836) |
| Field Support | 56 to 201 (68 to 217) | 37k to 130k (105k to 139k) | 96 ms (110) | 195 ms (86) |
| Coalition seat | 55 to 160 (63 to 161) | 21k to 77k (48k to 93k) | 122 ms (144) | 101 ms (68) |
| Thrask seat | 94 to 569 (101 to 584) | 8k to 235k (51k to 261k) | 140 ms (136) | 129 ms (88) |
| Belt seat | 115 to 386 (115 to 409) | 14k to 89k (14k to 64k) | 134 ms (134) | 235 ms (156) |

The opening was measured in Phase 2 (above); this harness's run on main did not include it.

| Race start, medium | Starting the race | Draw calls | Triangles |
| --- | --- | --- | --- |
| Track 02, Titan's Fall | 855 to 895 ms (1061) | 452 (463) | 243k (150k) |
| Track 03, Jadeheart Siege | 413 ms (366) | 524 (537) | 173k (139k) |
| Track 05, Corvane Station | 296 ms (385) | 635 (677) | 163k (273k) |
| Track 10, the Veil Heart | 625 ms (478) | 692 (730) | 242k (318k) |

Every wreck group on those four tracks measures clear of the racing tube with no margin, and no run logged an error.
Main's runs logged the ending's merge error.

- **Costlier:**
  - Circuit 2 draws about four times the triangles it did, and SwiftShader takes about 80 ms longer over its median
    frame. Its wrecks were plain boxes and are now full hulls with their damage.
  - Circuit 10 and the ending take 0.6 to 0.7 s longer to build, once, before the first frame: the whole dead
    battle line is built with its damage.
  - The ending's 897k-triangle peak is the union hall at 37.5 s, the audience restored by the merge fix, not a ship.
  - Track 02 carries 93k more triangles in all, yet starts faster than main.
  - Track 03 starts 50 ms slower. An earlier run of the same build measured 690 ms there; SwiftShader runs vary.
- **Cheaper:** Circuit 5, Field Support, the seats and Tracks 05 and 10 draw fewer triangles and calls. The registry
  merges each hull into one mesh per material and switches distant hulls to their far level of detail.
- None of this was measured on a real GPU.

### Not in Phase 3

Phase 4 closed the first, second and sixth items and placed the Belt hauler; see "Phase 3 leftovers, done here" below.

- **Track 07's burning titan** (`cinder.ts`) is still its own model. The course is built round it: its ribs are
  collision, and the ribcage fork, the Crown Rings and the Molten Heart sit inside it. Moving it to the registry hull
  means refitting that course. Until then it does not match the Circuit 7 scene's Cinder Crown, which is the registry
  hull.
- **The warships building at Halcyon Yards** (`halcyon.ts`: Track 09 and the Circuit 9 launch) still come from the
  yard's own builder.
- **Two hulls are built but not placed.** The Choir drone carrier and the Belt mining hauler are in the registry and
  tested, but no scene uses them yet. No story scene so far calls for a Choir capital ship.
- **Track 10's dead fleets** are registry wrecks, but they are laid out round the racing line, not ship for ship where
  the Circuit 10 scene's `battleLines` puts them.
- **Lengths vary** from scene to scene for framing. The Dauntless is 2.2 km in the registry and up to 2.8 km in a
  close scene.
- **A few hundred vertices have no normal:** the Coalition paint and the Thrask glow meshes have zero-length normals
  on degenerate triangles from the hull kit. They are harmless now that the shader guards them; they can be cleaned up
  in Phase 7.
- Characters, racing ships, the mentors' rooms, the circuits and the menus: Phases 4 to 6.

## Phase 4: delivered

The characters are still jointed rigs built from primitives in `render/characters.ts`, as the first section of this
document says they must be. Phase 4 refines them: proportions, costume detail, materials, faces, hands, and one
animation path for everyone. None of the concept art is an implemented model; the comparisons below are renders of
the game's own code.

### Vex Corrado, the benchmark

- **Proportions.** Vex now stands as tall as Nyla, with longer legs, a longer face below the eyes and a smaller head
  in proportion (every human head is a little smaller than before). He stands with his right thumb hooked in his
  belt: `Look.lead`.
- **Costume.**
  - The orange jacket has a leather grain (a bump map; fewer, softer creases than the first try, which made the
    sleeves look segmented) and panel seams instead of a painted strap.
  - A real harness: a 3D strap over the shoulder, front and back, crossing the chest to the opposite hip, with a
    ring where it crosses.
  - A slung belt worn low on the hips, a holster bag on the right thigh with its strap, dark leather knee pads with
    straps, laced boots with a thick sole.
  - Shoulders: a deltoid run down into the arm and a yoke sloping into the neck, instead of a ball at the joint.
- **The mechanical forearm.** Armour bands with thin gold edges over a teal shell, two lit channels, a gold elbow
  hinge, and an articulated hand: a palm, four fingers of three joints each and a thumb of two, every joint its own
  pivot. The fingers move at rest, and every 7.5 s the hand flexes.
- **Face.** 3D brows on pivots (they lift, and his right one stays raised: the smirk), eyes that turn on their own,
  a lash line, skin mottling in the face texture, and ears that no longer have a rim that read as a horn.

### One rig, one animation path

- **`animateCharacter(g, t, motion)`** drives everyone the same way: breathing, weight shifting from foot to foot,
  the head turning toward a point or a direction at its own speed with the eyes leading, nods and tilts with the
  words, the hands gesturing with them, blinking, the mouth and jaw, the brows, a Thraskan's ears.
- **Manners** (`Look.manner`): Vex `easy` (loose, shrugs, the thumb comes out of the belt to make a point), Nyla
  `poised` (controlled, small movements), Grokk `heavy` (both arms, the head pushed forward), K-7 `precise` (still,
  then exact stepped tilts of the head, fingers that count as it talks, its cyan seams pulsing with each syllable),
  Tuvak `formal` (restrained). Thraskan crews default to heavy, K-7 to precise, everyone else to easy.
- **Rest pose.** A scene poses a character (seated, hands on the controls), calls `restPose`, and the animation moves
  from that pose instead of fighting it. It plays the same for the same times and does not drift.
- **Where it runs:** the mentor debriefs (the mentor looks at what they are working on, then at the camera), the
  menus' previews, the Coalition, Thrask and Belt seats. Pip, Nyla and Mason in *Who Hears It* and the Thrask bridge
  crew still use the face-only path (`animateFace`) on bodies their scenes pose.
- **Shared parts** for every costume: torso-hugging placement (`onTorso`), straps that follow the chest and back
  (`strapOver`), knee pads, finger segments, hex drums.

### The rest of the cast

- **Nyla:** a flight harness (two straps front and back), knee guards in her trim colour, and her helmet as a choice
  each scene makes: carried in her hand (as before), worn with the visor down and her face hidden, or left behind.
- **Grokk:** the shared shoulders, knee plates and boots; 3D brows; ears that flick.
- **K-7:** reads as a machine, not a person in a black suit: a hexagonal pelvis and groin plate, chest plates, five
  vertebra drums down its back with a lit strip, hex drums at the shoulders and joints, articulated hands with fine
  fingers on both arms, its seams on their own material so they pulse as it speaks.
- **Admiral Tuvak:** a dress uniform: stiff epaulettes edged and fringed in gold instead of pauldrons, worn plates,
  tusks that grow with age, a gold cord along the top of his half-cape (it was a gold ring round his shoulders), no
  knee pads.
- **Supporting cast:** Coalition crews carry rank pips on the collar, and some a headset with a boom mic or a
  tablet. Belt crews wear hard hats or cloth caps in varied colours, some with tools at the hip. EVA suits have a
  rebuilt helmet (a gold visor, a ridge and band in the crew's colour, lamps, ear housings, a chin guard, an
  antenna), a harness, a chest strap and a quick-release plate.
- **Portraits** for the four racers are rendered again from the new models (`src/assets/portraits`).

### Phase 3 leftovers, done here

- **Track 07's burning titan** is now the Cinder Crown herself: the registry's Coalition titan, wrecked, from the same
  named seed as the Circuit 7 scene, 9.6 km long along the inside of the circuit. The crown of spikes stands on her
  deck round the command tower, and the fires sit on her decks and flanks. The course was not touched: her nearest
  vertex is 1,073 units outside the racing tube, measured vertex by vertex. (The tube check that samples bounding
  boxes reports her as reaching in; a merged hull's boxes are nearly the size of the hull, so that check is too
  coarse for her.)
- **Halcyon Yards:** the warships on the yard's lines are registry hulls, Coalition and Thrask in turn ("Batch 7,
  sold to both fleets"): fitting out, nobody aboard, their windows lit by the yard. On Track 09 they are far off and
  fog-free; in the Circuit 9 scene the line is a Coalition cruiser, a Thrask dreadnought still in primer and a
  Coalition titan. The warship that launches over the final straight is still Halcyon's own model: on Track 09 its
  belly is collision, and the scene's launch is the same ship.
- **The Belt mining hauler** ("RING 9 ORE") holds station off Mining Ring 9 in the Belt's seat scene.
- **Zero-length normals:** the hull kit drops degenerate triangles when it merges a hull, so every vertex of every
  registry hull, in every state, has a normal (`test/hullNormals.test.ts`).

### Tests

- `test/characters.test.ts`: every character builds with the full rig in its manner; Vex and K-7 have articulated
  hands (four fingers of three joints and a thumb of two); faces have eyes and brows; the animation moves from the
  rest pose and gives the same pose for the same moment; two copies animated alike stay in step; a scene's own pose
  is kept; the head turns to a point; the face alone leaves the body alone; Nyla's helmet carried, worn or left.
- `test/hullNormals.test.ts`: no vertex without a normal on any registry hull in any state.

### Phase 4 numbers

Medium quality, 1280×720, headless Chromium with SwiftShader. Main (1.10.0, d1526a1) and this branch were served
side by side from the same machine and captured one after the other with the same scripts. Cut-scenes are frozen
every 3 s from 1.5 s, debriefs every 2.5 s from 1.0 s, on a virtual clock. Each cell is main, then Phase 4: the median
over the frames, with the peak in brackets.

**One character on a plain stage:**

| Character | Draw calls | Triangles |
| --- | --- | --- |
| Vex | 80 to 114 | 46.7k to 48.5k |
| Nyla | 57 to 69 | 42.3k to 44.9k |
| Grokk | 90 to 92 | 37.8k to 38.2k |
| K-7 | 92 to 137 | 33.8k to 27.6k |
| Tuvak | 94 to 82 | 40.0k to 36.2k |
| An EVA suit | 64 to 72 | 17.8k to 18.7k |

Vex and K-7 cost the most draw calls: every finger joint of a machine hand is its own pivot, and so its own mesh.

**Scenes:**

| Scene | Draw calls | Triangles | Render, median | Building the scene |
| --- | --- | --- | --- | --- |
| Belt debrief | 164 (200) to 196 (245) | 87k (92k) to 86k (96k) | 135 to 142 ms | 353 to 388 ms |
| Coalition debrief | 116 (234) to 128 (268) | 47k (132k) to 50k (139k) | 156 to 159 ms | 249 to 265 ms |
| Thrask debrief | 238 (372) to 242 (378) | 80k (120k) to 81k (121k) | 164 to 166 ms | 245 to 267 ms |
| Choir debrief | 132 (212) to 178 (257) | 33k (37k) to 27k (30k) | 94 to 92 ms | 191 to 184 ms |
| Coalition seat | 99 (160) to 104 (172) | 59k (77k) to 60k (79k) | 116 to 112 ms | 105 to 141 ms |
| Thrask seat | 196 (569) to 193 (565) | 82k (235k) to 81k (232k) | 124 to 128 ms | 119 to 133 ms |
| Belt seat | 156 (386) to 164 (394) | 61k (89k) to 65k (90k) | 126 to 132 ms | 197 to 293 ms |
| Field Support | 152 (201) to 152 (201) | 105k (130k) to 104k (130k) | 95 to 89 ms | 177 to 206 ms |
| The ending | 193 (762) to 193 (962) | 140k (897k) to 140k (987k) | 161 to 155 ms | 1,453 to 1,532 ms |
| Circuit 9 | 293 (698) to 290 (659) | 26k (48k) to 41k (90k) | 111 to 109 ms | 460 to 487 ms |

**Tracks**, one frame 1 s into the race:

| Track | Draw calls | Triangles | Starting the race |
| --- | --- | --- | --- |
| Track 07 | 830 to 845 | 198k to 225k | 406 to 622 ms |
| Track 09 | 944 to 885 | 218k to 172k | 385 to 459 ms |

- **Dearer:**
  - The ending's peak is the Ring 9 union hall at 37.5 s: its crowd now wears hats and carries tools, 90k more
    triangles in a frame that was already the heaviest in the game.
  - Circuit 9 draws more triangles and fewer calls: the line's registry hulls are merged meshes with greebles.
  - Track 07 starts about 0.2 s slower. Building the titan at medium detail takes about 90 ms, and standing her spikes
    and fires on her decks takes rays against the hull. She adds 27k triangles.
  - The Belt seat builds about 0.1 s slower with the Ring 9 hauler.
- **Cheaper:** Track 09 draws 59 fewer calls and 46k fewer triangles: the yard's own warships carried a greeble
  layer each. K-7, Tuvak and the Choir debrief (K-7) draw fewer triangles.
- SwiftShader's render times vary by 10 to 20 ms from run to run; none of these differences is bigger than that.
- None of this was measured on a real GPU.

### Not in Phase 4

- **The faces are still simple.** The heads are carved spheres with painted faces; 3D brows, lids, lashes and eyes
  that turn are as far as this phase took them. They are stylised, not sculpted.
- **Vex's jacket sleeves are still on the puffy side.** The lathe sleeve shape is shared by every jacket.
- **Not everyone animates the new way.** Pip, Nyla and Mason in *Who Hears It* and the Thrask bridge crew are posed
  by their scenes and animate only their faces. The Circuit 8 and Choir scenes have no characters.
- **No new helmet scenes.** Nyla's helmet can be worn, but no scene asks for it yet; the brief's helmet states are
  ready for Phase 6's cinematics.
- **The Choir drone carrier is still not placed.** The Choir flew no capital ships at the Veil, and no present-day
  scene so far calls for one.
- **Track 10's dead fleets** are still laid out round the racing line, not ship for ship where the Circuit 10 scene's
  `battleLines` puts them: moving them means refitting that course's clearances.
- **Halcyon's launch warship** is still Halcyon's own model (its belly is Track 09's collision).
- Racing ships, the mentors' rooms, the circuits and the menus: Phases 5 and 6.

## Phase 5: delivered

The racing ships are still built in code, from the same art-traced hulls as before (`render/shipMesh.ts`), on the
same hitboxes, stats, handling, perks, abilities and progression: nothing here is read by the race. Phase 5 adds the
machinery the brief asks for, new art for the flanks, and moving parts. The painting on top of each hull is still the
concept art; the renders below are the game's own code, not concept art.

### What each hull gained

- **Scrap Comet:** a big gimballed main bell with its actuators and cooling fins showing and a heat-blued band, an
  offset auxiliary bell on the copper pod, copper pipes over the spine with clamps, a radiator, mismatched patches
  standing proud of the hull (welded or riveted, matching the painted ones), the Coalition wing's sawn-off cannon,
  duct tape on the stub wing, a framed canopy with its crack sealed in amber resin, an antenna, ailerons and a rudder.
- **Pink Phantom:** twin bells with afterburner petals and lit rings, white leading edges, charcoal intakes, a pitot
  probe on the needle, a dorsal fairing behind a framed canopy, flush fasteners, elevons, rudders on the canted fins
  and all-moving canards.
- **Iron Hauler:** four bells in square armoured collars, a chrome ram blade with teeth, ribs and gussets on the plow,
  hydraulic rams, layered armour plates on the pods, angle iron, louvred vents, lamps, two replacement plates in other
  steel, a winch, and an armoured cab with a vision slit. No control surfaces: it is not a fighter.
- **Echo Drone:** a smooth propulsion fairing with a lit slot and vectoring vanes, circuit traces in every face, a
  sensor boss with a scanning ring that turns, knife blades at the wing tips, and a darker lacquer (obsidian, not
  silver).
- **Flank, nose and tail art** (`render/shipSideArt.ts`), painted per hull: seams, rivet rows, stencils, hazard
  bands, soot, scratches, heat tint on the nacelles, weathering. Every liveried ship (the campaign rivals, your
  campaign ship, players online) wears it in its own colour with its people's mark (the Belt's notched ring, the
  Coalition roundel, the Thrask glyph, the Choir's arcs, Halcyon's half-sun) and a hull number of its own. Your
  campaign ship wears your people's mark.

### Moving parts (`render/shipRig.ts`)

- Control surfaces turn on their hinges toward the stick, eased: ailerons and elevons with the bank and the climb,
  rudders and vanes with the turn, canards with the climb. Banking to port raises the port wing's trailing edge.
- The bells glow with the throttle and flare on boost; the throats burn brighter.
- The hull shakes with its engines inside the ship's group, so the flight path is untouched: the Scrap Comet
  rattles, the Hauler thrums slow and heavy, the Phantom barely hums, the Drone floats still.
- Damage shows on the hull: a panel sprung loose at about a third of the hull lost, a burning breach past 60% (the
  Hauler also loses an armour plate). Repairs hide them again. Smoke, fire and sparks now come from those spots.
- Manoeuvring-thruster puffs from the nose and wing tips when the stick is thrown (cyan on the Drone).
- Every hull's lit trim flares on boost (only the Drone's did before). The tail light blinks.
- The menus' showcase plays a lazy idle on the same rig.

### Detail by distance

Three levels per ship, scaled for the ship's size and the camera's zoom, the reach set by the graphics quality:
rivets, welds, fins, clamps and the canopy frames only close up; pipes, blades, collars and plates out to four times
that; beyond it only what makes the shape (bells, painted plates, the cab, lit trim), with one merged copy of the
control surfaces standing in for the moving ones.

| Hull | Far off | Middle | Close up | Before Phase 5 |
| --- | --- | --- | --- | --- |
| Scrap Comet | 3.5k | 6.1k | 10.3k | 3.8k |
| Pink Phantom | 2.9k | 3.2k | 4.8k | 2.9k |
| Iron Hauler | 7.0k | 11.3k | 16.2k | 5.7k |
| Echo Drone | 0.9k | 1.8k | 2.7k | 1.6k |

(Triangles of the hull and its machinery; flames, sprites and the belly greebles not counted. "Before" is the whole
ship as drawn alone, the same in every level.)

### Tests

- `test/racingShips.test.ts`: each hull keeps its silhouette within 10% of its planform; every vertex has a usable
  normal; machinery within a triangle budget; a throat per engine; hurt points, thruster ports and damage states;
  control surfaces where a hull has them. The rig eases surfaces toward the stick and never past their limits; a bank
  moves the wings' edges opposite ways and pulling up raises both; damage shows and goes again when mended; the bells
  glow with the throttle; the Drone floats still and the Hauler thrums. A legend keeps their own marks; every rival
  wears its people's and a hull number of its own, the same every race; your campaign ship wears your people's.

### Phase 5 numbers

Medium quality, 1280×720, headless Chromium with SwiftShader. The commit before Phase 5 (1fbaf64) and this branch were
served side by side and captured one after the other with the same scripts.

**One ship alone, close up** (everything drawn): draw calls and triangles, before to after.

| Hull | Draw calls | Triangles |
| --- | --- | --- |
| Scrap Comet | 40 to 52 | 3.8k to 12.1k |
| Pink Phantom | 44 to 58 | 2.9k to 6.6k |
| Iron Hauler | 47 to 49 | 5.7k to 17.6k |
| Echo Drone | 29 to 44 | 1.6k to 4.4k |

**A race** (Track 01, six ships, the whole frame 2.5 s in, flying each hull): before to after.

| Flying | Cruising | Boosting |
| --- | --- | --- |
| Scrap Comet | 314 calls, 130k tris to 316, 145k | 302, 125k to 297, 136k |
| Pink Phantom | 307, 126k to 332, 145k | 305, 125k to 308, 134k |
| Iron Hauler | 314, 130k to 311, 148k | 301, 124k to 293, 137k |
| Echo Drone | 309, 128k to 322, 144k | 266, 122k to 297, 135k |

**Building a ship:** the first of each hull kind in a session takes longer (Scrap Comet about 90 to 225 ms, Phantom
40 to 85, Hauler 90 to 185, Drone 55 to 85): the machinery is fitted to the hull with rays and the flank weathering
is noise. After that it is cached and every ship builds in 1 to 10 ms, a rival in a new livery included.

**Cut-scenes with racing ships**, frozen every 6 s from 1.5 s on a virtual clock: draw calls and triangles as the
median over the frames (peak in brackets), the render's median, and building the scene, before to after.

| Scene | Draw calls | Triangles | Render | Building the scene |
| --- | --- | --- | --- | --- |
| The opening | 212 (259) to 212 (259) | 116k (148k) to 116k (148k) | 167 to 160 ms | 502 to 554 ms |
| Circuit 5 | 180 (749) to 185 (786) | 78k (105k) to 78k (118k) | 145 to 149 ms | 506 to 681 ms |
| Circuit 6 | 270 (400) to 259 (358) | 36k (47k) to 48k (75k) | 140 to 138 ms | 466 to 467 ms |
| Circuit 7 | 173 (261) to 165 (300) | 32k (53k) to 44k (57k) | 123 to 128 ms | 386 to 590 ms |
| Circuit 8 | 110 (154) to 110 (172) | 46k (59k) to 46k (64k) | 134 to 132 ms | 445 to 681 ms |
| Circuit 10 | 254 (318) to 254 (339) | 220k (250k) to 220k (250k) | 216 to 214 ms | 1,012 to 1,102 ms |
| The ending | 204 (962) to 218 (962) | 140k (987k) to 146k (987k) | 222 to 217 ms | 2,200 to 2,078 ms |
| Thrask seat | 148 (565) to 149 (565) | 65k (232k) to 65k (232k) | 160 to 155 ms | 181 to 201 ms |
| Belt seat | 165 (394) to 157 (372) | 68k (90k) to 67k (100k) | 181 to 177 ms | 359 to 338 ms |

- **Dearer:** a race draws 8 to 15% more triangles: about half of it your own ship close to the camera (the
  per-ship numbers above), the rest the rivals near you. Draw calls change by -8 to +31: far-off ships draw fewer
  parts than before for the extra they carry, so the field ahead costs about what it did. The Phantom costs the most calls close up (six control surfaces, each its own mesh).
  Scenes that build a hull kind for the first time build 0.1 to 0.25 s slower (Circuits 5, 7 and 8).
- **About the same:** cut-scene render times; the differences are within SwiftShader's 10 to 20 ms run-to-run noise.
- None of this was measured on a real GPU.

### Not in Phase 5

- **The top of each hull is still the concept painting.** The new art is on the flanks, nose and tail, and the
  machinery stands on top of the painting; a rival's Phantom keeps a pink top tinted toward its colour.
- **Damage is in fixed places,** two or three states per hull, not where the hull was struck; the hit's flash and
  sparks are where they always were.
- **The cut-scenes do not run the rig:** their racing ships keep their surfaces at rest and their tail lights steady.
- **The garage and hangar show the stock hulls,** not your people's colours and mark (the race and its intro card do).
- **The weathering is procedural noise,** not hand-painted; the faction marks are small at racing distance.
- **Far off, the control surfaces stop moving** (a still copy stands in), which is invisible at that size.
- The mentors' rooms, the circuits and the menus' scenery: Phase 6.

## Phase 6: delivered

Places and cinematics: the opening battle rebuilt shot by shot, the four mentors' rooms furnished, the circuits'
wreckage made from the ships that fought, the Veil Heart, and the menus' stage. None of it is read by the race: the
racing lines, checkpoints, gates, hazards, hitboxes, the AI, the difficulty settings, saves and the multiplayer sync
are as they were. The captions, narration and dialogue are unchanged, and every scene can still be skipped.

### The Battle of Lyra's Veil, shot by shot (`render/cutscene.ts`)

The same 36.5 seconds and the same captions, now nine shots:

1. **0 to 5 s:** the nebula in depth, both fleets small across the gap.
2. **5 to 7.3 s:** tracking the Coalition line: the Dauntless with her blue-white engines, her interceptor wing in
   its flights.
3. **7.3 to 9.6 s:** from among the wing: the Thrask line across the gap, amber and broad. The wing turns as one,
   then fires. The volley at 8.8 s is where it always was.
4. **9.6 to 12.6 s:** scale. A flight skims the Dauntless's deck past her hangars and island. A blast at the
   island's base lifts her flag bridge off whole, and it tumbles away trailing smoke.
5. **12.6 to 14 s:** wide between the lines as it all erupts.
6. **14 to 19.7 s:** STARBREAK-2. Nyla Vos is hit and ejects; K-7 cannot. This shot is as it was.
7. **19.7 to 25.2 s:** the Thrask torpedo, then the Dauntless breaks in two.
8. **25.2 to 28.6 s:** close on the bow half's broken end: fires, thrown plating, guttering engines.
9. **28.6 to 36.5 s:** a dip to black, and the same wreck today. It is cold and claimed: Belt claim beacons blink on
   it, and salvage racers (Scrap Comets in their crews' colours, and a Hauler) dive for it. The two halves are the
   same seed Circuit 10 and the Belt's scenes use. This set is built under the dip, where the pause can't be seen.

**Later, in 1.19.0:** play-testing found this cut too fast to read: lines were up for 2.4 to 4.4 s, about 20
characters a second at worst. The opener is now about 74 s, with the same story and the same nine beats in longer,
slower shots, so each line plays over its scene. The volley is at 21.2 s, the hit at 37.4 s, the break at 46.2 s and
today at 59.2 s. The fleets and the dogfight move on `battleClock`, the 36.5-second timing above stretched between
those beats, so every beat is framed as before. Each line stays up for at least a second plus one second per 13
characters, in the longest way any people tells it (`test/campaign.test.ts` checks this). The interceptors and Thrask
fighters are new, more detailed models (`render/fighters.ts`). Hull names are painted, lit plating, flat on the hull
(`hullLettering`); `test/capitalShips.test.ts` checks that no name stands off its hull. The shot list is in the header
of `render/cutscene.ts`.

**Later, in 1.20.0:** the ten circuit cut-scenes and the championship ending were just as fast. They had about 37 to
56 s for 5 to 11 lines, and long lines were up for 4.2 s against the 8 to 12 s they need to read. Each scene now has a
story clock (`beats` in `data/circuitScenes.ts`, read through `storyClock`): pairs of shown time and story time that
run the scene's own shots slower between lines. Captions and fades use the shown clock. Shots, motion, particles and
cues use story time, so every shot keeps its framing and its moment and now plays slower under its line. Who Hears It
has its own clock (`HEAR_BEATS`), and the ending's clock holds still while it plays. The circuit scenes now run 64 to
82 s and the ending 111 s. The same reading rule as the opener applies, for every people's telling, and
`test/campaign.test.ts` checks it, along with each beat and caption start. Shots that were close to still and looked
frozen when slowed got slow moves. These are a crane over the graveyard's fleets, a push in between the titans'
turrets, moves on Jadeheart's platforms and fire, a crane down to the Belt's gates, and a pan past Corvane's catapult.
Thrask's wait for the tug is now a slow push in, and its slipway shot ends facing the yard's sign rather than its
edge. Cinder's flare shot rises over the plate's shade, and its heat wave is soft light rather than a slab. The
Choir's TWELVE YEARS LATER plate is larger and no longer sits in the camera's path.

**Later, in 1.21.0:** the rest of the story moved at the old pace too. Lines in the Four Seats were up for 2.9 to
4.6 s against 3.5 to 8.6 s needed, Field Support's for 4.4 s against up to 9.3 s, and every debrief ran 35.7 s with
its longest line 3.6 s short. The Seats and Field Support now run on story clocks of their own (`beats` on each
`StoryScene` in `data/storyScenes.ts`), as the circuit scenes do. Faces, mouths and breathing stay on the shown
clock, since speech is timed to the captions, and everything else runs in story time. Coalition now runs 47 s,
Thrask 64 s, Choir 48 s, Belt 64 s and Field Support 48 s. Field Support is sized to the longest way any people
tells it. Debrief lines are timed by the same reading rule (`lineSeconds` in `data/mentorScenes.ts`), so a debrief
now runs 45 to 50 s. The debriefs also have a fifth shot, so the mentor's two lines are no longer one 20-second shot:
the second line is seen from another side of the room, with the mentor still talking to you. `test/storyScenes.test.ts`
and `test/mentorScenes.test.ts` check the reading rule for every telling, and that the clocks only slow a scene and
end with it.

The sets got the detail they lacked, built with `PropKit` and two new helpers in `render/sceneKit.ts`: `greebles`
(panels, vents and boxes over a face) and `seams` (plate seams). Each set uses its own random seed, so nothing else in a
scene changes. What was added:

- **STARBREAK-2's cockpit:** side consoles with toggles and lamps, a throttle, a glare shield, dials and a worked
  dash face, pedals, the ejection handle, and pads and striped rails on the seat. The warning lamps blink red once
  the order comes.
- **The *Unbroken Oath*'s bridge:** iron ribs, a brass band, pipes and ceiling beams, the clans' banners, a hatch
  aft, and wall consoles and lockers.
- **Vex's cab:** switch banks, gauges, an overhead panel, pipes, a fire bottle, clipped manifests and a charm.
- **The work site on the Dauntless:** it is now plated in the Dauntless's own grey, so it reads as her hull and not
  a brown slab on it. It has plate seams, patches and a scorch, ribs bared across the cut, the cut's edge still
  orange, torn cables, conduits, debris, a tool bag, a sled and a tether. The falling plate has ribs underneath.
- **Node 0-B's bay:** hull seams and plating, hazard stripes round the opening, the cradle's arms and clamps, cables,
  pipes, corner lamps, and the service panel the suit stands at.
- **The debrief walls:** Vex's noticeboard has old notices under the logs, with posters, a clock, a fuse box and
  pipes round it. Nyla's locker stands in a row, open on her helmet, flight suit and boots, with a bench in front.
  The Marr yard wall has seams, rivets, patches, rust runs, a pipe, and the family's own older chain of tags.

What makes the shots:

- **Depth** (`render/nebulaBanks.ts`): big soft banks of gas (additive, in the nebula's magentas and violets) and dark
  dust lanes hang round the battle, a few in the opening shot's foreground. A camera move now parallaxes against
  them; before, the sky texture behind never moved. A bank fades as the camera nears it, so a shot can fly through
  one without hitting a wall of fog.
- **The interceptor wing** flies in thirteen flights of three. Wingmen hold station on their leader, so a flight
  turns, banks and dives as one. The Thrask fighters fly singly.
- **The flag bridge** is its own piece (`buildFlagBridgePiece` in the registry). It sits whole and lit on the island
  until it is blown off, and the island's torn base is underneath it. It is the bridge the story already puts at the
  Heart, "torn off in the first minute of the war". The shot shows it going, not who did it. At 02:10 (*Field
  Support*) the Dauntless is built without it, and Circuit 10 and the ending use the same piece.
- **Damage that waits:** a hull can be built damaged and look whole until it is hit (`showDamage` on a built
  capital). The Dauntless's scorching shows from the moment the bridge goes. A ship at each end of both lines is hit
  early the same way.
- **Thrown plating** (`render/fragments.ts`): sections of armoured hull with torn ends, folded armour slabs, broken
  rib frames and bent plates, painted with the fleets' bands. They fly off the Dauntless when the bridge goes and when
  she breaks.
- **The blast:** a white flash gone in under half a second, a soft fireball glowing through the break, a soft shock
  front and the equatorial ring. The fireball and the front used to be a lit sphere and a flat band, which read as
  discs pasted on the shot. The biggest blasts flash the screen.
- **Grading:** a lower bloom than the races', so glows stay tight. A thin violet haze sits the far line back in the
  nebula. The hulls have a duller finish, because the low key light flared glossy decks white. Bursts are capped in
  size on screen, so one beside the camera is a sharp pop, not a blur over half the frame.

Kept as the brief asks: no Ashfall ships in the battle, no Choir carriers, nothing of Node 0, and the torpedo, the
escape pod and Nyla's and K-7's shots are as Phases 2 and 4 left them.

### The mentors' rooms (`render/mentorRooms.ts`)

Each room is furnished round the same mentor, ship, shots, boards, salvage tags and dialogue. The props are built
with a small kit (`PropKit` in `render/sceneKit.ts`) that merges everything into one mesh per material, so a room
full of props costs a handful of draw calls.

- **Vex Corrado, the Belt workshop:** wall ribs and roof beams, a workbench with a tool wall, strip lamp, vice,
  toolbox and a turbine disc. Welding bottles, an orange parts rack with crates and canisters, a spare engine on a
  cradle, torn hull pieces, an I-beam hoist with its trolley, chain and hook over the Comet, yellow bay markings, and
  shaded lamps.
- **Nyla Vos, the Coalition flight deck:** columns with magenta strips, wall panels, deck seams and launch rails.
  A tactical radar and a DECK 3 flight-status board with consoles, an observation booth, and the ready line: lockers,
  a helmet shelf, the READY LINE · STARBREAK sign and a bench. A tool cart, a fuel bowser with its hose, and a pink
  strobe.
- **Grokk Marr, the Thrask engineering bay:** a portal gantry over the Hauler (hazard bands, rails, a trolley,
  chain and spreader, and an armour plate with a red band hanging from it), amber beacons, an A-frame armour rack,
  torn Thrask plating, a hydraulic press, a drive unit, a giant wrench, a tool chest, buttresses, and two sodium
  floodlights.
- **K-7, the Choir control assembly:** a hex column under the disc with cyan rings, six glassy pylons with lit edges,
  a hex halo with spokes, conduits with pulses running along them, an interface console, maintenance arms over the
  Drone with flickering tips, and four data panels.

The rooms' new lights (a bench lamp, a blue deck light, the two floodlights) are left out on the Low setting.

### Wreckage on the circuits (`render/world.ts`, `render/titans.ts`)

First an audit, circuit by circuit, of what lies along each racing line: nothing on the line, at a gate or in a
hazard changed, and no new piece is in the way. What changed is what the existing debris and the background wrecks
are made of.

- **Debris fields:** a share of every field is now hull fragments instead of rocks: Track 01 70%, 02 75%, 03 30%,
  04 25%, 05 45%, 06 30%, 07 55%, 08 65%, 10 75%, and Halcyon Yards (09) none, as a working yard. The instances, positions, sizes, spins and
  hitboxes are the same. Each fragment fills the unit sphere the rock did, and the order of the random draws is kept,
  so every field is laid out exactly as before.
- **The seven background wrecks** on Tracks 01, 03, 04 and 06 are registry hulls: Coalition and Thrask cruisers,
  frigates, battleships and dreadnoughts, mostly Thrask at Thrask Minor, some broken in two. On the Ashfall Belt a
  salvage carrier or a hauler lies alongside on cables, with cutting torches flashing on the hull. They are placed
  from the same random draws as the plain hulls they replace, then pushed clear of the racing tube like every
  registry wreck.
- **Track 07's titan** sheds hull fragments instead of rocks.

### Circuit 10: the Veil Heart (`render/veilHeart.ts`, `render/sky.ts`, `render/veilCutscene.ts`)

- Every third dead ship in the ring is broken in two (the same single random draw, so nothing else moves), and the
  broken ones hang shed plating at the break.
- Every third piece of the Heart's disc is a hull fragment.
- The Heart's glow is smaller and softer, so the dead fleets read against it rather than vanish in it. The violet
  streaks in the sky are masked into patches.
- The debris disc in the Circuit 10 scene and the ending is pieces of both fleets' hulls, not boxes.
- No new story: the Heart, the bridge and Node 0 are as Circuit 10 and the ending already show them.

### The menus and the race camera (`render/showcase.ts`, `render/view.ts`)

- **Choose Your People and Choose Your Racer:** a soft wash of each people's colour behind the pilot.
- **The Garage and the Hangar:** the ship turns on a turntable, with its rim and ticks lit in the ship's colour and
  turning with it, and a cool fill light from below the camera. Drag across to turn the ship, drag up or down to tip
  it (never under the turntable), use the wheel or a pinch to zoom, and double-click to put it back.
- **The finish camera:** once you cross the line, the camera eases off the chase view and swings slowly round your
  ship, from its quarter to its bow, while the rest of the field comes home and on behind the results. It only
  changes what is drawn: your ship is already on the autopilot. Enter, Space, pad A or Esc drops straight back to the
  chase view. The first 1.2 s ignore those, because pad A is also boost and may still be held across the line.
  **Race intros** in Settings turns it off with the intro.

### Tests

- `test/phase6.test.ts`:
  - Each fragment, at both details, fills about the unit sphere of the rock it replaces, is painted and has unit
    normals.
  - The field cut is lighter than the full one, at 130 triangles at most.
  - A seed always builds the same piece.
  - Every circuit has a hull share, and Halcyon none.
  - The prop kit merges into one mesh per material with every triangle kept and placed.
  - A plain box among painted parts takes white.
- The existing continuity tests still hold the registry wrecks out of the racing tube.

### Phase 6 numbers

Medium quality, 1280×720, headless Chromium with SwiftShader. The commit before Phase 6 (9e1dac2) was served beside
this branch and captured with the same scripts.

**The circuits** (the chase view 1.5 s after the start, and building the race): before to after.

| Circuit | Draw calls | Triangles | Starting the race |
| --- | --- | --- | --- |
| 01 The Veil Graveyard | 318 to 341 | 145k to 314k | 748 to 715 ms |
| 02 Titan's Fall | 456 to 455 | 258k to 428k | 836 to 980 ms |
| 03 Jadeheart Siege | 519 to 526 | 192k to 281k | 549 to 638 ms |
| 04 Ashfall Belt | 531 to 573 | 181k to 307k | 297 to 654 ms |
| 05 Corvane Station | 625 to 632 | 186k to 299k | 432 to 427 ms |
| 06 Thrask Minor | 552 to 571 | 213k to 320k | 371 to 655 ms |
| 07 Cinder Crown Forge | 849 to 866 | 245k to 377k | 524 to 609 ms |
| 08 The Silent Choir | 618 to 628 | 175k to 317k | 266 to 279 ms |
| 09 Halcyon Yards | 892 to 892 | 202k to 210k | 479 to 417 ms |
| 10 The Veil Heart | 711 to 728 | 262k to 434k | 1114 to 1102 ms |

**The opening**, frozen every 1.5 s: draw calls 216 to 185 (median), peak 266 to 274. Triangles 118k to 100k
(median), peak 148k to 152k. The render median is 171 to 192 ms. Building the scene took 669 ms before and 622 to
738 ms after, over four runs.

**The mentors' rooms**, frozen every 2.5 s: medians before to after.

| Room | Draw calls | Triangles | Render | Building the scene |
| --- | --- | --- | --- | --- |
| Belt workshop | 204 to 218 | 93k to 98k | 196 to 228 ms | 564 to 588 ms |
| Coalition flight deck | 143 to 153 | 53k to 57k | 218 to 246 ms | 392 to 420 ms |
| Thrask engineering bay | 245 to 258 | 93k to 96k | 249 to 312 ms | 423 to 457-569 ms |
| Choir control assembly | 182 to 197 | 29k to 30k | 124 to 133 ms | 272 to 302 ms |

**The other story scenes** that use the changed hulls, frozen every 3 s: medians before to after.

| Scene | Draw calls | Triangles | Render | Building the scene |
| --- | --- | --- | --- | --- |
| Circuit 1 | 228 to 228 | 62k to 60k | 166 to 159 ms | 1,130 to 1,033 ms |
| Circuit 10 | 248 to 249 | 216k to 249k | 215 to 228 ms | 1,275 to 1,542-2,081 ms |
| The ending | 199 to 200 | 144k to 179k | 225 to 222 ms | 2,150 to 2,511 ms |

- **Dearer:**
  - Every circuit draws more triangles: the fragments have 60 to 120 triangles where a rock had 36, and there are
    thousands of them. Draw calls barely move, because the fragments are instanced like the rocks.
  - The Ashfall Belt and Thrask Minor take about 0.3 s longer to start a race (building their registry wrecks). The
    other circuits move by -60 to +150 ms, which is within the run's noise.
  - The rooms' new point lights cost about 30 ms a frame each under SwiftShader. The Thrask bay has two. A GPU
    pays far less per light, but this was not measured.
  - Circuit 10 and the ending draw 35k more triangles (the disc's hull pieces) and build slower.
- **About the same:** the opening, which draws fewer triangles than before, and Circuit 1. Render differences under
  20 ms are within SwiftShader's run-to-run noise.
- None of this was measured on a real GPU.

### Not in Phase 6

- **No depth-of-field pass.** The depth in the opening comes from the nebula banks, haze and grading, not from blur.
- **Debris is not damaged where it is struck,** and fragments do not break further. The fragments are a handful of
  shapes, scaled, turned and tinted.
- **The mentors' rooms are dressing:** nothing in them moves but lamps, beacons, strobes, pulses and flickers.
- **The finish camera can pass through debris,** as the chase camera can.
- **The garage and hangar still show the stock hulls,** not your people's colours and mark (as Phase 5 noted).
- **The menus' cards are still stills** apart from the one with focus.
- Testing and optimisation across every scene and preset: Phase 7.

## Phase 7: delivered

Three builds were served side by side and measured with the same scripts: **1.8.0**, the last build before the
overhaul (fa01ecd); **1.13.0**, the end of Phase 6 (0eb3cdf); and **1.14.0**, this phase. Every system the overhaul
touched was tested again, every regression the measurements showed was traced to its cause, and the causes were
fixed: all but one without changing what is drawn (the exception is the mentor-room lamps on medium, below).

### What was checked

Through the real menus in headless Chromium, with the keyboard, a gamepad or touch as each row says. Races are
flown to the finish by an AI pilot in the player's seat, fast-forwarded with the game's own fixed step.

| Area | How it was checked | Result |
| --- | --- | --- |
| Every campaign people | Coalition, Thrask, Choir and Belt each from a fresh save: Choose Your People with the keyboard, the opening battle (plays, then skipped), the four explainer cards, circuit 1, the people's Seat, the circuit 1 scene, the claim race, the results and rewards, the mentor's debrief | 4 of 4, 13 checks each, no page errors. The Belt, Coalition and Thrask pilots took the podium and the claim; the Choir's autopilot came fourth (paid, no claim), so the sweep marked the claim to reach the debrief |
| Every historical cinematic | The opening, the ten circuit scenes, the championship ending, Field Support and the four Seats: built, played and skipped. Each scene's fingerprint (every object's type, transform, geometry bytes, instance matrices and colours) is identical before and after this phase's optimisations: 31 of 31 scenes | Pass |
| All mentor dialogue scenes | 36 debriefs (four peoples × circuits 1 to 9): open, play, skip, no errors | 36 of 36 |
| All ten racing circuits | From circuit 2: pay the entry fee, the circuit's scene, the claim race in the ship its mission gives against the full AI field (6 to 8 rivals), the results, the debrief; Field Support after circuit 7; in the final, the championship ending and the credits after a win (for that race only the AI field is held to 30 % throttle, so the autopilot can win). Where the autopilot missed the podium, the sweep marked the claim to open the next circuit | Pass, no page errors. Circuits 2 to 9: every check (six each, seven at circuit 7 with Field Support). The final: first place, the ending played and skipped, the credits rolled showing v1.14.0, all ten claims and the championship recorded. The autopilot's places from circuit 2: 3rd, 6th, 6th, 7th, 3rd, 2nd, 5th, 4th, 1st |
| Ship ownership and unlocks | Unit tests: every pilot starts in the Scrapper, each bought ship has a loaner trial, passing it puts the ship on sale, a win at Circuit 8 gives the Echo Drone once, older saves keep the right to buy. In the sweep: each claim race from circuit 2 to 10 launches in the ship its mission gives (lent when the pilot has none), the results record the claim, the hangar lists every ship and its state | Pass |
| Garage and upgrades | The Garage opened from the title and a part bought with Enter: paid for (50,000 → 48,300), fitted and written to the save; the save check below finds a part fitted in 1.8.0 still in the 1.14.0 garage | Pass |
| AI opponents | Eight AI ships, one lap, every track, fixed seeds, run in the 1.8.0 and 1.14.0 game code: positions, speeds, hull, laps and finish times sampled every second | Identical on 10 of 10 tracks |
| Multiplayer | A 1.14.0 host with a 1.8.0 guest, and the other way round, through the local server: lobby, room, race, both screens, results | 10 of 10 checks each way |
| Keyboard and controller | Menus, track and racer select, racing, pausing, resuming, skipping the intro and scenes; the prompts switch to the pad when it is used; d-pad and A in menus; stick, trigger and Y in the race; Start pauses, B resumes | Pass |
| Touch | The touch layout appears on a touch device; the stick steers; boost, brake and perk respond; the pause button pauses | Pass |
| Graphics quality | Low, medium and high each start a race and render; the setting is on the Settings screen and persists | Pass |
| Save compatibility | A save written by 1.8.0 loaded by 1.14.0: every field, settings applied (quality, invert Y, difficulty), the map shows the claim, the part is in the garage, a race pays out; then 1.8.0 reads the save 1.14.0 wrote | 10 of 10 |
| Cinematic skipping | Escape or Enter on every kind of story scene (the opening, the circuit scenes, the Seats, the debriefs, Field Support, the ending); the pad's A and B on a circuit scene, a Seat, and a debrief that leads into Field Support; Space, Enter and A on the race intro. One press ends one scene (see below) | Pass. Escape: 7 of 7 (1.8.0: 3 of 7). Every scene in the sweep skipped with Escape or Enter: the opening and the Seats four times each, the ten circuit scenes, 48 debriefs, Field Support, the ending. The pad: A on the Circuit 4 scene, B on a Seat, B on the Circuit 7 debrief (Field Support still plays). The race intro with Space, Enter, Escape and A |
| Resource management | Three races (Tracks 01, 10 and 07) and two story scenes (the opening, Circuit 10) opened and closed in turn, four rounds: twenty in all | Geometries 222 → 223 and textures 34 → 34; JS heap 85 → 97 MB, 11.5 MB of it in the first round (caches filling), about 0.5 MB a round after |
| Unit tests and types | `npx vitest run`, `npx tsc --noEmit` | 419 of 419 tests in 38 files; no type errors |

The first full pass ran 192 checks and failed six, all in the sweep's own expectations, not in the game: it expected
the menu after one Escape on a Seat (four failures) and on the Circuit 7 debrief, where the next scene rightly
follows (the circuit scene, Field Support), and the results straight after the ending, where the credits come
first. With those put right, the sections they touched were run again: 92 of 92. The final was then run once more
on its own, because in that rerun the autopilot came third and never reached the ending (it had won in the first
pass): 10 of 10, with the AI field held to 30 % throttle instead of 45 %.

### Bugs found and fixed

- **One Escape press could skip two scenes.** Escape is both "back" and "pause". When a scene led straight into
  another (a debrief into Field Support, a Seat into a circuit scene), the back ended the first scene and the pause
  ended the second before it was seen. On the pause screen the same press resumed the race and paused it again, so
  Escape could never resume. The same press could also pause the race straight after dropping the finish camera.
  This was already in 1.8.0: the same checks fail there (3 of 7 pass) and pass in 1.14.0 (7 of 7). Now a press
  whose back has done something lets go of the pause that comes with it (`main.ts`, `onNav`). Escape still pauses a
  race in progress.

### Performance: regressions, causes and fixes

The measurements below showed five things that the overhaul had made slower or heavier. Each was traced and fixed.
None of the fixes changes a pixel or a game result except the third, which is a quality-tier change on medium only.

1. **Building the battle scenes.** Circuit 2's scene took 1.6 s to build in 1.13.0 against 36 ms in 1.8.0, and
   Circuit 10 (1.7 s) and the ending (2.4 s) were as bad. A CPU profile put the time in three's `Mesh.raycast`:
   placing each ship's painted name and finding its breach sites casts some hundreds of rays at merged hulls of
   tens of thousands of triangles, and three tests every ray against every triangle.
   - **Fix:** `render/fastRay.ts` gives those hulls a box tree over their triangles, built on the second ray and
     dropped once the scene is built, and the painted-name search remembers the points it has already measured.
     Each triangle still goes through three's own test, so the answers are the same to the last bit:
     `test/fastRay.test.ts` casts 600 rays (outside, inside, along the axes, near and far limits) at four registry
     hulls, intact, damaged and wrecked, moved, turned and scaled, and every field of every hit matches three's.
     The scene fingerprints match too.
   - **Result:** ray time on those hulls 250 → 64 ms, 290 → 28 ms, 163 → 23 ms and 197 → 18 ms. Building
     Circuit 2 1,599 → 329 ms, Circuit 10 1,655 → 696 ms, the ending 2,442 → 1,584 ms; all 21 story scenes together
     9.1 → 5.4 s (median of five builds each, table below).
2. **Rendering a damaged hull close up.** The scorch-and-ember shader on damaged hulls loops over up to 32 burn
   sites per pixel with a variable index, which a software renderer runs slowly: it was 282 of the 475 ms of
   Circuit 2's worst frame.
   - **Fix:** the loop is unrolled at compile time (three's `#pragma unroll_loop_start`), so every site is read at
     a fixed index. The arithmetic is unchanged.
   - **Result:** frames rendered with both shaders in the same page, same camera: Circuit 2 at 13.5 s 432 → 232 ms,
     at 31.5 s 381 → 226 ms, Circuit 10 at 10.5 s 296 → 208 ms; 0 pixels differ in any of nine frames compared
     (story scenes and races). Where little scorched hull is on screen, the time is unchanged.
3. **The mentors' rooms.** The lamps the rooms gained in Phase 6 were real point lights on medium as well as high
   (low already left them out). A light costs every lit pixel in the room each frame.
   - **Fix:** lamps follow the quality setting (`lampsFor` in `render/mentorRooms.ts`): high keeps the point
     lights; medium paints each lamp's pool of light on the floor instead (Nyla's flight deck and Grokk's bay; Vex's
     small bench lamp is left out); low is as it was. **This is a visible change on medium:** those corners are lit
     by the rooms' key and fill lights and the painted glow, not by a lamp of their own. High and low are as they were.
   - **Result:** about 10 ms a frame per lamp on medium (table below).
4. **Debris triangles on the circuits.** The Phase 6 fragments have 60 to 120 triangles where a rock had 36, and
   each look was one instanced mesh holding every piece round the lap, so all of them were drawn every frame.
   - **Fix:** the debris is split into twelve stretches of the lap, one instanced mesh per look per stretch, each
     culled on its own (`DEBRIS_CHUNKS` in `render/world.ts`). The pieces, their order and their random draws are
     the same.
   - **Result:** rendered both ways in one page from four cameras each: triangles drawn 2.07M → 1.73M on Track 01,
     1.90M → 1.68M on Track 04, 2.88M → 2.52M on Track 10; draw calls 2,020 → 1,646, 4,454 → 4,345 and 3,047 →
     2,821. Eleven of the twelve frames are identical to the pixel; one Track 04 frame differs by a fraction of a
     pixel (largest channel difference 5 of 255).

5. **Texture memory on the circuits.** Each racing ship wrapped the painted art canvases it was given in textures of
   its own, so on Track 06 the nine racing Haulers and the yards' six parked ones uploaded the same top art fifteen
   times (1.8.0 did the same), and the Phase 5 flank art added a 1024 × 512 canvas per hull on top. Track 06
   asked the GPU for 68 MB of textures in 1.13.0 against 32 MB in 1.8.0.
   - **Fix:** one texture per canvas (`canvasTex` in `render/shipMesh.ts`). The canvases were already cached, so
     ships of a kind share their top art and heat maps, and rivals in the same colours their flanks. A ship's own
     flanks are still its own. `test/shipTextures.test.ts` checks it (it fails on 1.13.0).
   - **Result:** texture memory per race 26.1 → 23.4 MB on Track 01, 67.6 → 46.2 MB on Track 06, 38.1 → 28.8 MB on
     Track 08; 376 → 311 MB summed over the ten tracks (Track 10 is unchanged: its finale liveries are all different).
     Rendered both ways in the same page and frame on four tracks: 0 pixels differ. Frame times moved within the
     noise (+3 %, +3 %, −7 %, −10 %).

Measured and left as they are:

- **Race frames** are close to 1.8.0 overall under SwiftShader: over the 30 moments measured, 1.14.0 takes ×1.02 the
  time of 1.8.0 for a frozen frame and ×1.03 for a live one (×0.93 and ×0.95 of 1.13.0). Some moments are slower:
  Track 06 at 20 s 206 → 245 ms, Track 02 at 20 s 268 → 306 ms, Track 01 at 20 s 189 → 210 ms; others are faster
  (Track 04 at 20 s 339 → 284 ms, Track 07 at 20 s 301 → 271 ms). Hiding each part of those three frames in turn, in
  1.8.0 and in 1.14.0, puts the extra time in the overhaul's new content and spreads it out: on Track 01 the registry
  wrecks that replaced the box-built ones cost about 18 ms, and the debris about what the old rocks did (39 ms for
  153k triangles, against 46 ms for 99k); on Track 02 the big wreck groups 129 → 143 ms; on Track 06 the debris
  27 ms. No part is above about a fifth of the frame. The part timings are noisy (±15 ms), so they show where the
  time goes, not to the millisecond. A GPU pays far less per pixel than SwiftShader, but this was not measured on one.
- **Starting a race** for the first time takes 0.4 to 1.1 s under SwiftShader (Track 01 is already built for the
  title screen), no slower than 1.8.0 (the race table's last column; one sample each).
- **The story scenes render** ×1.05 the time of 1.8.0 (geometric mean of 21 scenes; ×0.95 of 1.13.0). The slowest
  against 1.8.0 are Circuit 2 (215 → 281 ms: a damaged capital hull now fills the screen where a 5k-triangle box hull
  did) and the debriefs in the new rooms (Grokk's 222 → 268 ms, Vex's 179 → 213 ms).
- **The ending** builds in about 1.6 s (0.83 s in 1.8.0): the battlefield's damaged hulls and the crowd in
  "Who Hears It". It happens once, behind a fade.
- **Choose Your People, the first time it opens,** takes about 4.1 s under SwiftShader (3.1 s in 1.8.0). Most of
  that is the GPU compiling and rendering the four people's stills in the showcase's own WebGL context (2.3 s of
  `toDataURL`), not the game's code. It happens once a session.
- **Memory.** The JS heap is 6 to 22 MB higher in a race than in 1.8.0 (15 MB on average) and 67 MB higher in the
  ending (169 against 103 MB). What a race asks the GPU to hold is about twice 1.8.0's (32 to 59 MB against 16 to 35 MB): the ships'
  flank art (2.7 MB per distinct hull) and the wrecks' and fragments' geometry. Opening and closing twenty scenes and
  races in turn leaves the geometry and texture counts where they started.
- **Loading.** The production download grew from 1.59 to 1.75 MB. The game's own start-up, to a built title screen,
  takes about 0.8 s against 0.55 s. A cold load to the title takes 15.5 s in all three builds: 14.5 s of it is the
  software renderer's first 3D frame, which is the same in 1.8.0 and tells nothing about a GPU.

### The measurements

Every number is 1.8.0 → 1.13.0 → 1.14.0, measured in headless Chromium on SwiftShader (a software renderer: see the
limits below) at 1280 × 720 and medium quality, on the dev builds with the game's own `window.app` hooks, except
the loading table, which uses each version's production `site/`. The three builds ran side by side in one browser
and took turns, so a slow spell on the machine fell on all three alike. The scripts are described in "How it was
measured" below.

**Story scenes**, medium, 1280×720. Build: median of five builds, each after a full garbage collection, the three builds in rotation. Frame: the scene's frozen frame rendered seven rounds in turn across the builds at every 3 s of the scene, median at each time, then the median over the times; frames per second is 1000 divided by that. Draw calls and triangles are the medians over the same times.

| Scene | Build ms | Frame ms | Frames per second | Draw calls | Triangles |
| --- | --- | --- | --- | --- | --- |
| The opening | 111 → 476 → 482 | 195 → 245 → 222 | 5.1 → 4.1 → 4.5 | 232 → 187 → 187 | 121k → 102k → 102k |
| Circuit 1 | 71 → 379 → 216 | 159 → 232 → 170 | 6.3 → 4.3 → 5.9 | 256 → 256 → 256 | 35k → 61k → 61k |
| Circuit 2 | 36 → 1599 → 329 | 215 → 332 → 281 | 4.6 → 3.0 → 3.6 | 93 → 94 → 94 | 5k → 71k → 71k |
| Circuit 3 | 32 → 22 → 21 | 138 → 140 → 138 | 7.2 → 7.2 → 7.3 | 90 → 90 → 90 | 3k → 3k → 3k |
| Circuit 4 | 57 → 54 → 50 | 256 → 252 → 253 | 3.9 → 4.0 → 3.9 | 387 → 387 → 387 | 29k → 29k → 29k |
| Circuit 5 | 172 → 245 → 260 | 195 → 170 → 181 | 5.1 → 5.9 → 5.5 | 201 → 185 → 185 | 135k → 78k → 78k |
| Circuit 6 | 103 → 140 → 154 | 165 → 161 → 171 | 6.0 → 6.2 → 5.8 | 272 → 259 → 259 | 37k → 48k → 48k |
| Circuit 7 | 91 → 453 → 241 | 149 → 156 → 150 | 6.7 → 6.4 → 6.7 | 196 → 175 → 175 | 23k → 45k → 45k |
| Circuit 8 | 99 → 439 → 303 | 141 → 154 → 141 | 7.1 → 6.5 → 7.1 | 98 → 114 → 114 | 42k → 53k → 53k |
| Circuit 9 | 45 → 121 → 123 | 148 → 158 → 165 | 6.7 → 6.3 → 6.1 | 289 → 250 → 250 | 21k → 44k → 44k |
| Circuit 10 | 144 → 1655 → 696 | 175 → 226 → 195 | 5.7 → 4.4 → 5.1 | 256 → 261 → 261 | 154k → 256k → 256k |
| The ending | 830 → 2442 → 1584 | 200 → 248 → 214 | 5.0 → 4.0 → 4.7 | 213 → 245 → 245 | 141k → 187k → 187k |
| Field Support | 127 → 404 → 350 | 153 → 128 → 133 | 6.5 → 7.8 → 7.5 | 134 → 149 → 149 | 126k → 104k → 104k |
| Seat: Belt | 49 → 225 → 200 | 178 → 204 → 188 | 5.6 → 4.9 → 5.3 | 205 → 157 → 157 | 33k → 67k → 67k |
| Seat: Coalition | 61 → 146 → 140 | 185 → 166 → 162 | 5.4 → 6.0 → 6.2 | 95 → 103 → 103 | 82k → 60k → 60k |
| Seat: Thrask | 88 → 203 → 205 | 193 → 181 → 181 | 5.2 → 5.5 → 5.5 | 208 → 190 → 190 | 116k → 85k → 85k |
| Seat: Choir | 11 → 7 → 7 | 99 → 97 → 100 | 10.1 → 10.3 → 10.0 | 151 → 151 → 151 | 4k → 4k → 4k |
| Debrief: Vex | 25 → 20 → 22 | 179 → 222 → 213 | 5.6 → 4.5 → 4.7 | 167 → 218 → 218 | 88k → 98k → 98k |
| Debrief: Nyla | 16 → 24 → 26 | 210 → 241 → 229 | 4.8 → 4.1 → 4.4 | 117 → 153 → 154 | 47k → 57k → 57k |
| Debrief: Grokk | 14 → 23 → 22 | 222 → 296 → 268 | 4.5 → 3.4 → 3.7 | 238 → 257 → 259 | 80k → 96k → 96k |
| Debrief: K-7 | 20 → 20 → 18 | 126 → 130 → 136 | 8.0 → 7.7 → 7.4 | 133 → 198 → 198 | 33k → 30k → 30k |

All 21 scenes, 1.8.0 → 1.13.0 → 1.14.0: build time summed 2202 → 9097 → 5449 ms; frame time 1.14.0 against 1.8.0 ×1.05 (geometric mean), against 1.13.0 ×0.95.

**Races**, medium, 1280×720: the same race in each build (fixed seeds, the player flown by a fixed-seed AI pilot, the same virtual clock, checked to be in the same place at each moment). At 5, 20 and 40 s the frozen frame is rendered seven rounds in turn (median), then ten live frames (simulation, HUD and render) in turn. Starting the race is the first start of that track in the page, one sample.

| Track | Same race | Frozen frame ms at 5 / 20 / 40 s | Live frame ms, mean (frames per second) | Draw calls | Triangles | Starting the race ms |
| --- | --- | --- | --- | --- | --- | --- |
| Track 01 | yes | 171 / 189 / 160 → 183 / 235 / 220 → 176 / 210 / 187 | 173 (5.8) → 204 (4.9) → 191 (5.2) | 312 → 350 → 365 | 128k → 328k → 224k | 45 → 31 → 41 |
| Track 02 | yes | 186 / 268 / 188 → 237 / 351 / 166 → 214 / 306 / 156 | 249 (4.0) → 292 (3.4) → 277 (3.6) | 275 → 290 → 303 | 131k → 362k → 203k | 1472 → 1263 → 956 |
| Track 03 | yes | 214 / 160 / 215 → 226 / 196 / 274 → 207 / 179 / 228 | 200 (5.0) → 241 (4.2) → 215 (4.6) | 421 → 414 → 430 | 136k → 276k → 198k | 864 → 824 → 775 |
| Track 04 | yes | 216 / 339 / 177 → 232 / 386 / 202 → 215 / 284 / 210 | 250 (4.0) → 270 (3.7) → 244 (4.1) | 705 → 746 → 761 | 147k → 257k → 149k | 936 → 889 → 702 |
| Track 05 | yes | 215 / 256 / 282 → 223 / 263 / 268 → 208 / 245 / 262 | 256 (3.9) → 260 (3.9) → 253 (4.0) | 806 → 771 → 814 | 299k → 324k → 286k | 1204 → 754 → 718 |
| Track 06 | yes | 232 / 206 / 253 → 280 / 254 / 287 → 246 / 245 / 280 | 243 (4.1) → 270 (3.7) → 264 (3.8) | 676 → 670 → 708 | 186k → 344k → 252k | 1022 → 1160 → 909 |
| Track 07 | yes | 239 / 301 / 399 → 254 / 292 / 386 → 230 / 271 / 391 | 320 (3.1) → 319 (3.1) → 304 (3.3) | 726 → 750 → 770 | 171k → 344k → 247k | 1193 → 1119 → 868 |
| Track 08 | yes | 153 / 514 / 176 → 170 / 535 / 202 → 173 / 499 / 193 | 283 (3.5) → 302 (3.3) → 294 (3.4) | 456 → 508 → 528 | 146k → 295k → 171k | 1231 → 429 → 398 |
| Track 09 | yes | 251 / 195 / 194 → 257 / 196 / 190 → 250 / 192 / 187 | 223 (4.5) → 217 (4.6) → 219 (4.6) | 624 → 564 → 570 | 171k → 153k → 141k | 1108 → 653 → 681 |
| Track 10 | yes | 254 / 200 / 259 → 288 / 208 / 278 → 264 / 199 / 269 | 237 (4.2) → 257 (3.9) → 248 (4.0) | 685 → 710 → 730 | 324k → 422k → 356k | 991 → 1408 → 1146 |

Over all 30 moments, 1.14.0 against 1.8.0: frozen frames ×1.02, live frames ×1.03 (geometric mean); against 1.13.0: ×0.93 and ×0.95. Below 1 is faster.

**Memory**, medium: the JS heap after a full garbage collection with the scene open, and what the scene asks the GPU to hold (vertex, index and instance buffers and textures, each counted once; render targets and shader programs not counted). One build at a time.

| Scene | JS heap MB | GPU buffers and textures MB | of which textures MB | Geometries uploaded after one frame | Textures uploaded after one frame | Shader programs |
| --- | --- | --- | --- | --- | --- | --- |
| Title screen | 22.2 → 33.4 → 33.7 | 7.6 → 11.8 → 11.8 | 6.7 → 2.1 → 2.1 | 25 → 38 → 38 | 23 → 21 → 21 | 27 → 29 → 29 |
| The opening | 31.5 → 60.4 → 62.1 | 7.9 → 29.4 → 29.4 | 4 → 8.7 → 8.7 | 166 → 148 → 148 | 32 → 29 → 29 | 43 → 47 → 47 |
| Circuit 2 | 28.6 → 52.4 → 54.5 | 17.3 → 39.2 → 39.1 | 16.3 → 26.3 → 26.3 | 140 → 124 → 124 | 34 → 31 → 31 | 43 → 43 → 43 |
| Circuit 10 | 33.4 → 71.4 → 75.2 | 17.2 → 48.4 → 48.4 | 12.7 → 18.8 → 18.8 | 167 → 200 → 200 | 49 → 29 → 29 | 45 → 46 → 46 |
| The ending | 102.5 → 165.4 → 169.2 | 15.8 → 44 → 44 | 11.4 → 14.8 → 14.8 | 180 → 209 → 209 | 42 → 35 → 35 | 49 → 54 → 54 |
| Debrief: Grokk | 32.4 → 47.8 → 48.1 | 13.3 → 18.3 → 18.3 | 12 → 15.3 → 15.3 | 147 → 183 → 185 | 38 → 44 → 44 | 41 → 47 → 48 |
| Track 01 | 31.5 → 46.3 → 46.5 | 16.4 → 39.3 → 36.6 | 14.8 → 26.1 → 23.4 | 54 → 59 → 59 | 29 → 30 → 30 | 31 → 33 → 33 |
| Track 02 | 33.8 → 53.5 → 55.6 | 16.9 → 47.5 → 43.5 | 14.8 → 28.8 → 24.8 | 94 → 87 → 87 | 35 → 34 → 34 | 34 → 32 → 32 |
| Track 03 | 35.3 → 50.5 → 51.6 | 17 → 48.4 → 43.1 | 14.8 → 34.2 → 28.8 | 168 → 129 → 129 | 35 → 35 → 35 | 41 → 43 → 43 |
| Track 04 | 36.3 → 51.8 → 54 | 20.1 → 48.4 → 44.4 | 18 → 34.7 → 30.7 | 135 → 163 → 163 | 40 → 42 → 42 | 35 → 39 → 39 |
| Track 05 | 42.8 → 53.8 → 54 | 25.1 → 52.9 → 47.5 | 17.5 → 37.6 → 32.3 | 110 → 91 → 91 | 27 → 31 → 31 | 27 → 30 → 30 |
| Track 06 | 39 → 53.2 → 55.1 | 34.5 → 79 → 57.6 | 32.1 → 67.6 → 46.2 | 197 → 196 → 196 | 30 → 37 → 34 | 31 → 35 → 35 |
| Track 07 | 41 → 49.8 → 51 | 17.2 → 42.6 → 34.6 | 14.1 → 35.4 → 27.4 | 78 → 73 → 73 | 27 → 30 → 30 | 34 → 35 → 35 |
| Track 08 | 39.3 → 45.6 → 45.8 | 15.6 → 40.8 → 31.5 | 14.1 → 38.1 → 28.8 | 61 → 64 → 64 | 25 → 28 → 28 | 31 → 31 → 31 |
| Track 09 | 46.5 → 56.8 → 57 | 21.7 → 50.2 → 44.8 | 16 → 36.8 → 31.4 | 136 → 84 → 84 | 30 → 32 → 32 | 37 → 37 → 37 |
| Track 10 | 48.4 → 66.6 → 69.8 | 23.9 → 58.9 → 58.9 | 16.7 → 36.8 → 36.7 | 147 → 150 → 150 | 31 → 32 → 32 | 35 → 38 → 38 |

**Loading the production build** (each version's `site/` folder served locally, cold cache, five loads each in rotation, median): from navigation to the title screen's first button.

| | 1.8.0 | 1.13.0 | 1.14.0 |
| --- | --- | --- | --- |
| Time to title ms | 15493 (15065–15745) | 15614 (15330–15956) | 15461 (15168–15647) |
| Downloaded MB | 1.59 | 1.74 | 1.75 |
| Files | 3 | 3 | 3 |
| JS heap at title MB | 10.2 | 20.5 | 20.7 |
| The game's own start-up: title screen built, ms (two loads) | 555 and 550 | 884 and 742 | 794 and 817 |
| Then the first 3D frame back from the software renderer, ms (two loads) | 14893 and 14723 | 14869 and 15165 | 15130 and 15044 |

### How it was measured

The Playwright scripts that took these numbers ran outside the repository, against the three dev servers side by
side; this is what each did, so the measurements can be repeated.

- **Requests to draw are taken out of the game's hands.** Each page's `requestAnimationFrame` is replaced by a
  queue that the script runs one frame at a time with a fixed 1/60 s step, from the same clock origin in every page.
  No page draws while another is timed, and every page reaches the same simulation step at the same moment.
- **The same race in every build.** The rivals' AI seeds are fixed, the player is flown by an AI pilot with a fixed
  seed, and the player's progress round the lap is compared at each moment: "Same race: yes" in the table means
  it matched in all three builds to the hundredth of a unit (the cameras agreed to within 0.2 units).
- **Frozen frames** render the scene as it stands seven times per build, A B C A B C…, and take the median, read
  back with `readPixels` so the time includes the renderer finishing. **Live frames** run the game's own frame
  (simulation, HUD, render). **Builds** are timed five times each in rotation, each after a full garbage collection.
- **The seeded-race check** runs the 1.8.0 and 1.14.0 game code (`src/game`, `src/data`) in Node: eight AI pilots,
  every track, fixed seeds, positions, speeds, hull, laps and finish times sampled every second.
- **Pixel checks** render the same frame both ways in the same page (before and after a change), so nothing but the
  change differs.
- **Memory** is the JS heap after a forced garbage collection (`--enable-precise-memory-info`), and the bytes of the
  vertex, index, instance and texture data the scene's objects use, each counted once.
- **Loading** serves each version's `site/` with a static server and loads it with a cold cache, five times each in
  rotation.

### Before and after

Contact sheets of 1.8.0 (left) against 1.14.0 (right), the same camera at the same moment, at medium and 1280 × 720,
were made from the two captures and handed over with this phase (they are not committed):

- **Tracks 01 to 05 and 06 to 10:** each circuit from the racing line, 60 % of the way round.
- **Cinematics:** the opening at 7.5 s and 22.5 s, Circuit 2 at 13.5 s, Circuit 10 at 10.5 s, the ending at 37.5 s.
  The opening was re-cut shot by shot in Phase 6, so at 7.5 s 1.8.0 is still on its title card where 1.14.0 is
  on the Belt's view of the fleets.
- **Scenes:** Field Support at 9 s, the Thrask Seat at 10.5 s, and the debriefs of Vex, Nyla and Grokk at 7.5 s.
- **Menus:** the title, Choose Your People, Choose Your Racer and the garage.

The sheets were taken after every Phase 7 change that can alter a pixel (the debris stretches and the lamps on
medium); the texture sharing that came after them leaves every pixel as it was (see above).

### What changed, file by file

From 1.8.0 to 1.14.0, in `src`, `test` and `docs`: 77 files, 8,409 lines added and 1,164 removed. In `src` 18 files
are new, 45 changed and one removed; 11 test files are new; `docs/VISUAL_OVERHAUL.md` is new and `docs/CAMPAIGN.md`
changed. Phase 7 alone changed 10 files in `src` and `test` (379 lines added, 38 removed).

| Area | Files | What changed |
| --- | --- | --- |
| Capital ships (new) | `render/capitalRegistry.ts`, `hullKit.ts`, `capitalCoalition.ts`, `capitalThrask.ts`, `capitalChoir.ts`, `capitalBelt.ts`, `capitalDamage.ts`, `capitalScene.ts` | The registry, the hull kit, four families, three damage states, scene placement |
| Capital ships (removed) | `render/capitalShips.ts` | The old box-built warships |
| Story props (new) | `render/escapePod.ts`, `torpedo.ts`, `nebulaBanks.ts`, `fragments.ts` | Nyla's pod, the Thrask torpedo, the nebula in depth, debris cut from the ships that fought |
| Story scenes | `render/cutscene.ts`, `battle.ts`, `titans.ts`, every `*Cutscene.ts`, `seat*.ts`, `fieldSupport.ts`, `veilHeart.ts`, `sky.ts`, `sceneKit.ts` | Built from the registry; the opening shot by shot; Circuit 10's finale |
| Racing ships (new) | `render/shipDetail.ts`, `shipParts.ts`, `shipSideArt.ts`, `shipRig.ts` | Machinery in three levels of detail, flank art, moving parts |
| Racing ships | `render/shipMesh.ts`, `exhaust.ts`, `surfaceDetail.ts` | Rebuilt hulls on the same hitboxes; thruster puffs, trim that flares on boost, smoke from the hull's own damage points; the plating shader guarded against zero normals |
| Characters | `render/characters.ts`, `mentorScene.ts`, `mentorRooms.ts` (new), the four portraits | One rig and animation path; the mentors' rooms |
| Circuits | `render/world.ts`, `clearance.ts`, `corvane.ts`, `cinder.ts`, `halcyon.ts`, `data/track02.ts`, `data/track03.ts`, `data/trackTypes.ts`, `game/track.ts` | Registry wrecks clear of the racing tube; debris fragments in culled stretches. The data changes are visual fields only (a wreck's hull and salvage marks, a read-only centreline for the clearance checks) |
| Menus and race view | `render/showcase.ts`, `render/view.ts`, `ui/raceIntro.ts`, `ui/cutsceneUi.ts`, `ui/styles.css` | Previews, the finish camera, caption timing |
| Game | `main.ts`, `game/campaign.ts`, `data/racers.ts`, `core/audio.ts` | Scene wiring, the Escape fix, a livery's people (visual), the audio crackle fix |
| Phase 7 | `render/fastRay.ts` (new), `capitalScene.ts`, `capitalDamage.ts`, `world.ts`, `mentorRooms.ts`, `mentorScene.ts`, `shipMesh.ts`, `main.ts` | Exact ray trees for big hulls, the unrolled scorch loop, debris in stretches, the lamps by quality, shared ship textures, the Escape fix |
| Tests (new) | `capitalShips`, `capitalDamage`, `capitalContinuity`, `hullNormals`, `podTorpedo`, `characters`, `racingShips`, `phase6`, `audio`, `fastRay`, `shipTextures` (`test/*.test.ts`) | See each phase |
| Docs | `docs/VISUAL_OVERHAUL.md` (new), `docs/CAMPAIGN.md`, `README.md` | |

### How it fits together

Everything is still built in code at load time; there are no model files.

- **Capital ships.** One registry (`capitalRegistry.ts`) names every hull, its people, class, length, the states
  it can be built in and whether it fought at Lyra's Veil. Each family has a builder (`capitalCoalition.ts`,
  `capitalThrask.ts`, `capitalChoir.ts`, `capitalBelt.ts`) written with the hull kit (`hullKit.ts`: lofted and
  chamfered sections, plates, bells, lettering, merged into one mesh per material). `capitalDamage.ts` turns any
  hull into its battle-damaged or twelve-years-later state, finding breach sites by casting rays at the built
  surface and painting scorch from them in the hull shader. `capitalScene.ts` places hulls in a scene: lines of
  battle, painted names on the flanks, levels of detail. The opening, every story scene and every track wreck ask
  the registry for their ships, so the wrecks on the circuits are the ships that fought.
- **Racing ships.** `shipMesh.ts` builds each hull on its unchanged hitbox; `shipDetail.ts` and `shipParts.ts` add
  machinery in three levels of detail; `shipSideArt.ts` paints the flanks; `shipRig.ts` moves the control surfaces,
  bells, shake and damage from the ship's own state, inside the ship's group, so the flight path is untouched.
- **Characters.** One rig and one animation path for everyone (`characters.ts`: `animateCharacter`, manners, rest
  poses); `mentorScene.ts` and `mentorRooms.ts` put each mentor in their own room for the debriefs.
- **Places.** `world.ts` builds each circuit's dressing, with the debris from `fragments.ts` (pieces of the ships
  that fought) instanced in culled stretches of the lap; `titans.ts`, `veilHeart.ts` and the circuit files place
  registry wrecks clear of the racing tube (`clearance.ts`); `nebulaBanks.ts` and `sky.ts` give the battle its depth.
- **What stays apart from all this:** the simulation (`game/`), collision, the AI, saves, multiplayer, narration and
  subtitles. Rendering reads the simulation and never writes to it; the seeded-race comparison above is the check.

Where cost is controlled:

| Mechanism | Where | What it does |
| --- | --- | --- |
| Quality presets | `view.ts` | Pixel ratio, antialiasing, bloom, particle counts, surface detail; the mentors' lamps (`lampsFor`) |
| Merging | `hullKit.ts`, `PropKit` in `sceneKit.ts` | A hull or a prop set is one mesh per material, so a 2 km warship is a handful of draw calls |
| Instancing and culling | `world.ts` | Debris and plates are instanced per look and per stretch of the lap; stretches out of view are not drawn |
| Levels of detail | `capitalRegistry.ts`, `shipDetail.ts` | A far version of each capital hull above low quality; three levels of machinery on the racing ships |
| Shared textures | `shipMesh.ts`, `shipSideArt.ts` | The ships' painted art is drawn once per look and uploaded once, whatever the number of ships wearing it |
| Ray trees | `fastRay.ts` | Exact ray tests against big hulls while a scene is built, then dropped |
| Unrolled shader loop | `capitalDamage.ts` | The scorch loop reads each burn site at a fixed index |
| Build once | the scene files | Scenes and circuits are built when they start and disposed when they end; geometry and texture counts return to where they were |

### Remaining limitations and unfinished asset requirements

Measured, not fixed:

- **All numbers here are from SwiftShader,** a software renderer on the CPU, in headless Chromium. They compare one
  build with another on one machine. They are not frame rates on a GPU, a Steam Deck or a player's PC; that
  measurement still has to be made on real hardware.
- **Some race moments are slower than in 1.8.0 under SwiftShader** (up to +19 %, Track 06 at 20 s), though the
  races overall are within 3 %. The extra time is the new wrecks, debris and ships, spread over the frame (see
  above). The quality presets are the lever: on the Track 01 grid low draws 196k triangles where medium
  draws 306k (high 407k).
- **Memory is higher:** a race holds about twice 1.8.0's GPU buffers and textures, mostly flank art and wreck
  geometry; the JS heap is about 15 MB higher in a race and 67 MB higher in the ending.
- **Choose Your People's first opening** costs about 4 s under SwiftShader, once a session.
- **The ending builds in about 1.6 s,** once, behind a fade.
- **On medium and low the mentors' rooms use painted pools of light** for their lamps instead of point lights.

Still open from earlier phases:

- **Characters are jointed rigs of primitives,** stylised rather than sculpted: carved heads with painted faces, 3D
  brows, lids and eyes. Vex's sleeves are still on the puffy side. Pip, Nyla and Mason in *Who Hears It* and the
  Thrask bridge crew animate only their faces.
- **Racing ships:** the top of each hull is still the concept painting; damage shows in fixed places, not where
  the hull was struck; cut-scenes do not run the rig; the garage and hangar show the stock hulls, not your people's
  colours; weathering is procedural.
- **Places:** no depth-of-field pass; debris is not damaged where it is struck; the mentors' rooms are dressing;
  the finish camera can pass through debris; the menus' cards are stills apart from the one with focus.
- **Layout:** Track 10's dead fleets are laid out round the racing line, not ship for ship where the Circuit 10
  scene puts them; Halcyon's launch warship is still the yard's own model (its belly is Track 09's collision);
  hull lengths vary from scene to scene for framing; the Choir drone carrier is built and tested but placed in no
  scene, because no scene calls for a Choir capital ship.

Unfinished asset requirements, for anyone taking this further with an art pipeline:

- **Sculpted, skinned character models** with facial rigs (and motion or performance capture) for Vex, Nyla,
  Grokk, K-7, Tuvak and the crews. The concept art in `docs/concept` is reference only; no part of it is an
  implemented model.
- **Hand-painted hull textures** for the racing ships' upper surfaces, to replace the concept painting.
- **A performance pass on target hardware:** a minimum-spec PC and a Steam Deck, at each quality preset, with the
  same scenes as these tables.
