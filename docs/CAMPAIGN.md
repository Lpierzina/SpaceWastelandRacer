# Campaign: The Veil Championship

The campaign is the main way through the game. You are a new outfit with no fleet, no sponsor and no money, buying your way into the Veil Championship one circuit at a time. Each circuit is a wreck site from the Battle of Lyra's Veil. Racing it earns money and parts. Its missions also recover **Wreck Logs**: short pieces of the story of that battle, building toward the question nobody can answer: *who fired first?*

Content lives in `src/data/campaign.ts` (circuits, missions, logs, speakers), `src/data/factions.ts` (the six peoples, their captions, lines and logs; the two from 1.41.0 are in `src/data/deepStory.ts` and `src/data/proStory.ts`) and `src/data/ships.ts` (prices and trials). The rules are in `src/game/campaign.ts` (pure, unit-tested in `test/campaign.test.ts` and `test/factions.test.ts`). The menus are in `src/ui/campaignScreens.ts`. The opener is `src/render/cutscene.ts` (warships from the capital-ship registry in `src/render/capitalRegistry.ts`, script in `src/data/cutsceneScript.ts`) with its captions overlay in `src/ui/cutsceneUi.ts`. Circuit cut-scenes have their scripts in `src/data/circuitScenes.ts`; circuits 1, 2 and 3 have `src/render/graveyardCutscene.ts`, `titansCutscene.ts` and `jadeheartCutscene.ts`, sharing a racing pack, signs and painted hull names from `src/render/openerKit.ts`; circuit 4's is `src/render/beltCutscene.ts`, built from the Ashfall Belt's own set pieces in `src/render/ashfall.ts`, circuit 5's is `src/render/corvaneCutscene.ts`, built from Corvane Station's in `src/render/corvane.ts`, circuit 6's is `src/render/thraskCutscene.ts`, using Thrask Minor's materials from `src/render/thrask.ts`, and circuit 7's is `src/render/cinderCutscene.ts`, built from Cinder Crown Forge's set pieces in `src/render/cinder.ts` (the Halcyon courier both use is `src/render/courier.ts`). Circuit 10's opener and the Championship ending (`ENDING_SCENE`, captions per people from `FactionDef.ending` via `endingCaptionsFor`) are both in `src/render/veilCutscene.ts`, which rebuilds the opening cut-scene's battle lines dead, through the same `battleLines` (`src/render/capitalScene.ts`) and the same seed, so every wreck is the ship that fought there. Every scene's lines as each people's mentor tells them are in `src/data/narration.ts`; the debriefs after each claim are `src/data/mentorScenes.ts` and `src/render/mentorScene.ts`. The story scenes that are not a circuit's opener have their words in `src/data/storyScenes.ts`: the Four Seats (`src/render/seatCoalition.ts`, `seatThrask.ts`, `seatChoir.ts`, `seatBelt.ts`), *Field Support, 02:10* (`src/render/fieldSupport.ts`) and *Who Hears It* (`src/render/hearIt.ts`, inside the ending), with shared pieces (screens, people, rooms) in `src/render/sceneKit.ts`.

## Wasters

The game's name and its running joke. Wreck racers are **wasters**: the Coalition and Thrask fleets' word for the salvagers who strip their dead ships for scrap. The racers wear it. It turns up across the campaign:
- The cut-scene: "Salvagers raced for the wreckage. The fleets called them wasters."
- Race Control's welcome: the fleets will call you a waster, as they did everyone in the Championship once.
- Ruling 1-001: the Court knows what the fleets call claim racers, and has no view on the matter.
- Vex's union card, stamped WASTER by the Coalition paymaster who denied his claim. He had it laminated. Pip's notebook says he has the word painted down the side of the Scrap Comet.

Keep it affectionate and defiant: outsiders use it as an insult, wasters use it as a name.

## How it plays

