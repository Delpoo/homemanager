import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { test } from '../browser/local-test.mjs';

// The HomeManager panel (src/hm-ui) without a home: it must start, draw every screen and bridge the page
// (PLAN §4.1 «Pruebas de CI», §4.2, §4.3, §4.4).
const SCREENS = ['uso', 'ficha', 'controles', 'disenador', 'paneles', 'ajustes'];

async function openPanel(page, opts = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.open(o), opts);
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  return errors;
}
const caught = page => page.evaluate(() => window.hm.caught);

test('starts without a home and draws every screen', async ({ page }) => {
  const errors = await openPanel(page);
  for (const id of SCREENS) {
    await page.evaluate(s => window.hm.api().tab(s), id);
    await page.waitForTimeout(150);
    expect(await page.evaluate(() => window.hm.api().screen())).toBe(id);
    expect(await page.evaluate(() => window.hm.root().querySelector('#root').children.length)).toBeGreaterThan(0);
  }
  expect(await caught(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('every section of Ajustes opens without a home', async ({ page }) => {
  const errors = await openPanel(page);
  await page.evaluate(() => window.hm.api().tab('ajustes'));
  const rows = await page.evaluate(() => window.hm.screen().querySelectorAll('.nbrow:not(.off)').length);
  expect(rows).toBeGreaterThan(5);
  for (let k = 0; k < rows; k++) {
    await page.evaluate(i => window.hm.screen().querySelectorAll('.nbrow:not(.off)')[i].click(), k);
    await page.waitForTimeout(120);
    expect(await caught(page)).toEqual([]);
    // «Remote controls» opens the Remotes screen; the others open their section
    const where = await page.evaluate(() => ({
      screen: window.hm.api().screen(),
      rows: window.hm.screen().querySelectorAll('.nbrow').length,
    }));
    expect(where.screen === 'controles' || where.rows === 0, JSON.stringify(where)).toBe(true);
    if (where.screen === 'controles') await page.evaluate(() => window.hm.api().tab('ajustes'));
    // Ajustes' own Back returns to its list
    else await page.evaluate(() => window.hm.screen().querySelector('[aria-label="Back"]').click());
    await page.waitForTimeout(80);
    expect(await page.evaluate(() => window.hm.screen().querySelectorAll('.nbrow:not(.off)').length)).toBe(rows);
  }
  expect(errors).toEqual([]);
});

test('the product lists are the ones of product-lists.json', async ({ page }) => {
  await openPanel(page);
  const want = JSON.parse(await readFile(new URL('./product-lists.json', import.meta.url), 'utf8'));
  const got = await page.evaluate(() => window.hm.lists);
  expect(Object.keys(got).sort()).toEqual(Object.keys(want).sort());
  for (const k of Object.keys(want)) expect(got[k], k).toEqual(want[k]);
});

test('widths are the panel’s, not the window’s', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'the side bar of a desktop');
  await page.setViewportSize({ width: 1280, height: 900 });
  await openPanel(page);
  const read = () =>
    page.evaluate(() => {
      const doc = window.hm.root().querySelector('.hm-doc');
      return {
        maxw: doc.dataset.maxw,
        vw: doc.style.getPropertyValue('--hm-vw'),
        width: window.hm.el().getBoundingClientRect().width,
      };
    });
  expect(await read()).toEqual({ maxw: '', vw: '12.8px', width: 1280 });
  // Home Assistant's side bar open: a 644 px panel uses the phone layout, as the mockup at 644 px
  await page.evaluate(() => document.documentElement.style.setProperty('--bar', '636px'));
  await expect.poll(read).toEqual({ maxw: '650 760 900', vw: '6.44px', width: 644 });
  await page.evaluate(() => document.documentElement.style.setProperty('--bar', '256px'));
  await expect.poll(async () => (await read()).maxw).toBe('');
  await page.evaluate(() => document.documentElement.style.setProperty('--bar', '380px'));
  await expect.poll(async () => (await read()).maxw).toBe('900');
  expect(await page.evaluate(() => window.hm.maxwOf(400))).toBe('460 520 560 650 760 900');
});

test('the theme is always explicit and dark draws dark', async ({ page }) => {
  await openPanel(page, { dark: true });
  const look = () =>
    page.evaluate(() => ({
      theme: window.hm.el().dataset.theme,
      bg: getComputedStyle(window.hm.root().querySelector('.hm-doc')).backgroundColor,
    }));
  expect(await look()).toEqual({ theme: 'dark', bg: 'rgb(18, 23, 20)' });
  await page.evaluate(() => (window.hm.el().hass = { ...window.hm.el().hass, themes: { darkMode: false } }));
  expect(await look()).toEqual({ theme: 'light', bg: 'rgb(244, 245, 240)' });
  // what this browser chose for HomeManager wins over Home Assistant's mode
  await page.evaluate(() => {
    localStorage.setItem('hm-app:u1:theme', 'light');
    window.hm.el().hass = { ...window.hm.el().hass, themes: { darkMode: true } };
  });
  expect(await look()).toEqual({ theme: 'light', bg: 'rgb(244, 245, 240)' });
  await page.evaluate(() => localStorage.removeItem('hm-app:u1:theme'));
});

test('the language is Home Assistant’s', async ({ page }) => {
  for (const [lang, word] of [
    ['es-419', 'Ajustes'],
    ['es', 'Ajustes'],
    ['en', 'Settings'],
    ['pt', 'Settings'],
  ]) {
    await openPanel(page, { lang });
    await page.evaluate(() => window.hm.api().tab('ajustes'));
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => window.hm.root().querySelector('#root').textContent), lang).toContain(word);
  }
});

