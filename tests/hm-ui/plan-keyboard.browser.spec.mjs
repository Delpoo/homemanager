import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// Uso's symbols by keyboard (stage 3): Enter or Space on a focused symbol does what a tap does, its screen in the side
// panel. They only listened to the pointer. A tap and a long press still do one thing each: the click that follows
// them is not a second tap.
async function openUso(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.open(o), { world: demoWorld() });
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  await page.evaluate(() => window.hm.api().tab('uso'));
  // Paneles draws a panel like Uso's: only Uso has the plan
  const root = page.locator('homemanager-test .u2', { has: page.locator('.uplan') });
  return { root, errors, sym: name => root.locator(`.usym-body[aria-label="${name}"]`) };
}

// What Uso shows of the chosen symbol: the one picked on the plan, the panel's title and its open tab
async function shown(root) {
  const picked = root.locator('.usym.picked .usym-body');
  return {
    picked: (await picked.count()) ? await picked.getAttribute('aria-label') : '',
    panel: await root.locator('.panel').innerText(),
  };
}

for (const key of ['Enter', 'Space'])
  test(`${key} on a focused symbol does what a tap does`, async ({ page }) => {
    const { root, errors, sym } = await openUso(page);
    for (const name of ['Lounge AC', 'Back door', 'Reading lamp']) {
      await sym(name).dispatchEvent('pointerdown');
      await sym(name).dispatchEvent('pointerup');
      await expect.poll(async () => (await shown(root)).picked).toBe(name);
      const tapped = await shown(root);

      await page.evaluate(() => window.hm.api().tab('ajustes'));
      await page.evaluate(() => window.hm.api().tab('uso'));
      await sym('Main meter').dispatchEvent('pointerdown');
      await sym('Main meter').dispatchEvent('pointerup');
      await expect.poll(async () => (await shown(root)).picked).toBe('Main meter');

      await sym(name).focus();
      await page.keyboard.press(key);
      await expect.poll(() => shown(root)).toEqual(tapped);
    }
    expect(errors).toEqual([]);
  });

test('a long press still opens the control, and the click after it does not change it', async ({ page }) => {
  const { root, errors, sym } = await openUso(page);
  // the demo's air conditioner has a learned control: its long press opens the Control tab
  const box = await sym('Lounge AC').boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await expect(root.locator('.panel [role="tab"][aria-selected="true"]')).toHaveText('Control');
  await page.mouse.up();
  await expect(root.locator('.panel [role="tab"][aria-selected="true"]')).toHaveText('Control');
  expect(errors).toEqual([]);
});
