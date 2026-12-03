import { openSettings } from '../browser/shell-helpers.mjs';
import { test, expect } from '../browser/local-test.mjs';

// 0.13 Automations, as in the approved mockup. They are saved through Home Assistant's
// automation editor API, faked here with invented data.
const card = page => page.locator('homemanager-card');
const editor = page => card(page).locator('homemanager-editor');
const draft = page => page.evaluate(() => window.testHarness.card.getDraftConfiguration());

/** HA's REST helper for automations, and the notifications subscription, in memory. */
async function fakeAutomations(page) {
  await page.evaluate(() => {
    const { hass, card } = window.testHarness;
    const store = (window.automationStore = {});
    window.apiCalls = [];
    window.pushNotifications = () => {};
    hass.callApi = async (method, path, data) => {
      window.apiCalls.push({ method, path, data: data && structuredClone(data) });
      const id = decodeURIComponent(path.split('/').pop());
      const entity = config => `automation.${config.alias.toLowerCase().replace(/[^a-z0-9]+/g, '_')}`;
      if (method === 'POST') {
        store[id] = structuredClone(data);
        for (const [key, value] of Object.entries(hass.states))
          if (key.startsWith('automation.') && value.attributes.id === id) delete hass.states[key];
        hass.states[entity(data)] = { state: 'on', attributes: { id, friendly_name: data.alias }, last_updated: '' };
        card.hass = { ...hass };
        return { result: 'ok' };
      }
      if (method === 'DELETE') {
        delete store[id];
        for (const [key, value] of Object.entries(hass.states))
          if (key.startsWith('automation.') && value.attributes.id === id) delete hass.states[key];
        card.hass = { ...hass };
        return { result: 'ok' };
      }
      if (!store[id]) throw new Error('not found');
      return structuredClone(store[id]);
    };
    hass.connection.subscribeMessage = async (callback, message) => {
      if (message.type === 'persistent_notification/subscribe') {
        window.pushNotifications = notifications => callback({ type: 'added', notifications });
        callback({ type: 'current', notifications: {} });
      }
      if (message.type === 'homemanager/timers/subscribe') {
        window.pushTimers = () => callback({ timers: Object.values(window.timerStore) });
        window.pushTimers();
        return () => (window.pushTimers = () => {});
      }
      return () => {};
    };
    window.timerStore = {};
    window.pushTimers = () => {};
    const stamp = new Date().toISOString();
    Object.assign(hass.states, {
      'person.synthetic': { state: 'home', attributes: { friendly_name: 'Synthetic person' }, last_updated: stamp },
      'binary_sensor.synthetic_door': {
        state: 'off',
        attributes: { friendly_name: 'Synthetic door', device_class: 'door' },
        last_updated: stamp,
      },
      'sensor.synthetic_count': { state: '3', attributes: { friendly_name: 'Synthetic count' }, last_updated: stamp },
      'sun.sun': { state: 'below_horizon', attributes: { friendly_name: 'Sun' }, last_updated: stamp },
      'button.synthetic_tv_power': {
        state: 'unknown',
        attributes: { friendly_name: 'Synthetic TV Power', homemanager_ir_remote: 'synthetic-tv' },
        last_updated: stamp,
      },
    });
    hass.entities = { ...(hass.entities ?? {}), 'button.synthetic_tv_power': { device_id: 'synthetic-tv-device' } };
    hass.devices = { ...(hass.devices ?? {}), 'synthetic-tv-device': { name: 'Synthetic TV' } };
    hass.services = { ...hass.services, notify: { mobile_app_synthetic_phone: {}, persistent_notification: {} } };
    const traces = (window.traces = {});
    const callWS = hass.callWS.bind(hass);
    hass.callWS = async message => {
      if (message.type === 'trace/list') return traces[message.item_id] ?? [];
      if (message.type === 'homemanager/timers/start') {
        const { type, ...rest } = message;
        const id = 't' + Object.keys(window.timerStore).length;
        const end = new Date(Date.now() + rest.minutes * 60000).toISOString();
        window.timerStore[id] = { id, data: {}, ...rest, end, type: undefined };
        delete window.timerStore[id].type;
        window.pushTimers();
        return window.timerStore[id];
      }
      if (message.type === 'homemanager/timers/cancel') {
        delete window.timerStore[message.timer_id];
        window.pushTimers();
        return null;
      }
      return callWS(message);
    };
    const callService = hass.callService.bind(hass);
    hass.callService = async (domain, service, data, target) => {
      if (domain === 'automation' && service === 'trigger') {
        const id = hass.states[target.entity_id]?.attributes.id;
        (traces[id] ??= []).push({
          timestamp: { start: new Date().toISOString(), finish: new Date().toISOString() },
          state: 'stopped',
          script_execution: 'finished',
        });
      }
      return callService(domain, service, data, target);
    };
    hass.states['sensor.aire_demo_power'] = {
      state: '420',
      attributes: { friendly_name: 'Aire demo potencia', unit_of_measurement: 'W', device_class: 'power' },
    };
    card.hass = { ...hass };
  });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/tests/browser/fixtures/card.html');
  await page.waitForFunction(() => window.testHarnessReady);
  await fakeAutomations(page);
});

