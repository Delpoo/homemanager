import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// The interface over a home joined with its saving (docs/hm-ui-model.md «The pieces together»), through the adapter's
// fake connection to a stand-in server (tests/browser/fixtures/hm-ui-server.js). What was saved is read from that
// server's document, never from the screen alone. The sidebar panel itself is in panel-saving.browser.spec.mjs.
const world = demoWorld();
const AC = world.home.symbols.find(s => s.id === 'lounge-ac');

async function openPage(page) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  return errors;
}
async function open(page, options = {}) {
  const errors = await openPage(page);
  await page.evaluate(o => window.hm.openSaved(o), { world, ...options });
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  return { root: page.locator('homemanager-test').first(), errors };
}
/** The home as the server has it. */
const server = page => page.evaluate(() => window.hm.server.home);
const symbolAt = async (page, id) => (await server(page)).document.symbols.find(s => s.id === id);
const saves = (page, k = 0) => page.evaluate(n => window.hm.devices[n].saves(), k);
/** Keeps the answers to the saves back; `release` lets them go. */
const holdSaves = page =>
  page.evaluate(() => void (window.hm.release = window.hm.devices[0].connection.hold('homemanager/app/home/save')));
const release = page => page.evaluate(() => window.hm.release());

const bar = root => ({
  save: root.locator('#tedit-save'),
  discard: root.locator('[data-te="discard"]'),
  changes: root.locator('#tedit-chg'),
});
const dialog = root => root.locator('.dlg19');
/** From Uso, as a person does: the symbol on the plan, then «Edit symbol». Gives the Ficha's name field. */
async function openFicha(root, name = AC.name) {
  await root.locator(`.u2 .usym-body[aria-label="${name}"]`).click();
  await root.getByRole('button', { name: 'Edit symbol' }).click();
  const field = root.getByRole('textbox', { name: 'Device name' });
  await expect(field).toHaveValue(name);
  return field;
}
async function openSection(page, root, name) {
  await page.evaluate(() => window.hm.api().tab('ajustes'));
  const row = root.locator('.nbrow', { hasText: name });
  // Ajustes stays on the section it was on
  if (!(await row.isVisible()))
    await root.locator('.sc-ajustes').getByRole('button', { name: 'Back', exact: true }).first().click();
  await row.click();
}
const screen = page => page.evaluate(() => window.hm.api().screen());

test('the interface shows the home of the server, joined with its saving', async ({ page }) => {
  const { root, errors } = await open(page);
  const { document, revision } = await server(page);
  expect(revision).toBe(1);
  await expect(root.locator('#home-name')).toHaveText(document.name);
  await expect(root.locator('.usym:visible')).toHaveCount(document.symbols.length);
  // it is the joined model: another device's save reaches the screen, with nothing pending here
  await page.evaluate(() => window.hm.server.edit(d => (d.name = 'Renamed elsewhere')));
  await expect(root.locator('#home-name')).toHaveText('Renamed elsewhere');
  expect(await page.evaluate(() => window.hm.devices[0].saves())).toBe(0);
  expect(errors).toEqual([]);
});

test('«Save» stores the Ficha on the server; a change undone by hand leaves nothing unsaved', async ({ page }) => {
  const { root, errors } = await open(page);
  const field = await openFicha(root);
  const { save, changes } = bar(root);
  await expect(changes).toBeHidden();
  await expect(save).not.toHaveClass(/dirty/);
  await field.fill('Reading corner AC');
  await expect(save).toHaveClass(/dirty/);
  await expect(changes.locator('b')).toHaveText('1');
  await field.fill(AC.name);
  await expect(changes).toBeHidden();
  await expect(save).not.toHaveClass(/dirty/);
  expect((await server(page)).revision).toBe(1);

  await field.fill('Reading corner AC');
  await expect(save).toHaveClass(/dirty/);
  await save.click();
  await expect.poll(() => screen(page)).toBe('uso');
  const { document, revision } = await server(page);
  expect(revision).toBe(2);
  // that name, and nothing else of the home
  const want = structuredClone(world.home);
  want.symbols.find(s => s.id === AC.id).name = 'Reading corner AC';
  expect(document.symbols).toEqual(want.symbols);
  expect(document.panels).toEqual(want.panels);
  await openFicha(root, 'Reading corner AC');
  await expect(changes).toBeHidden();
  expect(errors).toEqual([]);
});

