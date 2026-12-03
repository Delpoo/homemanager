import { test, expect } from '../browser/local-test.mjs';
import { mkdir, readFile } from 'node:fs/promises';
import { openDeviceSections } from '../browser/device-picker-helpers.mjs';
import { chooseTheme, openSettingsSection, revealSymbol } from '../browser/shell-helpers.mjs';
const card = page => page.locator('homemanager-card');
const view = page => page.locator('homemanager-insights');
/** 0.15: Settings › Appearance › Theme is a row of three icons. */
const themeGroup = page => page.locator('homemanager-editor homemanager-appearance').getByRole('radiogroup', { name: 'Tema' });
const themeChoice = page => ({
  pick: value => themeGroup(page).locator(`[data-value="${value}"]`).click(),
  current: () => themeGroup(page).locator('[aria-checked=true]'),
});
async function start(page) {
  await page.goto('/tests/browser/fixtures/device-screen.html');
  await page.waitForFunction(() => window.deviceScreenHarnessReady);
}
async function now(page) {
  const handle = view(page).getByRole('button', { name: 'Mostrar Ahora', exact: true });
  if ((await handle.isVisible()) && (await handle.getAttribute('aria-expanded')) === 'false') await handle.click();
}
/** 0.16: Now is a board; the meter (a kind without a panel) keeps its own screen, opened from its symbol. */
async function openMeter(page) {
  // On a phone an open Now sheet covers the plan: lower it first.
  const handle = view(page).getByRole('button', { name: 'Mostrar Ahora', exact: true });
  if ((await handle.isVisible()) && (await handle.getAttribute('aria-expanded')) === 'true') await handle.click();
  await revealSymbol(page, 'Medidor de energía');
  await card(page).getByRole('button', { name: 'Medidor de energía', exact: true }).click();
  await expect(view(page).getByRole('heading', { name: 'Medidor de energía', exact: true })).toBeVisible();
}
async function cleanText(page) {
  const text = await card(page).evaluate(host => {
    const texts = [];
    function walk(root) {
      for (const node of root.querySelectorAll('*')) {
        if (
          !node.getClientRects().length ||
          getComputedStyle(node).visibility === 'hidden' ||
          node.closest('[data-advanced=true]')
        )
          continue;
        for (const child of node.childNodes) if (child.nodeType === Node.TEXT_NODE) texts.push(child.textContent);
        if (node.shadowRoot) walk(node.shadowRoot);
      }
    }
    walk(host.shadowRoot);
    return texts.join(' ');
  });
  expect(text).not.toMatch(/_|\b[a-z][a-z0-9_]*\.[a-z0-9_]+\b/);
  return text;
}
test('six-channel screen, live values, folds, admin link and readable text on desktop and phone', async ({
  page,
}, info) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  await start(page);
  await cleanText(page);
  await openMeter(page);
  // 0.15 (mockup v18): the energy screen — a chip per channel and who uses the most.
  await expect(view(page).locator('[data-energy-chip]')).toHaveCount(7);
  await expect(view(page).locator('.ks-rank')).toHaveCount(6);
  await expect(view(page).getByRole('link', { name: 'Abrir en Home Assistant' })).toHaveAttribute(
    'href',
    '/config/devices/device/meter-six',
  );
  const bounds = await card(page).locator('.viewport').boundingBox(),
    panel = await view(page).boundingBox();
  if (info.project.name === 'desktop') expect(bounds.x + bounds.width).toBeLessThanOrEqual(panel.x + 1);
  else expect(panel.width).toBeLessThanOrEqual(390);
  await view(page).locator('summary').filter({ hasText: 'Diagnóstico' }).click();
  await cleanText(page);
  await page.evaluate(() => {
    const { hass, card } = window.testHarness;
    hass.states['sensor.energy_meter_6ch_total_power'].state = '2.15';
    hass.states['sensor.energy_meter_6ch_channel_6_power'].state = '50';
    card.hass = { ...hass };
  });
  await expect(view(page).locator('.ks-hero .ks-big')).toHaveText('2,15 kW');
  await expect(view(page).locator('details').filter({ hasText: 'Diagnóstico' })).toHaveAttribute('open', '');
  await cleanText(page);
  await page.evaluate(() => {
    const { hass, card } = window.testHarness;
    hass.user = { id: 'synthetic-viewer', is_admin: false };
    card.hass = { ...hass };
  });
  await expect(view(page).getByRole('link', { name: 'Abrir en Home Assistant' })).toHaveCount(0);
  expect(errors).toEqual([]);
});
test('symbols open sensor, equipment and infrastructure screens; actuator tap preserves D18', async ({ page }) => {
  await start(page);
  await revealSymbol(page, 'Sensor de ambiente');
  await card(page).getByRole('button', { name: 'Sensor de ambiente', exact: true }).click();
  await expect(view(page).getByRole('heading', { name: 'Sensor de ambiente', exact: true })).toBeVisible();
  await view(page)
    .getByRole('button', { name: /^(Cerrar|Volver|Listo)$/, exact: true })
    .click();
  await card(page).getByRole('button', { name: 'Encuadrar Dormitorio', exact: true }).press('Enter');
  await card(page).getByRole('button', { name: 'Aire Dormitorio', exact: true }).click();
  await expect(view(page).getByRole('heading', { name: 'Aire Dormitorio', exact: true })).toBeVisible();
  await view(page)
    .getByRole('button', { name: /^(Cerrar|Volver|Listo)$/, exact: true })
    .click();
  // 0.15 (P6): infrastructure is a layer, off by default, turned on from the layers button.
  await card(page).getByRole('button', { name: 'Capas', exact: true }).click();
  await card(page).getByRole('switch', { name: 'Mostrar Infraestructura', exact: true }).click();
  await card(page).getByRole('button', { name: 'Casa entera', exact: true }).click();
  await expect(async () => {
    await card(page).getByRole('button', { name: 'Encuadrar Balcón', exact: true }).press('Enter');
    await card(page).getByRole('button', { name: 'Puente de prueba', exact: true }).click({ timeout: 1500 });
  }).toPass({ timeout: 12000 });
  await expect(view(page).getByRole('heading', { name: 'Puente de prueba', exact: true })).toBeVisible();
  await view(page)
    .getByRole('button', { name: /^(Cerrar|Volver|Listo)$/, exact: true })
    .click();
  await card(page).getByRole('button', { name: 'Casa entera', exact: true }).click();
  // 0.15 (P9): an actuator's tap opens its screen too; nothing is sent until a control is used.
  await expect(async () => {
    await card(page).getByRole('button', { name: 'Encuadrar Living', exact: true }).press('Enter');
    await card(page).getByRole('button', { name: 'Luz Living', exact: true }).click({ timeout: 1500 });
  }).toPass({ timeout: 12000 });
  await expect(view(page).getByRole('heading', { name: 'Luz Living', exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.testHarness.calls.length)).toBe(0);
});
test('climate controls send supported commands and keep the measured setpoint until a fresh state arrives', async ({
  page,
}) => {
  await start(page);
  await card(page).getByRole('button', { name: 'Encuadrar Dormitorio', exact: true }).press('Enter');
  await card(page).getByRole('button', { name: 'Aire Dormitorio', exact: true }).click();
  // 0.16 (mockup v23): the air conditioner's panel — its scene, its control (modes and setpoint) and readings.
  const ctl = view(page).locator('.bwrap[data-block=controls]');
  await expect(view(page).locator('.bwrap[data-block=hero]')).toBeVisible();
  await expect(ctl.locator('.stepper19 b')).toHaveText('22°');
  await ctl.getByRole('button', { name: '+', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.testHarness.calls.at(-1)))
    .toMatchObject({ domain: 'climate', service: 'set_temperature', data: { temperature: 22.5 } });
  await expect(ctl.locator('.stepper19 b')).toHaveText('22°');
  await expect(view(page).locator('.insights-feedback')).toContainText('Enviado');
  await ctl.getByRole('radio', { name: 'Calor', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.testHarness.calls.at(-1)))
    .toMatchObject({ service: 'set_hvac_mode', data: { hvac_mode: 'heat' } });
  await page.evaluate(() => {
    const { hass, card } = window.testHarness;
    hass.states['climate.synthetic_air'].attributes.temperature = 22.5;
    hass.states['climate.synthetic_air'].last_updated = new Date().toISOString();
    card.hass = { ...hass };
  });
  await expect(ctl.locator('.stepper19 b')).toHaveText('22,5°');
  await cleanText(page);
});
test('0.16: Now is a board of blocks for the whole home; alerts and what is on follow the framed space', async ({
  page,
}) => {
  await start(page);
  await now(page);
  // Now's template (mockup v23): alerts, climate per space, energy, on now, automations, timers.
  const block = type => view(page).locator(`.bwrap[data-block=${type}]`);
  await expect(block('alerts')).toContainText('Fuga Cocina');
  await expect(block('tiles').first()).toContainText('Dormitorio');
  await expect(block('on')).toContainText('Luz Living');
  // A row opens its device; nothing is sent from Now by itself.
  await block('on').locator('.onr-b', { hasText: 'Luz Living' }).click();
  await expect(view(page).getByRole('heading', { name: 'Luz Living', exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.testHarness.calls.length)).toBe(0);
  await view(page).getByRole('button', { name: 'Volver', exact: true }).click();
  await card(page).getByRole('button', { name: 'Encuadrar Living', exact: true }).press('Enter');
  await expect(block('alerts')).not.toContainText('Fuga Cocina');
  await cleanText(page);
  await card(page).getByRole('button', { name: 'Casa entera', exact: true }).click();
  // Under load the key press can land while the plan is still moving: try again until it frames.
  await expect(async () => {
    await card(page).getByRole('button', { name: 'Encuadrar Entrada', exact: true }).press('Enter');
    await expect(block('on')).toContainText('Nada prendido', { timeout: 1500 });
  }).toPass({ timeout: 12000 });
});
test('0.16: Now’s climate shows what a sensor measures, never a comfort setting on the same device', async ({
  page,
}) => {
  await start(page);
  const temp = await page.evaluate(() => {
    const { card, hass } = window.testHarness;
    const configuration = card.getConfiguration();
    const sensor = configuration.catalog.devices.find(device => device.id === 'temperature');
    const stamp = new Date().toISOString();
    // A «comfort» limit is a number with a temperature class; listed first, as Home Assistant may.
    hass.states = {
      'number.synthetic_comfort_temperature_min': {
        state: '19',
        attributes: { friendly_name: 'Comfort min', device_class: 'temperature', unit_of_measurement: '°C' },
        last_updated: stamp,
        last_changed: stamp,
      },
      ...hass.states,
    };
    hass.entities['number.synthetic_comfort_temperature_min'] = {
      device_id: sensor.bindings.deviceId,
      entity_category: 'config',
      platform: 'synthetic',
    };
    card.setConfig({ type: 'custom:homemanager-card', card_id: 'comfort', dashboard_mode: 'storage', configuration });
    card.hass = { ...hass };
    return hass.states[sensor.bindings.entityId].state;
  });
  await now(page);
  const climate = view(page).locator('.bwrap[data-block=tiles]').first();
  await expect(climate).toContainText(String(Math.round(Number(temp))));
  await expect(climate).not.toContainText('19');
});
test('0.16: a purifier shown by its PM2.5 gets the purifier panel, drives its fan and keeps its other readings', async ({
  page,
}) => {
  await start(page);
  await page.evaluate(() => {
    const { card, hass } = window.testHarness;
    const configuration = card.getConfiguration();
    const stamp = new Date().toISOString();
    hass.states['sensor.synthetic_pm25'] = {
      state: '12',
      attributes: { friendly_name: 'PM2.5', device_class: 'pm25', unit_of_measurement: 'µg/m³' },
      last_updated: stamp,
      last_changed: stamp,
    };
    hass.states['fan.synthetic_purifier'] = {
      state: 'on',
      attributes: { friendly_name: 'Purificador', percentage: 50, percentage_step: 25, supported_features: 1 },
      last_updated: stamp,
      last_changed: stamp,
    };
    const purifier = configuration.catalog.devices.find(device => device.id === 'temperature');
    purifier.display.label = 'Purificador';
    for (const id of ['sensor.synthetic_pm25', 'fan.synthetic_purifier'])
      hass.entities[id] = { device_id: 'device-2', has_entity_name: true, platform: 'synthetic' };
    purifier.bindings = {
      ...purifier.bindings,
      entityId: 'sensor.synthetic_pm25',
      readings: ['fan.synthetic_purifier', 'sensor.synthetic_2_humidity'],
    };
    configuration.stateSources.temperature = { entityId: 'sensor.synthetic_pm25', attribute: null, feedback: 'measured' };
    card.setConfig({ type: 'custom:homemanager-card', card_id: 'purifier', dashboard_mode: 'storage', configuration });
    card.hass = { ...hass };
  });
  await revealSymbol(page, 'Purificador');
  await card(page).getByRole('button', { name: 'Purificador', exact: true }).click();
  await expect(view(page).getByRole('heading', { name: 'Purificador', exact: true })).toBeVisible();
  await expect(view(page).locator('.bwrap[data-block=hero]')).toContainText('12');
  // A dark Home Assistant does not turn the board's button text white on its white buttons.
  // (Home Assistant declares both schemes in its page, so a dark system makes the browser's own
  // button text white unless a screen says it is light.)
  await page.emulateMedia({ colorScheme: 'dark' });
  await page.evaluate(() => document.head.append(Object.assign(document.createElement('meta'), { name: 'color-scheme', content: 'dark light' })));
  expect(await view(page).locator('homemanager-board-23').evaluate(node => getComputedStyle(node).colorScheme)).toBe('light');
  const blind = await view(page)
    .locator('homemanager-board-23')
    .evaluate(board =>
      [...board.shadowRoot.querySelectorAll('button')]
        .map(button => getComputedStyle(button))
        .filter(style => style.backgroundColor === 'rgb(255, 255, 255)' && style.color === 'rgb(255, 255, 255)').length,
    );
  expect(blind).toBe(0);
  await expect(view(page)).toContainText('Otras lecturas');
  // Its control is the fan among its readings.
  await view(page).locator('.bwrap[data-block=controls]').getByRole('button', { name: 'Prender / apagar', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.testHarness.calls.at(-1)))
    .toMatchObject({ domain: 'fan', service: 'toggle' });
});
test('Light, Dark and Auto persist across reloads and override/follow HA across surfaces', async ({ page }) => {
  await start(page);
  // Appearance lives in Settings since #70.
  const menu = { click: () => openSettingsSection(page, card(page), 'appearance-section') };
  await menu.click();
  const theme = themeChoice(page);
  await expect(theme.current()).toHaveAttribute('data-value', 'auto');
  await theme.pick('dark');
  const bg = () => view(page).evaluate(node => getComputedStyle(node).backgroundColor);
  await expect.poll(bg).toBe('rgb(27, 34, 30)');
  await page.evaluate(() => {
    const { hass, card } = window.testHarness;
    hass.themes.darkMode = false;
    card.hass = { ...hass };
  });
  await expect.poll(bg).toBe('rgb(27, 34, 30)');
  await page.reload();
  await page.waitForFunction(() => window.deviceScreenHarnessReady);
  await menu.click();
  await expect(theme.current()).toHaveAttribute('data-value', 'dark');
  await theme.pick('light');
  await page.evaluate(() => {
    const { hass, card } = window.testHarness;
    hass.themes.darkMode = true;
    card.hass = { ...hass };
  });
  await expect.poll(bg).toBe('rgb(255, 255, 255)');
  await theme.pick('auto');
  await expect.poll(bg).toBe('rgb(27, 34, 30)');
  await page.evaluate(() => {
    const { hass, card } = window.testHarness;
    hass.themes.darkMode = false;
    card.hass = { ...hass };
  });
  await expect.poll(bg).toBe('rgb(255, 255, 255)');
  await theme.pick('dark');
  await page.locator('homemanager-editor homemanager-task-screen.settings-dialog .task-close').click();
  await card(page).getByRole('button', { name: 'Editar plano', exact: true }).click();
  await revealSymbol(page, 'Sensor de ambiente');
  await card(page).getByRole('button', { name: 'Sensor de ambiente', exact: true }).click();
  await openDeviceSections(page, ['device-binding']);
  await page.getByRole('button', { name: 'Cambiar dispositivo', exact: true }).click();
  await expect
    .poll(() =>
      page
        .locator('homemanager-device-picker')
        .locator('.k-pane')
        .evaluate(node => getComputedStyle(node).backgroundColor),
    )
    .toBe('rgb(18, 23, 20)');
});
test('mobile sheet slides from its handle and closes with Escape, with visible text free of identifiers', async ({
  page,
}, info) => {
  test.skip(info.project.name !== 'mobile', 'Touch sheet only');
  await start(page);
  const handle = view(page).getByRole('button', { name: 'Mostrar Ahora', exact: true });
  const box = await handle.boundingBox();
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchStart',
    touchPoints: [{ x: box.x + box.width / 2, y: box.y + 20 }],
  });
  await cdp.send('Input.dispatchTouchEvent', {
    type: 'touchMove',
    touchPoints: [{ x: box.x + box.width / 2, y: box.y - 70 }],
  });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  await expect(handle).toHaveAttribute('aria-expanded', 'true');
  await cleanText(page);
  await handle.press('Escape');
  await expect(handle).toHaveAttribute('aria-expanded', 'false');
});
test('theme selection remains usable when preference storage is denied, including keyboard input', async ({ page }) => {
  await page.addInitScript(() => {
    const get = Storage.prototype.getItem,
      set = Storage.prototype.setItem;
    Storage.prototype.getItem = function (key) {
      if (key === 'homemanager-ui-theme') throw new DOMException('Denied', 'SecurityError');
      return get.call(this, key);
    };
    Storage.prototype.setItem = function (key, value) {
      if (key === 'homemanager-ui-theme') throw new DOMException('Denied', 'SecurityError');
      return set.call(this, key, value);
    };
  });
  await start(page);
  await openSettingsSection(page, card(page), 'appearance-section');
  const theme = themeChoice(page);
  await themeGroup(page).locator('[data-value=light]').focus();
  await page.keyboard.press('Enter');
  await expect(theme.current()).toHaveAttribute('data-value', 'light');
  await themeGroup(page).locator('[data-value=dark]').focus();
  await page.keyboard.press('Space');
  await expect(theme.current()).toHaveAttribute('data-value', 'dark');
  await expect.poll(() => view(page).evaluate(node => getComputedStyle(node).backgroundColor)).toBe('rgb(27, 34, 30)');
});