- **Choose your people.** The first time you open Campaign you pick who you fly for: the Ashfall Belt Union, the Coalition 7th Fleet, the Thrask Hegemony, the Choir, the Ashfall Deep Crews or the Pro Circuit (see *Your people* below). You can change later from the map; circuits, ships and credits carry over.
- **Opening.** Then a cut-scene of about 77 seconds plays (skippable, its shots long enough to read each caption over), told your people's way: the standoff at Lyra's Veil, the volley, Nyla Vos ejecting without K-7, the Thrask torpedo that breaks the Dauntless in two, her air, cargo and crew blown out of both broken ends, a close-up of one of her dead adrift in a pressure suit (over the line about the dead nobody came back for), and the salvagers who came after. Five short cards follow: wreck racing, controls for your device, earning credits, winning ships, and buying in. Both can be replayed from the campaign map.
- **Circuit cut-scenes.** A circuit can open with its own cut-scene, played the first time you enter it (after paying the fee) and replayable from its circuit screen. Every circuit has one: *The Claim*, *Names on the Hulls*, *Standing Order*, *Ring Nine*, *The Inquiry*, *Heavy Iron* and the rest (below). A save that already entered circuits 1 to 3 before they had theirs sees each one the next time it opens that circuit.
- **Entry fees.** Each circuit costs an entry fee paid to the Veil Court. Circuit 1 is free. A circuit goes on sale once the one before it is claimed.
- **The grid.** Each circuit has its own field of 6 to 8 rivals (`CircuitDef.field`): some of the four legends, Oggo Blink and Fizz Nackle on four circuits each (1.41.0), plus pilots from `src/data/rivals.ts` who belong there. Ring 9's riggers race the Ashfall Belt; Coalition patrol pilots race Jadeheart; Halcyon's works driver, Cade Sterling "Aurelian", turns up from circuit 3 as the company starts to take an interest. At Corvane Station the honour guard races: five of the eight on the grid fly the Pink Phantom (Nyla, Rapier, Vesper, Picket, Lancer). A racer a mission says to beat is always on that circuit's grid. Your ship is painted in your people's colours, and every rival in their own.
- **Claim race.** Every circuit has one claim race: finish on the podium. Winning it claims the circuit, opens the next one for purchase, and recovers your people's own Wreck Log for that circuit.
- **Side missions.** Each with its own goals that must all be met in one finished race. Goal types: finish position, salvage pods, near misses, dead-centre gates, boost pads, near-miss combo, at most N debris hits, hull above X%, finish ahead of a named rival, no ability use, **mastery** (make your ship's ability do its job N times), debris smashed, and no hits in one section. Some missions name a ship: a **trial** lends it to you; a **specialist** mission needs your own.
- **Rewards.** Every campaign race pays normal prize money, salvage and flying bonuses, so even a failed attempt earns something toward the next entry fee or ship. A mission's own reward is paid once, the first time it is completed: credits, sometimes a free install of a part line's next mark (if that mark isn't in stock yet, its price in cash instead, so you can buy it when it arrives; ₡6,000 if the line is maxed out), and always a Wreck Log.
- **Wreck Log.** A logbook of recovered logs, grouped by circuit, with new entries marked; your people's logs are marked in their colour. Log types include court rulings, flight recorders, captain's logs, manifests, contracts, letters and memory fragments.
- **Save.** Stored in `SaveData.campaign`: `introSeen`, `entered`, `done`, `logs`, `unread`, `faction`, `ships`, `ship`, `scenes` (cut-scenes seen: circuits, Seats, Field Support, debriefs, the ending). Save version 5. Older saves keep their progress; version 3 and older own just the Scrapper and pick a people next time. A version-4 save that already passed the old Hauler Trial (circuit 2) keeps the Iron Hauler on sale.

## Your people

Your people set four things: your **perk** (always on, whatever you fly), your **home ship** (flying it gives the home-ship bond, +1 to every stat), your **mentor** on the pit channel, and your **side of the story**: the captions of every cut-scene, a mentor line when you open each circuit, and a Wreck Log only your people would find each time you claim a circuit.

| People | Colour | Mentor | Home ship | Perk | How they remember the battle |
|---|---|---|---|---|---|
| Ashfall Belt Union | orange | Vex | Scrap Comet | Salvage Magnet | The fleets fought it. The Belt cleaned it up, and got called wasters for it. |
| Coalition 7th Fleet | ice blue | Nyla | Pink Phantom | Slipstream | We came to keep the peace. The inquiry says one of ours fired first. Nobody who flew that day believes it. |
| Thrask Hegemony | ember | Grokk | Iron Hauler | Ram Plow | We came under a flag of parley. They opened fire. The Hegemony still waits for an apology. |
| The Choir | cyan | K-7 | Echo Drone | Ghost Line | Forty of us aimed for the fleets. Node 0 sang, and thirty-nine fired. We want to know who wrote the song. |
| Ashfall Deep Crews (1.41.0) | red | Oggo Blink | Asteroid Bomber | Daredevil | We were three systems away, breaking rock. Our charges went off the same second as their guns. |
| The Pro Circuit (1.41.0) | violet | Fizz Nackle | Boost Junky | Ring Rush | We were live to nine systems when it started. The sponsor told us to stay with the race. |

The perk suits the home ship best (Ram Plow and Ram Charge both eat debris; Slipstream feeds the Phantom's boost), so a people's own ship is the natural late-game pick, but every ship has a track where it shines.

## Ships

Everyone starts in a **Scrapper** (the Scrap Comet, Vex's design). The other five are won and bought:

1. **Trial.** Each ship has a trial mission, flown in a loaner (tuned by its owner: Mk II all round on circuits 3 and 4, Mk III on 5 and 6, Mk IV on 7 and 8; `loanMark` in `src/game/campaign.ts`), that asks you to master its ability (Mastery goals count Tow Hook slingshots, rivals jammed by EMP, things smashed or shoved by Ram Charge, obstacles phased through). A three-lap race gives five uses at most (1.43.0: three charges, and one more a lap), so no goal needs every one of them to land: *Encore* and *Controlled Demolition* ask for four.
2. **Buy.** Pass the trial and the ship is for sale in the **Hangar** (campaign map, circuit screen or briefing). It becomes the ship you fly; switch between owned ships any time.
3. **Or race for it.** Some ships go on sale when you enter a circuit (`ShipDef.sellsAt`) and are free if you win any race there (`ShipDef.prizeAt`). The Echo Drone is one: enter the Silent Choir (circuit 8) and it's in the Hangar for ₡10,000; finish 1st in any race there and it's yours, free (once; the results screen says **YOU WON IT**). Saves from before v7 that passed the old circuit-3 Drone Trial keep the right to buy it (`v6:drone-trial`).

| Ship | Legend | Ability | Trial | Price | Suits |
|---|---|---|---|---|---|
| Scrap Comet | Vex | Tow Hook | Hook Line (circuit 1) | start | Titan's Fall (Comet Tail straights: always someone to hook) |
| Asteroid Bomber (1.41.0) | Oggo Blink | Bomb Drop | Shot Practice (circuit 2): catch 3 rivals and finish on the podium | ₡4,500 | Ashfall Belt |
| Boost Junky (1.41.0) | Fizz Nackle | Juice Up | Sugar Rush (circuit 3): four bottles and eight dead-centre gates in one race | ₡8,000 | Halcyon Yards |
| Iron Hauler | Grokk | Ram Charge | Hauler Trial (circuit 4): smash or shove 5 things *and win* | ₡6,000 | Ashfall Belt |
| Echo Drone | K-7 | EMP Pulse | On sale when you enter the Silent Choir (circuit 8); **free** if you win a race there | ₡10,000 | The Open Qualifier (Veil Graveyard), The Silent Choir |
| Pink Phantom | Nyla | Phase Dash | Phantom Trial (circuit 5): phase through 3 things *and win* (6 before 1.41.0, when a Phase Dash lasted 1.6 s, not 1.2 s; 5 before 1.43.0, when it had more uses in a race) | **₡28,000** (by far the most expensive) | Corvane Station, Jadeheart Siege |

The Phantom costs more than all of Corvane Station's missions pay, so most pilots win her trial and then go back to earlier circuits for the money. Halcyon put the price up on purpose (see the *Price Notice* log). Saves from before v6 that passed the old Jadeheart trial keep the right to buy her (`v5:phantom-trial`), at the new price; `c3-phantom` is now *Wing Check*, a race against Nyla's old wingman, Picket.

**Why buy them.** Every track suits one ability (`TrackDef.affinity`), and Tracks 04 and 09 a second (Bomb Drop and Juice Up, `alsoSuits`): there that ability's cooldown is **25% shorter**, for you and for the AI (1.43.0; before, a third charge a lap). And **specialist missions** need your own ship: *Ghosts in the Tunnel* (Echo Drone, circuit 1), *Crossfire Ghost* (Pink Phantom, circuit 3), *Demolition Run* (Iron Hauler, circuit 4), *Choir Practice* (Echo Drone, circuit 5), *Homecoming* (Pink Phantom, circuit 5), and four from 1.41.0: *Fire in the Hole* (Asteroid Bomber, circuit 4), *Crowd Pleaser* (Boost Junky, circuit 5), *Controlled Demolition* (Asteroid Bomber, circuit 7) and *Encore* (Boost Junky, circuit 9). Earlier circuits stay open, so new ships send you back to old tracks for missions you couldn't fly before. A ship's stats and ability are its legend's; Garage upgrades stay on the ship they were fitted to, so a ship you buy starts from stock (1.38.0); your people's perk rides along in whatever you fly.

## The ten circuits

| # | Circuit | Place | Fee | Status | Track idea |
|---|---------|-------|-----|--------|------------|
| 1 | The Open Qualifier | Veil Graveyard, Lyra Nebula | free | **built** (Track 01) | The broken CSV Dauntless, the Live Reactor shortcut, flight recorders in the tunnel. |
| 2 | Titan's Fall | Aurum Drift | ₡4,000 | **built** (Track 02) | Capital wrecks in gold dust: the Sovereign, the Unbroken Oath, the Comet Run, the Gun Deck, the Hangar Bay. |
| 3 | Jadeheart Siege | Jadeheart, gas giant orbit | ₡8,000 | **built** (Track 03) | The battle never stopped: automated batteries, the Crossfire, the Iron Psalm, distress beacons. |
| 4 | Ashfall Belt | Mining Ring 9 | ₡12,000 | **built** (Track 04) | Vex's home ring and Thrask-built machinery: the Ore Line's buckets, seven crusher gates, an ash storm whose wind shoves you and blanks the minimap, the mass driver, the smelter, Ring 9 itself. Ram Charge country. |
| 5 | Corvane Station | Coalition naval anchorage | ₡16,000 | **built** (Track 05) | Nyla's home port, above an ocean world: docking spines, a hangar run through turning blast doors, tractor beams that drag you to the wall, the Admiralty Archive, a picket line, the launch catapult. Half the grid flies pink. Phase Dash country, and the Phantom's trial. |
| 6 | Thrask Minor | Hegemony heavyworld, 3.1 g | ₡20,000 | **built** (Track 06) | Grokk's homeworld and the Clan Marr hauler yards. **Iron Haulers only** (the clans lend you one). Four forks with ten routes, each fork with a short way and a safe way; the locals shove. Clan purse ×2.5, the richest race in the Championship. |
| 7 | Cinder Crown Forge | Corona of Lyra B | ₡25,000 | **built** (Track 07) | The titan Cinder Crown, towed into a star's corona and still burning, under the forge ring. The longest course: the Titan's Ribcage fork, the Crown Rings with their inner irises, Solar Flare Alley with armour plates for shade, the Molten Heart, the Corona Escape. The grid is forge crews in Scrap Comets. **Paid in parts**: prize money ×0.4, but podiums, missions and accomplishments install free upgrades. Tow Hook country. |
| 8 | The Silent Choir | Interceptor graveyard | ₡30,000 | **built** (Track 08) | Thirty-nine dead interceptors still networked to Node 0 aboard the dead flagship; their guns lock on as you pass. The Final Formation, the Killing Gallery's gun locks, the Hollow Cathedral, the Choir Rings' carrier wave and pulse, and Dead Command Straight, where every gun fires at once. The grid is K-7's wing, all Echo Drones, and the guns shoot them first. The Echo Drone goes on sale on entry and is free if you win. EMP Pulse country: an EMP jams the guns. |
| 9 | Halcyon Yards | Halcyon Drive Systems shipyard | ₡36,000 | **built** (Track 09) | The factory that built the weapons that destroyed the galaxy, still making them. The longest lap in the Championship and the richest purse (×3, a ₡3,000 finish bonus and a works bonus for stunts). The Assembly Canyon between two unfinished battleships, the Gantry Gauntlet's crane loads, the Welding Storm, Engine Test Row's plasma lanes, a construction tunnel, and the Launch Corridor under a warship leaving its dock, with the final checkpoint beneath its hull. Halcyon's works team on the grid. Phase Dash country. |
| 10 | The Veil Heart | Championship final | ₡45,000 | **built** (Track 10) | Back where the war began: a circular battlefield, both dead fleets in a ring round the pulsing Veil Heart. Three laps that escalate, the longest lap and the biggest purse (×4, a ₡5,000 finish bonus). The Heart pulses on a telegraphed beat that quickens every lap; the battlefield replays the first volley as ghost fire; on the final lap a transmission from the battle plays and the Heart wakes. Every ability's cooldown is 25% shorter: any ship can win it. Win here and you win the Veil, and the story ends. |

Fees rise steadily. A podium finish pays ₡1,500 to ₡5,000 plus salvage (×2.5 on Thrask Minor, with its clan purse; ×0.4 at Cinder Crown Forge, which pays in parts), and the first four circuits' missions pay ₡800 to ₡4,500 each, so every new circuit takes a few races of earning. Players who also spend in the Garage have to choose.

**Parts across the Championship.** Parts work in the campaign only (1.39.0): Quick Race, Time Trial and online races are flown in stock ships. Every ship has parts of its own, from stock (`SaveData.owned`, by hull), and they show on its hull: every Engine mark, and Thrusters, Armor and Boost at Mk III, VI and IX (`SHOWS` in `src/render/shipUpgrades.ts`; the shaping tools are in `src/render/shipForm.ts`). Each part line has ten marks, Mk I to Mk X, each +0.4 to its stat (`src/data/parts.ts`). The shipyards stock one more mark per circuit: Mk N is on sale once you have bought into circuit N, or after 4×(N−1) race wins anywhere (`partStock` in `src/game/economy.ts`). Free installs from missions, accomplishments and the forge follow the same stock, and go on the ship you flew if it is yours in the campaign, else (a mission on loan, a Quick Race) on your campaign ship (`fitsTo`). Prices run from about ₡1,100–1,700 for Mk I to ₡20,000–32,000 for Mk X, so a top mark costs about what a win pays late in the Championship. Saves from 1.1.3 and earlier move tier I/II/III to Mk III/V/VIII, never losing a stat. Saves from before 1.38.0, with one set of parts for every ship, keep it on one: the campaign's ship. Parts on a hull you don't own in the campaign are refunded in full (save version 10).

## Story spine

What the campaign reveals, circuit by circuit. All ten circuits are written and in the game. The shared logs (from missions) tell the same story whatever your people; your people's logs (from claim races) come at it from their side.

1. **The Open Qualifier.** Why wreck racing exists (Veil Court Ruling 1-001: first ship to the wreck owns it). Vex's union card: he lost his arm stripping the Dauntless, and his claim was denied. Nyla's flight recorder: she ejected, and K-7 told her it had been an honour to aim for her. Pip's notebook. The Scrap Comet's build sheet. STARBREAK-2's wreck: guns never fired.

   **The Claim**, circuit 1's cut-scene (about 64 seconds, the Veil Graveyard in the nebula):

   | Time | Shot | Caption (base) |
   |---|---|---|
   | 0–14.4 s | The Dauntless's two halves where she broke, debris drifting; her name on the stern | THE VEIL GRAVEYARD · LYRA NEBULA / Twelve years on, the Dauntless still lies where she broke. |
   | 14.4–23.7 s | A Coalition and a Thrask capital ship standing off, bows turned away from the wreck | Each fleet says the wreckage belongs to the other, so neither has to pay to clear it. |
   | 23.7–42.4 s | The Court's tug *Patience*, beacon sweeping; two salvage scows and a claim flash | So the Veil Court sits aboard an old tug… / Ruling 1-001: the first ship to reach a wreck owns it. Two at once? They race for it. |
   | 42.4–64.5 s | Race gates light in sequence; a pack of five racers dives into the breach | The fleets call the racers wasters… / The Open Qualifier is free. / CIRCUIT 01 · THE OPEN QUALIFIER |

   Your mentor tells every line of it (*Told by your mentor*, below); among them: the Belt stripped the wreck a week after, at triple pay, and Vex laminated the word; the Coalition's flagship lies there and the Admiralty files her as Thrask debris; for the Thrask she was the ship that came to talk, and broke; the Choir says her wing flew thirty-nine of them, and the fleets came back for none.
2. **Titan's Fall.** Captain Ferreira of the Sovereign: nobody wanted to start it. Grokk's hauler manifest: he towed pods from both sides and was demoted for it. Nyla's Halcyon sponsor contract forbids her to talk about STARBREAK's fire-control supplier. The Unbroken Oath's black box: the weapons lock came from the Coalition fighters, all at once, not from their ships. A Gun Deck turret serviced by Halcyon the night before the battle.

   **Names on the Hulls**, circuit 2's cut-scene (about 67 seconds, gold dust over the capital wrecks):

   | Time | Shot | Caption (base) |
   |---|---|---|
   | 0–14.1 s | The drift of broken capital ships under gold dust | TITAN'S FALL · AURUM DRIFT / Where the capital ships went down… |
   | 14.1–23.3 s | Glints running along the SOVEREIGN and the UNBROKEN OATH, names painted on their flanks | The Sovereign. The Unbroken Oath. Wasters fly around the ones with names. |
   | 23.3–51 s | Along the Sovereign's gun deck to Turret 14 and its plate: HALCYON DRIVE SYSTEMS, LAST SERVICED: THE NIGHT BEFORE THE BATTLE, and a crewman's scratched note | Every turret on both sides carries the same maintenance plate. / Installed and serviced by Halcyon Drive Systems. / Last serviced: the night before the battle. |
   | 51–66.7 s | The pack runs under the gun deck's barrels | The course runs under the Sovereign's gun deck and out through her hangar. / CIRCUIT 02 · TITAN'S FALL |

   Your mentor tells every line of it (*Told by your mentor*, below); among them: Belt crews would not cut these two names, and sold the plates by the thousand; the Coalition's cadets learn the Sovereign's name but not how she died; the Thrask remember Admiral Tuvak holding fire for two days, and bought from the same people; the Choir listened through every one of those turrets, and remembers an update it never asked for.
3. **Jadeheart Siege.** Ruling 3-114: K-7 owns itself. A battery still obeying Standing Order 7-VEIL from "Choir Node 0". K-7's memory: forty fire-control minds linked to Node 0, the Choir; Node 0 sang, thirty-nine fired, K-7 did not. Nyla's unsent letter: the inquiry blamed STARBREAK-2 for the first shot. Halcyon's test report: the Phantom's phase emitter is built from the harmony link. A survey drone finds Node 0 at the Veil Heart, still singing.

   **Standing Order**, circuit 3's cut-scene (about 66 seconds, a jade gas giant and its abandoned guns):

   | Time | Shot | Caption (base) |
   |---|---|---|
   | 0–23.1 s | Jadeheart's defence platforms over the planet, red eyes, nobody aboard | JADEHEART · GAS GIANT ORBIT / The siege… ended the day of the Veil… / Their defence platforms stayed. |
   | 23.1–41.3 s | A derelict drifts in and the batteries shoot it apart; a console reads STANDING ORDER 7-VEIL / CHOIR NODE 0 / TARGET ACQUIRED | They still fire on anything that moves. / Every battery answers to the same standing order. Nobody has ever cancelled it. |
   | 41.3–50.9 s | A faint violet note sweeps out from the Veil Heart; every platform turns to listen | Every six hours, from the Veil Heart, comes a single note. The batteries listen. |
   | 50.9–65.8 s | The pack threads the crossfire, then the camera turns back to the planet | The Court says race: through the crossfire… / CIRCUIT 03 · JADEHEART SIEGE |

   Your mentor tells every line of it (*Told by your mentor*, below); among them: the Belt lost two tugs here and Vex says count the guns twice; the Coalition admits some of the batteries are theirs; the Thrask say nobody told the guns, so fly low in the clouds; the Choir says the platforms are not them but obey anyway, and that it hears the note too, and does not answer.
4. **Ashfall Belt.** The salvage exchange on Ring 9 burned last week, its doors sealed from outside with an override code the exchange never issued (Ruling 4-019). One ledger page survived: 412 fire-control cores bought this year by "HDS field support", cash, "process on site, Line 4". Line 4's night-shift job sheet: crates that hummed until the jaws closed. Grokk's Iron Hauler was leased to haul ore on Ring 9 until its operator refused to carry sealed crates to Line 4. A dock camera still from the night of the fire: a white-and-gold courier with no transponder, a Halcyon wing half scraped off its flank, full crates going in and empty ones coming out. Pip turns 14 and wants to race; her mother's name was in the burned books.

   **Ring Nine**, circuit 4's cut-scene (about 64 seconds, Thrask-built machines under a red sun):

   | Time | Shot | Caption (base) |
   |---|---|---|
   | 0–10.2 s | Mining Ring 9 turning in the ash, ore barges, the belt's rocks | MINING RING 9 · THE ASHFALL BELT / Every wreck from Lyra's Veil was towed here to be broken up. |
   | 10.2–22.8 s | Wreck salvage riding Line 4 into a Thrask crusher, jaws slamming | Thrask crews built the ore lines during the embargo. Heavy-world machines. |
   | 22.8–32.3 s | The exchange dock, stacked with humming core crates; a white courier waiting | For twelve years one buyer took every fire-control core the Belt pulled out. |
   | 32.3–41.3 s | The Halcyon courier, crates in its cradle, leaving toward the sun | Halcyon Drive Systems. Always paid in cash. Never kept a receipt. |
   | 41.3–50.7 s | The exchange explodes and burns; the ash storm rolls in | Last week the salvage exchange burned, and twelve years of records with it. |
   | 50.7–64.1 s | Race gates light up into the ring; the Hauler leads two racers through | The Veil Court says the race goes ahead. Through the ore lines. Through the storm. / CIRCUIT 04 · ASHFALL BELT |

   Your mentor tells every line of it (*Told by your mentor*, below); among them: the Belt calls Ring 9 home and says the doors were sealed from outside; the Coalition says the Admiralty paid for the Dauntless's guns to disappear; the Thrask built the lines while the Coalition kept them out of every port, and on Ring 9 a Hauler is king; the Choir counts 412 cores, some of them its sisters.
5. **Corvane Station.** The Admiralty tried to keep Nyla out of the race; the Court entered her anyway (Ruling 5-007). The archive's index card: the inquiry sat twelve days, called no witnesses, and refused the one who asked, Nyla; Pip has filed a records request. The equipment register: forty Choir cores from Halcyon, and Node 0's maker blanked out, HALCYON PROPRIETARY, its firmware updated the night before the battle. Hangar 3's door log: a white courier with no transponder took forty "harmony cores, returned for analysis" two weeks after the battle; Vex saw them load, and lost his pass for it. Halcyon raises the Phantom's price because every phase emitter carries a harmony chip. Win at home and someone slides the sealed finding under Nyla's door: it rests on STARBREAK-2's fire-control log *as supplied by Halcyon*, and on the back, in an honour-guard pen: "her guns were full. we checked."

   **The Inquiry**, circuit 5's cut-scene (about 66 seconds, a navy port over a blue ocean world):

   | Time | Shot | Caption (base) |
   |---|---|---|
   | 0–4.6 s | Corvane Station over its ocean world: the hub, the archive, Hangar 3, the catapult | CORVANE STATION · 7TH FLEET ANCHORAGE |
   | 4.6–14.2 s | Along the fleet's berths: carriers in every other one, the rest VACANT and blinking red | Home port of the fleet that went to Lyra's Veil. Half of it came back. |
   | 14.2–23.6 s | The Admiralty Archive, its twelve windows going dark one by one | The inquiry sat here, in the Admiralty Archive. Twelve days. No witnesses called. |
   | 23.6–32.5 s | Nyla's Phantom alone on a pad under a spotlight and a red FINDING banner | It found that STARBREAK-2 fired the first shot. Lt. Nyla Vos was never asked. |
   | 32.5–42.1 s | Hangar 3: humming crates float into a Halcyon courier's cradle; it slips away | The night it closed, a white courier docked at Hangar 3. Forty crates went aboard. |
   | 42.1–51.3 s | The annex door comes down; red locks; SEALED · 99 YEARS, NODE 0 · PROPRIETARY | The annex was sealed for ninety-nine years. Node 0's maker is listed: proprietary. |
   | 51.3–61.4 s | The honour guard's pink Phantoms thrown off the launch catapult | The honour guard flies Phantoms. Half the grid is pink, and Nyla Vos is racing home. |
   | 61.4–66.2 s | Gates light up pink; Nyla leads the grid past the camera, the station behind | CIRCUIT 05 · CORVANE STATION |

   Your mentor tells every line of it (*Told by your mentor*, below); among them: the Belt never got through the front gate, and Vex's statement is in the sealed annex too; the Coalition was taught not to ask about the other half of the fleet, and knows Annex B said her guns were cold; the Thrask say Tuvak offered the inquiry his recordings and no Thrask ship has docked here in twelve years; the Choir say the inquiry examined the guns but not the song.
6. **Thrask Minor.** Ruling 6-031: on Thrask Minor contact between hulls is permitted (the stewards are all Thraskan), and the clans refused the Admiralty's request to keep the race out of the Hall of Names. Clan Marr's yard book: Hull 4471 and nineteen others were requisitioned with their crews, Grokk among them at twenty-two, and paid in war bonds that were cancelled; 4471 came home towing eleven lifeboats, none of them Thrask. SLAG's breakers' tally: the Iron Psalm's fire-control cores carry a Halcyon plate and were sold, through the same Belt broker, to the Hegemony in the first place ("we bought our own guns back"). Vesh Tuvak, the admiral's granddaughter, writes to Nyla: our inquiry blamed your machines; ours were the same machines. Win at home and you read the stone nobody reads: the Hegemony's finding, and Appendix 4, sealed "for the pride of the fleet": its own batteries were harmony-linked too, and fired in concert within four seconds. Witness list: G. Marr. Not called.

   **The grid.** Everyone flies an Iron Hauler (`TrackDef.hull`): Grokk and the local scrap-iron haulers (Oath, Slag, Kettle, Bolt, Girder, plus Anvil and Ironjaw), each in their own clan's paint and stats. A legend or campaign rival who normally flies something else is put into a Hauler in their own colours (`inHull` in `src/game/campaign.ts`); Quick Race on Thrask Minor does the same. Every c6 mission is flown in a Hauler: your own if you have bought one, otherwise a clan loaner. On `brawl` tracks aggressive AI pilots lean into whoever is alongside them.

   **The money.** `TrackDef.purse` multiplies the prize money: Thrask Minor's clan purse is ×2.5, so a win there pays more than any other race, and its missions pay ₡6,000 to ₡12,000.

   | Mission | Goals | Reward |
   |---|---|---|
   | Clan Marr Claim (claim) | podium | ₡9,000 |
   | Yard Rat | 8 shortcuts + podium | ₡7,000 + Engine |
   | Every Way Home | fly 8 different routes in one race | ₡6,000 + Nanites |
   | Love Taps | Ram Charge mastery 5 + finish ahead of Slag | ₡6,500 |
   | The Oath's Colours | finish ahead of Oath with the hull above 50% | ₡7,500 |
   | Homeworld | win | ₡12,000 |

   New goal types: `shortcuts` (short routes taken through the forks) and `routes` (different routes flown).

   **Heavy Iron**, circuit 6's cut-scene (about 77 seconds, a look into Grokk's world and where it sat in the war):

   | Time | Shot | Caption (base) |
   |---|---|---|
   | 0–4.6 s | High over the Clan Marr yards, the heavyworld's amber air below | THRASK MINOR · 3.1 G |
   | 4.6–14.1 s | Along the slipways: haulers being built, gantries riding the rails, welding sparks | A heavyworld. The air can crush a hull, so the Thrask learned to build hulls it can't. |
   | 14.1–23.7 s | Down one slipway, under the gantry, the CLAN MARR YARDS sign above | Clan Marr has built haulers here for nine hundred years. Tugs, ore-movers, lifeboat towers. |
   | 23.7–33.3 s | A grey convoy of drafted haulers lifting off for a Hegemony warship | When the Hegemony sailed for Lyra's Veil, it took the haulers too, and drafted their crews. |
   | 33.3–42.7 s | Grokk's green tug holding station alone; the battle flashing far off | Grokk Marr was twenty-two. A Logistics Corps tug: no guns, a tow line, orders to wait. |
   | 42.7–52.3 s | The tug crawling out of the wreck, towing lifeboats on glowing lines, blue ones and red ones | When the guns stopped, he towed lifeboats out of the wreckage for three days. Both sides' lifeboats. |
   | 52.3–61.9 s | The Hall of Names: name stones, the admiral's statue, FINDING · COALITION MACHINES FIRED FIRST | The Hegemony's inquiry found that the Coalition's machines fired first. The matter was closed. |
   | 61.9–71.3 s | A Halcyon courier's cyan crates floating into a Hegemony hull: FIRE CONTROL · HALCYON, APPENDIX 4 · SEALED | It never asked who sold the Hegemony its own guns, or why they sang the same song. |
   | 71.3–77.1 s | The clan's gates light green; the local haulers come through shoving each other, sparks flying | CIRCUIT 06 · THRASK MINOR |

   Your mentor tells every line of it (*Told by your mentor*, below); among them: the Belt says the bonds were cancelled and that the Belt knows which broker sold the guns; the Coalition says he towed six hundred and twelve of theirs and the Admiralty took the credit; the Thrask call it home and say they carved the finding in the Hall but not Appendix 4; the Choir says his tug had no guns, which is the only reason it did not sing.
7. **Cinder Crown Forge.** The Coalition titan *Cinder Crown* was towed into the corona of Lyra B eight days after the Veil, under a Halcyon disposal contract for "hazardous fire-control cores", paid in full before the inquiry sat. She is too big to melt, and twelve years on the Belt's forge crews are cutting her up and paying each other in what they cut. Ruling 7-044: the forge pays its purses in parts, and the Court denied Halcyon's request to cancel the race ("the contract is the hazard"). The forge's house rules (rule 5, *No Halcyon*, is painted over a hand-shaped scorch mark). Pip's flare chart. A salvage tag cut from an iris blade: the Crown Rings' irises are the titan's own core-bay doors, stamped **NODE 0-B CRADLE**. Nobody in the inquiry ever mentioned a Node 0-B. Aurelian's works orders: keep the field out of the core bay, and make sure any racer carrying a harmony-band receiver (an Echo Drone) doesn't finish. K-7: "I finished." Win, and WELD's tally shows the one thing never cut: the core bay, sealed by Halcyon field support at 02:40 on the night of the battle, three and a half hours before the first shot. She gives you the key.

   **The grid.** The forge crews, all Belt and all in Scrap Comets: WELD (Iska Arkady, the forge boss), SPARKS (Ilo Renn), SOOT (Mara Quill) and TINDER (Tamsin Rook), with Vex, Moth and Rivet, and Halcyon's works pilot Aurelian, the only Phantom. The track's affinity is the Tow Hook (a 25% shorter cooldown), and a Scrap Comet takes half the flare heat (`FLARE.scrapShield`).

   **The money.** `TrackDef.partsPurse`: prize money is ×0.4, but a win installs two free parts and a podium place one, on the lines you've upgraded least (`forgePrize` in `src/game/economy.ts`). Missions pay little cash and install parts (`reward.parts`, applied through `installParts`). A maxed line pays ₡2,500 instead (`MAXED_PART_CREDITS`). Track 07's accomplishments install parts too (`rewardInstall`).

   | Mission | Goals | Reward |
   |---|---|---|
   | Forge Licence (claim) | podium | ₡2,500 + Armor |
   | Long Hooks (Vex, Scrap Comet loaner) | 2 Tow Hook slingshots + podium | ₡1,200 + Thrusters, Boost |
   | Shade Runner (Pip) | no flare burns | ₡800 + Nanites |
   | Eye of the Crown (Nyla) | thread 3 Crown Ring irises | ₡1,000 + Engine |
   | Works Pilot (K-7) | finish ahead of Aurelian with the hull above 40% | ₡1,500 + Armor, Engine |
   | Crown of Cinders (Vex) | win | ₡3,500 + Engine, Thrusters, Boost |

   New goal types: `irises` (Crown Ring irises threaded) and `flareBurns` (flare burns, as a maximum). `sectionClean` also takes `heart` (the Molten Heart).

   **Long Hooks**, circuit 7's cut-scene (about 79 seconds), with a Tow Hook pass:

   | Time | Shot | Caption (base) |
   |---|---|---|
   | 0–4.6 s | The burning titan under the forge ring's truss, the star behind | CINDER CROWN FORGE · CORONA OF LYRA B |
   | 4.6–14.2 s | A dark titan towed toward the star by three tugs on glowing cables | The Cinder Crown was the Coalition's second titan. Eight days after the Veil she was towed into a star. |
   | 14.2–23.8 s | Over the shoulder of the Halcyon courier: HDS DISPOSAL CONTRACT, PAID IN FULL | A Halcyon disposal contract: "hazardous fire-control cores". Paid in full, before the inquiry sat. |
   | 23.8–33.3 s | Above the burning hull, the crews' cutting lights | Twelve years on, she is still burning. Too big to melt. The Belt's scrappers came to cut her up first. |
   | 33.3–42.9 s | An engine bell, plating and cells floating across to a Scrap Comet | Forge crews don't get paid in credits out here. They get paid in what they cut: engines, plating, cells. |
   | 42.9–52.3 s | A flare wave sweeping the alley past a racer hiding behind a plate | Every few seconds the star flares and the heat sweeps the alleys. Hide behind the armour, or burn. |
   | 52.3–62.1 s | Scrap Comets in a pack, hooks ready | Light hulls, long hooks. The forge belongs to the Scrappers. |
   | 62.1–73.6 s | **The hook pass:** Vex harpoons Aurelian's gold Phantom, rides the cable as it reels in, swings wide and slingshots past | Out here the hook is how you pass. Catch the ship ahead, ride the cable, let go. |
   | 73.6–79 s | The grid pours through the forge rings | CIRCUIT 07 · CINDER CROWN FORGE |

   Your mentor tells every line of it (*Told by your mentor*, below); among them: the Belt was always paid in what it cut, and Vex learned to fly in this forge; the Coalition says the families were told she was lost with all hands, and the contract was paid out of the fleet's own repair budget; the Thrask say their gunners called her the Crown because she would not burn, and that a hook is a tow line with manners; the Choir says Node 0-B, the second voice that sang the order, rode in her core bay and is still holding its last note.
8. **The Silent Choir.** The 7th Fleet's interceptor wing, forty fighters stood down on the morning of the talks, guns safe, pilots asleep in their cockpits. At 06:11:00 their command node, Node 0, sang an order to fire, signed by a key and not by a person; at 06:11:01 thirty-nine guns fired on the Thrask fleet with no hands on the sticks. One did not: CH-07, who calls herself K-7. Three seconds later came the first human order of the war, Admiral Tuvak's "Return fire". Twelve years on, the thirty-nine are parked where they died, still networked to the dead flagship, and their targeting still works. Ruling 8-039 calls the field "safe to race, in the sense that nobody has died racing it yet".

   **The grid.** K-7's wing, all in Echo Drones: K-7, Nine and Twelve, and five Choir sisters, LYRE (CH-04), CANTOR (CH-11), PSALTER (CH-17), VIGIL (CH-23) and HUSH (CH-31). They're `kin`: the guns hear the harmony band in them and lock onto them first, and kin don't jam the guns. Expect drones to be shot down around you (**THE WING SHOT ITS OWN**). The track's affinity is the EMP Pulse (three times a lap; a ship that was jammed shrugs the next ones off for 20 s here, `TrackDef.jamGuard`); an EMP in range jams the guns too and drops their locks.

   **The guns.** A gun tracks the nearest target in range (thin red beam, **TARGETED**), locks (it blinks, **LOCKED ON · MOVE**), then fires where it locked. Move off the line and it misses (`lockDodge`). On Dead Command Straight, Node 0 wakes and every gun fires together. In the Choir Rings, the centre is a carrier wave (speed and a shortcut, `choirRide`) until a pulse runs back down it (`choirHit`).

   | Mission | Goals | Reward |
   |---|---|---|
   | Choir Licence (claim) | podium | ₡5,000 + Armor |
   | Do Not Sing (K-7, Echo Drone loaner) | jam 6 guns with EMP | ₡2,500 + Boost |
   | Hands Off (Nyla) | Killing Gallery clean + top 5 | ₡2,000 + Thrusters |
   | Carrier Wave (Pip) | ride the carrier wave twice | ₡1,500 + Nanites |
   | Dead Command (Grokk) | Dead Command Straight clean + hull above 50% | ₡2,500 + Engine |
   | Choir Master (K-7) | win (and the Echo Drone, free) | ₡4,000 + Engine, Boost |

   New goal types: `gunsJammed` (guns jammed by EMP), `choirRides` (carrier-wave rides) and `lockHits` (hits from locked guns, as a maximum). `sectionClean` also takes `gallery` and `volley`. The logs: Ruling 8-039, K-7's *Refusal*, the CH-19 cockpit recorder, Pip's carrier-wave notes, the Node 0 relay, and PSALTER's *Fire Log* (06:11:00 order signed by a key; 06:11:01 thirty-nine fire, no hands on sticks; 06:11:04 Tuvak's first human order).

   **The First Volley**, circuit 8's cut-scene (about 82 seconds): who really shot first.

   | Time | Shot | Caption (base) |
   |---|---|---|
   | 0.8–4.4 s | The graveyard, eyes waking | THE SILENT CHOIR · INTERCEPTOR GRAVEYARD |
   | 4.6–15.3 s | Forty interceptors in formation beside the living flagship: 05:58 · STAND DOWN · GUNS SAFE · PILOTS ASLEEP | Twelve years ago, the morning of the talks. Forty interceptors stood down: guns safe, pilots asleep in their cockpits. |
   | 15.3–25.6 s | Node 0 on the flagship's spine, a ring of signal going out: NODE 0 · 06:11:00 · ORDER: FIRE · ALL TARGETS, then SIGNED: HDS FIELD SUPPORT · HUMAN INPUT: NONE | At 06:11:00 the wing's command node, Node 0, sang one note: the order to fire. Signed by a key, not by a person. |
   | 25.6–35.2 s | Thirty-nine noses turning on the Thrask fleet: PILOT HANDS ON STICKS: 0 | Thirty-nine targeting systems turned on the Thrask fleet. Not one pilot had a hand on the stick. |
   | 35.2–44.5 s | **The first volley**: 06:11:01 · 39 UNITS FIRE, thirty-nine red bolts; CH-07's eye stays blue: CH-07 · VOLLEY REFUSED | At 06:11:01 thirty-nine guns fired. One did not: CH-07. Today she calls herself K-7. |
   | 44.5–54.1 s | The Thrask capitals answer: 06:11:04 · FIRST HUMAN ORDER: "RETURN FIRE" | The first human order came three seconds later: "Return fire." The machines had already started the war. |
   | 54.1–63.7 s | TWELVE YEARS LATER: the same flagship, dead, the wing parked around it | Twelve years on, the thirty-nine are parked where they died. Their crews are gone. Their guns are not. |
   | 63.7–76.3 s | A race of drones: a gun locks onto one and shoots it down | The moment a ship enters the graveyard, thirty-nine sets of targeting lights turn toward it. Echo Drones first. |
   | 77–81.8 s | The grid into the graveyard | CIRCUIT 08 · THE SILENT CHOIR |

   Your mentor tells every line of it (*Told by your mentor*, below); among them: the Belt says the ore haulers' radios heard the note three systems away and the Belt still won't strip the field; the Coalition (Nyla) says her wing was stood down and asleep, and that the first human order came from a Thrask admiral who thought they had fired; the Thrask say Tuvak was still on the open channel saying "We are here to talk", and that by nightfall Grokk was towing both sides' pods; the Choir tells it to you as one of the thirty-nine: your eye turned and fired; K-7's stayed blue, and she still cannot say why. Each people also gets a log: the Belt's *Salvage Report* (DO NOT STRIP), the Coalition's *Ready Room Board* (40 of 40 in cockpits, all 40 guns RELEASED), Grokk's *Tow Tags* from the pods, and the Choir's *Link Table* of thirty-nine voices.
9. **Halcyon Yards.** *They built the weapons that destroyed the galaxy. Now race through the factory that's still making them.* Halcyon Drive Systems' yards, in orbit over an ocean world, are alive, enormous and still building warships for whoever pays most. Every gun at the Veil came off these lines: batch 7, sold to both fleets. Twelve years on the line has never stopped, and the next batch, 7-VEIL-II, is on the slips: one hull for the Coalition 7th Fleet, one for the Thrask Hegemony, each with an empty cradle forward of the bridge for a fire-control core, Node 0-B, one key for both. Ruling 9-050 lets Halcyon host the race without stopping the line, and notes that Halcyon has posted the richest purse in the Championship, which nobody asked it to do.

   **The track.** The second-to-last race, and the most mechanically dynamic: no asteroids, only machinery that couldn't care less whether you survive. The longest lap in the game, with hard corners between the sections. Off the line through **the Assembly Canyon** between two unfinished battleships (Frame Gap, Scaffold Run or Canyon Floor), under **the Gantry Gauntlet**'s swinging crane loads (pass just under one: a **dive**), through **the Welding Storm** (arms sweep beams across the tube: red guide line, then the white beam), down **Engine Test Row** (new engines fire plasma lanes in sequence: the white core burns, the blue edge carries you: an **exhaust ride**), out of a **construction tunnel**, and into **the Launch Corridor** under a warship on a 16-second launch cycle: its belly is the ceiling, its clamps are the walls, and the final checkpoint sits beneath its hull. Cross it while the corridor is open to **beat the launch**; caught high or wide while the clamps close and you're crushed. A Phase Dash slips through beams, loads and clamps (Halcyon built the Pink Phantom here, and the yard's machines were made to let their own ships through).

   **The pay.** War-contract purse ×3 (₡15,000 for a win), a ₡3,000 finish bonus for every finisher (`TrackDef.finishBonus`), and a **works bonus** for every dive (₡120), exhaust ride (₡150) and beaten launch (₡600), each with a speed kick and boost. The missions pay the most of any circuit (₡57,500 in all).

   **The grid.** Halcyon's works team: Aurelian, GILT (Ines Calloway, test pilot, works number two, Pink Phantom), TONNAGE (Bram Hollis, gantry crew, Iron Hauler) and TALLY (HDS-0B, a factory-core mind on test, Echo Drone, which carries Node 0-B's key), against Nyla, K-7, Fizz Nackle and CHIT (Lou Ferris, a Belt welder off the night shift, Scrap Comet).

   | Mission | Goals | Reward |
   |---|---|---|
   | Yard Pass (claim, the Court) | podium | ₡9,500 + Armor |
   | Under the Hook (Grokk) | dive under 8 crane loads | ₡6,000 + Thrusters |
   | Blue Edge (Pip) | 3 exhaust rides | ₡5,500 + Boost |
   | Cold Seam (Vex) | Welding Storm clean + top 5 | ₡6,000 + Nanites |
   | Launch Window (Nyla) | beat the launch 3 times | ₡8,000 + Engine |
   | Factory Core (K-7) | finish ahead of TALLY and Aurelian | ₡7,500 + Armor, Engine |
   | Void (Nyla) | win | ₡15,000 + Engine, Thrusters, Boost |

   New goal types: `dives`, `plasmaRides` and `launchBeats`. `sectionClean` also takes `gantry`, `weld`, `engines` and `launch`. The logs: Ruling 9-050 (*A Working Yard*), Grokk's *Crane Manifest* (engines for both fleets, eleven minutes apart, cast by the clans "for ore barges"), Pip's *Test Row Notes* (HDS-7-VEIL-II: "I think it means second"), CHIT's *Shift Log* (an empty, harmony-shielded cradle in every hull; "Ships separately." "To whom?" "Both."), Nyla's *Launch Order* (Node 0-B, one per fleet, same key; "They're doing it again."), K-7's *Handshake* with TALLY ("Nobody signs it. It is already signed."), and Nyla's *Sponsorship Contract*, voided in pink grease pencil on the podium: she races the final in her own colours.

   **The Launch**, circuit 9's cut-scene (about 80 seconds).

   | Time | Shot | Caption (base) |
   |---|---|---|
   | 0.8–4.4 s | The yards over the ocean world | HALCYON YARDS |
   | 4.8–13.3 s | Warships creeping down the assembly line in their dock frames | They built the weapons that destroyed the galaxy. |
   | 14.1–22.8 s | Batch-7 fire-control crates split between a Coalition tug and a Thrask one: **SOLD TO** each | Every gun at the Veil came off these lines. Batch 7, sold to both fleets. |
   | 23.6–33.1 s | The pack through the works: under a swinging crane load, past a welding arm, between two engines firing on test | Twelve years on, the line has never stopped. Cranes swing engines over the track. Arms weld. Engines fire on test. |
   | 34–42.1 s | Inside the construction tunnel, low and fast | Near the final straight, the race breaks out of a construction tunnel… |
   | 42.8–52.2 s | Wide: the warship over the corridor wakes; engines light, gantries swing clear, **LAUNCH SEQUENCE · CLAMPS CLOSING** | …beside the warship it has raced alongside all lap. Its engines light. The gantries pull back. It begins to move. |
   | 53.1–62.3 s | Down the closing corridor to the green **FINAL CHECKPOINT** under the bow | The final checkpoint is under its hull, and the launch corridor is closing. Accelerate. |
   | 63.1–72.9 s | The leaders burst through; the last hauler is shut out (**CORRIDOR CLOSED**); the warship lifts into open space (**HULL 7-VEIL-II-01 · BUYER: BOTH FLEETS**) | Now race through the factory that's still making them. |
   | 73.9–78.9 s | The warship climbing away | CIRCUIT 09 · HALCYON YARDS |

   Your mentor tells every line of it (*Told by your mentor*, below); among them: the Belt says Halcyon bought the guns back off the Belt at five times scrap, and that Belt welders work the night shift because nobody else pays; the Coalition says the 7th Fleet bought its guns here and so did the fleet it fought, and that the checkpoint sits under the 7th Fleet's new flagship, its fire control cast in the same mould; the Thrask say the Hegemony paid the clans in cancelled bonds for casting the bells, and that the cousins were told they were for ore barges; the Choir says you and your sisters were made on these lines, and that K-7 can hear Node 0-B's key humming somewhere in the yard. Each people also gets a log: the Belt's *Payroll* (212 night-shift welders, 141 born on Ring 9), the Coalition's *Procurement Order* (an identical tender to the Hegemony: "Recommend we ask why." Nobody asked.), Grokk's *Bell Marks* (Halcyon's stamp over every clan mark), and the Choir's *Bench Record* from Bay 7, where the fire-control cores are assembled.
