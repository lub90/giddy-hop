import { describe, expect, it } from 'vitest';
import { TUNABLES } from '../src/debug/debugPanel';
import { GESTURE_TUNABLES } from '../src/debug/gestureTunables';

describe('gesture sliders', () => {
  it('cover the body-control sections only', () => {
    expect(Object.keys(GESTURE_TUNABLES)).toEqual(['steer', 'gallop', 'jump', 'tracking', 'detection']);
  });

  it('are the same sliders the debug panel shows, in the same folder order as before', () => {
    for (const [section, fields] of Object.entries(GESTURE_TUNABLES)) expect(TUNABLES[section]).toBe(fields);
    expect(Object.keys(TUNABLES)).toEqual([
      'steer', 'gallop', 'jump', 'horse', 'scoring', 'jumpAssist', 'tracking', 'detection', 'race', 'render', 'audio',
    ]);
  });
});
