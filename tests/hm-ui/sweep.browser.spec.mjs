import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// Every screen, every panel and every «New…» or «Add…» with the empty home and with the demo home, each from a
// fresh start, with no error (stage 2, audit round 1: most of what it found fell over on a home unlike the
// mockup's). A kind picker that a button opens (a new alert's, the block catalogue) is tried tile by tile.
const WORLDS = { empty: null, demo: demoWorld() };
const SCREENS = ['uso', 'ficha', 'controles', 'disenador', 'paneles', 'ajustes'];
const PANELS = ['Now', 'Purifier', 'Fan', 'Light', 'AC', 'Cover', 'Plant'];
const NEW = /^(New|Add)\b/;

async function start(page, world, screen, door) {
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(w => window.hm.open(w ? { world: w } : {}), world);
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  await page.evaluate(s => window.hm.api().tab(s), screen);
  await page.waitForTimeout(150);
  if (!door) return;
  if (screen === 'paneles') {
    await page.locator('homemanager-test .pan19 .ppick .ep-cur').click();
    await page.locator('homemanager-test .pan19 .pptile', { hasText: door }).click();
  } else await page.locator('homemanager-test .nbrow', { hasText: door }).first().click();
  await page.waitForTimeout(150);
}

// the visible buttons a person would press to make something new, by their words, and the catalogue's tiles
const targets = page =>
  page.evaluate(re => {
    const seen = e => e.getClientRects().length > 0;
    const words = b => (b.textContent.trim() || b.getAttribute('aria-label') || b.getAttribute('title') || '').trim();
    const all = [...window.hm.root().querySelectorAll('#root button')].filter(seen);
    return all
      .map((b, i) => ({ i, w: words(b), tile: b.matches('.cat19 .gtile') }))
      .filter(t => t.tile || new RegExp(re).test(t.w));
  }, NEW.source);
const pressAt = (page, i) =>
  page.evaluate(i => {
    const all = [...window.hm.root().querySelectorAll('#root button')].filter(e => e.getClientRects().length > 0);
    all[i].scrollIntoView({ block: 'center' });
    all[i].click();
  }, i);
const tiles = page =>
  page.evaluate(
    () => [...window.hm.root().querySelectorAll('#root .gtiles .gtile')].filter(e => e.getClientRects().length).length,
  );
const pressTile = (page, j) =>
  page.evaluate(
    j =>
      [...window.hm.root().querySelectorAll('#root .gtiles .gtile')].filter(e => e.getClientRects().length)[j].click(),
    j,
  );

for (const [name, world] of Object.entries(WORLDS))
  for (const screen of SCREENS)
    test(`the ${name} home: ${screen}, its doors and each «New…» open with no error`, async ({ page }, info) => {
      test.skip(!!info.project.use.isMobile, 'the doors of a desktop; a phone has the same ones in sheets');
      test.setTimeout(240000);
      const errors = [];
      page.on('pageerror', e => errors.push(String(e.message || e)));
      page.on('console', m => m.type() === 'error' && errors.push(m.text()));
      const fell = [];
      const check = async step => {
        await page.waitForTimeout(200);
        const caught = await page.evaluate(() => window.hm.caught.splice(0));
        const all = [...errors.splice(0), ...caught];
        if (all.length) fell.push(`${step}: ${all.join(' | ')}`);
      };
      await start(page, world, screen, '');
      const doors =
        screen === 'paneles'
          ? PANELS
          : screen === 'ajustes'
            ? [
                '',
                ...(await page.locator('homemanager-test .nbrow').allTextContents()).map(t => t.trim().split('\n')[0]),
              ]
            : [''];
      for (const door of doors) {
        await start(page, world, screen, door);
        await check(`${screen} › ${door || 'its first view'}`);
        const list = await targets(page);
        // the catalogue on Now and on one type's panel; the other panels show the same one
        const tried = list.filter(t => !t.tile || ['', 'Now', 'AC'].includes(door));
        for (const t of tried) {
          await start(page, world, screen, door);
          await pressAt(page, t.i);
          const step = `${screen} › ${door || 'its first view'} › ${t.w}`;
          await check(step);
          const n = await tiles(page);
          for (let j = 0; j < n; j++) {
            if (j) {
              await start(page, world, screen, door);
              await pressAt(page, t.i);
            }
            await pressTile(page, j);
            await check(`${step} › kind ${j + 1}`);
          }
        }
      }
      expect(fell).toEqual([]);
    });
