import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// What Uso sends to the devices (docs/hm-ui-model.md, «Orders»): the sidebar panel with the invented home, whose devices
// are the stand-in server of tests/browser/fixtures/hm-ui-server.js. No Home Assistant is reached and no signal goes out.
const world = demoWorld();
const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
const LAMP = 'light.reading_lamp';

async function open(page, { lang = 'en', config = { saving: true, orders: true } } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.openReal(o), { world, version, lang, config });
  const root = page.locator('homemanager-test').first();
  if (config.saving) await expect(root.locator('.u2 .usym')).toHaveCount(world.home.symbols.length);
  return { root, errors, toast: root.locator('.u2 .toast') };
}
const server = (page, method, ...args) =>
  page.evaluate(([m, given]) => void window.hm.server[m](...given), [method, args]);
const set = (page, values) => page.evaluate(given => void Object.assign(window.hm.server, given), values);
/** The orders that reached the server since the last time it was asked. */
const orders = page => page.evaluate(() => window.hm.server.orders.splice(0));
/** Every message of an order the panel sent, reached or not. */
const asked = page =>
  page.evaluate(
    () =>
      window.hm.devices[0].connection.messages.filter(
        m => m.type === 'call_service' || m.type === 'homemanager/remotes/press',
      ).length,
  );
async function openDevice(root, name, tab = 'Screen') {
  await root.locator(`.u2 .usym-body[aria-label="${name}"]`).press('Enter');
  const tabs = root.getByRole('tab', { name: tab });
  if (await tabs.count()) await tabs.click();
  return root.locator('.u2:has(.uplan) .panel-body');
}
const symbol = (root, name) => root.locator('.u2 .usym', { has: root.page().locator(`[aria-label="${name}"]`) });
const mark = (root, name, words) => symbol(root, name).getByRole('img', { name: words });

test('received is not confirmed: what is shown changes only when Home Assistant reports it', async ({ page }) => {
  const { root, errors, toast } = await open(page);
  await set(page, { obeys: false });
  const body = await openDevice(root, 'Reading lamp');
  await body.locator('.lamp').click();
  await expect(toast).toHaveText('Reading lamp · Turn off · Received, not confirmed yet');
  expect(await orders(page)).toEqual([[LAMP, 'turn_off']]);
  await expect(mark(root, 'Reading lamp', 'Turn off · Received, not confirmed yet')).toBeVisible();
  await expect(body.locator('.lamp b')).toHaveText('50 %');
  await expect(symbol(root, 'Reading lamp')).toHaveClass(/glow/);
  // something else of the same lamp is not what was asked
  await server(page, 'report', LAMP, { attributes: { brightness: 204 } });
  await expect(body.locator('.lamp b')).toHaveText('80 %');
  await expect(mark(root, 'Reading lamp', 'Turn off · Received, not confirmed yet')).toBeVisible();
  await server(page, 'report', LAMP, { state: 'off' });
  await expect(toast).toHaveText('Reading lamp · Turn off · Confirmed by Home Assistant');
  await expect(body.locator('.lamp b')).toHaveText('Off');
  await expect(mark(root, 'Reading lamp', 'Turn off · Confirmed by Home Assistant')).toBeVisible();
  expect(await asked(page)).toBe(1);
  expect(errors).toEqual([]);
});

test('nothing confirms it in time: it says so, what is shown stays, and it is not sent again', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
  const { root, errors, toast } = await open(page);
  await set(page, { obeys: false });
  const body = await openDevice(root, 'Reading lamp');
  await body.locator('.lamp').click();
  await expect(toast).toHaveText('Reading lamp · Turn off · Received, not confirmed yet');
  await page.clock.runFor(29000);
  await expect(mark(root, 'Reading lamp', 'Turn off · Received, not confirmed yet')).toBeVisible();
  await page.clock.runFor(1500);
  await expect(toast).toHaveText('Reading lamp · Turn off · Received, but nothing confirmed it');
  await expect(body.locator('.lamp b')).toHaveText('50 %');
  await page.clock.runFor(60000);
  await expect(root.locator('.u2 .omark')).toHaveCount(0);
  expect(await asked(page)).toBe(1);
  expect(errors).toEqual([]);
});

