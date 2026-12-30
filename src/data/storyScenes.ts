import type { Caption } from './cutsceneScript';
import type { FactionId } from './factions';
import { NARRATION } from './narration';
import type { Beat } from './circuitScenes';

/**
 * Words for the story scenes that are not a circuit's opener (the visuals are in render/seat*.ts and render/fieldSupport.ts):
 *
 * - **The Seats** (six): the minute the war began, 06:10:40 to 06:11:10, seen from inside one ship per people. You see only
 *   your own people's seat, the first time you open a circuit after the opening (circuit 1 in a new campaign), and
 *   again whenever you switch people. Every seat hides who signed the order: that waits for circuit 8.
 * - **Field Support, 02:10**: Halcyon at work four hours before the talks. Plays once you have claimed circuit 7.
 *
 * "Who Hears It", your people's audience for the champion's broadcast, lives inside the ending (ENDING_SCENE and each
 * people's `ending` lines in data/factions.ts).
 *
 * Every line stays up long enough to read, as in the opener and the circuit scenes: at least a second plus one second
 * per 13 characters, in the longest way any people tells it (Field Support is told by your mentor), and 3.5 s for a
 * title card. The Seats and Field Support were first cut faster than that, so each has `beats`: its scene runs on a
 * story clock (`storyClock`, data/circuitScenes.ts) that plays its shots slower between lines; the captions and the
 * mouths that say them run on the shown clock.
 */
export interface StoryScene {
  id: string; title: string; length: number; captions: Caption[];
  /** [shown, story] pairs from (0, 0): the scene's shots are timed in story time (see `storyClock`) */
  beats?: readonly Beat[];
}

