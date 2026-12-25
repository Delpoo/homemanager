import { expect } from '@playwright/test';
import { readFile } from 'node:fs/promises';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// Creating, changing and deleting automations in Ajustes (docs/hm-ui-model.md, «Creating and editing them»): what is
// saved is what the invented Home Assistant of hm-ui-server.js has in its file, which answers as a real core does in
// tests/integration/test_automation_config.py. Only test automations are made, changed or deleted.
const read = async path => JSON.parse(await readFile(new URL(path, import.meta.url), 'utf8'));
const { version } = await read('../../package.json');
const { about: _about, ...written } = await read('../fixtures/automation-drafts.json');
const LIVE = { saving: true, orders: true };
const BLINDS = {
  id: 'blinds',
  alias: 'Morning blinds',
  description: 'Kept as it is',
  triggers: [{ trigger: 'time', at: '07:30:00' }],
  conditions: [],
  actions: [{ action: 'cover.open_cover', target: { entity_id: 'cover.lounge_blind' } }],
  mode: 'restart',
};
/** One that the editor has no way to say. */
const NIGHT = {
  id: 'night',
  alias: 'Night mode',
  triggers: [{ trigger: 'template', value_template: '{{ true }}' }],
  actions: [],
};
/** A phone that Home Assistant has as an action, and one that it has as an entity. */
const PHONES = ['notify.mobile_app_synthetic', 'notify.synthetic_tablet'];

async function open(page, { lang = 'en', file = [BLINDS, NIGHT], set = {}, edit = () => {} } = {}) {
  await page.clock.install({ time: new Date('2026-01-01T10:00:00Z') });
  const world = demoWorld();
  const { states, controls } = world.ha;
  for (const id of ['automation.morning_blinds', 'automation.night_mode']) delete states[id];
  world.home.automationsInNow = [];
  world.home.alerts.phones = PHONES;
  states[PHONES[1]] = { state: 'unknown', attributes: { friendly_name: 'Tablet' } };
  for (const { id, alias } of file)
    states[`automation.${alias.toLowerCase().replaceAll(' ', '_')}`] = {
      state: 'on',
      attributes: { id, friendly_name: alias, current: 0, last_triggered: null },
    };
  controls['rf:desk-light'].name = 'Desk light';
  states['button.desk_light_rf_on'].attributes = {
    homemanager_remote_button: 'desk-light',
    friendly_name: 'Desk light On',
  };
  edit(world);
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(
    async ([o, automations, more]) => {
      const { StandInServer } = await import('./hm-ui-server.js');
      window.hm.server = Object.assign(new StandInServer(o.world, o.version), { automations }, more);
      await window.hm.openReal(o);
    },
    [{ world, version, lang, config: LIVE }, Object.fromEntries(file.map(c => [c.id, c])), set],
  );
  const root = page.locator('homemanager-test').first();
  await expect(root.locator('.u2 .usym')).toHaveCount(world.home.symbols.length);
  const at = await ajustes(page, root, lang);
  return { root, at, errors, ...tools(page, root, at) };
}
async function ajustes(page, root, lang = 'en', k = 0) {
  await page.evaluate(n => window.hm.api(n).tab('ajustes'), k);
  const nav = root.locator('.nbrow', { hasText: lang === 'en' ? 'Automations' : 'Automatizaciones' }).first();
  if (await nav.count()) await nav.click();
  return root.locator('.aj19');
}
/** Not one step with the edit before it. The clock stops while it is moved: moved while it runs, it can go back. */
async function apart(page) {
  const now = await page.evaluate(() => Date.now());
  await page.clock.pauseAt(now + 5000);
  await page.clock.runFor(500);
  await page.clock.resume();
}
/** What a person does here. */
const tools = (page, root, at) => ({
  row: name => at.locator('.alrow', { hasText: name }),
  toggle: name => at.locator('.alrow', { hasText: name }).locator('.tbtn').click(),
  pick: async (label, option) => {
    await at.getByRole('button', { name: label, exact: true }).last().click();
    await at.getByRole('option', { name: option }).first().click();
  },
  rename: async name => {
    await apart(page);
    await at.locator('.au-ed input.tx').first().fill(name);
  },
  save: async () => {
    await root.locator('#tedit-save').click();
  },
  saved: () => expect(root.locator('#ptoast')).toContainText('Saved ✓'),
  dialog: root.locator('.dlg19'),
  changes: root.locator('#tedit-chg b'),
  undo: root.locator('[data-te="undo"]'),
  redo: root.locator('[data-te="redo"]'),
});
const file = (page, id) => page.evaluate(k => window.hm.server.automations[k] ?? null, id);
const ids = page => page.evaluate(() => Object.keys(window.hm.server.automations));
const writes = page => page.evaluate(() => window.hm.server.written.map(w => w.join(' ')));
const set = (page, values) => page.evaluate(given => void Object.assign(window.hm.server, given), values);
/** Somebody saves it, or deletes it, in Home Assistant's own editor. */
const elsewhere = (page, id, config) =>
  page.evaluate(([k, c]) => void window.hm.server.keepAutomation(k, c), [id, config]);