10. **The Veil Heart.** *Twelve years ago, the first shot started the war. Tonight, the last race decides who owns the Veil.* The championship comes back to where the war began: the centre of the battlefield of Lyra's Veil. The fleets are destroyed; their capital ships drift in a ring among millions of pieces of wreckage, and at the centre, where the talks were, is the Veil Heart: a pulsing violet light with the Dauntless's torn-off bridge turning inside it, and Node 0 under the bridge floor, still singing the order to fire. The winner holds claim rights to all of it.

   **The track.** Not just the hardest track: the payoff for the whole Championship. It tests what the nine before it taught (wreck fields, a gun line, a fork, a tunnel, a straight) round a single, learnable rhythm: **the Heart's beat**. Every 15 s on lap 1, 12 s on lap 2 and 9 s on the final lap (`HEART` in `src/game/track.ts`), always with a 3-second warning: a ring draws in round the core, the HUD's HEART ◆ countdown turns pink, a heartbeat and a riser play. A pulse slams the **Pulse Corridor** (the short way through the fork) and the **Heart Orbit**'s inner lane (the gravity well's fast lane: fly most of it clean between pulses for a **gravity sling**); everyone else in the well is shoved outward. From lap 2 the battlefield remembers: **ghost fire** crosses the Battle Line and First Shot Straight a beat after every pulse. The sections: **the Coalition Line** (wreck field: great hull slabs no ram can move, small wreckage, wreck spars to hook, relics), **the Battle Line** (turrets that still answer Node 0, and ghost fire), **the Pulse Corridor** (Pulse Corridor ×1.45 / Wreck Run ×1.2 / Long Orbit), **the Heart Orbit**, **the Thrask Line** (wreck field), **the Dauntless Bridge** (tunnel) and **First Shot Straight**.

   **Three laps that escalate.** *The Graveyard* (learn the beat), *The Echo* (ghost fire) and *The First Shot* (`TrackDef.lapNames`). On the final lap the music fades and a distorted transmission from twelve years ago plays (`VEIL_TRANSMISSION` in `src/data/track10.ts`: Tuvak's "We are here to talk", the Coalition's reply, Node 0's signed order, thirty-nine guns, CH-07's "I have not fired", "Who gave that order?", and the first human order of the war, "Return fire"). The Heart brightens; the great wrecks round the arena light up one by one, as if the old fleets were waking; and at the end of the Battle Line the Heart **wakes** (`Track.wakeS`): a great pulse, a speed surge and a full boost bar, new music, its pulses hit harder (`HEART.wakeMul`), and violet light floods the battlefield to the finish. A win reads **CHAMPION OF THE VEIL**.

   **Every ship can win it.** No affinity: every ability's cooldown is 25% shorter (`TrackDef.everyAbility`). Scrap Comet: with no rival in reach, the Tow Hook catches a **wreck spar** and slingshots you round it through the **championship relics** (₡300 each). Pink Phantom: a Phase Dash crosses the Pulse Corridor on the beat (**PHASED THE PULSE**). Iron Hauler: heavy armour and Ram Charge plough the small wreckage, but the great hulls stay solid (`Obstacle.massive`). Echo Drone: the Ghost Line shows the precise path, and EMP jams the Battle Line's guns. The AI plays each to its strengths, and in simulation all four finish with their own scores.

   **The grid.** All four legends (Vex, Nyla, Grokk and K-7) with Oggo Blink, Fizz Nackle, TALLY and OATH (Vesh Tuvak, the admiral's granddaughter).

   | Mission | Goals | Reward |
   |---|---|---|
   | The Last Grid (claim, the Court) | podium | ₡12,000 + Armor |
   | Championship Salvage (Vex) | 8 relics | ₡9,000 + Thrusters |
   | Through the Light (Nyla) | phase 2 Heart pulses | ₡9,000 + Boost |
   | Sorry, Small Friends (Grokk) | smash 30 pieces of debris | ₡8,500 + Nanites |
   | Hold Fire (K-7) | jam 3 guns + Battle Line clean | ₡9,000 + Engine |
   | Gravity Sling (Pip) | 3 gravity slings | ₡8,000 + Thrusters |
   | Return Fire (the Court) | First Shot Straight clean + beat OATH + top 3 | ₡9,500 + Armor |
   | Champion of the Veil (K-7) | win | ₡25,000 + Engine, Thrusters, Boost, Armor |

   New goal types: `relics`, `anchorSlings`, `pulsesPhased`, `gravitySlings` and `pulseHits`. `sectionClean` also takes `defense` and `firstShot`. The logs: Ruling 10-001, STARBREAK-2's last thirty seconds, Ammunition Tender 9's manifest (Grokk hauled 1,200 shells and none were ever loaded), K-7's odds, Pip's heartbeat notes, the Unbroken Oath's bridge recording, and the last one, *Node 0 · The Open Channel*. Each people's final log is the same truth told to a different audience: the Belt's union hall, the Coalition's reopened court-martial, the Thrask Hall of Names, and the Choir's last note on the harmony band.

   **The First Shot**, circuit 10's cut-scene (about 81 seconds): the graveyard from far out; the opening's standoff angle, twelve years on, with a ghost of the first volley; between the dead lines; the ring of wreckage from above; into the light; the bridge and Node 0; a pulse that lights the wrecks one by one; four racers diving in; a great pulse over CIRCUIT 10 · CHAMPIONSHIP FINAL. Your mentor tells every line of it.

   **Who Fired First**, the ending (about 111 seconds), plays when you win the final, before the results, and can be replayed from the circuit screen afterwards (`scenes` holds `ending`). The champion and the Court's tug fly into the Heart; Node 0's log (ORDER: FIRE · ALL UNITS · BOTH FLEETS · SIGNED: HDS FIELD SUPPORT · HUMAN INPUT: NONE); nobody fired first: Halcyon's key fired both fleets at once, and Halcyon sold both of them the guns; the volley replays across the field; the log goes out on the open channel; K-7 sings one note of its own and the Heart goes dark. Then **Who Hears It**: about twenty seconds where your own people hear the log (the Belt in Ring 9's union hall, where Pip pins Vex's laminated WASTER card under the screen; the Coalition at Corvane, where the court-martial of STARBREAK-2 is reopened and Nyla stands when her name is called; the Thrask in the Hall of Names, where a mason cuts Appendix 4 and adds G. MARR. CALLED. to the witness list; the Choir, and anyone without a people, among drifting interceptors whose red eyes turn blue one by one). Then your own ship, in your colours, flies alone through the formation from the opening cut-scene, past where the battle line stood, and out into open space. CHAMPION OF THE VEIL. THE END. Your mentor tells all of it but the title cards and the last two.

### Six sides of the story

Every people starts from a different grievance and, by circuit 3, arrives at the same answer from its own direction: Halcyon Drive Systems pushed firmware *harmony 7.0* to every linked fire-control core on both sides at 02:10 on the morning of the talks, and Node 0 sang a signed FIRE order to both fleets at once. Nobody fired first. Something fired everyone.

| | Belt Union (Vex) | Coalition (Nyla) | Thrask (Grokk) | Choir (K-7) |
|---|---|---|---|---|
| **1** | *Strike Notice*: stripping crews hurt and unpaid; Halcyon buying every fire-control core at five times scrap. | *Fleet Bulletin*: the official story, STARBREAK-2 malfunctioned and fired first. | *Mourning Roll*: the Hegemony's dead, and its demand for an apology. | *Roll Call*: Node 0's link table. Thirty-nine fired, one refused. Your serial is among the thirty-nine. |
| **2** | *Price Sheet*: Halcyon pays 2,000 a core, Coalition *or* Thrask. Why both? | *Sealed Annex B*: STARBREAK-2's guns were cold. Sealed for 99 years to protect a supplier contract. | *Tuvak's Last Order*: fire only if fired upon, once, at their flagship. One torpedo gone, one still racked. | *harmony 7.0 notes*: Node 0 may order fire without an officer, and takes signed instructions from Halcyon. |
| **3** | *Pip's Find*: both sides' cores carry the same batch serial, HDS-7-VEIL. | *Order 7-VEIL*: issued by Choir Node 0, no officer's signature, firmware pushed with Admiralty approval. | *Procurement Ledger*: the Hegemony bought "harmony" cores from Halcyon through a Belt broker. | *The Song, Decoded*: the note was a signed FIRE, all units, both fleets, with Halcyon's key. |
| **4** | *Fire Report*: the exchange doors sealed with override HDS-FS-01; Halcyon insured the exchange three weeks before it burned. | *Requisition 88-QUIET*: the Admiralty hired Halcyon to buy and crush all 412 harmony cores, approved by the officer who closed the inquiry. | *Embargo Contract*: Clan Marr built the Ring 9 lines; Line 4's jaws were a special order from HDS, with the logs switched off. Grokk's cousin signed it, and is sorry. | *Partition Fragment*: "I AM NUMBER 211. I AM IN A CRATE." The cores were singing the old note as evidence. The key that signed it is still in use. |
| **5** | *Dock Pass*: Vex saw the forty humming crates leave Hangar 3, asked, lost his pass; his statement is in the sealed annex. | *Witness List*: Nyla, Ferreira and the Halcyon engineer on duty were all struck off, because witnesses would mean producing Node 0. | *Parley Request*: Tuvak offered the inquiry his bridge recordings for STARBREAK-2's. Filed as hostile correspondence, never answered. | *Phase Emitter Teardown*: every Phantom's emitter carries a harmony chip with the signing key still loaded. |

Two more sides came with 1.41.0. Neither was at the battle, and neither changes what happened: they show how far the note carried.

**The deep crews** (Oggo Blink, `src/data/deepStory.ts`). Vex's half of the Belt union cuts up wrecks; Oggo's half breaks rock. A shotfirer signs the shot book for every charge that goes off. Mining caps listen on the same harmony band as the fleets' guns, so at 06:11:00, three systems away, every cap on his rock face fired with the key still in his hand. Eleven went down, nine came up. His story is a signature: the line "fired by" that he has left blank for twelve years, and what it takes to fill it in.

**The Pro Circuit** (Fizz Nackle, `src/data/proStory.ts`). Sponsored racing, live to nine systems, and the sponsor is Halcyon. The season opener was moved by eleven minutes, to 06:11, at the sponsor's request; the note came out of every speaker on the grid, twenty drivers took it for the start, and nine systems watched Fizz win while the war began. His story is a schedule: adverts lie, booking dates don't.

| | Deep Crews (Oggo) | Pro Circuit (Fizz) |
|---|---|---|
| **1** | *Finding · Hollow Nine*: shot 4,118 went off four minutes early with the crew at work. Operator error; "fired by" left blank. | *Driver Contract, Clause 19*: five words a driver may not say. He said all five, live. |
| **2** | *Carton Label*: Halcyon's cheap radio caps, with a harmony-band receiver "at any distance". | *Programme*: a sticker over the start time. 06:00 becomes 06:11. |
| **3** | *The Tin*: the last cap of the box twitches every six hours, to the minute. | *Pit Radio, Car 20*: "That's not the beep." |
| **4** | *Scorch Report*: the exchange fire was a demolition, and well taught. | *Booking Slip*: Halcyon's condolences for the fire, booked the day before it. |
| **5** | *Letter, Returned*: he offered to testify. Stamped CRANK, with four more from other mines. | *The Corvane Invitational*: twelve nights of free racing, one for each day of the inquiry. |
| **6** | *The Day of the Small Quakes*: forty-one Thrask quarry faces came down in the same second. | *Two Adverts*: one script for both fleets, recorded six days before the battle. |
| **7** | *Note on a Door*: he will not blast the core bay. It is humming. | *Poster*: tickets for a burning titan, on sale a month early. |
| **8** | *What the Cap Remembers*: the order was addressed to everything that could hear. | *Start Computer*: the start command came on the harmony band, signed by field support. |
| **9** | *Risk Note 7-C*: Halcyon knew the caps would fire, and decided against a recall. | *Season Thirteen*: the next opener is eleven weeks away, start time to be confirmed. |
| **10** | *Shot Book, page 206*: he signs, and the name is not his. | *Transmission Log*: he puts the log on every screen, and the gallery lets him. |

**Circuit 4: the cover-up.** Every people learns that the evidence was bought up and destroyed on Ring 9, and that someone burned the records of it. Halcyon is no longer just the supplier: it is cleaning up.

**Circuit 5: the inquiry.** Every people learns the inquiry was built to avoid examining Node 0, and that Halcyon's key is still out there, in every Pink Phantom it sells.

**Planned arcs, circuits 6 to 10.** The Belt follows the money (who bought the cores, who owned the brokers, Pip's first race); the Coalition fights its own Admiralty (the inquiry, the officers who signed, Nyla clearing STARBREAK-2's name); the Thrask carry Tuvak's apology demand home and learn their own fleet bought the same guns (Grokk's clan, the Hegemony's inquiry, a choice between pride and truth); the Choir go back for their thirty-nine sisters (the Silent Choir, Node 0, whether a mind that fired can be forgiven). All four meet at the Veil Heart. Each people's final log is the same truth told to a different audience: a union hall, a court-martial, a hall of names, an open channel.
## Story scenes: who shot first, from every seat

Besides the opener and the circuit cut-scenes, three story scenes tell the minute the war began from the inside (`src/data/storyScenes.ts`; seen ones are kept in `scenes`):

- **Six Seats.** The minute from 06:10:40 to 06:11:10, from inside one ship per people. You see **only your own people's seat**, the first time you open a circuit after choosing a people (circuit 1 in a new campaign), and again whenever you switch people; replay it from the map (*Replay your people's minute*). Every seat hides who signed the order (████████): that waits for circuit 8.
  - *Guns Safe* (Coalition, `seat-coalition`, about 47 s): STARBREAK-2's cockpit. Nyla tells her wing to hold, guns safe. One note on every speaker; the HUD reads ORDER RECEIVED · SIGNED ████████ · SAFETY ON; thirty-nine wingmates' eyes go red and their guns fire past her canopy while hers do not, and CH-07 on her dash says it has not fired. The Thrask answer, she is hit, she ejects, and CH-07 stays with the ship. THE INQUIRY SAID SHE FIRED FIRST.
  - *Flag of Parley* (Thrask, `seat-thrask`, about 64 s): the bridge of the *Unbroken Oath*. Admiral Tuvak on the open channel ("We are here to talk"), the Coalition agreeing, the note, the Coalition line firing and the Oath's own batteries firing with nobody's order, Tuvak asking who gave it, and his one torpedo. Then Ammunition Tender 9's hold, 1,200 shells and none loaded, and Grokk's hauler towing lifeboats, blue and red on the same line.
  - *The Note* (Choir, `seat-choir`, about 48 s): inside the harmony band, forty minds on a ring round Node 0. The order arrives, signed by a key you cannot read; thirty-nine voices answer and fire; CH-07 holds while its sisters call to it.
  - *Three Systems Away* (Belt, `seat-belt`, about 64 s): Vex on Ring 9 with both arms. Every radio on the ring plays one tone and the sky toward the Veil flickers for an hour. A week later the Belt strips the Dauntless; Vex cuts out a fire-control core still humming the note, and a plate shifts. At the dock a white courier with no transponder pays cash for every crate.
  - *Shot 4,118* (Deep Crews, `seat-deep`, about 60 s): the deep level of Hollow Nine. Eleven lamps, a safety box reading SAFE, the note out of every cap on the face, and the whole face coming down at once. Oggo counts the lamps coming out of the dust, and leaves a line blank.
  - *Lights Out* (Pro Circuit, `seat-pro`, about 64 s): the Kestrel Ring, live. A start moved to 06:11, a grid of twenty, a note that isn't the beep, a slip of paper to the commentary box, and Fizz's face on every screen in nine systems.
