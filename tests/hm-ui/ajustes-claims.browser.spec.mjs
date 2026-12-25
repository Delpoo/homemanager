import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// Ajustes tells nothing as done, running or in order that nobody did or checked (docs/hm-ui-model.md, «Ajustes»): what is
// not wired yet says so, changes nothing on the screen, counts no change and sends nothing.
const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
const NOT_YET = 'Does not work yet';

async function open(page, name, { lang = 'en', edit } = {}) {
  const world = demoWorld();
  edit?.(world);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.openReal(o), { world, version, lang, config: { saving: true, orders: true } });
  const root = page.locator('homemanager-test').first();
  await expect(root.locator('.u2 .usym')).toHaveCount(world.home.symbols.length);
  await page.evaluate(() => window.hm.api().tab('ajustes'));
  await root.locator('.nbrow', { hasText: name }).first().click();
  const at = root.locator('.aj19');
  const toast = root.locator('.aj-toast');
  /** Presses it, and gives what it says. */
  const says = async (what, text) => {
    await what.click();
    await expect(toast).toContainText(text);
    await expect(toast).toBeInViewport({ ratio: 1 });
  };
  return { root, at, world, toast, says, errors };
}
/** Every message that is no reading: a save, an order, a timer, a silence. */
const sent = page =>
  page.evaluate(() =>
    window.hm.devices[0].connection.messages
      .map(m => m.type)
      .filter(t => /call_service|press|timer|automation|silence|create|update|delete|save/.test(t)),
  );
const nothingDone = async (page, root, errors) => {
  await expect(root.locator('#tedit-chg b')).toHaveText('0');
  expect(await sent(page)).toEqual([]);
  expect(errors).toEqual([]);
};

test('a timer does not start, and none is said to be running or not', async ({ page }) => {
  const { root, at, says, errors } = await open(page, 'Automations');
  await expect(at).toContainText('Timers · —');
  await expect(at).toContainText('No data');
  await at.getByRole('button', { name: 'New timer' }).click();
  await says(at.getByRole('button', { name: 'Start' }), 'Timers do not work yet');
  await expect(at.locator('.tmr')).toHaveCount(0);
  await expect(at.getByRole('button', { name: 'Start' })).toBeVisible();
  await nothingDone(page, root, errors);
});

test('an automation is a draft: not active, not run, and its conditions say what is known', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
  const { root, at, says, errors } = await open(page, 'Automations', {
    edit: world => {
      world.ha.states['sun.sun'] = { state: 'below_horizon', attributes: {} };
    },
  });
  await says(at.getByRole('button', { name: 'New automation' }), 'Automations do not work here yet');
  const active = at.getByRole('switch', { name: /^Active/ });
  await expect(active).toHaveAttribute('aria-checked', 'false');
  await says(active, 'Automations do not work here yet');
  await expect(active).toHaveAttribute('aria-checked', 'false');

  const add = async (menu, option) => {
    await at.getByRole('button', { name: menu, exact: true }).click();
    await at.getByRole('option', { name: option }).click();
  };
  await add('Add a condition', 'Day or night');
  const led = at.locator('.au-rh .led').first();
  // ten in the morning by this device's clock: only Home Assistant's sun counts
  await expect(led).toHaveAttribute('title', 'True now');
  const sun = async state => {
    await page.evaluate(to => window.hm.server.report('sun.sun', { state: to }), state);
    await page.clock.runFor(1100);
  };
  await sun('above_horizon');
  await expect(led).toHaveAttribute('title', 'False now');
  await sun('unavailable');
  await expect(led).toHaveAttribute('title', 'No data');
  // an entity that nobody has is neither true nor false
  await add('Add a condition', 'A value');
  await expect(at.locator('.au-rh .led').nth(1)).toHaveAttribute('title', 'No data');

  await at.locator('.card').first().getByRole('button', { name: 'History' }).click();
  await expect(at).toContainText('It has not run yet');
  await expect(at).not.toContainText('ran fine');
  await nothingDone(page, root, errors);
});

test('«Home status» does not say that all is good when nobody checked', async ({ page }) => {
  const { root, at, says, errors } = await open(page, 'Home status');
  await expect(at.locator('.hlhero')).toContainText('No data');
  await expect(at.locator('.hl-ring')).toHaveText('—');
  await expect(at).not.toContainText('All good');
  await says(at.getByRole('button', { name: 'Check again' }), NOT_YET);
  await nothingDone(page, root, errors);
});

test('Plan and spaces creates no area, applies nothing and copies nothing', async ({ page }) => {
  const { root, at, says, errors } = await open(page, 'Plan and spaces', {
    edit: world => {
      world.home.spaces[0].area = '';
    },
  });
  const area = at.locator('.harea select').first();
  await expect(area).toHaveValue('');
  await says(at.getByRole('button', { name: 'Create the missing areas in Home Assistant' }), NOT_YET);
  await expect(area).toHaveValue('');
  await area.selectOption('@new');
  await expect(area).toHaveValue('');
  for (const name of ['Edit areas', 'Export', 'Import']) await says(at.getByRole('button', { name }), NOT_YET);
  await at.getByRole('button', { name: 'Review spaces' }).click();
  await expect(at).toContainText('No data');
  await says(at.getByRole('button', { name: 'Apply' }), NOT_YET);
  await expect(at).toContainText('Review spaces');
  await nothingDone(page, root, errors);
});

test('a background that the server does not have is not said to be on the plan', async ({ page }) => {
  const { root, at, toast, errors } = await open(page, 'Plan and spaces');
  const on = at.locator('.set19.on .set-n b');
  const now = await on.textContent();
  await at.locator('.set19.add').click();
  await at.locator('.foot19 .btn.pri').click();
  await expect(toast).toContainText('Not stored on the server yet.');
  await at.locator('.set-b', { hasText: 'New background' }).click();
  await expect(toast).toContainText('Not stored on the server yet.');
  await expect(on).toHaveText(now);
  await nothingDone(page, root, errors);
});

test('a home is not created', async ({ page }) => {
  const { root, at, says, errors } = await open(page, 'Homes');
  const homes = await at.locator('.home19').count();
  await at.locator('.home19.add').click();
  await at.getByRole('textbox').fill('Flat');
  await at.getByRole('button', { name: 'Next' }).click();
  await at.getByRole('button', { name: 'Next' }).click();
  await says(at.getByRole('button', { name: 'Create' }), NOT_YET);
  await at.locator('.foot19 .btn', { hasText: 'Cancel' }).click();
  await expect(at.locator('.home19')).toHaveCount(homes);
  await nothingDone(page, root, errors);
});

test('the view of this device is not said to be saved, in Spanish', async ({ page }) => {
  const { root, says, errors } = await open(page, 'Tamaño y vista inicial', { lang: 'es' });
  await says(root.getByRole('button', { name: 'Sólo en este equipo' }), 'Todavía no funciona');
  await expect(root.locator('.sc-ajustes')).toContainText('Este equipo usa la misma vista');
  await nothingDone(page, root, errors);
});
