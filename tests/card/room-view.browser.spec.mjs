import { test, expect } from '../browser/local-test.mjs';

// 0.15 (mockup v18, P4 and P15): moving around the home from the plan itself. ⌂ ‹ › on the top left,
// with the space's name; a tap on a space's name on the plan frames it. The arrows at the edges of a
// space and the rail of spaces are gone.
// Synthetic plan: Espacio A (living) on the left; B (kitchen) top right; C (office) bottom right.
const card = page => page.locator('homemanager-card');
const current = page => page.evaluate(() => window.testHarness.card.currentRoom);
const nav = page => card(page).getByRole('group', { name: 'Moverse por la casa' });

test.beforeEach(async ({ page }) => {
  await page.goto('/tests/browser/fixtures/card.html');
  await page.waitForFunction(() => window.testHarnessReady);
});

test('‹ › go through the spaces in their order and ⌂ returns to the whole home', async ({ page }) => {
  const group = nav(page);
  await expect(group).toBeVisible();
  await expect(group.locator('.uname')).toHaveText('Casa entera');
  await expect(group.getByRole('button', { name: 'Casa entera', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await group.getByRole('button', { name: 'Espacio siguiente', exact: true }).click();
  await expect.poll(() => current(page)).toBe('living');
  await expect(group.locator('.uname')).toHaveText('Espacio A');
  await group.getByRole('button', { name: 'Espacio siguiente', exact: true }).click();
  await expect.poll(() => current(page)).toBe('kitchen');
  await group.getByRole('button', { name: 'Espacio anterior', exact: true }).click();
  await expect.poll(() => current(page)).toBe('living');
  // From the first space, ‹ goes round to the last one.
  await group.getByRole('button', { name: 'Espacio anterior', exact: true }).click();
  await expect.poll(() => current(page)).toBe('office');
  await group.getByRole('button', { name: 'Casa entera', exact: true }).click();
  await expect.poll(() => current(page)).toBe(null);
  await expect(group.locator('.uname')).toHaveText('Casa entera');
  // No arrows at the edges of a space any more.
  await expect(card(page).locator('.nav-arrow')).toHaveCount(0);
  await expect(card(page).locator('.shell > .rooms')).toHaveCount(0);
});

test("a space's name on the plan frames that space", async ({ page }) => {
  const label = card(page).locator('.room-labels .rbtn[data-room=kitchen]');
  await expect(label).toBeVisible();
  await expect(label).toContainText('Espacio B');
  await label.click();
  await expect.poll(() => current(page)).toBe('kitchen');
  await expect(nav(page).locator('.uname')).toHaveText('Espacio B');
});

test('+ and − zoom the plan, and the layers button lists the four layers', async ({ page }) => {
  const scale = () => page.evaluate(() => window.testHarness.card.camera.scale);
  const before = await scale();
  await card(page).getByRole('button', { name: 'Acercar', exact: true }).click();
  await expect.poll(scale).toBeGreaterThan(before);
  await card(page).getByRole('button', { name: 'Alejar', exact: true }).click();
  await expect.poll(scale).toBeLessThan(before * 1.2);
  await card(page).getByRole('button', { name: 'Capas', exact: true }).click();
  const pop = card(page).getByRole('group', { name: 'Capas' });
  await expect(pop.getByRole('switch')).toHaveCount(4);
  // Infrastructure stays out of everyday use.
  await expect(pop.getByRole('switch', { name: 'Mostrar Infraestructura' })).toHaveAttribute('aria-checked', 'false');
  await pop.getByRole('switch', { name: 'Mostrar Controles' }).click();
  await expect(pop.getByRole('switch', { name: 'Mostrar Controles' })).toHaveAttribute('aria-checked', 'false');
  await pop.getByRole('switch', { name: 'Mostrar Controles' }).click();
  await expect(pop.getByRole('switch', { name: 'Mostrar Controles' })).toHaveAttribute('aria-checked', 'true');
});
