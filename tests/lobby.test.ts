import { Lobby, type LobbyCommand } from 'body-controls/menu';
import type { PlayerTracker, TrackerMode } from 'body-controls/players';
import { makeFrame, makePose, simulate, type PersonSpec } from 'body-controls/testing';
import { describe, expect, it } from 'vitest';
import { CONFIG } from '../src/config';
import { allowReady } from '../src/game/controlRules';
import { slotStatus } from '../src/ui/screens';
import { newTracker } from './helpers/tracker';

// The lobby itself (register, ready, leave, loading) is tested in body-controls.
// Here: the game's own parts – its card texts and its ready lock after a race.

/** Scripted lobby scenario: each step is a scene held for some seconds. */
class Scenario {
  readonly tracker = newTracker();
  readonly lobby = new Lobby(this.tracker);
  phase: 'register' | 'loading' = 'register';
  commands: LobbyCommand[] = [];
  private t = 0;

  hold(seconds: number, scene: PersonSpec[]): this {
    const mode: TrackerMode = this.phase;
    this.t = simulate(seconds, (time) => {
      const events = this.tracker.update(makeFrame(time, scene.map(makePose)), mode);
      const cmd = this.lobby.handle(events, this.phase);
      if (cmd) {
        this.commands.push(cmd);
        // Mimic the game flow.
        this.phase = cmd === 'startLoading' ? 'loading' : 'register';
      }
    }, this.t);
    return this;
  }

  /** Raise (arm) for a full gesture, then lower again. */
  gesture(arm: 'left' | 'both', people: PersonSpec[], who: number): this {
    const raised = people.map((p, i) => (i === who ? { ...p, arm } : p));
    return this.hold(1.0, raised).hold(0.3, people);
  }
}

const A: PersonSpec = { x: 300, trackId: 1 };
const B: PersonSpec = { x: 900, trackId: 2 };

function registeredAB(): Scenario {
  return new Scenario().gesture('left', [A, B], 0).gesture('left', [A, B], 1);
}

describe('Lobby cards', () => {
  it('show free, registered, ready and missing players', () => {
    const tr: PlayerTracker = newTracker();
    expect(slotStatus(undefined).state).toBe('free');
    const slot = tr.addKeyboardPlayer()!;
    expect(slotStatus(slot).state).toBe('registered');
    slot.ready = true;
    expect(slotStatus(slot)).toEqual({ text: '✅ bereit!', state: 'ready' });
  });
});

describe('Lobby – back on the start screen after a race (e.g. Q)', () => {
  /** Two ready players, loading, a short race with the arms down, then back to registration. */
  function backFromRace(armsDuringRace: 'none' | 'left') {
    const s = registeredAB().gesture('left', [A, B], 0).gesture('left', [A, B], 1);
    expect(s.phase).toBe('loading');
    s.hold(1, [A, B]);
    // The race: gestures are not evaluated. The children raise an arm just when Q is pressed.
    const raised = [A, B].map((p) => ({ ...p, arm: armsDuringRace }));
    let t = 30;
    t = simulate(2, (time) => s.tracker.update(makeFrame(time, raised.map(makePose)), 'play'), t);
    // Q: like the app on entering the registration.
    s.lobby.resetReady();
    s.tracker.blockGestures();
    s.phase = 'register';
    s.commands = [];
    return { s, raised, t };
  }

  /** Feeds the registration with the lobby lock as in the app (ready only after readyLockSeconds). */
  function register(s: Scenario, people: PersonSpec[], from: number, seconds: number, enteredAt = from) {
    return simulate(seconds, (time) => {
      const events = s.tracker.update(makeFrame(time, people.map(makePose)), 'register');
      const cmd = s.lobby.handle(events, 'register', allowReady('register', time - enteredAt, CONFIG.tracking.readyLockSeconds));
      if (cmd) s.commands.push(cmd);
    }, from);
  }

  it('arms still up from the race do not make anyone ready, so loading does not start again', () => {
    const { s, raised, t } = backFromRace('left');
    register(s, raised, t, 4);
    expect(s.tracker.slots.every((p) => !p.ready)).toBe(true);
    expect(s.commands).toEqual([]);
  });

  it('nobody can get ready in the first seconds, even after lowering and raising the arm', () => {
    const { s, t } = backFromRace('none');
    const up = [A, B].map((p) => ({ ...p, arm: 'left' as const }));
    const t2 = register(s, [A, B], t, 0.2);
    register(s, up, t2, 1.2, t);
    expect(s.tracker.slots.every((p) => !p.ready)).toBe(true);
  });

  it('after the lock, lowering and raising the arm makes the player ready as usual', () => {
    const { s, t } = backFromRace('left');
    const up = [A, B].map((p) => ({ ...p, arm: 'left' as const }));
    let time = register(s, up, t, 2.5);
    time = register(s, [A, B], time, 0.4, t);
    register(s, [{ ...A, arm: 'left' }, B], time, 1.2, t);
    expect(s.tracker.slots.map((p) => p.ready)).toEqual([true, false]);
  });
});
