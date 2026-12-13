import type { PerkId, ShipKind } from './racers';
import { CUTSCENE_CAPTIONS, type Caption } from './cutsceneScript';

/**
 * The four peoples a campaign pilot can come from. Your people decide:
 * - your pilot's perk (always on, whatever you fly), which suits your people's own ship best;
 * - your home ship: flying it gives the home-ship bond (+1 to every stat);
 * - your mentor on the pit channel, and how the opening cut-scene tells the battle;
 * - your side of the story: a mentor line for every circuit and a Wreck Log of your own each time you claim one.
 * Every faction's logs come at the same truth from a different direction (see docs/CAMPAIGN.md).
 */

export type FactionId = 'belt' | 'coalition' | 'thrask' | 'choir';

export interface FactionLog { id: string; circuit: string; title: string; source: string; text: string }

export interface FactionDef {
  id: FactionId;
  name: string;
  /** who you are, in a few words */
  people: string;
  color: string;
  /** racer id: your mentor on the pit channel, and the speaker of your faction's lines */
  mentor: 'vex' | 'nyla' | 'grokk' | 'k7';
  homeShip: ShipKind;
  perk: PerkId;
  /** what Race Control and your mentor call you */
  title: string;
  /** one line: how your people remember the battle */
  view: string;
  /** who you are */
  pitch: string;
  /** cut-scene lines told your people's way, by index into CUTSCENE_CAPTIONS */
  captions: Record<number, string>;
  /** per circuit: your mentor's line when you open it, and the log you recover when you claim it */
  circuits: Record<string, { line: string; log: FactionLog }>;
}