const section = page => editor(page).locator('homemanager-automations-23');
const lastPost = page =>
  page.evaluate(() => window.apiCalls.filter(call => call.method === 'POST').at(-1) ?? null);
/** Picks an option in one of the mockup's dropdowns. */
async function pick(page, label, option, search) {
  await section(page).locator(`.dd-cur[aria-label="${label}"]`).last().click();
  if (search) await section(page).locator('.dd-q input').fill(search);
  await section(page).getByRole('option', { name: option }).first().click();
}

test('an automation is built as in the mockup (When, Only if, Do) and saved as a Home Assistant automation', async ({
  page,
}) => {
  await openSettings(page);
  await editor(page).locator('.nb-row[data-settings="automations-section"]').click();
  await expect(section(page).locator('.sec').first()).toContainText('Automatizaciones · 0');
  await section(page).getByRole('button', { name: 'Nueva automatización' }).click();
  await section(page).getByRole('textbox', { name: 'Nombre' }).fill('Dormir');
  // When: at a time, on weekdays.
  await pick(page, 'Agregar cuándo', 'A una hora');
  await section(page).getByLabel('Hora', { exact: true }).fill('23:15');
  // Only if: any of a group (someone home), and none of another (the door open).
  await pick(page, 'Agregar condición', 'Un grupo');
  await section(page).locator('.cg23.nested .seg').getByRole('radio', { name: 'Alguna' }).click();
  await section(page).locator('.cg23.nested .dd-cur[aria-label="Agregar condición"]').click();
  await section(page).getByRole('option', { name: 'Un estado' }).click();
  await expect(section(page).locator('.cg23.nested .au-row')).toContainText('Synthetic person');
  // Do: turn a light off (found by searching), press a learned button, and leave an alert in Now.
  await pick(page, 'Agregar acción', 'Un aparato');
  await pick(page, 'Qué aparato', 'Synthetic spare light', 'spare');
  await pick(page, 'Qué hace', 'Apagar');
  await pick(page, 'Agregar acción', 'Botón de un control');
  await expect(section(page).locator('.dd-cur[aria-label="Qué control"]')).toContainText('Synthetic TV');
  await pick(page, 'Qué botón', 'Power');
  await pick(page, 'Agregar acción', 'Avisar');
  await pick(page, 'A quién', 'Alerta en Ahora');
  await section(page).getByRole('textbox', { name: 'Mensaje' }).fill('Buenas noches');
  // Saved as you go, with a readable id from its name.
  await expect.poll(async () => (await lastPost(page))?.data.actions.length, { timeout: 8000 }).toBe(3);
  const saved = await lastPost(page);
  expect(saved.path).toBe('config/automation/config/homemanager_dormir');
  expect(saved.data.alias).toBe('Dormir');
  expect(saved.data.triggers).toEqual([{ trigger: 'time', at: '23:15:00', id: 'hora_1' }]);
  expect(saved.data.conditions[0]).toEqual({ condition: 'time', weekday: ['mon', 'tue', 'wed', 'thu', 'fri'] });
  expect(saved.data.conditions[1]).toEqual({
    condition: 'or',
    conditions: [{ condition: 'state', entity_id: 'person.synthetic', state: 'home' }],
  });
  expect(saved.data.actions).toEqual([
    { action: 'light.turn_off', target: { entity_id: 'light.synthetic_spare' } },
    { action: 'button.press', target: { entity_id: 'button.synthetic_tv_power' } },
    {
      action: 'persistent_notification.create',
      data: { notification_id: 'homemanager:fail:homemanager_dormir:step1', title: 'Dormir', message: 'Buenas noches' },
    },
  ]);
  expect(saved.data.variables.homemanager.v).toBe(23);
  // «</>» shows what Home Assistant keeps.
  await section(page).getByRole('button', { name: 'Cómo queda en Home Assistant' }).click();
  await expect(section(page).locator('pre.yaml23')).toContainText('action: light.turn_off');
  // ★ Button in Now goes in the plan.
  await section(page).getByRole('switch', { name: 'Botón en Ahora' }).click();
  await expect
    .poll(async () => (await draft(page)).pinnedAutomations)
    .toEqual([{ id: 'homemanager_dormir', icon: 'mdi:clock-outline' }]);
  // Run now: HA runs it; its own record says how it went.
  await section(page).getByRole('button', { name: 'Probar ahora' }).click();
  await expect
    .poll(() => page.evaluate(() => window.testHarness.calls.find(call => call.service === 'trigger')))
    .toEqual({
      domain: 'automation',
      service: 'trigger',
      data: { skip_condition: true },
      target: { entity_id: 'automation.dormir' },
    });
  await expect(section(page).locator('.au-run')).toContainText('Listo: corrió bien.', { timeout: 8000 });
  await section(page).getByRole('button', { name: 'Historial' }).click();
  await expect(section(page).locator('.tl19 .tl-row')).toHaveCount(1);
  // Its switch pauses it in HA.
  await section(page).getByRole('switch', { name: 'Activa · Dormir' }).click();
  await expect
    .poll(() => page.evaluate(() => window.testHarness.calls.at(-1)))
    .toEqual({ domain: 'automation', service: 'turn_off', data: {}, target: { entity_id: 'automation.dormir' } });
  // Deleting asks first, removes it from HA and from Now.
  await section(page).getByRole('button', { name: 'Borrar automatización' }).click();
  await section(page).locator('.confirm').getByRole('button', { name: 'Borrar' }).click();
  await expect(section(page).locator('.sec').first()).toContainText('Automatizaciones · 0');
  await expect.poll(() => page.evaluate(() => Object.keys(window.automationStore))).toEqual([]);
  await expect.poll(async () => (await draft(page)).pinnedAutomations).toBeUndefined();
});

