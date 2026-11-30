import { openFirstSection, openSettings } from '../browser/shell-helpers.mjs';
import { test, expect } from '../browser/local-test.mjs';
import { readFile, mkdir } from 'node:fs/promises';
import path from 'node:path';

// Serve the synthetic test application in-process: no external HA, network or server required.
test.beforeEach(async ({ page }) => {
  const root = process.cwd();
  await page.route('**/*', async route => {
    const relative = decodeURIComponent(new URL(route.request().url()).pathname).slice(1);
    const file = path.resolve(root, relative);
    if (!file.startsWith(root + path.sep) || !/^(tests\/browser\/fixtures\/|dist\/|\.work\/)/.test(relative))
      return route.abort();
    try {
      const contentType =
        { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml' }[
          path.extname(file)
        ] || 'application/octet-stream';
      await route.fulfill({ status: 200, contentType, body: await readFile(file) });
    } catch {
      await route.fulfill({ status: 404, body: 'Missing synthetic fixture' });
    }
  });
  await page.goto('/tests/browser/fixtures/shell.html');
  await page.waitForFunction(() => window.shellHarnessReady);
});

test('dock opens and previews without saving, then reverts this device', async ({ page }, info) => {
  await page.setViewportSize(
    info.project.name === 'mobile' ? { width: 390, height: 844 } : { width: 1440, height: 900 },
  );
  const card = page.locator('homemanager-card');
  await card.getByRole('button', { name: 'Editar plano', exact: true }).click();
  await card.locator('[data-id=fan] .primary').click();
  const editor = card.locator('homemanager-editor');
  await expect(editor.locator('[name=label]')).toBeFocused();
  await editor.locator('[name=label]').fill('Ventilador cambiado');
  await expect(card.locator('[data-id=fan] .primary')).toHaveAttribute('aria-label', 'Ventilador cambiado');
  const result = await card.evaluate(node => ({
    dock: node.shadowRoot.querySelector('.workspace > .editor').getBoundingClientRect().toJSON(),
    viewport: node.viewport.getBoundingClientRect().toJSON(),
    ws: window.testHarness.wsCalls.filter(call => call.type === 'lovelace/config/save').length,
    height: document.documentElement.scrollHeight,
  }));
  expect(result.ws).toBe(0);
  expect(result.height).toBeLessThanOrEqual(900);
  if (info.project.name === 'desktop') {
    expect(result.dock.width).toBe(380);
    expect(result.viewport.right).toBeLessThanOrEqual(result.dock.left + 1);
  } else {
    expect(result.dock.height).toBeLessThanOrEqual(result.viewport.height * 0.55 + 1);
    // The size slider is in view above the footer (0.13); 0.15: it lives in the Look module.
    await openLook(editor);
    await editor.locator('#device-form [name=scale]').scrollIntoViewIfNeeded();
    const size = await editor.locator('#device-form [name=scale]').boundingBox();
    const sheet = await editor.boundingBox();
    expect(size.y + size.height).toBeLessThanOrEqual(sheet.y + sheet.height);
    await editor.getByRole('button', { name: 'Ampliar ficha' }).click();
    await expect(editor.getByRole('button', { name: 'Reducir ficha' })).toBeVisible();
  }
  // 0.15 (mockup v18): Undo is in the band at the top of the plan.
  await card.getByRole('button', { name: 'Deshacer', exact: true }).click();
  await expect(editor.locator('[name=label]')).toHaveValue('Ventilador Living');
  await expect(card.locator('[data-id=fan] .primary')).toHaveAttribute('aria-label', 'Ventilador Living');
  await editor.locator('[name=label]').focus();
  await page.keyboard.press('Escape');
  await expect(editor).toBeHidden();
});

/** 0.15: the Look module (size, opacity, shape, style, color) starts folded. */
async function openLook(editor) {
  if (!(await editor.locator('#module-look').evaluate(node => node.open)))
    await editor.locator('#module-look > summary').click();
}
async function edit(page, id = 'fan') {
  const card = page.locator('homemanager-card');
  await card.getByRole('button', { name: 'Editar plano', exact: true }).click();
  await card.locator(`[data-id=${id}] .primary`).click();
  return card.locator('homemanager-editor');
}

