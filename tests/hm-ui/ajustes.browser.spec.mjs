import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// Ajustes on the demo home (PLAN §6 «Etapa 2», line A). The mini plan draws the home's background, the names of
// its spaces with a zone and its symbols; the room button is the first space with a zone; «Espacios» lists the
// home's spaces with their Home Assistant area, from `ha.areas`; the backgrounds are the home's, each with its image.
async function openAjustes(page, world) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.open(o), { world });
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  await page.evaluate(() => window.hm.api().tab('ajustes'));
  const root = page.locator('homemanager-test');
  await expect(root.locator('.root [data-hm-plan-bg]')).toHaveCount(2);
  return { root, errors };
}

test('the mini plan draws the home: its background, its spaces and its symbols', async ({ page }) => {
  const world = demoWorld();
  const { root, errors } = await openAjustes(page, world);
  const zoned = world.home.spaces.filter(s => s.zone).map(s => s.name);
  expect(zoned).toEqual(['Lounge', 'Office', 'Den', 'Kitchen', 'Hall']);
  await expect(root.locator('.root .room')).toHaveText(zoned);
  await expect(root.locator('.root [style*="var(--sym)"]')).toHaveCount(world.home.symbols.length);
  await expect(root.getByRole('button', { name: 'Lounge', exact: true })).toBeVisible();
  expect(errors).toEqual([]);
});

test('Spaces lists the home spaces with their Home Assistant area, and Backgrounds the home backgrounds', async ({
  page,
}) => {
  const world = demoWorld();
  world.ha.areas = {
    lounge: { name: 'Lounge' },
    office: { name: 'Office' },
    kitchen: { name: 'Kitchen' },
    garage: { name: 'Garage' },
  };
  const { root, errors } = await openAjustes(page, world);
  await root.getByRole('button', { name: 'Plan and spaces' }).click();
  const rows = root.locator('.aj19 .harea');
  await expect(rows).toHaveCount(world.home.spaces.length);
  await expect(rows.first()).toContainText('Lounge');
  await expect(rows.first().locator('select')).toHaveValue('lounge');
  await expect(rows.nth(2).locator('select')).toHaveValue('');
  await expect(rows.first().locator('select option')).toHaveText([
    'No area',
    'Lounge',
    'Office',
    'Kitchen',
    'Garage',
    '+ Create «Lounge»',
  ]);
  const sets = root.locator('.aj19 .set19:not(.add) .set-n b');
  await expect(sets).toHaveText(world.home.plan.backgrounds.map(b => b.name));
  await expect(root.locator('.aj19 .set19.on .set-n b')).toHaveText(
    world.home.plan.backgrounds.find(b => b.id === world.home.plan.active).name,
  );
  await expect(root.locator('.aj19 .set19.on .set-th img.pthumb')).toHaveCount(2);
  expect(errors).toEqual([]);
});

// Alerts lists the home's rules, one list with the Fichas (docs/app-schema.md «Alerts»), and a new alert names a
// symbol of the home that offers that reading: it named the mockup's `sensor`, and the list fell over on a home
// without one.
test("Alerts lists the home's rules, and a new alert names a symbol of the home", async ({ page }) => {
  const world = demoWorld();
  const { root, errors } = await openAjustes(page, world);
  await root.locator('.nbrow', { hasText: 'Alerts' }).click();
  const rows = root.locator('.alrow .tbtn b');
  // grouped by what they watch, so in another order than the home's
  const names = async () => (await rows.allTextContents()).sort();
  await expect.poll(names).toEqual(world.home.alerts.rules.map(r => r.name).sort());
  await root.getByRole('button', { name: 'New alert' }).click();
  await root.locator('.gtiles .gtile', { hasText: 'Temperature' }).click();
  await expect(rows).toHaveCount(world.home.alerts.rules.length + 1);
  await expect(root.locator('.alrow.open select.sel').first()).toHaveValue('lounge-ac');
  expect(errors).toEqual([]);
});