test('while it saves the button shows it and cannot be pressed twice', async ({ page }) => {
  const { root, errors } = await open(page);
  const field = await openFicha(root);
  const { save, discard } = bar(root);
  await field.fill('Reading corner AC');
  await holdSaves(page);
  await save.click();
  await expect(save).toBeDisabled();
  await expect(save).toHaveAttribute('title', 'Saving…');
  await expect(save).toHaveCSS('opacity', '0.5');
  await expect(discard).toBeDisabled();
  await page.keyboard.press('Control+s');
  // what is changed meanwhile is not taken for saved, and the screen stays
  await field.fill('Reading corner AC 2');
  await release(page);
  await expect(save).toBeEnabled();
  await expect(save).toHaveClass(/dirty/);
  expect(await screen(page)).toBe('ficha');
  expect(await saves(page)).toBe(1);
  expect((await symbolAt(page, AC.id)).name).toBe('Reading corner AC');
  await save.click();
  await expect.poll(async () => (await symbolAt(page, AC.id)).name).toBe('Reading corner AC 2');
  expect(errors).toEqual([]);
});

test('«Discard» shows the saved home again and stores nothing', async ({ page }) => {
  const { root, errors } = await open(page);
  const field = await openFicha(root);
  const { discard, changes } = bar(root);
  await field.fill('Reading corner AC');
  await expect(changes).toBeVisible();
  await discard.click();
  await expect(dialog(root).locator('li')).toHaveText(['Sheet · Reading corner AC']);
  await dialog(root).getByRole('button', { name: 'Discard' }).click();
  await expect.poll(() => screen(page)).toBe('uso');
  await openFicha(root);
  await expect(changes).toBeHidden();
  expect((await server(page)).revision).toBe(1);
  expect(await saves(page)).toBe(0);
  expect(errors).toEqual([]);
});

test('alerts and settings are saved, and «Discard» shows the saved ones on the open screen', async ({ page }) => {
  const { root, errors } = await open(page);
  const { save, changes } = bar(root);
  const rule = world.home.alerts.rules[0];
  await openSection(page, root, 'Alerts');
  const row = root.locator('.alrow', { has: page.locator('.tbtn b', { hasText: rule.name }) }).first();
  await row.locator('.tog').click();
  await expect(changes.locator('b')).toHaveText('1');
  await row.locator('.tog').click();
  await expect(changes).toBeHidden();
  await row.locator('.tog').click();
  await openSection(page, root, 'Size');
  const whole = root.getByRole('slider', { name: 'Whole house' });
  await whole.fill('130');
  await expect(changes.locator('b')).toHaveText('2');
  await save.click();
  await expect.poll(async () => (await server(page)).revision).toBe(2);
  const { document } = await server(page);
  const on = !rule.on;
  expect(document.alerts).toEqual({
    ...world.home.alerts,
    rules: world.home.alerts.rules.map((r, i) => (i ? r : { ...r, on })),
  });
  expect(document.settings).toEqual({
    ...world.home.settings,
    size: { ...world.home.settings.size, whole: 130 },
  });

  await openSection(page, root, 'Size');
  await whole.fill('200');
  await expect(changes).toBeVisible();
  // it is discarded from the leaving question, and the section opens with the saved one
  await page.evaluate(() => window.hm.api().go('uso'));
  await dialog(root).getByRole('button', { name: 'Discard' }).click();
  await openSection(page, root, 'Size');
  await expect(whole).toHaveValue('130');
  expect((await server(page)).revision).toBe(2);
  expect(errors).toEqual([]);
});

test('the background in use and a space’s area are saved', async ({ page }) => {
  const { root, errors } = await open(page);
  const { plan, spaces } = world.home;
  const other = plan.backgrounds.find(b => b.id !== plan.active);
  await openSection(page, root, 'Plan and spaces');
  await root.locator('.set-b', { hasText: other.name }).click();
  const space = spaces.find(s => s.area);
  await root.locator('.harea', { hasText: space.name }).first().locator('select').selectOption('');
  await expect(bar(root).changes.locator('b')).toHaveText('2');
  await bar(root).save.click();
  await expect.poll(async () => (await server(page)).revision).toBe(2);
  const { document } = await server(page);
  expect(document.plan).toEqual({ ...plan, active: other.id });
  expect(document.spaces).toEqual(spaces.map(s => (s.id === space.id ? { ...s, area: '' } : s)));
  expect(errors).toEqual([]);
});