test('a device screen preserves configured panel actions from an older plan', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const { card, hass } = window.testHarness,
      configuration = card.getConfiguration();
    configuration.catalog.devices.find(device => device.id === 'power').bindings.advancedPopupId = 'legacy-meter';
    configuration.panels['legacy-meter'] = {
      kind: 'device-controls',
      title: 'Panel anterior',
      controls: [{ id: 'legacy', label: 'Acción anterior', actionId: 'synthetic-fan-command' }],
    };
    card.setConfig({
      type: 'custom:homemanager-card',
      card_id: 'legacy-actions',
      dashboard_mode: 'storage',
      configuration,
    });
    card.hass = { ...hass };
  });
  await openMeter(page);
  await view(page).getByRole('button', { name: 'Acción anterior', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.testHarness.calls.at(-1)))
    .toMatchObject({ domain: 'script', service: 'turn_on', target: { entity_id: 'script.synthetic_fan' } });
  await cleanText(page);
});

test('a narrow Lovelace card uses a sheet even inside a wide desktop window', async ({ page }) => {
  await start(page);
  await card(page).evaluate(node => {
    node.style.maxWidth = '500px';
  });
  await expect(view(page).getByRole('button', { name: 'Mostrar Ahora', exact: true })).toBeVisible();
  const bounds = await card(page).boundingBox(),
    plan = await card(page).locator('.viewport').boundingBox();
  expect(plan.width).toBeGreaterThan(bounds.width - 6);
  await openMeter(page);
  await cleanText(page);
  const panel = await view(page).boundingBox();
  expect(panel.width).toBeLessThanOrEqual(bounds.width);
});