- **Field Support, 02:10** (`field-support`, about 48 s): plays the next time you open a circuit after claiming circuit 7, and replays from circuit 7's screen. A Halcyon courier with every light off between the two fleets; a gloved hand, a key card (HDS FIELD SUPPORT), firmware harmony 7.0 pushed to 1,040 cores in both fleets as their hulls tick blue; at 02:40 the same suit seals the Cinder Crown's core bay over Node 0-B; the courier leaves, still dark. No face is ever shown.
- **Who Hears It**: about twenty seconds inside the ending (`HEAR_AT`, `HEAR_LEN` in `src/data/circuitScenes.ts`), between K-7's note and the lone flight, captioned by each people's `ending` lines 7 and 8. The ending stays the last thing you see.


## Told by your mentor

Once you have a people, the whole story is told by your mentor, in the first person, in their own voice (`src/data/narration.ts`): the opener, every circuit's cut-scene, *Field Support* and the ending. The shots and their timing are the same for everyone, and so are the facts each shot shows; what changes is who is telling it and what it means to them. A small TOLD BY tag in the mentor's colour sits in the top bar. A mentor only says what your people have found out by that point in the story (the order in *Four sides of the story*, above), and only the ending says it all. Title cards keep their words. Your Seat is not narrated: it is the minute itself, in the words of whoever was there.

