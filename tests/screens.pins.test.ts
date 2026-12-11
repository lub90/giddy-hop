/**
 * Characterization tests: pin the HTML of the sign-in screens (slot cards,
 * registration overlay, loading screen) with a hand-made fake root element
 * (no DOM library). Assertions work on the produced HTML strings.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import { Screens, slotStatus } from '../src/ui/screens';
import { parseCourse, type CourseInfo } from '../src/game/courseFormat';
import { horseIconSvg, type HorseCoat } from '../src/ui/horseIcon';
import { setLanguage, t } from '../src/i18n';
import type { PlayerSlot, PlayerTracker } from '../src/pose/playerTracker';
import type { DetectedPose } from '../src/pose/poseTypes';

/** Element stub: records innerHTML writes and appended children. */
function stubEl() {
  let html = '';
  const el = {
    dataset: {} as Record<string, string>,
    style: {} as Record<string, string>,
    textContent: '',
    value: '',
    writes: 0,
    children: [] as unknown[],
    appendChild(c: unknown) {
      el.children.push(c);
      return c;
    },
    get innerHTML() {
      return html;
    },
    set innerHTML(v: string) {
      el.writes++;
      html = v;
    },
  };
  return el;
}

/**
 * Overlay root: after every innerHTML write, querySelector finds a fresh stub
 * for each selector whose class / attribute occurs in the HTML.
 */
function fakeRoot() {
  let html = '';
  let found = new Map<string, ReturnType<typeof stubEl>>();
  const markers: Record<string, string> = {
    '.slots': 'class="slots"',
    '.camera-slot': 'class="camera-slot"',
    '.course-info': 'class="course-info"',
    'select[data-action="course"]': 'data-action="course"',
    '.loading-fill': 'class="loading-fill"',
    '.countdown': 'class="countdown',
  };
  const root = {
    className: '',
    classList: { toggle: vi.fn() },
    replaceChildren: vi.fn(() => {
      html = '';
      found = new Map();
    }),
    get innerHTML() {
      return html;
    },
    set innerHTML(v: string) {
      html = v;
      found = new Map();
      for (const [sel, marker] of Object.entries(markers)) if (v.includes(marker)) found.set(sel, stubEl());
    },
    querySelector(sel: string) {
      if (!(sel in markers)) throw new Error(`unexpected selector ${sel}`);
      return found.get(sel) ?? null;
    },
    get: (sel: string) => found.get(sel),
  };
  return root;
}

function setup() {
  const root = fakeRoot();
  const screens = new Screens(root as unknown as HTMLElement);
  return { root, screens };
}

const COURSE: CourseInfo = parseCourse('pony-loop', readFileSync(new URL('../courses/pony-loop.yaml', import.meta.url), 'utf8'));
const OPTIONS = { cones: true, carrots: false };
const NAMES = ['Blitz', 'Sternchen', '<i>Donner</i>', 'Wolke'];
const COLORS = ['#e63946', '#2a9df4', '#2ec27e', '#f4a259'];
const COATS: HorseCoat[] = ['#8b5a2b', '#f0e0c0', '#333333', '#c08040'].map((coat) => ({ coat, mane: '#111111' }));

const somePose = { trackId: 1, keypoints: {}, center: { x: 0.5, y: 0.5 } } as DetectedPose;
const slot = (s: { number?: number; kind?: 'pose' | 'keyboard'; pose?: DetectedPose | null; ready?: boolean }) =>
  ({ number: 0, kind: 'pose', pose: somePose, ready: false, ...s }) as unknown as PlayerSlot;
const tracker = (slots: PlayerSlot[]) => ({ slots }) as unknown as PlayerTracker;

describe('slotStatus', () => {
  it('free when there is no slot', () => {
    expect(slotStatus(undefined)).toEqual({ text: 'frei', state: 'free' });
  });

  it('pose slot with a pose → registered text', () => {
    expect(slotStatus(slot({}))).toEqual({ text: t('slot.registered'), state: 'registered' });
    expect(slotStatus(slot({})).text).toBe('✋ Nochmal Arm heben = bereit');
  });

  it('pose slot without a pose → "where are you?" (missing)', () => {
    expect(slotStatus(slot({ pose: null }))).toEqual({ text: '👀 wo bist du?', state: 'missing' });
  });

  it('ready wins over missing (and over keyboard)', () => {
    expect(slotStatus(slot({ pose: null, ready: true }))).toEqual({ text: '✅ bereit!', state: 'ready' });
    expect(slotStatus(slot({ kind: 'keyboard', pose: null, ready: true })).state).toBe('ready');
  });

  it('keyboard slot without a pose is registered, never missing', () => {
    expect(slotStatus(slot({ kind: 'keyboard', pose: null }))).toEqual({ text: '⌨️ Tastatur', state: 'registered' });
  });

  it('texts follow the language', () => {
    setLanguage('en');
    expect(slotStatus(undefined).text).toBe('free');
  });
});

