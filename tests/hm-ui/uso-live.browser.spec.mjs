import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// Uso on what Home Assistant says (docs/hm-ui-model.md, «Live values»): the sidebar panel with the invented home and
// the stand-in server of tests/browser/fixtures/hm-ui-server.js. Nothing real is read and nothing is ever sent.
const world = demoWorld();
const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));

/** `quiet`: HomeManager is still loading, and says neither the alerts nor what it assumes. */
async function open(page, { lang = 'en', quiet = false } = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(
    async ({ quiet, ...o }) => {
      const { StandInServer } = await import('/tests/browser/fixtures/hm-ui-server.js');
      window.hm.server = new StandInServer(o.world, o.version);
      if (quiet) window.hm.server.alerts = window.hm.server.states = null;
      await window.hm.openReal(o);
    },
    { world, version, lang, quiet },
  );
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
/** What HomeManager's server says by itself: `setAlerts(…)`, `assume(…)`. */
const server = (page, call, ...args) => page.evaluate(([c, a]) => void window.hm.server[c](...a), [call, args]);
/** Every message but the readings of a chart. */
const sent = page =>
  page.evaluate(
    () => window.hm.devices[0].connection.messages.filter(m => !/^(history|recorder)\//.test(m.type)).length,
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
  await expect(now('Alerts').locator('.nempty')).toHaveText('Nothing to check');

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
  // with no recorder nothing is known of the past (charts.browser.spec.mjs has the rest)
  await page.evaluate(() => void (window.hm.server.recorder = false));
  let body = await openDevice(root, 'Lounge AC');
  await expect(body.locator('.state')).toHaveText('Cooling');
  await expect(body.locator('.dial b')).toHaveText('23°');
  await expect(body.locator('.mode.on')).toHaveText(['Cool']);
  // no fan speed nor swing in this air, and no history could be read: a chart keeps its frame and draws no line
  await expect(body.getByRole('radio', { checked: true })).toHaveCount(0);
  await expect(body.locator('.chart path')).toHaveCount(0);
  await expect(body.locator('.chart .none')).toHaveText('Could not be read');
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
  const before = await sent(page);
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
  expect(await sent(page)).toBe(before);
  expect(errors).toEqual([]);
});

const card = (root, name) => root.locator('.u2 .ncard', { has: root.page().locator('.ncard-h', { hasText: name }) });

test('Now, the count on top, the spaces and the door have the server’s alerts, and a dash while it has not said', async ({
  page,
}) => {
  const { root, errors } = await open(page, { quiet: true });
  const alerts = card(root, 'Alerts');
  const pill = root.locator('#top-alerts');
  await expect(alerts.locator('.nempty')).toHaveText('—');
  await expect(pill).toHaveText('—');
  await expect(pill).toHaveAttribute('aria-label', 'Alerts: no data');
  // HomeManager finishes loading, and there is none
  await page.evaluate(() => Object.assign(window.hm.server, { alerts: [], states: {} }));
  await expect(alerts.locator('.nempty')).toHaveText('Nothing to check');
  await expect(pill).toBeHidden();

  const door = { id: 'rule:door-open', name: 'Back door left open', severity: 'crit', symbol: 'back-door' };
  await server(page, 'setAlerts', [
    door,
    { id: 'offline-node:n', kind: 'offline', name: 'Lab node', node: 'n' },
    { id: 'battery:hall-climate:battery', kind: 'battery', name: 'Hall sensor', symbol: 'hall-climate' },
    {
      id: 'raised:bins',
      kind: 'raised',
      name: 'Take the bins out',
      severity: 'info',
      silenced_until: '2026-01-01T11:00:00+00:00',
    },
  ]);
  await expect(alerts.locator('.nrow .ell')).toHaveText(['Back door', 'Lab node', 'Hall sensor', 'Take the bins out']);
  await expect(alerts.locator('.nrow .v')).toHaveText(['Back door left open', 'Offline', 'Low battery', '']);
  await expect(alerts.locator('.nsev').first()).toHaveAttribute('title', 'Critical');
  await expect(alerts.locator('.nrow [title^="Muted until"]')).toHaveCount(1);
  await expect(pill).toHaveText('4');
  await expect(pill).toHaveClass(/crit/);
  await expect(pill).toHaveAttribute('aria-label', '4 active alerts');
  const spaces = root.locator('.u2 .roombar .rcount');
  const { spaces: all, symbols } = world.home;
  const inSpace = id => all.find(s => s.id === symbols.find(x => x.id === id).space).name;
  expect(inSpace('back-door')).not.toBe(inSpace('hall-climate'));
  await expect(spaces).toHaveText(['1', '1']);
  await expect(root.locator(`.u2 .roombar .rb[aria-label="${inSpace('back-door')}"] .rcount`)).toHaveClass(/crit/);
  await expect(root.locator(`.u2 .roombar .rb[aria-label="${inSpace('hall-climate')}"] .rcount`)).not.toHaveClass(
    /crit/,
  );

  // the list of the count, which follows them open; what is about no device opens nothing
  await pill.click();
  const rows = root.locator('.apop20 .ap-row');
  const [list, app] = [await root.locator('.apop20').boundingBox(), await root.locator('#app').boundingBox()];
  expect(list.x).toBeGreaterThanOrEqual(app.x);
  expect(list.x + list.width).toBeLessThanOrEqual(app.x + app.width);
  await expect(rows.locator('b')).toHaveText(['Back door', 'Lab node', 'Hall sensor', 'Take the bins out']);
  await expect(rows.nth(1).locator('small')).toHaveText(/^Offline · /);
  await expect(root.locator('.apop20 button.ap-row')).toHaveCount(2);
  await server(page, 'setAlerts', [door]);
  await expect(rows).toHaveCount(1);
  await expect(pill).toHaveText('1');
  await rows.click();
  const body = root.locator('.u2:has(.uplan) .panel-body');
  const warning = body.locator('.card', { hasText: 'Back door left open' });
  await expect(warning.locator('.chip-live')).toHaveText('Critical');

  const before = await sent(page);
  // its rules are in the device's sheet: looking at them changes nothing
  await warning.getByRole('button', { name: 'Edit alert' }).click();
  await expect.poll(() => page.evaluate(() => window.hm.api().screen())).toBe('ficha');
  await expect(root.locator('#tedit-chg')).toBeHidden();
  expect(await sent(page)).toBe(before);
  // Paneles' own Now has them too; its block asks for warnings and worse
  await server(page, 'setAlerts', [door, { id: 'raised:info', kind: 'raised', name: 'Bins', severity: 'info' }]);
  await page.evaluate(() => window.hm.api().go('paneles'));
  const block = root.locator('.pan19 .bk', { hasText: 'Alerts' }).first();
  await expect(block.locator('.li b')).toHaveText(['Back door']);
  await expect(block.locator('.li .sub')).toHaveText(/^Back door left open · /);
  await page.evaluate(() => window.hm.api().go('uso'));
  await expect(warning).toBeVisible();

  await server(page, 'setAlerts', []);
  await expect(warning).toHaveCount(0);
  await expect(pill).toBeHidden();
  await expect(spaces).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a device that only takes orders shows the last one as assumed, never as known, and a dash with none', async ({
  page,
}) => {
  const { root, errors } = await open(page);
  const onNow = card(root, 'On now').locator('.nrow');
  await shows(root, { 'Den AC': '—', 'Desk light': '—' });
  await expect(onNow.filter({ hasText: 'Den AC' })).toHaveCount(0);

  await server(page, 'assume', 'den-ac', 'on');
  await server(page, 'assume', 'desk-light', 'on');
  await shows(root, { 'Den AC': 'On?', 'Desk light': 'On?', 'Office AC': 'Off' });
  await expect(symbol(root, 'Den AC').locator('.utag')).toHaveAttribute('title', /^Assumed, not confirmed · /);
  await expect(symbol(root, 'Office AC').locator('.utag')).not.toHaveAttribute('title', /.*/);
  await expect(symbol(root, 'Desk light')).not.toHaveClass(/glow/);
  await expect(symbol(root, 'Den AC')).not.toHaveClass(/a-waves/);
  await expect(symbol(root, 'Den AC').locator('.uled')).toHaveCount(0);
  await expect(onNow.filter({ hasText: 'Den AC' }).locator('.v')).toHaveText('On?');

  let body = await openDevice(root, 'Den AC');
  await expect(body.locator('.state')).toHaveText('On?');
  await expect(body.locator('.state')).not.toHaveClass(/\bon\b/);
  await expect(body.locator('.dial b')).toHaveText('—');
  await expect(body.locator('.mode.on, .powerbig.on')).toHaveCount(0);
  await body.getByRole('button', { name: 'Diagnostics' }).click();
  const row = body.locator('.dex-diag .r2', { hasText: 'Assumed state' });
  await expect(row.locator('b')).toHaveText(/^On · /);
  // it changes with the screen open, and goes back to not known when the server no longer has it
  await server(page, 'assume', 'den-ac', 'off');
  await expect(body.locator('.state')).toHaveText('Off?');
  await expect(row.locator('b')).toHaveText(/^Off · /);
  await server(page, 'assume', 'den-ac', null, null);
  await expect(body.locator('.state')).toHaveText('—');
  await expect(row.locator('b')).toHaveText('—');
  await shows(root, { 'Den AC': '—' });
  body = await openDevice(root, 'Desk light', 'Control');
  await expect(body.locator('.usebody .ctl.on')).toHaveCount(0);

  // an entity that says itself that it assumes what it was sent
  await tell(page, {
    'fan.ceiling_fan': { state: 'on', attributes: { percentage: 50, assumed_state: true } },
    'cover.lounge_blind': { state: 'closed', attributes: { assumed_state: true } },
    'fan.tower_fan': { state: 'unknown', attributes: { assumed_state: true } },
  });
  await shows(root, { 'Ceiling fan': '50 %?', 'Lounge blind': '0 %?', 'Tower fan': '—' });
  expect(errors).toEqual([]);
});

