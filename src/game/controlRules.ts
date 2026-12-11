import { CONFIG } from '../config';
import { GestureAnalyzer } from '../input/gestureAnalyzer';
import type { KeyboardInput } from '../input/keyboardInput';
import { mergeInputs, NEUTRAL_INPUT, type PlayerInput } from '../input/playerInput';
import type { PlayerSlot, TrackerMode, TrackerOptions } from '../pose/playerTracker';
import type { Phase } from './gameFlow';

/**
 * The rules between the players' controls and the game flow, kept out of the App so they can be tested:
 * what the tracker does per phase, when getting ready is allowed, when the lost-tracking hint shows,
 * what each key does and how body and keyboard input are merged.
 */

/** A player whose body steers a horse: lean, bounce cadence and jumps. */
export type RiderSlot = PlayerSlot<GestureAnalyzer>;

/** The tracker's options as the game uses them: the live CONFIG sections, so the debug panel works at once. */
export function trackerOptions(config: typeof CONFIG = CONFIG): TrackerOptions<GestureAnalyzer> {
  return { tracking: config.tracking, maxPlayers: config.maxPlayers, analyzer: () => new GestureAnalyzer(config) };
}

export const TRACKER_MODE: Record<Phase, TrackerMode> = {
  startup: 'register',
  register: 'register',
  loading: 'loading',
  countdown: 'play',
  race: 'play',
  results: 'play',
};

/** Right after the start screen opens (e.g. back from a race) raised arms must not count as "ready" yet. */
export function allowReady(phase: Phase, phaseTime: number, lockSeconds: number): boolean {
  return phase !== 'register' || phaseTime >= lockSeconds;
}

/** A camera player who has not been seen for a moment gets the "can't see you" hint. */
export function isTrackingLost(slot: RiderSlot | undefined, t: number, hintSeconds: number): boolean {
  return !!slot && slot.kind === 'pose' && t - slot.gestures.lastSeen > hintSeconds;
}

export type KeyCommand =
  | 'debug'
  | 'readyAll'
  | 'skipLoading'
  | 'togglePause'
  | 'cancelLoading'
  | 'toRegistration'
  | 'endRace'
  | 'clearPlayers'
  | 'addKeyboardPlayer'
  | 'fullscreen';

export type KeyPress = Pick<KeyboardEvent, 'code' | 'ctrlKey' | 'altKey' | 'shiftKey' | 'metaKey' | 'repeat'>;

/** What a key does in a phase; null = nothing. `dialogOpen`: the sound dialog has the keys. */
export function keyCommand(e: KeyPress, phase: Phase, dialogOpen: boolean): KeyCommand | null {
  const dbg = CONFIG.keys.debugToggle;
  if (e.code === dbg.code && e.ctrlKey === dbg.ctrl && e.altKey === dbg.alt && e.shiftKey === dbg.shift) return 'debug';
  if (e.ctrlKey || e.altKey || e.metaKey || e.repeat) return null;
  // While choosing sounds the keys belong to the dialog, not to the game.
  if (dialogOpen) return null;
  switch (e.code) {
    case 'Space':
      if (phase === 'register') return 'readyAll';
      if (phase === 'loading') return 'skipLoading';
      return 'togglePause';
    // Esc is no game key: it only leaves fullscreen (handled by the browser).
    case 'KeyQ':
      // Cancel the loading, abort the race or leave the award ceremony: back to the start screen.
      if (phase === 'loading') return 'cancelLoading';
      if (phase === 'countdown' || phase === 'race' || phase === 'results') return 'toRegistration';
      return null;
    case 'KeyB':
      // Loading: cancel. Race: end now, rank by position, then the award ceremony.
      // Award ceremony: straight back to the start screen.
      if (phase === 'loading') return 'cancelLoading';
      if (phase === 'results') return 'toRegistration';
      return 'endRace';
    case 'Backspace':
      return phase === 'register' ? 'clearPlayers' : null;
    case 'KeyT':
      return phase === 'register' ? 'addKeyboardPlayer' : null;
    case 'KeyF':
      return 'fullscreen';
  }
  return null;
}

/** Input per player in race order; the keyboard is read by player number, so a player keeps their keys. */
export function readInputs(slots: readonly RiderSlot[], keyboard: KeyboardInput): PlayerInput[] {
  return slots.map((slot) => mergeInputs(slot.kind === 'pose' ? slot.gestures.read() : NEUTRAL_INPUT, keyboard.read(slot.number)));
}
