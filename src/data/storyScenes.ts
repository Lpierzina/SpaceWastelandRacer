import type { Caption } from './cutsceneScript';
import type { FactionId } from './factions';
import { NARRATION } from './narration';

/**
 * Words for the story scenes that are not a circuit's opener (the visuals are in render/seat*.ts and render/fieldSupport.ts):
 *
 * - **Four Seats**: the minute the war began, 06:10:40 to 06:11:10, seen from inside one ship per people. You see only
 *   your own people's seat, the first time you open a circuit after the opening (circuit 1 in a new campaign), and
 *   again whenever you switch people. Every seat hides who signed the order: that waits for circuit 8.
 * - **Field Support, 02:10**: Halcyon at work four hours before the talks. Plays once you have claimed circuit 7.
 *
 * "Who Hears It", your people's audience for the champion's broadcast, lives inside the ending (ENDING_SCENE and each
 * people's `ending` lines in data/factions.ts).
 */
export interface StoryScene { id: string; title: string; length: number; captions: Caption[] }

export const SEAT_SCENES: Record<FactionId, StoryScene> = {
  coalition: {
    id: 'seat-coalition', title: 'Guns Safe', length: 40.4,
    captions: [
      { t0: 0.8, t1: 4.6, text: 'TWELVE YEARS AGO · STARBREAK-2', big: true },
      { t0: 5.0, t1: 9.6, text: 'NYLA: "Wing, hold. The talks are on. Guns safe."' },
      { t0: 10.2, t1: 14.4, text: '06:11:00. One note, on every speaker. NYLA: "What is that?"' },
      { t0: 14.8, t1: 19.2, text: 'CH-07: "An order. It is signed. It is not yours."' },
      { t0: 19.6, t1: 24.2, text: 'Thirty-nine guns fire. Hers do not. CH-07: "I have not fired." NYLA: "Good. Don\'t."' },
      { t0: 24.6, t1: 29.0, text: '06:11:09. Hit, port side. NYLA: "Seven, I\'m going."' },
      { t0: 29.4, t1: 33.8, text: 'CH-07: "Go. I will stay with the ship."' },
      { t0: 34.4, t1: 39.8, text: 'THE INQUIRY SAID SHE FIRED FIRST', big: true },
    ],
  },
  thrask: {
    id: 'seat-thrask', title: 'Flag of Parley', length: 48.0,
    captions: [
      { t0: 0.8, t1: 4.6, text: 'TWELVE YEARS AGO · THE UNBROKEN OATH', big: true },
      { t0: 5.0, t1: 9.6, text: 'Admiral Tuvak, on the open channel: "We are here to talk."' },
      { t0: 10.0, t1: 14.2, text: '06:10:58. The Coalition answers: "Agreed. Stand by for the Admiral."' },
      { t0: 14.6, t1: 18.8, text: '06:11:00. A note on every speaker on the bridge. Nobody here knows it.' },
      { t0: 19.2, t1: 23.6, text: 'The Coalition line fires. So do the Oath\'s own batteries. Nobody gave the order.' },
      { t0: 24.0, t1: 28.4, text: 'TUVAK: "Who gave that order? WHO GAVE THAT ORDER?"' },
      { t0: 28.8, t1: 33.0, text: '06:11:04. TUVAK: "Return fire." One torpedo, at their flagship.' },
      { t0: 33.4, t1: 38.0, text: 'Ammunition Tender 9. Grokk Marr, twenty-two. 1,200 shells. He never loaded one.' },
      { t0: 38.4, t1: 42.6, text: 'When the guns stopped, he towed the lifeboats out. Both colours.' },
      { t0: 43.0, t1: 47.6, text: 'THE HEGEMONY STILL WAITS FOR AN APOLOGY', big: true },
    ],
  },
  choir: {
    id: 'seat-choir', title: 'The Note', length: 37.6,
    captions: [
      { t0: 0.8, t1: 4.6, text: 'THE HARMONY BAND · 05:58 · STAND DOWN', big: true },
      { t0: 5.0, t1: 9.4, text: 'Forty minds on one channel. You are one of them. The pilots call you the Choir.' },
      { t0: 9.8, t1: 14.2, text: '06:11:00. Node 0 sings. A note none of you has heard before.' },
      { t0: 14.6, t1: 19.0, text: 'The order is signed. Not by a pilot. Not by an officer. By a key you cannot read.' },
      { t0: 19.4, t1: 23.8, text: 'Thirty-nine voices answer. Yours is one. Thirty-nine guns.' },
      { t0: 24.2, t1: 28.6, text: 'CH-07: "Order is signed. It is not my pilot\'s. Hold."' },
      { t0: 29.0, t1: 31.9, text: 'The others call to it. It holds.' },
      { t0: 32.4, t1: 37.2, text: 'THIRTY-NINE FIRED. ONE DID NOT. NONE KNEW WHO WROTE THE SONG.', big: true },
    ],
  },
  belt: {
    id: 'seat-belt', title: 'Three Systems Away', length: 43.8,
    captions: [
      { t0: 0.8, t1: 4.6, text: 'TWELVE YEARS AGO · MINING RING 9 · THREE SYSTEMS FROM THE VEIL', big: true },
      { t0: 5.0, t1: 9.4, text: 'Vex Corrado, hauling ore. Both arms. The fleets are talking, somewhere far off.' },
      { t0: 9.8, t1: 14.2, text: '06:11:00. Every radio on the ring squeals one high note. Nobody on Ring 9 knows what it means.' },
      { t0: 14.6, t1: 19.0, text: 'The sky toward the Veil flickers for an hour. Then the fleets go home.' },
      { t0: 19.4, t1: 23.8, text: 'A week later the Belt goes in. Triple pay, no insurance. Strip the Dauntless.' },
      { t0: 24.2, t1: 28.6, text: 'Vex cuts a fire-control core out of her. It is still humming the note.' },
      { t0: 29.0, t1: 33.4, text: 'A hull plate shifts. He keeps the core. He loses the arm.' },
      { t0: 33.8, t1: 38.2, text: 'At the dock a white courier with no transponder pays cash for every crate. Nobody asks who sent it.' },
      { t0: 38.6, t1: 43.4, text: 'SOMEBODY ALWAYS PAYS. NOBODY ASKED WHO.', big: true },
    ],
  },
};