test('Power 1 channels use summary cards, preserve folded readings and let an admin edit the selected device', async ({
  page,
}) => {
  await start(page);
  await openMeter(page);
  // 0.15 (mockup v18): what it uses now and today on top; a ranking with a bar per channel.
  await expect(view(page).locator('.ks-hero')).toContainText('Usando ahora');
  await expect(view(page).locator('.ks-hero')).toContainText('Hoy');
  await expect(view(page).locator('.ks-rank .ks-rbar')).toHaveCount(6);
  // A chip charts that channel; the period changes what the chart covers.
  await view(page).locator('[data-energy-chip]').nth(1).click();
  await expect(view(page).locator('[data-energy-chip]').nth(1)).toHaveAttribute('aria-pressed', 'true');
  await view(page).locator('[data-energy-period="7d"]').click();
  await expect(view(page).locator('svg[data-energy-chart]')).toHaveAttribute('data-period', '7d');
  const other = view(page)
    .locator('details')
    .filter({ has: page.locator('summary', { hasText: 'Otras lecturas' }) });
  await expect(other).not.toHaveAttribute('open');
  await expect(view(page).locator('details').filter({ hasText: 'Diagnóstico' })).not.toHaveAttribute('open');
  await other.locator('summary').click();
  await expect(other).toContainText('Corriente');
  await expect(other).toContainText('7,8 A');
  await expect(card(page).locator('[data-id=power]')).toHaveClass(/selected/);
  // 0.15: the pencil in the screen's header edits the symbol.
  await view(page).getByRole('button', { name: 'Editar símbolo', exact: true }).click();
  await expect(page.getByRole('textbox', { name: 'Nombre del dispositivo', exact: true })).toHaveValue(
    'Medidor de energía',
  );
  await expect(card(page).locator('[data-id=power]')).toHaveClass(/selected/);
});

