import { test, expect } from '../browser/local-test.mjs';
import { setup, calls, ceiling } from '../browser/rf-helpers.mjs';
test('full icon index is paged, bilingual, prefix-free, accepts unknown saved names and stays responsive', async ({
  page,
}, info) => {
  await page.goto('/tests/browser/fixtures/shell.html');
  await page.waitForFunction(() => window.shellHarnessReady);
  const card = page.locator('homemanager-card');
  await card.getByRole('button', { name: 'Editar plano', exact: true }).click();
  await card.locator('[data-id=fan] .primary').click();
  const picker = card.locator('homemanager-icon-picker[data-device-icon]');
  const elapsed = await picker.evaluate(async element => {
    const start = performance.now();
    element.shadowRoot.querySelector('.trigger').click();
    await new Promise(requestAnimationFrame);
    return performance.now() - start;
  });
  info.annotations.push({ type: 'icon-picker-open-ms', description: String(Math.round(elapsed)) });
  expect(elapsed).toBeLessThan(250);
  await expect(picker.getByRole('option')).toHaveCount(96);
  await expect(picker.locator('.count')).toContainText('7447');
  for (const query of ['lock', 'cerradura', 'mdi:lock']) {
    await picker.getByRole('searchbox').fill(query);
    await expect(picker.getByRole('option', { name: 'lock', exact: true })).toBeVisible();
  }
  expect(
    await picker
      .getByRole('option')
      // The option under the pointer lends its title to the hover bubble (0.13): read either.
      .evaluateAll(nodes =>
        nodes.every(node => !(node.getAttribute('title') ?? node.getAttribute('aria-label') ?? '').includes('mdi:')),
      ),
  ).toBe(true);
  await picker.getByRole('searchbox').fill('rocket-launch');
  await picker.getByRole('option', { name: 'rocket-launch', exact: true }).click();
  await expect(picker).toHaveAttribute('value', 'mdi:rocket-launch');
  await picker.evaluate(element => (element.value = 'mdi:invented-test-glyph'));
  await picker.locator('.trigger').click();
  await picker.getByRole('searchbox').fill('invented-test-glyph');
  await expect(picker.getByRole('option', { name: 'invented-test-glyph', exact: true })).toBeVisible();
});
test('custom color previews in both themes and automatic removes the optional value', async ({ page }) => {
  await page.goto('/tests/browser/fixtures/shell.html');
  await page.waitForFunction(() => window.shellHarnessReady);
  const card = page.locator('homemanager-card');
  await card.getByRole('button', { name: 'Editar plano', exact: true }).click();
  await card.locator('[data-id=fan] .primary').click();
  const editor = card.locator('homemanager-editor');
  // 0.15 (F1): the colour opens from its button inside Look.
  await editor.locator('#module-look > summary').click();
  await editor.locator('.colpick > summary').click();
  await editor.getByLabel('Otro color', { exact: true }).fill('#7655a6');
  await editor.getByLabel('Otro color', { exact: true }).dispatchEvent('change');
  await expect
    .poll(() => card.evaluate(c => c.getDraftConfiguration().catalog.devices.find(d => d.id === 'fan').display.color))
    .toBe('#7655a6');
  const light = await card.locator('[data-id=fan] .symbol-body').evaluate(n => getComputedStyle(n).color);
  await card.evaluate(c => {
    window.testHarness.hass.themes = { darkMode: true };
    c.hass = { ...window.testHarness.hass };
  });
  await expect(card).toHaveAttribute('data-theme', 'dark');
  const dark = await card.locator('[data-id=fan] .symbol-body').evaluate(n => getComputedStyle(n).color);
  expect(light).not.toBe(dark);
  await editor.locator('[data-command=color-auto]').click();
  await expect
    .poll(() => card.evaluate(c => c.getDraftConfiguration().catalog.devices.find(d => d.id === 'fan').display.color))
    .toBeUndefined();
});
test.describe('the panel before stage 1 (on the test build)', () => {
  test.use({ cardBuild: 'old-panel' });
  test('RF uses the same full picker and saves exact identifiers without transmitting', async ({ page }) => {
    const rf = await setup(page, { remotes: [ceiling()] });
    // 0.13: a new remote takes its icon from its kind; any icon is chosen in its settings.
    await rf.locator('[data-open=techo]').click();
    await rf.getByRole('button', { name: 'Emisor y ajustes', exact: true }).click();
    const picker = rf.locator('homemanager-icon-picker[data-rf-icon=remote]');
    await picker.locator('.trigger').click();
    await picker.getByRole('searchbox').fill('rocket-launch');
    await picker.getByRole('option', { name: 'rocket-launch', exact: true }).click();
    await expect(picker).toHaveAttribute('value', 'mdi:rocket-launch');
    expect(await calls(page, 'homemanager/rf/press')).toEqual([]);
    await expect
      .poll(async () => (await calls(page, 'homemanager/rf/remote/save')).at(-1)?.remote.icon)
      .toBe('mdi:rocket-launch');
  });
});