test('a new one is made of what this home has, and is there once it is saved', async ({ page }) => {
  const { root, at, row, pick, rename, save, saved, dialog, changes, errors } = await open(page);
  await expect(at).toContainText('Automations · 2');
  await at.getByRole('button', { name: 'New automation' }).click();
  await expect(at).toContainText('Automations · 3');
  await expect(changes).toHaveText('1');
  const active = row('New automation').getByRole('switch', { name: 'Active · New automation' });
  await expect(active).toHaveAttribute('aria-checked', 'false');
  await active.click();
  await expect(root.locator('.aj-toast')).toHaveText('Save it first');
  await rename('Freezer');

  // left blank: it is not sent, and nothing is said to be saved
  await pick('Add a when', 'A value crosses a limit');
  await save();
  await expect(dialog).toContainText('Needs a look: Automation · Freezer');
  await dialog.getByRole('button', { name: 'Keep editing' }).click();
  expect(await writes(page)).toEqual([]);

  await pick('Which value', 'sensor.freezer_temperature');
  const limit = at.getByRole('textbox', { name: '°C' });
  await expect(limit).toHaveValue('-18');
  await at.getByRole('button', { name: 'Less' }).first().click();
  await expect(limit).toHaveValue('-19');
  await limit.fill('-12.5');
  await expect(limit).toHaveValue('-12.5');
  await limit.blur();
  await expect(limit).toHaveValue('-12.5');
  await pick('Add a condition', 'A state');
  await pick('What', 'binary_sensor.back_door');
  await expect(at.getByRole('button', { name: 'Is', exact: true })).toHaveText('Open');
  await pick('Is', 'Closed');
  await pick('Add an action', 'A remote’s button');
  await pick('Which remote', 'Desk light');
  await expect(at.getByRole('button', { name: 'Which button' })).toHaveText('On');
  await pick('Add an action', 'A device');
  await pick('Which device', 'light.reading_lamp');
  await expect(at.getByRole('button', { name: 'What it does' })).toHaveText('Turn on');
  await pick('Add an action', 'Notify');
  // only the phones of the home, and HomeManager
  await at.getByRole('button', { name: 'To whom' }).click();
  await expect(at.getByRole('option')).toHaveCount(3);
  await at.getByRole('option', { name: 'HomeManager' }).click();
  await at.getByRole('textbox', { name: 'Message' }).fill('The freezer is warm');
  for (const phone of PHONES) {
    await pick('Add an action', 'Notify');
    await pick('To whom', phone);
    await at.getByRole('textbox', { name: 'Message' }).last().fill('Freezer');
  }
  expect(await ids(page)).toEqual(['blinds', 'night']);
  await save();
  await saved();
  const [, , id] = await ids(page);
  expect(await file(page, id)).toEqual({
    id,
    alias: 'Freezer',
    mode: 'single',
    triggers: [{ trigger: 'numeric_state', entity_id: 'sensor.freezer_temperature', above: -12.5 }],
    conditions: [{ condition: 'state', entity_id: 'binary_sensor.back_door', state: 'off' }],
    actions: [
      { action: 'button.press', target: { entity_id: 'button.desk_light_rf_on' } },
      { action: 'light.turn_on', target: { entity_id: 'light.reading_lamp' }, data: { brightness_pct: 80 } },
      { action: 'homemanager.raise_alert', data: { name: 'The freezer is warm' } },
      { action: PHONES[0], data: { message: 'Freezer' } },
      { action: 'notify.send_message', target: { entity_id: PHONES[1] }, data: { message: 'Freezer' } },
    ],
  });
  expect(await writes(page)).toEqual([`POST ${id}`]);

  // another panel, which has nothing of this one, reads the same back
  await page.evaluate(o => window.hm.openReal(o), { version, config: LIVE });
  const second = page.locator('homemanager-test').nth(1);
  const there = await ajustes(page, second, 'en', 1);
  await expect(there).toContainText('Automations · 3');
  const again = there.locator('.alrow', { hasText: 'Freezer' });
  await expect(again.getByRole('switch').first()).toHaveAttribute('aria-checked', 'true');
  await again.locator('.tbtn').click();
  await expect(again.getByRole('textbox', { name: '°C' })).toHaveValue('-12.5');
  await expect(again.getByRole('textbox', { name: 'Message' }).first()).toHaveValue('The freezer is warm');
  await expect(second.locator('#tedit-chg')).toBeHidden();
  expect(errors).toEqual([]);
});

