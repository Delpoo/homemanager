import { showSection, openSettings } from '../browser/shell-helpers.mjs';
import { chromium, expect } from '@playwright/test';
import { readFileSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';

const credentials = JSON.parse(readFileSync(process.env.HM_E2E_CREDENTIALS, 'utf8'));
const base = credentials.hassUrl;
assert.match(base, /^http:\/\/(127\.0\.0\.1|localhost):18139$/, 'Only the disposable CI instance is allowed');
const response = await fetch(base + '/auth/token', {
  method: 'POST',
  headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
  body: new URLSearchParams({
    grant_type: 'refresh_token',
    refresh_token: credentials.tokens.refresh_token,
    client_id: credentials.clientId,
  }),
});
assert.ok(response.ok);
Object.assign(credentials.tokens, await response.json());
const ws = message =>
  new Promise((resolve, reject) => {
    const socket = new WebSocket(base.replace('http:', 'ws:') + '/api/websocket');
    const timer = setTimeout(() => {
      socket.close();
      reject(Error('Test websocket timed out'));
    }, 15000);
    socket.onmessage = event => {
      const data = JSON.parse(event.data);
      if (data.type === 'auth_required')
        socket.send(JSON.stringify({ type: 'auth', access_token: credentials.tokens.access_token }));
      if (data.type === 'auth_ok') socket.send(JSON.stringify({ id: 1, ...message }));
      if (data.id === 1) {
        clearTimeout(timer);
        socket.close();
        data.success ? resolve(data.result) : reject(Error(data.error?.message));
      }
    };
    socket.onerror = reject;
  });
const plan =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 200 100"><rect id="room-living" width="100" height="100" fill="#ddeedd"/><rect id="room-office" x="100" width="100" height="100" fill="#eeeeff"/></svg>';
const config = {
  schemaVersion: 2,
  rooms: [
    { id: 'living', label: 'Living' },
    { id: 'office', label: 'Office' },
  ],
  catalog: {
    schemaVersion: 2,
    devices: [
      {
        id: 'lamp',
        roomId: 'living',
        kind: 'light',
        position: { x: 0.25, y: 0.5 },
        mobility: 'editable',
        display: { label: 'Lámpara E2E', icon: 'mdi:lamp' },
        bindings: { entityId: 'light.e2e_lamp', primaryAction: 'lamp-toggle', advancedPopupId: null },
        state: { value: 'unknown', confidence: 'unknown' },
      },
    ],
  },
  architecture: { format: 'svg', content: plan },
  actions: { 'lamp-toggle': { domain: 'light', service: 'toggle', target: { entity_id: 'light.e2e_lamp' } } },
  panels: {},
  stateSources: {},
};
// Re-runnable by hand on the same disposable instance: the test home of a previous run leaves first.
const previous = await ws({ type: 'homemanager/home/get', home_id: 'e2e-redesign' }).catch(() => null);
if (previous)
  await ws({ type: 'homemanager/home/delete', home_id: 'e2e-redesign', expected_revision: previous.revision });
await ws({ type: 'homemanager/home/save', home_id: 'e2e-redesign', expected_revision: null, configuration: config });
const state = await fetch(base + '/api/states/sensor.e2e_temperature', {
  method: 'POST',
  headers: { Authorization: 'Bearer ' + credentials.tokens.access_token, 'Content-Type': 'application/json' },
  body: JSON.stringify({
    state: '22',
    attributes: { friendly_name: 'Temperatura E2E', device_class: 'temperature', unit_of_measurement: '°C' },
  }),
});
assert.ok(state.ok);
const browser = await chromium.launch(
  process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM_EXECUTABLE } : {},
);
const context = await browser.newContext({
  viewport: { width: 1440, height: 900 },
  acceptDownloads: true,
});
await context.addInitScript(
  ([tokens, hassUrl, clientId]) => {
    localStorage.setItem(
      'hassTokens',
      JSON.stringify({ ...tokens, hassUrl, clientId, expires: Date.now() + tokens.expires_in * 1000 }),
    );
  },
  [credentials.tokens, base, credentials.clientId],
);
const page = await context.newPage();
await page.addInitScript(() => {
  window.addEventListener('unhandledrejection', event => {
    const reason = event.reason;
    console.info(
      'E2E frontend rejection:',
      JSON.stringify({ code: reason?.code, message: reason?.message, name: reason?.name }),
    );
  });
});
page.on('console', message => {
  if (message.text().startsWith('E2E frontend rejection:')) console.log(message.text());
});
page.on('websocket', socket => {
  const commands = new Map();
  socket.on('framesent', ({ payload }) => {
    try {
      const message = JSON.parse(String(payload));
      if (message.id && message.type) commands.set(message.id, message.type);
    } catch {
      /* Non-JSON transport frames. */
    }
  });
  socket.on('framereceived', ({ payload }) => {
    try {
      const message = JSON.parse(String(payload));
      if (message.type === 'result' && message.success === false)
        console.log(
          'Frontend websocket error:',
          JSON.stringify({ command: commands.get(message.id), error: message.error }),
        );
    } catch {
      /* Non-JSON transport frames. */
    }
  });
});
const errors = [];
const frontendErrors = [];
page.on('pageerror', error => {
  frontendErrors.push(error.message);
  if (String(error.stack).includes('/homemanager_files/')) errors.push(error.message);
});
mkdirSync('.work/e2e-redesign', { recursive: true });
try {
  await ws({ type: 'get_services' });
  // The sidebar panel is the new interface (src/hm-ui, its own bundle). Until it reads the home (stages 3 and 4),
  // this checks it starts in the real HA frontend, takes its place on every screen and follows Back.
  await page.goto(base + '/homemanager');
  const app = page.locator('homemanager-app');
  await expect(app).toBeVisible({ timeout: 60000 });
  // HA 2026.10 asks to confirm a non-default HTTP port on a fresh instance (its own dialog).
  for (const name of ['Confirmar', 'Confirm']) {
    const confirmation = page.getByRole('button', { name, exact: true });
    if (await confirmation.isVisible({ timeout: 3000 }).catch(() => false)) await confirmation.click();
  }
  await expect.poll(() => app.evaluate(el => !!el.mounted?.api), { timeout: 60000 }).toBe(true);
  const panelUrl = await page.evaluate(
    () => document.querySelector('home-assistant').hass.panels.homemanager.config._panel_custom.module_url,
  );
  assert.match(panelUrl, /^\/homemanager_files\/homemanager-app\.js\?v=/);
  // The panel HA serves is the one this copy built (scripts/build.mjs copies it into the integration). Its
  // fingerprint goes in the log, so a run says which build it checked.
  const fingerprint = bytes => createHash('sha256').update(bytes).digest('hex').slice(0, 16);
  const served = fingerprint(Buffer.from(await (await fetch(base + panelUrl)).arrayBuffer()));
  console.log(`Panel bundle served by Home Assistant: ${served}`);
  assert.equal(
    served,
    fingerprint(readFileSync('custom_components/homemanager/frontend/homemanager-app.js')),
    'Home Assistant serves the panel this copy built',
  );
  const place = () =>
    app.evaluate(el => {
      const deep = sel => {
        const queue = [document];
        while (queue.length) {
          const root = queue.shift();
          const hit = root.querySelector(sel);
          if (hit) return hit;
          for (const node of root.querySelectorAll('*')) if (node.shadowRoot) queue.push(node.shadowRoot);
        }
        return null;
      };
      const box = el.getBoundingClientRect();
      const sidebar = deep('ha-sidebar')?.getBoundingClientRect();
      const doc = el.shadowRoot.querySelector('.hm-doc');
      return {
        screen: el.mounted.api.screen(),
        left: Math.round(box.left),
        sidebarRight: sidebar && sidebar.width && sidebar.right > 0 ? Math.round(sidebar.right) : 0,
        fills:
          Math.round(box.right) === innerWidth && Math.round(box.top) === 0 && Math.round(box.bottom) === innerHeight,
        sideways: document.scrollingElement.scrollWidth > innerWidth || doc.scrollWidth > doc.clientWidth + 1,
        menu: !!el.shadowRoot.querySelector('#ha-menu'),
      };
    });
  for (const screen of ['uso', 'ficha', 'controles', 'disenador', 'paneles', 'ajustes']) {
    await app.evaluate((el, screen) => el.mounted.api.tab(screen), screen);
    const at = await place();
    assert.equal(at.screen, screen);
    // HA's sidebar has a 1 px border on its right: the panel starts there.
    assert.ok(
      at.sidebarRight > 0 && Math.abs(at.left - at.sidebarRight) <= 1 && at.fills && !at.sideways,
      JSON.stringify(at),
    );
  }
  console.log('ok: the sidebar panel runs its own bundle and takes its place on every screen');
  // Back of the browser goes back one step of the interface and stays in HomeManager.
  await app.evaluate(el => el.mounted.api.tab('uso'));
  await app.evaluate(el => el.shadowRoot.querySelector('#top-gear').click());
  await expect.poll(() => page.evaluate(() => location.hash)).toBe('#hm/ajustes');
  await page.goBack();
  await expect.poll(() => app.evaluate(el => el.mounted.api.screen())).toBe('uso');
  assert.equal(new URL(page.url()).pathname, '/homemanager');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect.poll(async () => (await place()).menu).toBe(true);
  const phone = await place();
  assert.ok(phone.left === 0 && phone.fills && !phone.sideways, JSON.stringify(phone));
  await page.screenshot({ path: '.work/e2e-redesign/panel-mobile.png' });
  await page.setViewportSize({ width: 1440, height: 900 });
  assert.deepEqual(errors, []);
  console.log('ok: Back walks the panel and a phone gets HA’s menu button, with no errors');
  // The card stays the published piece for dashboards (dist/homemanager.js): the checks of the plan, its editor and
  // Now run on it, on a dashboard, with the integration's «load on all pages» option.
  const entry = (await ws({ type: 'config_entries/get', domain: 'homemanager' }))[0];
  const post = async (path, body) => {
    const reply = await fetch(base + path, {
      method: 'POST',
      headers: { Authorization: 'Bearer ' + credentials.tokens.access_token, 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    });
    assert.ok(reply.ok, path + ': ' + reply.status);
    return reply.json();
  };
  const flow = await post('/api/config/config_entries/options/flow', { handler: entry.entry_id });
  const done = await post('/api/config/config_entries/options/flow/' + flow.flow_id, {
    viewer_user_ids: [],
    load_on_all_pages: true,
  });
  assert.equal(done.type, 'create_entry');
  if (!(await ws({ type: 'lovelace/dashboards/list' })).some(item => item.url_path === 'e2e-plano'))
    await ws({
      type: 'lovelace/dashboards/create',
      url_path: 'e2e-plano',
      title: 'E2E plano',
      mode: 'storage',
      require_admin: false,
      show_in_sidebar: true,
    });
  await ws({
    type: 'lovelace/config/save',
    url_path: 'e2e-plano',
    config: {
      title: 'E2E',
      views: [
        { title: 'Plano', cards: [{ type: 'custom:homemanager-card', card_id: 'plano', home_id: 'e2e-redesign' }] },
      ],
    },
  });
  await page.goto(base + '/e2e-plano/0');
  const card = page.locator('homemanager-card');
  await expect(card.locator('[data-id=lamp] .primary')).toBeVisible({ timeout: 60000 });
  await expect.poll(() => page.evaluate(() => document.querySelector('home-assistant').hass.user.is_admin)).toBe(true);
  console.log('ok: legacy plan loads from actual persistent HA storage');
  await card.getByRole('button', { name: /^(Editar plano|Edit plan)$/ }).click();
  await openSettings(card);
  const editor = card.locator('homemanager-editor');
  // Plan 0.12: every Settings section is a page of its own (#70) and adding is a card (#72).
  await showSection(editor, 'rooms-section');
  const views = editor.locator('homemanager-plan-views-editor');
  // 0.15 (A1): «+ Alternative» under the images.
  await views.getByRole('button', { name: /^(\+ Agregar alternativa|\+ Add alternative)$/ }).click();
  await views.getByLabel(/^(Nombre|Name)$/).fill('E2E alternative');
  await views
    .locator('[data-image]')
    .setInputFiles({ name: 'synthetic.svg', mimeType: 'image/svg+xml', buffer: Buffer.from(plan) });
  await expect(views.locator('[data-preview]')).toBeVisible();
  await views.getByRole('button', { name: /^(Guardar alternativa|Save alternative)$/ }).click();
  await expect(views.getByText('E2E alternative', { exact: true })).toBeVisible();
  console.log('ok: authenticated upload, actual image storage and browser preview');
  await showSection(editor, 'now-section');
  // 0.16 (mockup v23): Now is a board of blocks; «Values» adds one and opens its settings.
  const panel = editor.locator('homemanager-panels-23');
  await panel.getByRole('button', { name: /^(Valores|Values)$/ }).click();
  await panel.locator('.dd-cur[aria-label=Sensor]').first().click();
  await panel.locator('.dd-q input').fill('e2e_temperature');
  await panel.locator('.dd-list [role=option]').first().click();
  // The preview is the same board as everyday use, with the live reading.
  await expect(panel.locator('.bwrap[data-block=tiles]').last()).toContainText('22');
  // Escape closes the block's editor first, then Panels: the 0.13 notebook goes back to its index
  // before closing Settings.
  await page.keyboard.press('Escape');
  await expect(panel.locator('.wzfoot')).toHaveCount(0);
  await expect(panel).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(editor.locator('.settings-page[data-view=list]')).toBeVisible();
  await editor.locator('homemanager-task-screen.settings-dialog .task-close').click();
  await expect(editor.locator('homemanager-task-screen.settings-dialog')).toHaveCount(0);
  await card.getByRole('button', { name: /^(Guardar cambios|Save changes)$/ }).click();
  await expect(card.locator('.shell>.status')).toContainText(/Guardado en Home Assistant|Saved in Home Assistant/, {
    timeout: 30000,
  });
  const saved = await ws({ type: 'homemanager/home/get', home_id: 'e2e-redesign' });
  assert.equal(saved.configuration.planViews.length, 1);
  // Customizing Now starts from the blocks of its template: the new one comes after them.
  const tiles = saved.configuration.boards.now.filter(block => block.type === 'tiles').at(-1);
  assert.equal(tiles?.items[0].src, 'sensor.e2e_temperature');
  assert.deepEqual(saved.configuration.catalog.devices[0].position, { x: 0.25, y: 0.5 });
  console.log('ok: live reading, UI save, backend readback and geometry preservation');
  // 0.15 (E1): the pressed pencil on top ends editing.
  await card.getByRole('button', { name: /^(Salir de edición|Exit editing)$/ }).click();
  await page.reload();
  await expect(card.locator('[data-id=lamp] .primary')).toBeVisible({ timeout: 30000 });
  // P7 (0.15): the image that shows is chosen in Settings › Plan and spaces › Images.
  await openSettings(card);
  await showSection(editor, 'rooms-section');
  await editor
    .locator('homemanager-plan-views-editor')
    .getByRole('button', { name: /^(Mostrar en el plano|Show on the plan)$/ })
    .first()
    .click();
  await expect(card.locator('.plan-image')).toBeVisible();
  await page.keyboard.press('Escape');
  await editor.locator('homemanager-task-screen.settings-dialog .task-close').click();
  await expect(card.locator('homemanager-insights')).toContainText('22');
  const image = saved.configuration.planViews[0].light;
  assert.ok((await ws({ type: 'homemanager/image/get', scope: image.scope, sha256: image.sha256 })).content);
  console.log('ok: actual reload restores image bytes and configured Now panel');
  // P9 (0.15): a tap opens the device's screen; its own control sends to Home Assistant.
  await card.locator('[data-id=lamp] .primary').click();
  const screen = card.locator('homemanager-insights');
  // 0.16: its panel's control block (on / off) sends through HomeManager.
  await screen
    .getByRole('button', { name: /^(Prender \/ apagar|On \/ off)$/ })
    .first()
    .click();
  await expect(screen.locator('.insights-feedback')).toContainText(/Enviado|Sent/, { timeout: 15000 });
  assert.equal(await card.getByText(/^(confirmado|confirmed)$/i).count(), 0);
  console.log('ok: a real HA service is sent without claiming physical confirmation');
  // P4 (0.15): ‹ › move from one space to the next; ⌂ back to the whole home.
  await card.getByRole('button', { name: /^(Espacio siguiente|Next space)$/ }).click();
  await expect.poll(() => card.evaluate(c => c.currentRoom)).not.toBe(null);
  await card.getByRole('button', { name: /^(Casa entera|Whole house|Whole home)$/ }).click();
  await expect.poll(() => card.evaluate(c => c.currentRoom)).toBe(null);
  console.log('ok: mouse room navigation on the actual HA frontend');
  await page.setViewportSize({ width: 390, height: 844 });
  await expect(
    card.locator('homemanager-insights').getByRole('button', { name: /^(Mostrar Ahora|Show Now)$/ }),
  ).toBeVisible();
  assert.ok(await page.evaluate(() => document.documentElement.scrollWidth <= 390));
  await page.screenshot({ path: '.work/e2e-redesign/mobile.png' });
  assert.deepEqual(errors, []);
  console.log('All disposable Home Assistant redesign end-to-end checks passed.');
} catch (error) {
  try {
    console.log('Disposable HA server log:', readFileSync('.work/disposable-ha/process.log', 'utf8').slice(-16000));
  } catch {
    /* Run by hand against another disposable folder. */
  }
  console.log(
    'Frontend diagnostics:',
    JSON.stringify({
      path: new URL(page.url()).pathname,
      appCount: await page.locator('homemanager-app').count(),
      cardCount: await page.locator('homemanager-card').count(),
      messages: await page.locator('.status, .error, .messages').allTextContents(),
      body: (await page.locator('body').innerText()).slice(0, 1600),
      frontendErrors,
      buttons: await page.getByRole('button').allTextContents(),
      accessible: (await page.locator('body').ariaSnapshot()).slice(0, 4000),
    }),
  );
  await page.screenshot({ path: '.work/e2e-redesign/failure.png' }).catch(() => {});
  throw error;
} finally {
  await browser.close();
}