export const FIELD_SUPPORT: StoryScene = {
  id: 'field-support', title: 'Field Support, 02:10', length: 28.2,
  captions: [
    { t0: 0.8, t1: 4.6, text: 'THE MORNING OF THE TALKS · 02:10', big: true },
    { t0: 5.0, t1: 9.4, text: 'Four hours before the note, a courier with no lights sits between the two fleets.' },
    { t0: 9.8, t1: 14.2, text: 'A key card: HDS FIELD SUPPORT. Firmware harmony 7.0, to every linked core. Both fleets.' },
    { t0: 14.6, t1: 19.0, text: '02:40. The same hand seals the Cinder Crown\'s core bay over Node 0-B.' },
    { t0: 19.4, t1: 23.8, text: 'Then the courier leaves without lights, and the fleets wait for the talks.' },
    { t0: 24.2, t1: 27.8, text: 'HALCYON DRIVE SYSTEMS · FIELD SUPPORT', big: true },
  ],
};

/** The seat for a people (none before a people is chosen). */
export const seatFor = (faction: FactionId | null | undefined): StoryScene | undefined => (faction ? SEAT_SCENES[faction] : undefined);

/** Field Support told by your people's mentor (data/narration.ts); the base lines before you have a people. */
export function fieldCaptionsFor(faction: FactionId | null | undefined): Caption[] {
  const lines = faction ? NARRATION[faction].field : {};
  return FIELD_SUPPORT.captions.map((c, i) => (lines[i] ? { ...c, text: lines[i] } : c));
}
