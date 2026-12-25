import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { test } from '../browser/local-test.mjs';
import { block } from '../fixtures/app-schema/make.mjs';
import { demoWorld } from './demo-world.mjs';

// Home Assistant's automations in Paneles' «Use» and in Ajustes (docs/hm-ui-model.md, «Automations»): one runs because
// Home Assistant shows it, ended as its own trace says, and was stopped because the server says so. All of it is
// invented: hm-ui-server.js, which answers as a real core does in tests/integration/test_automations.py.
const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
const LIVE = { saving: true, orders: true };
const BLINDS = 'automation.morning_blinds';
const NIGHT = 'automation.night_mode';
const MINUTE = 60_000;

async function open(page, { lang = 'en', config = LIVE, set = {} } = {}) {
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
  const world = demoWorld();
  const blocks = [
    block('b-autos', 'autos', {}),
    block('b-cuts', 'shortcuts', {
      items: [{ name: 'Morning', icon: 'sun', action: { do: 'automation', entity: BLINDS } }],
    }),
  ];
  world.home.panels.now.blocks = blocks;
  world.home.automationsInNow = [BLINDS];
  const { states } = world.ha;
  const say = (id, state, attributes) => (states[id] = { state, attributes: { current: 0, ...attributes } });
  say(BLINDS, 'on', { id: 'blinds', friendly_name: 'Morning blinds', last_triggered: '2026-01-01T07:30:00+00:00' });
  say(NIGHT, 'off', { id: 'night', friendly_name: 'Night mode', last_triggered: null });
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.openReal(o), { world, version, lang, config });
  await page.evaluate(given => void Object.assign(window.hm.server, given), set);
  const root = page.locator('homemanager-test').first();
  await expect(root.locator('.u2 .usym')).toHaveCount(world.home.symbols.length);
  return { root, errors };
}
async function paneles(page, root, lang = 'en') {
  await page.evaluate(() => window.hm.api().tab('paneles'));
  await mode(root, lang === 'en' ? 'Use' : 'Usar');
  const body = root.locator('.pan19 .pf-body');
  return { body, toast: root.locator('.pan19 .toast'), row: body.locator('.aurow') };
}
const mode = (root, name) => root.locator('.pan19 .modebar').getByRole('radio', { name }).click();
async function ajustes(page, root, name = 'Automations') {
  await page.evaluate(() => window.hm.api().tab('ajustes'));
  const nav = root.locator('.nbrow', { hasText: name }).first();
  if (await nav.count()) await nav.click();
  return { at: root.locator('.aj19'), toast: root.locator('.aj-toast') };
}
const set = (page, values) => page.evaluate(given => void Object.assign(window.hm.server, given), values);
const report = (page, entity, given) => page.evaluate(([e, g]) => void window.hm.server.report(e, g), [entity, given]);
const orders = page => page.evaluate(() => window.hm.server.orders.splice(0));
/** Every message that asks something of an automation. */
const asked = page =>
  page.evaluate(() =>
    window.hm.devices[0].connection.messages
      .filter(m => m.type === 'call_service' || m.type === 'homemanager/automations/cancel')
      .map(m => m.service ?? 'cancel'),
  );

