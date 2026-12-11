import { bodyControlsTexts } from 'body-controls/texts';
import { describe, expect, it } from 'vitest';
import { LANGUAGES, setLanguage, t } from '../src/i18n';

/** All leaf keys of a nested text object with their strings, e.g. ["slot.free", "free"]. */
function entries(obj: object, prefix = ''): [string, string][] {
  return Object.entries(obj).flatMap(([k, v]) =>
    typeof v === 'string' ? [[`${prefix}${k}`, v] as [string, string]] : entries(v as object, `${prefix}${k}.`),
  );
}

// The body-controls parts show their texts through the game's own i18n (de.json / en.json).
// The package ships the same strings; this keeps the two from drifting apart.
describe('body-controls texts', () => {
  it('cover every language of the game', () => {
    expect(Object.keys(bodyControlsTexts).sort()).toEqual([...LANGUAGES].sort());
  });

  for (const lang of Object.keys(bodyControlsTexts) as (keyof typeof bodyControlsTexts)[]) {
    it(`the game's ${lang} texts equal the package's for every key`, () => {
      setLanguage(lang);
      const list = entries(bodyControlsTexts[lang]);
      expect(list.length).toBeGreaterThan(0);
      for (const [key, text] of list) expect(t(key), key).toBe(text);
    });
  }
});