test('a refusal, a lost answer and no connection each say what is known, and none is sent again', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
  const { root, errors, toast } = await open(page);
  const lamp = (await openDevice(root, 'Reading lamp')).locator('.lamp');
  await set(page, { fates: ['home_assistant_error'] });
  await lamp.click();
  await expect(toast).toHaveText('Reading lamp · Turn off · It could not be done');
  expect(await orders(page)).toEqual([]);
  // it reached the lamp and the answer did not come back; the lamp is off, and the panel has not heard it
  await set(page, { fates: ['lost'], obeys: false });
  await lamp.click();
  await expect(toast).toHaveText('Reading lamp · Turn off · It may not have arrived');
  expect(await orders(page)).toEqual([[LAMP, 'turn_off']]);
  // without connection it is refused, not kept for when it comes back
  await lamp.click();
  await expect(toast).toHaveText('No connection, not sent');
  expect(await asked(page)).toBe(2);
  await page.evaluate(() => window.hm.devices[0].connection.restore());
  await page.clock.runFor(60000);
  expect(await orders(page)).toEqual([]);
  expect(await asked(page)).toBe(2);
  // asked again by the person, it goes
  await set(page, { obeys: true });
  await lamp.click();
  await expect(toast).toHaveText('Reading lamp · Turn off · Confirmed by Home Assistant');
  expect(await asked(page)).toBe(3);
  expect(errors).toEqual([]);
});

test('a device that only takes orders is received and assumed, never confirmed', async ({ page }) => {
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
  const { root, errors, toast } = await open(page);
  const lamp = (await openDevice(root, 'Desk light')).locator('.lamp');
  await expect(lamp).toHaveText('—');
  await lamp.click();
  await expect(toast).toHaveText('Desk light · Turn on / off · Received, it cannot be confirmed');
  await page.clock.runFor(1000);
  await expect(lamp).toHaveText('On?');
  // what is assumed says which of its two buttons is next
  await lamp.click();
  await expect(toast).toHaveText('Desk light · Turn off · Received, it cannot be confirmed');
  await page.clock.runFor(1000);
  await expect(lamp).toHaveText('Off?');
  expect(await orders(page)).toEqual([
    ['rf:desk-light', 'light-on'],
    ['rf:desk-light', 'light-off'],
  ]);
  await page.clock.runFor(60000);
  await expect(root.locator('.u2 .omark')).toHaveCount(0);
  await expect(lamp).toHaveText('Off?');
  // HomeManager is away: its remotes too, and not what is Home Assistant's own
  await server(page, 'unload');
  await page.clock.runFor(1000);
  await expect(lamp).toHaveText('—');
  await lamp.click();
  await expect(toast).toHaveText('Desk light · Turn on / off · HomeManager is not loaded');
  const body = await openDevice(root, 'Reading lamp');
  await body.locator('.lamp').click();
  await expect(toast).toHaveText('Reading lamp · Turn off · Confirmed by Home Assistant');
  expect(errors).toEqual([]);
});

test('while one is on its way a second tap sends nothing more', async ({ page }) => {
  const { root, errors, toast } = await open(page);
  const release = await page.evaluateHandle(() => window.hm.devices[0].connection.hold('homemanager/remotes/press'));
  const body = await openDevice(root, 'Lounge AC');
  const power = body.locator('.powerbig');
  await power.click();
  await expect(mark(root, 'Lounge AC', 'Turn off · Sending…')).toBeVisible();
  await power.click();
  await body.getByRole('button', { name: 'Heat' }).click();
  await expect(toast).toHaveText('Another order is being sent');
  await release.evaluate(go => go());
  await expect(toast).toHaveText('Lounge AC · Turn off · Received, not confirmed yet');
  expect(await orders(page)).toEqual([['ir:lounge-ac', 'power']]);
  expect(errors).toEqual([]);
});

