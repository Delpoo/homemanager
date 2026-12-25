import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { test } from '../browser/local-test.mjs';
import { block } from '../fixtures/app-schema/make.mjs';
import { demoWorld } from './demo-world.mjs';

// The charts of Uso and Paneles (docs/hm-ui-model.md, «Records»): they draw what Home Assistant recorded and what it says
// from then on, leave a gap where nobody knows, and say so when there is nothing. The recorder is hm-ui-server.js.
const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));
const HOUR = 3_600_000;
/** 15 January, 12:00 by the page's own calendar. */
const NOON = new Date(2026, 0, 15, 12, 0).getTime();
const POWER = 'sensor.main_meter_power';
const HALL = 'sensor.hall_temperature';
/** What Now asks for as soon as the home opens: the curve under the meter's power. */
const NOW = [['history', POWER]];

async function open(page, { past = {}, means = {}, set = {}, lang = 'en', edit } = {}) {
  await page.clock.install({ time: new Date(NOON) });
  const world = demoWorld();
  edit?.(world);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  const recorder = { past, means, ...set };
  await page.evaluate(o => window.hm.openReal(o), { world, version, lang, config: { saving: true }, recorder });
  const root = page.locator('homemanager-test').first();
  await expect(root.locator('.u2 .usym')).toHaveCount(world.home.symbols.length);
  return { root, errors };
}
const ago = (hours, ...what) => [NOON - hours * HOUR, ...what];
async function device(root, name) {
  await root.locator(`.u2 .usym-body[aria-label="${name}"]`).dispatchEvent('click');
  const body = root.locator('.u2:not(.pan19) .panel');
  await expect(body).toContainText(name);
  return body;
}
async function panels(page, root) {
  await page.evaluate(() => window.hm.api().tab('paneles'));
  return root.locator('.pan19 .pf-body');
}
const reads = page => page.evaluate(() => window.hm.server.reads);
const report = (page, entity, change) => page.evaluate(([e, c]) => window.hm.server.report(e, c), [entity, change]);
/** How many pieces a line has: one more than its gaps. */
const pieces = async line => (await line.getAttribute('d')).split('M').length - 1;
const line = at => at.locator('.chart svg path[fill="none"]').first();

test('a chart draws what was recorded, leaves its gaps, and goes on with what is reported', async ({ page }) => {
  const past = { [HALL]: [ago(30, '20'), ago(12, 'unavailable'), ago(8, '23')] };
  const { root, errors } = await open(page, { past });
  await expect.poll(() => reads(page)).toEqual(NOW);
  const body = await device(root, 'Hall sensor');
  await expect(body.locator('.chart').first().locator('.none')).toHaveCount(0);
  expect(await pieces(line(body))).toBe(2);
  // from midnight: away until four in the morning, 23 from there, and what it says now
  await expect(body.locator('.kpis')).toContainText('21.5–23°');
  // nobody recorded the humidity: only what it says now is known
  expect(await pieces(line(body.locator('.chart').nth(1).locator('..')))).toBeGreaterThan(0);
  const before = await line(body).getAttribute('d');
  await page.clock.fastForward(2 * HOUR);
  await report(page, HALL, { state: '29' });
  await expect(body.locator('.kpis')).toContainText('21.5–29°');
  expect(await line(body).getAttribute('d')).not.toBe(before);
  expect((await reads(page)).filter(r => r[1] === HALL)).toEqual([['history', HALL]]);
  expect(errors).toEqual([]);
});

