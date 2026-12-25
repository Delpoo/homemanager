import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// What Uso, Paneles and Ajustes say about the home without anyone asking (docs/hm-ui-model.md, «Indicators»): who uses
// the most, what happened today, since when, the last clean, what needs a look. Each from Home Assistant, or a dash.
const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
const HOUR = 3_600_000;
/** 15 January, 12:00 by the page's own calendar. */
const NOON = new Date(2026, 0, 15, 12, 0).getTime();
const METER = 'sensor.main_meter_power';
const [AIR, TV, ROBOT, DOOR] = [
  'sensor.lounge_ac_power',
  'sensor.den_tv_power',
  'vacuum.vacuum_robot',
  'binary_sensor.back_door',
];
const ago = (hours, ...what) => [NOON - hours * HOUR, ...what];

async function open(page, { past = {}, edit, tab } = {}) {
  await page.clock.install({ time: new Date(NOON) });
  const world = demoWorld();
  edit?.(world);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.openReal(o), { world, version, recorder: { past } });
  const root = page.locator('homemanager-test').first();
  await expect(root.locator('.u2 .usym')).toHaveCount(world.home.symbols.length);
  if (tab) await page.evaluate(id => window.hm.api().tab(id), tab);
  return { root, errors };
}
async function device(root, name) {
  await root.locator(`.u2 .usym-body[aria-label="${name}"]`).dispatchEvent('click');
  const body = root.locator('.u2:not(.pan19) .panel');
  await expect(body).toContainText(name);
  return body;
}
const report = (page, entity, change) => page.evaluate(([e, c]) => window.hm.server.report(e, c), [entity, change]);
/** Gives a symbol of the demo a power sensor of its own. */
const meter = (world, id, entity, watts) => {
  const s = world.home.symbols.find(x => x.id === id);
  s.entities.push(entity);
  s.readings.push({ id: 'power', entity, attribute: '' });
  const attributes = { unit_of_measurement: 'W', device_class: 'power' };
  world.ha.states[entity] = { entity_id: entity, state: String(watts), attributes };
};

test('who uses the most: by what each one’s sensor recorded, and no figure of what was not recorded whole', async ({
  page,
}) => {
  const { root, errors } = await open(page, {
    past: { [METER]: [ago(30, '1000')], [AIR]: [ago(30, '500')], [TV]: [ago(30, '900'), ago(6, 'unavailable')] },
    edit: world => {
      world.home.symbols = world.home.symbols.filter(s => s.id !== 'solar-meter');
      meter(world, 'lounge-ac', AIR, 500);
      meter(world, 'den-tv', TV, 80);
      world.ha.states[METER].state = '1000';
    },
  });
  // Now's curve under the power
  await expect(root.locator('.nspark path[fill="none"]')).toHaveCount(1);
  const body = await device(root, 'Main meter');
  const rows = body.locator('.rank');
  // the office's is the plug its state is measured by: nobody recorded it
  await expect(rows).toHaveText(['Lounge AC6.0 kWh50 %', 'Office AC—', 'Den TV—']);
  await expect(rows.locator('.rbar i').first()).toHaveAttribute('style', /width: 100%/);
  await expect(rows.locator('.rbar i').nth(1)).toHaveAttribute('style', /width: 0%/);
  // tapping one gives its own line
  await rows.first().click();
  await expect(body).toContainText('Highest: 0.50 kW');
  await expect(body.locator('.chan.on')).toHaveText('Lounge AC');
  await body.getByRole('button', { name: 'Total', exact: true }).click();
  await expect(body).toContainText('Highest: 1.00 kW');
  await body.getByRole('radio', { name: '7 days' }).click();
  await expect(rows).toHaveText([/^Lounge AC—$/, /—$/, /—$/]);
  expect(errors).toEqual([]);
});

test('what happened today, and since when it is as it is', async ({ page }) => {
  const { root, errors } = await open(page, {
    past: {
      [DOOR]: [ago(40, 'on'), ago(13, 'off'), ago(5, 'on'), ago(4.5, 'off')],
      'media_player.lounge_tv': [ago(40, 'off'), ago(3, 'playing'), ago(2, 'unavailable'), ago(1, 'off')],
      'light.reading_lamp': [ago(40, 'on')],
    },
  });
  let body = await device(root, 'Back door');
  const log = root.locator('.u2:not(.pan19) .panel .dex-log');
  // yesterday's is not today's; the last one first
  await expect(log.locator('.dex-row')).toHaveText(['07:30Closed', '07:00Open']);
  await expect(body.locator('.hero')).toContainText('Since 07:30');
  await report(page, DOOR, { state: 'on' });
  await expect(log.locator('.dex-row').first()).toHaveText(/^12:0\dOpen$/);
  await expect(body.locator('.hero')).toContainText('Since 12:0');
  // the mark on the plan is how many alerts it has, not that it is open
  await expect(root.locator('.ubadge')).toHaveCount(0);
  await page.evaluate(() => window.hm.server.setAlerts([{ id: 'a1', symbol: 'back-door', severity: 'warn' }]));
  await expect(root.locator('.ubadge')).toHaveText('1');

  await device(root, 'Lounge TV');
  await expect(log.locator('.dex-row')).toHaveText(['11:00Off', '10:00No data', '09:00On']);
  await device(root, 'Reading lamp');
  await expect(log).toHaveText('No changes');
  // it measures, it is not on or off; and nobody recorded this one
  await device(root, 'Hall sensor');
  await expect(log).toHaveText('—');
  await device(root, 'Desk light');
  await expect(log).toHaveText('No data');
  body = await device(root, 'Side window');
  await expect(body.locator('.hero')).not.toContainText('Since');
  expect(errors).toEqual([]);
});

