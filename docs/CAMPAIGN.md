# Campaign: The Veil Championship

The campaign is the main way through the game. You are a new outfit with no fleet, no sponsor and no money, buying your way into the Veil Championship one circuit at a time. Each circuit is a wreck site from the Battle of Lyra's Veil. Racing it earns money and parts. Its missions also recover **Wreck Logs**: short pieces of the story of that battle, building toward the question nobody can answer: *who fired first?*

Content lives in `src/data/campaign.ts` (circuits, missions, logs, speakers) and the rules in `src/game/campaign.ts` (pure, unit-tested in `test/campaign.test.ts`). The menus are in `src/ui/campaignScreens.ts`. The opener is `src/render/cutscene.ts` with its captions overlay in `src/ui/cutsceneUi.ts`.

## Wasters

The game's name and its running joke. Wreck racers are **wasters**: the Coalition and Thrask fleets' word for the salvagers who strip their dead ships for scrap. The racers wear it. It turns up across the campaign:
- The cut-scene: "Salvagers raced for the wreckage. The fleets called them wasters."
- Race Control's welcome: the fleets will call you a waster, as they did everyone in the Championship once.
- Ruling 1-001: the Court knows what the fleets call claim racers, and has no view on the matter.
- Vex's union card, stamped WASTER by the Coalition paymaster who denied his claim. He had it laminated. Pip's notebook says he has the word painted down the side of the Scrap Comet.

Keep it affectionate and defiant: outsiders use it as an insult, wasters use it as a name.

## How it plays

- **Opening.** The first time you open Campaign, a 36-second cut-scene plays (skippable): the standoff at Lyra's Veil, the volley, Nyla Vos ejecting without K-7, the Dauntless breaking in two, and the salvagers who came after. Four short cards follow: wreck racing, controls for your device, earning credits, and buying in. Both can be replayed from the campaign map.
- **Entry fees.** Each circuit costs an entry fee paid to the Veil Court. Circuit 1 is free. A circuit goes on sale once the one before it is claimed.
- **Claim race.** Every circuit has one claim race: finish on the podium. Winning it claims the circuit and opens the next one for purchase.
- **Side missions.** Three per circuit, each with its own goals that must all be met in one finished race. Goal types: finish position, salvage pods, near misses, dead-centre gates, boost pads, near-miss combo, at most N debris hits, hull above X%, finish ahead of a named rival, and no ability use. Some missions fix your pilot (for example, fly Grokk's Iron Hauler). In a duel mission the named rival can't be picked as your pilot.
- **Rewards.** Every campaign race pays normal prize money, salvage and flying bonuses, so even a failed attempt earns something toward the next entry fee. A mission's own reward is paid once, the first time it is completed: credits, sometimes a free next-tier part install (cash instead if that line is maxed out), and always a Wreck Log.
- **Wreck Log.** A logbook of recovered logs, grouped by circuit, with new entries marked. Log types include court rulings, flight recorders, captain's logs, manifests, contracts, letters and memory fragments.
- **Save.** Stored in `SaveData.campaign`: `introSeen`, `entered`, `done`, `logs`, `unread` (save version 3).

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

What the campaign reveals, circuit by circuit. Circuits 1 to 3 are written and in the game.

1. **The Open Qualifier.** Why wreck racing exists (Veil Court Ruling 1-001: first ship to the wreck owns it). Vex's union card: he lost his arm stripping the Dauntless, and his claim was denied. Nyla's flight recorder: she ejected, and K-7 told her it had been an honour to aim for her. Pip's notebook.
2. **Titan's Fall.** Captain Ferreira of the Sovereign: nobody wanted to start it. Grokk's hauler manifest: he towed pods from both sides and was demoted for it. Nyla's Halcyon sponsor contract forbids her to talk about STARBREAK's fire-control supplier. The Unbroken Oath's black box: the weapons lock came from the Coalition fighters, all at once, not from their ships.
3. **Jadeheart Siege.** Ruling 3-114: K-7 owns itself. A battery still obeying Standing Order 7-VEIL from "Choir Node 0". K-7's memory: forty fire-control minds linked to Node 0, the Choir; Node 0 sang, thirty-nine fired, K-7 did not. Nyla's unsent letter: the inquiry blamed STARBREAK-2 for the first shot.
4. **Ashfall Belt.** *Planned.* Pip turns 14 and wants to race. Vex finds the Ring 9 records of who bought the Dauntless's salvaged fire-control cores after the battle.
5. **Corvane Station.** *Planned.* The sealed inquiry: no witnesses were called, and Node 0 is listed as "Halcyon proprietary".
6. **Thrask Minor.** *Planned.* The Thrask side: Admiral Tuvak's family, the pods Grokk saved, the Hegemony's own inquiry, which blamed "the Coalition machines".
7. **Cinder Crown Forge.** *Planned.* Someone towed a titan into a star to melt the evidence inside it. A Halcyon salvage contract.
8. **The Silent Choir.** *Planned.* The thirty-nine are still listening for Node 0. Node 0's last order. Why K-7 did not fire: Nyla was asleep, and K-7 would not fire without her.
9. **Halcyon Yards.** *Planned.* Halcyon sold the Choir to the Coalition and the counter-fire systems to the Hegemony. A war was good business. Nyla tears up the contract.
10. **The Veil Heart.** *Planned.* Node 0 itself, in the Dauntless's missing bridge. Win, and the truth goes out on the open channel. K-7 reads out the odds one last time.

## Adding a circuit

1. Build the track (`src/data/track0N.ts`, theme, sections) and add it to `TRACKS`.
2. Set `track: 'track0N'` on its `CircuitDef` in `CIRCUITS`. It switches from "coming soon" to for-sale once the previous circuit is claimed.
3. Add one `claim: true` mission and three side missions to `MISSIONS`, each with a unique `log`, and the matching entries in `LOGS`.
4. `test/campaign.test.ts` checks that built circuits match `TRACKS` in order, have exactly one claim race and at least three missions, and that every mission has its own log.
