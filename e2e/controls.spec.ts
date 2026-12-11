import { expect, test, type Page } from '@playwright/test';

/**
 * Characterization tests for the sign-in UI and pose model loading, before
 * they move into a reusable library. Runs under both configs (root and
 * sub-path build), so URLs are checked relative to the base URL.
 */

async function expectStartScreen(page: Page, subtitle: string): Promise<void> {
  await expect(page.locator('#overlay .course-picker')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#overlay .subtitle')).toContainText(subtitle);
}

/** Cheap fingerprint of the camera canvas pixels (sampled grid). */
const canvasFingerprint = (page: Page) =>
  page.locator('.camera-slot canvas').evaluate((el) => {
    const c = el as HTMLCanvasElement;
    if (!c.width || !c.height) return '';
    const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
    let sum = 0;
    let lit = 0;
    for (let i = 0; i < data.length; i += 4 * 97) {
      const v = data[i] + data[i + 1] + data[i + 2];
      sum = (sum * 31 + v) % 1_000_000_007;
      if (v > 30) lit++;
    }
    return `${lit}:${sum}`;
  });

/** The camera canvas sits in the registration screen, has a size and shows a changing (fake webcam) picture. */
async function expectCameraDrawing(page: Page): Promise<void> {
  const canvas = page.locator('.camera-slot canvas');
  await expect(canvas).toHaveCount(1);
  await expect(canvas).toBeVisible();
  await expect(canvas).toHaveClass('camera-view');
  await expect.poll(() => canvas.evaluate((c) => (c as HTMLCanvasElement).width)).toBeGreaterThan(0);
  // Not black: the video picture is drawn.
  await expect.poll(async () => Number((await canvasFingerprint(page)).split(':')[0]), { timeout: 10_000 }).toBeGreaterThan(0);
  // And it keeps drawing: the fake webcam picture moves.
  const first = await canvasFingerprint(page);
  await expect.poll(() => canvasFingerprint(page), { timeout: 10_000 }).not.toBe(first);
  // The surrounding box takes the camera's aspect ratio.
  const aspect = await page.locator('.camera-slot').evaluate((el) => (el as HTMLElement).style.getPropertyValue('--camera-aspect'));
  expect(aspect).toMatch(/^\d+\.\d{4}$/);
}

test('pose model: model.json and the three weight files load same-origin from the base path', async ({ page, baseURL }) => {
  const base = new URL('./', baseURL!).href;
  const model: { url: string; status: number }[] = [];
  page.on('response', (r) => {
    const name = new URL(r.url()).pathname.split('/').pop() ?? '';
    if (/^model[^/]*\.json$/.test(name) || /^group1-shard[123]of3[^/]*\.bin$/.test(name)) model.push({ url: r.url(), status: r.status() });
  });
  await page.goto('./');
  await expectStartScreen(page, 'Auf die Pferde');
  await expect(page.locator('#overlay .hint.err')).toHaveCount(0);
  await expect(page.locator('.camera-slot canvas')).toBeVisible();

  await expect.poll(() => model.length, { timeout: 30_000 }).toBeGreaterThanOrEqual(4);
  const kinds = (pattern: RegExp) => model.filter((m) => pattern.test(new URL(m.url).pathname));
  expect(kinds(/model[^/]*\.json$/).length).toBeGreaterThanOrEqual(1);
  for (const n of [1, 2, 3]) expect(kinds(new RegExp(`group1-shard${n}of3[^/]*\\.bin$`)).length).toBeGreaterThanOrEqual(1);
  for (const m of model) {
    expect(m.url.startsWith(base), `${m.url} is under ${base}`).toBe(true);
    expect(m.status, m.url).toBe(200);
  }
});

test('camera preview is remounted and drawing after a language switch', async ({ page }) => {
  await page.goto('./');
  await expectStartScreen(page, 'Auf die Pferde');
  await expectCameraDrawing(page);

  await page.locator('select[data-action="language"]').selectOption('en');
  await expectStartScreen(page, 'On your horses');
  await expect(page.locator('#overlay .hint.err')).toHaveCount(0);
  await expectCameraDrawing(page);

  await page.locator('select[data-action="language"]').selectOption('de');
  await expectStartScreen(page, 'Auf die Pferde');
  await expectCameraDrawing(page);
});

test('camera preview is remounted and drawing after leaving a race with Q', async ({ page }) => {
  await page.goto('./');
  await expectStartScreen(page, 'Auf die Pferde');
  await expectCameraDrawing(page);

  await page.keyboard.press('t');
  await expect(page.locator('.slot.registered')).toHaveCount(1);
  await page.keyboard.press('Space');
  await expect(page.locator('#overlay h1')).toContainText('Laden');
  // The loading screen shows the player cards but no camera picture.
  await expect(page.locator('.slot')).toHaveCount(4);
  await expect(page.locator('.camera-slot')).toHaveCount(0);
  await page.keyboard.press('Space');
  await expect(page.locator('#overlay')).toHaveClass(/hidden/, { timeout: 14_000 });

  await page.keyboard.press('q');
  await expectStartScreen(page, 'Auf die Pferde');
  await expectCameraDrawing(page);
});
