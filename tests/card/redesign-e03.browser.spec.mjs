import { showSection, openFirstSection, openSettings, revealSymbol } from '../browser/shell-helpers.mjs';
import { test, expect } from '../browser/local-test.mjs';
const card = page => page.locator('homemanager-card');
async function start(page) {
  await page.goto('/tests/browser/fixtures/shell.html');
  await page.waitForFunction(() => window.shellHarnessReady);
}
test('0.15 (P6): the layers button lists four switches, a switch filters, and Settings can hide the button', async ({
  page,
}) => {
  await start(page);
  const button = card(page).getByRole('button', { name: 'Capas', exact: true });
  await button.click();
  const pop = card(page).getByRole('group', { name: 'Capas', exact: true });
  for (const label of ['Controles', 'Sensores', 'Energía', 'Infraestructura'])
    await expect(pop.getByRole('switch', { name: `Mostrar ${label}`, exact: true })).toBeVisible();
  await expect(pop.getByRole('switch', { name: 'Mostrar Infraestructura', exact: true })).toHaveAttribute(
    'aria-checked',
    'false',
  );
  await expect(card(page).locator('[data-id=leak]')).toHaveCount(1);
  await pop.getByRole('switch', { name: 'Mostrar Sensores', exact: true }).click();
  await expect(card(page).locator('[data-id=leak]')).toHaveCount(0);
  await pop.getByRole('switch', { name: 'Mostrar Sensores', exact: true }).click();
  await expect(card(page).locator('[data-id=leak]')).toHaveCount(1);
  await openSettings(card(page));
  await openFirstSection(page);
  const settings = page.getByRole('region', { name: 'Configuración', exact: true });
  // Layers live in Settings › Appearance since #70; 0.15: a switch in a row of its own.
  await showSection(settings, 'appearance-section');
  await settings.getByRole('switch', { name: 'Mostrar capas', exact: true }).click();
  await settings.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await expect(button).toBeHidden();
  await page.reload();
  await page.waitForFunction(() => window.shellHarnessReady);
  await expect(button).toBeHidden();
  await openSettings(card(page));
  await openFirstSection(page);
  await showSection(settings, 'appearance-section');
  await settings.getByRole('switch', { name: 'Mostrar capas', exact: true }).click();
  await settings.getByRole('button', { name: 'Cerrar', exact: true }).click();
  await expect(button).toBeVisible();
});
test('zero alerts stay discreet; a real alert shows ⚠ 1 and leads to the alerts in Now (P13)', async ({ page }) => {
  await start(page);
  const pill = card(page).getByRole('button', { name: 'Alertas', exact: true });
  // With no alerts the pill hides (#76, vision §3).
  await expect(pill).toBeHidden();
  await page.evaluate(() =>
    window.testHarness.updateState('binary_sensor.synthetic_leak', 'on', { device_class: 'moisture' }),
  );
  await expect(pill).toHaveAttribute('data-active', 'true');
  await expect(pill).toHaveAttribute('data-level', 'critical');
  await pill.click();
  const now = card(page).locator('homemanager-insights');
  await expect(now.getByRole('heading', { name: 'Ahora' })).toBeVisible();
  // 0.16: Now is a board of blocks; its Alerts block lists it.
  await expect(now.locator('.bwrap[data-block=alerts] .rli')).not.toHaveCount(0);
  await page.evaluate(() =>
    window.testHarness.updateState('binary_sensor.synthetic_leak', 'off', { device_class: 'moisture' }),
  );
  await expect(pill).toBeHidden();
});
test('healthy and intentionally unlinked symbols stay clean; unavailable and broken links stay visible', async ({
  page,
}) => {
  await start(page);
  // 0.15 (mockup v18): an offline device gets dashes around it and «Offline» under it; the rest stay clean.
  for (const id of ['lamp', 'fan', 'remote'])
    await expect(card(page).locator(`.marker[data-id=${id}][data-offline]`)).toHaveCount(0);
  await page.evaluate(() => window.testHarness.updateState('light.synthetic_light', 'unavailable'));
  await expect(card(page).locator('.marker[data-id=lamp][data-offline]')).toHaveCount(1);
  await expect(card(page).locator('.marker[data-id=lamp] .utag')).toHaveText('Sin conexión');
  await page.evaluate(() => {
    const { card, hass } = window.testHarness;
    delete hass.states['sensor.synthetic_temperature'];
    card.hass = { ...hass };
  });
  await expect(card(page).locator('.marker[data-id=temperature][data-offline]')).toHaveCount(1);
});
test('Spanish and English visits use readable names, states, activity and layer labels', async ({ page }) => {
  await page.goto('/tests/browser/fixtures/device-screen.html');
  await page.waitForFunction(() => window.deviceScreenHarnessReady);
  await card(page).getByRole('button', { name: 'Encuadrar Dormitorio', exact: true }).click();
  await card(page).getByRole('button', { name: 'Aire Dormitorio', exact: true }).click();
  const view = page.locator('homemanager-insights');
  await expect(view.getByRole('radio', { name: 'Calor', exact: true })).toBeVisible();
  await expect(view).not.toContainText(/fan_only|sensor\.|climate\.|Unknown|Toggle|Slider/);
  await page.evaluate(() =>
    window.testHarness.card.activity.record({
      type: 'command',
      commandId: 'example-error',
      status: 'error',
      deviceId: 'cooling',
      detail: 'ha-unavailable',
      at: Date.now(),
    }),
  );
  // 0.15: today's activity is on the device's screen.
  await card(page).getByRole('button', { name: 'Aire Dormitorio', exact: true }).click();
  await expect(view.locator('.dex-log')).toContainText('Home Assistant no está conectado.');
  await expect(view.locator('.dex-log')).not.toContainText('ha-unavailable');
  await page.evaluate(() => {
    const { card, hass } = window.testHarness;
    hass.language = 'en';
    hass.locale.language = 'en-US';
    card.hass = { ...hass };
  });
  await revealSymbol(page, 'Aire Dormitorio');
  await card(page).getByRole('button', { name: 'Aire Dormitorio', exact: true }).click();
  await expect(view.getByRole('radio', { name: 'Heat', exact: true })).toBeVisible();
  await expect(view.getByRole('radio', { name: 'Fan', exact: true }).first()).toBeVisible();
  await view.getByRole('button', { name: 'Back', exact: true }).click();
  await card(page).getByRole('button', { name: 'Layers', exact: true }).click();
  await expect(card(page).getByRole('switch', { name: 'Show Sensors', exact: true })).toBeVisible();
});