test('while HomeManager reloads, or the connection is lost, no alert nor assumed state stays; then it has the new ones', async ({
  page,
}) => {
  const { root, errors } = await open(page);
  const alerts = card(root, 'Alerts');
  const pill = root.locator('#top-alerts');
  const door = { id: 'rule:door-open', name: 'Back door left open', severity: 'crit', symbol: 'back-door' };
  const hall = { id: 'battery:hall', kind: 'battery', name: 'Hall sensor', symbol: 'hall-climate' };
  await server(page, 'setAlerts', [door, hall]);
  await server(page, 'assume', 'den-ac', 'on');
  await shows(root, { 'Den AC': 'On?', 'Lounge AC': '23°' });
  const body = await openDevice(root, 'Back door');
  const warning = body.locator('.card', { hasText: 'Back door left open' });
  await expect(warning).toBeVisible();

  const unknown = async () => {
    await expect(pill).toHaveText('—');
    await expect(pill).not.toHaveClass(/crit/);
    await expect(warning).toHaveCount(0);
    await expect(root.locator('.u2 .roombar .rcount')).toHaveCount(0);
    // what Home Assistant itself reports is still there
    await shows(root, { 'Den AC': '—', 'Lounge AC': '23°' });
    await pill.click();
    await expect(root.locator('.apop20 .ap-h span')).toHaveText('—');
    await expect(root.locator('.apop20 .ap-row')).toHaveCount(0);
    await pill.click();
    await expect(root.locator('.apop20')).toHaveCount(0);
  };
  await server(page, 'unload');
  await unknown();
  // what happened meanwhile was told to no one
  await server(page, 'setAlerts', [hall]);
  await server(page, 'assume', 'den-ac', 'off');
  await server(page, 'load');
  await expect(pill).toHaveText('1');
  await shows(root, { 'Den AC': 'Off?' });
  await expect(warning).toHaveCount(0);
  await server(page, 'setAlerts', [hall, door]);
  await expect(warning).toBeVisible();

  await page.evaluate(() => window.hm.devices[0].connection.drop());
  await unknown();
  await page.evaluate(() => window.hm.devices[0].connection.restore());
  await expect(warning).toBeVisible();
  await expect(pill).toHaveText('2');
  await root.getByRole('button', { name: 'Back to Now' }).click();
  await expect(alerts.locator('.nrow')).toHaveCount(2);
  expect(errors).toEqual([]);
});

