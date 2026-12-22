import type { Caption } from './cutsceneScript';

/**
 * Words for the cut-scenes that open a circuit (the visuals are in render/, one class per scene). Each faction
 * tells parts of them its own way: see `scenes` in data/factions.ts, which override lines by index.
 * A scene plays the first time you open its circuit; the circuit screen can replay it.
 *
 * Every line stays up long enough to read in the longest way any people tells it: a second, plus a second for every
 * 13 characters (3.5 s for a title card). The scenes were slowed to fit (see `beats`), not their words cut.
 */
export interface CircuitScene {
  circuit: string; title: string; length: number; captions: Caption[];
  /**
   * The scene's own clock, slowed so every line can be read while its shot plays: [shown, story] pairs, from (0, 0).
   * Each scene class in render/ times its shots and motion in story seconds (the shot table it was built with); the
   * captions and `length` are in shown seconds. Most beats sit on a shot's first frame, so the pace changes on a cut.
   */
  beats: readonly Beat[];
}
/** a time in the cut-scene as it plays, and the time in the scene's own choreography that it shows then */
export type Beat = readonly [shown: number, story: number];

/**
 * A scene's story clock from its beats: piecewise linear between them (from 0, 0), at full speed past the last. Two
 * beats with the same story time hold it still between them (the ending, while your people hear the log).
 */
export function storyClock(beats: readonly Beat[]): (shown: number) => number {
  return t => {
    let a: Beat = [0, 0];
    for (const b of beats) { if (t < b[0]) return a[1] + (b[1] - a[1]) * (t - a[0]) / (b[0] - a[0]); a = b; }
    return a[1] + (t - a[0]);
  };
}

