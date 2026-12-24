import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// The plan (PLAN §6 «Etapa 2», line P): the home's background is its own picture, placed by the model in plan
// pixels, and each symbol sits at its share of the plan on that picture, whatever the width and the zoom. The
// picture follows the theme, and a focused symbol never scrolls the plan. Uso, the Ficha, Controles and Ajustes all
// draw it, with the same background.
const WORLD = demoWorld();
const BG = WORLD.home.plan.backgrounds.find(b => b.id === WORLD.home.plan.active);
const WIDTHS = [400, 900, 1024, 1280];

async function openUso(page, opts = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.open(o), { ...opts, world: WORLD });
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  await page.evaluate(() => window.hm.api().tab('uso'));
  await page.waitForFunction(() =>
    [...window.hm.root().querySelectorAll('.u2 [data-hm-plan-bg]')].some(
      i => i.complete && i.naturalWidth > 0 && getComputedStyle(i).display !== 'none',
    ),
  );
  return errors;
}

// the picture on show, and where each symbol's centre falls on it, as a share of the picture's box
const onPicture = page =>
  page.evaluate(() => {
    const r = window.hm.root();
    const shown = [...r.querySelectorAll('.u2 [data-hm-plan-bg]')].filter(i => getComputedStyle(i).display !== 'none');
    const b = shown[0].getBoundingClientRect();
    const symbols = [...r.querySelectorAll('.u2 .usym')].map(s => {
      const k = s.getBoundingClientRect();
      return {
        name: s.querySelector('.usym-body').getAttribute('aria-label'),
        x: (k.left + k.width / 2 - b.left) / b.width,
        y: (k.top + k.height / 2 - b.top) / b.height,
      };
    });
    return { shown: shown.map(i => i.getAttribute('src')), symbols };
  });

const settle = page => page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(r))));

for (const width of WIDTHS)
  test(`each symbol sits at its place on the home's picture (${width} px, then zoomed in)`, async ({ page }) => {
    await page.setViewportSize({ width, height: 860 });
    const errors = await openUso(page, { narrow: width < 870 });
    expect(BG.fit).toEqual({ scale: 100, x: 0, y: 0, rotate: 0 });
    for (const zoom of [false, true]) {
      if (zoom) {
        await page.evaluate(() => window.hm.root().querySelector('.u2 .uzoom .ub').click());
        await page.waitForTimeout(600);
      }
      await settle(page);
      const { symbols } = await onPicture(page);
      expect(symbols.length).toBe(WORLD.home.symbols.length);
      for (const s of symbols) {
        const at = WORLD.home.symbols.find(x => x.name === s.name).position;
        expect(Math.abs(s.x - at.x), `${s.name} across`).toBeLessThan(0.005);
        expect(Math.abs(s.y - at.y), `${s.name} down`).toBeLessThan(0.005);
      }
    }
    expect(await page.evaluate(() => window.hm.caught)).toEqual([]);
    expect(errors).toEqual([]);
  });

for (const dark of [false, true])
  test(`the plan shows the background's ${dark ? 'dark' : 'light'} picture`, async ({ page }) => {
    await openUso(page, { dark });
    const { shown } = await onPicture(page);
    expect(shown).toEqual([WORLD.images[(dark ? BG.dark : BG.light).sha256]]);
  });

test('a focused symbol does not scroll the plan', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 860 });
  await openUso(page, { narrow: true });
  const scrolled = await page.evaluate(async () => {
    const r = window.hm.root();
    const out = [];
    for (const b of r.querySelectorAll('.u2 .usym-body')) {
      b.focus();
      b.scrollIntoView({ block: 'center', inline: 'center' });
      const st = r.querySelector('.u2 .stage');
      out.push(st.scrollLeft + st.scrollTop);
    }
    return out;
  });
  expect(scrolled.every(v => v === 0)).toBe(true);
});

// Every screen that draws the plan draws the home's background, with the picture of the theme (PLAN §6 «Etapa 2»:
// Uso, the Ficha, Controles and Ajustes). A desktop draws the four; a phone's Uso is above.
for (const dark of [false, true])
  for (const screen of ['uso', 'ficha', 'controles', 'ajustes'])
    test(`${screen} draws the home's background with its ${dark ? 'dark' : 'light'} picture`, async ({
      page,
    }, info) => {
      test.skip(!!info.project.use.isMobile, 'the four screens side by side on a desktop');
      const errors = [];
      page.on('pageerror', e => errors.push(String(e.message || e)));
      page.on('console', m => m.type() === 'error' && errors.push(m.text()));
      await page.goto('/tests/browser/fixtures/hm-ui.html');
      await page.waitForFunction(() => window.hm?.ready);
      await page.evaluate(o => window.hm.open(o), { dark, world: WORLD });
      await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
      await page.evaluate(s => window.hm.api().tab(s), screen);
      const shown = () =>
        page.evaluate(() => [
          ...new Set(
            [...window.hm.root().querySelectorAll('#root [data-hm-plan-bg]')]
              .filter(i => i.checkVisibility() && i.complete && i.naturalWidth > 0)
              .map(i => i.getAttribute('src')),
          ),
        ]);
      await expect.poll(shown).toEqual([WORLD.images[(dark ? BG.dark : BG.light).sha256]]);
      expect(await page.evaluate(() => window.hm.caught)).toEqual([]);
      expect(errors).toEqual([]);
    });

// Two symbols of one type in Uso each keep their own state: turning one light off leaves the other as it was
test('two lights in Uso each keep their own state', async ({ page }, info) => {
  test.skip(!!info.project.use.isMobile, 'on a phone the second light is reached by moving the plan');
  const errors = await openUso(page);
  const lights = WORLD.home.symbols.filter(s => s.type === 'light').map(s => s.name);
  expect(lights.length).toBe(2);
  const root = page.locator('homemanager-test');
  const glows = () =>
    page.evaluate(
      names =>
        names.map(n =>
          window.hm
            .root()
            .querySelector(`.u2 .usym-body[aria-label="${n}"]`)
            .closest('.usym')
            .classList.contains('glow'),
        ),
      lights,
    );
  const before = await glows();
  await root.locator(`.u2 .usym-body[aria-label="${lights[0]}"]`).click();
  // a light with a control opens on its Control tab, as the mockup's lamp
  await root.getByRole('tab', { name: 'Screen' }).click();
  await root.locator('button.lamp').click();
  await expect.poll(glows).toEqual([!before[0], before[1]]);
  await root.getByRole('button', { name: 'Back to Now' }).click();
  await root.locator(`.u2 .usym-body[aria-label="${lights[1]}"]`).click();
  // a light with a control opens on its Control tab, as the mockup's lamp
  await root.getByRole('tab', { name: 'Screen' }).click();
  await root.locator('button.lamp').click();
  await expect.poll(glows).toEqual([!before[0], !before[1]]);
  expect(errors).toEqual([]);
});
