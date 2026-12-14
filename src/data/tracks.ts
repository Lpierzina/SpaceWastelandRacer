import { TRACK01 } from './track01';
import { TRACK02 } from './track02';
import { TRACK03 } from './track03';
import { TRACK04 } from './track04';
import { TRACK05 } from './track05';
import { TRACK06 } from './track06';
import { TRACK07 } from './track07';
import { TRACK08 } from './track08';
import { TRACK09 } from './track09';
import { TRACK10 } from './track10';
import type { TrackDef } from './trackTypes';

export const TRACKS: TrackDef[] = [TRACK01, TRACK02, TRACK03, TRACK04, TRACK05, TRACK06, TRACK07, TRACK08, TRACK09, TRACK10];
export const trackById = (id: string): TrackDef => TRACKS.find(t => t.id === id) ?? TRACK01;
