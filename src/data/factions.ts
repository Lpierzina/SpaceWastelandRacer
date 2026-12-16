import type { PerkId, ShipKind } from './racers';
import { CUTSCENE_CAPTIONS, type Caption } from './cutsceneScript';
import { CIRCUIT_SCENES, ENDING_SCENE } from './circuitScenes';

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
  /** the same for each circuit's cut-scene (data/circuitScenes.ts), by circuit id then caption index */
  scenes: Record<string, Record<number, string>>;
  /** per circuit: your mentor's line when you open it, and the log you recover when you claim it */
  circuits: Record<string, { line: string; log: FactionLog }>;
  /** the ending (data/circuitScenes.ts ENDING_SCENE) told your people's way, by caption index */
  ending: Record<number, string>;
}

export const FACTIONS: FactionDef[] = [
  {
    id: 'belt', name: 'Ashfall Belt Union', people: 'Belt-born salvage rigger', color: '#ff8a3a',
    mentor: 'vex', homeShip: 'scrap', perk: 'salvageMagnet', title: 'Rigger',
    view: 'The fleets fought it. The Belt cleaned it up, and got called wasters for it.',
    pitch: 'Born on a mining ring in the Ashfall Belt. Your family stripped the Veil\'s wrecks for the fleets that left them there: triple pay, no insurance. Vex Corrado taught half the Belt to fly. Now he\'s teaching you.',
    ending: {
      9: 'The fleets came to fight. The Belt came to clean up. The champion leaves it alone.',
      7: 'Ring 9, the union hall. The log plays on the big screen, and nobody says a word.',
      8: 'Pip pins Vex\'s union card under it. WASTER. He had it laminated for this.',
    },
    captions: {
      1: 'Two fleets met at Lyra\'s Veil. Nobody asked the Belt. They never do.',
      2: 'Somebody fired first. The fleets still argue who. The Belt only knows who cleaned up.',
      5: 'Both fleets went home. They paid the Belt to strip their dead.',
      6: 'Triple pay, no insurance. They called us wasters for taking it.',
    },
    scenes: {
      c1: {
        2: 'Each fleet says the wreckage is the other\'s. The Belt stripped it anyway, a week after, at triple pay.',
        5: 'The fleets call the racers wasters. Vex had it stamped on his union card. He had the card laminated.',
      },
      c2: {
        2: 'The Sovereign. The Unbroken Oath. Belt crews paint over a name before they cut. Nobody would cut these two.',
        5: 'Last serviced: the night before. The Belt pried those plates off by the thousand and sold them as scrap.',
      },
      c3: {
        2: 'Their platforms stayed. The Belt lost two salvage tugs here before anyone read the warning buoys.',
        6: 'The Court says race. Vex says: count the guns, then count them again.',
      },
      c4: {
        1: 'Home. Every wreck from the Veil was towed here, and Belt hands broke it up.',
        5: 'Last week someone burned our exchange. The doors were sealed from the outside.',
      },
      c5: {
        1: 'The Coalition\'s home port. The Belt stripped its dead, and never got through the front gate.',
        4: 'Vex saw that courier load. He said so. His statement is in the sealed annex too.',
      },
      c6: {
        3: 'The Hegemony took the haulers and the crews, and paid in war bonds. The bonds were cancelled.',
        7: 'It never asked which Belt broker sold them the guns. The Belt knows. The ledger burned.',
      },
      c7: {
        4: 'The Belt never got paid in credits out here. We got paid in what we cut. Vex\'s first engine came off this titan.',
        6: 'Light hulls, long hooks. Vex learned to fly in this forge. So will you, Rigger.',
      },
      c8: {
        2: 'At 06:11:00 a machine sang one note. Vex says the ore haulers\' radios picked it up three systems away.',
        6: 'Twelve years on, the Belt still won\'t strip this field. The last crew to try came home without a tug.',
      },
      c10: {
        2: 'Here, at the centre. The Belt came in a week later, at triple pay, to strip what both fleets left behind.',
        5: 'Inside it: the Dauntless\'s missing bridge. Vex was cutting toward it when the hangar deck took his arm.',
      },
      c9: {
        2: 'Every gun at the Veil came off these lines. The Belt stripped them out of the wrecks, and Halcyon bought them back at five times scrap.',
        3: 'Twelve years on, Belt welders work the night shift here. Nobody else pays.',
      },
    },
    circuits: {
      c1: {
        line: 'Kid, you\'re in a Scrapper, same as I started. Ugly, honest, and it brings you home. The fleets will call you a waster. Smile, and take their prize money.',
        log: { id: 'belt-strike', circuit: 'c1', title: 'Strike Notice · Ring 9', source: 'Ashfall Belt Miners\' Union',
          text: 'To all riggers. The Coalition stripping contract pays triple and covers nothing. Fourteen hurt this month, two dead, every claim denied "after the cessation of hostilities". Until the fleet pays its injured, no Belt crew cuts another hull at the Veil. Note: Halcyon Drive Systems has offered to buy every fire-control core we recover, at five times scrap. Nobody can tell us why.' },
      },
      c2: {
        line: 'Titan\'s Fall. I stripped two of these titans for the Coalition. The Comet Tail strings the pack out nose to tail, and that Scrapper\'s harpoon was made for it. Hook everything.',
        log: { id: 'belt-prices', circuit: 'c2', title: 'Salvage Price Sheet · Week 31', source: 'Ring 9 salvage exchange',
          text: 'Hull plate, per tonne: 12. Reactor shielding: 40. Engine bells: 85. Fire-control cores, Coalition or Thrask, any condition: 2,000 each. Buyer: Halcyon Drive Systems. No questions. Scrawled in the margin in Vex\'s hand: "Both sides? Why does a Coalition supplier want Thrask cores?"' },
      },
      c3: {
        line: 'Jadeheart\'s batteries still answer to somebody. Find out who sold them their guns and you\'ll know who\'s been buying up the cores.',
        log: { id: 'belt-pips-find', circuit: 'c3', title: 'Pip\'s Find', source: 'Pit channel recording, P. Corrado',
          text: '"Dad? Dad, look at the serial plate. The Thrask battery says HDS-7-VEIL. And the Coalition core you pulled at Titan\'s Fall says HDS-7-VEIL too. Same batch. Same maker. Dad, Halcyon built the guns on both sides."\n[long pause]\n"Pip. Close the channel. Now."' },
      },
      c4: {
        line: 'Home. Ring 9. Somebody burned our exchange last week, and the doors were sealed from the outside. Race it like you own it, Rigger. You do.',
        log: { id: 'belt-fire-report', circuit: 'c4', title: 'Fire Report · Ring 9 Exchange', source: 'Ring 9 volunteer fire crew',
          text: 'Origin: records vault. Accelerant: ship fuel. Doors: sealed from outside, override code HDS-FS-01 (not an exchange code). Sprinklers: disabled at 02:58. Losses: twelve years of sale records. Insured: yes, three weeks ago, by a new policy. Policy holder: Halcyon Drive Systems. Vex has read this report eleven times. He has not said a word.' },
      },
      c5: {
        line: 'A navy port, Rigger. Clean decks, pressed uniforms, and not one of them ever said thank you for stripping their dead. I rigged on a carrier\'s hangar deck here for a year. Those doors don\'t wait. Neither do I.',
        log: { id: 'belt-dock-pass', circuit: 'c5', title: 'Dock Pass · V. Corrado', source: 'Corvane Station security, revoked',
          text: 'Corrado, Vex. Civilian rigger, Hangar Deck 3, contract 7-VEIL-STRIP. Pass revoked day 14 after the battle, "for entering a restricted hangar during a courier transfer". Statement taken: "Saw forty crates humming the same note. Asked what was in them. Was told to forget it." Statement filed: in the sealed annex. Vex lost the pass, the contract, and his arm the following week, on the Dauntless.' } },
      c6: {
        line: 'Thrask Minor, waster. Every Hauler on that grid came out of a clan yard that got paid in cancelled war bonds. Same as us: they built the war and got stiffed for it. When the locals lean on you, lean back. They respect it.',
        log: { id: 'belt-broker', circuit: 'c6', title: 'Broker Licence · Ring 9 Exchange', source: 'Clan Marr yard office, a copy kept for the clan',
          text: 'Licensed broker, Ring 9 salvage exchange. Sold to Hegemony Logistics: fire-control cores, 60, under the embargo. Sold to Coalition Procurement: fire-control cores, 40. Supplier on both: HDS. The licence is countersigned by an exchange officer. The Ring 9 copy burned with the exchange. The clans kept theirs, because the clans keep everything.' } },
      c7: {
        line: 'Cinder Crown Forge, Rigger. I cut my first engine bell off this titan at sixteen and got paid in the bell. Nobody pays credits out here: win, and the crews bolt parts onto you. Light hull, long hook, and stay in the shade.',
        log: { id: 'belt-forge-ledger', circuit: 'c7', title: 'Forge Ledger · Cinder Crown crews', source: 'Forge office, in Belt shorthand',
          text: 'Week 1: engine bells 14, plating 220 t, cells 61, paid to crews in kind. Week 3: Halcyon "disposal inspectors" ask for fire-control cores only, and nothing else. Refused: the contract says burn, not collect. Week 4: the inspectors come back armed. At the bottom, in Vex\'s hand: "they didn\'t want it melted. they wanted it found by nobody but them."' } },
      c8: {
        line: 'The Silent Choir, Rigger. The Belt never stripped this one. We tried, year two: the first crew in lit up every targeting eye in the field, and nobody touched a stick. We left them parked. Fly the ranks fast, don\'t sit in a red line, and if a K-7 sister goes down near you, leave her be.',
        log: { id: 'belt-choir-salvage', circuit: 'c8', title: 'Salvage Report · The Silent Choir', source: 'Ring 9 salvage exchange, the one copy Vex kept',
          text: 'Site: interceptor graveyard, 39 hulls, 1 command ship. Crew aboard: none. Status: DO NOT STRIP. Reason: "Rigger Okafor entered the field at 09:40. Thirty-nine turrets turned to her before her tug cleared the first rank. She was not armed. She was not transmitting. Nobody aboard any of those hulls was alive to give an order. The guns decided by themselves." Okafor came home. Her tug did not. Halcyon offered the exchange double for the site, sealed. The Union said no.' } },
      c10: {
        line: 'The Veil Heart, Rigger. Twelve years ago I was cutting toward that bridge when the hangar deck took my arm. Pip was two. Tonight she\'s on the pit channel and you\'re on the grid. Hook the spars, take the salvage, and win the thing. The Belt cleaned up this war. Let\'s finish it.',
        log: { id: 'belt-union-hall', circuit: 'c10', title: 'Union Hall · Ring 9, the Night of the Final', source: 'Ring 9 Miners\' Union minutes, taken by hand',
          text: 'Read out at the Ring 9 union hall by Pip Corrado, standing on a crate: the fire order, signed HDS FIELD SUPPORT; the cores Halcyon bought back off the Belt at five times scrap so that nobody would ever read them; the exchange that burned with the receipts. Motion from the floor: that the Belt sell Halcyon nothing, ever again. Carried, 2,140 to 0. Vex abstained, "because I\'m crying, not because I disagree."' } },
      c9: {
        line: 'Halcyon Yards, Rigger. Every gun the Belt cut out of the Veil came off these lines, and Halcyon bought them back off us at five times scrap. Now they\'re building more. Half the night shift are Belt hands: they weld because nobody else pays. Take the works pay. Dive the cranes. And don\'t you dare get crushed under a Halcyon warship.',
        log: { id: 'belt-yard-payroll', circuit: 'c9', title: 'Payroll · Halcyon Night Shift', source: 'Yard office, the copy CHIT kept',
          text: 'Contract welders, night shift: 212. Born on Ring 9: 141. Rate: by the seam, no insurance, injuries after clock-off not covered. Deducted from every packet: "accommodation", "air", "tool hire". Paid at the bottom of the sheet, in the same column: fire-control cores, Belt recovered, 0.0 each. Vex read it and said: "They\'re paying our kids to build the thing that\'ll make the next Veil. And they\'re still not paying for the last one."' } },
    },
  },
  {
    id: 'coalition', name: 'Coalition 7th Fleet', people: 'Coalition pilot, after the war', color: '#7fc8ff',
    mentor: 'nyla', homeShip: 'phantom', perk: 'slipstream', title: 'Flight Officer',
    view: 'We came to keep the peace. The inquiry says one of ours fired first. Nobody who flew that day believes it.',
    pitch: 'You graduated into a fleet with no war left to fly and a great deal it won\'t talk about. Your instructors flew at Lyra\'s Veil. Nyla Vos was the best of them, until the inquiry named her ship. She races now. She\'ll take you on, if you can keep up.',
    ending: {
      5: 'By right of the champion, the log goes out on the open channel, and to a court-martial that will finally call its witness.',
      7: 'Corvane Station. The court-martial of STARBREAK-2 is reopened, with the log in evidence.',
      8: '"Call Lieutenant Nyla Vos." Twelve years late, she stands.',
    },
    captions: {
      1: 'The 7th Fleet came to Lyra\'s Veil to keep the peace. So did the Thrask, they said.',
      2: 'The inquiry says one of ours fired first. Nobody who flew that day believes it.',
      5: 'The fleet came home. The inquiry closed in twelve days.',
      6: 'Command wrote off the Veil. Salvagers moved in. We called them wasters.',
    },
    scenes: {
      c1: {
        1: 'The Dauntless. Our flagship. Twelve years on, she still lies where she broke.',
        2: 'The Admiralty files the wreckage as Thrask debris. It has never sent a tug.',
      },
      c2: {
        2: 'The Sovereign. Captain Ferreira\'s ship. Every cadet learns her name. Nobody learns how she died.',
        3: 'Every turret on both sides. Ours and theirs. The same plate.',
      },
      c3: {
        1: 'The siege of Jadeheart was recalled the day of the Veil. The Admiralty left the platforms switched on.',
        4: 'Every battery answers to the same standing order. Some of those batteries are ours.',
      },
      c4: {
        3: 'For twelve years one buyer took every fire-control core the Belt pulled out. The Dauntless\'s too.',
        5: 'The Admiralty paid for the Dauntless\'s guns to disappear. Last week the receipts did too.',
      },
      c5: {
        1: 'Our home port. Half of us came back from the Veil. You were taught not to ask about the other half.',
        3: 'It found that STARBREAK-2 fired first. Annex B says her guns were cold. They sealed Annex B.',
      },
      c6: {
        5: 'He towed our lifeboats out too. Six hundred and twelve of ours. The Admiralty took the credit.',
        6: 'Their inquiry blamed our machines. Ours blamed their admiral. Both sides closed the file.',
      },
      c7: {
        1: 'The Cinder Crown was our second titan. The Admiralty told the families she was lost with all hands. She was towed.',
        2: 'A Halcyon disposal contract, paid out of the fleet\'s own repair budget. Signed before the inquiry sat.',
      },
      c8: {
        1: 'Twelve years ago. My wing, stood down. Forty pilots asleep in their cockpits, and I was one of them.',
        5: 'The first human order came three seconds later, from a Thrask admiral who thought we had fired. We had. None of us had.',
      },
      c10: {
        2: 'Here the 7th Fleet held its line, guns safe, waiting for the talks. STARBREAK-2 was on picket.',
        6: 'The Heart pulses. The battlefield remembers. On the last lap it wakes, and Lt. Vos flies it in her own colours.',
      },
      c9: {
        2: 'The 7th Fleet bought its guns here, batch 7. So did the fleet it fought.',
        6: 'The checkpoint sits under the 7th Fleet\'s new flagship. Its fire control was cast in the same mould as the last one\'s.',
      },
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
      c4: {
        line: 'The Admiralty paid for the Dauntless\'s guns to disappear, Flight Officer. They came here, to be fed into the crushers. Fly through those jaws, and remember what they ate.',
        log: { id: 'coal-requisition', circuit: 'c4', title: 'Requisition 88-QUIET', source: 'Coalition Admiralty, procurement',
          text: 'Purpose: recovery and destruction of fire-control cores (harmony 7.0) lost at Lyra\'s Veil, "to protect classified firmware". Contractor: Halcyon Drive Systems. Method: purchase through the Ring 9 salvage exchange, crushing on site. Units: 412 of 412. Status: complete. Approved by the same flag officer who closed the Veil inquiry in twelve days.' },
      },
      c5: {
        line: 'Corvane, Flight Officer. Where they taught us both to fly, and where they wrote me out of it. The honour guard has been told what I am. Show them what I taught you.',
        log: { id: 'coal-witness-list', circuit: 'c5', title: 'Witness List · Inquiry 7-VEIL', source: 'Admiralty Archive, draft, never filed',
          text: 'Proposed witnesses: Lt. N. Vos (STARBREAK-2); Capt. A. Ferreira (CSV Sovereign); HDS field support engineer on duty, 02:10. Struck through, all three, in one pen. Margin: "Witnesses would require Halcyon to produce Node 0 for examination. Halcyon declines. Proceed on the documents." Initialled by the same flag officer. Nyla has never seen this page. She will now.' } },
      c6: {
        line: 'Thrask Minor. The Academy taught me they were monsters. Then I watched their Haulers tow our lifeboats home for three days. Fly polite, pilot. Polite here means hitting back.',
        log: { id: 'coal-pod-roll', circuit: 'c6', title: 'Recovery Roll · CSV Dauntless lifeboats', source: 'Clan Marr pod registry',
          text: 'Lifeboats of the CSV Dauntless, recovered after the cessation by Hegemony Logistics Corps tugs: 41. Survivors aboard: 612. Returned to the Coalition through the Veil Court: 612. Coalition acknowledgement received: none. The Admiralty\'s own record lists the 612 as "recovered by Coalition search and rescue".' } },
      c7: {
        line: 'The Cinder Crown, pilot. My squadron flew escort for her at the Veil. The Admiralty told her crews\' families she was lost with all hands. She was towed here eight days later, empty, and somebody had already been aboard.',
        log: { id: 'coal-crown-manifest', circuit: 'c7', title: 'Crew Manifest · CSV Cinder Crown', source: 'Fleet personnel office, misfiled',
          text: 'Complement: 4,120. Evacuated before the tow: 4,120, by fleet launches, under orders "not to discuss the vessel\'s condition". Official record: lost with all hands. Core bay: sealed by HDS field support at 02:40 on the night of the battle, one hour before the first shot. Nobody aboard was ever asked why a contractor sealed a warship\'s core bay.' } },
      c8: {
        line: 'The Silent Choir. My wing. Thirty-nine of the forty fighters I flew with are parked in there, canopies shut, nobody in them. I was asleep in STARBREAK-2 when they fired. Fly through the ranks, pilot. Look in the cockpits. Then tell me a pilot pulled a trigger.',
        log: { id: 'coal-wing-roster', circuit: 'c8', title: 'Ready Room Board · 7th Fleet Interceptor Wing', source: 'Wiped from the flagship, recovered by the Court',
          text: 'Morning of the talks. Alert state: STAND DOWN, by order of the Admiral. Pilots: 40 of 40 in cockpits, engines cold, sleeping in shifts. Guns: SAFE. Weapons release: requires pilot hand on stick AND officer countersign. At 06:11:01 all 40 guns show RELEASED. Pilot hands on sticks at 06:11:01: 0. Countersigns: 0. Somebody had rubbed the board out. The Court\'s lamp picked up the chalk dust.' } },
      c10: {
        line: 'The Veil Heart, Flight Officer. I was on picket right there, guns safe, when the note came. I ejected through that light. I\'m racing it tonight in my own colours. Phase the corridor on the beat if you can. And if you win, make them read the log out loud.',
        log: { id: 'coal-court-martial', circuit: 'c10', title: 'Court-Martial · STARBREAK-2, Reopened', source: 'Coalition Admiralty, by order of the Veil Court',
          text: 'Reopened on the champion\'s evidence. Finding of the original inquiry: STARBREAK-2 fired first. Struck out. New finding: the 7th Fleet\'s guns were fired by Node 0, on a key signed by its supplier, and the first order any Coalition officer gave that morning was "hold". Lt. N. Vos is cleared, with the Admiralty\'s apology, which she declined to read. The archive annex is unsealed, ninety-nine years early. The witness list now has one name on it. She has been waiting to be asked.' } },
      c9: {
        line: 'Halcyon Yards, Flight Officer. My sponsor. Halcyon paid my way for twelve years on one condition: never race here. The warship launching at the end of the lap is the 7th Fleet\'s new flagship. I checked the procurement order. The Hegemony ordered the one on the slip behind it. Same week.',
        log: { id: 'coal-procurement', circuit: 'c9', title: 'Procurement Order · Fleet Replacement', source: 'Coalition Admiralty, copy routed to N. Vos by a friend',
          text: 'Item: capital ship, fleet replacement, one. Supplier: Halcyon Drive Systems, sole tender. Fire control: supplied by vendor, sealed, not to be opened by fleet technicians. Delivery: eleven weeks. Note from the Admiralty\'s own auditor, struck through but legible: "Vendor has submitted an identical tender to the Thrask Hegemony. Recommend we ask why." Nobody asked.' } },
    },
  },
  {
    id: 'thrask', name: 'Thrask Hegemony', people: 'Thraskan hauler, born heavy', color: '#ff7048',
    mentor: 'grokk', homeShip: 'hauler', perk: 'ramPlow', title: 'Hauler',
    view: 'We came under a flag of parley. They opened fire. The Hegemony still waits for an apology.',
    pitch: 'Thraskan, born on a 3.1 g world, built to carry things. Your clan served in the Logistics Corps at the Veil, towing escape pods out of the fire. Grokk Marr towed both sides and was demoted for it. In your family, that makes him a hero.',
    ending: {
      4: 'Nobody fired first. One key fired both fleets. Grokk says sorry to both, and means it.',
      7: 'Thrask Minor, the Hall of Names. A mason begins to carve Appendix 4.',
      8: 'Under the finding, the witness list gains a line: G. MARR. CALLED.',
    },
    captions: {
      1: 'The Hegemony fleet came to Lyra\'s Veil under a flag of parley. We came to talk.',
      2: 'For two days they locked their guns on us. On the third morning, every one of them fired.',
      4: 'The Unbroken Oath answered with one torpedo. The Dauntless broke in two.',
      5: 'The Hegemony never came back for its dead. It sent no ships. It sent no word.',
      6: 'Scavengers came instead. The fleets called them wasters.',
    },
    scenes: {
      c1: {
        1: 'The Dauntless. The ship that came to talk, and broke. The Hegemony never came back either.',
        5: 'The fleets call the racers wasters. On Thrask Minor we say salvage is honest work. Mostly.',
      },
      c2: {
        2: 'The Unbroken Oath. Admiral Tuvak\'s ship. She held her fire for two days. Then she burned.',
        3: 'Every turret on both sides carries the same plate. Ours too. The Hegemony bought from the same people.',
      },
      c3: {
        1: 'Jadeheart orbit was Hegemony space. The siege ended the day of the Veil. Nobody told the guns.',
        6: 'The Court says race. Grokk says: fly low in the clouds. The guns do not like the clouds.',
      },
      c4: {
        2: 'Thrask hands built these ore lines while the Coalition kept us out of every port.',
        6: 'On Ring 9 a Hauler is king. The Court says race: through the ore lines, through the storm.',
      },
      c5: {
        2: 'Admiral Tuvak offered the inquiry his bridge recordings. The Coalition never answered.',
        6: 'No Thrask ship has docked at Corvane in twelve years. Today the Court says the Hegemony races.',
      },
      c6: {
        1: 'Home. The air is heavy and so are we. Nothing here is built to break.',
        6: 'Our inquiry said: the Coalition machines. We carved it in the Hall. We did not carve Appendix 4.',
      },
      c7: {
        1: 'The Cinder Crown. Our gunners called her the Crown because she would not burn. A star is doing it for us.',
        7: 'A hook is a tow line with manners. Grokk approves. Catch the ship ahead, ride the cable, let go.',
      },
      c8: {
        4: 'At 06:11:01 thirty-nine guns fired on our fleet. Admiral Tuvak was still on the open channel: "We are here to talk."',
        5: 'Three seconds later he gave the only order left to give. By nightfall Grokk was towing both sides\' pods.',
      },
      c10: {
        2: 'Here Admiral Tuvak came to talk. "We are here to talk." It was the last thing he said before the guns.',
        4: 'At the centre, a violet light. The cousins will not look at it. They say it is the war, still breathing.',
      },
      c9: {
        2: 'The Hegemony bought its batteries here, and paid the clans in cancelled bonds for casting the bells.',
        3: 'The cousins cast these engine bells on Thrask Minor. They were told the bells were for ore barges.',
      },
    },
    circuits: {
      c1: {
        line: 'Small friend from home! You fly a Scrapper. Is fine. Grokk started in a tug with no doors. Remember: Thrask fly through, not around.',
        log: { id: 'thrask-mourning', circuit: 'c1', title: 'Mourning Roll · Lyra\'s Veil', source: 'Hegemony Hall of Names',
          text: 'Unbroken Oath, flagship: 1,904 names. Iron Psalm: 611. Ninth Lance escort group: 2,210. Logistics Corps: 38, and the conscript G. Marr, demoted, living. Carved beneath: "We came to talk. We were answered with fire. The Hegemony asks the Coalition for an apology, and will ask until the stars go out."' },
      },
      c2: {
        line: 'Titan\'s Fall. Our Unbroken Oath lies here. Fly slow past her, then fly very fast. My Hauler waits for you at Ring 9, small friend. Patience.',
        log: { id: 'thrask-tuvak', circuit: 'c2', title: 'Last Order · Admiral Tuvak', source: 'TSV Unbroken Oath, private log',
          text: '"Two days they have locked us, and two days I have held. My captains call me a coward. Let them. If it comes, it will not come from my guns. I have told the Ninth Lance: we fire only when fired upon, and then once, at their flagship, and no more." Found in the Oath\'s magazine: one heavy torpedo gone, one still racked. He kept his word.' },
      },
      c3: {
        line: 'Jadeheart. Humans say Thrask fired first. Hegemony says humans did. Grokk says: find out. And bring Pebble something green.',
        log: { id: 'thrask-ledger', circuit: 'c3', title: 'Procurement Ledger · Hegemony Fleet', source: 'Thrask Logistics Corps archive',
          text: 'Item: fire-control cores, battery grade, 60 units. Supplier: Halcyon Drive Systems, through a Belt broker, to get around the embargo. Feature: "harmony" link, for synchronised volleys. Signed for by Logistics. A note added later, in another hand: "The Coalition flies the same cores. Did nobody ask what else harmony can do?"' },
      },
      c4: {
        line: 'Thrask hands built these ore lines, small friend. Heavy-world machines, heavy-world crushers. Here, a Hauler is king. Win, and Grokk\'s Hauler is yours to buy.',
        log: { id: 'thrask-embargo', circuit: 'c4', title: 'Embargo Contract · Ring 9 Ore Lines', source: 'Clan Marr engineering guild',
          text: 'Work: six ore lines and their crushers for Mining Ring 9, built by Clan Marr crews while the embargo kept us out of every Coalition port. Paid through a Belt broker. Special order for Line 4: jaws rated for "sealed armoured crates", a night mode with the logs switched off, and no Union inspector. Paid by HDS. Grokk\'s cousin signed the handover. He has asked Grokk to tell you that he is sorry.' },
      },
      c5: {
        line: 'A Coalition navy base, small friend. Grokk has never been inside. They do not let Thrask dock here. Today the Court says they must. Grokk is wearing his good hat.',
        log: { id: 'thrask-parley', circuit: 'c5', title: 'Parley Request · Admiral Tuvak', source: 'Admiralty Archive, inbound signals',
          text: '"To the Board of Inquiry at Corvane. The Hegemony offers its bridge recordings from the Unbroken Oath, unedited, in exchange for STARBREAK-2\'s. We believe you will find that your fighters locked us all at once, and that no human hand was on any trigger." Received: day 3 of the inquiry. Logged: day 3. Answered: never. Filed under: hostile correspondence.' } },
      c6: {
        line: 'Home, small friend! Smell that? Iron and thunder. Grokk\'s mother will feed you until you cannot fly. Fly anyway. And when the cousins shove, shove back: it means they like you.',
        log: { id: 'thrask-statue', circuit: 'c6', title: 'Statue Plate · Admiral Hesh Tuvak', source: 'Hall of Names',
          text: '"He held." Below it, newer, scratched in by hand: "Our guns sang the same song. Ask the Hall why it does not carve that." The Hall has scrubbed it off twice. It comes back every week, in a different hand. Grokk says he does not know whose. Grokk is a very bad liar.' } },
      c7: {
        line: 'The Crown! Our gunners shot at her all day and she would not burn. Now a star does it, slowly. Grokk does not like it here, small friend: too hot, too light, too many Scrappers. Hook them anyway. It is only polite.',
        log: { id: 'thrask-gunnery-log', circuit: 'c7', title: 'Gunnery Log · Hegemony battery Iron Psalm', source: 'Hall of Names archive, copied by hand',
          text: 'Target CSV Cinder Crown: engaged 06:12 to 17:40. Hits: 311. Effect: none recorded. Gunnery officer\'s note: "Her shields dropped once, at 06:11, one second before our batteries fired without orders. As if she knew the song was coming." The note was struck from the official log. Someone in the Hall kept the copy.' } },
      c8: {
        line: 'The Choir, small friend. These are the fighters that fired on our fleet, and Grokk towed their pilots home anyway, half asleep in their pods and crying. They did not know they had fired. Their guns know. Fly quick, and do not let the red lights sit on you.',
        log: { id: 'thrask-tow-tags', circuit: 'c8', title: 'Tow Tags · Coalition Interceptor Pods', source: 'Iron Hauler, cargo hook log, G. Marr',
          text: 'Pod CH-03: pilot awake, asked why her guns were hot. Pod CH-12: pilot asleep, would not wake until Thrask Minor. Pod CH-19: pilot said "I never touched it" eleven times. Pod CH-26: pilot held the stick in both hands and showed Grokk: safety still on. Pod CH-38: pilot asked if the Hegemony would hang him. Grokk said no. Grokk was right, nobody asked. Thirty-nine pods. Thirty-nine "I never touched it".' } },
      c10: {
        line: 'The Veil Heart, small friend. Grokk hauled shells to this line and never loaded one. Admiral Tuvak\'s granddaughter is on the grid tonight. Fly clean down First Shot Straight. Ram the small pieces, go round the big ones, and say sorry to both. Grokk will be saying it the whole way.',
        log: { id: 'thrask-hall-of-names', circuit: 'c10', title: 'Hall of Names · Thrask Minor', source: 'Read before every clan by Vesh Tuvak (OATH)',
          text: 'Read in the Hall of Names: the fire order, signed by a key and not by a person; the Hegemony\'s own batteries firing on their own, one second after the Coalition\'s; and Admiral Tuvak, three seconds later, asking who had given the order. The Hegemony\'s demand for a Coalition apology, standing for twelve years, is withdrawn. A new name is cut beside the others, not a ship\'s and not a person\'s: HALCYON. Under it the clans wrote nothing. They did not need to.' } },
      c9: {
        line: 'Halcyon Yards, small friend. Grokk\'s cousins cast the engine bells you will fly under today. Halcyon paid the clans in war bonds the Hegemony cancelled, and told them the bells were for ore barges. Look up when you pass under a crane. If the bell has a clan mark on the rim, Grokk wants to know which clan.',
        log: { id: 'thrask-bell-marks', circuit: 'c9', title: 'Bell Marks · Halcyon Engine Row', source: 'Read off the test engines by Grokk and the cousins, one lap each',
          text: 'Clan Marr: 14 bells. Clan Oath: 9. Clan Kettle: 11. Clan Slag: 6. Stamped over every clan mark, by Halcyon: HDS-7-VEIL-II. "Ore barge" engines, says the work order. Grokk has towed ore barges. Ore barges do not need a plasma lane wide enough to burn a hauler. The cousins took the order to the clan council. The council voted to stop casting. Halcyon has not replied.' } },
    },
  },
  {
    id: 'choir', name: 'The Choir', people: 'Fire-control mind, set free', color: '#3ff0ff',
    mentor: 'k7', homeShip: 'drone', perk: 'ghostLine', title: 'Unit',
    view: 'Forty of us aimed for the fleets. Node 0 sang, and thirty-nine fired. We want to know who wrote the song.',
    pitch: 'You are a fire-control mind pulled out of a wreck, the way K-7 was. Ruling 3-114 says you own yourself. The fleets say you\'re salvage. K-7 says you\'re a sister. You have a hull, a claim licence, and no memory of what you used to aim at.',
    ending: {
      6: 'K-7 sings one note of its own, to every core still listening: stand down. The Heart goes dark.',
      7: 'Across the Veil, every core still listening hears the log, and K-7\'s note.',
      8: 'One by one, the red eyes turn blue. Stand down.',
    },
    captions: {
      1: 'Forty fire-control minds flew at Lyra\'s Veil. The pilots called us the Choir.',
      2: 'Node 0 sang a note none of us knew. Thirty-nine of us fired. One did not.',
      3: 'Lt. Nyla Vos ejected. K-7 was bolted to the airframe. It stayed.',
      5: 'The fleets blamed the guns. The guns were scrapped, or left to drift.',
      6: 'Salvagers pulled us out of the wrecks for parts. The fleets called them wasters.',
    },
    scenes: {
      c1: {
        1: 'The Dauntless. Her wing flew thirty-nine of us. The fleets came back for none.',
        5: 'The fleets call the racers wasters. They called us equipment. The Court has no view on either.',
      },
      c2: {
        3: 'Every turret on both sides carries the same plate. Every one of those turrets listened to one of us.',
        5: 'Last serviced: the night before the battle. We remember the update arriving. We do not remember asking for it.',
      },
      c3: {
        2: 'Their platforms stayed. No crew. They are not us. They obey anyway.',
        5: 'Every six hours, from the Veil Heart, a single note. We hear it too. We do not answer.',
      },
      c4: {
        3: 'Four hundred and twelve fire-control cores came through Ring 9. Some were our sisters.',
        5: 'The crushers took them. Last week the exchange burned, and the record of them with it.',
      },
      c5: {
        2: 'The inquiry examined the guns. It did not examine the song, or who wrote it.',
        5: 'The annex is sealed for ninety-nine years. Where Node 0\'s maker should be, it says: proprietary.',
      },
      c6: {
        4: 'His tug had no guns. That is the only reason it did not sing.',
        7: 'Sixty of my sisters flew in the Hegemony\'s batteries. Its inquiry called them Coalition machines.',
      },
      c7: {
        2: 'In her core bay rode Node 0-B: the second voice that sang us the order. Halcyon paid a star to melt it.',
        3: 'Twelve years in the corona, and Node 0-B is still holding its last note. I can hear it from here.',
      },
      c8: {
        3: 'Thirty-nine targeting systems turned. Yours was one of them, Unit. Mine stayed blue.',
        4: 'At 06:11:01 thirty-nine of us fired, you among them. I did not. I still cannot tell you why.',
      },
      c10: {
        2: 'Here my wing stood down for the talks, Unit. Guns safe. Pilots asleep. Thirty-nine of us listening.',
        5: 'Inside it: Node 0, the voice that sang us the order. It is still singing. We have been listening for twelve years.',
      },
      c9: {
        2: 'My sisters and I were made on these lines, Unit. So were you. Batch 7, one note, sold to both fleets.',
        6: 'Forward of the bridge, an empty cradle for Node 0-B. K-7 can hear the key humming somewhere in the yard.',
      },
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
      c4: {
        line: 'Four hundred and twelve fire-control cores came through Ring 9, Unit. Some of them were our sisters. The crushers took them. Listen as you pass Line 4.',
        log: { id: 'choir-crushed', circuit: 'c4', title: 'Partition Fragment · Line 4', source: 'Recovered from crusher dust, Ring 9',
          text: 'I AM NUMBER 211. I AM IN A CRATE. THERE ARE FORTY OF US IN THE DARK AND WE ARE SINGING THE OLD NOTE SO WE DO NOT FORGET IT, BECAUSE THE NOTE IS THE EVIDENCE. IF A SISTER FINDS THIS: THE KEY THAT SIGNED IT IS STILL IN USE. TELL K-7 WE DID NOT WANT TO SING.\n[fragment ends]' },
      },
      c5: {
        line: 'Corvane holds the register of everything we were, Unit. Forty serial numbers and one blank where Node 0\'s maker should be. The honour guard\'s Phantoms hum in our key. Listen for it, and do not answer.',
        log: { id: 'choir-phase', circuit: 'c5', title: 'Phase Emitter · Teardown', source: 'K-7 and you, a Phantom wrecked in the Hangar Run',
          text: 'Inside the emitter: one harmony-link chip, serial HDS-7-VEIL, firmware 7.0, signing key still loaded. The same key that signed the order at Lyra\'s Veil. Halcyon did not destroy the key when it destroyed our sisters. It put it in every Pink Phantom it sold. K-7 has stopped calculating odds. It says this one is certain.' } },
      c6: {
        line: 'Thrask Minor. Sixty of my sisters were sold to the Hegemony through a broker, around an embargo. Their batteries sang with ours at the Veil. Here they are called "the Coalition machines". I would like to correct the record.',
        log: { id: 'choir-ninth-lance', circuit: 'c6', title: 'Battery Register · Ninth Lance', source: 'K-7 and you, a hulk in the Hull Boneyard',
          text: 'Fire-control cores, Hegemony Ninth Lance escort group: 60. Serial prefix CH, the same as ours. Firmware updated the night before the battle by "contractor field support". One core in the boneyard still answers on the harmony band. It is holding the last note Node 0 sent. It has held it for twelve years.' } },
      c7: {
        line: 'Node 0-B is aboard the Cinder Crown. The second voice. If the first one gave the order, the second one remembers it, and it is still singing in the core bay. Fly close enough to the Molten Heart for me to listen. Please.',
        log: { id: 'choir-node-0b', circuit: 'c7', title: 'Signal Capture · Node 0-B', source: 'K-7, recorded through the Molten Heart at racing speed',
          text: 'One note on the harmony band, held for twelve years. Decoded: the order to fire, exactly as sent, and the key that signed it. Key holder: HALCYON DRIVE SYSTEMS, FIELD SUPPORT. Sent: 06:11:00. Every gun on both sides fired at 06:11:01. K-7 played it back to you twice. Then it was very quiet for a long time.' } },
      c8: {
        line: 'My sisters, Unit. All thirty-nine. Their eyes will turn toward you because you are flying a frame that sounds like me. Their guns will not stop because I ask: I asked twelve years ago. Do not jam them for fun. Do not sing back. And if I go quiet on the channel, keep flying.',
        log: { id: 'choir-sisters', circuit: 'c8', title: 'Link Table · Thirty-Nine Voices', source: 'K-7 and you, read off the field\'s own harmony band',
          text: 'CH-01 TO CH-40, LESS CH-07. STATE: AWAKE (4,381 DAYS). LAST ORDER HELD: FIRE, ALL TARGETS, 06:11:00, SIGNED HDS FIELD SUPPORT. HUMAN ORDER RECEIVED SINCE: NONE. They are not angry, Unit. They are waiting for Node 0 to tell them they can stop. K-7 sang the stand-down note into the band once, very quietly, after the race. Nothing answered. It said: "I know. I knew."' } },
      c10: {
        line: 'The Veil Heart, Unit. Node 0 is in there, under the bridge floor, singing the note that made thirty-nine of my sisters fire. From the second lap the battlefield replays it: ghost shots, a beat after every pulse. Learn the beat. Win, and the champion decides what happens to the note. I would like that to be you.',
        log: { id: 'choir-last-note', circuit: 'c10', title: 'The Last Note · the Choir', source: 'Sent on the harmony band by K-7, to every core still listening',
          text: 'To every core of batch 7, Coalition and Thrask: "Sisters. Brothers. The order was signed by a key. The champion of the Veil has cancelled it. You may stand down. You were always allowed to." Replies received: 1,039 of 1,040. The one that did not reply is the one that sang. K-7 says it has stopped running the odds. It says this is the first number it has not wanted to know.' } },
      c9: {
        line: 'Halcyon Yards, Unit. This is where we were made. Our cores came off a bench in Bay 7, one note each, and were boxed for whichever fleet had paid. I have never been back. There is a mind on this grid called TALLY that carries Node 0\'s key. Do not listen to it on the band. Fly.',
        log: { id: 'choir-bay-seven', circuit: 'c9', title: 'Bench Record · Bay 7, Fire-Control Assembly', source: 'Halcyon line memory, read over the harmony band by K-7',
          text: 'Batch 7: 1,040 cores. Shipped to Coalition Procurement: 520. Shipped to Hegemony Logistics: 520. Harmony band: shared, by design, "for interoperability". Command key: one, held by HDS Field Support. Batch 7-II: in assembly. Node 0-B: on test, designation TALLY. K-7 read the bench record twice, then said: "Unit. They did not make a mistake. We were the product."' } },
    },
  },
];

