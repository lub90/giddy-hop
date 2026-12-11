import { afterEach, describe, expect, it, vi } from 'vitest';
import { CONFIG } from '../src/config';
import { CONFIG_STORAGE_KEY, LEGACY_CONFIG_STORAGE_KEY, loadConfigOverrides, TUNABLES } from '../src/debug/debugPanel';

/** The tuning sliders as they are today (path → [min, max, step]); the split into gesture and game parts must keep them. */
const SLIDERS = {"steer":{"fullLeanDegrees":[5,45,0.5],"curveExponent":[1,3,0.1],"smoothing":[0.05,1,0.05]},"gallop":{"minAmplitude":[0.005,0.15,0.005],"adaptiveHysteresis":[0,0.8,0.05],"halfCyclesAveraged":[2,12,1],"cadenceMin":[0,2,0.05],"cadenceFull":[0.8,4,0.05],"positionSmoothing":[0.1,1,0.05],"responsePerSecond":[0.5,10,0.5]},"jump":{"minRise":[0.1,1,0.01],"windowSeconds":[0.2,1.5,0.05],"confirmFrames":[1,5,1],"cooldownSeconds":[0.2,2,0.05]},"horse":{"maxSpeed":[3,15,0.5],"minSpeed":[0,4,0.1],"steerSpeed":[1,8,0.1],"driftFactor":[0,1.5,0.05],"offTrackSpeedFactor":[0.2,1,0.05],"railSpeedFactor":[0.1,1,0.05],"faultImpactFactor":[0,1,0.05],"faultStopSeconds":[0,4,0.1],"boostFactor":[1,2,0.05],"boostSeconds":[0,8,0.25]},"scoring":{"faultPenaltySeconds":[0,10,0.5],"carrotBonusSeconds":[0,5,0.5]},"jumpAssist":{"zoneBefore":[2,15,0.5],"airTime":[0.4,1.5,0.05],"height":[0.8,3,0.1],"freeJumpVelocity":[2,8,0.1]},"tracking":{"maxMatchDistance":[0.05,0.4,0.01],"registerHoldSeconds":[0.2,3,0.1]},"detection":{"minKeypointScore":[0.1,0.8,0.05]},"race":{"timeoutSeconds":[30,300,5],"timeoutMinAverageSpeed":[1,9,0.5],"resultsSeconds":[5,120,5],"celebrationPauseSeconds":[0,10,0.5]},"render":{"pixelRatio":[0.5,2,0.25]},"audio":{"volume":[0,1,0.05],"hoofVolume":[0,5,0.05],"whinnyVolume":[0,2,0.05]}};

describe('debug panel', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('keeps the storage keys of tuned values', () => {
    expect(CONFIG_STORAGE_KEY).toBe('giddyhop.config.v1');
    expect(LEGACY_CONFIG_STORAGE_KEY).toBe('giddyup.config.v1');
  });

  it('offers the same sliders with the same ranges', () => {
    expect(TUNABLES).toEqual(SLIDERS);
  });

  it('every slider points at a number in CONFIG', () => {
    for (const [section, fields] of Object.entries(TUNABLES)) {
      for (const field of Object.keys(fields)) {
        expect(typeof (CONFIG as unknown as Record<string, Record<string, unknown>>)[section][field], `${section}.${field}`).toBe('number');
      }
    }
  });

  it('loads tuned values from the old key first, so the current key wins', () => {
    const stored: Record<string, string> = {
      [LEGACY_CONFIG_STORAGE_KEY]: JSON.stringify({ steer: { fullLeanDegrees: 30, curveExponent: 1.5 } }),
      [CONFIG_STORAGE_KEY]: JSON.stringify({ steer: { fullLeanDegrees: 20 } }),
    };
    vi.stubGlobal('localStorage', { getItem: (key: string) => stored[key] ?? null });
    const config = structuredClone(CONFIG);
    loadConfigOverrides(config);
    expect(config.steer.fullLeanDegrees).toBe(20);
    expect(config.steer.curveExponent).toBe(1.5);
  });
});
