import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { test } from '../browser/local-test.mjs';
import { block } from '../fixtures/app-schema/make.mjs';
import { demoWorld } from './demo-world.mjs';

// The server's timers in Paneles' «Use» and in Ajustes (docs/hm-ui-model.md, «Timers»): one runs because the server has
// it, is cancelled because the server says so, and what came of it is what the server tells. All of it is invented:
// hm-ui-server.js, by the page's own clock.
const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
const LIVE = { saving: true, orders: true };
const MINUTE = 60_000;
const key = (symbol, k, minutes) => ({ minutes, action: { do: 'key', symbol, key: k } });

async function open(page, { lang = 'en', config = LIVE, shortcuts, edit, set = {} } = {}) {
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
  const world = demoWorld();
  world.home.panels.now.blocks = [
    block('b-timers', 'timers', {
      shortcuts: shortcuts ?? [key('lounge-ac', 'off', 20), key('desk-light', 'power', 90)],
    }),
  ];
  edit?.(world);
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
/** Paneles' Now, being used. */
async function paneles(page, root, lang = 'en') {
  await page.evaluate(() => window.hm.api().tab('paneles'));
  const name = lang === 'en' ? 'Use' : 'Usar';
  await root.locator('.pan19 .modebar').getByRole('radio', { name }).click();
  return { body: root.locator('.pan19 .pf-body'), toast: root.locator('.pan19 .toast') };
}
async function ajustes(page, root, name = 'Automations') {
  await page.evaluate(() => window.hm.api().tab('ajustes'));
  const nav = root.locator('.nbrow', { hasText: name }).first();
  if (await nav.count()) await nav.click();
  return { at: root.locator('.aj19'), toast: root.locator('.aj-toast') };
}
const orders = page => page.evaluate(() => window.hm.server.orders.splice(0));
/** Every message that asks for a timer. */
const asked = page =>
  page.evaluate(() =>
    window.hm.devices[0].connection.messages
      .filter(m => /timers\/(start|cancel)$/.test(m.type))
      .map(({ id: _id, ...m }) => m),
  );
const set = (page, values) => page.evaluate(given => void Object.assign(window.hm.server, given), values);
const server = (page, method, ...args) =>
  page.evaluate(([m, given]) => void window.hm.server[m](...given), [method, args]);
const chip = (body, text) => body.locator('.tq-chip', { hasText: text });
const rows = at => at.locator('.tmr');

test('a shortcut runs once the server has it, and at its moment the server says that it was sent', async ({ page }) => {
  const { root, errors } = await open(page);
  const { body, toast } = await paneles(page, root);
  await expect(body.locator('.tq-chip small')).toHaveText(['Turn off', 'Turn on']);
  await expect(rows(body)).toHaveCount(0);
  // while the server has not answered nothing runs
  await page.evaluate(() => void (window.free = window.hm.devices[0].connection.hold('homemanager/timers/start')));
  await chip(body, '20 min').click();
  await expect(chip(body, '20 min')).toBeDisabled();
  await expect(chip(body, '20 min')).toContainText('Sending…');
  await expect(rows(body)).toHaveCount(0);
  await page.evaluate(() => window.free());
  await expect(toast).toHaveText('Lounge AC › Turn off · Running on the server');
  await expect(rows(body)).toHaveCount(1);
  await expect(rows(body)).toContainText('Lounge AC › Turn off');
  await expect(rows(body).locator('.sub')).toHaveText(/^in (20:00|19:5\d)$/);
  expect(await asked(page)).toEqual([
    { type: 'homemanager/timers/start', entity_id: 'climate.lounge_ac', service: 'turn_off', minutes: 20 },
  ]);
  expect(await orders(page)).toEqual([]);

  // its moment: on its way, then sent. What the device did is only what Home Assistant reports of it
  await set(page, { dueTakes: 5000, obeys: false });
  await page.clock.fastForward(20 * MINUTE);
  await expect(rows(body).locator('.sub')).toHaveText('Sending…');
  await expect(rows(body).getByRole('button')).toHaveCount(0);
  await page.clock.fastForward(5000);
  await expect(rows(body).locator('.sub')).toHaveText('It was sent');
  expect(await orders(page)).toEqual([['climate.lounge_ac', 'turn_off']]);
  expect(await page.evaluate(() => window.hm.server.ha.states['climate.lounge_ac'].state)).toBe('cool');
  await expect(body).not.toContainText(/Confirmed|Done/);
  await page.clock.fastForward(MINUTE);
  await expect(rows(body)).toHaveCount(0);
  expect((await asked(page)).length).toBe(1);
  expect(errors).toEqual([]);
});

test('cancelling waits for the server, and one that already went is not said to be cancelled', async ({ page }) => {
  const { root, errors } = await open(page);
  const { body, toast } = await paneles(page, root);
  await chip(body, '20 min').click();
  await chip(body, '1 h 30').click();
  await expect(rows(body)).toHaveCount(2);
  const cancel = name => rows(body).getByRole('button', { name: `Cancel timer · ${name}` });

  await page.evaluate(() => void (window.free = window.hm.devices[0].connection.hold('homemanager/timers/cancel')));
  await cancel('Lounge AC').click();
  await expect(rows(body).first().locator('.sub')).toHaveText('Cancelling…');
  await expect(cancel('Lounge AC')).toBeDisabled();
  await page.evaluate(() => window.free());
  await expect(toast).toHaveText('Cancelled');
  await expect(rows(body)).toHaveCount(1);

  // refused: it runs on
  await set(page, { timerFates: ['unauthorized'] });
  await cancel('Desk light').click();
  await expect(toast).toHaveText('Not allowed');
  await expect(rows(body)).toHaveCount(1);
  await expect(rows(body).locator('.sub')).toHaveText(/^in /);
  // another device cancelled it a moment before
  await set(page, { timerFates: ['unknown_timer'] });
  await cancel('Desk light').click();
  await expect(toast).toHaveText('It was no longer running');
  await page.clock.fastForward(3 * 60 * MINUTE);
  expect(await orders(page)).toEqual([['rf:desk-light', 'light-on']]);
  expect(errors).toEqual([]);
});

test('what the server does not do is told with its reason, and none is started twice', async ({ page }) => {
  const { root, errors } = await open(page, { shortcuts: [key('office-ac', 'off', 5), key('den-ac', 'off', 5)] });
  const { body, toast } = await paneles(page, root);
  const first = body.locator('.tq-chip').first();
  for (const [fate, says] of [
    ['too_many_timers', 'Too many are running already'],
    ['timers_unavailable', 'The server could not save it'],
    ['invalid_timer', 'The server did not take it'],
  ]) {
    await set(page, { timerFates: [fate] });
    await first.click();
    await expect(toast).toHaveText(`Office AC › Turn off · ${says}`);
    await expect(rows(body)).toHaveCount(0);
  }
  // a remote with only a toggle that nobody can read: never blindly, so it is not even asked for
  await body.locator('.tq-chip').nth(1).click();
  await expect(toast).toHaveText('There is no button or action for that');
  expect((await asked(page)).length).toBe(3);

  await first.click();
  await expect(rows(body)).toHaveCount(1);
  await set(page, { dueFails: 'transmitter_offline' });
  await page.clock.fastForward(5 * MINUTE);
  await expect(rows(body).locator('.sub')).toHaveText('The emitter does not answer');
  expect(await orders(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('its answer lost: it is not known, and the list says whether it runs; reloaded, nothing old stays', async ({
  page,
}) => {
  const { root, errors } = await open(page);
  const { body, toast } = await paneles(page, root);
  await set(page, { timerFates: ['lost'] });
  await chip(body, '20 min').click();
  await expect(toast).toHaveText('Lounge AC › Turn off · It may not have arrived');
  await expect(body).toContainText('No data');
  await expect(rows(body)).toHaveCount(0);
  await chip(body, '20 min').click();
  await expect(toast).toHaveText('No connection, not sent');
  await page.evaluate(() => window.hm.devices[0].connection.restore());
  await expect(rows(body)).toHaveCount(1);
  expect((await asked(page)).length).toBe(1);

  // HomeManager reloads: what it said may no longer hold
  await server(page, 'unload');
  await expect(rows(body)).toHaveCount(0);
  await expect(body).toContainText('No data');
  await chip(body, '1 h 30').click();
  await expect(toast).toHaveText('Desk light › Turn on · HomeManager is not loaded');
  await server(page, 'load');
  await page.clock.fastForward(MINUTE);
  await expect(rows(body)).toHaveCount(1);
  await expect(rows(body)).toContainText('Lounge AC › Turn off');
  expect(errors).toEqual([]);
});

test('Ajustes starts one with what the device can do, and shows the ones of the whole server', async ({ page }) => {
  const { root, errors } = await open(page);
  const { at, toast } = await ajustes(page, root);
  await expect(at).toContainText('Timers · 0');
  await expect(at).toContainText('None running');
  await at.getByRole('button', { name: 'New timer' }).click();
  const form = at.locator('.card.pad');
  await expect(form).toContainText('Reading lamp');
  // only the devices that a timer can move, and only the keys that it can press
  await form.getByRole('button', { name: 'Device' }).click();
  const options = root.locator('.dd22-pop, .drop22, [role="listbox"]').last();
  await expect(options).toContainText('Lounge AC');
  await expect(options).not.toContainText(/Fridge|Herb pot|Back door/);
  await options.getByText('Lounge AC', { exact: true }).click();
  await set(page, { timerFates: ['not_loaded'] });
  await form.getByRole('button', { name: 'Start' }).click();
  await expect(toast).toContainText('HomeManager is not loaded');
  await expect(form).toBeVisible();
  await form.getByRole('button', { name: 'Start' }).click();
  await expect(toast).toContainText('Lounge AC › Turn off · Running on the server');
  await expect(form).toHaveCount(0);
  await expect(at).toContainText('Timers · 1');
  await expect(rows(at)).toContainText('Lounge AC › Turn off');

  // one that another program started, of something that is no symbol here
  await server(page, 'startTimer', { entity_id: 'scene.evening', service: 'turn_on', minutes: 5 });
  await expect(at).toContainText('Timers · 2');
  await expect(rows(at).first()).toContainText('› Activate');
  await rows(at).first().getByRole('button').click();
  await expect(toast).toContainText('Cancelled');
  await expect(rows(at)).toHaveCount(1);
  // nothing of this is a change of the home
  await expect(root.locator('#tedit-chg')).toBeHidden();
  expect(errors).toEqual([]);
});

test('without the orders the timers are only read; editing a panel starts none', async ({ page }) => {
  const { root, errors } = await open(page, { config: { saving: true } });
  await server(page, 'startTimer', { entity_id: 'light.reading_lamp', service: 'turn_off', minutes: 5 });
  const { body, toast } = await paneles(page, root);
  await expect(rows(body)).toContainText('Reading lamp › Turn off');
  await chip(body, '20 min').click();
  await expect(toast).toHaveText('Nothing is sent yet');
  await rows(body).getByRole('button').click();
  await expect(toast).toHaveText('Nothing is sent yet');
  await expect(rows(body)).toHaveCount(1);
  await root.locator('.pan19 .modebar').getByRole('radio', { name: 'Edit' }).click();
  await expect(rows(body)).toHaveCount(0);
  await chip(body, '20 min').press('Enter');
  expect(await asked(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('in Spanish on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  const { root, errors } = await open(page, { lang: 'es', shortcuts: [key('office-ac', 'off', 1)] });
  const { body, toast } = await paneles(page, root, 'es');
  await body.locator('.tq-chip').first().click();
  await expect(toast).toHaveText('Office AC › Apagar · En marcha en el servidor');
  await expect(rows(body).locator('.sub')).toHaveText(/^en (1:00|0:5\d)$/);
  await page.clock.fastForward(MINUTE);
  await expect(rows(body).locator('.sub')).toHaveText('Se envió');
  const { at } = await ajustes(page, root, 'Automatizaciones');
  await expect(at).toContainText('Temporizadores · 0');
  await expect(rows(at).locator('.sub')).toHaveText('Se envió');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
