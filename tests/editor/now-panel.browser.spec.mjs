import { test, expect } from '../browser/local-test.mjs';
import { openCardMenu, showSection, openSettings } from '../browser/shell-helpers.mjs';

test('0.15 (P12): a control block chooses a device, then one of its controls', async ({ page }) => {
  await page.goto('/tests/browser/fixtures/card.html');
  await page.waitForFunction(() => window.testHarnessReady);
  const card = page.locator('homemanager-card');
  await openCardMenu(page);
  await card.getByRole('button', { name: 'Editar plano', exact: true }).click();
  await openSettings(card);
  await showSection(card, 'now-section');
  const panel = card.locator('homemanager-now-panel-editor');
  await panel.getByRole('button', { name: 'Agregar bloque', exact: true }).click();
  await panel.locator('[data-add-type=control]').click();
  const block = () => card.evaluate(c => c.draft.nowPanels.home.at(-1));
  expect((await block()).type).toBe('control');
  await panel.getByLabel('Aparato', { exact: true }).selectOption('synthetic-light');
  expect((await block()).deviceId).toBe('synthetic-light');
  expect((await block()).controlId).toBeUndefined();
});
test('Now editor previews selected readings, orders blocks and saves', async ({ page }) => {
  await page.goto('/tests/browser/fixtures/card.html');
  await page.waitForFunction(() => window.testHarnessReady);
  const card = page.locator('homemanager-card');
  await openCardMenu(page);
  await card.getByRole('button', { name: 'Editar plano', exact: true }).click();
  await openSettings(card);
  const editor = card.locator('homemanager-editor');
  await showSection(editor, 'now-section');
  const panel = editor.locator('homemanager-now-panel-editor');
  // Customizing starts from what Now shows today (#62).
  const before = await panel.locator('.ncard').count();
  await panel.getByRole('button', { name: 'Agregar bloque', exact: true }).click();
  await panel.locator('[data-add-type=readings]').click();
  // 0.15 (mockup v18): the new card opens with its settings; readings are chips, the preview is the card.
  const added = panel.locator('.ncard').last();
  await added.locator('[data-chip=readings][data-value="sensor.synthetic_temperature"]').click();
  await added.getByLabel('Nombre del bloque', { exact: true }).fill('Lectura de prueba');
  await added.getByLabel('Nombre del bloque', { exact: true }).dispatchEvent('change');
  await expect(panel.locator('.ncard').last()).toContainText('23');
  await panel.getByRole('button', { name: 'Agregar bloque', exact: true }).click();
  await panel.locator('[data-add-type=alerts]').click();
  await panel.locator('.ncard').last().locator('[data-offset="-1"]').click();
  const types = await card.evaluate(c => c.draft.nowPanels.home.map(b => b.type));
  expect(types.slice(-2)).toEqual(['alerts', 'readings']);
  expect(types.length).toBe(before + 2);
  // The wall list was removed with wall mode (#61): only the home list is edited.
  await expect(panel.getByLabel('Configuración del panel', { exact: true })).toHaveCount(0);
  await editor.locator('homemanager-task-screen.settings-dialog .task-close').click();
  await card.getByRole('button', { name: 'Guardar cambios', exact: true }).click();
  await expect(card.locator('.shell>.status')).toContainText('Guardado');
  await card.getByRole('button', { name: 'Salir de edición', exact: true }).click();
  expect(await page.evaluate(() => window.testHarness.calls)).toEqual([]);
  await page.reload();
  await page.waitForFunction(() => window.testHarnessReady);
  await expect(card.locator('homemanager-insights')).toContainText('Lectura de prueba');
  await expect(card.locator('homemanager-insights')).toContainText('23');
  expect(await page.evaluate(() => window.testHarness.calls)).toEqual([]);
});