test('one that Home Assistant has not shown yet is said to be saved and nothing else', async ({ page }) => {
  const { root, at, row, save, saved } = await open(page, { set: { showTakes: 20_000 } });
  await at.getByRole('button', { name: 'New automation' }).click();
  await save();
  await saved();
  await ajustes(page, root);
  await expect(row('New automation').locator('.t small')).toHaveText('Saved, Home Assistant does not show it yet');
  await page.clock.runFor(21_000);
  await expect(row('New automation').locator('.t small')).toHaveText('It has not run yet');
  await expect(row('New automation')).toHaveCount(1);
});

for (const [name, { config }] of Object.entries(written))
  test(`${name}: it opens as it is, and only what is changed changes`, async ({ page }) => {
    const mine = { id: 'mine', alias: 'Mine', mode: 'queued', max: 4, ...config };
    const { at, toggle, rename, save, saved, errors } = await open(page, { file: [mine] });
    await toggle('Mine');
    const parts = at.locator(
      '.au-card > div > div > .au-row, .au-card > .cg23 > div > .au-row, .au-card > .cg23 .cg23',
    );
    await expect(at.locator('.au-ed')).toBeVisible();
    await expect(at.locator('.au-ed')).not.toContainText('It is edited in Home Assistant');
    expect(await parts.count()).toBeGreaterThan(0);
    await at.getByRole('button', { name: 'How it is saved in Home Assistant' }).click();
    await expect(at.locator('pre')).toContainText('mode: queued');
    await rename('Yours');
    await save();
    await saved();
    expect(await file(page, 'mine')).toEqual({ ...mine, alias: 'Yours' });
    expect(errors).toEqual([]);
  });

test('one written another way opens too, and going back by hand leaves nothing to save', async ({ page }) => {
  const old = {
    id: 'old',
    alias: 'Old',
    trigger: { platform: 'state', entity_id: ['binary_sensor.back_door'], to: 'on', for: '00:05:00' },
    condition: [],
    action: { service: 'fan.set_percentage', target: { entity_id: 'fan.ceiling_fan' }, data: { percentage: 50 } },
  };
  const { root, at, toggle, save, saved } = await open(page, { file: [old] });
  await toggle('Old');
  const speed = at.getByRole('textbox', { name: '%' });
  await expect(speed).toHaveValue('50');
  await at.getByRole('button', { name: 'More' }).last().click();
  await expect(speed).toHaveValue('51');
  await expect(root.locator('#tedit-chg')).toBeVisible();
  await at.getByRole('button', { name: 'Less' }).last().click();
  await expect(speed).toHaveValue('50');
  await expect(root.locator('#tedit-chg')).toBeHidden();
  await at.getByRole('button', { name: 'More' }).last().click();
  await save();
  await saved();
  expect(await file(page, 'old')).toEqual({
    id: 'old',
    alias: 'Old',
    triggers: [{ trigger: 'state', entity_id: 'binary_sensor.back_door', to: 'on', for: { minutes: 5 } }],
    conditions: [],
    actions: [{ action: 'fan.set_percentage', target: { entity_id: 'fan.ceiling_fan' }, data: { percentage: 51 } }],
  });
});

