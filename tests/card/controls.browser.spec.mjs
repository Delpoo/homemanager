import { openCardMenu } from '../browser/shell-helpers.mjs';
import { picker } from '../browser/device-picker-helpers.mjs';
import { test, expect } from '../browser/local-test.mjs';

// Device controls (contract V2, optional): what a tap runs, the controls of the
// panel and the ones pinned next to the symbol. RF data is a synthetic stand-in
// for rf_websocket.py; no real remote or household data.
const card = page => page.locator('homemanager-card');
const button = (page, name) =>
  card(page).getByRole('button', {
    name:
      name === 'Guardar dispositivo' ? /^(Guardar dispositivo|Listo)$/ : name === 'Cerrar' ? /^(Cerrar|Volver|Listo)$/ : name,
    exact: true,
  });
const draft = page => page.evaluate(() => window.testHarness.card.getDraftConfiguration());
const calls = page => page.evaluate(() => window.testHarness.calls.map(call => `${call.domain}.${call.service}`));
const remote = {
  id: 'techo',
  name: 'Techo',
  icon: 'mdi:ceiling-fan',
  description: null,
  transmitter: 'tx_a',
  protocol: 1,
  nbits: 24,
  pulse_us: 400,
  repeats: 5,
  wait_us: 0,
  measured_pulse_us: 400,
  buttons: [
    { id: 'luz', name: 'Luz', icon: null, fingerprint: 'aaaa0000' },
    { id: 'off', name: 'Apagar', icon: null, fingerprint: 'bbbb0000' },
  ],
  parts: [],
  layout: null,
};

/** Replaces the light device's bindings (and adds plan actions) in the live card. */
async function configure(page, change) {
  await page.evaluate(source => {
    const config = window.testHarness.config;
    new Function('config', source)(config);
    window.testHarness.card.setConfig(config);
    window.testHarness.card.hass = { ...window.testHarness.hass };
  }, `(${change})(config)`);
}
const cycle = config => {
  const configuration = config.configuration;
  configuration.actions['light-on'] = {
    domain: 'light',
    service: 'turn_on',
    target: { entity_id: 'light.synthetic_light' },
  };
  configuration.actions['light-off'] = {
    domain: 'light',
    service: 'turn_off',
    target: { entity_id: 'light.synthetic_light' },
  };
  Object.assign(configuration.catalog.devices[0].bindings, {
    primaryAction: null,
    controls: [
      {
        id: 'power',
        type: 'cycle',
        label: 'Encender / Apagar',
        steps: [
          { actionId: 'light-on', label: 'Encender', icon: 'mdi:lightbulb' },
          { actionId: 'light-off', label: 'Apagar', icon: 'mdi:lightbulb-off' },
        ],
      },
    ],
    tap: 'power',
  });
};

test.beforeEach(async ({ page }) => {
  await page.addInitScript(() => {
    if (!sessionStorage.getItem('homemanager-synthetic-started')) {
      localStorage.clear();
      sessionStorage.setItem('homemanager-synthetic-started', 'yes');
    }
  });
  await page.goto('/tests/browser/fixtures/card.html');
  await page.waitForFunction(() => window.testHarnessReady);
  await page.evaluate(remote => {
    const { hass } = window.testHarness;
    window.rfPressed = [];
    const base = hass.callWS.bind(hass);
    hass.callWS = async message => {
      if (message.type === 'homemanager/rf/library') return { remotes: [structuredClone(remote)] };
      if (message.type === 'homemanager/rf/press') {
        window.rfPressed.push(message.button_id);
        return { result: 'sent' };
      }
      return base(message);
    };
    hass.services.button = { press: { fields: {} } };
    hass.states['button.techo_1h'] = {
      state: 'unknown',
      attributes: { friendly_name: 'Techo 1H', homemanager_remote_button: 'techo' },
      last_updated: new Date().toISOString(),
    };
    window.testHarness.card.hass = { ...hass };
  }, remote);
});