test('valid previews survive switching, undo together and discard without saving', async ({ page }) => {
  const editor = await edit(page);
  const card = page.locator('homemanager-card');
  await editor.locator('[name=label]').fill('Borrador sintético');
  await openLook(editor);
  await editor.locator('[data-mirror=scale]').fill('125');
  await editor.locator('[data-mirror=scale]').dispatchEvent('change');
  await expect
    .poll(() => card.evaluate(c => c.getDraftConfiguration().catalog.devices.find(d => d.id === 'fan').display.scale))
    .toBe(1.25);
  await card.evaluate(node => node.select('lamp'));
  await editor.locator('[name=label]').fill('Otra luz');
  await card.evaluate(node => node.select('fan'));
  await expect(editor.locator('[name=label]')).toHaveValue('Borrador sintético');
  // Reopening starts a new device session; the other device's draft is kept.
  await expect(card.locator('[data-id=lamp] .primary')).toHaveAttribute('aria-label', 'Otra luz');
  await editor.locator('[name=label]').fill('Primero');
  await editor.locator('[name=label]').fill('Segundo');
  await card.getByRole('button', { name: 'Deshacer', exact: true }).click();
  await expect(editor.locator('[name=label]')).toHaveValue('Borrador sintético');
  await card.evaluate(node => node.discard());
  await expect(card.locator('[data-id=fan] .primary')).toHaveAttribute('aria-label', 'Ventilador Living');
  expect(
    await page.evaluate(() => window.testHarness.wsCalls.filter(call => call.type === 'lovelace/config/save').length),
  ).toBe(0);
});

test('advanced fields stay available and invalid drafts cannot overwrite the plan', async ({ page }) => {
  const editor = await edit(page);
  await editor.locator('details.advanced > summary').click();
  for (const name of ['id', 'mobility', 'x', 'y']) await expect(editor.locator(`[name=${name}]`).first()).toBeVisible();
  await editor.locator('[name=x]').fill('0.4');
  await expect
    .poll(() =>
      page
        .locator('homemanager-card')
        .evaluate(node => node.draft.catalog.devices.find(d => d.id === 'fan').position.x),
    )
    .toBe(0.4);
  await editor.locator('[name=label]').fill('');
  // 0.13: touching another symbol never traps the person; the broken change is not kept.
  await page.locator('homemanager-card').evaluate(node => node.select('lamp'));
  await expect(editor.locator('[name=label]')).toHaveValue('Luz Living');
  expect(await page.locator('homemanager-card').evaluate(node => node.selected)).toBe('lamp');
  expect(
    await page
      .locator('homemanager-card')
      .evaluate(node => node.draft.catalog.devices.find(d => d.id === 'fan').display.label),
  ).not.toBe('');
  await editor.locator('[name=label]').fill('Nombre válido');
  await editor.getByRole('button', { name: 'Listo', exact: true }).click();
  await expect(editor).toBeHidden();
});

