import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { test } from '../browser/local-test.mjs';
import { block } from '../fixtures/app-schema/make.mjs';
import { demoWorld } from './demo-world.mjs';

// What Paneles' «Use» says and sends (docs/hm-ui-model.md, «Orders»): the same orders as Uso's. Nothing is told as done
// without its answer or Home Assistant's report. The devices are the stand-in server of hm-ui-server.js.
const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
const LAMP = 'light.reading_lamp';
const LIVE = { saving: true, orders: true };

async function open(page, { lang = 'en', config = LIVE, edit, use = true } = {}) {
  const world = demoWorld();
  edit?.(world);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.openReal(o), { world, version, lang, config });
  const root = page.locator('homemanager-test').first();
  await expect(root.locator('.u2 .usym')).toHaveCount(world.home.symbols.length);
  await page.evaluate(() => window.hm.api().tab('paneles'));
  const body = root.locator('.pan19 .pf-body');
  if (use) await mode(root, lang === 'en' ? 'Use' : 'Usar');
  return { root, body, errors, toast: root.locator('.pan19 .toast') };
}
const mode = (root, name) => root.locator('.pan19 .modebar').getByRole('radio', { name }).click();
async function pickPanel(root, name) {
  await root.locator('.pan19 .ppick .ep-cur').click();
  await root.locator('.pan19 .pptile', { hasText: name }).click();
  await expect(root.locator('.pan19 .ppick .ep-cur')).toContainText(name);
}
const server = (page, method, ...args) =>
  page.evaluate(([m, given]) => void window.hm.server[m](...given), [method, args]);
const set = (page, values) => page.evaluate(given => void Object.assign(window.hm.server, given), values);
/** The orders that reached the server since the last time it was asked. */
const orders = page => page.evaluate(() => window.hm.server.orders.splice(0));
/** Every message that would move something, reached or not: orders and timers. */
const asked = page =>
  page.evaluate(
    () =>
      window.hm.devices[0].connection.messages.filter(m => /^call_service$|remotes\/press$|timer/.test(m.type)).length,
  );
const row = (body, name) => body.locator('.onrow22', { hasText: name });
const rows = body => body.locator('.onrow22 .onr-b .ell');
const mark = (at, name) => at.getByRole('img', { name });
const ON = ['Lounge AC', 'Den TV', 'Reading lamp', 'Ceiling fan', 'Den purifier'];

test('«On now»: a device leaves the list when Home Assistant reports it off, not when it is asked', async ({
  page,
}) => {
  const { body, errors, toast } = await open(page);
  await set(page, { obeys: false });
  await expect(rows(body)).toHaveText(ON);
  await body.getByRole('button', { name: 'Turn off Reading lamp' }).click();
  await expect(toast).toHaveText('Reading lamp · Turn off · Received, not confirmed yet');
  await expect(mark(row(body, 'Reading lamp'), 'Turn off · Received, not confirmed yet')).toBeVisible();
  await expect(rows(body)).toHaveText(ON);
  expect(await orders(page)).toEqual([[LAMP, 'turn_off']]);
  await server(page, 'report', LAMP, { state: 'off' });
  await expect(toast).toHaveText('Reading lamp · Turn off · Confirmed by Home Assistant');
  await expect(rows(body)).toHaveText(ON.filter(n => n !== 'Reading lamp'));
  expect(await asked(page)).toBe(1);
  expect(errors).toEqual([]);
});

