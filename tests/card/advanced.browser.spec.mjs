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

test('the menu has no Advanced; a light with its full control has no old action list', async ({ page }) => {
  await openSettings(page);
  await expect(editor(page).locator('.nb-row[data-settings="actions-section"]')).toHaveCount(0);
  await expect(editor(page).locator('.nb-row[data-settings="panels-section"]')).toHaveCount(0);
  await editor(page).locator('homemanager-task-screen.settings-dialog .task-close').click();
  await card(page).locator('[data-id=synthetic-light] .primary').click();
  const control = editor(page).locator('#device-controls-section');
  if (!(await control.evaluate(node => node.open))) await control.locator('summary').click();
  // 0.15 (mockup v18): Home Assistant's own full control replaces the old buttons and actions.
  await expect(control.locator('[data-cm-ha]')).toBeVisible();
  await expect(control.locator('[data-command=action-edit]')).toHaveCount(0);
});

