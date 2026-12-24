import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// The device of a new alert in Ajustes › Alerts (stage 3). For a reading that no symbol of the home has it named the
// home's first symbol, so accepting it without looking would have saved a rule of another device, and one the
// document refuses. Those kinds of alert are now off, with the reason in their hover name. The document is read back
// through the two screens drawn from its rules: Alerts, left and opened again, and the Ficha of the device.
async function openAlerts(page, world) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.open(o), { world });
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  await page.evaluate(() => window.hm.api().tab('ajustes'));
  const root = page.locator('homemanager-test');
  await root.locator('.nbrow', { hasText: 'Alerts' }).click();
  return { root, errors };
}

async function newAlert(root, what) {
  await root.getByRole('button', { name: 'New alert' }).click();
  await root.locator('.gtiles .gtile', { hasText: what }).click();
  const row = root.locator('.alrow.open');
  return { row, device: row.locator('select.sel').first(), done: row.getByRole('button', { name: 'Done' }) };
}

const rowNamed = (root, name) => root.locator('.alrow', { has: root.page().locator('.tbtn b', { hasText: name }) });

const KINDS = ['Doors and windows', 'Temperature', 'Humidity', 'Power use', 'Battery', 'Water leaks'];

// The kinds that are off, by their name and their reason
const off = root =>
  root
    .locator('.gtiles .gtile:disabled')
    .evaluateAll(tiles => tiles.map(t => [t.textContent, t.getAttribute('title')]));

test('a kind of alert no device can report is off, and says why on hover', async ({ page }) => {
  const world = demoWorld();
  expect(world.home.symbols.flatMap(s => s.readings.map(r => r.id))).not.toContain('leak');
  const { root, errors } = await openAlerts(page, world);
  await root.getByRole('button', { name: 'New alert' }).click();
  const tiles = root.locator('.gtiles .gtile');
  await expect(tiles).toHaveText(KINDS);
  expect(await off(root)).toEqual([['Water leaks', 'No device reports this']]);
  await expect(tiles.last()).toHaveCSS('opacity', '0.45');
  await tiles.last().click({ force: true });
  await expect(root.locator('.alrow')).toHaveCount(world.home.alerts.rules.length);
  await expect(tiles).toHaveCount(KINDS.length);
  expect(errors).toEqual([]);
});

test('it follows the home: on with a device that reports it, off without one', async ({ page }) => {
  const world = demoWorld();
  const symbol = id => world.home.symbols.find(s => s.id === id);
  symbol('boiler').readings.push({ id: 'leak', entity: 'binary_sensor.boiler_leak', attribute: '' });
  symbol('vacuum').readings = symbol('vacuum').readings.filter(r => r.id !== 'battery');
  const { root, errors } = await openAlerts(page, world);
  await root.getByRole('button', { name: 'New alert' }).click();
  await expect(root.locator('.gtiles .gtile')).toHaveText(KINDS);
  expect(await off(root)).toEqual([['Battery', 'No device reports this']]);
  await root.locator('.gtiles .gtile', { hasText: 'Water leaks' }).click();
  await expect(root.locator('.alrow.open select.sel').first()).toHaveValue('boiler');
  expect(errors).toEqual([]);
});

test('a new alert that is not accepted does not reach the document', async ({ page }) => {
  const world = demoWorld();
  const { root, errors } = await openAlerts(page, world);
  const { row } = await newAlert(root, 'Temperature');
  await row.locator('.tbtn').click();
  await expect(rowNamed(root, 'New alert')).toHaveCount(1);
  await root.getByRole('button', { name: 'Back', exact: true }).first().click();
  await root.locator('.nbrow', { hasText: 'Alerts' }).click();
  await expect(root.locator('.alrow')).toHaveCount(world.home.alerts.rules.length);
  expect(errors).toEqual([]);
});

// the document refuses an alert whose device lacks the reading, and with it the save of the whole home
test('the device menu lets only those with the reading be chosen, in a new alert and in a saved one', async ({
  page,
}) => {
  const world = demoWorld();
  const { root, errors } = await openAlerts(page, world);
  const without = reading => world.home.symbols.filter(s => !s.readings.some(r => r.id === reading)).map(s => s.id);
  const shut = select => select.locator('option:disabled').evaluateAll(l => l.map(o => o.value).filter(Boolean));
  const { row, device } = await newAlert(root, 'Temperature');
  expect(without('temperature')).toContain('fern');
  expect((await shut(device)).sort()).toEqual(without('temperature').sort());
  await row.locator('.tbtn').click();
  const saved = world.home.alerts.rules[0];
  const kept = rowNamed(root, saved.name);
  await kept.locator('.tbtn').click();
  expect((await shut(kept.locator('select.sel').first())).sort()).toEqual(without(saved.source.reading).sort());
  expect(errors).toEqual([]);
});

// `lounge-ac` is the symbol the Ficha holds from the start and the one proposed; `freezer` is one it has not opened yet
for (const [id, reading] of [
  ['lounge-ac', 'Temperature'],
  ['freezer', 'temperature'],
])
  test(`once accepted, the document holds the chosen device: ${id}`, async ({ page }) => {
    const world = demoWorld();
    const name = world.home.symbols.find(s => s.id === id).name;
    const { root, errors } = await openAlerts(page, world);
    const { row, device, done } = await newAlert(root, 'Temperature');
    await expect(device).toHaveValue('lounge-ac');
    await row.getByRole('textbox').first().fill('Too warm here');
    await device.selectOption(id);
    await done.click();
    await expect(root.locator('.alrow.open')).toHaveCount(0);

    await root.getByRole('button', { name: 'Back', exact: true }).first().click();
    await expect(root.locator('.alrow')).toHaveCount(0);
    await root.locator('.nbrow', { hasText: 'Alerts' }).click();
    await expect(root.locator('.alrow')).toHaveCount(world.home.alerts.rules.length + 1);
    const kept = rowNamed(root, 'Too warm here');
    await expect(kept.locator('.tbtn small')).toHaveText(`${name} · > 0 · 10 min`);
    await kept.locator('.tbtn').click();
    await expect(kept.locator('select.sel').first()).toHaveValue(id);

    // the other rules keep their device
    for (const r of world.home.alerts.rules)
      await expect(rowNamed(root, r.name).locator('.tbtn small')).toContainText(
        world.home.symbols.find(s => s.id === r.symbol).name,
      );

    // and it is one of the alerts of that device's Ficha, and of no other
    for (const [symbol, count] of [
      [id, 1],
      ['back-door', 0],
    ]) {
      await page.evaluate(() => window.hm.api().tab('uso'));
      const other = world.home.symbols.find(s => s.id === symbol).name;
      const sym = root.locator(`.u2 .usym-body[aria-label="${other}"]`);
      await sym.dispatchEvent('pointerdown');
      await sym.dispatchEvent('pointerup');
      await root.getByRole('button', { name: 'Edit symbol' }).click();
      await expect(root.getByRole('textbox', { name: 'Device name' })).toHaveValue(other);
      const head = root.locator('.f2:not(.cp2) .mhb', { hasText: 'Alerts' });
      if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
      const alert = root.locator('.f2:not(.cp2) .item-hb', { hasText: 'Too warm here' });
      await expect(alert).toHaveCount(count);
      if (count) await expect(alert.locator('.sub')).toContainText(`${reading} > 0`);
    }
    expect(errors).toEqual([]);
  });