test('refused, answer lost, no connection: each says so, the device stays, and nothing goes again', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
  const { body, errors, toast } = await open(page);
  await set(page, { obeys: false, fates: ['home_assistant_error'] });
  const off = body.getByRole('button', { name: 'Turn off Reading lamp' });
  await off.click();
  await expect(toast).toHaveText('Reading lamp · Turn off · It could not be done');
  await off.click();
  await expect(toast).toHaveText('Reading lamp · Turn off · Received, not confirmed yet');
  await page.clock.runFor(31000);
  await expect(mark(row(body, 'Reading lamp'), 'Turn off · Received, but nothing confirmed it')).toBeVisible();
  await expect(rows(body)).toHaveText(ON);
  await page.clock.runFor(120000);
  expect(await asked(page)).toBe(2);
  // the server took it and the connection fell before it could say so
  await set(page, { fates: ['lost'] });
  await off.click();
  await expect(toast).toHaveText('Reading lamp · Turn off · It may not have arrived');
  await off.click();
  await expect(toast).toHaveText('No connection, not sent');
  await expect(rows(body)).toHaveText(ON);
  expect(await asked(page)).toBe(3);
  expect(errors).toEqual([]);
});

test('«Turn all off» counts what is confirmed, what is not and what went wrong', async ({ page }) => {
  const { body, errors, toast } = await open(page);
  // the air's remote is not heard by anything; the television's is refused
  await set(page, { fates: [null, 'transmitter_unavailable'] });
  await body.getByRole('button', { name: 'Turn all off' }).click();
  await expect(toast).toHaveText('Turn all off · 2 confirmed · 2 not confirmed · 1 with a problem');
  expect((await orders(page)).length).toBe(4);
  await expect(rows(body)).toHaveText(['Lounge AC', 'Den TV', 'Ceiling fan']);
  await expect(mark(row(body, 'Den TV'), 'Turn off · The emitter does not answer')).toBeVisible();
  await expect(mark(row(body, 'Lounge AC'), 'Turn off · Received, not confirmed yet')).toBeVisible();
  expect(await asked(page)).toBe(5);
  expect(errors).toEqual([]);
});

test('keys, switches and shortcuts go through the same orders, each to its own device', async ({ page }) => {
  const { body, errors, toast } = await open(page);
  await set(page, { delay: 300 });
  const key = body.locator('.key20', { hasText: 'Cool' });
  await key.click();
  await expect(toast).toHaveText('Lounge AC · Cool · Received, it already was');
  await expect(mark(key, 'Cool · Received, it already was')).toBeVisible();

  const boiler = body.getByRole('switch', { name: 'Boiler' });
  await expect(boiler).toHaveAttribute('aria-checked', 'false');
  await boiler.click();
  await expect(toast).toHaveText('Boiler · Turn on · Received, not confirmed yet');
  await expect(boiler).toHaveAttribute('aria-checked', 'false');
  await expect(toast).toHaveText('Boiler · Turn on · Confirmed by Home Assistant');
  await expect(boiler).toHaveAttribute('aria-checked', 'true');
  // turned off elsewhere: it shows it
  await server(page, 'report', 'switch.boiler', { state: 'off' });
  await expect(boiler).toHaveAttribute('aria-checked', 'false');
  expect(await orders(page)).toEqual([
    ['ir:lounge-ac', 'cool'],
    ['switch.boiler', 'turn_on'],
  ]);

  const cut = name => body.locator('.scut', { hasText: name });
  for (const [name, order] of [
    ['Evening', ['scene.evening', 'turn_on']],
    ['Morning', ['automation.morning_blinds', 'trigger']],
    ['Desk light', ['button.desk_light_rf_on', 'press']],
  ]) {
    await cut(name).click();
    await expect(toast).toHaveText(`${name} · Received, it cannot be confirmed`);
    await expect(mark(cut(name), `${name} · Received, it cannot be confirmed`)).toBeVisible();
    expect(await orders(page)).toEqual([order]);
  }
  await cut('Fan off').click();
  await expect(toast).toHaveText('Ceiling fan · Fan off · Received, not confirmed yet');
  expect(await orders(page)).toEqual([['rf:ceiling-fan', 'fan-off']]);
  expect(errors).toEqual([]);
});