async function hold(page, name) {
  const marker = button(page, name);
  // Waits until the symbol is stable (the plan may still be framing itself).
  await marker.click({ trial: true });
  const box = await marker.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(650);
  await page.mouse.up();
}

test('a cycle sends its next step on each tap, says what was sent and shows the step icon', async ({ page }) => {
  await configure(page, cycle);
  const symbol = button(page, 'Luz de prueba');
  // The light is off: the next step is "Encender".
  await expect(symbol).toHaveAttribute('aria-description', /Tocar: Encender/);
  await symbol.click();
  await expect.poll(() => calls(page)).toEqual(['light.turn_on']);
  await expect(card(page).locator('.sent-note')).toHaveText('Enviado: Encender');
  // Home Assistant reports it on: the cycle follows the live state.
  await page.evaluate(() => {
    const { hass } = window.testHarness;
    hass.states['light.synthetic_light'] = { ...hass.states['light.synthetic_light'], state: 'on' };
    window.testHarness.card.hass = { ...hass };
  });
  await expect(symbol).toHaveAttribute('data-icon', 'mdi:lightbulb');
  await expect(symbol).toHaveAttribute('aria-description', /Tocar: Apagar/);
  await symbol.click();
  await expect.poll(() => calls(page)).toEqual(['light.turn_on', 'light.turn_off']);
  // Sent is never a confirmation: the persisted state stays unknown.
  expect((await draft(page)).catalog.devices[0].state).toEqual({ value: 'unknown', confidence: 'unknown' });
});

test('0.15 (P10): holding opens the Control tab of its screen, and the next tap is not swallowed', async ({ page }) => {
  await configure(page, cycle);
  await hold(page, 'Luz de prueba');
  const screen = card(page).locator('homemanager-insights');
  await expect(screen.getByRole('tab', { name: 'Control' })).toHaveAttribute('aria-selected', 'true');
  // 0.15 (mockup v18): its full control is Home Assistant's own: the switch turns the light on.
  await screen.locator('homemanager-ha-control').getByRole('switch').click();
  await expect.poll(() => calls(page)).toEqual(['light.turn_on']);
  expect(await page.evaluate(() => window.testHarness.calls.length)).toBe(1);
  // The tap bound to the cycle still sends its next step.
  await button(page, 'Luz de prueba').click();
  await expect.poll(() => calls(page)).toEqual(['light.turn_on', 'light.turn_on']);
});

test('0.15 (P9): a tap opens the screen even in a 0.5 plan; its quick actions are in the Control tab', async ({
  page,
}) => {
  await configure(page, config => {
    config.configuration.catalog.devices[0].bindings.quickActions = [
      { id: 'quick-1', label: 'Alternar luz', actionId: 'synthetic-light-toggle' },
    ];
  });
  await button(page, 'Luz de prueba').click();
  const screen = card(page).locator('homemanager-insights');
  await expect(screen.getByRole('heading', { name: 'Luz de prueba' })).toBeVisible();
  expect(await page.evaluate(() => window.testHarness.calls.length)).toBe(0);
  await button(page, 'Luz de prueba').press('Shift+Enter');
  // 0.15 (mockup v18): the Control tab is the light's full control (old quick actions are from before).
  await screen.locator('homemanager-ha-control').getByRole('switch').click();
  await expect.poll(() => calls(page)).toEqual(['light.turn_on']);
});