test('one that the editor cannot say is left to Home Assistant', async ({ page }) => {
  const { root, at, row, toggle, errors } = await open(page, {
    edit: world => {
      const attributes = { friendly_name: 'From a package', current: 0, last_triggered: null };
      world.ha.states['automation.from_a_package'] = { state: 'on', attributes };
    },
  });
  await toggle('Night mode');
  await expect(row('Night mode').locator('.au-ed')).toContainText('It is edited in Home Assistant');
  await expect(row('Night mode').locator('.au-card')).toHaveCount(0);
  await expect(row('Night mode').getByRole('button', { name: 'Run now · Night mode' })).toBeEnabled();
  // with no id, or in another file, it cannot be deleted from here either
  await toggle('From a package');
  await expect(row('From a package').locator('.au-ed')).toContainText('It is edited in Home Assistant');
  await row('From a package').getByRole('button', { name: 'Delete automation' }).click();
  await expect(root.locator('.aj-toast')).toHaveText('It is edited in Home Assistant');
  await expect(at.locator('.confirm')).toHaveCount(0);
  await expect(root.locator('#tedit-chg')).toBeHidden();
  expect(await writes(page)).toEqual([]);
  expect(errors).toEqual([]);
});

test('one that changed or was deleted in Home Assistant is not written over without asking', async ({ page }) => {
  const { root, at, row, toggle, rename, save, saved, dialog, changes, errors } = await open(page);
  await toggle('Morning blinds');
  // nothing pending here: what changed there shows
  await elsewhere(page, 'blinds', { ...BLINDS, alias: 'Blinds' });
  await expect(at.locator('.au-ed input.tx').first()).toHaveValue('Blinds');

  await rename('Mine');
  await elsewhere(page, 'blinds', { ...BLINDS, alias: 'Theirs' });
  await save();
  await expect(dialog).toContainText('This automation changed in Home Assistant');
  expect((await file(page, 'blinds')).alias).toBe('Theirs');
  await dialog.getByRole('button', { name: 'See the new one' }).click();
  await expect(at.locator('.au-ed input.tx').first()).toHaveValue('Theirs');
  await expect(root.locator('#tedit-chg')).toBeHidden();
  expect(await writes(page)).toEqual([]);

  await rename('Mine again');
  await elsewhere(page, 'blinds', { ...BLINDS, alias: 'Theirs too' });
  await save();
  await dialog.getByRole('button', { name: 'Save anyway' }).click();
  await saved();
  expect((await file(page, 'blinds')).alias).toBe('Mine again');

  await ajustes(page, root);
  await rename('Kept here');
  await elsewhere(page, 'blinds', null);
  await save();
  await expect(dialog).toContainText('This automation was deleted in Home Assistant');
  expect(await ids(page)).toEqual(['night']);
  await dialog.getByRole('button', { name: 'Discard' }).click();
  await expect(row('Kept here')).toHaveCount(0);
  await expect(changes).toBeHidden();
  expect(await ids(page)).toEqual(['night']);
  expect(errors).toEqual([]);
});

