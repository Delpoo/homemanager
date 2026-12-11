import { test, expect } from '../browser/local-test.mjs';
import { setup, ceiling, calls } from '../browser/rf-helpers.mjs';

// These tests drive the panel before stage 1 or its RF page (homemanager-app, homemanager-rf), which the
// published card no longer carries: they run on the test build that still has them, until stage 7 removes
// them (tests/browser/local-test.mjs, PLAN §17).
test.use({ cardBuild: 'old-panel' });

/** 0.15 (C1, P10): a remote's page lists its buttons; its drawing is the Control tab of the symbol that uses it. */
async function openOnSymbol(page) {
  await page.evaluate(() => {
    const h = window.testHarness;
    const config = structuredClone(h.original);
    config.configuration.catalog.devices[0].bindings.remoteId = 'techo';
    h.card.setConfig(config);
    h.card.hass = { ...h.hass };
    document.querySelector('#mount').replaceChildren(h.card);
  });
  const card = page.locator('homemanager-card');
  await card.locator('[data-id=synthetic-light] .primary').click({ button: 'right' });
  return card.locator('homemanager-insights .full-control homemanager-rf-remote');
}

test('the opened RF design displays the same live estimated reading as its designer', async ({ page }) => {
  await setup(page, {
    remotes: [
      ceiling({
        layout: [
          {
            id: 'value',
            type: 'indicator',
            x: 0,
            y: 0,
            w: 4,
            h: 1,
            buttons: [],
            label: 'Nivel',
            icon: null,
            reading: 'sensor.synthetic_temperature',
          },
        ],
      }),
    ],
  });
  await page.evaluate(() => {
    const h = window.testHarness;
    const config = structuredClone(h.original);
    config.configuration.catalog.devices[0].bindings.remoteId = 'techo';
    h.card.setConfig(config);
    h.card.hass = { ...h.hass };
    document.querySelector('#mount').replaceChildren(h.card);
  });
  const card = page.locator('homemanager-card');
  await card.locator('[data-id=synthetic-light] .primary').click({ button: 'right' });
  // 0.15 (P10): the full control is the Control tab of the device's screen.
  const panel = card.locator('homemanager-insights');
  const remote = panel.locator('.full-control homemanager-rf-remote');
  // 0.13: the reading carries its unit.
  await expect(remote.locator('[data-reading=value]')).toHaveText('23 °C');
  await page.evaluate(() => window.testHarness.updateState('sensor.synthetic_temperature', '24'));
  await expect(remote.locator('[data-reading=value]')).toHaveText(/^24/);
});
test('a level follows attribute changes even while the entity state stays the same', async ({ page }) => {
  const rf = await setup(page, {
    remotes: [
      ceiling({
        layout: [
          {
            id: 'level',
            type: 'slider',
            x: 0,
            y: 0,
            w: 4,
            h: 1,
            buttons: ['v1', 'v2', 'v3'],
            label: 'Nivel',
            icon: null,
            reading: 'sensor.synthetic_temperature',
            attribute: 'level',
            values: { min: 1, max: 3, step: 1 },
          },
        ],
      }),
    ],
  });
  void rf;
  const remote = await openOnSymbol(page);
  const track = remote.locator('[data-widget=level] .ktrack');
  for (const level of [1, 3, 2]) {
    await page.evaluate(level => {
      const h = window.testHarness;
      const entity = h.hass.states['sensor.synthetic_temperature'];
      entity.attributes = { ...entity.attributes, level };
      h.card.hass = { ...h.hass };
    }, level);
    await expect(track).toHaveAttribute('aria-valuenow', String(level - 1));
  }
  expect(await calls(page, 'homemanager/rf/press')).toEqual([]);
});

test('a designed RF cycle advances after each send and a bar goes straight to the level tapped', async ({ page }) => {
  const base = { x: 0, h: 1, label: null, icon: null };
  const rf = await setup(page, {
    remotes: [
      ceiling({
        layout: [
          { ...base, id: 'cycle', type: 'cycle', y: 0, w: 2, buttons: ['v1', 'v2'] },
          { ...base, id: 'slider', type: 'slider', y: 1, w: 4, buttons: ['v1', 'v2', 'v3'] },
        ],
      }),
    ],
  });
  void rf;
  const remote = await openOnSymbol(page);
  const cycle = remote.locator('[data-widget=cycle] [data-op=cycle]');
  await cycle.click();
  await expect(cycle).toHaveAttribute('aria-label', 'Velocidad 1');
  await cycle.click();
  await expect(cycle).toHaveAttribute('aria-label', 'Velocidad 2');
  await expect
    .poll(async () => (await calls(page, 'homemanager/rf/press')).map(c => c.button_id))
    .toEqual(['v1', 'v2']);
  // One button per level: a tap near the end of the bar sends that level only.
  const track = await remote.locator('[data-widget=slider] .ktrack').boundingBox();
  await page.mouse.click(track.x + track.width - 2, track.y + track.height / 2);
  await expect
    .poll(async () => (await calls(page, 'homemanager/rf/press')).map(c => c.button_id))
    .toEqual(['v1', 'v2', 'v3']);
  await expect(remote.locator('[data-widget=slider] .ktrack')).toHaveAttribute('aria-valuenow', '2');
});
