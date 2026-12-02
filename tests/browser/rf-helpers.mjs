import { readFileSync } from 'node:fs';
export { ceiling } from './fixtures/rf-server.js';

const { version } = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8'));
export async function setup(page, { remotes = [] } = {}) {
  await page.goto('/tests/browser/fixtures/card.html');
  await page.waitForFunction(() => window.testHarnessReady);
  await page.evaluate(
    async ([initial, version]) => {
      const { mountRfFixture } = await import('/tests/browser/fixtures/rf-server.js');
      await mountRfFixture(initial, version);
    },
    [remotes, version],
  );
  return page.locator('homemanager-rf');
}

export const calls = (page, type) =>
  page.evaluate(type => window.rfServer.calls.filter(call => call.type === type), type);
/** 0.15 (C1, P10): a remote's drawing is the Control tab of the symbol that uses it. The RF
 * page stays where it is; the card goes next to it. */
export async function openOnSymbol(page, remoteId = 'techo') {
  await page.evaluate(id => {
    const h = window.testHarness;
    const config = structuredClone(h.original);
    config.configuration.catalog.devices[0].bindings.remoteId = id;
    h.card.setConfig(config);
    h.card.hass = { ...h.hass };
    if (!h.card.isConnected) document.body.append(h.card);
  }, remoteId);
  const card = page.locator('homemanager-card');
  await card.locator('[data-id=synthetic-light] .primary').click({ button: 'right' });
  return card.locator('homemanager-insights .full-control homemanager-rf-remote');
}

/** 0.16 (mockup v23): a control's page shows only its buttons; learning another one is in Edit. */
export async function learnFromEdit(rf) {
  await rf.getByRole('button', { name: 'Editar', exact: true }).click();
  const designer = rf.locator('homemanager-control-designer');
  // A piece still chosen shows its settings: ‹ goes back to the list, where «Aprender» is.
  const back = designer.locator('[data-command=piece-back]');
  if (await back.isVisible()) await back.click();
  await rf.getByRole('button', { name: 'Aprender un botón más', exact: true }).click();
}
