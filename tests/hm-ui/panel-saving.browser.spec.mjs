import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// The sidebar panel itself (src/hm-ui/host/panel-class.ts) with only what Home Assistant gives it: it opens its home
// through `hass.connection`, saves it and keeps what is not saved. The server is the stand-in of
// tests/browser/fixtures/hm-ui-server.js, with the invented home; nothing real is reached.
const world = demoWorld();
const AC = world.home.symbols.find(s => s.id === 'lounge-ac');
const { version } = JSON.parse(await readFile(new URL('../../package.json', import.meta.url), 'utf8'));

async function open(page, options = {}) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.openReal(o), { world, version, ...options });
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  return { root: page.locator('homemanager-test').first(), errors };
}
const server = page => page.evaluate(() => window.hm.server.home);
const nameAt = async page => (await server(page)).document.symbols.find(s => s.id === AC.id).name;
const nameField = root => root.getByRole('textbox', { name: 'Device name' });
async function openFicha(root, name = AC.name) {
  await root.locator(`.u2 .usym-body[aria-label="${name}"]`).click();
  await root.getByRole('button', { name: 'Edit symbol' }).click();
  await expect(nameField(root)).toHaveValue(name);
  return nameField(root);
}
const dialog = root => root.locator('.dlg19');
const save = root => root.locator('#tedit-save');

test('the panel opens the server’s home and saves it, as the release it was built with', async ({ page }) => {
  const { root, errors } = await open(page);
  await expect(root.locator('#home-name')).toHaveText(world.home.name);
  const field = await openFicha(root);
  await field.fill('Reading corner AC');
  await save(root).click();
  await expect.poll(() => nameAt(page)).toBe('Reading corner AC');
  const sent = await page.evaluate(() =>
    window.hm.devices[0].connection.messages.find(m => m.type === 'homemanager/app/home/save'),
  );
  expect(sent.app_version).toBe(version);
  expect(sent.expected_revision).toBe(1);
  expect(errors).toEqual([]);
});

test('Home Assistant’s new states reach the open home, and are no change to save', async ({ page }) => {
  const { root, errors } = await open(page);
  const entity = 'sensor.lounge_temperature';
  const shown = () => page.evaluate(id => window.hm.el().joined.model.ha().states[id].state, entity);
  expect(await shown()).toBe('24.2');
  await page.evaluate(id => {
    const el = window.hm.el();
    el.hass = { ...el.hass, states: { ...el.hass.states, [id]: { ...el.hass.states[id], state: '27.8' } } };
  }, entity);
  await expect.poll(shown).toBe('27.8');
  await openFicha(root);
  await expect(root.locator('#tedit-chg')).toBeHidden();
  expect(errors).toEqual([]);
});

test('the screen Panels: saved, discarded, and offered again after leaving at once', async ({ page }) => {
  let { root, errors } = await open(page);
  const title = r => r.locator('.pan19 .panel-body input.tx').first();
  const onServer = async () => (await server(page)).document.panels.now.blocks[0].title;
  const openBlock = async r => {
    await page.evaluate(() => window.hm.api().tab('paneles'));
    await expect(r.locator('.pan19 .pf-head')).toContainText('Now');
    // after a save the block is still open
    if (!(await title(r).isVisible())) await r.locator('.pan19 .blk-b').first().click();
  };
  const was = await onServer();
  await openBlock(root);
  await title(root).fill('Right now');
  await save(root).click();
  await expect.poll(onServer).toBe('Right now');

  await openBlock(root);
  await title(root).fill('Never saved');
  await root.locator('[data-te="discard"]').click();
  await dialog(root).getByRole('button', { name: 'Discard' }).click();
  await openBlock(root);
  await expect(title(root)).toHaveValue('Right now');

  // the stand-in server is of the page: after loading it again it has the first title
  await title(root).fill('Left behind');
  await page.reload();
  expect(errors).toEqual([]);
  ({ root, errors } = await open(page));
  await dialog(root).getByRole('button', { name: 'Recover' }).click();
  await expect.poll(() => page.evaluate(() => window.hm.api().screen())).toBe('paneles');
  await root.locator('.pan19 .blk-b').first().click();
  await expect(title(root)).toHaveValue('Left behind');
  expect(await onServer()).toBe(was);
  // the draft came from a home saved once more than this one has: it asks
  await save(root).click();
  await expect(dialog(root).locator('b')).toHaveText('Another device saved first');
  await dialog(root).getByRole('button', { name: 'Save anyway' }).click();
  await expect.poll(onServer).toBe('Left behind');
  expect(errors).toEqual([]);
});