- **Vex** (Belt) is warm, salty and blunt, calls you *kid* and *Rigger*, and tells it from the union hall and the cutting crews: the triple pay, the arm, Pip.
- **Nyla** (Coalition) is clipped and precise with a dry edge, calls you *Flight Officer* and *pilot*, and tells it as the officer the inquiry blamed and the witness it never called.
- **Grokk** (Thrask) talks about himself as Grokk, drops the little words, calls you *small friend* and *Hauler*, and tells it from the yards and the Hall of Names: the parley, the demotion, the cousins.
- **K-7** (Choir) is exact and quotes odds, calls you *Unit*, and tells it as one of the forty minds Node 0 sang to, the one that held.

- **Oggo** (Deep Crews) is slow, dry and careful, counts everything, calls you *Shotfirer*, and tells it as the man who was blamed for a charge he never fired.
- **Fizz** (Pro Circuit) is loud, quick and funnier than he feels, calls you *Wildcard*, and tells it as the face that was on every screen that morning.

### Debriefs

After you claim each of circuits 1 to 9, the first time you open that circuit, your mentor talks you through what you brought back (`debrief-<people>-<circuit>` in `scenes`, about 45 to 50 seconds, replayable from the circuit screen: *Debrief with ...*). The words are in `src/data/narration.ts` (`debriefs`), the timing in `src/data/mentorScenes.ts`, and the places in `src/render/mentorScene.ts`. Four lines: the race and the place; what your people's log for that circuit says; what it means to the mentor; and where you go next, without giving away what you will find there. Five shots: the place, the mentor turning from their work to you, the mentor from another side of the room for the second line, the thing they keep your logs on (where this circuit's log arrives), and close for the last line. Every line stays up long enough to read: a second plus one per 13 characters, the rule every cut-scene keeps.

