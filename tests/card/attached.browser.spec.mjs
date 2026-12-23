import { test, expect } from '../browser/local-test.mjs';
import { setup, ceiling, calls } from '../browser/rf-helpers.mjs';

// These tests drive the panel before stage 1 or its RF page (homemanager-app, homemanager-rf), which the
// published card no longer carries: they run on the test build that still has them, until stage 7 removes
// them (tests/browser/local-test.mjs, PLAN §17).
test.use({ cardBuild: 'old-panel' });

// 0.13: a piece of the device's RF remote drawn next to its symbol on the plan.
const speed = {
  id: 'speed',
  type: 'updown',
  x: 0,
  y: 0,
  w: 2,
  h: 1,
  buttons: ['off', 'v1'],
  label: 'Vel',
  icon: null,
  values: { min: 1, max: 3, step: 1 },
};
const gear = {
  id: 'gear',
  type: 'steps',
  x: 0,
  y: 1,
  w: 3,
  h: 1,
  buttons: ['v1', 'v2', 'v3'],
  label: 'Marcha',
  icon: null,
  names: ['Baja', 'Media', 'Alta'],
  sendBy: 'level',
};
const draft = page => page.evaluate(() => window.testHarness.card.getDraftConfiguration());
const attached = async page =>
  (await draft(page)).catalog.devices.find(d => d.id === 'synthetic-light').display.attached;

test.beforeEach(async ({ page }) => {
  await setup(page, { remotes: [ceiling({ layout: [speed, gear] })] });
  await page.evaluate(() => {
    const h = window.testHarness;
    const config = structuredClone(h.original);
    const change = configuration => {
      const light = configuration.catalog.devices.find(d => d.id === 'synthetic-light');
      light.bindings.remoteId = 'techo';
      light.display.attached = [{ id: 'w1', piece: 'speed', dx: 30, dy: -24, w: 120, h: 48 }];
      light.display.modules = [...(light.display.modules ?? ['device', 'control']), 'pinned'].filter(
        (item, index, list) => list.indexOf(item) === index,
      );
    };
    change(config.configuration);
    // Editing starts from what is saved in Home Assistant.
    h.mutateRemote(dashboard => change(dashboard.views[0].cards[0].configuration));
    h.card.setConfig(config);
    h.card.hass = { ...h.hass };
    document.querySelector('#mount').replaceChildren(h.card);
  });
});

test('a pinned piece works on the plan like in its control, and sends', async ({ page }) => {
  const card = page.locator('homemanager-card');
  const box = card.locator('.attached[data-att=w1]');
  // 0.15 (mockup v18): a piece is seen always unless it says otherwise («Se ve»); a level shows its value.
  // On a phone's whole home only the tapped symbol's pieces show.
  if ((page.viewportSize()?.width ?? 1000) > 650) await expect(box).toBeVisible();
  await card.locator('.marker[data-id=synthetic-light] button.primary').click();
  await expect(box.getByRole('button', { name: 'Subir Vel', exact: true })).toBeVisible();
  const size = await box.boundingBox();
  expect(Math.round(size.width)).toBe(120);
  await box.getByRole('button', { name: 'Subir Vel', exact: true }).click();
  await expect.poll(async () => (await calls(page, 'homemanager/rf/press')).map(c => c.button_id)).toEqual(['v1']);
});