test('the last clean is the one that was recorded, with the time it cleaned', async ({ page }) => {
  const past = {
    [ROBOT]: [
      ago(50, 'docked'),
      ago(4, 'cleaning'),
      ago(3.75, 'paused'),
      ago(3.5, 'cleaning'),
      ago(3, 'returning'),
      ago(2.9, 'docked'),
    ],
  };
  const { root, errors } = await open(page, { past });
  const last = body => body.locator('.r2', { hasText: 'Last clean' });
  await expect(last(await device(root, 'Vacuum robot'))).toContainText('08:00 AM · 45 min');
  const log = root.locator('.u2:not(.pan19) .panel .dex-row');
  await expect(log).toHaveText(['09:06Docked', '09:00Returning', '08:30Cleaning', '08:15Paused', '08:00Cleaning']);
  // only what it is at now is known of this one
  await expect(last(await device(root, 'Mop robot'))).toContainText('No data');
  expect(errors).toEqual([]);
});

test('the state of the home is what Home Assistant says of its devices, and nothing without it', async ({ page }) => {
  const { root, errors } = await open(page, { tab: 'ajustes' });
  await root.locator('.nbrow', { hasText: 'Home status' }).first().click();
  const at = root.locator('.aj19');
  const [ring, hero, groups] = ['.hl-ring', '.hlhero', '.hlgrp'].map(c => at.locator(c));
  await expect(ring).toHaveText('0');
  await expect(hero).toContainText('All good');
  await expect(hero).toContainText('30 devices');

  await report(page, 'climate.lounge_ac', { state: 'unavailable' });
  await report(page, 'sensor.vacuum_robot_battery', { state: '9' });
  await page.evaluate(() => {
    const el = window.hm.el();
    const states = { ...el.hass.states };
    delete states['switch.boiler'];
    el.hass = { ...el.hass, states };
  });
  await expect(ring).toHaveText('3');
  await expect(groups).toHaveText([
    /^Offline · 1Lounge AC/,
    /^Missing · 1Boilerswitch\.boiler/,
    /^Battery · 1Vacuum robot9 %/,
  ]);
  await at.getByRole('radio', { name: 'Battery' }).click();
  await expect(groups).toHaveCount(1);
  await at.getByRole('radio', { name: 'All' }).click();
  await at.getByRole('button', { name: 'Check again' }).click();
  await expect(root.locator('.aj-toast')).toContainText('Just checked');

  // with no connection what was said may no longer be so
  await page.evaluate(() => window.hm.devices[0].connection.drop());
  await expect(ring).toHaveText('—');
  await expect(hero).toContainText('No data');
  await expect(groups).toHaveCount(0);
  await at.getByRole('button', { name: 'Check again' }).click();
  await expect(root.locator('.aj-toast')).toContainText('No connection');
  await page.evaluate(() => window.hm.devices[0].connection.restore());
  await expect(ring).toHaveText('3');

  await groups.nth(1).getByRole('button', { name: 'See' }).click();
  expect(await page.evaluate(() => window.hm.api().screen())).toBe('ficha');
  await expect(root.getByRole('textbox', { name: 'Device name' })).toHaveValue('Boiler');
  expect(errors).toEqual([]);
});

test('in Paneles the readings and the activity of a block are its device’s', async ({ page }) => {
  const { root, errors } = await open(page, {
    past: { 'fan.ceiling_fan': [ago(40, 'on'), ago(2, 'off'), ago(1, 'on')] },
    edit: world => {
      const whole = { title: '', size: 'full', show: true, symbol: '' };
      world.home.panels.types.fan = {
        blocks: [
          { ...whole, id: 'b-one111', type: 'readings', open: true },
          { ...whole, id: 'b-two222', type: 'log' },
        ],
      };
    },
    tab: 'paneles',
  });
  await root.locator('.pan19 .ppick .ep-cur').click();
  await root.locator('.pan19 .pptile', { hasText: 'Fan' }).click();
  const body = root.locator('.pan19 .pf-body');
  await expect(body.locator('.rd19 summary')).toContainText('Ceiling fan · 2 readings');
  await expect(body.locator('.rd-row')).toHaveText([/fan\.ceiling_fanOn$/, /light\.ceiling_fan_lightOff$/]);
  await expect(body.locator('.dex-row')).toHaveText(['11:00On', '10:00Off']);
  await report(page, 'light.ceiling_fan_light', { state: 'unavailable' });
  await expect(body.locator('.rd-row').nth(1)).toHaveText(/—$/);
  expect(errors).toEqual([]);
});