test('the Editor on a symbol with no control: its save does not say the server has it', async ({ page }) => {
  const { root, errors } = await open(page);
  await openFicha(root, world.home.symbols.find(s => s.type === 'light' && !s.controls.length).name);
  await page.evaluate(() => window.hm.api().go('disenador'));
  await page.keyboard.press('Control+s');
  await expect(root.locator('#ptoast')).toContainText('Not stored on the server yet');
  expect(await saves(page)).toBe(0);
  expect(errors).toEqual([]);
});

const openPanels = async (page, root) => {
  await page.evaluate(() => window.hm.api().tab('paneles'));
  await expect(root.locator('.pan19 .pf-head')).toContainText('Now');
};
const openBlock = root => root.locator('.pan19 .blk-b').first().click();
const title = root => root.locator('.pan19 .panel-body input.tx').first();
const nowTitles = async page => (await server(page)).document.panels.now.blocks.map(b => b.title);

test('«Save the panels» stores them, and a title typed back leaves nothing unsaved', async ({ page }) => {
  const { root, errors } = await open(page);
  const { save, changes } = bar(root);
  await openPanels(page, root);
  await openBlock(root);
  const was = await title(root).inputValue();
  await title(root).fill('Right now');
  await expect(changes.locator('b')).toHaveText('1');
  await title(root).fill(was);
  await expect(changes).toBeHidden();
  await title(root).fill('Right now');
  // pressed at once after the edit
  await save.click();
  await expect.poll(async () => (await server(page)).revision).toBe(2);
  const want = structuredClone(world.home);
  want.panels.now.blocks[0].title = 'Right now';
  const { document } = await server(page);
  expect(document.panels).toEqual(want.panels);
  expect(document.symbols).toEqual(want.symbols);
  expect(errors).toEqual([]);
});

test('the panels of another version of the home are shown, and the old ones never go over them', async ({ page }) => {
  const { root, errors } = await open(page);
  const { save, discard, changes } = bar(root);
  await openPanels(page, root);
  await openBlock(root);
  await title(root).fill('Never saved');
  await expect(changes).toBeVisible();
  await discard.click();
  await dialog(root).getByRole('button', { name: 'Discard' }).click();
  await page.evaluate(() =>
    window.hm.server.edit(d => {
      d.panels.now.blocks[0].title = 'From the kitchen tablet';
    }),
  );
  await expect.poll(() => page.evaluate(() => window.hm.devices[0].joined.session().saved().revision)).toBe(2);
  await openPanels(page, root);
  await openBlock(root);
  await expect(title(root)).toHaveValue('From the kitchen tablet');
  await expect(changes).toBeHidden();
  await root.locator('.pan19 .panel-body').getByRole('radio', { name: 'Half' }).first().click();
  await expect(changes).toBeVisible();
  await save.click();
  await expect.poll(async () => (await server(page)).revision).toBe(3);
  expect((await nowTitles(page))[0]).toBe('From the kitchen tablet');
  expect(errors).toEqual([]);
});

test('a symbol given its own panel has it on the server, and undone by hand it is no change', async ({ page }) => {
  const { root, errors } = await open(page);
  const { save, changes } = bar(root);
  const fan = world.home.symbols.find(s => s.id === 'ceiling-fan');
  await openPanels(page, root);
  await root.locator('.pan19 .ppick .ep-cur').click();
  await root.locator('.pan19 .pptile', { hasText: 'Fan' }).click();
  const own = root
    .locator('.pan19 .use22', { hasText: fan.name })
    .getByRole('button', { name: 'Give it its own panel' });
  await own.click();
  await expect(changes).toBeVisible();
  await root.getByRole('button', { name: 'Use on another symbol' }).click();
  await root.getByRole('option', { name: fan.name }).click();
  await expect(changes).toBeHidden();
  await own.click();
  await save.click();
  await expect.poll(async () => (await server(page)).revision).toBe(2);
  const { panel } = await symbolAt(page, fan.id);
  expect((await server(page)).document.panels.own.find(p => p.id === panel)?.type).toBe('fan');
  expect(errors).toEqual([]);
});