test('timers and automations start nothing here, and what opens nothing does not say it does', async ({ page }) => {
  const { root, body, errors, toast } = await open(page);
  await body.locator('.tq-chip').first().click();
  await expect(toast).toHaveText('Timers do not work yet');
  await body.getByRole('button', { name: 'Other' }).click();
  await body.getByRole('button', { name: 'Start' }).click();
  await expect(body.locator('.tmr')).toHaveCount(0);
  await body.locator('.scut', { hasText: 'Den TV' }).click();
  await expect(toast).toHaveText('Den TV · does not open from here yet');
  // a device with a panel does open
  await row(body, 'Reading lamp').getByRole('button', { name: 'Reading lamp' }).first().click();
  await expect(root.locator('.pan19 .pf-head b')).toHaveText('Reading lamp');
  expect(await asked(page)).toBe(0);
  expect(errors).toEqual([]);
});

test('an alert opens its device’s panel', async ({ page }) => {
  const { root, body, errors } = await open(page);
  await server(page, 'setAlerts', [{ id: 'reading-lamp:left-on', symbol: 'reading-lamp', name: 'Left on' }]);
  await body.locator('.rli', { hasText: 'Reading lamp' }).click();
  await expect(root.locator('.pan19 .pf-head b')).toHaveText('Reading lamp');
  expect(errors).toEqual([]);
});

test('a device’s controls show what Home Assistant reports, and a slider asks once, on release', async ({ page }) => {
  const { root, body, errors, toast } = await open(page);
  await pickPanel(root, 'Light');
  const big = body.locator('.hero-big');
  await expect(big).toHaveText('50 %');
  // it says nothing of its warmth: no number is made up
  await expect(body.locator('.hero-tx .sub')).toHaveText('');
  await expect(body.getByRole('slider', { name: 'Warmth' })).toBeDisabled();
  await set(page, { obeys: false });
  const box = await body.getByRole('slider', { name: 'Brightness' }).boundingBox();
  const y = box.y + box.height / 2;
  await page.mouse.move(box.x + box.width / 2, y);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.8, y, { steps: 8 });
  expect(await asked(page)).toBe(0);
  await page.mouse.up();
  await expect(toast).toHaveText(/^Reading lamp · \d\d % · Received, not confirmed yet$/);
  const [[entity, service, data]] = await orders(page);
  expect([entity, service]).toEqual([LAMP, 'turn_on']);
  expect(await asked(page)).toBe(1);
  await expect(big).toHaveText('50 %');
  await expect(body.getByRole('slider', { name: 'Brightness' })).toHaveValue('50');
  await server(page, 'report', LAMP, { attributes: { brightness: Math.round(data.brightness_pct * 2.55) } });
  await expect(big).toHaveText(`${data.brightness_pct} %`);
  // away: nothing is known, and nothing is shown as if it were
  await server(page, 'report', LAMP, { state: 'unavailable' });
  await expect(big).toHaveText('—');
  await expect(body.locator('.ctl19 .pwr19')).not.toHaveClass(/\bon\b/);
  expect(errors).toEqual([]);
});

test('dragging the window asks for its place once, and the window waits for the blind', async ({ page }) => {
  const { root, body, errors, toast } = await open(page);
  await pickPanel(root, 'Curtain');
  await set(page, { obeys: false });
  const box = await body.locator('.w24').boundingBox();
  const at = f => [box.x + box.width / 2, box.y + box.height * f];
  await page.mouse.move(...at(0.4));
  await page.mouse.down();
  await page.mouse.move(...at(0.7), { steps: 6 });
  expect(await asked(page)).toBe(0);
  await page.mouse.up();
  await expect(toast).toHaveText('Lounge blind · 30 % · Received, not confirmed yet');
  await expect(body.locator('.hero-big')).toHaveText('80 %');
  await server(page, 'report', 'cover.lounge_blind', { attributes: { current_position: 30 } });
  await expect(body.locator('.hero-big')).toHaveText('30 %');
  await expect(toast).toHaveText('Lounge blind · 30 % · Confirmed by Home Assistant');
  expect(await orders(page)).toEqual([['cover.lounge_blind', 'set_cover_position', { position: 30 }]]);
  expect(errors).toEqual([]);
});

