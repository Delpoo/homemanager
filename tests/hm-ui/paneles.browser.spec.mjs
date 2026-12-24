import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// Paneles on the demo home (PLAN §6 «Etapa 2», line Pa). A type's panel is the panel of every symbol of the type
// that has no own panel, and it shows the first of them («Este aparato»); each symbol keeps its own state, so two
// fans never share one; «Que tenga su propio panel» and «Usar en otro símbolo» move a symbol off and back on; a
// Control block names its symbol by id and offers only the keys that symbol's controls or entity can do
// (resolveKey); «Prendido ahora» lists the home's symbols that are on.
async function openPaneles(page, world) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.open(o), { world });
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  await page.evaluate(() => window.hm.api().tab('paneles'));
  const root = page.locator('homemanager-test');
  await expect(root.locator('.pan19 .pf-head')).toContainText('Now');
  return { root, errors };
}

async function pickPanel(root, name) {
  await root.locator('.pan19 .ppick .ep-cur').click();
  await root.locator('.pan19 .pptile', { hasText: name }).click();
  await expect(root.locator('.pan19 .ppick .ep-cur')).toContainText(name);
}

const users = root => root.locator('.pan19 .use22 b');
const head = root => root.locator('.pan19 .pf-head b');
const mode = (root, name) => root.locator('.pan19 .modebar').getByRole('radio', { name }).click();
const onNow = root => root.locator('.pan19 .onrow22 .onr-b .ell');

test('a type panel lists the symbols that open it, and each keeps its own state', async ({ page }) => {
  const world = demoWorld();
  const fans = world.home.symbols.filter(s => s.type === 'fan' && !s.panel).map(s => s.name);
  expect(fans).toEqual(['Ceiling fan', 'Tower fan']);
  const { root, errors } = await openPaneles(page, world);
  await expect(onNow(root)).toContainText(['Lounge AC', 'Reading lamp', 'Ceiling fan', 'Den purifier']);
  await expect(onNow(root)).not.toContainText(['Tower fan']);

  await pickPanel(root, 'Fan');
  await expect(users(root)).toHaveText(fans);
  await expect(head(root)).toHaveText('Ceiling fan');

  await mode(root, 'Use');
  const power = root.locator('.pan19 .pf-body .ctl19 .pwr19').first();
  await expect(power).toHaveClass(/\bon\b/);
  await power.click();
  await expect(power).not.toHaveClass(/\bon\b/);

  // The second fan has its own state: given its own panel, the first leaves, and the panel shows the second, on
  await mode(root, 'Edit');
  await root
    .locator('.pan19 .use22', { hasText: 'Ceiling fan' })
    .getByRole('button', { name: 'Give it its own panel' })
    .click();
  await expect(users(root)).toHaveText(['Tower fan']);
  await expect(head(root)).toHaveText('Tower fan');
  await mode(root, 'Use');
  await expect(root.locator('.pan19 .pf-body .ctl19 .pwr19').first()).toHaveClass(/\bon\b/);

  await mode(root, 'Edit');
  await root.getByRole('button', { name: 'Use on another symbol' }).click();
  await root.getByRole('option', { name: /Ceiling fan/ }).click();
  await expect(users(root)).toHaveText(['Tower fan', 'Ceiling fan']);

  // The fan turned off in its panel left «On now»
  await pickPanel(root, 'Now');
  await expect(onNow(root)).toContainText(['Lounge AC']);
  await expect(onNow(root)).not.toContainText(['Ceiling fan']);
  expect(errors).toEqual([]);
});

test('a Control block offers the keys its symbol can do', async ({ page }) => {
  const { root, errors } = await openPaneles(page, demoWorld());
  await root.locator('.pan19 .cat19 .gtile', { hasText: 'Control' }).click();
  const remote = root.getByRole('button', { name: 'Which remote' });
  const keys = root.locator('.pan19 .pf-body .bsel .keys20 .key20');
  const pick = async name => {
    await remote.click();
    await root.getByRole('option', { name: new RegExp(name) }).click();
    await expect(remote).toContainText(name);
  };
  await pick('Lounge AC');
  await expect(keys).toHaveText(['Power', 'Cool', 'Heat']);
  await expect(root.locator('.pan19 .ked22 .ked-r')).toHaveCount(5);
  await pick('Office AC');
  await expect(keys).toHaveText(['Power', 'Temp +', 'Temp −']);
  await expect(root.locator('.pan19 .ked22 .ked-r')).toHaveCount(3);
  await pick('Tower fan');
  await expect(keys).toHaveText(['Power']);
  expect(errors).toEqual([]);
});

// The panels are the home's (stage 2, audit round 1): Now and each type's panel show the blocks the home keeps,
// a type with no entry its template; each shortcut shows its own action, and one the list cannot name shows its
// entity, not the list's first.
test("Now and a type's panel show the home's blocks, and each shortcut its own action", async ({ page }) => {
  const world = demoWorld();
  const { root, errors } = await openPaneles(page, world);
  const blocks = root.locator('.pan19 .blk-b');
  await expect(blocks).toHaveCount(world.home.panels.now.blocks.length);
  await pickPanel(root, 'Fan');
  await expect(blocks).toHaveCount(world.home.panels.types.fan.blocks.length);
  await pickPanel(root, 'Now');
  await blocks.filter({ hasText: 'Shortcuts' }).click();
  // the demo's Home Assistant gives no friendly names, so a scene and an automation show their entity
  const acts = root.locator('.pan19 .itemed .ep-cur', { hasText: 'What it does' }).locator('.ep-tx b');
  await expect(acts).toHaveText([
    'Scene · scene.evening',
    'Automation · automation.morning_blinds',
    'Open Den TV',
    'Ceiling fan › Turn off',
    'button.desk_light_rf_on',
  ]);
  expect(errors).toEqual([]);
});

// A type's panel that no symbol uses draws no device's control (it fell back to the home's first device)
test("a type's panel no symbol uses draws no other device's control", async ({ page }) => {
  const world = demoWorld();
  world.home.symbols = world.home.symbols.filter(s => s.type !== 'purifier');
  const { root, errors } = await openPaneles(page, world);
  await pickPanel(root, 'Purifier');
  await expect(users(root)).toHaveCount(0);
  await mode(root, 'Use');
  await expect(root.locator('.pan19 .pf-body .ctl19')).toHaveCount(0);
  await expect(root.locator('.pan19 .pf-body')).not.toContainText('Lounge AC');
  expect(errors).toEqual([]);
});
