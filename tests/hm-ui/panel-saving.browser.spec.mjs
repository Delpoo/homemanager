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

/** What Home Assistant does when something changes: the panel is given a new `hass`. A state null takes its entity away. */
const tellStates = (page, changes) =>
  page.evaluate(
    ([given, first]) => {
      const el = window.hm.el();
      const states = { ...el.hass.states };
      for (const [id, state] of Object.entries(given))
        if (state === null) delete states[id];
        else states[id] = { ...first[id], state };
      el.hass = { ...el.hass, states };
    },
    [changes, world.ha.states],
  );
const TEMPERATURE = 'sensor.lounge_temperature';

test('a new temperature shows on the open plan, without touching the edit under way', async ({ page }) => {
  const { root, errors } = await open(page);
  const field = await openFicha(root);
  // once on the plan and once on the Ficha's own symbol
  const shown = text => root.getByText(text, { exact: true }).filter({ visible: true });
  await expect(shown('24.2 °C')).toHaveCount(2);
  await tellStates(page, { [TEMPERATURE]: '27.8' });
  await expect(shown('27.8 °C')).toHaveCount(2);
  await expect(root.locator('#tedit-chg')).toBeHidden();

  await field.fill('Reading cor');
  await tellStates(page, { [TEMPERATURE]: '19.4' });
  await expect(shown('19.4 °C')).toHaveCount(2);
  await expect(field).toBeFocused();
  await field.press('End');
  await field.pressSequentially('ner');
  await expect(field).toHaveValue('Reading corner');
  await expect(root.locator('#tedit-chg b')).toHaveText('1');
  // a sensor that falls has no value: neither the word Home Assistant uses nor a zero
  await tellStates(page, { [TEMPERATURE]: 'unavailable' });
  await expect(shown('—')).toHaveCount(2);
  await tellStates(page, { [TEMPERATURE]: '21.0' });
  await expect(shown('21.0 °C')).toHaveCount(2);
  await save(root).click();
  await expect.poll(() => nameAt(page)).toBe('Reading corner');
  expect(errors).toEqual([]);
});

test('a data item of an entity by itself follows it too', async ({ page }) => {
  const { root, errors } = await open(page);
  const { name } = world.home.symbols.find(s => s.id === 'hall-climate');
  // by the keyboard: a phone has it out of view until its room is chosen
  await root.locator(`.u2 .usym-body[aria-label="${name}"]`).press('Enter');
  await root.getByRole('button', { name: 'Edit symbol' }).click();
  const shown = text => root.getByText(text, { exact: true }).filter({ visible: true });
  await tellStates(page, { 'sensor.hall_temperature': '18.5' });
  await expect(shown('18.5 °C')).toHaveCount(2);
  await tellStates(page, { 'sensor.hall_temperature': 'unavailable' });
  await expect(shown('—')).toHaveCount(2);
  await expect(root.locator('#tedit-chg')).toBeHidden();
  expect(errors).toEqual([]);
});

