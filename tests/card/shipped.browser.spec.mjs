import { expect, test } from '@playwright/test';

// The other card tests load the card with the previous sidebar panel next to it (tests/browser/fixtures/harness.js).
// This one loads dist/homemanager.js alone, as Home Assistant does.
test('the published card works on its own, without the previous sidebar panel', async ({ page }) => {
  const errors = [];
  page.on('pageerror', error => errors.push(error.message));
  // The test server has no favicon.ico; the browser asks for it on its own.
  page.on(
    'console',
    message =>
      message.type() === 'error' && !message.location().url.endsWith('/favicon.ico') && errors.push(message.text()),
  );
  await page.goto('/tests/browser/fixtures/card-shipped.html');
  await page.waitForFunction(() => window.testHarnessReady);
  const defined = await page.evaluate(() =>
    Object.fromEntries(
      [
        'homemanager-card',
        'homemanager-rf-remote',
        'homemanager-control-designer',
        'homemanager-rf',
        'homemanager-app',
      ].map(name => [name, Boolean(customElements.get(name))]),
    ),
  );
  expect(defined).toEqual({
    'homemanager-card': true,
    'homemanager-rf-remote': true,
    'homemanager-control-designer': true,
    'homemanager-rf': false,
    'homemanager-app': false,
  });
  const card = page.locator('homemanager-card');
  await expect(card.getByRole('heading', { name: 'HomeManager' })).toBeVisible();
  await expect(card.getByRole('button', { name: 'Luz de prueba' })).toBeVisible();
  expect(errors).toEqual([]);
});
