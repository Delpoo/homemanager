import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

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

test('the panel under test is the build its project names: the test build, or the one published', async ({
  page,
}, info) => {
  const loaded = [];
  page.on('response', r => loaded.push(new URL(r.url()).pathname));
  await openPanel(page);
  const published = info.project.use.panelBuild === 'published';
  expect(loaded.includes('/dist/homemanager-app.js')).toBe(published);
  // the panel the harness mounts extends the one the published bundle registers
  expect(
    await page.evaluate(
      () => Object.getPrototypeOf(customElements.get('homemanager-test')) === customElements.get('homemanager-app'),
    ),
  ).toBe(published);
});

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

test('without a home it counts no alert and shows no power (both were written in the mockup)', async ({ page }) => {
  await openPanel(page);
  for (const id of SCREENS) {
    await page.evaluate(s => window.hm.api().tab(s), id);
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => window.hm.root().querySelector('#top-alerts').hidden)).toBe(true);
  }
  await page.evaluate(() => window.hm.api().tab('uso'));
  await expect.poll(() => page.evaluate(() => !!window.hm.root().querySelector('.nbig'))).toBe(true);
  const big = await page.evaluate(() => window.hm.root().querySelector('.nbig').textContent);
  expect(big).not.toMatch(/1[.,]14/);
  // no meter says it: a dash, not a zero that nobody measured
  expect(big).toBe('—');
});

