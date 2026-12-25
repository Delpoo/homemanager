import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// The Ficha draws again by itself a moment after it opens, when its animations end. Uso draws meanwhile with the
// readings of other symbols, and the Ficha of a door, whose alert asks for a reading they do not have, broke.
test('the Ficha of a door opened from Uso and left at once still opens', async ({ page }) => {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.clock.install();
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.open(o), { world: demoWorld('en') });
  const root = page.locator('homemanager-test').first();
  await root.locator('.u2 .usym-body[aria-label="Back door"]').press('Enter');
  await root.getByRole('button', { name: 'Edit symbol' }).click();
  const name = root.getByRole('textbox', { name: 'Device name' });
  await page.clock.runFor(50);
  await expect(name).toHaveValue('Back door');
  await page.evaluate(() => window.hm.api().go('uso'));
  // the longest of its animations is 1.3 s
  await page.clock.runFor(2000);
  await page.evaluate(() => window.hm.api().go('ficha'));
  await page.clock.runFor(50);
  await expect(root.getByText('This screen could not open.')).toHaveCount(0);
  await expect(name).toHaveValue('Back door');
  expect(errors).toEqual([]);
});