test('in edit mode it is dragged, resized with the same numbers as the panel, and locked', async ({ page }) => {
  const card = page.locator('homemanager-card');
  await card.getByRole('button', { name: 'Editar plano', exact: true }).click();
  const box = card.locator('.attached[data-att=w1]');
  await expect(box.getByRole('button', { name: 'Subir Vel', exact: true })).toBeVisible();
  // The first tap chooses it and opens its symbol's sheet on "On the plan".
  await box.click();
  await expect(box).toHaveClass(/chosen/);
  const editor = card.locator('homemanager-editor');
  // Dragging moves it; the offset is saved. Choosing it moves the plan to its symbol first: wait until it is still.
  let last = null;
  await expect
    .poll(async () => {
      const now = await box.boundingBox();
      const still = !!last && Math.abs(now.x - last.x) < 0.5 && Math.abs(now.y - last.y) < 0.5;
      last = now;
      return still;
    })
    .toBe(true);
  let at = await box.boundingBox();
  await page.mouse.move(at.x + 20, at.y + 20);
  await page.mouse.down();
  await page.mouse.move(at.x - 20, at.y + 80, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await attached(page))[0].dy).toBeGreaterThan(20);
  expect((await attached(page))[0].dx).toBeLessThan(0);
  // Its corner resizes it.
  at = await box.boundingBox();
  const grip = await box.locator('[data-agrip]').boundingBox();
  await page.mouse.move(grip.x + 7, grip.y + 7);
  await page.mouse.down();
  await page.mouse.move(grip.x + 47, grip.y + 7, { steps: 6 });
  await page.mouse.up();
  await expect.poll(async () => (await attached(page))[0].w).toBe(160);
  // 0.15 (mockup v18): the panel's size steps resize it too (L is 1.2 times its own size, 128 px).
  await editor.getByRole('radiogroup', { name: 'Tamaño', exact: true }).getByRole('radio', { name: 'L', exact: true }).click();
  await expect.poll(async () => (await attached(page))[0].w).toBe(154);
  await expect.poll(async () => Math.round((await box.boundingBox()).width)).toBe(154);
  // Locked, it stays where it is.
  // Locked from its row in the panel (the plan has the same lock above the piece).
  await expect(card.locator('.attached[data-att=w1] [data-alock]')).toHaveCount(1);
  await editor.getByRole('switch', { name: 'Fijo en su lugar', exact: true }).click();
  await expect.poll(async () => (await attached(page))[0].locked).toBe(true);
  const dx = (await attached(page))[0].dx;
  at = await box.boundingBox();
  await page.mouse.move(at.x + 20, at.y + 20);
  await page.mouse.down();
  await page.mouse.move(at.x + 90, at.y + 20, { steps: 6 });
  await page.mouse.up();
  expect((await attached(page))[0].dx).toBe(dx);
  // A look of its own on the plan: background colour, from its colour button.
  await editor.locator('.att-cbtn summary[aria-label="Fondo"]').click();
  await editor.getByRole('button', { name: 'Fondo #3F7FBF', exact: true }).click();
  await expect.poll(async () => (await attached(page))[0].look?.bg).toBe('#3F7FBF');
  expect(await calls(page, 'homemanager/rf/press')).toEqual([]);
});

test('the panel pins another piece of the control and removes it', async ({ page }) => {
  const card = page.locator('homemanager-card');
  await card.getByRole('button', { name: 'Editar plano', exact: true }).click();
  await card.locator('.attached[data-att=w1]').click();
  const editor = card.locator('homemanager-editor');
  await editor.getByRole('button', { name: 'Pegar un elemento del control', exact: true }).click();
  await editor.getByRole('group', { name: 'Elementos del control' }).getByRole('button', { name: 'Vel' }).click();
  await expect.poll(async () => (await attached(page)).map(item => item.id)).toEqual(['w1', 'w2']);
  await expect(card.locator('.attached[data-att=w2]').getByRole('button', { name: 'Subir Vel', exact: true })).toBeVisible();
  // 0.15 (mockup v18): its switch «On the plan» takes it off the plan.
  await editor.getByRole('switch', { name: 'En el plano: Vel', exact: true }).click();
  await expect.poll(async () => (await attached(page)) ?? []).toEqual([]);
});

test('a ring around the symbol shows how far up its pinned level is', async ({ page }) => {
  await page.evaluate(() => {
    const h = window.testHarness;
    const config = structuredClone(h.card.getDraftConfiguration());
    config.catalog.devices.find(d => d.id === 'synthetic-light').display.attached = [
      { id: 'w1', piece: 'gear', dx: 30, dy: -24, w: 150, h: 44 },
    ];
    h.card.setConfig({ ...h.original, configuration: config });
  });
  const card = page.locator('homemanager-card');
  const marker = card.locator('.marker[data-id=synthetic-light]');
  const box = card.locator('.attached[data-att=w1]');
  await marker.locator('button.primary').click();
  await expect(box.getByRole('button', { name: 'Media', exact: true })).toBeVisible();
  await expect(marker).not.toHaveClass(/has-level/);
  await box.getByRole('button', { name: 'Media', exact: true }).click();
  await expect(marker).toHaveClass(/has-level/);
  expect(await marker.evaluate(node => node.style.getPropertyValue('--hm-level'))).toBe('50');
  await expect.poll(async () => (await calls(page, 'homemanager/rf/press')).map(c => c.button_id)).toEqual(['v2']);
});

test('a piece is pinned from its remote: the symbol that uses it gets it, ready to be placed', async ({ page }) => {
  const card = page.locator('homemanager-card');
  await page.evaluate(() => window.testHarness.card.pinPiece({ remoteId: 'techo' }, 'gear'));
  await expect.poll(async () => (await attached(page)).map(item => item.piece)).toEqual(['speed', 'gear']);
  await expect(card.locator('.attached.chosen homemanager-rf-remote')).toContainText('Media');
  // A remote no symbol uses says so and changes nothing.
  await page.evaluate(() => window.testHarness.card.pinPiece({ remoteId: 'otro' }, 'gear'));
  await expect(card.locator('.shell > .status')).toContainText('Ningún símbolo del plano usa este control.');
  expect((await attached(page)).length).toBe(2);
});