test('a plain sensor has no channel table, technical folds start closed and viewers have no admin actions', async ({
  page,
}) => {
  await start(page);
  await page.evaluate(() => {
    const { card, hass } = window.testHarness;
    hass.user = { id: 'synthetic-viewer', is_admin: false };
    card.hass = { ...hass };
  });
  await revealSymbol(page, 'Sensor de ambiente');
  await card(page).getByRole('button', { name: 'Sensor de ambiente', exact: true }).click();
  await expect(view(page).locator('.device-channels')).toHaveCount(0);
  await expect(view(page).getByRole('link', { name: 'Abrir en Home Assistant' })).toHaveCount(0);
  await expect(view(page).getByRole('button', { name: 'Editar símbolo', exact: true })).toHaveCount(0);
  await expect(view(page).locator('details[open]')).toHaveCount(0);
  await view(page).getByRole('button', { name: 'Volver', exact: true }).click();
  await expect(card(page).getByRole('button', { name: 'Sensor de ambiente', exact: true })).toBeFocused();
});

test('device activity translates each result before joining its user label', async ({ page }) => {
  await start(page);
  await page.evaluate(() => {
    const { card, hass } = window.testHarness;
    hass.language = 'en';
    hass.locale.language = 'en-US';
    card.hass = { ...hass };
    card.activity.record({
      type: 'command',
      deviceId: 'power',
      commandId: 'example',
      status: 'sent',
      at: Date.now(),
      actionLabel: 'Example action',
    });
  });
  await revealSymbol(page, 'Medidor de energía');
  await card(page).getByRole('button', { name: 'Medidor de energía', exact: true }).click();
  // 0.15: today's activity is always visible on the screen.
  await expect(view(page).locator('.dex-log')).toContainText('Sent · Example action');
  await expect(view(page)).not.toContainText('Enviado');
  await page.evaluate(() =>
    window.testHarness.card.activity.record({
      type: 'command',
      deviceId: 'power',
      commandId: 'error-example',
      status: 'error',
      detail: 'entity_unavailable',
      at: Date.now(),
    }),
  );
  await expect(view(page)).toContainText('Could not send · The entity is unavailable.');
  await expect(view(page)).not.toContainText('entity_unavailable');
});