test('«Mute 1 h» shows what the server answers: nothing before it, and until the hour it gave is over', async ({
  page,
}) => {
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
  const { root, errors } = await open(page);
  const SILENCE = 'homemanager/alerts/silence';
  const door = { id: 'rule:door-open', name: 'Back door left open', severity: 'crit', symbol: 'back-door' };
  const low = { id: 'battery:door', kind: 'battery', name: 'Back door', symbol: 'back-door' };
  await server(page, 'setAlerts', [door, low]);
  const body = await openDevice(root, 'Back door');
  const cardOf = what => body.locator('.card', { hasText: what });
  const warning = cardOf('Back door left open');
  const mute = warning.getByRole('button', { name: 'Mute 1 h' });
  const muted = warning.getByRole('button', { name: /^Muted until / });
  const toast = root.locator('.u2 .toast');
  const asked = () => page.evaluate(t => window.hm.devices[0].connection.messages.filter(m => m.type === t), SILENCE);
  /** Until when the server has it silenced, as the interface writes it. */
  const until = () =>
    page.evaluate(() =>
      new Date(window.hm.server.silenced['rule:door-open']).toLocaleString('en', {
        hour: '2-digit',
        minute: '2-digit',
      }),
    );

  // no answer yet: it is not muted, and a second tap does not ask again
  await page.evaluate(t => (window.hm.release = window.hm.devices[0].connection.hold(t)), SILENCE);
  await mute.click();
  await expect(mute).toBeDisabled();
  await expect(toast).toHaveCount(0);
  await expect(muted).toHaveCount(0);
  await page.evaluate(() => window.hm.release());
  await expect(muted).toBeDisabled();
  const at = await until();
  await expect(muted).toHaveText(`Until ${at}`);
  await expect(toast).toHaveText(`Muted until ${at}`);
  expect(await asked()).toEqual([{ type: SILENCE, home_id: world.home.id, alert_id: door.id }]);
  // it is still active, and the device's other alert is not muted
  await expect(root.locator('#top-alerts')).toHaveText('2');
  await expect(cardOf('Low battery').getByRole('button', { name: 'Mute 1 h' })).toBeEnabled();

  // HomeManager reloaded: the silence is the server's, so it is there again
  await server(page, 'unload');
  await expect(warning).toHaveCount(0);
  await server(page, 'load');
  await page.clock.fastForward(2500);
  await expect(muted).toHaveText(`Until ${at}`);

  // a minute before the hour is over, and after it; the clock is stopped first: one that runs while it jumps can go back
  const over = await page.evaluate(() => Date.parse(window.hm.server.silenced['rule:door-open']));
  await page.clock.pauseAt(over - 60_000);
  await expect(muted).toHaveCount(1);
  await page.clock.runFor('02:00');
  await expect(mute).toBeEnabled();
  await expect(muted).toHaveCount(0);
  expect((await asked()).length).toBe(1);
  expect(errors).toEqual([]);
});

