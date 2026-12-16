import type { Caption } from './cutsceneScript';

/**
 * Words for the cut-scenes that open a circuit (the visuals are in render/, one class per scene). Each faction
 * tells parts of them its own way: see `scenes` in data/factions.ts, which override lines by index.
 * A scene plays the first time you open its circuit; the circuit screen can replay it.
 */
export interface CircuitScene { circuit: string; title: string; length: number; captions: Caption[] }

export const CIRCUIT_SCENES: Record<string, CircuitScene> = {
  c1: {
    circuit: 'c1', title: 'The Claim', length: 36.4,
    captions: [
      { t0: 0.8, t1: 4.4, text: 'THE VEIL GRAVEYARD · LYRA NEBULA', big: true },
      { t0: 4.8, t1: 9.0, text: 'Twelve years on, the Dauntless still lies where she broke.' },
      { t0: 9.4, t1: 13.6, text: 'Each fleet says the wreckage belongs to the other, so neither has to pay to clear it.' },
      { t0: 14.0, t1: 18.2, text: 'So the Veil Court sits aboard an old tug, the Patience, and keeps one rule.' },
      { t0: 18.6, t1: 22.9, text: 'Ruling 1-001: the first ship to reach a wreck owns it. Two at once? They race for it.' },
      { t0: 23.4, t1: 27.8, text: 'The fleets call the racers wasters. The Court has no view on the matter.' },
      { t0: 28.2, t1: 32.5, text: 'No fleet, no sponsor, no money. The Open Qualifier is free.' },
      { t0: 32.9, t1: 36.2, text: 'CIRCUIT 01 · THE OPEN QUALIFIER', big: true },
    ],
  },
  c2: {
    circuit: 'c2', title: 'Names on the Hulls', length: 38.4,
    captions: [
      { t0: 0.8, t1: 4.4, text: 'TITAN\'S FALL · AURUM DRIFT', big: true },
      { t0: 4.8, t1: 9.0, text: 'Where the capital ships went down. Twelve years of gold dust has settled on them.' },
      { t0: 9.4, t1: 13.6, text: 'The Sovereign. The Unbroken Oath. Wasters fly around the ones with names.' },
      { t0: 14.0, t1: 18.2, text: 'Every turret on both sides carries the same maintenance plate.' },
      { t0: 18.6, t1: 22.9, text: 'Installed and serviced by Halcyon Drive Systems.' },
      { t0: 23.4, t1: 27.8, text: 'Last serviced: the night before the battle.' },
      { t0: 28.2, t1: 33.4, text: 'The course runs under the Sovereign\'s gun deck and out through her hangar.' },
      { t0: 33.8, t1: 38.2, text: 'CIRCUIT 02 · TITAN\'S FALL', big: true },
    ],
  },
  c3: {
    circuit: 'c3', title: 'Standing Order', length: 38.4,
    captions: [
      { t0: 0.8, t1: 4.4, text: 'JADEHEART · GAS GIANT ORBIT', big: true },
      { t0: 4.8, t1: 9.0, text: 'The siege of Jadeheart ended the day of the Veil. Both fleets went home.' },
      { t0: 9.4, t1: 13.6, text: 'Their defence platforms stayed. No crew aboard in twelve years.' },
      { t0: 14.0, t1: 18.2, text: 'They still fire on anything that moves.' },
      { t0: 18.6, t1: 22.9, text: 'Every battery answers to the same standing order. Nobody has ever cancelled it.' },
      { t0: 23.4, t1: 27.8, text: 'Every six hours, from the Veil Heart, comes a single note. The batteries listen.' },
      { t0: 28.2, t1: 33.4, text: 'The Court says race: through the crossfire, under the guns, along the rings.' },
      { t0: 33.8, t1: 38.2, text: 'CIRCUIT 03 · JADEHEART SIEGE', big: true },
    ],
  },
  c4: {
    circuit: 'c4', title: 'Ring Nine', length: 36.4,
    captions: [
      { t0: 0.8, t1: 4.4, text: 'MINING RING 9 · THE ASHFALL BELT', big: true },
      { t0: 4.8, t1: 9.0, text: 'Every wreck from Lyra\'s Veil was towed here to be broken up.' },
      { t0: 9.4, t1: 13.6, text: 'Thrask crews built the ore lines during the embargo. Heavy-world machines.' },
      { t0: 14.0, t1: 18.2, text: 'For twelve years one buyer took every fire-control core the Belt pulled out.' },
      { t0: 18.6, t1: 22.9, text: 'Halcyon Drive Systems. Always paid in cash. Never kept a receipt.' },
      { t0: 23.6, t1: 27.8, text: 'Last week the salvage exchange burned, and twelve years of records with it.' },
      { t0: 28.2, t1: 32.5, text: 'The Veil Court says the race goes ahead. Through the ore lines. Through the storm.' },
      { t0: 32.9, t1: 36.2, text: 'CIRCUIT 04 · ASHFALL BELT', big: true },
    ],
  },
  c5: {
    circuit: 'c5', title: 'The Inquiry', length: 38.4,
    captions: [
      { t0: 0.8, t1: 4.4, text: 'CORVANE STATION · 7TH FLEET ANCHORAGE', big: true },
      { t0: 4.8, t1: 9.0, text: 'Home port of the fleet that went to Lyra\'s Veil. Half of it came back.' },
      { t0: 9.4, t1: 13.6, text: 'The inquiry sat here, in the Admiralty Archive. Twelve days. No witnesses called.' },
      { t0: 14.0, t1: 18.2, text: 'It found that STARBREAK-2 fired the first shot. Lt. Nyla Vos was never asked.' },
      { t0: 18.6, t1: 22.9, text: 'The night it closed, a white courier docked at Hangar 3. Forty crates went aboard.' },
      { t0: 23.4, t1: 27.8, text: 'The annex was sealed for ninety-nine years. Node 0\'s maker is listed: proprietary.' },
      { t0: 28.2, t1: 33.4, text: 'The honour guard flies Phantoms. Half the grid is pink, and Nyla Vos is racing home.' },
      { t0: 33.8, t1: 38.2, text: 'CIRCUIT 05 · CORVANE STATION', big: true },
    ],
  },
  c6: {
    circuit: 'c6', title: 'Heavy Iron', length: 42.4,
    captions: [
      { t0: 0.8, t1: 4.4, text: 'THRASK MINOR · 3.1 G', big: true },
      { t0: 4.8, t1: 9.0, text: 'A heavyworld. The air can crush a hull, so the Thrask learned to build hulls it can\'t.' },
      { t0: 9.4, t1: 13.6, text: 'Clan Marr has built haulers here for nine hundred years. Tugs, ore-movers, lifeboat towers.' },
      { t0: 14.0, t1: 18.2, text: 'When the Hegemony sailed for Lyra\'s Veil, it took the haulers too, and drafted their crews.' },
      { t0: 18.6, t1: 22.8, text: 'Grokk Marr was twenty-two. A Logistics Corps tug: no guns, a tow line, orders to wait.' },
      { t0: 23.2, t1: 27.4, text: 'When the guns stopped, he towed lifeboats out of the wreckage for three days. Both sides\' lifeboats.' },
      { t0: 27.8, t1: 32.0, text: 'The Hegemony\'s inquiry found that the Coalition\'s machines fired first. The matter was closed.' },
      { t0: 32.4, t1: 36.6, text: 'It never asked who sold the Hegemony its own guns, or why they sang the same song.' },
      { t0: 37.4, t1: 41.8, text: 'CIRCUIT 06 · THRASK MINOR', big: true },
    ],
  },
  c7: {
    circuit: 'c7', title: 'Long Hooks', length: 44.6,
    captions: [
      { t0: 0.8, t1: 4.4, text: 'CINDER CROWN FORGE · CORONA OF LYRA B', big: true },
      { t0: 4.8, t1: 9.0, text: 'The Cinder Crown was the Coalition\'s second titan. Eight days after the Veil she was towed into a star.' },
      { t0: 9.4, t1: 13.6, text: 'A Halcyon disposal contract: "hazardous fire-control cores". Paid in full, before the inquiry sat.' },
      { t0: 14.0, t1: 18.2, text: 'Twelve years on, she is still burning. Too big to melt. The Belt\'s scrappers came to cut her up first.' },
      { t0: 18.6, t1: 22.8, text: 'Forge crews don\'t get paid in credits out here. They get paid in what they cut: engines, plating, cells.' },
      { t0: 23.2, t1: 27.4, text: 'Every few seconds the star flares and the heat sweeps the alleys. Hide behind the armour, or burn.' },
      { t0: 27.8, t1: 32.4, text: 'Light hulls, long hooks. The forge belongs to the Scrappers.' },
      { t0: 32.8, t1: 38.6, text: 'Out here the hook is how you pass. Catch the ship ahead, ride the cable, let go.' },
      { t0: 39.4, t1: 44.2, text: 'CIRCUIT 07 · CINDER CROWN FORGE', big: true },
    ],
  },
  c8: {
    circuit: 'c8', title: 'The First Volley', length: 46.0,
    captions: [
      { t0: 0.8, t1: 4.4, text: 'THE SILENT CHOIR · INTERCEPTOR GRAVEYARD', big: true },
      { t0: 4.8, t1: 9.2, text: 'Twelve years ago, the morning of the talks. Forty interceptors stood down: guns safe, pilots asleep in their cockpits.' },
      { t0: 9.6, t1: 14.0, text: 'At 06:11:00 the wing\'s command node, Node 0, sang one note: the order to fire. Signed by a key, not by a person.' },
      { t0: 14.4, t1: 18.6, text: 'Thirty-nine targeting systems turned on the Thrask fleet. Not one pilot had a hand on the stick.' },
      { t0: 19.0, t1: 23.4, text: 'At 06:11:01 thirty-nine guns fired. One did not: CH-07. Today she calls herself K-7.' },
      { t0: 23.8, t1: 28.0, text: 'The first human order came three seconds later: "Return fire." The machines had already started the war.' },
      { t0: 28.4, t1: 32.8, text: 'Twelve years on, the thirty-nine are parked where they died. Their crews are gone. Their guns are not.' },
      { t0: 33.2, t1: 40.0, text: 'The moment a ship enters the graveyard, thirty-nine sets of targeting lights turn toward it. Echo Drones first.' },
      { t0: 40.8, t1: 45.6, text: 'CIRCUIT 08 · THE SILENT CHOIR', big: true },
    ],
  },
  c9: {
    circuit: 'c9', title: 'The Launch', length: 45.6,
    captions: [
      { t0: 0.8, t1: 4.4, text: 'HALCYON YARDS', big: true },
      { t0: 4.8, t1: 9.2, text: 'They built the weapons that destroyed the galaxy.' },
      { t0: 9.6, t1: 14.0, text: 'Every gun at the Veil came off these lines. Batch 7, sold to both fleets.' },
      { t0: 14.4, t1: 18.8, text: 'Twelve years on, the line has never stopped. Cranes swing engines over the track. Arms weld. Engines fire on test.' },
      { t0: 19.2, t1: 23.6, text: 'Near the final straight, the race breaks out of a construction tunnel…' },
      { t0: 24.0, t1: 28.4, text: '…beside the warship it has raced alongside all lap. Its engines light. The gantries pull back. It begins to move.' },
      { t0: 28.8, t1: 33.2, text: 'The final checkpoint is under its hull, and the launch corridor is closing. Accelerate.' },
      { t0: 33.6, t1: 39.4, text: 'Now race through the factory that\'s still making them.' },
      { t0: 40.0, t1: 45.0, text: 'CIRCUIT 09 · HALCYON YARDS', big: true },
    ],
  },
  c10: {
    circuit: 'c10', title: 'The First Shot', length: 46.0,
    captions: [
      { t0: 0.8, t1: 4.4, text: 'THE VEIL HEART', big: true },
      { t0: 4.8, t1: 9.2, text: 'Twelve years ago, the first shot started the war.' },
      { t0: 9.6, t1: 14.0, text: 'Here, at the centre of the battlefield. The Coalition line on one side, the Thrask line on the other, and the talks between them.' },
      { t0: 14.4, t1: 18.8, text: 'Both fleets died in a ring around this point. Millions of pieces of wreckage still drift where they fell.' },
      { t0: 19.2, t1: 23.6, text: 'At the centre, a violet light has pulsed ever since. The salvagers call it the Veil Heart.' },
      { t0: 24.0, t1: 28.4, text: 'Inside it: the Dauntless\'s missing bridge. And Node 0, still singing the order to fire.' },
      { t0: 28.8, t1: 33.2, text: 'The Heart pulses. The battlefield remembers. On the last lap, it wakes.' },
      { t0: 33.6, t1: 39.4, text: 'Tonight, the last race decides who owns the Veil.' },
      { t0: 40.0, t1: 45.4, text: 'CIRCUIT 10 · CHAMPIONSHIP FINAL', big: true },
    ],
  },
};