test('evidence: every changed screen at 1440x900 / 390x844 alongside its mockup', async ({ page }, info) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.setViewportSize(
    info.project.name === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  );
  const folder = process.env.HM_CAPTURE_VISUALS ? 'docs/evidence/0.8-device-screen' : info.outputPath('visuals');
  await mkdir(folder, { recursive: true });
  const shot = async name => {
    const path = `${folder}/${info.project.name}-${name}.png`;
    await page.screenshot({ path, scale: 'css', animations: 'disabled' });
    const bytes = await readFile(path);
    expect([bytes.readUInt32BE(16), bytes.readUInt32BE(20)]).toEqual(
      info.project.name === 'mobile' ? [390, 844] : [1440, 900],
    );
  };
  await start(page);
  await shot('plan');
  await now(page);
  await shot('now');
  await openMeter(page);
  await shot('meter');
  await view(page)
    .getByRole('button', { name: /^(Cerrar|Volver|Listo)$/, exact: true })
    .click();
  await card(page).getByRole('button', { name: 'Encuadrar Dormitorio', exact: true }).press('Enter');
  await card(page).getByRole('button', { name: 'Aire Dormitorio', exact: true }).click();
  await shot('climate');
  await view(page)
    .getByRole('button', { name: /^(Cerrar|Volver|Listo)$/, exact: true })
    .click();
  await card(page).getByRole('button', { name: 'Casa entera', exact: true }).click();
  await card(page).getByRole('button', { name: 'Encuadrar Living', exact: true }).press('Enter');
  await revealSymbol(page, 'Sensor de ambiente');
  await card(page).getByRole('button', { name: 'Sensor de ambiente', exact: true }).click();
  await shot('sensor');
  await view(page)
    .getByRole('button', { name: /^(Cerrar|Volver|Listo)$/, exact: true })
    .click();
  // 0.15 (P6): infrastructure is a layer, off by default, turned on from the layers button.
  await card(page).getByRole('button', { name: 'Capas', exact: true }).click();
  await card(page).getByRole('switch', { name: 'Mostrar Infraestructura', exact: true }).click();
  await card(page).getByRole('button', { name: 'Casa entera', exact: true }).click();
  await card(page).getByRole('button', { name: 'Encuadrar Balcón', exact: true }).press('Enter');
  await card(page).getByRole('button', { name: 'Puente de prueba', exact: true }).click();
  await shot('infrastructure');
  await view(page)
    .getByRole('button', { name: /^(Cerrar|Volver|Listo)$/, exact: true })
    .click();
  await card(page).getByRole('button', { name: 'Casa entera', exact: true }).click();
  await chooseTheme(page, card(page), 'dark');
  await shot('appearance');
  await openMeter(page);
  await shot('meter-dark');
  await view(page)
    .getByRole('button', { name: /^(Cerrar|Volver|Listo)$/, exact: true })
    .click();
  await now(page);
  await shot('now-dark');
  await view(page).locator('.bwrap[data-block=alerts] .rli', { hasText: 'Fuga' }).first().click();
  await shot('alert');
  await view(page)
    .getByRole('button', { name: /^(Cerrar|Volver|Listo)$/, exact: true })
    .click();
  await card(page).getByRole('button', { name: 'Encuadrar Entrada', exact: true }).press('Enter');
  await now(page);
  await shot('empty');
  await page.goto('/docs/vision-mockup.html#s8');
  if (info.project.name === 'mobile')
    await page
      .locator('#s8 ~ .phones .phone')
      .first()
      .evaluate(node => node.scrollIntoView({ block: 'start' }));
  else await page.locator('#s8').evaluate(node => node.scrollIntoView({ block: 'start' }));
  await shot('reference-device');
  await page.goto('/docs/vision-mockup.html#s1');
  if (info.project.name === 'mobile')
    await page.locator('#phone').evaluate(node => node.scrollIntoView({ block: 'start' }));
  else await page.locator('#s1').evaluate(node => node.scrollIntoView({ block: 'start' }));
  await shot('reference-now');
  await page.goto('/docs/vision-mockup.html#s6');
  await page.locator('#s6').evaluate(node => node.scrollIntoView({ block: 'start' }));
  await shot('reference-components');
});