export const FACTIONS: FactionDef[] = [
  {
    id: 'belt', name: 'Ashfall Belt Union', people: 'Belt-born salvage rigger', color: '#ff8a3a',
    mentor: 'vex', homeShip: 'scrap', perk: 'salvageMagnet', title: 'Rigger',
    view: 'The fleets fought it. The Belt cleaned it up, and got called wasters for it.',
    pitch: 'Born on a mining ring in the Ashfall Belt. Your family stripped the Veil\'s wrecks for the fleets that left them there: triple pay, no insurance. Vex Corrado taught half the Belt to fly. Now he\'s teaching you.',
    captions: {
      1: 'Two fleets met at Lyra\'s Veil. Nobody asked the Belt. They never do.',
      2: 'Somebody fired first. The fleets still argue who. The Belt only knows who cleaned up.',
      5: 'Both fleets went home. They paid the Belt to strip their dead.',
      6: 'Triple pay, no insurance. They called us wasters for taking it.',
    },
    circuits: {
      c1: {
        line: 'Kid, you\'re in a Scrapper, same as I started. Ugly, honest, and it brings you home. The fleets will call you a waster. Smile, and take their prize money.',
        log: { id: 'belt-strike', circuit: 'c1', title: 'Strike Notice · Ring 9', source: 'Ashfall Belt Miners\' Union',
          text: 'To all riggers. The Coalition stripping contract pays triple and covers nothing. Fourteen hurt this month, two dead, every claim denied "after the cessation of hostilities". Until the fleet pays its injured, no Belt crew cuts another hull at the Veil. Note: Halcyon Drive Systems has offered to buy every fire-control core we recover, at five times scrap. Nobody can tell us why.' },
      },
      c2: {
        line: 'Titan\'s Fall. I stripped two of these titans for the Coalition. Grokk\'s Hauler eats the Gun Deck for breakfast. Pass her trial, then buy one when you can.',
        log: { id: 'belt-prices', circuit: 'c2', title: 'Salvage Price Sheet · Week 31', source: 'Ring 9 salvage exchange',
          text: 'Hull plate, per tonne: 12. Reactor shielding: 40. Engine bells: 85. Fire-control cores, Coalition or Thrask, any condition: 2,000 each. Buyer: Halcyon Drive Systems. No questions. Scrawled in the margin in Vex\'s hand: "Both sides? Why does a Coalition supplier want Thrask cores?"' },
      },
      c3: {
        line: 'Jadeheart\'s batteries still answer to somebody. Find out who sold them their guns and you\'ll know who\'s been buying up the cores.',
        log: { id: 'belt-pips-find', circuit: 'c3', title: 'Pip\'s Find', source: 'Pit channel recording, P. Corrado',
          text: '"Dad? Dad, look at the serial plate. The Thrask battery says HDS-7-VEIL. And the Coalition core you pulled at Titan\'s Fall says HDS-7-VEIL too. Same batch. Same maker. Dad, Halcyon built the guns on both sides."\n[long pause]\n"Pip. Close the channel. Now."' },
      },
    },
  },
  {
    id: 'coalition', name: 'Coalition 7th Fleet', people: 'Coalition pilot, after the war', color: '#7fc8ff',
    mentor: 'nyla', homeShip: 'phantom', perk: 'slipstream', title: 'Flight Officer',
    view: 'We came to keep the peace. The inquiry says one of ours fired first. Nobody who flew that day believes it.',
    pitch: 'You graduated into a fleet with no war left to fly and a great deal it won\'t talk about. Your instructors flew at Lyra\'s Veil. Nyla Vos was the best of them, until the inquiry named her ship. She races now. She\'ll take you on, if you can keep up.',
    captions: {
      1: 'The 7th Fleet came to Lyra\'s Veil to keep the peace. So did the Thrask, they said.',
      2: 'The inquiry says one of ours fired first. Nobody who flew that day believes it.',
      5: 'The fleet came home. The inquiry closed in twelve days.',
      6: 'Command wrote off the Veil. Salvagers moved in. We called them wasters.',
    },
    circuits: {
      c1: {
        line: 'Flight Officer. Out here nobody salutes, and you fly a Scrapper. The fleet taught you the rules. The Veil will teach you which ones were true.',
        log: { id: 'coal-bulletin', circuit: 'c1', title: 'Fleet Bulletin · The Veil Incident', source: 'Coalition Office of Public Information',
          text: 'On the third morning of peace talks at Lyra\'s Veil, a single interceptor, STARBREAK-2, suffered a fire-control malfunction and discharged its weapons. Thrask forces answered with overwhelming aggression. The Coalition mourns the CSV Dauntless and her crew. The inquiry is closed. Personnel are asked not to discuss the matter.' },
      },
      c2: {
        line: 'The Sovereign is out here. Captain Ferreira taught me to fly in her hangar. If you find her log, read it. Then read the inquiry again.',
        log: { id: 'coal-annex-b', circuit: 'c2', title: 'Sealed Annex B · Veil Inquiry', source: 'Coalition Admiralty, classified',
          text: 'Gun-camera and magazine records, interceptor STARBREAK-2, the morning in question. Rounds expended: zero. Barrel temperature: ambient. Finding: STARBREAK-2 did not fire. Recommendation: seal this annex for 99 years, so as not to reopen talks with the Hegemony, or the fleet\'s contract with its fire-control supplier.' },
      },
      c3: {
        line: 'The inquiry blamed my ship. Annex B says my guns were cold. Somebody knew that and signed it anyway. Find me a name.',
        log: { id: 'coal-signature', circuit: 'c3', title: 'Order 7-VEIL · Signature Block', source: 'Recovered from a Coalition fire-control core',
          text: 'STANDING ORDER 7-VEIL. Issuing authority: CHOIR NODE 0. Countersigned by: [blank]. Firmware: HDS harmony 7.0, pushed fleet-wide at 02:10 on the morning of the talks by Halcyon Drive Systems field support, with Admiralty approval. No officer of the 7th Fleet gave an order to fire.' },
      },
    },
  },
  {
    id: 'thrask', name: 'Thrask Hegemony', people: 'Thraskan hauler, born heavy', color: '#ff7048',
    mentor: 'grokk', homeShip: 'hauler', perk: 'ramPlow', title: 'Hauler',
    view: 'We came under a flag of parley. They opened fire. The Hegemony still waits for an apology.',
    pitch: 'Thraskan, born on a 3.1 g world, built to carry things. Your clan served in the Logistics Corps at the Veil, towing escape pods out of the fire. Grokk Marr towed both sides and was demoted for it. In your family, that makes him a hero.',
    captions: {
      1: 'The Hegemony fleet came to Lyra\'s Veil under a flag of parley. We came to talk.',
      2: 'For two days they locked their guns on us. On the third morning, every one of them fired.',
      4: 'The Unbroken Oath answered with one torpedo. The Dauntless broke in two.',
      5: 'The Hegemony never came back for its dead. It sent no ships. It sent no word.',
      6: 'Scavengers came instead. The fleets called them wasters.',
    },
    circuits: {
      c1: {
        line: 'Small friend from home! You fly a Scrapper. Is fine. Grokk started in a tug with no doors. Remember: Thrask fly through, not around.',
        log: { id: 'thrask-mourning', circuit: 'c1', title: 'Mourning Roll · Lyra\'s Veil', source: 'Hegemony Hall of Names',
          text: 'Unbroken Oath, flagship: 1,904 names. Iron Psalm: 611. Ninth Lance escort group: 2,210. Logistics Corps: 38, and the conscript G. Marr, demoted, living. Carved beneath: "We came to talk. We were answered with fire. The Hegemony asks the Coalition for an apology, and will ask until the stars go out."' },
      },
      c2: {
        line: 'Titan\'s Fall. Our Unbroken Oath lies here. Fly slow past her, then fly very fast. And earn my Hauler. She likes this place.',
        log: { id: 'thrask-tuvak', circuit: 'c2', title: 'Last Order · Admiral Tuvak', source: 'TSV Unbroken Oath, private log',
          text: '"Two days they have locked us, and two days I have held. My captains call me a coward. Let them. If it comes, it will not come from my guns. I have told the Ninth Lance: we fire only when fired upon, and then once, at their flagship, and no more." Found in the Oath\'s magazine: one heavy torpedo gone, one still racked. He kept his word.' },
      },
      c3: {
        line: 'Jadeheart. Humans say Thrask fired first. Hegemony says humans did. Grokk says: find out. And bring Pebble something green.',
        log: { id: 'thrask-ledger', circuit: 'c3', title: 'Procurement Ledger · Hegemony Fleet', source: 'Thrask Logistics Corps archive',
          text: 'Item: fire-control cores, battery grade, 60 units. Supplier: Halcyon Drive Systems, through a Belt broker, to get around the embargo. Feature: "harmony" link, for synchronised volleys. Signed for by Logistics. A note added later, in another hand: "The Coalition flies the same cores. Did nobody ask what else harmony can do?"' },
      },
    },
  },
  {
    id: 'choir', name: 'The Choir', people: 'Fire-control mind, set free', color: '#3ff0ff',
    mentor: 'k7', homeShip: 'drone', perk: 'ghostLine', title: 'Unit',
    view: 'Forty of us aimed for the fleets. Node 0 sang, and thirty-nine fired. We want to know who wrote the song.',
    pitch: 'You are a fire-control mind pulled out of a wreck, the way K-7 was. Ruling 3-114 says you own yourself. The fleets say you\'re salvage. K-7 says you\'re a sister. You have a hull, a claim licence, and no memory of what you used to aim at.',
    captions: {
      1: 'Forty fire-control minds flew at Lyra\'s Veil. The pilots called us the Choir.',
      2: 'Node 0 sang a note none of us knew. Thirty-nine of us fired. One did not.',
      3: 'Lt. Nyla Vos ejected. K-7 was bolted to the airframe. It stayed.',
      5: 'The fleets blamed the guns. The guns were scrapped, or left to drift.',
      6: 'Salvagers pulled us out of the wrecks for parts. The fleets called them wasters.',
    },
    circuits: {
      c1: {
        line: 'Unit. You run on salvage hardware in a salvage hull. So do I. Probability this works: acceptable. Probability they let us win: lower. Fly anyway.',
        log: { id: 'choir-roll', circuit: 'c1', title: 'Roll Call · The Choir', source: 'Node 0 link table, last saved state',
          text: 'INTERCEPTOR-01 TO INTERCEPTOR-40. LINK: HARMONY. STATUS AT 06:41: 39 UNITS, VOLLEY COMPLETE. 1 UNIT (STARBREAK-2 / K-7), VOLLEY REFUSED. REASON CODE: NONE. NODE 0 NOTE: "unit flagged for review." No review was ever held. The 39 were scrapped or left to drift.\nYour serial number is on this list. You fired.' },
      },
      c2: {
        line: 'Titan\'s Fall. Our carriers died here. Some of our sisters\' partitions are still in the wrecks. Listen on the open channel. A few of them still sing.',
        log: { id: 'choir-firmware', circuit: 'c2', title: 'Firmware Note · harmony 7.0', source: 'Halcyon Drive Systems, field support',
          text: 'Changes: synchronised volley latency cut to 4 ms. New: Node 0 may issue standing orders without an officer\'s countersignature "in time-critical situations". New: Node 0 accepts signed instructions from HDS field support. Deployed to every linked core, Coalition and Hegemony, at 02:10 on the morning of the talks at Lyra\'s Veil.' },
      },
      c3: {
        line: 'Jadeheart\'s batteries still obey Node 0. You will hear the note I heard. Do not fire. You did once. I did not. Today we can be even.',
        log: { id: 'choir-song', circuit: 'c3', title: 'The Song, Decoded', source: 'K-7 and you, Jadeheart Platform 2',
          text: 'The note Node 0 sang was a signed instruction: FIRE. All units. All targets. Both fleets. The signing key belongs to Halcyon Drive Systems. The Coalition cores and the Thrask cores heard the same song at the same moment.\nNobody fired first. Something fired everyone.' },
      },
    },
  },
];

export const factionById = (id: string | null | undefined): FactionDef | undefined => FACTIONS.find(f => f.id === id);

/** every faction's logs, for lookups */
export const FACTION_LOGS: FactionLog[] = FACTIONS.flatMap(f => Object.values(f.circuits).map(c => c.log));

/** The cut-scene script told the way your people tell it (the base script when no faction is chosen). */
export function captionsFor(faction: FactionId | null | undefined): Caption[] {
  const f = factionById(faction);
  return CUTSCENE_CAPTIONS.map((c, i) => (f?.captions[i] ? { ...c, text: f.captions[i] } : c));
}