test('a purifier’s own switches are its entities, and what it cannot do is said', async ({ page }) => {
  const { root, body, errors, toast } = await open(page);
  await pickPanel(root, 'Purifier');
  const uv = body.getByRole('switch').first();
  await expect(uv).toHaveAttribute('aria-checked', 'true');
  await uv.click();
  await expect(uv).toHaveAttribute('aria-checked', 'false');
  expect(await orders(page)).toEqual([['switch.den_purifier_uv', 'turn_off']]);
  // this one lists no modes
  await body.getByRole('radio', { name: 'Night' }).click();
  await expect(toast).toHaveText('There is no button or action for that');
  await expect(body.getByRole('radio', { name: 'Night' })).toHaveAttribute('aria-checked', 'false');
  expect(await asked(page)).toBe(1);
  expect(errors).toEqual([]);
});

test('an entity nobody has, or one of its attributes, is not a switch', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
  const { body, errors, toast } = await open(page, {
    edit: world => {
      const items = [
        { name: 'Gone', source: { entity: 'switch.gone', attribute: '' }, icon: '' },
        { name: 'Lock', source: { entity: 'fan.den_purifier', attribute: 'child_lock' }, icon: '' },
      ];
      world.home.panels.now.blocks = [block('b-sw', 'switches', { items })];
    },
  });
  await expect(body.locator('.sw19 .sub')).toHaveText(['—', '—']);
  for (const name of ['Gone', 'Lock']) {
    await body.getByRole('switch', { name }).click();
    await expect(toast).toHaveText('There is no button or action for that');
    await page.clock.runFor(2500);
    await expect(toast).toHaveCount(0);
  }
  expect(await asked(page)).toBe(0);
  expect(errors).toEqual([]);
});

test('editing a panel sends nothing, not even by the keyboard', async ({ page }) => {
  const { body, errors, toast } = await open(page, { use: false });
  await body.getByRole('button', { name: 'Turn off Reading lamp' }).press('Enter');
  await body.getByRole('button', { name: 'Turn all off' }).press('Enter');
  await body.locator('.scut').first().press('Enter');
  await body.getByRole('switch', { name: 'Boiler' }).press('Space');
  await expect(toast).toHaveCount(0);
  expect(await asked(page)).toBe(0);
  expect(errors).toEqual([]);
});

test('without the orders nothing is sent and it says so', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
  const { root, body, errors, toast } = await open(page, { config: { saving: true } });
  for (const at of [
    body.getByRole('button', { name: 'Turn off Reading lamp' }),
    body.getByRole('button', { name: 'Turn all off' }),
    body.locator('.key20').first(),
    body.getByRole('switch', { name: 'Boiler' }),
    body.locator('.scut').first(),
  ]) {
    await at.click();
    await expect(toast).toHaveText('Nothing is sent yet');
    await page.clock.runFor(2500);
    await expect(toast).toHaveCount(0);
  }
  await expect(rows(body)).toHaveText(ON);
  await pickPanel(root, 'AC');
  await body.getByRole('button', { name: '+' }).click();
  await expect(toast).toHaveText('Nothing is sent yet');
  await expect(body.locator('.stepper19 b')).toHaveText('23°');
  expect(await asked(page)).toBe(0);
  expect(errors).toEqual([]);
});

test('in Spanish, and the note stays in sight on a phone however far the panel is scrolled', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  const { body, errors, toast } = await open(page, { lang: 'es' });
  await body.locator('.scut', { hasText: 'Evening' }).click();
  await expect(toast).toHaveText('Evening · Recibida, no se puede confirmar');
  await expect(toast).toBeInViewport({ ratio: 1 });
  await body.getByRole('button', { name: 'Apagar todo' }).click();
  await expect(toast).toHaveText('Apagar todo · 2 confirmadas · 3 sin confirmar');
  await expect(toast).toBeInViewport({ ratio: 1 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});
