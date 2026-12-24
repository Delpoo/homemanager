import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// The icon of a symbol on the plans of the Ficha and Controles is the one Uso draws (stage 3). The product draws six
// types; a symbol of any other (a door, a boiler) had the generic shape in its Ficha, and in Controles the icon of
// the type its control was taken for.
const OWN = ['den-purifier', 'herb-pot', 'main-meter', 'fridge', 'back-door', 'hall-climate', 'boiler', 'side_window'];

async function openUso(page, world) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.open(o), { world });
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  await page.evaluate(() => window.hm.api().tab('uso'));
  return errors;
}

// The icon Uso draws for each symbol, by its name
const inUso = page =>
  page.evaluate(() =>
    Object.fromEntries(
      [...window.hm.root().querySelectorAll('.u2 .usym-body')].map(e => [
        e.getAttribute('aria-label'),
        e.querySelector('svg path').getAttribute('d'),
      ]),
    ),
  );

test("the Ficha draws its symbol with the symbol's own icon", async ({ page }) => {
  const world = demoWorld();
  const errors = await openUso(page, world);
  const icons = await inUso(page);
  const root = page.locator('homemanager-test');
  const ficha = root.locator('.f2:not(.cp2)');
  const names = OWN.map(id => world.home.symbols.find(s => s.id === id).name);
  expect(new Set(names.map(n => icons[n])).size).toBe(names.length);
  for (const name of [...names, 'Lounge AC']) {
    await page.evaluate(() => window.hm.api().tab('uso'));
    const sym = root.locator(`.u2 .usym-body[aria-label="${name}"]`);
    await sym.dispatchEvent('pointerdown');
    await sym.dispatchEvent('pointerup');
    await root.getByRole('button', { name: 'Edit symbol' }).click();
    await expect(root.getByRole('textbox', { name: 'Device name' })).toHaveValue(name);
    await expect(ficha.locator('.stage .sym-at .sym-body svg path').first(), name).toHaveAttribute('d', icons[name]);
  }
  expect(errors).toEqual([]);
});

test("Controles draws a symbol with a learned control with the symbol's own icon", async ({ page }) => {
  const world = demoWorld();
  // no symbol of another type has a learned control in the demo home: each of these gets one of its own
  for (const id of OWN) {
    world.ha.controls[`ir:${id}`] = { ...structuredClone(world.ha.controls['ir:office-ac']), name: `Remote ${id}` };
    world.home.symbols.find(s => s.id === id).controls = [`ir:${id}`];
  }
  const errors = await openUso(page, world);
  const icons = await inUso(page);
  await page.evaluate(() => window.hm.api().tab('controles'));
  const plan = page.locator('homemanager-test .cp2 .stage');
  for (const id of OWN) {
    const name = world.home.symbols.find(s => s.id === id).name;
    await expect(plan.locator(`.btnsym[title="Remote ${id}"] svg path`), name).toHaveAttribute('d', icons[name]);
  }
  await expect(plan.locator('.btnsym[title="lounge-ac"] svg path')).toHaveAttribute('d', icons['Lounge AC']);
  expect(errors).toEqual([]);
});
