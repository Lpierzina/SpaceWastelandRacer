import { TRACKS } from '../src/data/tracks';
import { flightFeel } from './helpers/flightFeel';

// Tracks 01 to 05; the rest are in difficultyLate.test.ts, so the two halves run side by side
flightFeel(TRACKS.slice(0, 5));