test('each screen sends what its buttons say, once, with the value it was let go at', async ({ page }) => {
  const { root, errors, toast } = await open(page);
  let body = await openDevice(root, 'Reading lamp');
  const slider = body.getByRole('slider', { name: 'Brightness' });
  await slider.scrollIntoViewIfNeeded();
  const bar = await slider.boundingBox();
  const at = share => [bar.x + bar.width * share, bar.y + bar.height / 2];
  await page.mouse.move(...at(0.5));
  await page.mouse.down();
  await page.mouse.move(...at(0.9), { steps: 8 });
  await expect(slider).not.toHaveValue('50');
  expect(await asked(page)).toBe(0);
  await page.mouse.up();
  await expect(toast).toHaveText(/^Reading lamp · \d+ % · Confirmed by Home Assistant$/);
  const bright = Number(await slider.inputValue());
  expect(bright).toBeGreaterThan(80);
  await expect(body.locator('.lamp b')).toHaveText(`${bright} %`);
  expect(await orders(page)).toEqual([[LAMP, 'turn_on', { brightness_pct: bright }]]);

  body = await openDevice(root, 'Lounge AC');
  await body.getByRole('button', { name: 'Raise' }).click();
  await body.getByRole('button', { name: 'Heat' }).click();
  await expect(toast).toHaveText('Lounge AC · Heat · Received, not confirmed yet');
  // its remote has no button for it, and its entity does not say it can
  await body.getByRole('button', { name: 'Dry' }).click();
  await expect(toast).toHaveText('There is no button or action for that');
  expect(await orders(page)).toEqual([
    ['ir:lounge-ac', 'temp-up'],
    ['ir:lounge-ac', 'heat'],
  ]);

  body = await openDevice(root, 'Office shutter');
  await body.getByRole('button', { name: '50 %' }).click();
  await expect(toast).toHaveText('Office shutter · 50 % · Confirmed by Home Assistant');
  await body.getByRole('button', { name: 'Open', exact: true }).click();
  await expect(toast).toHaveText('Office shutter · Open · Confirmed by Home Assistant');
  expect(await orders(page)).toEqual([
    ['cover.office_shutter', 'set_cover_position', { position: 50 }],
    ['cover.office_shutter', 'open_cover'],
  ]);

  body = await openDevice(root, 'Mop robot');
  await body.locator('.remote .ctl').first().click();
  await expect(toast).toHaveText(/^Mop robot · .+ · Confirmed by Home Assistant$/);
  await expect(body.locator('.hero .big')).toHaveText('Cleaning');
  await body.locator('.remote .ctl').first().click();
  await expect(toast).toHaveText('Mop robot · Pause · Received, not confirmed yet');
  expect(await orders(page)).toEqual([
    ['vacuum.mop_robot', 'start'],
    ['vacuum.mop_robot', 'pause'],
  ]);
  expect(errors).toEqual([]);
});