test('registered as today, the panel asks the server for nothing and shows no home', async ({ page }) => {
  const { root, errors } = await open(page, { config: {} });
  await expect(root.locator('#home-name')).toHaveText('');
  await page.evaluate(() => window.hm.api().go('ficha'));
  await page.keyboard.press('Control+s');
  expect(await page.evaluate(() => window.hm.devices[0].connection.messages)).toEqual([]);
  expect(errors).toEqual([]);
});

test('the home shows once it was read; a panel taken away before that opens nothing', async ({ page }) => {
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  const drawn = () => page.evaluate(() => window.hm.root(0).querySelector('#root')?.children.length ?? 0);
  await page.evaluate(
    async o => {
      const { StandInServer } = await import('/tests/browser/fixtures/hm-ui-server.js');
      window.hm.server = new StandInServer(o.world, o.version);
      const connect = window.hm.server.connect.bind(window.hm.server);
      window.hm.server.connect = () => {
        const connection = connect();
        window.hm.release = connection.hold('homemanager/app/home/get');
        return connection;
      };
      await window.hm.openReal(o);
    },
    { world, version },
  );
  await page.waitForTimeout(300);
  expect(await drawn()).toBe(0);
  await page.evaluate(() => {
    window.hm.el().remove();
    window.hm.release();
  });
  await page.waitForTimeout(300);
  expect(await drawn()).toBe(0);
  expect(await page.evaluate(() => window.hm.devices[0].connection.open())).toEqual([]);
  // put back, it opens
  await page.evaluate(() => {
    document.getElementById('slot').append(window.hm.el());
    window.hm.release();
  });
  await expect.poll(drawn).toBeGreaterThan(0);
});

for (const [how, leave] of [
  // Home Assistant takes the panel away when the owner opens another of its pages
  ['another page of Home Assistant', page => page.evaluate(() => window.hm.el().remove())],
  ['the page loaded again', page => page.reload()],
])
  test(`what was just typed is offered after leaving at once: ${how}`, async ({ page }) => {
    const { root } = await open(page);
    await (await openFicha(root)).fill('Reading corner AC');
    await leave(page);
    const { root: again, errors } = await open(page);
    await expect(dialog(again).locator('b')).toHaveText('There are unsaved changes');
    await dialog(again).getByRole('button', { name: 'Recover' }).click();
    await expect(nameField(again)).toHaveValue('Reading corner AC');
    expect(await nameAt(page)).toBe(AC.name);
    await save(again).click();
    await expect.poll(() => nameAt(page)).toBe('Reading corner AC');
    expect(errors).toEqual([]);
  });

test('a reader sees the home and is told why it cannot be saved', async ({ page }) => {
  const { root, errors } = await open(page, { admin: false });
  await page.evaluate(() => void window.hm.server.next.push('unauthorized'));
  await (await openFicha(root)).fill('Reading corner AC');
  await save(root).click();
  await expect(dialog(root).locator('b')).toHaveText('Only an administrator can save');
  await dialog(root).getByRole('button', { name: 'Keep editing' }).click();
  await expect(nameField(root)).toHaveValue('Reading corner AC');
  expect((await server(page)).revision).toBe(1);
  expect(errors).toEqual([]);
});

test('with no home on the server, «Save» does not say it was saved', async ({ page }) => {
  const { root, errors } = await open(page, {});
  await page.evaluate(() => window.hm.server.remove());
  await page.evaluate(() => window.hm.el().remove());
  await page.evaluate(() => document.getElementById('slot').append(window.hm.el()));
  await expect.poll(() => page.evaluate(() => !!window.hm.el().mounted)).toBe(true);
  await page.evaluate(() => window.hm.api().go('ficha'));
  await save(root).click();
  await expect(root.locator('#ptoast')).toContainText('Not stored on the server yet');
  expect(errors).toEqual([]);
});