test('energy: a total only of what was recorded whole, and a month by its hourly means', async ({ page }) => {
  const past = { [POWER]: [ago(40, '1000')] };
  const means = { [POWER]: Array.from({ length: 48 }, (_, i) => [NOON - (50 - i) * HOUR, 1000]) };
  const { root, errors } = await open(page, {
    past,
    means,
    edit: world => {
      world.ha.states[POWER].attributes.state_class = 'measurement';
      world.ha.states[POWER].state = '1000';
    },
  });
  const body = await device(root, 'Main meter');
  await expect(body.locator('.kpis')).toHaveText('Today12.0 kWhPeak1.00 kW');
  // two days of a week, two of a month: the total of the whole is not known
  await body.getByRole('radio', { name: '7 days' }).click();
  await expect(body.locator('.kpis')).toHaveText('7 days—Peak24.00 kWh');
  await body.getByRole('radio', { name: '30 days' }).click();
  await expect(body.locator('.kpis')).toHaveText('30 days—Peak24.00 kWh');
  await expect(body).toContainText('Highest: 24.00 kWh · 14');
  expect((await reads(page)).filter(r => r[1] === POWER)).toEqual([
    ['history', POWER],
    ['history', POWER],
    ['statistics', POWER],
    ['history', POWER],
  ]);
  expect(errors).toEqual([]);
});

test('on time and openings are the ones that were recorded; what is only assumed has none', async ({ page }) => {
  const past = {
    'media_player.lounge_tv': [ago(30, 'off'), ago(3.5, 'playing'), ago(2, 'off')],
    'binary_sensor.back_door': [ago(13, 'off'), ago(5, 'on'), ago(4.9, 'off'), ago(1, 'on'), ago(0.9, 'off')],
  };
  const { root, errors } = await open(page, {
    past,
    edit: world => {
      const tv = world.home.symbols.find(s => s.name === 'Den TV');
      tv.stateSource = { entity: '', attribute: '', readingType: 'sendOnly', sensor: '', threshold: 0 };
      tv.controls = [];
    },
  });
  await expect((await device(root, 'Lounge TV')).locator('.kpis')).toContainText('Today1 h 30 min');
  const door = await device(root, 'Back door');
  await expect(door).toContainText('Opened today · 2');
  await expect(door.locator('.timeline i')).toHaveCount(2);
  // it only sends: nobody ever knew what it was at
  await device(root, 'Den TV');
  await expect(root.locator('.u2:not(.pan19) .panel .chart .none')).toHaveText('No data');
  expect(errors).toEqual([]);
});

test('waiting, nothing recorded and refused are each told, and no line is made up', async ({ page }) => {
  const { root, errors } = await open(page, { past: { [HALL]: [ago(30, '20')] } });
  await expect.poll(() => reads(page)).toEqual(NOW);
  await page.evaluate(() => void (window.hm.server.readFates = ['home_assistant_error']));
  const body = await device(root, 'Hall sensor');
  const chart = body.locator('.chart').first();
  await expect(chart.locator('.none')).toHaveText('Could not be read');
  await expect(chart.locator('path')).toHaveCount(0);
  // a minute later the chart asks again, by itself: it only reads
  await page.clock.fastForward(65_000);
  await page.clock.fastForward(65_000);
  await expect(chart.locator('.none')).toHaveCount(0);
  await expect(line(body)).toHaveAttribute('d', /^M/);
  await page.evaluate(
    () => (window.hm.free = window.hm.devices[0].connection.hold('history/history_during_period')) && 0,
  );
  await device(root, 'Lounge AC');
  await expect(root.locator('.u2:not(.pan19) .panel .chart .none')).toHaveText('…');
  // no reading of its power: there is nothing to ask for
  await expect((await device(root, 'Fridge')).locator('.chart .none')).toHaveText('No data');
  expect(errors).toEqual([]);
});

test('with the connection lost the line stops, and what was missed is read when it is back', async ({ page }) => {
  const { root, errors } = await open(page, { past: { [HALL]: [ago(30, '20')] } });
  const body = await device(root, 'Hall sensor');
  await expect(line(body)).toHaveAttribute('d', /^M/);
  await page.evaluate(() => window.hm.devices[0].connection.drop());
  await page.clock.fastForward(3 * HOUR);
  const lost = await line(body).getAttribute('d');
  await page.evaluate(entity => {
    window.hm.server.past[entity].push([Date.now() - 3_600_000, '25']);
    window.hm.devices[0].connection.restore();
  }, HALL);
  await expect(line(body)).not.toHaveAttribute('d', lost);
  await expect(body.locator('.kpis')).toContainText('20–25°');
  expect(errors).toEqual([]);
});

