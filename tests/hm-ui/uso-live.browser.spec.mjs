import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// Uso on what Home Assistant says (docs/hm-ui-model.md, «Live values»): the sidebar panel with the invented home and
// the stand-in server of tests/browser/fixtures/hm-ui-server.js. Nothing real is read and nothing is ever sent.
const world = demoWorld();
const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));

async function open(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.openReal(o), { world, version });
  await expect(page.locator('homemanager-test .u2 .usym')).toHaveCount(world.home.symbols.length);
  return { root: page.locator('homemanager-test').first(), errors };
}
/** What Home Assistant does when something changes: the panel is given a new `hass`. null takes the entity away. */
const tell = (page, changes) =>
  page.evaluate(given => {
    const el = window.hm.el();
    const states = { ...el.hass.states };
    for (const [id, state] of Object.entries(given))
      if (state === null) delete states[id];
      else states[id] = { ...states[id], ...state };
    el.hass = { ...el.hass, states };
  }, changes);
/** The tag under each of these symbols on the plan, by name; all of them when none is named. */
const tags = (root, names) =>
  root
    .locator('.u2 .usym')
    .evaluateAll(
      (els, wanted) =>
        Object.fromEntries(
          els
            .map(e => [e.querySelector('.usym-body').getAttribute('aria-label'), e.querySelector('.utag').textContent])
            .filter(([n]) => !wanted || wanted.includes(n)),
        ),
      names,
    );
const shows = (root, like) => expect.poll(() => tags(root, Object.keys(like))).toEqual(like);
const symbol = (root, name) => root.locator('.u2 .usym', { has: root.page().getByLabel(name, { exact: true }) });
/** By the keyboard: on a phone most symbols are out of view until the plan is moved. */
async function openDevice(root, name, tab = 'Screen') {
  await root.locator(`.u2 .usym-body[aria-label="${name}"]`).press('Enter');
  const tabs = root.getByRole('tab', { name: tab });
  if (await tabs.count()) await tabs.click();
  return root.locator('.u2:has(.uplan) .panel-body');
}

test('every device on the plan has the value Home Assistant reports, and a dash when it reports none', async ({
  page,
}) => {
  const { root, errors } = await open(page);
  expect(await tags(root)).toEqual({
    'Lounge AC': '23°',
    'Office AC': 'Off',
    'Lounge TV': 'Off',
    'Den TV': 'On',
    'Reading lamp': '50 %',
    'Desk light': '—',
    'Ceiling fan': '50 %',
    'Tower fan': 'Off',
    'Vacuum robot': '90 %',
    'Mop robot': 'Docked',
    'Lounge blind': '80 %',
    'Office shutter': '0 %',
    'Den purifier': '8 µg/m³',
    'Herb pot': '35 %',
    'Main meter': '640 W',
    Fridge: '—',
    'Back door': 'Closed',
    'Hall sensor': '21.5°',
    Boiler: 'Off',
    'Side window': 'Closed',
    'Den AC': '—',
    'Kitchen TV': 'Off',
    'Office purifier': 'Off',
    Fern: '52 %',
    'Solar meter': '1.18 kW',
    Freezer: '-18°',
    'Terrace climate': '17.5°',
    'Water pump': 'Off',
    'Pantry climate': '15.5°',
    Basil: '38 %',
  });
  // lit, warned or moving only what is on, open or cleaning
  await expect(symbol(root, 'Reading lamp')).toHaveClass(/glow/);
  await expect(symbol(root, 'Desk light')).not.toHaveClass(/glow/);
  await expect(root.locator('.u2 .usym.alerting, .u2 .ubadge')).toHaveCount(0);
  await expect(symbol(root, 'Vacuum robot')).not.toHaveClass(/a-spin/);
  expect(errors).toEqual([]);
});

