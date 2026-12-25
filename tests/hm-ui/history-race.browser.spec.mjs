import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// The page's history while the panel is going back in it (host.ts, syncNav). What closes takes its entry with it, and
// the browser goes back later: what opened before that added its entry first, the pending step then went back past it,
// and the next close left HomeManager. Each test does its next tap at the moment the panel asks to go back, over the
// browser's own history.
async function open(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.open(o), { world: demoWorld('en') });
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  await page.evaluate(() => {
    // the list of homes opens and closes with a tap on its button
    window.tap = () => window.hm.root().querySelector('#top-home').click();
    window.asked = 0;
    const go = history.go.bind(history);
    history.go = n => {
      window.asked++;
      go(n);
      const next = window.meanwhile;
      window.meanwhile = null;
      next?.();
    };
  });
  return errors;
}

// Where the page is, or null once it has left HomeManager
const at = page =>
  page.evaluate(() =>
    window.hm
      ? {
          open: !!window.hm.root().querySelector('.hpop19'),
          steps: window.hm.api().navDepth(),
          entry: history.state?.hmDepth ?? 0,
        }
      : null,
  );
const OPEN = { open: true, steps: 1, entry: 1 };
const CLOSED = { open: false, steps: 0, entry: 0 };

test('what opens while the page is still going back keeps its own step', async ({ page }) => {
  const errors = await open(page);
  const url = page.url();
  for (let k = 0; k < 3; k++) {
    await page.evaluate(() => window.tap());
    await expect.poll(() => at(page)).toEqual(OPEN);
    await page.evaluate(() => {
      window.asked = 0;
      window.meanwhile = window.tap;
      window.tap();
    });
    await expect.poll(() => page.evaluate(() => window.asked)).toBe(1);
    await expect.poll(() => at(page)).toEqual(OPEN);
    // it closes with Back of the browser once, and with its own button the next time: neither leaves the page
    if (k % 2) await page.goBack();
    else await page.evaluate(() => window.tap());
    await expect.poll(() => at(page)).toEqual(CLOSED);
    expect(page.url()).toBe(url);
  }
  expect(errors).toEqual([]);
});

test('what opens while the page undoes a Forward keeps its own step', async ({ page }) => {
  const errors = await open(page);
  const url = page.url();
  for (let k = 0; k < 3; k++) {
    await page.evaluate(() => window.tap());
    await expect.poll(() => at(page)).toEqual(OPEN);
    await page.goBack();
    await expect.poll(() => at(page)).toEqual(CLOSED);
    // the interface cannot go forward, so the page goes back again
    await page.evaluate(() => {
      window.asked = 0;
      window.meanwhile = window.tap;
    });
    await page.goForward();
    await expect.poll(() => page.evaluate(() => window.asked)).toBe(1);
    await expect.poll(() => at(page)).toEqual(OPEN);
    await page.evaluate(() => window.tap());
    await expect.poll(() => at(page)).toEqual(CLOSED);
    expect(page.url()).toBe(url);
  }
  expect(errors).toEqual([]);
});