test('one runs because Home Assistant shows it, and ends as its trace says', async ({ page }) => {
  const { root, errors } = await open(page, { set: { runTakes: 5 * MINUTE } });
  const { body, toast, row } = await paneles(page, root);
  await expect(row).toHaveCount(1);
  await expect(row).toContainText('Morning blinds');
  await expect(row.locator('.sub')).toHaveText(/^Ran \d\d:\d\d/);
  const run = row.getByRole('button', { name: 'Run now · Morning blinds' });
  await run.click();
  await expect(row.locator('.sub')).toHaveText('Running');
  await expect(toast).toHaveText('Morning blinds · Running');
  // hours if it takes hours: no answer is made up for it
  await page.clock.fastForward(4 * MINUTE);
  await expect(row.locator('.sub')).toHaveText('Running');
  await expect(body).not.toContainText(/finished|fail/);
  await page.clock.fastForward(MINUTE);
  await expect(toast).toHaveText('Morning blinds · It finished');
  await expect(row.locator('.sub')).toHaveText(/^Ran /);
  await expect(row.getByRole('img', { name: 'It finished' })).toBeVisible();
  expect(await orders(page)).toEqual([[BLINDS, 'trigger']]);

  // Home Assistant answers the same when a step fails: only the trace tells
  await set(page, { runTakes: 0, runEnds: 'error' });
  await run.click();
  await expect(toast).toHaveText('Morning blinds · A step failed');
  // and when this person may not read it, that is what is said
  await set(page, { admin: false, runEnds: 'finished' });
  await run.click();
  await expect(toast).toHaveText('Morning blinds · Received, how it ended is not known');
  await set(page, { fates: ['unauthorized'] });
  await run.click();
  await expect(toast).toHaveText('Morning blinds · Not allowed');
  await set(page, { fates: ['lost'] });
  await run.click();
  await expect(toast).toHaveText(/Morning blinds · (It may not have arrived|Received, how it ended is not known)/);
  await run.click();
  await expect(toast).toHaveText('No connection, not sent');
  expect((await asked(page)).length).toBe(5);
  expect(errors).toEqual([]);
});

