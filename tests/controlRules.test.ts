import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { allowReady, isTrackingLost, keyCommand, readInputs, TRACKER_MODE, type KeyCommand } from '../src/game/controlRules';
import type { Phase } from '../src/game/gameFlow';
import { KeyboardInput } from '../src/input/keyboardInput';
import { NEUTRAL_INPUT, type PlayerInput } from '../src/input/playerInput';
import type { PlayerSlot } from '../src/pose/playerTracker';

const PHASES: Phase[] = ['startup', 'register', 'loading', 'countdown', 'race', 'results'];

describe('tracker mode per phase', () => {
  it('registers on the start screen, watches the loading, and only follows players in the race', () => {
    expect(TRACKER_MODE).toEqual({
      startup: 'register', register: 'register', loading: 'loading',
      countdown: 'race', race: 'race', results: 'race',
    });
  });
});

describe('ready lock', () => {
  it('blocks getting ready for the first 2 s on the start screen, exactly from 2.0 s on', () => {
    expect(CONFIG.tracking.readyLockSeconds).toBe(2);
    expect(allowReady('register', 1.95, 2)).toBe(false);
    expect(allowReady('register', 2.0, 2)).toBe(true);
  });

  it('never blocks while loading', () => {
    expect(allowReady('loading', 0, 2)).toBe(true);
  });
});

describe('lost-tracking hint', () => {
  const slot = (kind: 'pose' | 'keyboard', lastSeen: number) => ({ kind, gestures: { lastSeen } }) as unknown as PlayerSlot;

  it('shows for a camera player unseen for more than 0.7 s', () => {
    expect(CONFIG.tracking.lostHintSeconds).toBe(0.7);
    expect(isTrackingLost(slot('pose', 10), 10.69, 0.7)).toBe(false);
    expect(isTrackingLost(slot('pose', 10), 10.71, 0.7)).toBe(true);
  });

  it('never shows for a keyboard player or a missing slot', () => {
    expect(isTrackingLost(slot('keyboard', 0), 100, 0.7)).toBe(false);
    expect(isTrackingLost(undefined, 100, 0.7)).toBe(false);
  });
});

describe('key commands', () => {
  const key = (code: string, mods: Partial<Pick<KeyboardEvent, 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey' | 'repeat'>> = {}) =>
    ({ code, ctrlKey: false, altKey: false, shiftKey: false, metaKey: false, repeat: false, ...mods });
  const table = (code: string) => Object.fromEntries(PHASES.map((p) => [p, keyCommand(key(code), p, false)]));

  it('Space: everyone ready on the start screen, skip the loading, else pause', () => {
    expect(table('Space')).toEqual({
      startup: 'togglePause', register: 'readyAll', loading: 'skipLoading',
      countdown: 'togglePause', race: 'togglePause', results: 'togglePause',
    });
  });

  it('Q: cancel the loading, or back to the start screen from countdown, race and results', () => {
    expect(table('KeyQ')).toEqual({
      startup: null, register: null, loading: 'cancelLoading',
      countdown: 'toRegistration', race: 'toRegistration', results: 'toRegistration',
    });
  });

  it('B: cancel the loading, results back to the start screen, else end the race', () => {
    expect(table('KeyB')).toEqual({
      startup: 'endRace', register: 'endRace', loading: 'cancelLoading',
      countdown: 'endRace', race: 'endRace', results: 'toRegistration',
    });
  });

  it('Backspace and T only on the start screen; F everywhere; Esc and others nothing', () => {
    const only = (command: KeyCommand) => Object.fromEntries(PHASES.map((p) => [p, p === 'register' ? command : null]));
    expect(table('Backspace')).toEqual(only('clearPlayers'));
    expect(table('KeyT')).toEqual(only('addKeyboardPlayer'));
    expect(table('KeyF')).toEqual(Object.fromEntries(PHASES.map((p) => [p, 'fullscreen'])));
    expect(table('Escape')).toEqual(Object.fromEntries(PHASES.map((p) => [p, null])));
    expect(table('KeyW')).toEqual(Object.fromEntries(PHASES.map((p) => [p, null])));
  });

  it('modified or repeated keys do nothing', () => {
    for (const mods of [{ ctrlKey: true }, { altKey: true }, { metaKey: true }, { repeat: true }]) {
      expect(keyCommand(key('Space', mods), 'race', false)).toBeNull();
    }
  });

  it('Ctrl+Alt+D toggles the debug panel in every phase, even with the sound dialog open, but not with Shift', () => {
    for (const phase of PHASES) expect(keyCommand(key('KeyD', { ctrlKey: true, altKey: true }), phase, true)).toBe('debug');
    expect(keyCommand(key('KeyD', { ctrlKey: true, altKey: true, shiftKey: true }), 'race', false)).toBeNull();
    expect(keyCommand(key('KeyD', { ctrlKey: true, altKey: true, metaKey: true }), 'race', false)).toBe('debug');
  });

  it('while the sound dialog is open the game keys do nothing', () => {
    expect(keyCommand(key('KeyT'), 'register', true)).toBeNull();
    expect(keyCommand(key('Space'), 'register', true)).toBeNull();
  });
});

describe('inputs per player', () => {
  const read = (input: PlayerInput) => ({ read: () => input });
  const poseSlot = (number: number, input: PlayerInput) => ({ kind: 'pose', number, gestures: read(input) }) as unknown as PlayerSlot;
  const keySlot = (number: number) => ({ kind: 'keyboard', number, gestures: read({ ...NEUTRAL_INPUT, drive: 1 }) }) as unknown as PlayerSlot;

  it('reads the keyboard by player number, so player 2 keeps I/J/L/K after player 1 left', () => {
    const keyboard = new KeyboardInput();
    keyboard.press('KeyJ');
    const [input] = readInputs([keySlot(1)], keyboard);
    expect(input.steer).toBe(-1);
  });

  it('camera players use their gestures; keyboard players ignore the gesture analyser', () => {
    const keyboard = new KeyboardInput();
    const body: PlayerInput = { drive: 0.5, steer: 0.25, jump: false };
    expect(readInputs([poseSlot(0, body), keySlot(1)], keyboard)).toEqual([body, NEUTRAL_INPUT]);
  });
});