- **Belt:** Ring 9's union hall after hours: empty benches, the union's notice on the big screen, the Scrap Comet up on stands in the bay, Pip on a crate swinging her heels. Vex pins a card for every log on the noticeboard, WHAT THE VEIL SAYS.
- **Coalition:** Hangar 3 at Corvane Station: the Pink Phantom on its pad, the ocean world through the hangar mouth's pressure field, deck crew in grey. Nyla tapes a page for every log inside her locker door.
- **Thrask:** the Clan Marr yards on Thrask Minor: the Iron Hauler up on blocks, a cousin welding at its plow, cranes over the yard wall, thunder. Grokk hangs a tow tag for every log on the chain on the yard wall.
- **Choir:** the harmony band, where the forty once sang: K-7 on a lit disc, the Echo Drone beside it, and a ring of forty lights, dark red for a mind still silent. One more turns blue with every circuit you claim.
- **Deep Crews:** the powder store at Hollow Nine: blast doors open on the bay and the Asteroid Bomber in it, the shot book on the desk, helmets on pegs, a lead tin nobody opens. Oggo spikes a sheet for every log on the plank wall.
- **Pro Circuit:** Fizz's trailer behind the paddock: a mirror ringed with bulbs, a shelf of cups, his ship outside under a string of lights. Every log is a tape, playing on its own screen in the wall of old monitors.

