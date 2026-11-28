// Plan 0.12, lote B (#59, #76): full control, alerts and history beside the plan on a wide screen.
import { test, expect } from '../browser/local-test.mjs';

const card = page => page.locator('homemanager-card');

test.beforeEach(async ({ page }) => {
  await page.goto('/tests/browser/fixtures/card.html');
  await page.waitForFunction(() => window.testHarnessReady);
});

test('0.15 (P10): the full control opens in the panel beside the plan, and Escape returns to Now (#59)', async ({
  page,
}, testInfo) => {
  const symbol = card(page).locator('[data-id="synthetic-light"] .primary');
  await symbol.focus();
  await page.keyboard.press('Shift+Enter');
  const screen = card(page).locator('homemanager-insights');
  await expect(screen.getByRole('heading', { name: 'Luz de prueba' })).toBeVisible();
  await expect(card(page).locator('homemanager-panel')).toHaveCount(0);
  if (testInfo.project.name === 'desktop') {
    // The plan stays in view and the symbol is outside the panel.
    await expect(card(page).locator('.viewport')).toBeVisible();
    const a = await symbol.boundingBox(),
      b = await screen.boundingBox();
    expect(a.x + a.width <= b.x || a.x >= b.x + b.width).toBe(true);
  }
  await page.keyboard.press('Escape');
  // Back to Now (on a phone the panel below folds down to its handle).
  await expect(screen).toHaveAttribute('data-device', 'false');
});

test('0.15: the alert pill hides with nothing to say, and there is no activity bar (P1, P13)', async ({ page }) => {
  await expect(card(page).locator('.alert-pill')).toBeHidden();
  await expect(card(page).locator('.header .activity')).toHaveCount(0);
});

test('an unlinked symbol says so and offers Vincular to an administrator (#76)', async ({ page }) => {
  await page.evaluate(() =>
    window.testHarness.mutateRemote(dashboard => {
      const devices = dashboard.views[0].cards[0].configuration.catalog.devices;
      devices.push({
        id: 'synthetic-unlinked',
        roomId: 'office',
        kind: 'light',
        position: { x: 0.45, y: 0.12 },
        mobility: 'editable',
        display: { label: 'Lámpara sin vincular', icon: 'mdi:lamp' },
        bindings: { entityId: null, primaryAction: null, advancedPopupId: null },
        state: { value: 'unknown', confidence: 'unknown' },
      });
    }),
  );
  await page.reload();
  await page.waitForFunction(() => window.testHarnessReady);
  await card(page).locator('[data-id="synthetic-unlinked"] .primary').click({ button: 'right' });
  const page2 = card(page).getByRole('region', { name: 'Lámpara sin vincular' });
  await expect(page2).toContainText('Este símbolo todavía no está conectado a un dispositivo.');
  await expect(page2).not.toContainText('entidad');
  await page2.getByRole('button', { name: 'Vincular', exact: true }).click();
  await expect(card(page).locator('.editor-wrap')).toBeVisible();
  await expect(card(page).locator('homemanager-editor details#device-binding')).toHaveAttribute('open', '');
});