test('a run is cancelled when the server says it stopped, and the automation stays active', async ({ page }) => {
  const { root, errors } = await open(page, { set: { runTakes: 60 * MINUTE } });
  const { toast, row } = await paneles(page, root);
  const cancel = row.getByRole('button', { name: 'Cancel · Morning blinds' });
  await row.getByRole('button', { name: 'Run now · Morning blinds' }).click();
  await expect(cancel).toBeVisible();
  // refused: it runs on
  await set(page, { fates: ['left_paused'] });
  await cancel.click();
  await expect(toast).toHaveText('Morning blinds · It stopped, but it was left paused');
  await expect(row.locator('.sub')).toHaveText('Running');

  await page.evaluate(
    () => void (window.free = window.hm.devices[0].connection.hold('homemanager/automations/cancel')),
  );
  await cancel.click();
  await expect(cancel).toBeDisabled();
  await expect(row.locator('.sub')).toHaveText('Running');
  await page.evaluate(() => window.free());
  await expect(toast).toHaveText('Morning blinds · Cancelled');
  await expect(row.locator('.sub')).toHaveText(/^Ran /);
  await expect(row.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  expect(await asked(page)).toEqual(['trigger', 'cancel', 'cancel']);

  // one that its own trigger started is stopped just the same
  await report(page, BLINDS, { attributes: { current: 1 } });
  await expect(cancel).toBeVisible();
  await report(page, BLINDS, { attributes: { current: 0 } });
  await expect(cancel).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('it is paused when Home Assistant reports it, and a shortcut says how its own run went', async ({ page }) => {
  const { root, errors } = await open(page);
  const { body, toast, row } = await paneles(page, root);
  const active = row.getByRole('switch');
  await set(page, { obeys: false });
  await active.click();
  await expect(row.getByRole('img', { name: 'Sending…' })).toBeVisible();
  await expect(active).toHaveAttribute('aria-checked', 'true');
  await page.clock.fastForward(MINUTE / 2);
  await expect(toast).toHaveText('Morning blinds · Received, but nothing confirmed it');
  await expect(active).toHaveAttribute('aria-checked', 'true');
  await set(page, { obeys: true });
  await active.click();
  await expect(toast).toHaveText('Morning blinds · Paused');
  await expect(active).toHaveAttribute('aria-checked', 'false');
  expect(await orders(page)).toEqual([
    [BLINDS, 'turn_off', { stop_actions: false }],
    [BLINDS, 'turn_off', { stop_actions: false }],
  ]);

  const cut = body.locator('.scut', { hasText: 'Morning' });
  await cut.click();
  await expect(toast).toHaveText('Morning · It finished');
  await expect(cut.getByRole('img', { name: 'It finished' })).toBeVisible();
  // away: nothing is known of it and nothing is asked
  await report(page, BLINDS, { state: 'unavailable' });
  await expect(row.locator('.sub')).toHaveText('No data');
  await expect(row.getByRole('button')).toBeDisabled();
  await cut.click();
  await expect(toast).toHaveText('Home Assistant does not have it available');
  expect((await asked(page)).length).toBe(3);
  expect(errors).toEqual([]);
});

test('Ajustes lists Home Assistant’s with their history and how they are written, and stars them in the home', async ({
  page,
}) => {
  const { root, errors } = await open(page, {
    set: { configs: { [NIGHT]: { alias: 'Night mode', triggers: [{ trigger: 'time', at: '23:00:00' }] } } },
  });
  const { at, toast } = await ajustes(page, root);
  await expect(at).toContainText('Automations · 2');
  const night = at.locator('.alrow', { hasText: 'Night mode' });
  await expect(night.locator('.t small')).toHaveText('It has not run yet');
  await night.locator('.tbtn').click();
  await night.getByRole('button', { name: 'History' }).click();
  await expect(night.locator('.tl-row')).toHaveText('No runs kept');
  await set(page, { runEnds: 'error' });
  await night.getByRole('button', { name: 'Run now · Night mode' }).click();
  await expect(toast).toContainText('Night mode · A step failed');
  await expect(night.locator('.tl-row')).toHaveCount(1);
  await expect(night.locator('.tl-row .vchip')).toHaveText('A step failed');
  await night.getByRole('button', { name: 'How it is in Home Assistant' }).click();
  await expect(night.locator('pre')).toContainText(/at: .?23:00:00/);
  // it is not in the file of Home Assistant's own editor, so it is not changed from here (automation-editor.browser.spec.mjs)
  await night.getByRole('button', { name: 'Delete automation' }).click();
  await expect(toast).toContainText('It is edited in Home Assistant');
  await expect(at).toContainText('Automations · 2');

  // the star is the home's: a change to save, and there in Paneles
  await expect(root.locator('#tedit-chg')).toBeHidden();
  await night.getByRole('switch', { name: 'Button in Now' }).click();
  await expect(night.getByRole('switch', { name: 'Button in Now' })).toHaveAttribute('aria-checked', 'true');
  await expect(root.locator('#tedit-chg')).toBeVisible();
  const { row } = await paneles(page, root);
  await expect(row.locator('b')).toHaveText(['Morning blinds', 'Night mode']);
  expect(await orders(page)).toEqual([[NIGHT, 'trigger']]);
  expect(errors).toEqual([]);
});

test('without the orders they are only read, and editing a panel runs none', async ({ page }) => {
  const { root, errors } = await open(page, { config: { saving: true } });
  const { body, toast, row } = await paneles(page, root);
  await row.getByRole('button', { name: 'Run now · Morning blinds' }).click();
  await expect(toast).toHaveText('Nothing is sent yet');
  await row.getByRole('switch').click();
  await expect(row.getByRole('switch')).toHaveAttribute('aria-checked', 'true');
  await body.locator('.scut').click();
  await mode(root, 'Edit');
  await row.getByRole('button').press('Enter');
  await body.locator('.scut').press('Enter');
  await row.getByRole('switch').press('Enter');
  expect(await asked(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('in Spanish on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  const { root, errors } = await open(page, { lang: 'es', set: { runTakes: MINUTE } });
  const { toast, row } = await paneles(page, root, 'es');
  await row.getByRole('button', { name: 'Correr ahora · Morning blinds' }).click();
  await expect(row.locator('.sub')).toHaveText('Corriendo');
  await row.getByRole('button', { name: 'Cancelar · Morning blinds' }).click();
  await expect(toast).toHaveText('Morning blinds · Cancelada');
  const { at } = await ajustes(page, root, 'Automatizaciones');
  await at.locator('.tbtn', { hasText: 'Morning blinds' }).click();
  await at.getByRole('button', { name: 'Historial' }).click();
  await expect(at.locator('.tl-row .vchip')).toHaveText('Cancelada');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