test('listeners on the page see the real element: a popover closes outside, also on Home Assistant’s bar', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'desktop', 'the side bar of a desktop');
  await openPanel(page);
  await page.evaluate(() => document.documentElement.style.setProperty('--bar', '200px'));
  const pop = () => page.evaluate(() => !!window.hm.root().querySelector('.hpop19'));
  await page.evaluate(() => window.hm.root().querySelector('#top-home').click());
  expect(await pop()).toBe(true);
  // inside the popover: it stays
  const inside = await page.evaluate(() => {
    const r = window.hm.root().querySelector('.hpop19 .hp-h').getBoundingClientRect();
    return { x: r.left + 8, y: r.top + r.height / 2 };
  });
  await page.mouse.click(inside.x, inside.y);
  expect(await pop()).toBe(true);
  // inside the panel, outside the popover: it closes
  await page.mouse.click(900, 600);
  expect(await pop()).toBe(false);
  // on Home Assistant's bar, outside the panel: it closes too
  await page.evaluate(() => window.hm.root().querySelector('#top-home').click());
  expect(await pop()).toBe(true);
  await page.mouse.click(100, 400);
  expect(await pop()).toBe(false);
});

test('Back of the browser walks the interface’s steps, and its own Back walks the browser’s', async ({ page }) => {
  await openPanel(page);
  const state = () =>
    page.evaluate(() => ({ screen: window.hm.api().screen(), depth: window.hm.api().navDepth(), hash: location.hash }));
  expect(await state()).toEqual({ screen: 'uso', depth: 0, hash: '' });
  await page.evaluate(() => window.hm.root().querySelector('#top-edit').click());
  await expect.poll(state).toEqual({ screen: 'ficha', depth: 1, hash: '#hm/ficha' });
  await page.goBack();
  await expect.poll(state).toEqual({ screen: 'uso', depth: 0, hash: '' });
  // forward cannot replay a step: the page comes back
  await page.goForward();
  await expect.poll(state).toEqual({ screen: 'uso', depth: 0, hash: '' });
  await page.evaluate(() => window.hm.root().querySelector('#top-gear').click());
  await expect.poll(state).toEqual({ screen: 'ajustes', depth: 1, hash: '#hm/ajustes' });
  await page.evaluate(() => window.hm.api().back());
  await expect.poll(state).toEqual({ screen: 'uso', depth: 0, hash: '' });
});

test('what a panel puts on window stays in that panel', async ({ page }) => {
  await openPanel(page);
  await page.evaluate(() => window.hm.open({ user: 'u2' }));
  await page.waitForFunction(() => window.hm.root(1).querySelector('#root')?.children.length > 0);
  expect(
    await page.evaluate(() => ['HM_ALERTS', '__hmTips', 'hmLeave', 'hmCloseSettings19'].filter(k => k in window)),
  ).toEqual([]);
  expect(await caught(page)).toEqual([]);
});

test('this browser’s storage is per user and only the panel’s keys', async ({ page }) => {
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  const r = await page.evaluate(() => {
    localStorage.clear();
    localStorage.setItem('other', 'x');
    const a = window.hm.prefixedStorage('hm-app:u1:');
    const b = window.hm.prefixedStorage('hm-app:u2:');
    a.setItem('theme', 'dark');
    b.setItem('theme', 'light');
    const out = {
      a: a.getItem('theme'),
      b: b.getItem('theme'),
      len: a.length,
      key: a.key(0),
      raw: localStorage.getItem('hm-app:u1:theme'),
    };
    a.clear();
    return { ...out, afterClear: [a.length, b.length, localStorage.getItem('other')] };
  });
  expect(r).toEqual({ a: 'dark', b: 'light', len: 1, key: 'theme', raw: 'dark', afterClear: [0, 1, 'x'] });
});

test('on a phone the panel offers Home Assistant’s menu button', async ({ page }) => {
  await openPanel(page, { narrow: true });
  const got = await page.evaluate(
    () =>
      new Promise(resolve => {
        window.addEventListener('hass-toggle-menu', () => resolve('toggled'), { once: true });
        window.hm.root().querySelector('#ha-menu').click();
        setTimeout(() => resolve('nothing'), 500);
      }),
  );
  expect(got).toBe('toggled');
  await page.evaluate(() => (window.hm.el().narrow = false));
  expect(await page.evaluate(() => !!window.hm.root().querySelector('#ha-menu'))).toBe(false);
});