test('an alert that could not be muted says so and stays as it was; with the answer lost, the server’s list decides', async ({
  page,
}) => {
  const { root, errors } = await open(page, { lang: 'es' });
  const door = { id: 'rule:door-open', name: 'Puerta abierta', severity: 'crit', symbol: 'back-door' };
  await server(page, 'setAlerts', [door]);
  const body = await openDevice(root, 'Back door');
  const mute = body.getByRole('button', { name: 'Silenciar 1 h' });
  const muted = body.getByRole('button', { name: /^Silenciada hasta / });
  const toast = root.locator('.u2 .toast');
  const next = fate => page.evaluate(f => void window.hm.server.next.push(f), fate);
  const restore = () => page.evaluate(() => window.hm.devices[0].connection.restore());
  for (const [fate, says] of [
    ['not_loaded', 'No se pudo silenciar'],
    ['unknown_alert', 'Esa alerta ya terminó'],
  ]) {
    await next(fate);
    await mute.click();
    await expect(toast).toHaveText(says);
    await expect(mute).toBeEnabled();
  }
  // the line falls before the server hears it, and then after
  await next('cut');
  await mute.click();
  await expect(toast).toHaveText('Sin confirmación del servidor');
  await expect(root.locator('#top-alerts')).toHaveText('—');
  await restore();
  await expect(mute).toBeEnabled();
  await next('lost');
  await mute.click();
  await expect(toast).toHaveText('Sin confirmación del servidor');
  await expect(mute).toHaveCount(0);
  await expect(muted).toHaveCount(0);
  await restore();
  await expect(muted).toHaveText(/^Hasta \d/);
  expect(errors).toEqual([]);
});

test('in Spanish an assumed state asks too', async ({ page }) => {
  const { root, errors } = await open(page, { lang: 'es' });
  await server(page, 'assume', 'desk-light', 'on');
  await server(page, 'assume', 'den-ac', 'off');
  await shows(root, { 'Desk light': '¿Prendida?', 'Den AC': '¿Apagado?' });
  await expect(symbol(root, 'Desk light').locator('.utag')).toHaveAttribute('title', /^Supuesto, sin confirmar · /);
  expect(errors).toEqual([]);
});
