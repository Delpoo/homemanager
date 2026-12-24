import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// The interface over a home joined with its saving (docs/hm-ui-model.md «The pieces together»), through the adapter's
// fake connection to a stand-in server (tests/browser/fixtures/hm-ui-server.js). What was saved is read from that
// server's document, never from the screen alone. The real panel passes no saving yet, so it is not what this shows.
const world = demoWorld();
const LAMP = 'desk-lamp';

async function openPage(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  return errors;
}
async function open(page, options = {}) {
  const errors = await openPage(page);
  await page.evaluate(o => window.hm.openSaved(o), { world, ...options });
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  return { root: page.locator('homemanager-test').first(), errors };
}
/** The home as the server has it. */
const server = page => page.evaluate(() => window.hm.server.home);

test('the interface shows the home of the server, joined with its saving', async ({ page }) => {
  const { root, errors } = await open(page);
  const { document, revision } = await server(page);
  expect(revision).toBe(1);
  await expect(root.locator('#home-name')).toHaveText(document.name);
  await expect(root.locator('.usym:visible')).toHaveCount(document.symbols.length);
  // it is the joined model: another device's save reaches the screen, with nothing pending here
  await page.evaluate(() => window.hm.server.edit(d => (d.name = 'Renamed elsewhere')));
  await expect(root.locator('#home-name')).toHaveText('Renamed elsewhere');
  expect(await page.evaluate(() => window.hm.devices[0].saves())).toBe(0);
  expect(errors).toEqual([]);
});
