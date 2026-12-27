import { TRACKS } from '../src/data/tracks';
import { flightFeel } from './helpers/flightFeel';

// Tracks 06 to 10; the others are in difficulty.test.ts
flightFeel(TRACKS.slice(5));
