import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// A new alert in Ajustes › Alerts for a reading that no symbol of the home has (stage 3). It named the home's first
// symbol, so accepting it without looking would have saved a rule of another device. It starts without a device, and
// it cannot be accepted until one is chosen. The document is read back through the two screens drawn from its rules:
// Alerts, left and opened again, and the Ficha of the device.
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

test('an alert for a reading no symbol has starts without a device and waits for one', async ({ page }) => {
  const world = demoWorld();
  expect(world.home.symbols.flatMap(s => s.readings.map(r => r.id))).not.toContain('leak');
  const { root, errors } = await openAlerts(page, world);
  const { row, device, done } = await newAlert(root, 'Water leaks');
  await expect(device).toHaveValue('');
  await expect(device.locator('option:checked')).toHaveText('Choose…');
  await expect(row.locator('.tbtn small')).not.toContainText(world.home.symbols[0].name);
  await expect(done).toBeDisabled();
  await expect(done).toHaveAttribute('title', 'Choose a device');
  await expect(row).not.toContainText('Choose a device');
  await device.selectOption('fern');
  await expect(done).toBeEnabled();
  await expect(done).not.toHaveAttribute('title');
  await expect(device.locator('option')).toHaveCount(world.home.symbols.length);
  expect(errors).toEqual([]);
});

test('left without a device, the alert does not reach the document', async ({ page }) => {
  const world = demoWorld();
  const { root, errors } = await openAlerts(page, world);
  const { row } = await newAlert(root, 'Water leaks');
  await row.locator('.tbtn').click();
  await expect(rowNamed(root, 'New alert')).toHaveCount(1);
  await root.getByRole('button', { name: 'Back', exact: true }).first().click();
  await root.locator('.nbrow', { hasText: 'Alerts' }).click();
  await expect(root.locator('.alrow')).toHaveCount(world.home.alerts.rules.length);
  expect(errors).toEqual([]);
});

// `lounge-ac` is the symbol the Ficha holds from the start, `fern` is one it has not opened yet
for (const id of ['fern', 'lounge-ac'])
  test(`once accepted, the document holds the chosen device: ${id}`, async ({ page }) => {
    const world = demoWorld();
    const name = world.home.symbols.find(s => s.id === id).name;
    const { root, errors } = await openAlerts(page, world);
    const { row, device, done } = await newAlert(root, 'Water leaks');
    await row.getByRole('textbox').first().fill('Leak by the wall');
    await device.selectOption(id);
    await done.click();
    await expect(root.locator('.alrow.open')).toHaveCount(0);

    await root.getByRole('button', { name: 'Back', exact: true }).first().click();
    await expect(root.locator('.alrow')).toHaveCount(0);
    await root.locator('.nbrow', { hasText: 'Alerts' }).click();
    await expect(root.locator('.alrow')).toHaveCount(world.home.alerts.rules.length + 1);
    const kept = rowNamed(root, 'Leak by the wall');
    await expect(kept.locator('.tbtn small')).toHaveText(`${name} · = Open · 10 min`);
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
      const alert = root.locator('.f2:not(.cp2) .item-hb', { hasText: 'Leak by the wall' });
      await expect(alert).toHaveCount(count);
      if (count) await expect(alert.locator('.sub')).toHaveText('leak = Open · 10 min');
    }
    expect(errors).toEqual([]);
  });

test('an alert for a reading some symbol has still proposes that symbol', async ({ page }) => {
  const { root, errors } = await openAlerts(page, demoWorld());
  const { device, done } = await newAlert(root, 'Battery');
  await expect(device).toHaveValue('vacuum');
  await expect(done).toBeEnabled();
  expect(errors).toEqual([]);
});