const answer = (root, name) => dialog(root).getByRole('button', { name }).click();
const says = (root, line) => expect(dialog(root).locator('b')).toHaveText(line);
/** An edit here, saved while another device's save (or whatever `before` does on the server) came first. */
async function failedSave(page, before, options) {
  const { root, errors } = await open(page, options);
  const field = await openFicha(root);
  await field.fill('Reading corner AC');
  await expect(bar(root).save).toHaveClass(/dirty/);
  await before();
  await bar(root).save.click();
  await expect(dialog(root)).toBeVisible();
  // one short line, and the change is still here, unsaved
  await expect(dialog(root).locator('p, li')).toHaveCount(0);
  await expect(field).toHaveValue('Reading corner AC');
  await expect(bar(root).save).toHaveClass(/dirty/);
  await expect(bar(root).save).toBeEnabled();
  return { root, errors, field };
}
const editElsewhere = page =>
  page.evaluate(id => window.hm.server.edit(d => (d.symbols.find(s => s.id === id).name = 'From the tablet')), AC.id);

test('two devices: closing the question loses nothing; «Save anyway» stores this one', async ({ page }) => {
  const { root, errors, field } = await failedSave(page, () => editElsewhere(page));
  await says(root, 'Another device saved first');
  await page.keyboard.press('Escape');
  await expect(dialog(root)).toHaveCount(0);
  await expect(field).toHaveValue('Reading corner AC');
  expect((await symbolAt(page, AC.id)).name).toBe('From the tablet');
  await bar(root).save.click();
  await answer(root, 'Save anyway');
  await expect.poll(() => screen(page)).toBe('uso');
  expect((await symbolAt(page, AC.id)).name).toBe('Reading corner AC');
  expect((await server(page)).revision).toBe(3);
  expect(errors).toEqual([]);
});

test('two devices: «See the new one» shows the other home and stores nothing', async ({ page }) => {
  const { root, errors, field } = await failedSave(page, () => editElsewhere(page));
  await answer(root, 'See the new one');
  await expect(field).toHaveValue('From the tablet');
  await expect(bar(root).changes).toBeHidden();
  await expect(bar(root).save).not.toHaveClass(/dirty/);
  expect((await server(page)).revision).toBe(2);
  expect(errors).toEqual([]);
});

test('a home deleted elsewhere is created again only when it is asked', async ({ page }) => {
  const { root, errors } = await failedSave(page, () => page.evaluate(() => window.hm.server.remove()));
  await says(root, 'Another device deleted this home');
  await answer(root, 'Keep editing');
  expect(await server(page)).toBeUndefined();
  // «Discard» leaves, without asking the same again
  await bar(root).discard.click();
  await answer(root, 'Discard');
  await expect.poll(() => screen(page)).toBe('uso');
  await expect(dialog(root)).toHaveCount(0);
  await page.evaluate(() => window.hm.api().go('ficha'));
  await bar(root).save.click();
  await answer(root, 'Save anyway');
  await expect.poll(async () => (await symbolAt(page, AC.id).catch(() => null))?.name).toBe('Reading corner AC');
  expect(errors).toEqual([]);
});

test('a page of another release asks to be loaded again', async ({ page }) => {
  const { root, errors } = await failedSave(page, () => {}, { appVersion: '1.2.2' });
  await says(root, 'Reload the page');
  await answer(root, 'Keep editing');
  expect((await server(page)).revision).toBe(1);
  expect(errors).toEqual([]);
});

for (const [code, line] of [
  ['storage_quota', 'There is no room left to save'],
  ['unauthorized', 'Only an administrator can save'],
  ['storage_error', 'Home Assistant did not save it'],
])
  test(`a refusal says why, and the next save goes through: ${code}`, async ({ page }) => {
    const refuse = () => page.evaluate(c => void window.hm.server.next.push(c), code);
    const { root, errors } = await failedSave(page, refuse);
    await says(root, line);
    await answer(root, 'Keep editing');
    expect((await server(page)).revision).toBe(1);
    await bar(root).save.click();
    await expect.poll(async () => (await symbolAt(page, AC.id)).name).toBe('Reading corner AC');
    expect(errors).toEqual([]);
  });