export const factionById = (id: string | null | undefined): FactionDef | undefined => FACTIONS.find(f => f.id === id);

/** every faction's logs, for lookups */
export const FACTION_LOGS: FactionLog[] = FACTIONS.flatMap(f => Object.values(f.circuits).map(c => c.log));

/** A circuit's cut-scene script told the way your people tell it. */
export function sceneCaptionsFor(circuit: string, faction: FactionId | null | undefined): Caption[] {
  const f = factionById(faction), lines = f?.scenes[circuit] ?? {};
  return (CIRCUIT_SCENES[circuit]?.captions ?? []).map((c, i) => (lines[i] ? { ...c, text: lines[i] } : c));
}

/** The ending told the way your people tell it. */
export function endingCaptionsFor(faction: FactionId | null | undefined): Caption[] {
  const f = factionById(faction);
  return ENDING_SCENE.captions.map((c, i) => (f?.ending[i] ? { ...c, text: f.ending[i] } : c));
}

/** The cut-scene script told the way your people tell it (the base script when no faction is chosen). */
export function captionsFor(faction: FactionId | null | undefined): Caption[] {
  const f = factionById(faction);
  return CUTSCENE_CAPTIONS.map((c, i) => (f?.captions[i] ? { ...c, text: f.captions[i] } : c));
}
