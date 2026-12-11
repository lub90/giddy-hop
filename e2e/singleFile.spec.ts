import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { expect, test } from '@playwright/test';

/**
 * Smoke test of the single-file build (dist-single/index.html, opened via
 * file:// like a double-click). Building it is too slow for every e2e run, so
 * the test only runs when the file exists: build it first with
 * `npm run build:single`.
 */
const SINGLE = resolve(process.cwd(), 'dist-single', 'index.html');

test('single-file build starts via file:// with the camera and the inlined pose model', async ({ page }) => {
  test.skip(!existsSync(SINGLE), `dist-single/index.html missing – run "npm run build:single" to include this test`);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  const external: string[] = [];
  page.on('request', (r) => {
    const url = r.url();
    if (!url.startsWith('file:') && !url.startsWith('data:') && !url.startsWith('blob:')) external.push(url);
  });

  await page.goto(pathToFileURL(SINGLE).href);
  await expect(page.locator('#overlay .course-picker')).toBeVisible({ timeout: 60_000 });
  await expect(page.locator('#overlay .subtitle')).toContainText('Auf die Pferde');
  await expect(page.locator('#overlay .hint.err')).toHaveCount(0);
  await expect(page.locator('.camera-slot canvas')).toBeVisible();
  await expect
    .poll(() => page.locator('.camera-slot canvas').evaluate((c) => (c as HTMLCanvasElement).width))
    .toBeGreaterThan(0);
  await page.waitForTimeout(2_000);
  expect(external).toEqual([]);
  expect(errors).toEqual([]);
});
