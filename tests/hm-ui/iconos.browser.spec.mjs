import { readFileSync } from 'node:fs';
import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// The home's icons in Uso (stage 2, round 2 of the audit). A space draws the icon the home keeps for it, not one
// guessed from its id: the demo home's Hall keeps a door, where the guess drew a house. A name the icon set lacks
// draws the set's fallback shape (docs/app-schema.md, rule 20), never an empty button; and every icon of the demo
// home draws something.
const ICONS_SRC = readFileSync(new URL('../../src/hm-ui/parts/01b-iconos.js', import.meta.url), 'utf8');
const icon = name => {
  const m = ICONS_SRC.match(new RegExp(`^\\s*${name}: '([^']+)'`, 'm'));
  if (!m) throw new Error('no icon ' + name);
  return m[1];
};

async function openUso(page, world) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.open(o), { world });
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  await page.evaluate(() => window.hm.api().tab('uso'));
  await expect(page.locator('homemanager-test .u2 .rb[aria-label]').first()).toBeVisible();
  return errors;
}

// what each space button and each symbol on the plan draws: [its name, its icon's path]
const drawn = page =>
  page.evaluate(() =>
    [...window.hm.root().querySelectorAll('.u2 .rb[aria-label], .u2 .usym-body[aria-label]')].map(e => [
      e.getAttribute('aria-label'),
      (e.querySelector('svg path') || { getAttribute: () => null }).getAttribute('d'),
    ]),
  );

test('a space draws the icon the home keeps for it, not one guessed from its id', async ({ page }, info) => {
  test.skip(!!info.project.use.isMobile, 'the space bar folds away on a phone');
  const world = demoWorld('en');
  expect(world.home.spaces.find(s => s.id === 'hall').icon).toBe('door');
  const errors = await openUso(page, world);
  const hall = (await drawn(page)).find(([n]) => n === 'Hall');
  expect(hall, 'the space bar has Hall').toBeTruthy();
  expect(hall[1]).toBe(icon('door'));
  expect(errors).toEqual([]);
});

test('an icon the set lacks draws the fallback shape, and every icon of the demo home draws', async ({
  page,
}, info) => {
  test.skip(!!info.project.use.isMobile, 'the space bar folds away on a phone');
  const plain = await openUso(page, demoWorld('en'));
  const all = await drawn(page);
  expect(all.length).toBeGreaterThan(5);
  expect(all.filter(([, d]) => !d)).toEqual([]);
  expect(plain).toEqual([]);

  const world = demoWorld('en');
  world.home.spaces.find(s => s.id === 'office').icon = 'desk';
  world.home.symbols.find(s => s.id === 'side_window').icon = 'window';
  const errors = await openUso(page, world);
  const odd = Object.fromEntries((await drawn(page)).filter(([n]) => n === 'Office' || n === 'Side window'));
  expect(odd).toEqual({ Office: icon('shape'), 'Side window': icon('shape') });
  expect(errors).toEqual([]);
});