test('the plan and «Now» follow Home Assistant without reloading, also to «not known»', async ({ page }) => {
  const { root, errors } = await open(page);
  const now = name => root.locator('.ncard', { hasText: name });
  await expect(now('On now').locator('.nrow .ell')).toHaveText([
    'Lounge AC',
    'Den TV',
    'Reading lamp',
    'Ceiling fan',
    'Den purifier',
  ]);
  await expect(now('Climate').locator('.nclim button')).toHaveCount(4);
  await expect(now('Climate')).toContainText('Hall21.5° 48 %');
  await expect(now('Energy').locator('.nbig')).toHaveText('640W now');
  // the alerts are not read yet: it does not say there is nothing to check
  await expect(now('Alerts').locator('.nempty')).toHaveText('—');

  await tell(page, {
    'climate.lounge_ac': { state: 'heat', attributes: { temperature: 20.5 } },
    'light.reading_lamp': { state: 'on', attributes: { brightness: 26 } },
    'media_player.lounge_tv': { state: 'playing', attributes: { source: 'HDMI 2' } },
    'cover.lounge_blind': { state: 'open', attributes: { current_position: 35 } },
    'vacuum.vacuum_robot': { state: 'cleaning' },
    'binary_sensor.back_door': { state: 'on' },
    'sensor.office_ac_power': { state: '900' },
    'sensor.main_meter_power': { state: '2400' },
    'sensor.hall_temperature': { state: '19' },
    'switch.boiler': { state: 'on' },
  });
  await shows(root, {
    'Lounge AC': '20.5°',
    'Reading lamp': '10 %',
    'Lounge TV': 'HDMI 2',
    'Lounge blind': '35 %',
    'Back door': 'Open',
    'Office AC': '22°',
    'Main meter': '2.4 kW',
    'Hall sensor': '19°',
    Boiler: 'On',
  });
  await expect(symbol(root, 'Back door')).toHaveClass(/alerting/);
  await expect(symbol(root, 'Vacuum robot')).toHaveClass(/a-spin/);
  await expect(now('Energy').locator('.nbig')).toHaveText('2.4kW now');
  await expect(now('Energy').locator('.nrow')).toHaveText(['Office AC900 W']);
  await expect(now('On now').locator('.nrow', { hasText: 'Vacuum robot' })).toContainText('Cleaning');

  await tell(page, {
    'climate.lounge_ac': { state: 'unavailable' },
    'light.reading_lamp': { state: 'unavailable' },
    'media_player.lounge_tv': { state: 'unknown', attributes: {} },
    'cover.lounge_blind': null,
    'binary_sensor.back_door': { state: 'unavailable' },
    'sensor.office_ac_power': { state: 'unavailable' },
    'sensor.main_meter_power': { state: 'unavailable' },
    'sensor.hall_temperature': { state: 'unavailable' },
    'sensor.hall_humidity': { state: 'unavailable' },
    'sensor.vacuum_robot_battery': null,
    'vacuum.vacuum_robot': null,
  });
  await shows(root, {
    'Lounge AC': '—',
    'Reading lamp': '—',
    'Lounge TV': '—',
    'Lounge blind': '—',
    'Back door': '—',
    'Office AC': '—',
    'Main meter': '—',
    'Hall sensor': '—',
    'Vacuum robot': '—',
  });
  await expect(symbol(root, 'Reading lamp')).not.toHaveClass(/glow/);
  await expect(symbol(root, 'Back door')).not.toHaveClass(/alerting/);
  await expect(now('Energy').locator('.nbig')).toHaveText('—');
  expect(errors).toEqual([]);
});