test('the template’s names and numbers follow the language: the AC’s presets, the grid’s steps', async ({ page }) => {
  await openPanel(page);
  const presets = () =>
    page.evaluate(() => [
      ...new Set([...window.hm.root().querySelectorAll('.pset')].map(b => b.title.split(' · ')[0])),
    ]);
  const grid = () =>
    page.evaluate(() =>
      [...window.hm.root().querySelectorAll('button[title]')].map(b => b.title).filter(t => / %$/.test(t)),
    );
  const openLook = () =>
    page.evaluate(() =>
      [...window.hm.root().querySelectorAll('[title]')]
        .find(b => /^(Light or dark|Claro u oscuro)/.test(b.title))
        .click(),
    );
  await page.evaluate(() => window.hm.api().setLang('en'));
  await page.evaluate(() => window.hm.api().tab('disenador'));
  await expect.poll(presets).toEqual(['Sleep', 'Dehumidify', 'Eco', 'Quick']);
  await page.evaluate(() => window.hm.api().setLang('es'));
  await expect.poll(presets).toEqual(['Dormir', 'Humedad', 'Ahorro', 'Rápido']);
  await page.evaluate(() => window.hm.api().tab('ajustes'));
  await openLook();
  const auto = () =>
    page.evaluate(() =>
      [...window.hm.root().querySelectorAll('button[title]')].map(b => b.title).find(t => / · (como|like) /.test(t)),
    );
  await expect.poll(async () => (await grid()).join(' | ')).toMatch(/0,5 %.*1 %.*2,5 %/);
  await expect.poll(auto).toMatch(/como el sistema$/);
  await page.evaluate(() => window.hm.api().setLang('en'));
  await expect.poll(async () => (await grid()).join(' | ')).toMatch(/0\.5 %.*1 %.*2\.5 %/);
  await expect.poll(auto).toMatch(/like the system$/);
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

test('a chart turned into bars draws its 7 bars from the first moment, with no error', async ({ page }) => {
  const errors = await openPanel(page);
  await page.evaluate(() => window.hm.api().tab('paneles'));
  await page.waitForTimeout(150);
  const tile = () =>
    page.evaluate(() => {
      const b = [...window.hm.screen().querySelectorAll('.gtile')].find(b =>
        /^(Chart|Gráfico)$/.test(b.textContent.trim()),
      );
      if (b) b.click();
      return !!b;
    });
  expect(await tile()).toBe(true);
  await page.waitForTimeout(200);
  const bars = await page.evaluate(() => {
    const b = [...window.hm.root().querySelectorAll('button.sg')].find(b =>
      /^(Bars|Barras)$/.test(b.getAttribute('aria-label')),
    );
    if (!b) return false;
    // what the first drawing after the tap puts on the page, before any effect runs
    const seen = [];
    const mo = new MutationObserver(() =>
      seen.push(...[...window.hm.root().querySelectorAll('.lchart rect')].map(r => r.getAttribute('width'))),
    );
    mo.observe(window.hm.root(), { subtree: true, childList: true, attributes: true });
    b.click();
    window.__bars = { mo, seen };
    return true;
  });
  expect(bars).toBe(true);
  await page.waitForTimeout(200);
  const seen = await page.evaluate(() => (window.__bars.mo.disconnect(), window.__bars.seen));
  expect(seen.length).toBeGreaterThan(0);
  expect(seen.filter(w => Number(w) < 0)).toEqual([]);
  expect(await page.evaluate(() => window.hm.root().querySelectorAll('.lchart rect').length)).toBe(7);
  expect(await caught(page)).toEqual([]);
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
  test.skip(!!info.project.use.isMobile, 'the side bar of a desktop');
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

test('a notice and a dialog are placed on the panel, not on the window', async ({ page }, info) => {
  test.skip(!!info.project.use.isMobile, 'the side bar of a desktop');
  await page.setViewportSize({ width: 1024, height: 800 });
  await openPanel(page);
  await page.evaluate(() => document.documentElement.style.setProperty('--bar', '256px'));
  await expect
    .poll(() => page.evaluate(() => window.hm.root().querySelector('.hm-doc').style.getPropertyValue('--hm-x')))
    .toBe('256px');
  // the edit bar's Undo answers with the panel's notice: in the middle of the panel
  await page.evaluate(() => window.hm.api().tab('ajustes'));
  await page.waitForTimeout(100);
  await page.evaluate(() => window.hm.root().querySelector('[data-te="undo"]').click());
  await page.waitForTimeout(400);
  const toast = await page.evaluate(() => {
    const t = window.hm.root().querySelector('#ptoast');
    const r = t.getBoundingClientRect();
    return { on: t.classList.contains('on'), middle: Math.round(r.left + r.width / 2) };
  });
  expect(toast).toEqual({ on: true, middle: 256 + (1024 - 256) / 2 });
  // a dialog's backdrop covers the panel and leaves Home Assistant's bar free
  const back = await page.evaluate(() => {
    const d = document.createElement('div');
    d.className = 'dlg19-back';
    window.hm.root().querySelector('.hm-doc').appendChild(d);
    const r = d.getBoundingClientRect();
    d.remove();
    return [r.left, r.top, r.width, r.height];
  });
  expect(back).toEqual([256, 0, 1024 - 256, 800]);
});

test('the guide’s card stays inside the panel, clear of Home Assistant’s bar', async ({ page }, info) => {
  test.skip(!!info.project.use.isMobile, 'the side bar of a desktop');
  // a narrow window with the bar open: the panel is 344 px wide, less than the card
  await page.setViewportSize({ width: 600, height: 800 });
  await openPanel(page);
  await page.evaluate(() => document.documentElement.style.setProperty('--bar', '256px'));
  await page.evaluate(() => window.hm.api().tab('controles'));
  await page.waitForTimeout(150);
  await page.evaluate(() => window.hm.root().querySelector('.screen[style*="flex"] .tour-btn').click());
  await page.waitForTimeout(400);
  const card = await page.evaluate(() => {
    const r = window.hm.root().querySelector('.tour-card').getBoundingClientRect();
    return { left: r.left, right: r.right };
  });
  expect(card.left).toBeGreaterThanOrEqual(256 + 12);
  expect(card.right).toBeLessThanOrEqual(600 - 12);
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
  for (const [lang, word, edit] of [
    ['es-419', 'Ajustes', 'Editar el plano'],
    ['es', 'Ajustes', 'Editar el plano'],
    ['en', 'Settings', 'Edit the plan'],
    ['pt', 'Settings', 'Edit the plan'],
  ]) {
    await openPanel(page, { lang });
    await page.evaluate(() => window.hm.api().tab('ajustes'));
    await page.waitForTimeout(100);
    expect(await page.evaluate(() => window.hm.root().querySelector('#root').textContent), lang).toContain(word);
    // the frame's pencil and gear: their names on hover, in the same language, the gear named as its screen
    const names = await page.evaluate(() =>
      ['#top-edit', '#top-gear'].map(s => {
        const b = window.hm.root().querySelector(s);
        return [b.title, b.getAttribute('aria-label')];
      }),
    );
    expect(names, lang).toEqual([
      [edit, edit],
      [word, word],
    ]);
    // the edit bar too: undo and redo by name and shortcut, and discard
    const es = lang.startsWith('es');
    const bar = await page.evaluate(() => {
      const q = s => window.hm.root().querySelector(s);
      return [
        q('[data-te="undo"]').title,
        q('[data-te="redo"]').getAttribute('aria-label'),
        q('[data-te="discard"]').textContent,
      ];
    });
    expect(bar, lang).toEqual(
      es ? ['Deshacer · Ctrl+Z', 'Rehacer', 'Descartar'] : ['Undo · Ctrl+Z', 'Redo', 'Discard'],
    );
  }
});

test('a button that only takes you somewhere, or tries something, is not a change, in either language', async ({
  page,
}) => {
  // the Editor's «Try» and «Edit the button» are known by their names: in English they counted as a change
  for (const [lang, names] of [
    ['en', /^(Try|Edit the button)/],
    ['es', /^(Probar|Editar el botón)/],
  ]) {
    await openPanel(page, { lang });
    await page.evaluate(() => window.hm.api().tab('disenador'));
    await page.waitForTimeout(150);
    const unsaved = () =>
      page.evaluate(() => ({
        save: window.hm.root().querySelector('#tedit-save').classList.contains('dirty'),
        count: !window.hm.root().querySelector('#tedit-chg').hidden,
      }));
    const clicked = await page.evaluate(re => {
      const rx = new RegExp(re);
      const list = [...window.hm.root().querySelectorAll('#root button')].filter(
        b => b.offsetParent && rx.test(b.title || b.getAttribute('aria-label') || ''),
      );
      const first = [list.find(b => /^(Try|Probar)/.test(b.title)), list.find(b => !/^(Try|Probar)/.test(b.title))];
      for (const b of first) b?.click();
      return first.map(b => b?.title);
    }, names.source);
    expect(clicked.every(Boolean), lang + ' ' + clicked).toBe(true);
    await page.waitForTimeout(150);
    expect(await unsaved(), lang).toEqual({ save: false, count: false });
  }
});

test('listeners on the page see the real element: a popover closes outside, also on Home Assistant’s bar', async ({
  page,
}, info) => {
  test.skip(!!info.project.use.isMobile, 'the side bar of a desktop');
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

test('Back of the browser does what the nearest way back does: first the open section, then the screen', async ({
  page,
}) => {
  await openPanel(page);
  const state = () =>
    page.evaluate(() => ({
      screen: window.hm.api().screen(),
      depth: window.hm.api().navDepth(),
      hash: location.hash,
      list: !!window.hm.root().querySelector('.nbrow'),
    }));
  await page.evaluate(() => window.hm.root().querySelector('#top-gear').click());
  await expect.poll(state).toEqual({ screen: 'ajustes', depth: 1, hash: '#hm/ajustes', list: true });
  // a section of Ajustes is a step of its own (its ‹ says data-hm-back): Back of the browser closes it
  await page.evaluate(() => window.hm.root().querySelector('.nbrow').click());
  await expect.poll(state).toEqual({ screen: 'ajustes', depth: 2, hash: '#hm/ajustes', list: false });
  await page.goBack();
  await expect.poll(state).toEqual({ screen: 'ajustes', depth: 1, hash: '#hm/ajustes', list: true });
  // a notice on top closes first too
  await page.evaluate(() => window.hm.root().querySelector('#top-home').click());
  expect(await page.evaluate(() => !!window.hm.root().querySelector('.hpop19'))).toBe(true);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => !!window.hm.root().querySelector('.hpop19'))).toBe(false);
  await expect.poll(state).toEqual({ screen: 'ajustes', depth: 1, hash: '#hm/ajustes', list: true });
  // then the screen
  await page.goBack();
  await expect.poll(state).toMatchObject({ screen: 'uso', depth: 0, hash: '' });
  // on the first screen, a popover is still a step: Back closes it and stays in HomeManager
  const at = page.url();
  await page.evaluate(() => window.hm.root().querySelector('#top-home').click());
  await expect.poll(state).toMatchObject({ screen: 'uso', depth: 1, hash: '#hm/uso' });
  await page.goBack();
  await expect.poll(() => page.evaluate(() => !!window.hm?.root().querySelector('.hpop19'))).toBe(false);
  await expect.poll(() => page.url()).toBe(at);
  await expect.poll(state).toMatchObject({ screen: 'uso', depth: 0, hash: '' });
  // a popover closed on the screen takes its step with it
  await page.evaluate(() => window.hm.root().querySelector('#top-home').click());
  await expect.poll(state).toMatchObject({ depth: 1 });
  await page.evaluate(() => window.hm.root().querySelector('.hpop19').remove());
  await expect.poll(state).toMatchObject({ screen: 'uso', depth: 0, hash: '' });
  await expect.poll(() => page.url()).toBe(at);
});

test('Back closes an open list first, also on the first screen, and stays in HomeManager', async ({ page }) => {
  await openPanel(page);
  const at = page.url();
  const state = () =>
    page.evaluate(() => ({
      screen: window.hm.api().screen(),
      depth: window.hm.api().navDepth(),
      hash: location.hash,
      open: !!window.hm.root().querySelector('.dd22.open'),
    }));
  const openList = () =>
    page.evaluate(() =>
      [...window.hm.root().querySelectorAll('.dd22 > .dd-cur')].find(b => b.offsetParent !== null).click(),
    );
  // Ficha as the first screen (no step behind): the open list is the only step
  await page.evaluate(() => window.hm.api().tab('ficha'));
  await expect.poll(state).toEqual({ screen: 'ficha', depth: 0, hash: '', open: false });
  await openList();
  await expect.poll(state).toEqual({ screen: 'ficha', depth: 1, hash: '#hm/ficha', open: true });
  await page.goBack();
  await expect.poll(state).toEqual({ screen: 'ficha', depth: 0, hash: '', open: false });
  await expect.poll(() => page.url()).toBe(at);
  // with a screen behind: the list, then the screen
  await page.evaluate(() => window.hm.api().tab('uso'));
  await page.evaluate(() => window.hm.root().querySelector('#top-edit').click());
  await expect.poll(state).toEqual({ screen: 'ficha', depth: 1, hash: '#hm/ficha', open: false });
  await openList();
  await expect.poll(state).toEqual({ screen: 'ficha', depth: 2, hash: '#hm/ficha', open: true });
  await page.goBack();
  await expect.poll(state).toEqual({ screen: 'ficha', depth: 1, hash: '#hm/ficha', open: false });
  // a list closed by choosing takes its step with it
  await openList();
  await expect.poll(state).toMatchObject({ depth: 2, open: true });
  await page.evaluate(() => window.hm.root().querySelector('.dd22.open .dd-row:not(.on)').click());
  await expect.poll(state).toEqual({ screen: 'ficha', depth: 1, hash: '#hm/ficha', open: false });
  // (that choice is a change: the next Back asks before leaving the Ficha, as the other tests show)
  await expect.poll(() => page.url()).toBe(at + '#hm/ficha');
});

test('a symbol, its Ficha, Back and «Back to Now» walk back to the first screen and stay in HomeManager', async ({
  page,
}, info) => {
  test.skip(!!info.project.use.isMobile, 'on a phone the symbol is reached by moving the plan');
  // the screen is written before it is drawn: counting the steps then saw one too many going in and one too few
  // coming out, and the page went back past HomeManager
  await openPanel(page, { world: demoWorld('en') });
  const at = page.url();
  const state = () =>
    page.evaluate(() =>
      window.hm ? { screen: window.hm.api().screen(), depth: window.hm.api().navDepth(), hash: location.hash } : null,
    );
  const root = page.locator('homemanager-test');
  await root.locator('.u2 .usym-body[aria-label="Lounge TV"]').click();
  await expect.poll(state).toEqual({ screen: 'uso', depth: 1, hash: '#hm/uso' });
  await root.getByRole('button', { name: 'Edit symbol' }).click();
  // the Ficha takes the place of the symbol's sheet: still one step, the same entry
  await expect.poll(state).toEqual({ screen: 'ficha', depth: 1, hash: '#hm/uso' });
  await root.locator('.f2:not(.cp2)').getByRole('button', { name: 'Back', exact: true }).first().click();
  await expect.poll(state).toEqual({ screen: 'uso', depth: 1, hash: '#hm/uso' });
  await root.getByRole('button', { name: 'Back to Now' }).click();
  await expect.poll(state).toEqual({ screen: 'uso', depth: 0, hash: '' });
  await page.waitForTimeout(300);
  expect(await state()).toEqual({ screen: 'uso', depth: 0, hash: '' });
  await expect.poll(() => page.url()).toBe(at);
});

async function backClosesWhatOpened(page) {
  await openPanel(page);
  const at = page.url();
  const state = sel =>
    page.evaluate(sel => {
      const t = [...window.hm.root().querySelectorAll('#root ' + sel)].find(e => e.getClientRects().length);
      return {
        screen: window.hm.api().screen(),
        depth: window.hm.api().navDepth(),
        hash: location.hash,
        // the panel says its new screen before it draws it: a button that is not there yet is not a closed one
        open: t ? t.getAttribute('aria-expanded') === 'true' : 'not drawn',
      };
    }, sel);
  const press = sel =>
    page.evaluate(sel => {
      const t = [...window.hm.root().querySelectorAll('#root ' + sel)].find(e => e.getClientRects().length);
      t.scrollIntoView({ block: 'center' });
      t.click();
    }, sel);
  // each one on the first screen (no step behind) is the only step: Back closes it and stays in HomeManager
  for (const [screen, sel] of [
    ['uso', '.ub[aria-expanded]'],
    ['ficha', '.cbtn'],
    ['ficha', '.hq'],
    ['paneles', '.ep-cur'],
  ]) {
    await page.evaluate(s => window.hm.api().tab(s), screen);
    await expect.poll(() => state(sel), sel).toEqual({ screen, depth: 0, hash: '', open: false });
    await press(sel);
    await expect.poll(() => state(sel), sel).toEqual({ screen, depth: 1, hash: '#hm/' + screen, open: true });
    await page.goBack();
    await expect.poll(() => state(sel), sel).toEqual({ screen, depth: 0, hash: '', open: false });
    await expect.poll(() => page.url()).toBe(at);
  }
  // with a screen behind: the picker, then the screen
  await page.evaluate(() => window.hm.api().tab('uso'));
  await page.evaluate(() => window.hm.root().querySelector('#top-edit').click());
  await expect.poll(() => state('.cbtn')).toEqual({ screen: 'ficha', depth: 1, hash: '#hm/ficha', open: false });
  await press('.cbtn');
  await expect.poll(() => state('.cbtn')).toEqual({ screen: 'ficha', depth: 2, hash: '#hm/ficha', open: true });
  await page.goBack();
  await expect.poll(() => state('.cbtn')).toEqual({ screen: 'ficha', depth: 1, hash: '#hm/ficha', open: false });
  // one closed on the screen takes its step with it
  await press('.cbtn');
  await expect.poll(() => state('.cbtn')).toMatchObject({ depth: 2, open: true });
  await press('.cbtn');
  await expect.poll(() => state('.cbtn')).toEqual({ screen: 'ficha', depth: 1, hash: '#hm/ficha', open: false });
  await page.goBack();
  await expect.poll(() => state('.cbtn')).toMatchObject({ screen: 'uso', depth: 0, hash: '' });
  await expect.poll(() => page.url()).toBe(at);
}

test('Back closes what a button opened before the screen: the layers, a colour picker, help, a picker', async ({
  page,
}) => {
  await backClosesWhatOpened(page);
});

test('Back closes what a button opened before the screen, also when each screen is drawn late', async ({ page }) => {
  // React draws through setImmediate where there is one: here it comes late, as on a busy device
  await page.addInitScript(() => {
    window.late = 0;
    window.setImmediate = draw => {
      window.late++;
      return setTimeout(draw, 60);
    };
  });
  await backClosesWhatOpened(page);
  expect(await page.evaluate(() => window.late)).toBeGreaterThan(0);
});

test('Back closes a view with its own ‹ or × before the screen, also on the first screen', async ({ page }) => {
  await openPanel(page);
  const at = page.url();
  const state = () =>
    page.evaluate(() => ({
      screen: window.hm.api().screen(),
      depth: window.hm.api().navDepth(),
      hash: location.hash,
      views: [...window.hm.root().querySelectorAll('#root [data-hm-back]')].filter(e => e.getClientRects().length)
        .length,
    }));
  const press = (sel, name) =>
    page.evaluate(
      ([sel, name]) => {
        const t = [...window.hm.root().querySelectorAll('#root ' + sel)]
          .filter(e => e.getClientRects().length)
          .find(e => !name || (e.title || e.getAttribute('aria-label') || e.textContent).startsWith(name));
        t.scrollIntoView({ block: 'center' });
        t.click();
      },
      [sel, name],
    );
  // each opens a view whose ‹ or × says data-hm-back: Add device in the sheet, a piece in the editor, a step of
  // Controles (create a remote), a block of Panels, a section of Ajustes (Back used to leave the screen with them)
  for (const [screen, sel, name] of [
    ['ficha', '.addbtn'],
    ['disenador', '.ib.sm', 'Edit the button'],
    ['controles', '.btn.pri.w'],
    ['paneles', '.blk-b'],
    ['ajustes', '.nbrow', 'Light or dark'],
  ]) {
    await page.evaluate(s => window.hm.api().tab(s), screen);
    await expect.poll(state, screen).toEqual({ screen, depth: 0, hash: '', views: 0 });
    await press(sel, name);
    await expect.poll(state, screen).toEqual({ screen, depth: 1, hash: '#hm/' + screen, views: 1 });
    await page.goBack();
    await expect.poll(state, screen).toEqual({ screen, depth: 0, hash: '', views: 0 });
    await expect.poll(() => page.url()).toBe(at);
  }
  // with a screen behind: the view, then the screen
  await page.evaluate(() => window.hm.api().tab('uso'));
  await page.evaluate(() => window.hm.root().querySelector('#top-edit').click());
  await press('.addbtn');
  await expect.poll(state).toEqual({ screen: 'ficha', depth: 2, hash: '#hm/ficha', views: 1 });
  await page.goBack();
  await expect.poll(state).toEqual({ screen: 'ficha', depth: 1, hash: '#hm/ficha', views: 0 });
  await page.goBack();
  await expect.poll(state).toEqual({ screen: 'uso', depth: 0, hash: '', views: 0 });
  await expect.poll(() => page.url()).toBe(at);
});

test('two steps of Back at once go back two steps', async ({ page }) => {
  // what the browser's list of pages behind its Back button does: each step is drawn before the next one is counted
  await openPanel(page);
  const state = () =>
    page.evaluate(() => ({ screen: window.hm.api().screen(), depth: window.hm.api().navDepth(), hash: location.hash }));
  await page.evaluate(() => window.hm.root().querySelector('#top-edit').click());
  await page.evaluate(() => {
    const b = [...window.hm.root().querySelectorAll('#root .cbtn')].find(e => e.getClientRects().length);
    b.scrollIntoView({ block: 'center' });
    b.click();
  });
  await expect.poll(state).toEqual({ screen: 'ficha', depth: 2, hash: '#hm/ficha' });
  await page.evaluate(() => history.go(-2));
  await expect.poll(state).toEqual({ screen: 'uso', depth: 0, hash: '' });
});

test('Back closes what closes in its own way first, and leaves what is under it open', async ({ page }) => {
  // a control's legend and the help of a step say aria-expanded; a question in a bar closes with its Cancel
  await openPanel(page);
  const at = page.url();
  const state = sel =>
    page.evaluate(
      sel => ({
        screen: window.hm.api().screen(),
        depth: window.hm.api().navDepth(),
        shown: [...window.hm.root().querySelectorAll('#root ' + sel)].some(e => e.getClientRects().length),
      }),
      sel,
    );
  const press = (sel, name) =>
    page.evaluate(
      ([sel, name]) => {
        const t = [...window.hm.root().querySelectorAll('#root ' + sel)]
          .filter(e => e.getClientRects().length)
          .find(e => !name || (e.title || e.getAttribute('aria-label') || e.textContent).trim().startsWith(name));
        t.scrollIntoView({ block: 'center' });
        t.click();
      },
      [sel, name],
    );
  // [screen, what opens the thing under it, what opens it, what shows it, what shows the thing under it]
  for (const [screen, under, open, shows, stays] of [
    ['disenador', [['button', 'Try']], ['.cbhelp'], '.cbhelp[aria-expanded="true"]', '.cbhelp'],
    [
      'disenador',
      [
        ['.ib.sm', 'Edit the button'],
        ['.step-h', 'Form and size'],
      ],
      ['.step-b .hq'],
      '.step-b .help',
      '.el-head',
    ],
    ['ficha', [], ['button', 'Delete device'], '.confirm', '.panel'],
  ]) {
    await page.evaluate(s => window.hm.api().tab(s), screen);
    for (const [sel, name] of under) await press(sel, name);
    const depth = (await state(shows)).depth;
    await press(...open);
    await expect.poll(() => state(shows), screen).toEqual({ screen, depth: depth + 1, shown: true });
    await page.goBack();
    await expect.poll(() => state(shows), screen).toEqual({ screen, depth, shown: false });
    expect((await state(stays)).shown, screen).toBe(true);
    // still in the panel: with something left open under it, the address keeps the screen
    await expect.poll(() => page.url()).toBe(at + (depth ? '#hm/' + screen : ''));
  }
});

test('what changes nothing counts no change: a piece of the editor, a new button, a row of the sheet', async ({
  page,
}) => {
  await openPanel(page);
  const changes = () =>
    page.evaluate(() => {
      const c = window.hm.root().querySelector('#tedit-chg');
      return !!c && !c.hidden;
    });
  const press = (sel, name) =>
    page.evaluate(
      ([sel, name]) => {
        const t = [...window.hm.root().querySelectorAll('#root ' + sel)]
          .filter(e => e.getClientRects().length)
          .find(e => !name || (e.title || e.getAttribute('aria-label') || e.textContent).trim().startsWith(name));
        t.scrollIntoView({ block: 'center' });
        t.click();
      },
      [sel, name],
    );
  // the page goes back later than the panel asks it to: the next Back waits until both are on the same step
  const at = (piece, step) =>
    expect
      .poll(() =>
        page.evaluate(() => ({
          piece: !!window.hm.root().querySelector('.el-head'),
          step: window.hm.api().navDepth(),
          entry: history.state?.hmDepth ?? 0,
        })),
      )
      .toEqual({ piece, step, entry: step });
  await page.evaluate(() => window.hm.api().go('disenador'));
  await at(false, 1);
  // a piece, closed with its ‹ and with Back; a new button, closed with its ‹
  await press('.ib.sm', 'Edit the button');
  await at(true, 2);
  await press('.el-head .ib');
  await at(false, 1);
  await press('.ib.sm', 'Edit the button');
  await at(true, 2);
  await page.goBack();
  await expect.poll(() => page.evaluate(() => !!window.hm.root().querySelector('.el-head'))).toBe(false);
  await at(false, 1);
  await press('button', 'New button');
  await at(true, 2);
  await press('.el-head .ib');
  await at(false, 1);
  expect(await changes()).toBe(false);
  // leaving asks nothing
  await page.goBack();
  await expect.poll(() => page.evaluate(() => window.hm.api().screen())).toBe('uso');
  expect(await page.evaluate(() => !!window.hm.root().querySelector('.dlg19'))).toBe(false);
  // a row of the sheet that unfolds is not a change Undo can undo
  await page.evaluate(() => window.hm.root().querySelector('#top-edit').click());
  await press('.item-hb');
  await page.waitForTimeout(600);
  expect(await changes()).toBe(false);
  expect(
    await page.evaluate(() => [...window.hm.root().querySelectorAll('.ps-tl button')].every(b => b.disabled)),
  ).toBe(true);
  // the trash only asks, and the question's Cancel is no change; the question says only its words and its buttons
  await press('button', 'Delete device');
  await expect.poll(() => page.evaluate(() => window.hm.root().querySelectorAll('#root .confirm').length)).toBe(1);
  expect(await changes()).toBe(false);
  const words = await page.evaluate(() =>
    [...window.hm.root().querySelector('#root .confirm').childNodes].map(n => n.textContent.trim()).filter(Boolean),
  );
  expect(words.slice(1)).toEqual(['Cancel', 'Delete']);
  expect(words[0]).toMatch(/^Delete «.*» from the plan\?/);
  await press('.confirm .btn', 'Cancel');
  await expect.poll(() => page.evaluate(() => window.hm.root().querySelectorAll('#root .confirm').length)).toBe(0);
  expect(await changes()).toBe(false);
  // a trash that counts as it is tapped (a module's) is no change while it only asks either
  await press('.mhb', 'Devices');
  await press('button', 'Remove module');
  await expect.poll(() => page.evaluate(() => window.hm.root().querySelectorAll('#root .confirm').length)).toBe(1);
  expect(await changes()).toBe(false);
  await press('.confirm .btn', 'Cancel');
  await expect.poll(() => page.evaluate(() => window.hm.root().querySelectorAll('#root .confirm').length)).toBe(0);
  expect(await changes()).toBe(false);
});

test('what a question’s answer does is a change: Delete a device, Remove a module, Change the design', async ({
  page,
}) => {
  const changes = () =>
    page.evaluate(() => {
      const c = window.hm.root().querySelector('#tedit-chg');
      return !!c && !c.hidden;
    });
  const asks = () => page.evaluate(() => window.hm.root().querySelectorAll('#root .confirm').length);
  const press = (sel, name) =>
    page.evaluate(
      ([sel, name]) => {
        const t = [...window.hm.root().querySelectorAll('#root ' + sel)]
          .filter(e => e.getClientRects().length)
          .find(e => !name || (e.title || e.getAttribute('aria-label') || e.textContent).trim().startsWith(name));
        t.scrollIntoView({ block: 'center' });
        t.click();
      },
      [sel, name],
    );
  for (const [name, open, door, yes] of [
    ['Delete a device', '#top-edit', ['button', 'Delete device'], 'Delete'],
    ['Remove a module', '#top-edit', ['button', 'Remove module'], 'Remove'],
    ['Change the design', 'disenador', ['.dpk:not(.on)'], 'Change'],
  ]) {
    await openPanel(page);
    if (open === 'disenador') await page.evaluate(() => window.hm.api().go('disenador'));
    else await page.evaluate(sel => window.hm.root().querySelector(sel).click(), open);
    if (name === 'Remove a module') await press('.mhb', 'Devices');
    await press(...door);
    await expect.poll(asks, name).toBe(1);
    expect(await changes(), name + ': asking').toBe(false);
    await press('.confirm .btn', yes);
    await expect.poll(asks, name).toBe(0);
    await expect.poll(changes, name + ': ' + yes).toBe(true);
    // the next case starts from nothing: what is left unsaved here would come back as «There are unsaved changes»
    await page.evaluate(() => (localStorage.clear(), sessionStorage.clear()));
  }
});

test('what really changes something counts, and what only opens or goes back does not', async ({ page }) => {
  test.setTimeout(300000);
  // round 4 took the taps that only open, accept or go back out of the count; four real changes went with them
  const changes = () =>
    page.evaluate(() => {
      const c = window.hm.root().querySelector('#tedit-chg');
      return !!c && !c.hidden;
    });
  // a tap as a person does it: the first shown element that matches and, if given, whose text or name has `name`
  const tap = async (sel, name) => {
    const h = await page.evaluateHandle(
      ([sel, name]) =>
        [...window.hm.root().querySelectorAll('#root ' + sel)]
          .filter(e => e.getClientRects().length && !e.disabled)
          .find(
            e =>
              !name ||
              (e.textContent + ' ' + (e.title || '') + ' ' + (e.getAttribute('aria-label') || '')).includes(name),
          ),
      [sel, name],
    );
    expect(h.asElement(), sel + ' ' + (name || '')).not.toBeNull();
    await h.asElement().scrollIntoViewIfNeeded();
    await h.asElement().click();
    await page.waitForTimeout(350);
  };
  const acceptAll = async () => {
    for (let i = 0; i < 8; i++) {
      const more = await page.evaluate(
        () => !![...window.hm.root().querySelectorAll('#root .step-f .btn.pri')].find(e => e.getClientRects().length),
      );
      if (!more) return;
      await tap('.step-f .btn.pri');
    }
  };
  const piece = () => tap('button[title="Edit the button"]');
  // a remote of the Sheet's preview, or a piece of the Editor, moved by the pointer as a person drags it
  const drag = sel => async () => {
    const box = await page.evaluate(sel => {
      const e = [...window.hm.root().querySelectorAll('#root ' + sel)].find(x => x.getClientRects().length);
      e.scrollIntoView({ block: 'center' });
      const r = e.getBoundingClientRect();
      return { x: r.x + r.width / 2, y: r.y + r.height / 2 };
    }, sel);
    await page.mouse.move(box.x, box.y);
    await page.mouse.down();
    await page.mouse.move(box.x + 12, box.y + 10, { steps: 4 });
    await page.mouse.move(box.x + 70, box.y + 20, { steps: 6 });
    await page.mouse.up();
    await page.waitForTimeout(400);
  };
  // Save at the top, as a person saves; another screen by its door
  const save = async () => {
    await page.evaluate(() => window.hm.root().querySelector('#tedit-save').click());
    await page.waitForTimeout(700);
  };
  const go = screen => async () => {
    await page.evaluate(s => window.hm.api().go(s), screen);
    await page.waitForTimeout(400);
  };
  // the demo home reports every kind of alert but water leaks
  const onlyLeaksOff = async () => {
    const tiles = page.locator('homemanager-test .gtiles .gtile');
    await expect(tiles).toHaveCount(6);
    await expect(tiles.and(page.locator(':disabled'))).toHaveText(['Water leaks']);
    await tiles.filter({ hasText: 'Water leaks' }).click({ force: true });
    expect(await changes(), 'a kind that is off').toBe(false);
  };
  const want = {};
  const got = {};
  for (const [name, screen, steps, changed, home] of [
    ['Panels: a block from the catalogue › Done', 'paneles', [['.cat19 .gtile'], ['.wzfoot .btn.pri']], true],
    ['Panels: a block › Done', 'paneles', [['.blk-b'], ['button', 'Done']], false],
    [
      'Editor: New button › a kind › every Accept',
      'disenador',
      [['.grid2 > button.btn', 'New button'], ['.gtiles .gtile.cat'], acceptAll],
      true,
    ],
    [
      'Editor: New button › a kind › Cancel',
      'disenador',
      [['.grid2 > button.btn', 'New button'], ['.gtiles .gtile.cat'], ['.step-f button', 'Cancel']],
      false,
    ],
    [
      'Editor: New button › Cancel',
      'disenador',
      [
        ['.grid2 > button.btn', 'New button'],
        ['.step-f button', 'Cancel'],
      ],
      false,
    ],
    [
      'Editor: a piece › another kind › Accept',
      'disenador',
      [piece, ['.step-h', 'What'], ['.gtiles .gtile.cat:not(.on)'], ['.step-f .btn.pri']],
      true,
    ],
    ['Editor: a piece › Duplicate', 'disenador', [piece, ['.el-head button[title="Duplicate"]']], true],
    ['Sheet: tap the symbol in the preview', 'ficha', [['.ps-board .sym-body']], false],
    ['Editor: the design already chosen', 'disenador', [['.dpick .dpk.on']], false],
    ['Sheet: tap a remote in the preview', 'ficha', [['.ps-board .pctl']], false],
    ['Sheet: drag a remote in the preview', 'ficha', [drag('.ps-board .pctl')], true],
    ['Editor: drag a piece', 'disenador', [drag('.dstage .cel.edit')], true],
    [
      'Panels: a block › Remove › Remove',
      'paneles',
      [['.blk-b'], ['button', 'Remove'], ['.confirm .btn.danger']],
      true,
    ],
    // round 6: cancelling a new button undid the count of another piece moved while it was open
    [
      'Editor: New button › a kind › drag another piece › Cancel',
      'disenador',
      [
        ['.grid2 > button.btn', 'New button'],
        ['.gtiles .gtile.cat'],
        drag('.dstage .cel.edit'),
        ['.step-f button', 'Cancel'],
      ],
      true,
    ],
    [
      'Editor: drag a piece › New button › Cancel',
      'disenador',
      [drag('.dstage .cel.edit'), ['.grid2 > button.btn', 'New button'], ['.step-f button', 'Cancel']],
      true,
    ],
    // round 6: a Cancel that only closes, and a button that only opens, counted as a change (a background's pencil
    // needs a background: the walk in the disposable HA has it)
    [
      'Settings: Review spaces › Cancel',
      'ajustes',
      [
        ['button, .li', 'Plan and spaces'],
        ['button.btn', 'Review spaces'],
        ['.foot19 .btn', 'Cancel'],
      ],
      false,
    ],
    [
      'Settings: Review spaces › Apply',
      'ajustes',
      [['button, .li', 'Plan and spaces'], ['button.btn', 'Review spaces'], ['.foot19 .btn.pri']],
      false,
    ],
    [
      'Settings: New background › Cancel',
      'ajustes',
      [['button, .li', 'Plan and spaces'], ['.set19.add'], ['.foot19 .btn', 'Cancel']],
      false,
    ],
    [
      'Settings: New home › Cancel',
      'ajustes',
      [['button, .li', 'Homes'], ['.home19.add'], ['.foot19 .btn', 'Cancel']],
      false,
    ],
    [
      'Sheet: Devices › Link another device or remote › Cancel',
      'ficha',
      [
        ['.mhb', 'Devices'],
        ['button', 'Link another device or remote'],
        ['.foot19 .btn', 'Cancel'],
      ],
      false,
    ],
    [
      'Sheet: Devices › Link another device or remote › Any entity › Cancel',
      'ficha',
      [
        ['.mhb', 'Devices'],
        ['button', 'Link another device or remote'],
        ['.lnk', 'Any entity'],
        ['.foot19 .btn', 'Cancel'],
      ],
      false,
    ],
    // round 7: the copy a new button takes went stale after a Save: what a new piece cancelled takes away from a saved
    // place counts («Put it in the remote» needs learned signals: the walk in the disposable HA has them)
    [
      'Editor: New button › a kind › Save › Cancel',
      'disenador',
      [
        ['.grid2 > button.btn', 'New button'],
        ['.gtiles .gtile.cat'],
        save,
        go('disenador'),
        ['.step-f button', 'Cancel'],
      ],
      true,
    ],
    // round 7: Undo after a Save changes the pieces
    [
      'Editor: drag a piece › Save › Undo',
      'disenador',
      [drag('.dstage .cel.edit'), save, go('disenador'), ['button[title="Undo"]']],
      true,
    ],
    // round 7: what only goes somewhere, opens or closes
    ['Editor: Learn a signal', 'disenador', [['.grid2 > button.btn', 'Learn a signal']], false],
    [
      'Sheet: Devices › Full control › Edit, and back to the Sheet',
      'ficha',
      [['.mhb', 'Devices'], ['.fullrow button', 'Edit'], go('ficha')],
      false,
    ],
    [
      'Settings: Alerts › New alert › Close',
      'ajustes',
      [['.nbrow', 'Alerts'], ['button', 'New alert'], ['.card .ib.sm[aria-label="Close"]']],
      false,
    ],
    // a new alert counts by itself, now that «New alert» does not. Only a kind some device reports can be picked, so
    // this one needs a home; the kind nobody reports stays off, and tapping it is no change
    [
      'Settings: Alerts › New alert › a kind',
      'ajustes',
      [['.nbrow', 'Alerts'], ['button', 'New alert'], onlyLeaksOff, ['.gtiles .gtile', 'Temperature']],
      true,
      { world: demoWorld('en') },
    ],
    [
      'Settings: When → Do › New timer › Cancel',
      'ajustes',
      [
        ['.nbrow', 'When → Do'],
        ['button', 'New timer'],
        ['.foot19 .btn', 'Cancel'],
      ],
      false,
    ],
    // a timer is an action in Home Assistant, not a change of the plan
    [
      'Settings: When → Do › New timer › Start',
      'ajustes',
      [
        ['.nbrow', 'When → Do'],
        ['button', 'New timer'],
        ['.foot19 .btn.pri', 'Start'],
      ],
      false,
    ],
    // buttons that for now only show a notice
    [
      'Settings: Plan and spaces › Export, Import',
      'ajustes',
      [
        ['.nbrow', 'Plan and spaces'],
        ['button', 'Export'],
        ['button', 'Import'],
      ],
      false,
    ],
    [
      'Settings: Home status › Check again',
      'ajustes',
      [
        ['.nbrow', 'Home status'],
        ['button', 'Check again'],
      ],
      false,
    ],
  ]) {
    await openPanel(page, home);
    if (screen === 'ficha') await page.evaluate(() => window.hm.root().querySelector('#top-edit').click());
    else await page.evaluate(s => window.hm.api().go(s), screen);
    await page.waitForTimeout(300);
    expect(await changes(), name + ': on opening').toBe(false);
    for (const step of steps) await (typeof step === 'function' ? step() : tap(...step));
    await page.waitForTimeout(500);
    want[name] = changed;
    got[name] = await changes();
    await page.evaluate(() => (localStorage.clear(), sessionStorage.clear()));
  }
  // every case in one table, so a failure shows all that went wrong and not only the first
  expect(got).toEqual(want);
});

test('a question shows where it is seen, also asked again, and Back closes it', async ({ page }) => {
  // round 5: «This button has unaccepted changes» came up 200 to 540 px below the screen, and Back pressed the same ‹
  // again without anything to see; «Back to how it came?» was cut at the bottom of the phone
  const tap = async (sel, name) => {
    const h = await page.evaluateHandle(
      ([sel, name]) =>
        [...window.hm.root().querySelectorAll('#root ' + sel)]
          .filter(e => e.getClientRects().length && !e.disabled)
          .find(
            e =>
              !name ||
              (e.textContent + ' ' + (e.title || '') + ' ' + (e.getAttribute('aria-label') || '')).includes(name),
          ),
      [sel, name],
    );
    expect(h.asElement(), sel + ' ' + (name || '')).not.toBeNull();
    await h.asElement().scrollIntoViewIfNeeded();
    await h.asElement().click();
    await page.waitForTimeout(350);
  };
  // whole inside the screen and inside every box around it that cuts what leaves it
  const seen = sel =>
    page.evaluate(sel => {
      const e = [...window.hm.root().querySelectorAll('#root ' + sel)].find(x => x.getClientRects().length);
      if (!e) return 'not there';
      let top = 0,
        bottom = innerHeight;
      for (let n = e.parentElement || e.parentNode.host; n; n = n.parentElement || n.parentNode?.host) {
        const cs = getComputedStyle(n);
        if (cs.overflowY !== 'visible' || cs.overflowX !== 'visible') {
          const b = n.getBoundingClientRect();
          top = Math.max(top, b.top);
          bottom = Math.min(bottom, b.bottom);
        }
      }
      const r = e.getBoundingClientRect();
      return r.top >= top - 1 && r.bottom <= bottom + 1
        ? 'seen'
        : `${Math.round(r.top)}–${Math.round(r.bottom)} in ${Math.round(top)}–${Math.round(bottom)}`;
    }, sel);
  // every box that scrolls back to its top: the question is out of sight again
  const away = sel =>
    page.evaluate(sel => {
      const e = [...window.hm.root().querySelectorAll('#root ' + sel)].find(x => x.getClientRects().length);
      for (let n = e.parentElement || e.parentNode.host; n; n = n.parentElement || n.parentNode?.host)
        if (n.scrollHeight > n.clientHeight) n.scrollTop = 0;
      window.scrollTo(0, 0);
    }, sel);

  await openPanel(page);
  await page.evaluate(() => window.hm.api().go('disenador'));
  await page.waitForTimeout(300);
  await tap('button[title="Edit the button"]');
  await tap('.step-h', 'Look');
  const input = await page.evaluateHandle(() =>
    [...window.hm.root().querySelectorAll('#root .step-b input')].find(e => e.getClientRects().length),
  );
  await input.asElement().click();
  await page.keyboard.type('x');
  await page.waitForTimeout(300);
  await tap('.el-head button', 'Back to the whole control');
  expect.soft(await seen('.leavebar'), 'unaccepted changes').toBe('seen');
  await away('.leavebar');
  await tap('.el-head button', 'Back to the whole control');
  expect.soft(await seen('.leavebar'), 'unaccepted changes, asked again by its ‹').toBe('seen');
  // Back closes the question as its Keep editing does: the piece stays open with its change
  await page.goBack();
  await page.waitForTimeout(500);
  expect
    .soft(
      await page.evaluate(() => ({
        asks: [...window.hm.root().querySelectorAll('#root .leavebar')].some(e => e.getClientRects().length),
        piece: [...window.hm.root().querySelectorAll('#root .el-head')].some(e => e.getClientRects().length),
      })),
      'Back over the question',
    )
    .toEqual({ asks: false, piece: true });

  await page.evaluate(() => (localStorage.clear(), sessionStorage.clear()));
  await openPanel(page);
  await page.evaluate(() => window.hm.api().go('paneles'));
  await page.waitForTimeout(300);
  await tap('button.btn.w', 'Back to how it came');
  expect.soft(await seen('.confirm'), 'Back to how it came?').toBe('seen');
});

test('a question closed without an answer loses nothing: Back, Escape and a tap outside', async ({ page }) => {
  // «There are unsaved changes» has Discard first; closing it used to press it
  await openPanel(page);
  const at = page.url();
  const state = () =>
    page.evaluate(() => ({
      screen: window.hm.api().screen(),
      depth: window.hm.api().navDepth(),
      open: !!window.hm.root().querySelector('.dlg19'),
      discarded: /Changes discarded/.test(window.hm.root().textContent),
    }));
  for (const close of ['back', 'escape', 'outside']) {
    await page.evaluate(() => window.hm.api().recover());
    await expect.poll(state, close).toEqual({ screen: 'uso', depth: 1, open: true, discarded: false });
    if (close === 'back') await page.goBack();
    if (close === 'escape') await page.keyboard.press('Escape');
    if (close === 'outside')
      await page.evaluate(() => {
        const q = window.hm.root().querySelector('.dlg19-back');
        q.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
      });
    await expect.poll(state, close).toEqual({ screen: 'uso', depth: 0, open: false, discarded: false });
    await expect.poll(() => page.url(), close).toBe(at);
  }
});

test('every popover that closes on a tap outside does so in the panel and on Home Assistant’s bar', async ({
  page,
}, info) => {
  test.skip(!!info.project.use.isMobile, 'the side bar of a desktop');
  await openPanel(page);
  await page.evaluate(() => document.documentElement.style.setProperty('--bar', '200px'));
  await page.evaluate(() => window.hm.api().tab('ficha'));
  await expect.poll(() => page.evaluate(() => !!window.hm.screen().querySelector('.f2 .cbtn'))).toBe(true);
  // a screen gets its scroll back in the frame after it is drawn (watchScroll23): a tap before that is on a Ficha that
  // is about to move, and takes the popover out of the window
  await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));
  // an open popover is an entry of the page's history, and closing it goes back one: the browser does that later, so
  // the next tap waits until the page is on the entry of what is open
  const followed = what =>
    expect
      .poll(() => page.evaluate(() => (history.state?.hmDepth ?? 0) - window.hm.api().navDepth()), what + ': history')
      .toBe(0);
  // a spot of the panel where a tap only closes: nothing there to press, and away from what is open
  const calm = away =>
    page.evaluate(away => {
      const R = window.hm.root();
      const skip = away ? R.querySelector(away).getBoundingClientRect() : null;
      for (let y = 120; y < innerHeight - 20; y += 23)
        for (let x = 220; x < innerWidth - 20; x += 31) {
          if (skip && x > skip.left - 30 && x < skip.right + 30 && y > skip.top - 30 && y < skip.bottom + 30) continue;
          const e = R.elementFromPoint(x, y);
          if (e && !e.closest('button, input, select, textarea, label, a, [role], [tabindex], .dd22, .cbtn-w'))
            return { x, y };
        }
      return null;
    }, away);
  const cases = [
    // [what opens it, what opens, a spot inside it that does nothing]
    ['.cbtn', '.cbtn-pop', '.cbtn-pop'],
    ['.dd22 > .dd-cur', '.dd22.open .dd-list', null],
    ['#tedit-chg', '.cpop19', '.cpop19 > b'],
  ];
  for (const [opener, open, inside] of cases) {
    const shown = () => page.evaluate(sel => !!window.hm.root().querySelector(sel), open);
    const press = () =>
      page.evaluate(sel => {
        const t = [...window.hm.root().querySelectorAll(sel)].find(e => e.getClientRects().length);
        t.scrollIntoView({ block: 'center' });
        t.click();
      }, opener);
    if (opener === '#tedit-chg') {
      // the list of changes needs one: a choice in the Ficha's list
      await page.evaluate(() => window.hm.root().querySelector('.dd22 > .dd-cur').click());
      await followed('the list open');
      await page.evaluate(() => window.hm.root().querySelector('.dd22.open .dd-row:not(.on)').click());
      await expect.poll(() => page.evaluate(() => !window.hm.root().querySelector('#tedit-chg').hidden)).toBe(true);
      await followed('the list closed');
    }
    await press();
    await expect.poll(shown, opener).toBe(true);
    await followed(opener);
    if (inside) {
      const r = await page.evaluate(sel => {
        const e = window.hm.root().querySelector(sel);
        const b = e.getBoundingClientRect();
        const x = b.left + 4;
        const y = b.top + 4;
        return { x, y, hit: e.contains(window.hm.root().elementFromPoint(x, y)) };
      }, inside);
      expect(r.hit, opener + ': the tap is inside').toBe(true);
      await page.mouse.click(r.x, r.y);
      expect(await shown(), opener + ' inside').toBe(true);
    }
    const spot = await calm(open);
    expect(spot, opener).not.toBeNull();
    await page.mouse.click(spot.x, spot.y);
    await expect.poll(shown, opener + ' in the panel').toBe(false);
    await followed(opener + ' closed in the panel');
    await press();
    await expect.poll(shown, opener).toBe(true);
    await followed(opener);
    await page.mouse.click(100, 400);
    await expect.poll(shown, opener + ' on HA’s bar').toBe(false);
    await followed(opener + ' closed on HA’s bar');
  }
});

test('after reloading on a step the panel starts on its first entry: each Back is one step', async ({ page }) => {
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  const start = page.url();
  await openPanel(page);
  await page.evaluate(() => window.hm.root().querySelector('#top-gear').click());
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#hm/ajustes');
  // the reload keeps the address and the entry of that step; the panel starts on Uso
  await page.reload();
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(() => window.hm.open({}));
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  const state = () =>
    page.evaluate(() => ({ screen: window.hm.api().screen(), depth: window.hm.api().navDepth(), hash: location.hash }));
  await expect.poll(state).toEqual({ screen: 'uso', depth: 0, hash: '' });
  await page.evaluate(() => window.hm.root().querySelector('#top-edit').click());
  await expect.poll(state).toEqual({ screen: 'ficha', depth: 1, hash: '#hm/ficha' });
  await page.goBack();
  await expect.poll(state).toEqual({ screen: 'uso', depth: 0, hash: '' });
  await expect.poll(() => page.url()).toBe(start);
});

test('a list near the bottom of what scrolls opens upward and stays inside the panel', async ({ page }) => {
  // The panel is shorter than the window, as under a header: what scrolls it ends 600 px above the window's bottom,
  // so a list that measured the window (or stopped at the panel's shadow root) would find room below and open down.
  await page.setViewportSize({ width: page.viewportSize().width, height: 1400 });
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(() => Object.assign(document.getElementById('slot').style, { flex: 'none', height: '800px' }));
  await page.evaluate(() => window.hm.open({}));
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  await page.evaluate(() => window.hm.api().tab('ficha'));
  await page.waitForTimeout(200);
  const placed = await page.evaluate(async () => {
    const dd = [...window.hm.root().querySelectorAll('.dd22')].find(d => d.offsetParent !== null);
    // the nearest box that scrolls, across the panel's shadow root (here, the panel itself)
    let box = dd.parentElement;
    while (box && !/auto|scroll/.test(getComputedStyle(box).overflowY)) box = box.parentElement || box.parentNode?.host;
    const fit = () => {
      const b = box.getBoundingClientRect();
      box.scrollTop += dd.getBoundingClientRect().bottom - (b.bottom - 24);
    };
    fit();
    await new Promise(r => requestAnimationFrame(r));
    fit();
    const before = dd.getBoundingClientRect();
    dd.querySelector('.dd-cur').click();
    await new Promise(r => setTimeout(r, 150));
    const list = dd.querySelector('.dd-list');
    const r = list.getBoundingClientRect();
    const b = box.getBoundingClientRect();
    return {
      outside: box === window.hm.el(),
      windowRoom: innerHeight - before.bottom >= 340,
      up: list.classList.contains('up'),
      inside: r.top >= Math.max(0, b.top) - 1 && r.bottom <= b.bottom + 1,
      above: r.bottom <= dd.getBoundingClientRect().top + 1,
    };
  });
  expect(placed).toEqual({ outside: true, windowRoom: true, up: true, inside: true, above: true });
});

test('a list of When → Do opened at the bottom of what is seen stays whole in sight', async ({ page }) => {
  // round 6: the comparison's routes for «Which device» and «To whom» reached a state where the list fit anyway, so they
  // passed also without fitDrop19. Here a new automation's «Add an action» opens with its button at the bottom of the box
  // that scrolls (this bench has no devices nor people, so those two lists are empty here; the walk in the disposable HA
  // opens them the same way, with the test home)
  await openPanel(page);
  await page.evaluate(() => window.hm.api().go('ajustes'));
  await page.waitForTimeout(300);
  for (const [sel, name] of [
    ['.nbrow', 'When → Do'],
    ['button', 'New automation'],
  ]) {
    await page.evaluate(
      ([sel, name]) =>
        [...window.hm.root().querySelectorAll('#root ' + sel)]
          .find(e => e.getClientRects().length && (e.textContent + ' ' + (e.title || '')).includes(name))
          .click(),
      [sel, name],
    );
    await page.waitForTimeout(400);
  }
  // a short screen (a phone turned, a small window): the list opens down by its own rule, with under 340 px on both
  // sides, and only fitDrop19 keeps it whole
  await page.setViewportSize({ width: page.viewportSize().width, height: 360 });
  await page.waitForTimeout(300);
  const got = await page.evaluate(async () => {
    const R = window.hm.root();
    const cur = () =>
      [...R.querySelectorAll('#root .dd-cur')].find(
        e => e.getClientRects().length && e.textContent.includes('Add an action'),
      );
    // what is seen of an element: the screen, cut by every box around it that cuts what leaves it
    const clip = el => {
      let top = 0,
        bottom = innerHeight;
      for (let n = el.parentElement || el.parentNode.host; n; n = n.parentElement || n.parentNode?.host) {
        const cs = getComputedStyle(n);
        if (cs.overflowY !== 'visible' || cs.overflowX !== 'visible') {
          const b = n.getBoundingClientRect();
          top = Math.max(top, b.top);
          bottom = Math.min(bottom, b.bottom);
        }
      }
      return { top, bottom };
    };
    // a long automation (16 times «At a time»), so «Add an action» can sit at the bottom of what is seen
    for (let i = 0; i < 16; i++) {
      [...R.querySelectorAll('#root .dd-cur')].find(e => e.textContent.includes('Add a when')).click();
      await new Promise(r => setTimeout(r, 60));
      [...R.querySelectorAll('#root .dd-row')].find(e => e.textContent.includes('At a time')).click();
      await new Promise(r => setTimeout(r, 60));
    }
    cur().scrollIntoView({ block: 'end' });
    await new Promise(r => requestAnimationFrame(r));
    const c = cur();
    const low = clip(c).bottom - c.getBoundingClientRect().bottom;
    c.click();
    await new Promise(r => setTimeout(r, 250));
    const el = c.parentElement.querySelector('.dd-list');
    const v = clip(el);
    const r = el.getBoundingClientRect();
    return {
      low: low >= -1 && low <= 60,
      rows: el.querySelectorAll('.dd-row').length,
      seen:
        r.top >= v.top - 1 && r.bottom <= v.bottom + 1
          ? 'whole'
          : `${Math.round(r.top)}–${Math.round(r.bottom)} in ${Math.round(v.top)}–${Math.round(v.bottom)}`,
    };
  });
  expect(got).toEqual({ low: true, rows: 5, seen: 'whole' });
  expect(await caught(page)).toEqual([]);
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

test('the menu button also when the sidebar is hidden for good, and not inside a phone app with its own menu', async ({
  page,
}) => {
  await openPanel(page);
  const menu = () => page.evaluate(() => !!window.hm.root().querySelector('#ha-menu'));
  const hass = patch => page.evaluate(p => (window.hm.el().hass = { ...window.hm.el().hass, ...p }), patch);
  expect(await menu()).toBe(false);
  // Profile › «Always hide the sidebar» on a wide screen: HA's own pages show their menu button, so does the panel
  await hass({ dockedSidebar: 'always_hidden' });
  expect(await menu()).toBe(true);
  await hass({ dockedSidebar: 'docked' });
  expect(await menu()).toBe(false);
  // HA's phone app with a menu of its own: no button, as on HA's pages
  await page.evaluate(() => (window.hm.el().narrow = true));
  expect(await menu()).toBe(true);
  await hass({ auth: { external: { config: { hasSidebar: true } } } });
  expect(await menu()).toBe(false);
});

test('a quick tap does not leave the name tip armed: the next tap counts; holding still shows the name', async ({
  page,
}, info) => {
  test.skip(!info.project.use.isMobile, 'a touch screen');
  await openPanel(page);
  const center = sel =>
    page.evaluate(s => {
      const r = window.hm.root().querySelector(s).getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    }, sel);
  const tip = () =>
    page.evaluate(() => {
      const t = window.hm.root().querySelector('.tipbub') || document.querySelector('.tipbub');
      return t ? t.textContent : '';
    });
  // holding the pencil shows its name and does not open the plan
  const cdp = await page.context().newCDPSession(page);
  const pencil = await center('#top-edit');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [pencil] });
  await page.waitForTimeout(700);
  expect(await tip()).toBe('Edit the plan');
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await page.waitForTimeout(1100);
  expect(await page.evaluate(() => window.hm.api().screen())).toBe('uso');
  expect(await tip()).toBe('');
  // a quick tap on the gear (it has a name): it opens Ajustes, and no name shows afterwards
  const gear = await center('#top-gear');
  await page.touchscreen.tap(gear.x, gear.y);
  await expect.poll(() => page.evaluate(() => window.hm.api().screen())).toBe('ajustes');
  await page.waitForTimeout(700);
  expect(await tip()).toBe('');
  // the next tap, on a button with no name, is not lost
  const home = await center('#top-home');
  await page.touchscreen.tap(home.x, home.y);
  await expect.poll(() => page.evaluate(() => !!window.hm.root().querySelector('.hpop19'))).toBe(true);
});
