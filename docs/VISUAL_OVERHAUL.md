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
| Capital ships (battle, story scenes) | `capitalShips.ts`, `battle.ts`, `titans.ts` | Boxes and cylinders merged per material; every hull face wears a tiled window texture; a Coalition carrier and a Thrask needle-bowed warship. The opening's Dauntless was two `titanHalf` box sections with extra ribs and turrets. |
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
  Unbroken Oath at the centre of the Hegemony line. The shots, timings, captions, narration and skip are unchanged.
- **Tests** (`test/capitalShips.test.ts`): every hull builds at every quality with finite geometry at about its
  stated length, with attachment points and collision; lower quality never costs more triangles; the Dauntless
  halves meet at the cut with burning faces; the Thrask bow is more than 1.3 times as wide as its body while the
  Coalition prow narrows; the Ashfall Belt is never marked as historical.

### Phase 2 numbers

Same machine, same method and the same nine frames as the baseline, taken after the change. The baseline is in
brackets.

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

### Not in Phase 2

- The other story scenes and the track wrecks still use the older builders (`capitalShips.ts`, `titans.ts`), so a
  Thrask ship in a later circuit's scene still has the old needle bow until Phase 3 moves it.
- Damaged states for the escorts, and the Choir and Ashfall families.
- Characters, racing ships, the mentors' rooms, the circuits and the menus: Phases 4 to 6.