/**
 * The end of the story: played when you win the final at the Veil Heart (and replayable from its circuit screen). The
 * champion's claim opens the Dauntless's bridge, Node 0's log goes out on the open channel, K-7 stops the note, and the
 * winning ship flies out alone through the place where the fleets once lined up. Each people tells parts of it its own
 * way (FactionDef.ending).
 */
export const ENDING_SCENE: CircuitScene = {
  circuit: 'c10', title: 'Who Fired First', length: 68.0,
  captions: [
    { t0: 1.0, t1: 5.4, text: 'The race is over. The Court\'s tug follows the champion in, toward the light.' },
    { t0: 5.8, t1: 10.4, text: 'Inside the Heart: the Dauntless\'s bridge, torn off in the first minute of the war. Under its floor, Node 0. Still singing.' },
    { t0: 10.8, t1: 15.4, text: 'NODE 0 · 06:11:00 · ORDER: FIRE · ALL UNITS · BOTH FLEETS', big: true },
    { t0: 15.8, t1: 20.4, text: 'SIGNED: HDS FIELD SUPPORT · HUMAN INPUT: NONE', big: true },
    { t0: 20.8, t1: 25.6, text: 'Nobody fired first. Halcyon\'s key fired both fleets at once, and Halcyon sold both of them the guns.' },
    { t0: 26.0, t1: 30.6, text: 'By right of the champion, the log goes out on the open channel. Every ship. Both fleets. All of it.' },
    { t0: 31.0, t1: 35.6, text: 'K-7: "Odds that anyone hears this note again: zero." It sings one note of its own, and the Heart goes dark.' },
    // Who Hears It (HEAR_AT to HEAR_AT + HEAR_LEN in render/veilCutscene.ts): each people tells these two its own way
    { t0: 36.0, t1: 41.6, text: 'Across the Veil, and three systems beyond it, everyone who paid for the war hears the log.' },
    { t0: 42.0, t1: 47.6, text: 'Twelve years late, the answer reaches the people who asked the question.' },
    { t0: 48.0, t1: 53.2, text: 'The fleets came to Lyra\'s Veil to fight. The champion leaves it alone.' },
    { t0: 53.6, t1: 58.6, text: 'Out past where the battle line stood, into open space.' },
    { t0: 59.0, t1: 63.2, text: 'CHAMPION OF THE VEIL', big: true },
    { t0: 63.6, t1: 67.6, text: 'THE END', big: true },
  ],
};
/** "Who Hears It": the ending cuts away to your people's audience between these times */
export const HEAR_AT = 35.8, HEAR_LEN = 12;

export const sceneFor = (circuit: string): CircuitScene | undefined => CIRCUIT_SCENES[circuit];