test('the note says when the RF signal was heard on air, without claiming the device changed', async ({ page }) => {
  await configure(page, config => {
    const configuration = config.configuration;
    configuration.actions['techo-1h'] = {
      domain: 'button',
      service: 'press',
      target: { entity_id: 'button.techo_1h' },
    };
    Object.assign(configuration.catalog.devices[0].bindings, {
      primaryAction: null,
      controls: [{ id: 'timer', type: 'button', label: '1H', steps: [{ actionId: 'techo-1h' }] }],
      tap: 'timer',
    });
  });
  await button(page, 'Luz de prueba').click();
  const note = card(page).locator('.sent-note');
  await expect(note).toHaveText('Enviado: 1H');
  // The integration reports the echo of this transmission on the entity.
  await page.evaluate(() => {
    const { hass } = window.testHarness;
    hass.states['button.techo_1h'] = {
      ...hass.states['button.techo_1h'],
      attributes: {
        ...hass.states['button.techo_1h'].attributes,
        homemanager_on_air: { at: new Date().toISOString(), result: 'heard', by: 'Athom' },
      },
    };
    window.testHarness.card.hass = { ...hass };
  });
  await expect(note).toHaveText('Enviado: 1H · en el aire');
});

test('0.15 (mockup v18): a light shows its full control in the sheet, not the old button builder', async ({ page }) => {
  await openCardMenu(page);
  await button(page, 'Editar plano').click();
  await button(page, 'Luz de prueba').click();
  const editor = card(page).locator('homemanager-editor');
  const section = editor.locator('#device-controls-section');
  if (!(await section.evaluate(node => node.open))) await section.locator(':scope > summary').click();
  await expect(section.locator('.cm-card').getByText('Control completo', { exact: true })).toBeVisible();
  await expect(section.locator('[data-cm-ha] homemanager-ha-control')).toHaveCount(1);
  for (const old of ['Pulsador', 'Ciclo', 'Selector'])
    await expect(editor.getByRole('button', { name: old, exact: true })).toHaveCount(0);
  // Its pieces can go on the plan.
  await expect(section.getByRole('switch', { name: /^En el plano: / }).first()).toBeVisible();
  await editor.getByRole('button', { name: /^(Guardar dispositivo|Listo)$/, exact: true }).click();
  expect(await page.evaluate(() => window.testHarness.calls)).toEqual([]);
});

test('icon and entity choosers offer suggestions with nothing typed, filter while typing and scroll', async ({
  page,
}) => {
  await openCardMenu(page);
  await button(page, 'Editar plano').click();
  await button(page, 'Luz de prueba').click();
  const editor = card(page).locator('homemanager-editor');
  for (const id of ['device-binding', 'device-controls-section', 'device-remote', 'module-gestures']) {
    const section = editor.locator('#' + id);
    if ((await section.isVisible()) && !(await section.evaluate(node => node.open)))
      await section.locator(':scope > summary').click();
  }
  // Entity: focusing shows every entity, the current one first.
  await editor.getByRole('button', { name: /^(Vincular dispositivo|Cambiar dispositivo)$/ }).click();
  await picker(page).getByRole('button', { name: 'Buscar cualquier entidad', exact: true }).click();
  expect(await picker(page).locator('[data-action=entity]').count()).toBeGreaterThan(2);
  await picker(page).getByRole('searchbox').fill('spare');
  await expect(picker(page).locator('[data-action=entity]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  // Icon: the grid opens with suggestions and filters by Spanish words.
  // E02: Escape goes back from advanced search; the next Escape leaves linking.
  await page.keyboard.press('Escape');
  await editor.getByRole('button', { name: 'Icono del dispositivo', exact: true }).click();
  const grid = editor.getByRole('listbox', { name: 'Iconos' });
  expect(await grid.getByRole('option').count()).toBeGreaterThan(50);
  expect(await grid.evaluate(node => node.scrollHeight > node.clientHeight)).toBe(true);
  await editor.getByRole('searchbox', { name: 'Buscar icono' }).fill('ventilador');
  await grid.getByRole('option', { name: 'fan', exact: true }).click();
  await expect(editor.locator('input[name=icon]')).toHaveValue('mdi:fan');
  // Esc on a chooser does not close the whole sheet.
  await editor.getByRole('button', { name: 'Icono del dispositivo', exact: true }).click();
  await page.keyboard.press('Escape');
  await expect(editor.getByRole('button', { name: /^(Guardar dispositivo|Listo)$/, exact: true })).toBeVisible();
});