test('a document with a problem is not sent, and the line says where to look', async ({ page }) => {
  const { root, errors } = await open(page);
  const field = await openFicha(root);
  await field.fill('');
  await bar(root).save.click();
  await says(root, 'Needs a look: Sheet');
  await answer(root, 'Keep editing');
  expect(await saves(page)).toBe(0);
  await field.fill('Reading corner AC');
  await bar(root).save.click();
  await expect.poll(async () => (await symbolAt(page, AC.id)).name).toBe('Reading corner AC');
  expect(errors).toEqual([]);
});

for (const fate of ['cut', 'lost'])
  test(`with no connection the changes stay, and the next save stores them once: ${fate}`, async ({ page }) => {
    const lose = () => page.evaluate(f => void window.hm.server.next.push(f), fate);
    const { root, errors } = await failedSave(page, lose);
    await says(root, 'No connection');
    await answer(root, 'Keep editing');
    await page.evaluate(() => window.hm.devices[0].connection.restore());
    await bar(root).save.click();
    await expect.poll(() => screen(page)).toBe('uso');
    expect((await symbolAt(page, AC.id)).name).toBe('Reading corner AC');
    expect((await server(page)).revision).toBe(2);
    expect(errors).toEqual([]);
  });

/** A visit that leaves changes without saving them; the draft is written one second after the last one. */
async function leaveUnsaved(page) {
  const { root, errors } = await open(page, { drafts: true });
  await expect(dialog(root)).toHaveCount(0);
  await (await openFicha(root)).fill('Reading corner AC');
  const kept = () =>
    page.evaluate(async id => {
      const { browserDrafts } = await import('/.work/hm-ui/test-entry.js');
      return (await browserDrafts('u1').read(id))?.document.symbols.map(s => s.name) ?? [];
    }, world.home.id);
  await expect.poll(kept).toContain('Reading corner AC');
  expect((await server(page)).revision).toBe(1);
  expect(errors).toEqual([]);
  return kept;
}

test('what was left unsaved is offered on opening, and saved once it is recovered', async ({ page }) => {
  await leaveUnsaved(page);
  const { root, errors } = await open(page, { drafts: true });
  await says(root, 'There are unsaved changes');
  await expect(dialog(root).locator('li')).toHaveText(['Sheet · Reading corner AC']);
  await answer(root, 'Recover');
  await expect(root.getByRole('textbox', { name: 'Device name' })).toHaveValue('Reading corner AC');
  await expect(bar(root).changes.locator('b')).toHaveText('1');
  expect((await symbolAt(page, AC.id)).name).toBe(AC.name);
  await bar(root).save.click();
  await expect.poll(async () => (await symbolAt(page, AC.id)).name).toBe('Reading corner AC');
  expect(errors).toEqual([]);
});

test('closing the offer keeps the draft; «Discard» removes it', async ({ page }) => {
  const kept = await leaveUnsaved(page);
  let { root } = await open(page, { drafts: true });
  await says(root, 'There are unsaved changes');
  await page.keyboard.press('Escape');
  await expect(dialog(root)).toHaveCount(0);
  expect(await kept()).toContain('Reading corner AC');
  ({ root } = await open(page, { drafts: true }));
  await answer(root, 'Discard');
  await expect.poll(kept).toEqual([]);
  await openFicha(root);
  await expect(bar(root).changes).toBeHidden();
  ({ root } = await open(page, { drafts: true }));
  await openFicha(root);
  await expect(dialog(root)).toHaveCount(0);
});

test('a draft older than another device’s save asks before it goes over it', async ({ page }) => {
  await leaveUnsaved(page);
  const errors = await openPage(page);
  await page.evaluate(
    async ([o, id]) => {
      const { StandInServer } = await import('/tests/browser/fixtures/hm-ui-server.js');
      window.hm.server = new StandInServer(o.world, '1.2.3');
      window.hm.server.edit(d => (d.symbols.find(s => s.id === id).name = 'From the tablet'));
      await window.hm.openSaved(o);
    },
    [{ world, drafts: true }, AC.id],
  );
  const root = page.locator('homemanager-test').first();
  await answer(root, 'Recover');
  await bar(root).save.click();
  await says(root, 'Another device saved first');
  expect((await symbolAt(page, AC.id)).name).toBe('From the tablet');
  await answer(root, 'See the new one');
  await expect(root.getByRole('textbox', { name: 'Device name' })).toHaveValue('From the tablet');
  expect((await server(page)).revision).toBe(2);
  expect(errors).toEqual([]);
});