test('live controls, icons, category and HA updates retain the unsaved device', async ({ page }) => {
  const editor = await edit(page, 'lamp');
  const card = page.locator('homemanager-card');
  await editor.locator('#device-controls-section > summary').click();
  // 0.15 (mockup v18): the light's full control, as a card.
  await expect(editor.locator('[data-cm-ha]')).toBeVisible();
  await editor.getByRole('button', { name: 'Icono del dispositivo', exact: true }).click();
  await editor.getByRole('searchbox', { name: 'Buscar icono' }).fill('purificador');
  await editor.getByRole('option', { name: 'air-purifier', exact: true }).click();
  await expect
    .poll(() => card.evaluate(node => node.draft.catalog.devices.find(d => d.id === 'lamp').display.icon))
    .toBe('mdi:air-purifier');
  await editor.locator('[name=label]').fill('Nombre conservado');
  await card.evaluate(node => {
    window.testHarness.updateState('light.synthetic_light', 'off');
    node.hass = { ...window.testHarness.hass };
  });
  await expect(editor.locator('[name=label]')).toHaveValue('Nombre conservado');
  if (!(await editor.locator('#device-controls-section').evaluate(d => d.open)))
    await editor.locator('#device-controls-section > summary').click();
  await editor.locator('#device-controls-section').getByRole('button', { name: 'Quitar módulo', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Quitar módulo', exact: true }).click();
  await expect(editor.locator('[data-cm-ha]')).toBeHidden();
  await openLook(editor);
  await expect(editor.locator('#device-form [name=scale]')).toBeVisible();
  await editor.locator('[data-mirror=scale]').fill('125');
  await editor.locator('[data-mirror=scale]').dispatchEvent('change');
  await expect
    .poll(() => card.evaluate(c => c.getDraftConfiguration().catalog.devices.find(d => d.id === 'lamp').display.scale))
    .toBe(1.25);
  expect(await page.evaluate(() => window.testHarness.calls.length)).toBe(0);
});

test('settings remain reachable while the dock is open (0.15: no full-screen button, P3)', async ({ page }) => {
  await edit(page);
  const card = page.locator('homemanager-card');
  await expect(card.getByRole('button', { name: 'Pantalla completa', exact: true })).toHaveCount(0);
  await expect(card.locator('homemanager-editor [name=label]')).toBeVisible();
  await openSettings(card);
  await openFirstSection(page);
  await expect(card.getByRole('region', { name: 'Configuración', exact: true })).toBeVisible();
});

test('selected marker stays centred through sidebar, resize and mobile expansion; visual evidence', async ({
  page,
}, info) => {
  const mobile = info.project.name === 'mobile';
  await page.setViewportSize(mobile ? { width: 390, height: 844 } : { width: 1440, height: 900 });
  const editor = await edit(page);
  const card = page.locator('homemanager-card');
  const centred = async () => {
    const p = await card.evaluate(node => {
      const v = node.viewport.getBoundingClientRect();
      const s = node.shadowRoot.querySelector('.workspace > .editor').getBoundingClientRect();
      const d = node.shadowRoot.querySelector(`[data-id="${node.selected}"] .primary`).getBoundingClientRect();
      const bottom = s.left < v.right ? s.top : v.bottom;
      return {
        dx: Math.abs(d.x + d.width / 2 - (v.x + v.width / 2)),
        dy: Math.abs(d.y + d.height / 2 - (v.top + bottom) / 2),
        overflow: document.documentElement.scrollHeight - innerHeight,
      };
    });
    return Math.max(p.dx, p.dy, p.overflow);
  };
  await expect.poll(centred).toBeLessThan(3);
  const folder = process.env.HM_CAPTURE_E01 ? 'docs/evidence/rediseno-e01' : info.outputPath('visuals');
  await mkdir(folder, { recursive: true });
  for (const theme of ['light', 'dark']) {
    await card.evaluate((node, dark) => {
      const h = window.testHarness.hass;
      h.themes = { darkMode: dark };
      node.hass = { ...h };
    }, theme === 'dark');
    await page.screenshot({
      path: `${folder}/${info.project.name}-${theme}-ficha.png`,
      animations: 'disabled',
      scale: 'css',
    });
  }
  if (!mobile) {
    await page.setViewportSize({ width: 1278, height: 900 });
    await page.locator('#mount').evaluate(node => {
      node.style.width = '1012px';
      node.style.marginLeft = '256px';
    });
    await expect.poll(centred).toBeLessThan(3);
    await page.screenshot({ path: `${folder}/desktop-dark-sidebar.png`, animations: 'disabled', scale: 'css' });
  } else {
    await editor.getByRole('button', { name: 'Ampliar ficha' }).click();
    await expect.poll(centred).toBeLessThan(3);
    await page.screenshot({ path: `${folder}/mobile-dark-ampliada.png`, animations: 'disabled', scale: 'css' });
    await editor.getByRole('button', { name: 'Reducir ficha' }).click();
    const h = await editor.locator('.sheet-handle').boundingBox();
    await page.mouse.move(h.x + h.width / 2, h.y + h.height / 2);
    await page.mouse.down();
    await page.mouse.move(h.x + h.width / 2, h.y - 80, { steps: 5 });
    await page.mouse.up();
    await expect(editor.getByRole('button', { name: 'Reducir ficha' })).toBeVisible();
  }
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await card.evaluate(node => node.select('lamp'));
  await expect.poll(centred).toBeLessThan(3);
});