export const SEAT_SCENES: Record<FactionId, StoryScene> = {
  coalition: {
    id: 'seat-coalition', title: 'Guns Safe', length: 46.7,
    beats: [[5, 5], [10.5, 10.2], [16.7, 14.8], [22.1, 19.6], [30.1, 24.6], [35.7, 29.4], [40.7, 34.4], [46.7, 40.4]],
    captions: [
      { t0: 0.8, t1: 4.6, text: 'TWELVE YEARS AGO · STARBREAK-2', big: true },
      { t0: 5.0, t1: 9.9, text: 'NYLA: "Wing, hold. The talks are on. Guns safe."' },
      { t0: 10.5, t1: 16.3, text: '06:11:00. One note, on every speaker. NYLA: "What is that?"' },
      { t0: 16.7, t1: 21.7, text: 'CH-07: "An order. It is signed. It is not yours."' },
      { t0: 22.1, t1: 29.7, text: 'Thirty-nine guns fire. Hers do not. CH-07: "I have not fired." NYLA: "Good. Don\'t."' },
      { t0: 30.1, t1: 35.3, text: '06:11:09. Hit, port side. NYLA: "Seven, I\'m going."' },
      { t0: 35.7, t1: 40.1, text: 'CH-07: "Go. I will stay with the ship."' },
      { t0: 40.7, t1: 46.1, text: 'THE INQUIRY SAID SHE FIRED FIRST', big: true },
    ],
  },
  thrask: {
    id: 'seat-thrask', title: 'Flag of Parley', length: 64.1,
    beats: [[5, 5], [11.1, 10], [18, 14.6], [25, 19.2], [32.8, 24], [38.3, 28.8], [44.8, 33.4], [52.5, 38.4], [59.1, 43], [64.1, 48]],
    captions: [
      { t0: 0.8, t1: 4.6, text: 'TWELVE YEARS AGO · THE UNBROKEN OATH', big: true },
      { t0: 5.0, t1: 10.7, text: 'Admiral Tuvak, on the open channel: "We are here to talk."' },
      { t0: 11.1, t1: 17.6, text: '06:10:58. The Coalition answers: "Agreed. Stand by for the Admiral."' },
      { t0: 18.0, t1: 24.6, text: '06:11:00. A note on every speaker on the bridge. Nobody here knows it.' },
      { t0: 25.0, t1: 32.4, text: 'The Coalition line fires. So do the Oath\'s own batteries. Nobody gave the order.' },
      { t0: 32.8, t1: 37.9, text: 'TUVAK: "Who gave that order? WHO GAVE THAT ORDER?"' },
      { t0: 38.3, t1: 44.4, text: '06:11:04. TUVAK: "Return fire." One torpedo, at their flagship.' },
      { t0: 44.8, t1: 52.1, text: 'Ammunition Tender 9. Grokk Marr, twenty-two. 1,200 shells. He never loaded one.' },
      { t0: 52.5, t1: 58.7, text: 'When the guns stopped, he towed the lifeboats out. Both colours.' },
      { t0: 59.1, t1: 63.7, text: 'THE HEGEMONY STILL WAITS FOR AN APOLOGY', big: true },
    ],
  },
  choir: {
    id: 'seat-choir', title: 'The Note', length: 48.1,
    beats: [[5, 5], [12.7, 9.8], [19, 14.6], [26.9, 19.4], [33, 24.2], [38.7, 29], [42.9, 32.4], [48.1, 37.6]],
    captions: [
      { t0: 0.8, t1: 4.6, text: 'THE HARMONY BAND · 05:58 · STAND DOWN', big: true },
      { t0: 5.0, t1: 12.3, text: 'Forty minds on one channel. You are one of them. The pilots call you the Choir.' },
      { t0: 12.7, t1: 18.6, text: '06:11:00. Node 0 sings. A note none of you has heard before.' },
      { t0: 19.0, t1: 26.5, text: 'The order is signed. Not by a pilot. Not by an officer. By a key you cannot read.' },
      { t0: 26.9, t1: 32.6, text: 'Thirty-nine voices answer. Yours is one. Thirty-nine guns.' },
      { t0: 33.0, t1: 38.3, text: 'CH-07: "Order is signed. It is not my pilot\'s. Hold."' },
      { t0: 38.7, t1: 42.4, text: 'The others call to it. It holds.' },
      { t0: 42.9, t1: 47.7, text: 'THIRTY-NINE FIRED. ONE DID NOT. NONE KNEW WHO WROTE THE SONG.', big: true },
    ],
  },
  belt: {
    id: 'seat-belt', title: 'Three Systems Away', length: 63.7,
    beats: [[5, 5], [12.7, 9.8], [21.6, 14.6], [28.6, 19.4], [36.2, 24.2], [43.2, 29], [49.2, 33.8], [58.5, 38.6], [63.7, 43.8]],
    captions: [
      { t0: 0.8, t1: 4.6, text: 'TWELVE YEARS AGO · MINING RING 9 · THREE SYSTEMS FROM THE VEIL', big: true },
      { t0: 5.0, t1: 12.3, text: 'Vex Corrado, hauling ore. Both arms. The fleets are talking, somewhere far off.' },
      { t0: 12.7, t1: 21.2, text: '06:11:00. Every radio on the ring squeals one high note. Nobody on Ring 9 knows what it means.' },
      { t0: 21.6, t1: 28.2, text: 'The sky toward the Veil flickers for an hour. Then the fleets go home.' },
      { t0: 28.6, t1: 35.8, text: 'A week later the Belt goes in. Triple pay, no insurance. Strip the Dauntless.' },
      { t0: 36.2, t1: 42.8, text: 'Vex cuts a fire-control core out of her. It is still humming the note.' },
      { t0: 43.2, t1: 48.8, text: 'A hull plate shifts. He keeps the core. He loses the arm.' },
      { t0: 49.2, t1: 58.1, text: 'At the dock a white courier with no transponder pays cash for every crate. Nobody asks who sent it.' },
      { t0: 58.5, t1: 63.3, text: 'SOMEBODY ALWAYS PAYS. NOBODY ASKED WHO.', big: true },
    ],
  },
  // Hollow Nine's deep face: Oggo with the key in his hand (render/seatDeep.ts)
  deep: {
    id: 'seat-deep', title: 'Shot 4,118', length: 60.8,
    beats: [[5, 5], [13.2, 10], [20, 15], [27.8, 20], [32.4, 23.6], [38, 28], [45.4, 33.4], [54.6, 39], [60.8, 45.2]],
    captions: [
      { t0: 0.8, t1: 4.6, text: 'TWELVE YEARS AGO · HOLLOW NINE · THE DEEP LEVEL', big: true },
      { t0: 5.0, t1: 12.8, text: 'Oggo Blink, shotfirer. Eleven on the shift. Eleven lamps, eleven tallies on the board.' },
      { t0: 13.2, t1: 19.6, text: 'OGGO: "Nobody runs. Nobody rushes. The key stays in my hand."' },
      { t0: 20.0, t1: 27.4, text: '06:11:00. One high note, out of every cap on the face. The key has not turned.' },
      { t0: 27.8, t1: 32.0, text: 'OGGO: "Drop it. Drop it and RUN."' },
      { t0: 32.4, t1: 37.6, text: 'The whole face comes down at once.' },
      { t0: 38.0, t1: 45.0, text: 'He counts the lamps coming out of the dust. Seven. Eight. Nine.' },
      { t0: 45.4, t1: 54.0, text: 'The board asks who fired the shot. He leaves the line blank. He has left it blank ever since.' },
      { t0: 54.6, t1: 60.2, text: 'HE ONLY HAS ONE EYE. IT WAS ON THE KEY.', big: true },
    ],
  },
  // the Kestrel Ring, live to nine systems: Fizz twentieth on the grid (render/seatPro.ts)
  pro: {
    id: 'seat-pro', title: 'Lights Out', length: 63.6,
    beats: [[5, 5], [14.8, 10], [21.4, 14.6], [30, 19.6], [37.2, 25.4], [46.2, 30.8], [57.4, 37], [63.6, 43.2]],
    captions: [
      { t0: 0.8, t1: 4.6, text: 'TWELVE YEARS AGO · THE KESTREL RING · LIVE', big: true },
      { t0: 5.0, t1: 14.4, text: 'Fizz Nackle, rookie, twentieth on the grid. The sponsor has moved the start by eleven minutes.' },
      { t0: 14.8, t1: 21.0, text: 'PIT WALL: "Lights are on, Fizz. Wait for the beep."' },
      { t0: 21.4, t1: 29.6, text: '06:11:00. One high note, out of every speaker in the place. It isn\'t the beep.' },
      { t0: 30.0, t1: 36.8, text: 'Twenty drivers floor it. Nobody asks who gave the order.' },
      { t0: 37.2, t1: 45.8, text: 'Lap three. A slip of paper reaches the commentary box. The sponsor says: stay with the race.' },
      { t0: 46.2, t1: 56.8, text: 'Fizz wins. Nine systems on their feet. A long way off, two fleets are tearing each other to pieces, and nobody has said so.' },
      { t0: 57.4, t1: 63.0, text: 'EVERYBODY WAS WATCHING. THAT WAS THE IDEA.', big: true },
    ],
  },
};

