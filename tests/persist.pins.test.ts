// Characterization tests: pin how tuned config values are stored and restored
// (src/core/persist.ts, the keys in src/debug/debugPanel.ts and the load order in src/main.ts).
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { vi } from 'vitest';
import { CONFIG } from '../src/config';
import { clearOverrides, loadOverrides, loadSetting, saveOverrides, saveSetting } from '../src/core/persist';
import { CONFIG_STORAGE_KEY, LEGACY_CONFIG_STORAGE_KEY } from '../src/debug/debugPanel';

/** In-memory Storage stand-in. */
class FakeStorage {
  readonly data = new Map<string, string>();
  getItem(key: string): string | null {
    return this.data.has(key) ? this.data.get(key)! : null;
  }
  setItem(key: string, value: string): void {
    this.data.set(key, String(value));
  }
  removeItem(key: string): void {
    this.data.delete(key);
  }
}

/** Storage whose every access throws (Safari private mode, blocked site data). */
const throwingStorage = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('blocked');
  },
  removeItem: () => {
    throw new Error('blocked');
  },
};

type Json = Record<string, unknown>;

/** The exact call sequence of src/main.ts (lines ~18–21). */
function loadLikeMain(target: Json): void {
  loadOverrides(LEGACY_CONFIG_STORAGE_KEY, target);
  loadOverrides(CONFIG_STORAGE_KEY, target);
}

let storage: FakeStorage;
beforeEach(() => {
  storage = new FakeStorage();
  vi.stubGlobal('localStorage', storage);
});
afterEach(() => {
  vi.unstubAllGlobals();
});

describe('config storage keys', () => {
  it('are the exact strings used by released versions', () => {
    expect(CONFIG_STORAGE_KEY).toBe('giddyhop.config.v1');
    expect(LEGACY_CONFIG_STORAGE_KEY).toBe('giddyup.config.v1');
  });
});

describe('loading overrides like main.ts – legacy first, new key wins', () => {
  it('new key overrides the legacy key', () => {
    storage.setItem(LEGACY_CONFIG_STORAGE_KEY, JSON.stringify({ steer: { fullLeanDegrees: 30 } }));
    storage.setItem(CONFIG_STORAGE_KEY, JSON.stringify({ steer: { fullLeanDegrees: 20 } }));
    const c = structuredClone(CONFIG);
    loadLikeMain(c);
    expect(c.steer.fullLeanDegrees).toBe(20);
  });

  it('legacy key alone still applies', () => {
    storage.setItem(LEGACY_CONFIG_STORAGE_KEY, JSON.stringify({ steer: { fullLeanDegrees: 30 } }));
    const c = structuredClone(CONFIG);
    loadLikeMain(c);
    expect(c.steer.fullLeanDegrees).toBe(30);
  });

  it('values only in the legacy blob survive a new blob that lacks them', () => {
    storage.setItem(LEGACY_CONFIG_STORAGE_KEY, JSON.stringify({ jump: { minRise: 0.5 } }));
    storage.setItem(CONFIG_STORAGE_KEY, JSON.stringify({ steer: { fullLeanDegrees: 20 } }));
    const c = structuredClone(CONFIG);
    loadLikeMain(c);
    expect(c.jump.minRise).toBe(0.5);
    expect(c.steer.fullLeanDegrees).toBe(20);
  });

  it('nothing stored leaves the defaults untouched', () => {
    const c = structuredClone(CONFIG);
    loadLikeMain(c);
    expect(c).toEqual(CONFIG);
  });

  it('corrupt JSON is tolerated: corrupt legacy + valid new applies the new value', () => {
    storage.setItem(LEGACY_CONFIG_STORAGE_KEY, '{not json');
    storage.setItem(CONFIG_STORAGE_KEY, JSON.stringify({ steer: { fullLeanDegrees: 20 } }));
    const c = structuredClone(CONFIG);
    expect(() => loadLikeMain(c)).not.toThrow();
    expect(c.steer.fullLeanDegrees).toBe(20);
  });

  it('corrupt new blob keeps the legacy value', () => {
    storage.setItem(LEGACY_CONFIG_STORAGE_KEY, JSON.stringify({ steer: { fullLeanDegrees: 30 } }));
    storage.setItem(CONFIG_STORAGE_KEY, '}}}');
    const c = structuredClone(CONFIG);
    loadLikeMain(c);
    expect(c.steer.fullLeanDegrees).toBe(30);
  });

  it('JSON that is not an object (null, array, number) is ignored', () => {
    for (const raw of ['null', '[1,2]', '42', '"text"']) {
      storage.setItem(CONFIG_STORAGE_KEY, raw);
      const c = structuredClone(CONFIG);
      loadLikeMain(c);
      expect(c).toEqual(CONFIG);
    }
  });

  it('an empty string is treated like "nothing stored"', () => {
    storage.setItem(CONFIG_STORAGE_KEY, '');
    const c = structuredClone(CONFIG);
    loadLikeMain(c);
    expect(c).toEqual(CONFIG);
  });
});