/** Splits the slot HTML into one string per card. */
const cardsOf = (html: string) => html.split('<div class="slot ').slice(1);

describe('Screens.updateSlots', () => {
  it('does nothing before a screen with slots is shown', () => {
    const { screens, root } = setup();
    expect(() => screens.updateSlots(tracker([]), 4, NAMES, COLORS, COATS)).not.toThrow();
    expect(root.innerHTML).toBe('');
  });

  it('one card per player number; slots [1,2] leave card 0 (and 3) free', () => {
    const { screens, root } = setup();
    screens.registration(null, [COURSE], COURSE, OPTIONS);
    screens.updateSlots(tracker([slot({ number: 1 }), slot({ number: 2, pose: null })]), 4, NAMES, COLORS, COATS);
    const cards = cardsOf(root.get('.slots')!.innerHTML);
    expect(cards).toHaveLength(4);
    expect(cards.map((c) => c.slice(0, c.indexOf('"')))).toEqual(['free', 'registered', 'missing', 'free']);
    expect(cards[0]).toContain('<div class="slot-state">frei</div>');
  });

  it('card markup: --player colour, number, horse icon, escaped name, state text', () => {
    const { screens, root } = setup();
    screens.loading();
    screens.updateSlots(tracker([slot({ number: 2, ready: true })]), 4, NAMES, COLORS, COATS);
    const card = cardsOf(root.get('.slots')!.innerHTML)[2];
    expect(card).toContain(`ready" style="--player:${COLORS[2]}">`);
    expect(card).toContain(`<div class="slot-name">3. ${horseIconSvg(COATS[2])} &#60;i&#62;Donner&#60;/i&#62;</div>`);
    expect(card).toContain('<div class="slot-state">✅ bereit!</div>');
    expect(card).not.toContain('<i>');
  });

  it('caches the HTML in data-html and does not rewrite unchanged cards', () => {
    const { screens, root } = setup();
    screens.registration(null, [COURSE], COURSE, OPTIONS);
    const el = root.get('.slots')!;
    screens.updateSlots(tracker([]), 4, NAMES, COLORS, COATS);
    screens.updateSlots(tracker([]), 4, NAMES, COLORS, COATS);
    expect(el.writes).toBe(1);
    expect(el.dataset.html).toBe(el.innerHTML);
    screens.updateSlots(tracker([slot({ number: 0 })]), 4, NAMES, COLORS, COATS);
    expect(el.writes).toBe(2);
  });

  it('maxPlayers decides the number of cards', () => {
    const { screens, root } = setup();
    screens.registration(null, [COURSE], COURSE, OPTIONS);
    screens.updateSlots(tracker([]), 2, NAMES, COLORS, COATS);
    expect(cardsOf(root.get('.slots')!.innerHTML)).toHaveLength(2);
  });

  it('after switching to a screen without slots (countdown) updates are ignored', () => {
    const { screens, root } = setup();
    screens.registration(null, [COURSE], COURSE, OPTIONS);
    screens.countdown();
    screens.updateSlots(tracker([]), 4, NAMES, COLORS, COATS);
    expect(root.innerHTML).not.toContain('slot-name');
  });
});

