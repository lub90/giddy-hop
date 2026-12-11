import { CONFIG } from '../../src/config';
import { GestureAnalyzer } from '../../src/input/gestureAnalyzer';
import { PlayerTracker, type PoseAnalyzer, type SlotEvent, type TrackerMode } from '../../src/pose/playerTracker';
import { makeFrame, makePose, simulate, type PersonSpec } from './poseFactory';

export const newTracker = () => {
  const c = structuredClone(CONFIG);
  return new PlayerTracker({ tracking: c.tracking, maxPlayers: c.maxPlayers, analyzer: () => new GestureAnalyzer(c) });
};

/** Feeds a scene (list of people, may vary over time) into the tracker; returns the end time and all events. */
export function feed<A extends PoseAnalyzer>(tracker: PlayerTracker<A>, seconds: number, scene: (t: number) => PersonSpec[], mode: TrackerMode, from = 0) {
  const events: SlotEvent<A>[] = [];
  const t = simulate(seconds, (time) => events.push(...tracker.update(makeFrame(time, scene(time).map(makePose)), mode)), from);
  return { t, events };
}