test('the Control tab presses the control’s own buttons and marks the piece; a drag shows its value only while it lasts', async ({
  page,
}) => {
  const { root, errors, toast } = await open(page);
  const body = await openDevice(root, 'Lounge AC', 'Control');
  const dial = body.locator('.thermo');
  const value = dial.locator('.th-val');
  await dial.locator('.th-b.r').click();
  await expect(toast).toHaveText(/^Lounge AC · .+ \+ · Received, not confirmed yet$/);
  await expect(body.locator('.cel', { has: page.locator('.thermo') }).locator('.omark')).toHaveCount(1);
  await expect(body.locator('.cel .omark')).toHaveCount(1);
  await expect(value).toHaveText('23°');
  // what the mockup pretends of an answer is not drawn over a real one
  await expect(body.locator('.fb')).toHaveCount(0);
  expect(await orders(page)).toEqual([['ir:lounge-ac', 'temp-up']]);

  await dial.scrollIntoViewIfNeeded();
  const box = await dial.boundingBox();
  const r = Math.max(30, Math.min(box.width * 0.34, box.height * 0.42));
  const [x, y] = [box.x + box.width / 2, box.y + box.height * 0.54];
  await page.mouse.move(x, y - r);
  await page.mouse.down();
  await page.mouse.move(x + r * Math.cos(-1), y + r * Math.sin(-1), { steps: 5 });
  await expect(value).not.toHaveText('23°');
  const let_go = Number((await value.textContent()).replace('°', ''));
  expect(await orders(page)).toEqual([]);
  await page.mouse.up();
  await expect(value).toHaveText('23°');
  await expect(toast).toHaveText(`Lounge AC · ${let_go}° · Received, not confirmed yet`);
  const steps = Math.round((let_go - 23) * 2);
  expect(steps).toBeGreaterThan(1);
  await expect.poll(async () => (await page.evaluate(() => window.hm.server.orders)).length).toBe(steps);
  expect(await orders(page)).toEqual(Array(steps).fill(['ir:lounge-ac', 'temp-up']));
  await server(page, 'report', 'climate.lounge_ac', { attributes: { temperature: let_go } });
  await expect(toast).toHaveText(`Lounge AC · ${let_go}° · Confirmed by Home Assistant`);

  // a mode it learned goes though the piece misses another; one it did not learn says so
  await body.locator('.seg-b[title="Heat"]').click();
  await expect(toast).toHaveText('Lounge AC · Heat · Received, not confirmed yet');
  expect(await orders(page)).toEqual([['ir:lounge-ac', 'heat']]);
  await body.locator('.seg-b[title="Dry"]').click();
  await expect(toast).toHaveText('«Mode» has no learned button yet.');
  expect(await orders(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('a piece on the plan and a device on another panel: each shows its own order, both what is reported', async ({
  page,
}) => {
  const { root, errors, toast } = await open(page);
  await page.evaluate(o => window.hm.openReal(o), { world, version, config: { saving: true, orders: true } });
  const other = page.locator('homemanager-test').nth(1);
  await expect(other.locator('.u2 .usym')).toHaveCount(world.home.symbols.length);
  await set(page, { hears: { 'ir:lounge-ac power': ['climate.lounge_ac', { state: 'off' }] } });
  await root.locator('.u2 .pctl .ctl.pw').dispatchEvent('pointerdown', { button: 0 });
  await root.locator('.u2 .pctl .ctl.pw').dispatchEvent('pointerup', { button: 0 });
  await expect(toast).toHaveText('Lounge AC · Turn off · Confirmed by Home Assistant');
  await expect(symbol(root, 'Lounge AC').locator('.utag')).toHaveText('Off');
  await expect(symbol(other, 'Lounge AC').locator('.utag')).toHaveText('Off');
  await expect(other.locator('.u2 .omark')).toHaveCount(0);
  expect(await orders(page)).toEqual([['ir:lounge-ac', 'power']]);
  expect(errors).toEqual([]);
});

test('orders are a yes of their own: without it, or without the home, nothing is sent', async ({ page }) => {
  for (const config of [{ saving: true }, { orders: true }, {}]) {
    const { root, toast } = await open(page, { config });
    if (!config.saving) {
      // no home is read, so there is no device to ask anything of
      await expect(root.locator('.u2').first()).toBeVisible();
      await expect(root.locator('.u2 .usym, .u2 .pctl')).toHaveCount(0);
      expect(await page.evaluate(() => window.hm.devices[0].connection.messages)).toEqual([]);
      continue;
    }
    const body = await openDevice(root, 'Reading lamp');
    await body.locator('.lamp').click();
    await expect(toast).toHaveText('Nothing is sent yet');
    await body.getByRole('slider', { name: 'Brightness' }).fill('90');
    await expect(body.getByRole('slider', { name: 'Brightness' })).toHaveValue('50');
    expect(await asked(page)).toBe(0);
  }
});

test('in Spanish, and on a phone the word of an order is in view with the plan scrolled away', async ({ page }) => {
  const { root, errors, toast } = await open(page, { lang: 'es' });
  await set(page, { obeys: false });
  const body = await openDevice(root, 'Lounge AC', 'Control');
  await body.locator('.cel').last().scrollIntoViewIfNeeded();
  await body.locator('.thermo .th-b.r').click();
  await expect(toast).toHaveText(/^Lounge AC · Temperatura \+ · Recibida, falta confirmar$/);
  await expect(toast).toBeInViewport({ ratio: 1 });
  expect(errors).toEqual([]);
});