describe('Screens.registration', () => {
  it('shows the registration screen with the camera slot, the three gesture hints and an empty slots box', () => {
    const { screens, root } = setup();
    screens.registration(null, [COURSE], COURSE, OPTIONS);
    expect(screens.showing).toBe('register');
    expect(root.className).toBe('overlay register-screen');
    const html = root.innerHTML;
    expect(html).toContain('<div class="camera-slot"></div>');
    expect(html).not.toContain('hint err');
    expect(html).toMatch(
      /<ul class="gestures">\s*<li>✋ <b>Einen Arm hochhalten<\/b> = mitmachen<\/li>\s*<li>✋ <b>nochmal<\/b> = bereit<\/li>\s*<li>🙌 <b>beide Arme<\/b> = zurück<\/li>\s*<\/ul>/,
    );
    expect(html).toContain('<div class="slots"></div>');
    expect(html).toContain(`<p class="hint">${t('register.position')}</p>`);
    expect(html).toContain(`<p class="hint small safety">${t('register.safety')}</p>`);
    // Order inside the players column: camera, gestures, slots, "when ready".
    const order = ['camera-slot', 'class="gestures"', 'class="slots"', t('register.whenReady')].map((s) => html.indexOf(s));
    expect(order).toEqual([...order].sort((a, b) => a - b));
  });

  it('camera problem: escaped .hint.err instead of the camera slot; mountCamera then does nothing', () => {
    const { screens, root } = setup();
    screens.registration('Kamera <blockiert> & "aus"', [COURSE], COURSE, OPTIONS);
    const html = root.innerHTML;
    expect(html).toContain('<p class="hint err">Kamera &#60;blockiert&#62; &#38; &#34;aus&#34;</p>');
    expect(html).not.toContain('camera-slot');
    expect(() => screens.mountCamera({} as HTMLCanvasElement)).not.toThrow();
  });

  it('mountCamera appends the canvas to the camera slot', () => {
    const { screens, root } = setup();
    screens.registration(null, [COURSE], COURSE, OPTIONS);
    const canvas = { tag: 'canvas' } as unknown as HTMLCanvasElement;
    screens.mountCamera(canvas);
    expect(root.get('.camera-slot')!.children).toEqual([canvas]);
  });

  it('no camera picker with zero or one camera', () => {
    for (const cams of [[], [{ id: 'a', label: 'Cam A' }]]) {
      const { screens, root } = setup();
      screens.registration(null, [COURSE], COURSE, OPTIONS, cams, 'a');
      expect(root.innerHTML).not.toContain('data-action="camera"');
    }
  });

  it('camera picker with more than one camera, the selected one marked, labels escaped', () => {
    const { screens, root } = setup();
    const cams = [{ id: 'a', label: 'Cam A' }, { id: 'b"x', label: 'Cam <B>' }];
    screens.registration(null, [COURSE], COURSE, OPTIONS, cams, 'b"x');
    expect(root.innerHTML).toContain(
      `<label class="field"><span>${t('register.camera')}</span><select data-action="camera">` +
        '<option value="a">Cam A</option><option value="b&#34;x" selected>Cam &#60;B&#62;</option></select></label>',
    );
  });

  it('camera picker without a selected camera marks none', () => {
    const { screens, root } = setup();
    screens.registration(null, [COURSE], COURSE, OPTIONS, [{ id: 'a', label: 'A' }, { id: 'b', label: 'B' }]);
    expect(root.innerHTML).toContain('<select data-action="camera"><option value="a">A</option><option value="b">B</option></select>');
  });

  it('course info is filled in and the course select gets the selected value', () => {
    const { screens, root } = setup();
    screens.registration(null, [COURSE], COURSE, OPTIONS);
    expect(root.get('.course-info')!.textContent).toContain('2 Sprünge');
    expect(root.get('select[data-action="course"]')!.value).toBe('pony-loop');
    expect(root.innerHTML).toContain('<input type="checkbox" data-action="cones" checked tabindex="-1">');
    expect(root.innerHTML).toContain('<input type="checkbox" data-action="carrots" tabindex="-1">');
  });

  it('language select lists both languages with the current one selected', () => {
    const { screens, root } = setup();
    screens.registration(null, [COURSE], COURSE, OPTIONS);
    expect(root.innerHTML).toContain(
      '<select data-action="language"><option value="de" selected>Deutsch</option><option value="en">English</option></select>',
    );
  });
});

describe('Screens.loading', () => {
  it('shows title, bar, the slot cards and the cancel hint; slot cards update there', () => {
    const { screens, root } = setup();
    screens.loading();
    expect(screens.showing).toBe('loading');
    expect(root.className).toBe('overlay');
    const html = root.innerHTML;
    expect(html).toContain('<h1>Laden …</h1>');
    expect(html).toContain('<div class="loading-bar"><div class="loading-fill"></div></div>');
    expect(html).toContain('<div class="slots"></div>');
    expect(html).toContain(`<p class="hint">${t('loading.cancel')}</p>`);
    expect(html).not.toContain('camera-slot');
    screens.updateSlots(tracker([slot({ number: 0, ready: true })]), 4, NAMES, COLORS, COATS);
    expect(cardsOf(root.get('.slots')!.innerHTML)).toHaveLength(4);
    screens.updateProgress(0.5);
    expect(root.get('.loading-fill')!.style.width).toBe('50.0%');
  });
});