export const FIELD_SUPPORT: StoryScene = {
  id: 'field-support', title: 'Field Support, 02:10', length: 48.1,
  beats: [[5, 5], [14.7, 9.8], [24.4, 14.6], [34.1, 19.4], [44.1, 24.2], [48.1, 28.2]],
  captions: [
    { t0: 0.8, t1: 4.6, text: 'THE MORNING OF THE TALKS · 02:10', big: true },
    { t0: 5.0, t1: 14.3, text: 'Four hours before the note, a courier with no lights sits between the two fleets.' },
    { t0: 14.7, t1: 24.0, text: 'A key card: HDS FIELD SUPPORT. Firmware harmony 7.0, to every linked core. Both fleets.' },
    { t0: 24.4, t1: 33.7, text: '02:40. The same hand seals the Cinder Crown\'s core bay over Node 0-B.' },
    { t0: 34.1, t1: 43.7, text: 'Then the courier leaves without lights, and the fleets wait for the talks.' },
    { t0: 44.1, t1: 47.7, text: 'HALCYON DRIVE SYSTEMS · FIELD SUPPORT', big: true },
  ],
};

/** The seat for a people (none before a people is chosen). */
export const seatFor = (faction: FactionId | null | undefined): StoryScene | undefined => (faction ? SEAT_SCENES[faction] : undefined);

/** Field Support told by your people's mentor (data/narration.ts); the base lines before you have a people. */
export function fieldCaptionsFor(faction: FactionId | null | undefined): Caption[] {
  const lines = faction ? NARRATION[faction].field : {};
  return FIELD_SUPPORT.captions.map((c, i) => (lines[i] ? { ...c, text: lines[i] } : c));
}
