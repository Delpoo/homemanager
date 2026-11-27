import { test, expect } from '../browser/local-test.mjs';

test('0.15 (P9): an old primaryAction no longer runs on a tap; the tap opens the screen and sends nothing', async ({
  page,
}) => {
  await page.goto('/tests/browser/fixtures/card.html');
  await page.waitForFunction(() => window.testHarnessReady);
  const card = page.locator('homemanager-card');
  await card.locator('[data-id=synthetic-light] .primary').click();
  await expect(card.locator('homemanager-insights').getByRole('heading', { name: 'Luz de prueba' })).toBeVisible();
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => window.testHarness.calls.length)).toBe(0);
  expect(await card.evaluate(c => c.activity.entries.some(entry => entry.status === 'confirmed'))).toBe(false);
});