test('it is said to be saved only when it is there', async ({ page }) => {
  const { root, at, toggle, rename, save, saved, dialog, changes } = await open(page);
  await toggle('Morning blinds');
  await rename('Mine');
  await set(page, { fileFates: [400] });
  await save();
  await expect(dialog).toContainText('Home Assistant did not accept the automation');
  await dialog.getByRole('button', { name: 'Keep editing' }).click();
  await set(page, { admin: false });
  await save();
  await expect(dialog).toContainText('Only an administrator can save');
  await dialog.getByRole('button', { name: 'Keep editing' }).click();
  await set(page, { admin: true, fileFates: ['cut'] });
  await save();
  await expect(dialog).toContainText('No connection');
  await dialog.getByRole('button', { name: 'Keep editing' }).click();
  await expect(changes).toHaveText('1');
  await expect(at.locator('.au-ed input.tx').first()).toHaveValue('Mine');
  expect((await file(page, 'blinds')).alias).toBe('Morning blinds');
  expect(await writes(page)).toEqual([]);

  // written, but its answer was lost: once Home Assistant is back it is found there, and it is not written twice
  await page.evaluate(() => window.hm.devices[0].connection.restore());
  await set(page, { fileFates: ['lost'] });
  await save();
  await expect(dialog).toContainText('No connection');
  await dialog.getByRole('button', { name: 'Keep editing' }).click();
  await page.evaluate(() => window.hm.devices[0].connection.restore());
  await expect(root.locator('#tedit-chg')).toBeHidden();
  expect(await writes(page)).toEqual(['POST blinds']);
  expect((await file(page, 'blinds')).alias).toBe('Mine');
  await rename('Mine 2');
  await save();
  await saved();
  expect(await writes(page)).toEqual(['POST blinds', 'POST blinds']);
});

test('what is done here is undone and done again, before and after saving it', async ({ page }) => {
  const { root, at, row, toggle, pick, rename, save, saved, undo, redo, errors } = await open(page);
  const toast = root.locator('#ptoast');
  const name = at.locator('.au-ed input.tx').first();
  await expect(undo).toBeDisabled();
  await expect(redo).toBeDisabled();
  await toggle('Morning blinds');
  await rename('Blinds');
  await apart(page);
  await pick('Add an action', 'Wait');
  await expect(at.locator('.au-card').last().locator('.au-row')).toHaveCount(2);
  await undo.click();
  await expect(toast).toHaveText('Undone · Blinds');
  await expect(at.locator('.au-card').last().locator('.au-row')).toHaveCount(1);
  await name.press('Control+z');
  await expect(name).toHaveValue('Morning blinds');
  await expect(root.locator('#tedit-chg')).toBeHidden();
  await expect(undo).toBeDisabled();
  await name.press('Control+y');
  await expect(name).toHaveValue('Blinds');
  await redo.click();
  await expect(redo).toBeDisabled();
  await save();
  await saved();
  expect((await file(page, 'blinds')).actions).toHaveLength(2);

  // elsewhere the buttons are as they were
  await page.evaluate(() => window.hm.api().tab('paneles'));
  await expect(undo).toBeEnabled();
  await undo.click();
  await expect(toast).toHaveText('Undoes the last change.');
  expect(await page.evaluate(() => window.hm.server.written.length)).toBe(1);

  // undoing what was saved is a change to save, and saving it puts back exactly what there was
  await ajustes(page, root);
  await undo.click();
  await undo.click();
  await expect(row('Morning blinds')).toHaveCount(1);
  await expect(root.locator('#tedit-chg b')).toHaveText('1');
  expect((await file(page, 'blinds')).alias).toBe('Blinds');
  await save();
  await saved();
  expect(await file(page, 'blinds')).toEqual(BLINDS);
  expect(errors).toEqual([]);
});