test('a value shows its unit only when Home Assistant gives one, and states are the real ones', async ({ page }) => {
  await openSettings(page, 'automations-section');
  await section(page).getByRole('button', { name: 'Nueva automatización' }).click();
  await pick(page, 'Agregar cuándo', 'Un valor pasa un límite');
  await pick(page, 'Qué valor', 'Synthetic temperature', 'temp');
  await expect(section(page).locator('.au-row .step19 .u').first()).toHaveText('°C');
  await pick(page, 'Qué valor', 'Synthetic count', 'count');
  await expect(section(page).locator('.au-row .step19 .u').first()).toHaveText('');
  await pick(page, 'Agregar cuándo', 'Cambia un estado');
  await pick(page, 'Qué cambia', 'Synthetic door', 'door');
  await section(page).locator('.dd-cur[aria-label="Pasa a"]').last().click();
  const states = await section(page).locator('.dd-list [role=option] b').allTextContents();
  expect(states).toEqual(['Abierta', 'Cerrada']);
});

test('0.16: the Automations block in Now runs a ★ automation and pauses it; a failure is an alert there', async ({ page }) => {
  await page.evaluate(async () => {
    const { card, hass } = window.testHarness;
    await hass.callApi('POST', 'config/automation/config/homemanager_salir', {
      id: 'homemanager_salir',
      alias: 'Salir',
      triggers: [],
      conditions: [],
      actions: [],
      variables: {
        homemanager: { v: 23, name: 'Salir', when: [], only: { op: 'and', items: [] }, acts: [{ k: 'notify', to: 'hm', msg: 'Listo' }] },
      },
    });
    const next = structuredClone(card.getDraftConfiguration());
    next.pinnedAutomations = [{ id: 'homemanager_salir', icon: 'mdi:gesture-tap' }];
    card.change(next);
  });
  const now = page.locator('homemanager-insights');
  const handle = now.locator('.insights-handle');
  if (await handle.isVisible()) await handle.click();
  const block = now.locator('.bwrap[data-block=autos]');
  await expect(block.locator('.aurow')).toContainText('Salir');
  // ▶ runs it in Home Assistant, skipping its conditions.
  await block.getByRole('button', { name: 'Correr Salir', exact: true }).click();
  await expect
    .poll(() => page.evaluate(() => window.testHarness.calls.find(call => call.service === 'trigger')))
    .toEqual({
      domain: 'automation',
      service: 'trigger',
      data: { skip_condition: true },
      target: { entity_id: 'automation.salir' },
    });
  // Its switch pauses it.
  await block.getByRole('switch').click();
  await expect
    .poll(() => page.evaluate(() => window.testHarness.calls.find(call => call.service === 'turn_off')?.domain))
    .toBe('automation');
  // The automation's failure, left as an HA notification, shows in Now's Alerts block.
  await page.evaluate(() =>
    window.pushNotifications({
      'homemanager:fail:homemanager_salir:synthetic-light': {
        notification_id: 'homemanager:fail:homemanager_salir:synthetic-light',
        title: 'Salir',
        message: 'La luz sigue prendida',
      },
    }),
  );
  await expect(now.locator('.bwrap[data-block=alerts] .rli')).toContainText('Salir', { timeout: 5000 });
});

