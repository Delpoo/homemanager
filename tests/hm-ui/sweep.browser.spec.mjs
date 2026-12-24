import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// Every screen, every panel and every «New…» or «Add…» with the empty home and with the demo home, with no error
// (stage 2, audit round 1: most of what it found fell over on a home unlike the mockup's). Each panel and section
// starts from a fresh page; each button in it is pressed once (the first of the same words), and the interface's
// own Back closes what it opened before the next one. A kind picker a button opens (a new alert's) is tried tile by
// tile, and the block catalogue on Now and on one type's panel.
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
  if (door) {
    const sel = screen === 'paneles' ? '.pan19 .ppick .ep-cur' : '.nbrow';
    await page.evaluate(
      ([sel, door, panels]) => {
        const r = window.hm.root();
        if (panels) r.querySelector('#root ' + sel).click();
        const pick = panels ? '#root .pan19 .pptile' : '#root ' + sel;
        [...r.querySelectorAll(pick)].find(e => e.textContent.includes(door)).click();
      },
      [sel, door, screen === 'paneles'],
    );
  }
  await page.waitForTimeout(100);
  return page.evaluate(() => window.hm.api().navDepth());
}

// the visible buttons a person would press to make something new, by their words (the first of each), and the
// catalogue's tiles; a button's words are its text, else its name
const targets = (page, catalogue) =>
  page.evaluate(
    ([re, catalogue]) => {
      const name = b => (b.textContent.trim() || b.getAttribute('aria-label') || b.getAttribute('title') || '').trim();
      const seen = new Set();
      return [...window.hm.root().querySelectorAll('#root button')]
        .filter(b => b.getClientRects().length)
        .map(b => ({ w: name(b), tile: b.matches('.cat19 .gtile') }))
        .filter(t => (t.tile ? catalogue : new RegExp(re).test(t.w)) && !seen.has(t.w) && seen.add(t.w));
    },
    [NEW.source, catalogue],
  );
const press = (page, w) =>
  page.evaluate(w => {
    const name = b => (b.textContent.trim() || b.getAttribute('aria-label') || b.getAttribute('title') || '').trim();
    const b = [...window.hm.root().querySelectorAll('#root button')].find(
      e => e.getClientRects().length && name(e) === w,
    );
    if (!b) return false;
    b.scrollIntoView({ block: 'center' });
    b.click();
    return true;
  }, w);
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
      test.skip(
        info.project.name !== 'desktop',
        'once, on a desktop: a phone and the published panel have the same doors',
      );
      test.setTimeout(180000);
      const errors = [];
      page.on('pageerror', e => errors.push(String(e.message || e)));
      page.on('console', m => m.type() === 'error' && errors.push(m.text()));
      const fell = [];
      const check = async step => {
        await page.waitForTimeout(120);
        const caught = await page.evaluate(() => window.hm.caught.splice(0));
        const all = [...errors.splice(0), ...caught];
        if (all.length) fell.push(`${step}: ${all.join(' | ')}`);
      };
      // back to the door's view with the interface's Back, else from a fresh page
      const back = async (base, door) => {
        for (let k = 0; k < 4 && (await page.evaluate(() => window.hm.api().navDepth())) > base; k++) {
          await page.goBack();
          await page.waitForTimeout(150);
        }
        if ((await page.evaluate(() => window.hm.api().navDepth())) !== base) return start(page, world, screen, door);
        return base;
      };
      await start(page, world, screen, '');
      const doors =
        screen === 'paneles'
          ? PANELS
          : screen === 'ajustes'
            ? ['', ...(await page.locator('homemanager-test .nbrow').allTextContents()).map(t => t.trim())]
            : [''];
      for (const door of doors) {
        let base = await start(page, world, screen, door);
        const where = `${screen} › ${door || 'its first view'}`;
        await check(where);
        for (const t of await targets(page, ['Now', 'AC'].includes(door))) {
          if (!(await press(page, t.w))) {
            base = await start(page, world, screen, door);
            if (!(await press(page, t.w))) continue;
          }
          await check(`${where} › ${t.w}`);
          const n = await tiles(page);
          for (let j = 0; j < n; j++) {
            if (j) {
              base = await back(base, door);
              if (!(await press(page, t.w))) break;
            }
            await pressTile(page, j);
            await check(`${where} › ${t.w} › kind ${j + 1}`);
          }
          base = await back(base, door);
        }
      }
      expect(fell).toEqual([]);
    });
