import { openSettings } from '../browser/shell-helpers.mjs';
import { test, expect } from '../browser/local-test.mjs';

// 0.13: Advanced is gone; its parts are reached from where they are used.
const card = page => page.locator('homemanager-card');
const editor = page => card(page).locator('homemanager-editor');
const draft = page => page.evaluate(() => window.testHarness.card.getDraftConfiguration());
test.beforeEach(async ({ page }) => {
  await page.goto('/tests/browser/fixtures/card.html');
  await page.waitForFunction(() => window.testHarnessReady);
  await card(page).getByRole('button', { name: 'Editar plano', exact: true }).click();
});

test('the menu has no Advanced; a symbol lists its actions and opens one to edit it', async ({ page }) => {
  await openSettings(page);
  await expect(editor(page).locator('.nb-row[data-settings="actions-section"]')).toHaveCount(0);
  await expect(editor(page).locator('.nb-row[data-settings="panels-section"]')).toHaveCount(0);
  await editor(page).locator('homemanager-task-screen.settings-dialog .task-close').click();
  await card(page).locator('[data-id=synthetic-light] .primary').click();
  const control = editor(page).locator('#device-controls-section');
  if (!(await control.evaluate(node => node.open))) await control.locator('summary').click();
  const first = control.locator('[data-command=action-edit]').first();
  await expect(first).toBeVisible();
  const id = await first.getAttribute('data-action');
  await first.click();
  await expect(editor(page).locator('#action-select')).toHaveValue(id);
});

