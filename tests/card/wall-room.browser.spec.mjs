import { test, expect } from '../browser/local-test.mjs';
// 0.15 (mockup v18): ‹ › on the top left replace the arrows at the edges of a space, and there is no
// full-screen button (P3). Wall mode was removed on 2026-11-04 (#61); an old wall list stays untouched.
for (const width of [1440, 1920])
  test(`desktop ${width}: ‹ › and the space names stay inside the plan`, async ({ page }) => {
    await page.setViewportSize({ width, height: width === 1440 ? 900 : 1080 });
    await page.goto('/tests/browser/fixtures/card.html');
    await page.waitForFunction(() => window.testHarnessReady);
    const card = page.locator('homemanager-card');
    await card.getByRole('button', { name: 'Espacio siguiente', exact: true }).click();
    await expect.poll(() => card.evaluate(c => c.currentRoom)).toBe('living');
    await card.getByRole('button', { name: 'Espacio siguiente', exact: true }).click();
    await expect.poll(() => card.evaluate(c => c.currentRoom)).toBe('kitchen');
    await expect(card.locator('.nav-arrow')).toHaveCount(0);
    const v = await card.locator('.viewport').boundingBox();
    for (const tool of ['.unav', '.uzoom']) {
      const box = await card.locator(tool).boundingBox();
      expect(box.x >= v.x && box.x + box.width <= v.x + v.width).toBe(true);
    }
  });
test('Now shows the home list and keeps an old wall list untouched', async ({ page }) => {
  await page.goto('/tests/browser/fixtures/card.html');
  await page.waitForFunction(() => window.testHarnessReady);
  const card = page.locator('homemanager-card');
  await card.evaluate(c => {
    const config = structuredClone(c.config);
    config.configuration.nowPanels = {
      home: [{ id: 'home', type: 'readings', title: 'Casa', readings: ['sensor.synthetic_temperature'] }],
      wall: [{ id: 'wall', type: 'alerts', title: 'Sólo pared' }],
    };
    c.setConfig(config);
  });
  await expect(card.getByRole('button', { name: 'Pantalla completa', exact: true })).toHaveCount(0);
  await expect(card.locator('homemanager-insights')).toContainText('Casa');
  await expect(card.locator('homemanager-insights')).not.toContainText('Sólo pared');
  expect((await card.evaluate(c => c.getDraftConfiguration())).nowPanels.wall[0].title).toBe('Sólo pared');
});