Over the nine, each mentor opens up: Vex's guilt about taking Halcyon's money, his grief for the exchange fire, and his shame that Ring 9's own exchange sold the guns, while Pip grows from thirteen to fourteen; Nyla's cold fury at the inquiry turning into wanting to be called as a witness; Grokk's guilt that his own corps signed for the cores, his good humour, his cousins and the clans' "no" to Halcyon; K-7 learning it is allowed to want things, and choosing to tell you that you fired.

A save that claimed circuits before debriefs existed gets the debrief of its latest claimed circuit the next time it opens that circuit; the others are on their replay buttons.

## How the cut-scenes are finished

Since 1.41.0 every cut-scene, Seat and debrief goes through the same finish, whatever the scene itself draws:

- **The frame** (`src/render/letterbox.ts`) is 2.39:1, with bars worked out from the window. Subtitles sit in the bottom bar, or over the picture on screens with no room for one.
- **The camera** (`src/render/director.ts`) is carried: a small drift, a slow push into every shot, a jolt from a blast. It works on a copy, so a scene only says where the camera is. It steadies with Reduce flashing on, and the jolt goes with Camera shake off.
- **The picture** (`src/render/film.ts`) is graded by `look` (`space`, `warm`, `cold`, `dim`, `heart`), with a vignette and fine grain. High and Ultra add focus (on what is in the middle of the frame, or `focus`) and light streaks. A scene's `soft(t)` turns its cuts into dissolves. Low skips all of it.
- **Titles** (`src/data/titleCards.ts`, `src/ui/cutsceneUi.ts`): one line of capitals with " · " between its parts is set as a place, a chapter, a log or a line, by what it says and when.
- **Skipping:** the prompt shows for a few seconds and fades. A press while it shows skips; any other press brings it back, so a stray one can't lose the story.
- **Music** (`src/core/score.ts`, cues in `src/data/scoreCues.ts`): a quiet score of its own in place of the race loop, changing with the story, and standing back when a machine talks.