test('a device’s screen has its values, follows them open and leaves a dash for each one missing', async ({ page }) => {
  const { root, errors } = await open(page);
  let body = await openDevice(root, 'Lounge AC');
  await expect(body.locator('.state')).toHaveText('Cooling');
  await expect(body.locator('.dial b')).toHaveText('23°');
  await expect(body.locator('.mode.on')).toHaveText(['Cool']);
  // no fan speed nor swing in this air, and no history is read: a chart keeps its frame and draws no line
  await expect(body.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(body.locator('.chart path')).toHaveCount(0);
  await expect(body.locator('.chart .none')).toHaveText('—');
  await tell(page, { 'climate.lounge_ac': { state: 'dry', attributes: { temperature: 26, fan_mode: 'high' } } });
  await expect(body.locator('.dial b')).toHaveText('26°');
  await expect(body.locator('.mode.on')).toHaveText(['Dry']);
  await expect(body.getByRole('radio', { checked: true })).toHaveText('3');
  await tell(page, { 'climate.lounge_ac': { state: 'unavailable' } });
  await expect(body.locator('.state')).toHaveText('—');
  await expect(body.locator('.dial b')).toHaveText('—');
  await expect(body.locator('.mode.on')).toHaveCount(0);

  const heroes = [
    ['Lounge TV', 'Off'],
    ['Vacuum robot', 'Docked'],
    ['Hall sensor', '21.5°C'],
    ['Back door', 'Closed'],
    ['Main meter', '640 W'],
    ['Fridge', '—'],
  ];
  for (const [name, big] of heroes) {
    body = await openDevice(root, name);
    await expect(body.locator('.hero .big'), name).toHaveText(big);
    await expect(body.locator('.chart path'), name).toHaveCount(0);
  }
  body = await openDevice(root, 'Reading lamp');
  await expect(body.locator('.lamp b')).toHaveText('50 %');
  await expect(body.getByRole('slider', { name: 'Brightness' })).toHaveValue('50');
  await expect(body.getByRole('slider', { name: 'Tone' })).toBeDisabled();
  await expect(body).toContainText('Tone · —');
  body = await openDevice(root, 'Lounge blind');
  await expect(body.locator('.window b')).toHaveText('80 % open');

  // the types without a screen of their own list what their entities say in Diagnostics
  for (const [name, rows] of Object.entries({
    'Den purifier': ['fan.den_purifier', '8 µg/m³'],
    'Ceiling fan': ['fan.ceiling_fan', 'light.ceiling_fan_light'],
    Fern: ['sensor.fern_moisture', '52 %', '310 lx'],
    Boiler: ['switch.boiler', 'Off'],
  })) {
    body = await openDevice(root, name);
    await body.getByRole('button', { name: 'Diagnostics' }).click();
    for (const row of rows) await expect(body.locator('.dex-diag .r2 b', { hasText: row }).first(), name).toBeVisible();
  }
  expect(errors).toEqual([]);
});

test('the Control tab draws the known values, nothing chosen for the others, and the live changes', async ({
  page,
}) => {
  const { root, errors } = await open(page);
  const body = await openDevice(root, 'Lounge AC', 'Control');
  const dial = body.locator('.thermo');
  await expect(dial.locator('.th-val')).toHaveText('23°');
  await expect(dial.locator('.th-mode')).toHaveText('Cool');
  await tell(page, { 'climate.lounge_ac': { state: 'heat', attributes: { temperature: 19.5 } } });
  await expect(dial.locator('.th-val')).toHaveText('19.5°');
  await expect(dial.locator('.th-mode')).toHaveText('Heat');
  await tell(page, { 'climate.lounge_ac': null });
  await expect(dial.locator('.th-val')).toHaveText('—');
  await expect(dial.locator('.th-mode')).toHaveText('Target');
  await expect(dial.locator('.th-knob')).toHaveCount(0);
  await expect(body.locator('.seg-ind, .seg-b.on, .bar.on')).toHaveCount(0);
  await expect(body.locator('.ctl.pw')).not.toHaveClass(/\bon\b/);
  // a chart of the control has no line either: it drew a made-up one around the value
  await expect(body.locator('.inf-f').locator('..').locator('svg path')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a tap in Uso sends nothing and changes nothing shown, and says so', async ({ page }) => {
  const { root, errors } = await open(page);
  const sent = () => page.evaluate(() => window.hm.devices[0].connection.messages.length);
  const before = await sent();
  const toast = root.locator('.u2 .toast');
  let body = await openDevice(root, 'Reading lamp');
  await body.locator('.lamp').click();
  await expect(toast).toHaveText('Nothing is sent yet');
  await expect(body.locator('.lamp b')).toHaveText('50 %');
  await expect(symbol(root, 'Reading lamp')).toHaveClass(/glow/);
  await body.getByRole('slider', { name: 'Brightness' }).fill('90');
  await expect(body.getByRole('slider', { name: 'Brightness' })).toHaveValue('50');
  body = await openDevice(root, 'Lounge AC', 'Control');
  await body.locator('.thermo .th-b.r').click();
  // no answer of the device is pretended (it goes away by itself: looked at once, at once)
  expect(await body.locator('.fb').count()).toBe(0);
  await expect(toast).toHaveText('Nothing is sent yet');
  await expect(body.locator('.th-val')).toHaveText('23°');
  await body.locator('.ctl.pw').click();
  await expect(body.locator('.ctl.pw')).toHaveClass(/\bon\b/);
  expect(await body.locator('.fb').count()).toBe(0);
  await shows(root, { 'Lounge AC': '23°', 'Reading lamp': '50 %' });
  expect(await sent()).toBe(before);
  expect(errors).toEqual([]);
});
