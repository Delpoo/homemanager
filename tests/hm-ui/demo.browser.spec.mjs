import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// The HomeManager panel with the invented demo home (tests/fixtures/world-demo.json, two of each type): every screen
// draws in both themes and languages without an error, and the home the interface shows is the one it received
// (PLAN §4.1 «El mundo en CI», §6 «Etapa 2»).
const SCREENS = ['uso', 'ficha', 'controles', 'disenador', 'paneles', 'ajustes'];
const WORLD = demoWorld();

async function openDemo(page, opts = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.open(o), { ...opts, world: WORLD });
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  return errors;
}

for (const [lang, dark] of [
  ['en', false],
  ['en', true],
  ['es', false],
  ['es', true],
])
  test(`with the demo home every screen draws without an error (${lang}, ${dark ? 'dark' : 'light'})`, async ({
    page,
  }) => {
    const errors = await openDemo(page, { lang, dark });
    for (const id of SCREENS) {
      await page.evaluate(s => window.hm.api().tab(s), id);
      await page.waitForTimeout(150);
      expect(await page.evaluate(() => window.hm.api().screen())).toBe(id);
      expect(await page.evaluate(() => window.hm.root().querySelector('#root').children.length)).toBeGreaterThan(0);
    }
    expect(await page.evaluate(() => window.hm.caught)).toEqual([]);
    expect(errors).toEqual([]);
  });

test('the top bar names the home the interface received', async ({ page }) => {
  test.fixme(true, 'stage 2, line N1: the host passes env.world to the interface');
  await openDemo(page);
  await expect
    .poll(() => page.evaluate(() => window.hm.root().querySelector('#home-name').textContent))
    .toBe(WORLD.home.name);
});