test('sensors that fall or leave never break the screen in view, nor a screen opened later', async ({ page }) => {
  const { root, errors } = await open(page);
  const ids = Object.keys(world.ha.states);
  for (const state of ['unavailable', null])
    for (const screen of ['uso', 'ficha', 'disenador', 'paneles', 'ajustes']) {
      await page.evaluate(id => window.hm.api().go(id), screen);
      await tellStates(page, Object.fromEntries(ids.map(id => [id, world.ha.states[id].state])));
      await page.waitForTimeout(300);
      await tellStates(page, Object.fromEntries(ids.map(id => [id, state])));
      await page.waitForTimeout(300);
      await expect(root.locator('.boot'), `${screen} ${state}`).toHaveCount(0);
    }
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

// —— The Editor: a control's design ——————————————————————————————————————————————————————————————————————

const LAMP = 'rf:desk-light';
const FAN = 'rf:ceiling-fan';
const nameOf = id => world.home.symbols.find(s => s.controls.includes(id)).name;
const designAt = (page, id) => page.evaluate(k => window.hm.server.designs[k].design, id);
const changes = root => root.locator('#tedit-chg');
const screen = page => page.evaluate(() => window.hm.api().screen());
/** The Editor on the control of a symbol, as from its Ficha, with the canvas settings open. */
async function openEditor(page, root, control) {
  await page.evaluate(() => window.hm.api().go('uso'));
  // on a phone the plan opens with some symbols out of the frame
  await root.locator(`.u2 .usym-body[aria-label="${nameOf(control)}"]`).dispatchEvent('click');
  await root.getByRole('button', { name: 'Edit symbol' }).click();
  await page.evaluate(() => window.hm.api().go('disenador'));
  await expect(root.locator('.dtitle')).toContainText(nameOf(control));
  const cols = root.locator('#mod-d-canvas .stepper').first();
  if (!(await cols.isVisible())) await root.locator('#mod-d-canvas .mhb').first().click();
  await expect(cols).toBeVisible();
  return {
    cols: async () => Number(await cols.locator('b').textContent()),
    more: () => cols.getByRole('button', { name: '+' }).click(),
    less: () => cols.getByRole('button', { name: '−' }).click(),
  };
}

test('the Editor: opening is no change, and «Save the remote» stores that design and nothing else', async ({
  page,
}) => {
  const { root, errors } = await open(page);
  const canvas = await openEditor(page, root, LAMP);
  await expect(changes(root)).toBeHidden();
  const was = await canvas.cols();
  await canvas.more();
  await expect(changes(root).locator('b')).toHaveText('1');
  await canvas.less();
  await expect(changes(root)).toBeHidden();
  await canvas.more();
  await save(root).click();
  await expect(root.locator('#ptoast')).toContainText('Saved ✓ · the remote');
  expect((await designAt(page, LAMP)).canvas.cols).toBe(was + 1);
  expect(await designAt(page, FAN)).toBeNull();
  expect((await server(page)).revision).toBe(1);
  // another visit shows it
  await page.evaluate(() => window.hm.el().remove());
  await page.evaluate(() => document.getElementById('slot').append(window.hm.el()));
  await expect.poll(() => page.evaluate(() => !!window.hm.el().mounted)).toBe(true);
  expect(await (await openEditor(page, root, LAMP)).cols()).toBe(was + 1);
  await expect(changes(root)).toBeHidden();
  expect(errors).toEqual([]);
});

test('the Editor: «Discard» shows the saved design again, also when leaving, and Undo does not bring it back', async ({
  page,
}) => {
  const { root, errors } = await open(page);
  let canvas = await openEditor(page, root, LAMP);
  const was = await canvas.cols();
  await canvas.more();
  await root.locator('[data-te="discard"]').click();
  await expect(dialog(root).locator('li')).toHaveText([/^Remote · /]);
  await dialog(root).getByRole('button', { name: 'Discard' }).click();
  canvas = await openEditor(page, root, LAMP);
  expect(await canvas.cols()).toBe(was);
  await expect(root.locator('.dtools').getByTitle('Undo')).toBeDisabled();

  // a button half changed, its step not accepted: leaving asks once
  await root.locator('button[title="Edit the button"]').first().click();
  await root.locator('.step-h', { hasText: 'What' }).first().click();
  await root.locator('.gtiles .gtile.cat:not(.on)').first().click();
  await expect(changes(root)).toBeVisible();
  await page.evaluate(() => window.hm.api().go('uso'));
  await dialog(root).getByRole('button', { name: 'Discard' }).click();
  await expect.poll(() => screen(page)).toBe('uso');
  await openEditor(page, root, LAMP);
  await expect(changes(root)).toBeHidden();
  expect(await designAt(page, LAMP)).toBeNull();
  expect(errors).toEqual([]);
});

test('two devices on one design: it asks, and either answer is what stays', async ({ page }) => {
  const { root, errors } = await open(page);
  const elsewhere = cols =>
    page.evaluate(
      ([id, n]) => {
        const { model } = window.hm.el().joined;
        window.hm.server.editDesign(id, {
          ...model.savedDesign(id),
          canvas: { ...model.savedDesign(id).canvas, cols: n },
        });
      },
      [LAMP, cols],
    );
  const canvas = await openEditor(page, root, LAMP);
  const was = await canvas.cols();
  await canvas.more();
  await elsewhere(7);
  await save(root).click();
  await expect(dialog(root).locator('b')).toHaveText('Another device saved this remote first');
  await expect(dialog(root).locator('p, li')).toHaveCount(0);
  await dialog(root).getByRole('button', { name: 'See the new one' }).click();
  await expect.poll(canvas.cols).toBe(7);
  await expect(changes(root)).toBeHidden();
  expect((await designAt(page, LAMP)).canvas.cols).toBe(7);
  await canvas.less();
  await elsewhere(3);
  await save(root).click();
  await dialog(root).getByRole('button', { name: 'Save anyway' }).click();
  await expect.poll(async () => (await designAt(page, LAMP)).canvas.cols).toBe(6);
  // with nothing unsaved here, another device's design just shows
  await openEditor(page, root, LAMP);
  await elsewhere(was);
  await expect.poll(canvas.cols).toBe(was);
  await expect(changes(root)).toBeHidden();
  expect(errors).toEqual([]);
});

test('with no connection the design stays here, and the next save stores it once', async ({ page }) => {
  const { root, errors } = await open(page);
  const canvas = await openEditor(page, root, LAMP);
  const was = await canvas.cols();
  await canvas.more();
  await page.evaluate(() => void window.hm.server.next.push('lost'));
  await save(root).click();
  await expect(dialog(root).locator('b')).toHaveText('No connection');
  await dialog(root).getByRole('button', { name: 'Keep editing' }).click();
  expect(await canvas.cols()).toBe(was + 1);
  await expect(changes(root)).toBeVisible();
  const stamp = await page.evaluate(id => window.hm.server.designs[id].updated_at, LAMP);
  await page.evaluate(() => window.hm.devices[0].connection.restore());
  await expect(changes(root)).toBeHidden();
  expect(await page.evaluate(id => window.hm.server.designs[id].updated_at, LAMP)).toBe(stamp);
  expect(errors).toEqual([]);
});

for (const [how, leave] of [
  ['another page of Home Assistant', page => page.evaluate(() => window.hm.el().remove())],
  ['the page loaded again', page => page.reload()],
])
  test(`designs and home left at once are offered together, and saved together: ${how}`, async ({ page }) => {
    const { root } = await open(page);
    let canvas = await openEditor(page, root, LAMP);
    const was = await canvas.cols();
    await page.evaluate(() => window.hm.api().go('ficha'));
    await nameField(root).fill('Reading lamp');
    await page.evaluate(() => window.hm.api().go('disenador'));
    await canvas.more();
    await leave(page);
    const { root: again, errors } = await open(page);
    await expect(dialog(again).locator('li')).toHaveText(['Sheet · Reading lamp', /^Remote · /]);
    await dialog(again).getByRole('button', { name: 'Recover' }).click();
    await expect(nameField(again)).toHaveValue('Reading lamp');
    expect(await designAt(page, LAMP)).toBeNull();
    await save(again).click();
    await expect.poll(async () => (await designAt(page, LAMP))?.canvas.cols).toBe(was + 1);
    await expect.poll(async () => (await server(page)).revision).toBe(2);
    expect(errors).toEqual([]);
  });

test('a design left alone opens the Editor when it is recovered; «Discard» removes its draft', async ({ page }) => {
  const visit = async () => {
    await page.evaluate(() => window.hm?.panels.forEach(p => p.remove())).catch(() => {});
    return open(page);
  };
  let { root } = await visit();
  const canvas = await openEditor(page, root, FAN);
  const was = await canvas.cols();
  await canvas.more();
  ({ root } = await visit());
  await dialog(root).getByRole('button', { name: 'Recover' }).click();
  await expect.poll(() => screen(page)).toBe('disenador');
  await expect(root.locator('.dtitle')).toContainText(nameOf(FAN));
  await expect(changes(root).locator('b')).toHaveText('1');
  const { errors, root: third } = await visit();
  await dialog(third).getByRole('button', { name: 'Discard' }).click();
  expect(await (await openEditor(page, third, FAN)).cols()).toBe(was);
  await expect(changes(third)).toBeHidden();
  const { root: last } = await visit();
  await openEditor(page, last, FAN);
  await expect(dialog(last)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a symbol with two remotes: editing the second leaves the first as it was', async ({ page }) => {
  const home = structuredClone(world.home);
  home.symbols.find(s => s.controls.includes(LAMP)).controls.push(FAN);
  const fan = home.symbols.find(s => s.controls[0] === FAN);
  const free = { do: '', control: '', piece: '' };
  const gestures = { tap: { ...fan.gestures.tap, ...free }, hold: { ...fan.gestures.hold, ...free } };
  Object.assign(fan, { controls: [], pieces: [], gestures });
  const { root, errors } = await open(page, { world: { ...world, home } });
  await page.evaluate(() => window.hm.api().go('controles'));
  await expect(root.locator('#home-name')).toHaveText(home.name);
  const name = world.ha.controls[FAN].name ?? FAN.slice(3);
  await root
    .getByRole('button', { name: new RegExp(`^${name} `) })
    .first()
    .click();
  await root.locator('.act19.pri').click();
  await expect.poll(() => screen(page)).toBe('disenador');
  await root.locator('#mod-d-canvas .mhb').first().click();
  await root.locator('#mod-d-canvas .stepper').first().getByRole('button', { name: '+' }).click();
  await save(root).click();
  await expect.poll(() => designAt(page, FAN)).not.toBeNull();
  expect(await designAt(page, LAMP)).toBeNull();
  expect(errors).toEqual([]);
});

test('a button copied and one added in the Editor are saved, with ids the server takes', async ({ page }) => {
  const { root, errors } = await open(page);
  const remote = AC.controls[0];
  await openEditor(page, root, remote);
  const pieces = () => page.evaluate(id => window.hm.el().joined.model.design(id).controls, remote);
  const stored = async () => (await designAt(page, remote))?.controls.map(c => c.id);
  const before = (await pieces()).map(c => c.id);
  // a function of two words: `acMode` is not an id
  await root.locator('.blrow', { hasText: 'Mode' }).getByTitle('Edit the button').first().click();
  await root.locator('.el-head').getByTitle('Duplicate').click();
  await save(root).click();
  await expect.poll(stored).toEqual([...before, expect.stringMatching(/^ac-mode-/)]);
  // saved, it goes back to the Ficha
  await openEditor(page, root, remote);
  await root.getByRole('button', { name: 'New button' }).click();
  await root.locator('.gtiles .gtile').first().click();
  await save(root).click();
  await expect.poll(async () => (await stored()).length).toBe(before.length + 2);
  await expect(dialog(root)).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a remote deleted on another device: its design cannot be saved, only let go', async ({ page }) => {
  const { root, errors } = await open(page);
  const canvas = await openEditor(page, root, FAN);
  await canvas.more();
  await page.evaluate(id => window.hm.server.removeControl(id), FAN);
  await save(root).click();
  await expect(dialog(root).locator('b')).toHaveText('Another device deleted this remote');
  await expect(dialog(root).getByRole('button')).toHaveText(['Keep editing', 'Discard']);
  await dialog(root).getByRole('button', { name: 'Discard' }).click();
  await expect(changes(root)).toBeHidden();
  expect(await page.evaluate(() => Object.keys(window.hm.server.designs))).not.toContain(FAN);
  expect(errors).toEqual([]);
});
