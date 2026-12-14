import type { Caption } from './cutsceneScript';

/**
 * Words for the cut-scenes that open a circuit (the visuals are in render/, one class per scene). Each faction
 * tells parts of them its own way: see `scenes` in data/factions.ts, which override lines by index.
 * A scene plays the first time you open its circuit; the circuit screen can replay it.
 */
export interface CircuitScene { circuit: string; title: string; length: number; captions: Caption[] }

export const CIRCUIT_SCENES: Record<string, CircuitScene> = {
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
};

export const sceneFor = (circuit: string): CircuitScene | undefined => CIRCUIT_SCENES[circuit];