const chart = (id, entity, attribute, extra) =>
  block(id, 'chart', { source: { entity, attribute }, period: '24h', style: 'line', color: '#4F7A5A', ...extra });

test('Paneles draws the same records, by the entity or the attribute its block names', async ({ page }) => {
  const at = t => ({ current_temperature: t, temperature: 23 });
  const past = {
    'climate.lounge_ac': [ago(30, 'cool', at(20)), ago(10, 'cool', at(26))],
    [POWER]: [ago(40, '500')],
  };
  const { root, errors } = await open(page, {
    past,
    edit: world => {
      world.home.panels.now.blocks = [
        chart('b-line', 'climate.lounge_ac', 'current_temperature'),
        chart('b-bars', POWER, '', { style: 'bars', period: '7d' }),
        chart('b-gone', 'sensor.gone', ''),
        block('b-energy', 'energy', { source: { entity: POWER, attribute: '' } }),
        block('b-tiles', 'tiles', {
          items: [
            { name: 'Hall', source: { entity: HALL, attribute: '' }, sub: null },
            { name: 'Gone', source: { entity: 'sensor.gone', attribute: '' }, sub: null },
          ],
        }),
      ];
    },
  });
  const body = await panels(page, root);
  const charts = body.locator('.lchart');
  await expect(charts).toHaveCount(4);
  await expect(charts.nth(0).locator('.lc-line')).toHaveAttribute('d', /^M/);
  // since the day before yesterday: four days with no bar
  await expect(charts.nth(1).locator('rect')).toHaveCount(3);
  await expect(charts.nth(1).locator('.lc-ax').last()).toHaveText('Today');
  await expect(charts.nth(2).locator('.none')).toHaveText('No data');
  await expect(charts.nth(2).locator('path[d^="M"]')).toHaveCount(0);
  await expect(body.locator('.en19')).toHaveText('640 WToday 6.0 kWh · peak 640 W');
  await expect(body.locator('.tile19')).toHaveText(['Hall21.5 °C', 'Gone—']);
  // it does not move by itself
  const now = await charts.nth(0).innerHTML();
  await page.clock.runFor(10_000);
  expect(await charts.nth(0).innerHTML()).toBe(now);
  await report(page, POWER, { state: '900' });
  await expect(body.locator('.en19')).toContainText('900 W');
  await expect(body.locator('.en19')).toContainText('peak 900 W');
  expect(errors).toEqual([]);
});

test('a chart turned into bars draws its seven bars from the first moment', async ({ page }) => {
  const { root, errors } = await open(page, {
    past: { [POWER]: [ago(24 * 8, '500')] },
    edit: world => {
      world.home.panels.now.blocks = [chart('b-chart', POWER, '', { period: '7d' })];
    },
  });
  const body = await panels(page, root);
  await expect(body.locator('.lc-line')).toHaveAttribute('d', /^M/);
  // the block takes the tap, not the chart in it
  await body.locator('.bwrap').first().click();
  await page.evaluate(() => {
    // what the first drawing after the tap puts on the page, before any effect runs
    const seen = (window.seen = []);
    new MutationObserver(() =>
      seen.push([...window.hm.root().querySelectorAll('.lchart rect')].map(r => Number(r.getAttribute('width')))),
    ).observe(window.hm.root(), { subtree: true, childList: true, attributes: true });
  });
  await root.locator('.pan19').getByRole('radio', { name: 'Bars' }).click();
  await expect(body.locator('.lchart rect')).toHaveCount(7);
  const seen = await page.evaluate(() => window.seen.filter(widths => widths.length));
  expect(seen.length).toBeGreaterThan(0);
  for (const widths of seen) {
    expect(widths).toHaveLength(7);
    expect(Math.min(...widths)).toBeGreaterThan(0);
  }
  expect(errors).toEqual([]);
});

test('in Spanish on a phone, with nothing recorded', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  const { root, errors } = await open(page, { lang: 'es', set: { recorder: false } });
  const body = await panels(page, root);
  await expect(body.locator('.lchart .none').first()).toHaveText('No se pudo leer');
  await expect(body.locator('.en19')).toContainText('Hoy — · pico —');
  await page.evaluate(() => window.hm.api().tab('uso'));
  await expect((await device(root, 'Fridge')).locator('.chart .none')).toHaveText('Sin dato');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  expect(errors).toEqual([]);
});