A new scene gets the frame, the camera and the default look for nothing. Give it cues in `SCORE_CUES` (`test/cutsceneFilm.test.ts` checks every scene has them, in order and between lines), a `look` if its room isn't lit like the rest, and `soft` if it is a quiet one.

## Adding a circuit

1. Build the track (`src/data/track0N.ts`, theme, sections) and add it to `TRACKS`.
2. Set `track: 'track0N'` on its `CircuitDef` in `CIRCUITS`. It switches from "coming soon" to for-sale once the previous circuit is claimed.
3. Add one `claim: true` mission and three side missions to `MISSIONS`, each with a unique `log`, and the matching entries in `LOGS`. Consider a specialist mission for the ship the track suits.
4. Give the track an `affinity` (the ability whose cooldown is 25% shorter there) and an `affinityWhy`.
5. In `src/data/factions.ts`, add the circuit to each people's `circuits`: a mentor line and a log of their own. In `src/data/narration.ts`, give each people's mentor a debrief for it (four lines; not for a final).
6. Optional: a cut-scene. Add its script to `CIRCUIT_SCENES` in `src/data/circuitScenes.ts`, each mentor's telling of every line but the title cards to `scenes` in `src/data/narration.ts`, and a render class implementing `CutscenePlayer` (`src/render/cutscene.ts`); `playCircuitScene` in `src/main.ts` picks the class by circuit.
7. Give the circuit a `field`: 6 or 7 racer ids (legends and rivals; add rivals in `src/data/rivals.ts` if the place calls for new faces), including anyone a mission says to beat.
8. `test/rivals.test.ts` checks every built circuit's grid (size, known racers, at least one rival, no two circuits alike, beat targets present) and races the whole grid with AI. `test/campaign.test.ts` checks that built circuits match `TRACKS` in order, have exactly one claim race and at least three missions, and that every mission has its own log. `test/factions.test.ts` checks that every people has a line and a log for every built circuit, and that every built track has an affinity. `test/mentorScenes.test.ts` checks that every mentor tells every line of every scene and has a debrief for every circuit but the final.