test('a timer is started from Settings, runs in Home Assistant, and can be cancelled', async ({ page }) => {
  await openSettings(page, 'automations-section');
  await expect(section(page).locator('.sec').nth(1)).toHaveText('Temporizadores · 0');
  await expect(section(page).locator('.li', { hasText: 'No hay temporizadores corriendo.' })).toBeVisible();
  await section(page).getByRole('button', { name: 'Nuevo temporizador' }).click();
  // A device and one of its actions without a value; a learned remote offers its buttons.
  await pick(page, 'Aparato', 'Synthetic spare light');
  await expect(section(page).locator('.dd-cur[aria-label="Qué hace"]')).toContainText('Apagar');
  await section(page).locator('.dd-cur[aria-label="Qué hace"]').click();
  expect(await section(page).locator('.dd-list [role=option] b').allTextContents()).toEqual(['Prender', 'Apagar', 'Cambiar']);
  await page.keyboard.press('Escape');
  await section(page).getByRole('button', { name: 'Iniciar' }).click();
  await expect.poll(() => page.evaluate(() => Object.values(window.timerStore).map(t => [t.entity_id, t.service, t.minutes]))).toEqual([
    ['light.synthetic_spare', 'turn_off', 30],
  ]);
  await expect(section(page).locator('.li.tmr')).toContainText('Synthetic spare light › Apagar');
  await expect(section(page).locator('.li.tmr .sub')).toHaveText(/en (29|30) min/);
  await section(page).getByRole('button', { name: 'Nuevo temporizador' }).click();
  await pick(page, 'Aparato', 'Synthetic TV');
  await expect(section(page).locator('.dd-cur[aria-label="Qué hace"]')).toContainText('Power');
  await section(page).getByRole('button', { name: 'Iniciar' }).click();
  await expect(section(page).locator('.li.tmr')).toHaveCount(2);
  await expect(section(page).locator('.li.tmr').nth(1)).toContainText('Synthetic TV › Power');
  expect(await page.evaluate(() => Object.values(window.timerStore)[1].service)).toBe('press');
  await section(page).locator('.li.tmr').first().getByRole('button', { name: 'Cancelar temporizador' }).click();
  await expect(section(page).locator('.li.tmr')).toHaveCount(1);
  expect(await page.evaluate(() => Object.keys(window.timerStore))).toEqual(['t1']);
});

test('0.16: Escape closes a list, then the open automation, then the screen', async ({ page }) => {
  await openSettings(page);
  await editor(page).locator('.nb-row[data-settings="automations-section"]').click();
  await section(page).getByRole('button', { name: 'Nueva automatización' }).click();
  await expect(section(page).locator('.au-ed')).toBeVisible();
  await section(page).locator('.dd-cur[aria-label="Agregar cuándo"]').click();
  await expect(section(page).locator('.dd-list')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(section(page).locator('.dd-list')).toHaveCount(0);
  await expect(section(page).locator('.au-ed')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(section(page).locator('.au-ed')).toHaveCount(0);
  await expect(section(page)).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(section(page)).toBeHidden();
});