test('a test one is deleted when it is saved, and only that one', async ({ page }) => {
  const { root, at, row, toggle, save, saved, undo, errors } = await open(page);
  await toggle('Morning blinds');
  const remove = at.getByRole('button', { name: 'Delete automation' });
  await remove.click();
  await expect(at.locator('.confirm')).toContainText('Delete «Morning blinds»?');
  await at.locator('.confirm').getByRole('button').first().click();
  await expect(row('Morning blinds')).toHaveCount(1);
  await remove.click();
  await at.locator('.confirm').getByRole('button', { name: 'Delete' }).click();
  await expect(row('Morning blinds')).toHaveCount(0);
  await expect(at).toContainText('Automations · 1');
  await root.locator('#tedit-chg').click();
  await expect(root.locator('.cpop19')).toContainText('Automation · Morning blinds');
  await root.locator('#tedit-chg').click();
  expect(await ids(page)).toEqual(['blinds', 'night']);
  await undo.click();
  await expect(row('Morning blinds')).toHaveCount(1);
  await expect(root.locator('#tedit-chg')).toBeHidden();

  await toggle('Morning blinds');
  await remove.click();
  await at.locator('.confirm').getByRole('button', { name: 'Delete' }).click();
  await save();
  await saved();
  expect(await ids(page)).toEqual(['night']);
  expect(await writes(page)).toEqual(['DELETE blinds']);

  // undone after it was saved: it is made again, as it was, once it is saved
  await ajustes(page, root);
  await undo.click();
  await expect(row('Morning blinds')).toHaveCount(1);
  expect(await ids(page)).toEqual(['night']);
  await save();
  await saved();
  expect(await file(page, 'blinds')).toEqual(BLINDS);

  // one the editor cannot say can be deleted, but not a half-made one be left behind
  await ajustes(page, root);
  await toggle('Night mode');
  await remove.click();
  await at.locator('.confirm').getByRole('button', { name: 'Delete' }).click();
  await at.getByRole('button', { name: 'New automation' }).click();
  await remove.click();
  await at.locator('.confirm').getByRole('button', { name: 'Delete' }).click();
  await expect(at).toContainText('Automations · 1');
  await save();
  await saved();
  expect(await ids(page)).toEqual(['blinds']);
  expect(errors).toEqual([]);
});

test('leaving asks before losing it, and one with changes is not run as if it had them', async ({ page }) => {
  const { root, at, row, toggle, rename, dialog, changes, errors } = await open(page);
  await toggle('Morning blinds');
  await row('Morning blinds').getByRole('button', { name: 'Run now · Morning blinds' }).click();
  await expect(root.locator('.aj-toast')).toHaveText('Morning blinds · It finished');
  const orders = () => page.evaluate(() => window.hm.server.orders.map(o => o[1]));
  expect(await orders()).toEqual(['trigger']);
  await rename('Mine');
  await row('Mine').getByRole('button', { name: 'Run now' }).click();
  await expect(root.locator('.aj-toast')).toHaveText('Save it first');
  await row('Mine').getByRole('switch', { name: 'Button in Now' }).click();
  await expect(changes).toHaveText('2');
  await root.locator('[data-te="discard"]').click();
  await expect(dialog).toContainText('Automation · Mine');
  await dialog.getByRole('button', { name: 'Discard' }).click();
  await ajustes(page, root);
  await expect(row('Morning blinds')).toHaveCount(1);
  await expect(at.locator('.au-ed input.tx').first()).toHaveValue('Morning blinds');
  await expect(root.locator('#tedit-chg')).toBeHidden();
  expect(await writes(page)).toEqual([]);
  expect(await orders()).toEqual(['trigger']);
  expect(errors).toEqual([]);
});

test('in Spanish on a phone', async ({ page }) => {
  await page.setViewportSize({ width: 400, height: 800 });
  const { root, at, row, toggle, pick, save, errors } = await open(page, { lang: 'es' });
  await toggle('Night mode');
  await expect(row('Night mode').locator('.au-ed')).toContainText('Se edita en Home Assistant');
  await at.getByRole('button', { name: 'Nueva automatización' }).click();
  await pick('Agregar cuándo', 'Cambia un estado');
  await expect(at.getByRole('button', { name: 'Qué cambia' })).toHaveText('Elegir');
  await save();
  await expect(root.locator('.dlg19')).toContainText('Falta revisar: Automatización · Automatización nueva');
  await root.locator('.dlg19').getByRole('button', { name: 'Seguir editando' }).click();
  await pick('Qué cambia', 'binary_sensor.back_door');
  await expect(at.getByRole('button', { name: 'Pasa a', exact: true })).toHaveText('Abierta');
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
  await save();
  await expect(root.locator('#ptoast')).toContainText('Guardado ✓');
  expect(await ids(page)).toHaveLength(3);
  expect(errors).toEqual([]);
});
