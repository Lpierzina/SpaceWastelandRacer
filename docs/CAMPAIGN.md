# Campaign: The Veil Championship

The campaign is the main way through the game. You are a new outfit with no fleet, no sponsor and no money, buying your way into the Veil Championship one circuit at a time. Each circuit is a wreck site from the Battle of Lyra's Veil. Racing it earns money and parts. Its missions also recover **Wreck Logs**: short pieces of the story of that battle, building toward the question nobody can answer: *who fired first?*

Content lives in `src/data/campaign.ts` (circuits, missions, logs, speakers), `src/data/factions.ts` (the four peoples, their captions, lines and logs) and `src/data/ships.ts` (prices and trials). The rules are in `src/game/campaign.ts` (pure, unit-tested in `test/campaign.test.ts` and `test/factions.test.ts`). The menus are in `src/ui/campaignScreens.ts`. The opener is `src/render/cutscene.ts` (warships in `src/render/capitalShips.ts`, script in `src/data/cutsceneScript.ts`) with its captions overlay in `src/ui/cutsceneUi.ts`.

## Wasters

The game's name and its running joke. Wreck racers are **wasters**: the Coalition and Thrask fleets' word for the salvagers who strip their dead ships for scrap. The racers wear it. It turns up across the campaign:
- The cut-scene: "Salvagers raced for the wreckage. The fleets called them wasters."
- Race Control's welcome: the fleets will call you a waster, as they did everyone in the Championship once.
- Ruling 1-001: the Court knows what the fleets call claim racers, and has no view on the matter.
- Vex's union card, stamped WASTER by the Coalition paymaster who denied his claim. He had it laminated. Pip's notebook says he has the word painted down the side of the Scrap Comet.

Keep it affectionate and defiant: outsiders use it as an insult, wasters use it as a name.

## How it plays