describe('saveOverrides – stores the full nested CONFIG', () => {
  it('writes JSON.stringify of the whole object under the given key', () => {
    saveOverrides(CONFIG_STORAGE_KEY, CONFIG);
    const raw = storage.getItem(CONFIG_STORAGE_KEY)!;
    expect(raw).toBe(JSON.stringify(CONFIG));
    expect(Object.keys(JSON.parse(raw))).toEqual([
      'sourceUrl',
      'maxPlayers',
      'playerColors',
      'horseCoats',
      'camera',
      'detection',
      'tracking',
      'steer',
      'gallop',
      'jump',
      'horse',
      'jumpAssist',
      'obstacles',
      'scoring',
      'race',
      'audio',
      'hud',
      'render',
      'keys',
    ]);
  });

  it('a saved full blob applies back onto a fresh CONFIG (round trip)', () => {
    const tuned = structuredClone(CONFIG);
    tuned.steer.fullLeanDegrees = 33;
    tuned.horse.maxSpeed = 12;
    tuned.hud.gaitThresholds.trot = 0.25;
    tuned.render.antialias = false;
    tuned.keys.debugToggle.shift = true;
    saveOverrides(CONFIG_STORAGE_KEY, tuned);

    const fresh = structuredClone(CONFIG);
    loadLikeMain(fresh);
    expect(fresh).toEqual(tuned);
  });

  it('arrays (playerColors, horseCoats) in a saved blob are NOT applied', () => {
    const tuned = structuredClone(CONFIG);
    tuned.playerColors = ['#000000', '#000000', '#000000', '#000000'];
    tuned.horseCoats[0].coat = '#123456';
    saveOverrides(CONFIG_STORAGE_KEY, tuned);

    const fresh = structuredClone(CONFIG);
    loadLikeMain(fresh);
    expect(fresh.playerColors).toEqual(CONFIG.playerColors);
    expect(fresh.horseCoats).toEqual(CONFIG.horseCoats);
  });

  it('non-tunable primitives in a saved blob DO win over defaults (e.g. sourceUrl, maxPlayers, loadingSeconds)', () => {
    storage.setItem(
      CONFIG_STORAGE_KEY,
      JSON.stringify({ sourceUrl: 'https://example.invalid/old', maxPlayers: 2, race: { loadingSeconds: 3 } }),
    );
    const c = structuredClone(CONFIG);
    loadLikeMain(c);
    expect(c.sourceUrl).toBe('https://example.invalid/old');
    expect(c.maxPlayers).toBe(2);
    expect(c.race.loadingSeconds).toBe(3);
  });

  it('clearOverrides removes only the given key', () => {
    storage.setItem(CONFIG_STORAGE_KEY, '{}');
    storage.setItem(LEGACY_CONFIG_STORAGE_KEY, '{}');
    clearOverrides(CONFIG_STORAGE_KEY);
    expect(storage.getItem(CONFIG_STORAGE_KEY)).toBeNull();
    expect(storage.getItem(LEGACY_CONFIG_STORAGE_KEY)).toBe('{}');
  });
});

describe('settings – plain strings', () => {
  it('saveSetting / loadSetting round trip, missing key reads null', () => {
    expect(loadSetting('giddyhop.test')).toBeNull();
    saveSetting('giddyhop.test', 'abc');
    expect(loadSetting('giddyhop.test')).toBe('abc');
    expect(storage.getItem('giddyhop.test')).toBe('abc');
  });
});

describe('storage failures are swallowed', () => {
  it('throwing storage: load* return defaults, save*/clear do not throw', () => {
    vi.stubGlobal('localStorage', throwingStorage);
    expect(loadSetting('giddyhop.x')).toBeNull();
    expect(() => saveSetting('giddyhop.x', 'v')).not.toThrow();
    expect(() => saveOverrides(CONFIG_STORAGE_KEY, CONFIG)).not.toThrow();
    expect(() => clearOverrides(CONFIG_STORAGE_KEY)).not.toThrow();
    const c = structuredClone(CONFIG);
    expect(() => loadLikeMain(c)).not.toThrow();
    expect(c).toEqual(CONFIG);
  });

  it('missing localStorage global: same tolerant behaviour', () => {
    vi.stubGlobal('localStorage', undefined);
    expect(loadSetting('giddyhop.x')).toBeNull();
    expect(() => saveSetting('giddyhop.x', 'v')).not.toThrow();
    expect(() => saveOverrides(CONFIG_STORAGE_KEY, CONFIG)).not.toThrow();
    expect(() => clearOverrides(CONFIG_STORAGE_KEY)).not.toThrow();
    const c = structuredClone(CONFIG);
    expect(() => loadLikeMain(c)).not.toThrow();
    expect(c).toEqual(CONFIG);
  });
});