export const CIRCUIT_SCENES: Record<string, CircuitScene> = {
  c1: {
    circuit: 'c1', title: 'The Claim', length: 64.5,
    beats: [[4.8, 4.8], [14.4, 9.4], [23.7, 14], [33, 18.6], [42.4, 23.4], [51.6, 28.2], [60.6, 32.9], [64.5, 36.4]],
    captions: [
      { t0: 0.8, t1: 4.4, text: 'THE VEIL GRAVEYARD · LYRA NEBULA', big: true },
      { t0: 4.8, t1: 14.0, text: 'Twelve years on, the Dauntless still lies where she broke.' },
      { t0: 14.4, t1: 23.3, text: 'Each fleet says the wreckage belongs to the other, so neither has to pay to clear it.' },
      { t0: 23.7, t1: 32.6, text: 'So the Veil Court sits aboard an old tug, the Patience, and keeps one rule.' },
      { t0: 33.0, t1: 41.9, text: 'Ruling 1-001: the first ship to reach a wreck owns it. Two at once? They race for it.' },
      { t0: 42.4, t1: 51.2, text: 'The fleets call the racers wasters. The Court has no view on the matter.' },
      { t0: 51.6, t1: 60.2, text: 'No fleet, no sponsor, no money. The Open Qualifier is free.' },
      { t0: 60.6, t1: 64.3, text: 'CIRCUIT 01 · THE OPEN QUALIFIER', big: true },
    ],
  },
  c2: {
    circuit: 'c2', title: 'Names on the Hulls', length: 66.7,
    beats: [[4.8, 4.8], [14.1, 9.4], [23.3, 14], [32.6, 18.6], [42, 23.4], [51.8, 28.2], [62.1, 33.8], [66.7, 38.4]],
    captions: [
      { t0: 0.8, t1: 4.4, text: 'TITAN\'S FALL · AURUM DRIFT', big: true },
      { t0: 4.8, t1: 13.7, text: 'Where the capital ships went down. Twelve years of gold dust has settled on them.' },
      { t0: 14.1, t1: 22.9, text: 'The Sovereign. The Unbroken Oath. Wasters fly around the ones with names.' },
      { t0: 23.3, t1: 32.2, text: 'Every turret on both sides carries the same maintenance plate.' },
      { t0: 32.6, t1: 41.5, text: 'Installed and serviced by Halcyon Drive Systems.' },
      { t0: 42.0, t1: 51.4, text: 'Last serviced: the night before the battle.' },
      { t0: 51.8, t1: 61.7, text: 'The course runs under the Sovereign\'s gun deck and out through her hangar.' },
      { t0: 62.1, t1: 66.5, text: 'CIRCUIT 02 · TITAN\'S FALL', big: true },
    ],
  },
  c3: {
    circuit: 'c3', title: 'Standing Order', length: 65.8,
    beats: [[4.8, 4.8], [13.8, 9.4], [23.1, 14], [31.6, 18.6], [41.3, 23.4], [50.9, 28.2], [61.2, 33.8], [65.8, 38.4]],
    captions: [
      { t0: 0.8, t1: 4.4, text: 'JADEHEART · GAS GIANT ORBIT', big: true },
      { t0: 4.8, t1: 13.4, text: 'The siege of Jadeheart ended the day of the Veil. Both fleets went home.' },
      { t0: 13.8, t1: 22.7, text: 'Their defence platforms stayed. No crew aboard in twelve years.' },
      { t0: 23.1, t1: 31.2, text: 'They still fire on anything that moves.' },
      { t0: 31.6, t1: 40.8, text: 'Every battery answers to the same standing order. Nobody has ever cancelled it.' },
      { t0: 41.3, t1: 50.5, text: 'Every six hours, from the Veil Heart, comes a single note. The batteries listen.' },
      { t0: 50.9, t1: 60.8, text: 'The Court says race: through the crossfire, under the guns, along the rings.' },
      { t0: 61.2, t1: 65.6, text: 'CIRCUIT 03 · JADEHEART SIEGE', big: true },
    ],
  },
  c4: {
    circuit: 'c4', title: 'Ring Nine', length: 64.1,
    beats: [[4.8, 4.8], [13.7, 9.4], [22.8, 13.9], [32.3, 18.6], [41.3, 23.4], [50.7, 28.2], [60.2, 32.9], [64.1, 36.4]],
    captions: [
      { t0: 0.8, t1: 4.4, text: 'MINING RING 9 · THE ASHFALL BELT', big: true },
      { t0: 4.8, t1: 13.3, text: 'Every wreck from Lyra\'s Veil was towed here to be broken up.' },
      { t0: 13.7, t1: 22.5, text: 'Thrask crews built the ore lines during the embargo. Heavy-world machines.' },
      { t0: 22.9, t1: 31.9, text: 'For twelve years one buyer took every fire-control core the Belt pulled out.' },
      { t0: 32.3, t1: 40.8, text: 'Halcyon Drive Systems. Always paid in cash. Never kept a receipt.' },
      { t0: 41.5, t1: 50.3, text: 'Last week the salvage exchange burned, and twelve years of records with it.' },
      { t0: 50.7, t1: 59.8, text: 'The Veil Court says the race goes ahead. Through the ore lines. Through the storm.' },
      { t0: 60.2, t1: 63.9, text: 'CIRCUIT 04 · ASHFALL BELT', big: true },
    ],
  },
  c5: {
    circuit: 'c5', title: 'The Inquiry', length: 66.2,
    beats: [[4.6, 4.6], [14.2, 9.2], [23.6, 14], [32.5, 18.4], [42.1, 23.2], [51.3, 28], [61.4, 33.6], [66.2, 38.4]],
    captions: [
      { t0: 0.8, t1: 4.4, text: 'CORVANE STATION · 7TH FLEET ANCHORAGE', big: true },
      { t0: 4.8, t1: 14.0, text: 'Home port of the fleet that went to Lyra\'s Veil. Half of it came back.' },
      { t0: 14.4, t1: 23.2, text: 'The inquiry sat here, in the Admiralty Archive. Twelve days. No witnesses called.' },
      { t0: 23.6, t1: 32.3, text: 'It found that STARBREAK-2 fired the first shot. Lt. Nyla Vos was never asked.' },
      { t0: 32.7, t1: 41.8, text: 'The night it closed, a white courier docked at Hangar 3. Forty crates went aboard.' },
      { t0: 42.3, t1: 51.1, text: 'The annex was sealed for ninety-nine years. Node 0\'s maker is listed: proprietary.' },
      { t0: 51.5, t1: 61.2, text: 'The honour guard flies Phantoms. Half the grid is pink, and Nyla Vos is racing home.' },
      { t0: 61.6, t1: 66.0, text: 'CIRCUIT 05 · CORVANE STATION', big: true },
    ],
  },
  c6: {
    circuit: 'c6', title: 'Heavy Iron', length: 77.1,
    beats: [[4.6, 4.6], [14.1, 9.2], [23.7, 13.8], [33.3, 18.4], [42.7, 23], [52.3, 27.6], [61.9, 32.2], [72.1, 37.4], [77.1, 42.4]],
    captions: [
      { t0: 0.8, t1: 4.4, text: 'THRASK MINOR · 3.1 G', big: true },
      { t0: 4.8, t1: 13.9, text: 'A heavyworld. The air can crush a hull, so the Thrask learned to build hulls it can\'t.' },
      { t0: 14.3, t1: 23.5, text: 'Clan Marr has built haulers here for nine hundred years. Tugs, ore-movers, lifeboat towers.' },
      { t0: 23.9, t1: 33.1, text: 'When the Hegemony sailed for Lyra\'s Veil, it took the haulers too, and drafted their crews.' },
      { t0: 33.5, t1: 42.5, text: 'Grokk Marr was twenty-two. A Logistics Corps tug: no guns, a tow line, orders to wait.' },
      { t0: 42.9, t1: 52.1, text: 'When the guns stopped, he towed lifeboats out of the wreckage for three days. Both sides\' lifeboats.' },
      { t0: 52.5, t1: 61.7, text: 'The Hegemony\'s inquiry found that the Coalition\'s machines fired first. The matter was closed.' },
      { t0: 62.1, t1: 71.3, text: 'It never asked who sold the Hegemony its own guns, or why they sang the same song.' },
      { t0: 72.1, t1: 76.5, text: 'CIRCUIT 06 · THRASK MINOR', big: true },
    ],
  },
  c7: {
    circuit: 'c7', title: 'Long Hooks', length: 79,
    beats: [[4.6, 4.6], [14.2, 9.2], [23.8, 13.8], [33.3, 18.4], [42.9, 23], [52.3, 27.6], [62.1, 32.6], [73.6, 39.2], [79, 44.6]],
    captions: [
      { t0: 0.8, t1: 4.4, text: 'CINDER CROWN FORGE · CORONA OF LYRA B', big: true },
      { t0: 4.8, t1: 14.0, text: 'The Cinder Crown was the Coalition\'s second titan. Eight days after the Veil she was towed into a star.' },
      { t0: 14.4, t1: 23.6, text: 'A Halcyon disposal contract: "hazardous fire-control cores". Paid in full, before the inquiry sat.' },
      { t0: 24.0, t1: 33.1, text: 'Twelve years on, she is still burning. Too big to melt. The Belt\'s scrappers came to cut her up first.' },
      { t0: 33.5, t1: 42.7, text: 'Forge crews don\'t get paid in credits out here. They get paid in what they cut: engines, plating, cells.' },
      { t0: 43.1, t1: 52.1, text: 'Every few seconds the star flares and the heat sweeps the alleys. Hide behind the armour, or burn.' },
      { t0: 52.5, t1: 61.9, text: 'Light hulls, long hooks. The forge belongs to the Scrappers.' },
      { t0: 62.3, t1: 73.0, text: 'Out here the hook is how you pass. Catch the ship ahead, ride the cable, let go.' },
      { t0: 73.8, t1: 78.6, text: 'CIRCUIT 07 · CINDER CROWN FORGE', big: true },
    ],
  },
  c8: {
    circuit: 'c8', title: 'The First Volley', length: 82.2,
    beats: [[4.6, 4.6], [15.3, 9.4], [25.6, 14.2], [35.2, 18.8], [44.5, 23.6], [54.1, 28.2], [63.7, 33], [77, 40.8], [82.2, 46]],
    captions: [
      { t0: 0.8, t1: 4.4, text: 'THE SILENT CHOIR · INTERCEPTOR GRAVEYARD', big: true },
      { t0: 4.8, t1: 15.1, text: 'Twelve years ago, the morning of the talks. Forty interceptors stood down: guns safe, pilots asleep in their cockpits.' },
      { t0: 15.5, t1: 25.4, text: 'At 06:11:00 the wing\'s command node, Node 0, sang one note: the order to fire. Signed by a key, not by a person.' },
      { t0: 25.8, t1: 35.0, text: 'Thirty-nine targeting systems turned on the Thrask fleet. Not one pilot had a hand on the stick.' },
      { t0: 35.4, t1: 44.3, text: 'At 06:11:01 thirty-nine guns fired. One did not: CH-07. Today she calls herself K-7.' },
      { t0: 44.7, t1: 53.9, text: 'The first human order came three seconds later: "Return fire." The machines had already started the war.' },
      { t0: 54.3, t1: 63.5, text: 'Twelve years on, the thirty-nine are parked where they died. Their crews are gone. Their guns are not.' },
      { t0: 63.9, t1: 76.2, text: 'The moment a ship enters the graveyard, thirty-nine sets of targeting lights turn toward it. Echo Drones first.' },
      { t0: 77.0, t1: 81.8, text: 'CIRCUIT 08 · THE SILENT CHOIR', big: true },
    ],
  },
  c9: {
    circuit: 'c9', title: 'The Launch', length: 79.5,
    beats: [[4.8, 4.8], [14.1, 9.6], [23.6, 14.4], [34, 19.2], [42.8, 24], [53.1, 28.8], [63.1, 33.6], [73.9, 40], [79.5, 45.6]],
    captions: [
      { t0: 0.8, t1: 4.4, text: 'HALCYON YARDS', big: true },
      { t0: 4.8, t1: 13.7, text: 'They built the weapons that destroyed the galaxy.' },
      { t0: 14.1, t1: 23.2, text: 'Every gun at the Veil came off these lines. Batch 7, sold to both fleets.' },
      { t0: 23.6, t1: 33.6, text: 'Twelve years on, the line has never stopped. Cranes swing engines over the track. Arms weld. Engines fire on test.' },
      { t0: 34.0, t1: 42.4, text: 'Near the final straight, the race breaks out of a construction tunnel…' },
      { t0: 42.8, t1: 52.7, text: '…beside the warship it has raced alongside all lap. Its engines light. The gantries pull back. It begins to move.' },
      { t0: 53.1, t1: 62.7, text: 'The final checkpoint is under its hull, and the launch corridor is closing. Accelerate.' },
      { t0: 63.1, t1: 73.3, text: 'Now race through the factory that\'s still making them.' },
      { t0: 73.9, t1: 78.9, text: 'CIRCUIT 09 · HALCYON YARDS', big: true },
    ],
  },
  c10: {
    circuit: 'c10', title: 'The First Shot', length: 81,
    beats: [[4.6, 4.6], [14.1, 9.4], [25.7, 14.2], [35.5, 19], [45.4, 23.8], [54.9, 28.6], [64.5, 33.4], [74.8, 39.8], [81, 46]],
    captions: [
      { t0: 0.8, t1: 4.4, text: 'THE VEIL HEART', big: true },
      { t0: 4.8, t1: 13.9, text: 'Twelve years ago, the first shot started the war.' },
      { t0: 14.3, t1: 25.5, text: 'Here, at the centre of the battlefield. The Coalition line on one side, the Thrask line on the other, and the talks between them.' },
      { t0: 25.9, t1: 35.3, text: 'Both fleets died in a ring around this point. Millions of pieces of wreckage still drift where they fell.' },
      { t0: 35.7, t1: 45.2, text: 'At the centre, a violet light has pulsed ever since. The salvagers call it the Veil Heart.' },
      { t0: 45.6, t1: 54.7, text: 'Inside it: the Dauntless\'s missing bridge. And Node 0, still singing the order to fire.' },
      { t0: 55.1, t1: 64.3, text: 'The Heart pulses. The battlefield remembers. On the last lap, it wakes.' },
      { t0: 64.7, t1: 74.4, text: 'Tonight, the last race decides who owns the Veil.' },
      { t0: 75.0, t1: 80.4, text: 'CIRCUIT 10 · CHAMPIONSHIP FINAL', big: true },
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
  circuit: 'c10', title: 'Who Fired First', length: 111.2,
  beats: [[9.7, 5.6], [20.7, 10.6], [25.9, 15.8], [30.7, 20.6], [41.1, 25.8], [51.2, 30.8], [61.5, 35.8], [81.7, 35.8], [92.3, 41.4], [102, 46.8], [106.8, 51.6], [111.2, 56]],
  captions: [
    { t0: 1.0, t1: 9.5, text: 'The race is over. The Court\'s tug follows the champion in, toward the light.' },
    { t0: 9.9, t1: 20.5, text: 'Inside the Heart: the Dauntless\'s bridge, torn off in the first minute of the war. Under its floor, Node 0. Still singing.' },
    { t0: 20.9, t1: 25.5, text: 'NODE 0 · 06:11:00 · ORDER: FIRE · ALL UNITS · BOTH FLEETS', big: true },
    { t0: 25.9, t1: 30.5, text: 'SIGNED: HDS FIELD SUPPORT · HUMAN INPUT: NONE', big: true },
    { t0: 30.9, t1: 40.9, text: 'Nobody fired first. Halcyon\'s key fired both fleets at once, and Halcyon sold both of them the guns.' },
    { t0: 41.3, t1: 51.0, text: 'By right of the champion, the log goes out on the open channel. Every ship. Both fleets. All of it.' },
    { t0: 51.4, t1: 61.3, text: 'K-7: "Odds that anyone hears this note again: zero." It sings one note of its own, and the Heart goes dark.' },
    // Who Hears It (HEAR_AT to HEAR_AT + HEAR_LEN in render/veilCutscene.ts): each people tells these two its own way
    { t0: 61.7, t1: 71.1, text: 'Across the Veil, and three systems beyond it, everyone who paid for the war hears the log.' },
    { t0: 71.5, t1: 81.5, text: 'Twelve years late, the answer reaches the people who asked the question.' },
    { t0: 81.9, t1: 92.1, text: 'The fleets came to Lyra\'s Veil to fight. The champion leaves it alone.' },
    { t0: 92.5, t1: 101.8, text: 'Out past where the battle line stood, into open space.' },
    { t0: 102.2, t1: 106.4, text: 'CHAMPION OF THE VEIL', big: true },
    { t0: 106.8, t1: 110.8, text: 'THE END', big: true },
  ],
};
/** "Who Hears It": the ending cuts away to your people's audience between these times */
export const HEAR_AT = 61.5, HEAR_LEN = 20.2;
/** Who Hears It's own story clock: its second line (local 6.2 in render/hearIt.ts), and its end (12) */
export const HEAR_BEATS: readonly Beat[] = [[10, 6.2], [20.2, 12]];

export const sceneFor = (circuit: string): CircuitScene | undefined => CIRCUIT_SCENES[circuit];
