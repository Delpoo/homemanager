import { test, expect } from '../browser/local-test.mjs';
import { openCardMenu, showSection, openSettings } from '../browser/shell-helpers.mjs';

// 0.16 (mockup v23): Settings › Panels edits Now and each device's screen as blocks, with a live preview.
async function openPanels(page) {
  await page.goto('/tests/browser/fixtures/card.html');
  await page.waitForFunction(() => window.testHarnessReady);
  const card = page.locator('homemanager-card');
  await openCardMenu(page);
  await card.getByRole('button', { name: 'Editar plano', exact: true }).click();
  await openSettings(card);
  const editor = card.locator('homemanager-editor');
  await showSection(editor, 'now-section');
  const panel = editor.locator('homemanager-panels-23');
  await expect(panel).toBeVisible();
  return { card, editor, panel };
}
const nowBlocks = card => card.evaluate(c => c.draft.boards?.now ?? []);
/** A Drop23 list: open it, search and take the first option. */
async function pick(panel, label, query) {
  await panel.locator(`.dd-cur[aria-label="${label}"]`).first().click();
  await panel.locator('.dd-q input').fill(query);
  await panel.locator('.dd-list [role=option]').first().click();
}

test('0.16 (P12): a Control block chooses which remote it shows', async ({ page }) => {
  const { card, panel } = await openPanels(page);
  await panel.getByRole('button', { name: 'Control', exact: true }).click();
  await expect.poll(async () => (await nowBlocks(card)).at(-1)?.type).toBe('controls');
  await pick(panel, 'Qué control', 'light.synthetic_light');
  expect((await nowBlocks(card)).at(-1).ctl).toBe('light.synthetic_light');
  // The preview is the real control: in «Usar» its first buttons (on, off, toggle) are there.
  await panel.getByRole('radio', { name: 'Usar', exact: true }).click();
  const keys = panel.locator('.bwrap[data-block=controls]').last();
  await expect(keys).toContainText('Luz de prueba');
  await expect(keys.getByRole('button', { name: 'Prender', exact: true })).toBeVisible();
  await expect(keys.getByRole('button', { name: 'Apagar', exact: true })).toBeVisible();
  expect(await page.evaluate(() => window.testHarness.calls)).toEqual([]);
});

test('Panels previews a reading live, orders blocks with the arrows and saves', async ({ page }) => {
  const { card, editor, panel } = await openPanels(page);
  // Customizing starts from Now's template.
  const before = await panel.locator('.blk-b').count();
  expect(before).toBeGreaterThan(0);
  await panel.getByRole('button', { name: 'Valores', exact: true }).click();
  await pick(panel, 'Sensor', 'synthetic_temperature');
  await panel.locator('.r .tx').first().fill('Lectura de prueba');
  await expect(panel.locator('.bwrap[data-block=tiles]').last()).toContainText('23');
  // Back to the list: the new block is last; ↑ moves it one up.
  await panel.getByRole('button', { name: 'Volver', exact: true }).first().click();
  await expect(panel.locator('.blk-b')).toHaveCount(before + 1);
  await panel.getByRole('button', { name: 'Subir', exact: true }).last().click();
  const types = (await nowBlocks(card)).map(b => b.type);
  expect(types.at(-2)).toBe('tiles');
  expect(types.length).toBe(before + 1);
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

test('0.16: Escape closes what is open inside Panels, the last first, before the screen', async ({ page }) => {
  const { panel } = await openPanels(page);
  // The list of panels.
  await panel.locator('.ep-cur').click();
  await expect(panel.locator('.ppgrid')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel.locator('.ppgrid')).toHaveCount(0);
  await expect(panel).toBeVisible();
  // A block's editor with a list open in it: the list first, then the editor.
  await panel.getByRole('button', { name: 'Valores', exact: true }).click();
  await expect(panel.locator('.wzfoot')).toBeVisible();
  await panel.locator('.dd-cur[aria-label="Sensor"]').first().click();
  await expect(panel.locator('.dd-list')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel.locator('.dd-list')).toHaveCount(0);
  await expect(panel.locator('.wzfoot')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(panel.locator('.wzfoot')).toHaveCount(0);
  await expect(panel.locator('.ep-cur')).toBeVisible();
  // Nothing open inside: Escape leaves the screen.
  await page.keyboard.press('Escape');
  await expect(panel).toBeHidden();
});
