import { PlayerTracker } from 'body-controls/players';
import { CONFIG } from '../../src/config';
import { trackerOptions } from '../../src/game/controlRules';

/** A tracker built like the game's (trackerOptions), on a fresh copy of the game's CONFIG. */
export const newTracker = () => new PlayerTracker(trackerOptions(structuredClone(CONFIG)));