const ROOM = 'sensor.lounge_temperature';
test('a chart on a remote draws what was recorded of its reading, in its editor and in Uso', async ({ page }) => {
  const past = { [ROOM]: [ago(30, '20'), ago(12, 'unavailable'), ago(8, '23.4'), ago(0.4, '26')] };
  const { root, errors } = await open(page, { past });
  await page.evaluate(() => window.hm.api().tab('disenador'));
  const editor = root.locator('.panel-body').filter({ visible: true });
  const chart = root.locator('.key.info', { hasText: 'max' }).filter({ visible: true }).first();
  // it comes with the power, which this air conditioner does not say: nothing is drawn as an example of it
  await expect(chart).toContainText('No data');
  await expect(chart).toContainText('max —');
  await expect(chart.locator('path')).toHaveCount(0);
  await expect.poll(() => reads(page)).toEqual(NOW);

  await editor.locator('.blrow', { hasText: 'Chart' }).getByRole('button', { name: 'Edit the button' }).click();
  await editor.getByText('What it shows').click();
  await editor.locator('select:visible').first().selectOption('temp');
  await expect(chart).toContainText('max 26');
  const drawn = chart.locator('path[fill="none"]');
  expect(await pieces(drawn)).toBe(2);
  await editor.getByRole('radio', { name: '1 h', exact: true }).first().click();
  await expect(chart).toContainText('1 h');
  expect(await pieces(drawn)).toBe(1);
  // the hours it asked for hold the last one: it is not read again
  expect(await reads(page)).toEqual([...NOW, ['history', ROOM]]);
  await report(page, ROOM, { state: '31' });
  await expect(chart).toContainText('max 31');

  // the same piece where it is used
  await page.evaluate(() => window.hm.api().tab('uso'));
  const body = await device(root, 'Lounge AC');
  await body.getByRole('tab', { name: 'Control' }).click();
  const used = body.locator('.key.info', { hasText: 'max' }).first();
  await expect(used).toContainText('max 31');
  await expect(used.locator('path[fill="none"]')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('a chart on a remote is read when its screen is opened, and behind a button too', async ({ page }) => {
  const SPENT = 'sensor.lounge_ac_power';
  const { root, errors } = await open(page, {
    past: { [SPENT]: [ago(6, '0.4'), ago(2, '1.2')], [ROOM]: [ago(9, '22'), ago(3, '24')] },
    edit: world => {
      const attributes = { unit_of_measurement: 'kW', device_class: 'power' };
      world.ha.states[SPENT] = { entity_id: SPENT, state: '0.9', attributes };
      const ac = world.home.symbols.find(x => x.id === 'lounge-ac');
      ac.entities.push(SPENT);
      ac.readings.push({ id: 'power', entity: SPENT, attribute: '' });
    },
  });
  await expect.poll(() => reads(page)).toEqual(NOW);
  await page.evaluate(() => window.hm.api().tab('disenador'));
  const chart = root.locator('.key.info', { hasText: 'max' }).filter({ visible: true }).first();
  await expect(chart.locator('path[fill="none"]')).toHaveCount(1);
  // in the unit Home Assistant gives it in
  await expect(chart).toContainText('0.9 kW');
  await expect(chart).toContainText('max 1.2');
  expect(await reads(page)).toEqual([...NOW, ['history', SPENT]]);

  const editor = root.locator('.panel-body').filter({ visible: true });
  await editor.locator('.blrow', { hasText: 'Power' }).getByRole('button', { name: 'Edit the button' }).first().click();
  await editor.getByText('What it shows').click();
  await expect(root.locator('.behind')).toHaveCount(0);
  await editor.getByRole('switch', { name: 'Chart behind' }).click();
  await expect(root.locator('.behind path[fill="none"]').filter({ visible: true }).first()).toBeVisible();
  expect(errors).toEqual([]);
});