- **Choose your people.** The first time you open Campaign you pick who you fly for: the Ashfall Belt Union, the Coalition 7th Fleet, the Thrask Hegemony or the Choir (see *Your people* below). You can change later from the map; circuits, ships and credits carry over.
- **Opening.** Then a 36-second cut-scene plays (skippable), told your people's way: the standoff at Lyra's Veil, the volley, Nyla Vos ejecting without K-7, the Thrask torpedo that breaks the Dauntless in two, and the salvagers who came after. Five short cards follow: wreck racing, controls for your device, earning credits, winning ships, and buying in. Both can be replayed from the campaign map.
- **Entry fees.** Each circuit costs an entry fee paid to the Veil Court. Circuit 1 is free. A circuit goes on sale once the one before it is claimed.
- **Five on the grid.** Every campaign race is you against all four legends: Vex, Nyla, Grokk and K-7. Your ship is painted in your people's colours.
- **Claim race.** Every circuit has one claim race: finish on the podium. Winning it claims the circuit, opens the next one for purchase, and recovers your people's own Wreck Log for that circuit.
- **Side missions.** Each with its own goals that must all be met in one finished race. Goal types: finish position, salvage pods, near misses, dead-centre gates, boost pads, near-miss combo, at most N debris hits, hull above X%, finish ahead of a named rival, no ability use, **mastery** (make your ship's ability do its job N times), debris smashed, and no hits in one section. Some missions name a ship: a **trial** lends it to you; a **specialist** mission needs your own.
- **Rewards.** Every campaign race pays normal prize money, salvage and flying bonuses, so even a failed attempt earns something toward the next entry fee or ship. A mission's own reward is paid once, the first time it is completed: credits, sometimes a free next-tier part install (cash instead if that line is maxed out), and always a Wreck Log.
- **Wreck Log.** A logbook of recovered logs, grouped by circuit, with new entries marked; your people's logs are marked in their colour. Log types include court rulings, flight recorders, captain's logs, manifests, contracts, letters and memory fragments.
- **Save.** Stored in `SaveData.campaign`: `introSeen`, `entered`, `done`, `logs`, `unread`, `faction`, `ships`, `ship` (save version 4; older saves keep their progress, own just the Scrapper, and pick a people next time).

## Your people

Your people set four things: your **perk** (always on, whatever you fly), your **home ship** (flying it gives the home-ship bond, +1 to every stat), your **mentor** on the pit channel, and your **side of the story**: the cut-scene captions, a mentor line when you open each circuit, and a Wreck Log only your people would find each time you claim a circuit.

| People | Colour | Mentor | Home ship | Perk | How they remember the battle |
|---|---|---|---|---|---|
| Ashfall Belt Union | orange | Vex | Scrap Comet | Salvage Magnet | The fleets fought it. The Belt cleaned it up, and got called wasters for it. |
| Coalition 7th Fleet | ice blue | Nyla | Pink Phantom | Slipstream | We came to keep the peace. The inquiry says one of ours fired first. Nobody who flew that day believes it. |
| Thrask Hegemony | ember | Grokk | Iron Hauler | Ram Plow | We came under a flag of parley. They opened fire. The Hegemony still waits for an apology. |
| The Choir | cyan | K-7 | Echo Drone | Ghost Line | Forty of us aimed for the fleets. Node 0 sang, and thirty-nine fired. We want to know who wrote the song. |

The perk suits the home ship best (Ram Plow and Ram Charge both eat debris; Slipstream feeds the Phantom's boost), so a people's own ship is the natural late-game pick, but every ship has a track where it shines.

## Ships

Everyone starts in a **Scrapper** (the Scrap Comet, Vex's design). The other three are won and bought:

1. **Trial.** Each ship has a trial mission, flown in a loaner, that asks you to master its ability (Mastery goals count Tow Hook slingshots, rivals jammed by EMP, things smashed or shoved by Ram Charge, obstacles phased through).
2. **Buy.** Pass the trial and the ship is for sale in the **Hangar** (campaign map, circuit screen or briefing). It becomes the ship you fly; switch between owned ships any time.

| Ship | Legend | Ability | Trial | Price | Suits |
|---|---|---|---|---|---|
| Scrap Comet | Vex | Tow Hook | Hook Line (circuit 1) | start | Ashfall Belt (circuit 4, planned) |
| Iron Hauler | Grokk | Ram Charge | Hauler Trial (circuit 2) | ₡6,000 | Titan's Fall |
| Echo Drone | K-7 | EMP Pulse | Drone Trial (circuit 3) | ₡10,000 | The Open Qualifier (Veil Graveyard) |
| Pink Phantom | Nyla | Phase Dash | Phantom Trial (circuit 3) | **₡16,000** (the most expensive) | Jadeheart Siege |

**Why buy them.** Every track suits one ability (`TrackDef.affinity`): there that ability charges **twice a lap** (at the line and at half distance), for you and for the AI. And **specialist missions** need your own ship: *Ghosts in the Tunnel* (Echo Drone, circuit 1), *Demolition Run* (Iron Hauler, circuit 2), *Crossfire Ghost* (Pink Phantom, circuit 3). Earlier circuits stay open, so new ships send you back to old tracks for missions you couldn't fly before. A ship's stats and ability are its legend's; Garage upgrades fit every ship; your people's perk rides along in whatever you fly.

## The ten circuits

| # | Circuit | Place | Fee | Status | Track idea |
|---|---------|-------|-----|--------|------------|
| 1 | The Open Qualifier | Veil Graveyard, Lyra Nebula | free | **built** (Track 01) | The broken CSV Dauntless, the Live Reactor shortcut, flight recorders in the tunnel. |
| 2 | Titan's Fall | Aurum Drift | ₡4,000 | **built** (Track 02) | Capital wrecks in gold dust: the Sovereign, the Unbroken Oath, the Comet Run, the Gun Deck, the Hangar Bay. |
| 3 | Jadeheart Siege | Jadeheart, gas giant orbit | ₡8,000 | **built** (Track 03) | The battle never stopped: automated batteries, the Crossfire, the Iron Psalm, distress beacons. |
| 4 | Ashfall Belt | Mining Ring 9 | ₡12,000 | planned | Vex's home ring: ore-conveyor tunnels, crusher gates that open and close, ash storms that blank your sensors (no minimap in the storm). |
| 5 | Corvane Station | Coalition naval anchorage | ₡16,000 | planned | Nyla's home port: docking spines, a hangar run through a working station, tractor beams that pull you off line. |
| 6 | Thrask Minor | Hegemony heavyworld, 3.1 g | ₡20,000 | planned | Grokk's homeworld: a low-orbit run where heavy gravity drags you toward the planet, and his family's hauler yards. |
| 7 | Cinder Crown Forge | Corona of Lyra B | ₡25,000 | planned | The titan Cinder Crown, towed into a star's corona and still burning; solar flares sweep the course in waves. |
| 8 | The Silent Choir | Interceptor graveyard | ₡30,000 | planned | Thirty-nine dead interceptors still networked to Node 0; their turrets track the leader. K-7's past. |
| 9 | Halcyon Yards | Halcyon Drive Systems shipyard | ₡36,000 | planned | A live shipyard: construction gantries, a moving assembly line, welding arcs. The people who sold guns to both sides. |
| 10 | The Veil Heart | Championship final | ₡45,000 | planned | The centre of the battlefield, where the first shot was fired; the Dauntless's missing bridge. Win here and you win the Veil. |

Fees rise steadily. A podium finish pays ₡1,500 to ₡5,000 plus salvage, and the first three circuits' missions pay ₡800 to ₡3,500 each, so every new circuit takes a few races of earning. Players who also spend in the Garage have to choose.

## Story spine

What the campaign reveals, circuit by circuit. Circuits 1 to 3 are written and in the game. The shared logs (from missions) tell the same story whatever your people; your people's logs (from claim races) come at it from their side.

1. **The Open Qualifier.** Why wreck racing exists (Veil Court Ruling 1-001: first ship to the wreck owns it). Vex's union card: he lost his arm stripping the Dauntless, and his claim was denied. Nyla's flight recorder: she ejected, and K-7 told her it had been an honour to aim for her. Pip's notebook. The Scrap Comet's build sheet. STARBREAK-2's wreck: guns never fired.
2. **Titan's Fall.** Captain Ferreira of the Sovereign: nobody wanted to start it. Grokk's hauler manifest: he towed pods from both sides and was demoted for it. Nyla's Halcyon sponsor contract forbids her to talk about STARBREAK's fire-control supplier. The Unbroken Oath's black box: the weapons lock came from the Coalition fighters, all at once, not from their ships. A Gun Deck turret serviced by Halcyon the night before the battle.
3. **Jadeheart Siege.** Ruling 3-114: K-7 owns itself. A battery still obeying Standing Order 7-VEIL from "Choir Node 0". K-7's memory: forty fire-control minds linked to Node 0, the Choir; Node 0 sang, thirty-nine fired, K-7 did not. Nyla's unsent letter: the inquiry blamed STARBREAK-2 for the first shot. Halcyon's test report: the Phantom's phase emitter is built from the harmony link. A survey drone finds Node 0 at the Veil Heart, still singing.
4. **Ashfall Belt.** *Planned.* Pip turns 14 and wants to race. Vex finds the Ring 9 records of who bought the Dauntless's salvaged fire-control cores after the battle.
5. **Corvane Station.** *Planned.* The sealed inquiry: no witnesses were called, and Node 0 is listed as "Halcyon proprietary".
6. **Thrask Minor.** *Planned.* The Thrask side: Admiral Tuvak's family, the pods Grokk saved, the Hegemony's own inquiry, which blamed "the Coalition machines".
7. **Cinder Crown Forge.** *Planned.* Someone towed a titan into a star to melt the evidence inside it. A Halcyon salvage contract.
8. **The Silent Choir.** *Planned.* The thirty-nine are still listening for Node 0. Node 0's last order. Why K-7 did not fire: Nyla was asleep, and K-7 would not fire without her.
9. **Halcyon Yards.** *Planned.* Halcyon sold the Choir to the Coalition and the counter-fire systems to the Hegemony. A war was good business. Nyla tears up the contract.
10. **The Veil Heart.** *Planned.* Node 0 itself, in the Dauntless's missing bridge. Win, and the truth goes out on the open channel. K-7 reads out the odds one last time.

### Four sides of the story

Every people starts from a different grievance and, by circuit 3, arrives at the same answer from its own direction: Halcyon Drive Systems pushed firmware *harmony 7.0* to every linked fire-control core on both sides at 02:10 on the morning of the talks, and Node 0 sang a signed FIRE order to both fleets at once. Nobody fired first. Something fired everyone.

| | Belt Union (Vex) | Coalition (Nyla) | Thrask (Grokk) | Choir (K-7) |
|---|---|---|---|---|
| **1** | *Strike Notice*: stripping crews hurt and unpaid; Halcyon buying every fire-control core at five times scrap. | *Fleet Bulletin*: the official story, STARBREAK-2 malfunctioned and fired first. | *Mourning Roll*: the Hegemony's dead, and its demand for an apology. | *Roll Call*: Node 0's link table. Thirty-nine fired, one refused. Your serial is among the thirty-nine. |
| **2** | *Price Sheet*: Halcyon pays 2,000 a core, Coalition *or* Thrask. Why both? | *Sealed Annex B*: STARBREAK-2's guns were cold. Sealed for 99 years to protect a supplier contract. | *Tuvak's Last Order*: fire only if fired upon, once, at their flagship. One torpedo gone, one still racked. | *harmony 7.0 notes*: Node 0 may order fire without an officer, and takes signed instructions from Halcyon. |
| **3** | *Pip's Find*: both sides' cores carry the same batch serial, HDS-7-VEIL. | *Order 7-VEIL*: issued by Choir Node 0, no officer's signature, firmware pushed with Admiralty approval. | *Procurement Ledger*: the Hegemony bought "harmony" cores from Halcyon through a Belt broker. | *The Song, Decoded*: the note was a signed FIRE, all units, both fleets, with Halcyon's key. |

**Planned arcs, circuits 4 to 10.** The Belt follows the money (who bought the cores, who owned the brokers, Pip's first race); the Coalition fights its own Admiralty (the inquiry, the officers who signed, Nyla clearing STARBREAK-2's name); the Thrask carry Tuvak's apology demand home and learn their own fleet bought the same guns (Grokk's clan, the Hegemony's inquiry, a choice between pride and truth); the Choir go back for their thirty-nine sisters (the Silent Choir, Node 0, whether a mind that fired can be forgiven). All four meet at the Veil Heart. Each people's final log is the same truth told to a different audience: a union hall, a court-martial, a hall of names, an open channel.

## Adding a circuit

1. Build the track (`src/data/track0N.ts`, theme, sections) and add it to `TRACKS`.
2. Set `track: 'track0N'` on its `CircuitDef` in `CIRCUITS`. It switches from "coming soon" to for-sale once the previous circuit is claimed.
3. Add one `claim: true` mission and three side missions to `MISSIONS`, each with a unique `log`, and the matching entries in `LOGS`. Consider a specialist mission for the ship the track suits.
4. Give the track an `affinity` (the ability that charges twice a lap there) and an `affinityWhy`.
5. In `src/data/factions.ts`, add the circuit to each people's `circuits`: a mentor line and a log of their own.
6. `test/campaign.test.ts` checks that built circuits match `TRACKS` in order, have exactly one claim race and at least three missions, and that every mission has its own log. `test/factions.test.ts` checks that every people has a line and a log for every built circuit, and that every built track has an affinity.
