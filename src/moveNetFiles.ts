import modelJsonUrl from './assets/models/movenet-multipose-lightning/model.json?url';
import shard1 from './assets/models/movenet-multipose-lightning/group1-shard1of3.bin?url';
import shard2 from './assets/models/movenet-multipose-lightning/group1-shard2of3.bin?url';
import shard3 from './assets/models/movenet-multipose-lightning/group1-shard3of3.bin?url';
import type { MoveNetFiles } from 'body-controls/camera';

/** The MoveNet files shipped with the game; Vite makes them hashed files, or data URLs in the single-file build. */
export const MOVENET_FILES: MoveNetFiles = {
  model: modelJsonUrl,
  weights: {
    'group1-shard1of3.bin': shard1,
    'group1-shard2of3.bin': shard2,
    'group1-shard3of3.bin': shard3,
  },
};
