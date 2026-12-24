import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { createModel } from '../../.work/hm-ui/model/model.js';
import { validateHome, withDefaults } from '../../.work/hm-ui/model/schema.js';
import { demoWorld } from './demo-world.mjs';

// Every door to the Ficha opens the symbol it was asked for (stage 3). A symbol whose type is not one of the six the
// product draws (a door, a custom one) opened the home's first air conditioner, so its changes would have been saved
// over it. The same happened from Controles with a control of such a symbol, of no symbol, copied or just created.
// What the Ficha holds is saved here in Node, with the model's own setFicha, over the same demo home.
const SIX = ['ac', 'tv', 'light', 'fan', 'robot', 'cover'];

async function open(page, world, screen = 'uso') {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.open(o), { world });
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  await page.evaluate(s => window.hm.api().tab(s), screen);
  return errors;
}

// The symbol on Uso's plan (a phone reaches it by moving the plan, which Uso's own tests cover), then the pencil
async function pencil(page, name) {
  const root = page.locator('homemanager-test');
  const sym = root.locator(`.u2 .usym-body[aria-label="${name}"]`);
  await sym.dispatchEvent('pointerdown');
  await sym.dispatchEvent('pointerup');
  await root.getByRole('button', { name: 'Edit symbol' }).click();
  await expect.poll(() => page.evaluate(() => window.hm.api().screen())).toBe('ficha');
  return root;
}

const ficha = root => root.locator('.f2:not(.cp2)');
const nameOf = root => root.getByRole('textbox', { name: 'Device name' });

async function section(root, name) {
  const head = ficha(root).locator('.mhb', { hasText: name });
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
  await expect(head).toHaveAttribute('aria-expanded', 'true');
}

// What the Ficha holds: the `s` its React component was drawn with
const held = page =>
  page.evaluate(() => {
    const el = window.hm.root().querySelector('#root');
    const top = el[Object.keys(el).find(k => k.startsWith('__reactContainer$'))].stateNode.current;
    const find = f => {
      for (; f; f = f.sibling) {
        if (f.memoizedProps?.s && f.memoizedProps.setKind) return f.memoizedProps.s;
        const s = find(f.child);
        if (s) return s;
      }
      return null;
    };
    return JSON.parse(JSON.stringify(find(top)));
  });

// The home once that is saved, and the symbols that are not as they were
function saved(world, s) {
  const model = createModel(structuredClone(world));
  const before = structuredClone(model.home());
  model.setFicha(s.id, s);
  const home = model.home();
  const changed = home.symbols.filter((x, i) => JSON.stringify(x) !== JSON.stringify(before.symbols[i])).map(x => x.id);
  return { home, before, changed };
}

for (const id of ['back-door', 'boiler', 'den-purifier', 'fridge', 'main-meter', 'basil'])
  test(`the pencil opens the Ficha of its own symbol: ${id}`, async ({ page }) => {
    const world = demoWorld();
    const sym = world.home.symbols.find(s => s.id === id);
    expect(SIX).not.toContain(sym.type);
    const errors = await open(page, world);
    const root = await pencil(page, sym.name);
    await expect(nameOf(root)).toHaveValue(sym.name);
    await expect(root.getByRole('combobox', { name: 'Space' })).toHaveValue(sym.space);
    await section(root, 'More options');
    await expect(ficha(root).locator('#mod-more input[readonly]')).toHaveValue(
      sym.entities[0] ? sym.entities[0].split('.')[1] : '',
    );
    await nameOf(root).fill('Renamed here');
    await expect(nameOf(root)).toHaveValue('Renamed here');
    const s = await held(page);
    expect(s.id).toBe(id);
    const { home, before, changed } = saved(world, s);
    expect(changed).toEqual([id]);
    expect(home.symbols.find(x => x.id === id).name).toBe('Renamed here');
    expect(home.alerts).toEqual(before.alerts);
    expect(validateHome(withDefaults(home))).toEqual([]);
    // back in Uso only the Ficha's own symbol was on show
    await ficha(root).getByRole('button', { name: 'Back', exact: true }).first().click();
    for (const x of world.home.symbols.filter(x => x.type === 'ac'))
      await expect(root.locator(`.u2 .usym-body[aria-label="${x.name}"]`)).toHaveCount(1);
    expect(errors).toEqual([]);
  });

// Its sheet shows its own readings (it listed the air conditioner's), so what is added there names one of them
test("an alert and a data item added in a door's Ficha read the door", async ({ page }) => {
  const world = demoWorld();
  const errors = await open(page, world);
  const root = await pencil(page, 'Back door');
  await section(root, 'Alerts');
  await root.getByRole('button', { name: 'New alert for this symbol' }).click();
  await section(root, 'Accessories');
  await ficha(root).locator('.ptabs19').getByRole('tab', { name: 'Data' }).click();
  await root.getByRole('button', { name: 'Add an item' }).click();
  await ficha(root).locator('.addgrid .addt', { hasText: 'LED' }).click();
  const { home, changed } = saved(world, await held(page));
  expect(changed).toEqual(['back-door']);
  const rules = home.alerts.rules.filter(r => r.symbol === 'back-door');
  expect(rules.map(r => [r.source, r.op, r.value])).toEqual([
    [{ reading: 'state' }, '=', 'on'],
    [{ reading: 'state' }, '=', 'on'],
  ]);
  expect(home.symbols.find(s => s.id === 'back-door').data.map(d => d.source)).toEqual([{ reading: 'state' }]);
  expect(validateHome(withDefaults(home))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a symbol with no readings offers no alert, and says why on hover', async ({ page }) => {
  const errors = await open(page, demoWorld());
  const root = await pencil(page, 'Fridge');
  await section(root, 'Alerts');
  await expect(root.locator('#mod-rules button[title="This symbol has no readings"]')).toBeDisabled();
  expect(errors).toEqual([]);
});

test('every section of every symbol outside the six types opens', async ({ page }, info) => {
  test.skip(info.project.name === 'mobile', 'the same drawing');
  const world = demoWorld();
  const errors = await open(page, world);
  for (const sym of world.home.symbols.filter(s => !SIX.includes(s.type))) {
    const root = await pencil(page, sym.name);
    await expect(nameOf(root)).toHaveValue(sym.name);
    for (const m of ['Look', 'Devices', 'Alerts', 'Gestures', 'More options', 'Accessories']) await section(root, m);
    for (const tab of ['Data', 'Animation', 'Buttons'])
      await ficha(root).locator('.ptabs19').getByRole('tab', { name: tab }).click();
    await ficha(root).locator('.ptabs19').getByRole('tab', { name: 'Data' }).click();
    for (const item of await ficha(root).locator('.item .item-hb[aria-expanded="false"]').all()) await item.click();
    await section(root, 'Devices');
    const reads = root.getByRole('button', { name: 'Readings it uses' });
    const own = sym.readings.length + new Set(sym.data.filter(d => d.source.entity).map(d => d.source.entity)).size;
    if (own) {
      await reads.first().click();
      await expect(ficha(root).locator('.dev19 .checkrow')).toHaveCount(own);
      await reads.first().click();
    }
    await page.evaluate(() => window.hm.api().tab('uso'));
  }
  expect(errors).toEqual([]);
});

// —— From Controles: a learned control's Edit, its copy, a new one ————————————————————————————————————————————————

async function editRemote(page, name) {
  const root = page.locator('homemanager-test');
  await root.locator('.cp2 .panel .li.rli', { hasText: name }).first().click();
  await root.locator('.cp2 .panel').getByRole('button', { name: 'Edit', exact: true }).first().click();
  await expect.poll(() => page.evaluate(() => window.hm.api().screen())).toBe('disenador');
}
const goTo = (page, screen) => page.evaluate(s => window.hm.api().tab(s), screen);

test("after another symbol's control, the pencil still opens its own symbol, with nothing to undo", async ({
  page,
}) => {
  const world = demoWorld();
  const errors = await open(page, world);
  const root = await pencil(page, 'Lounge AC');
  await goTo(page, 'controles');
  await editRemote(page, world.ha.controls['ir:office-ac'].name || 'office-ac');
  await goTo(page, 'ficha');
  await expect(nameOf(root)).toHaveValue('Office AC');
  await page.waitForTimeout(400);
  await expect(ficha(root).getByRole('button', { name: 'Undo', exact: true }).first()).toBeDisabled();
  await goTo(page, 'uso');
  await pencil(page, 'Lounge AC');
  await expect(nameOf(root)).toHaveValue('Lounge AC');
  expect((await held(page)).id).toBe('lounge-ac');
  expect(errors).toEqual([]);
});

test('the control of a symbol outside the six types is edited on its own symbol', async ({ page }) => {
  const world = demoWorld();
  world.ha.controls['ir:purifier-remote'] = {
    ...structuredClone(world.ha.controls['rf:ceiling-fan']),
    name: 'Pure air',
  };
  delete world.ha.controls['ir:purifier-remote'].design;
  world.home.symbols.find(s => s.id === 'den-purifier').controls = ['ir:purifier-remote'];
  const errors = await open(page, world, 'controles');
  await editRemote(page, 'Pure air');
  await goTo(page, 'ficha');
  await expect(nameOf(page.locator('homemanager-test'))).toHaveValue('Den purifier');
  await nameOf(page.locator('homemanager-test')).fill('Renamed here');
  const s = await held(page);
  expect(s.id).toBe('den-purifier');
  const { home, changed } = saved(world, s);
  expect(changed).toEqual(['den-purifier']);
  const sym = home.symbols.find(x => x.id === 'den-purifier');
  expect([sym.controls, sym.pieces]).toEqual([['ir:purifier-remote'], []]);
  expect(validateHome(withDefaults(home))).toEqual([]);
  expect(errors).toEqual([]);
});

test('a control of no symbol, a copy and a new one are saved on no symbol', async ({ page }) => {
  const world = demoWorld();
  world.ha.controls['ir:spare'] = { ...structuredClone(world.ha.controls['ir:office-ac']), name: 'Spare remote' };
  const errors = await open(page, world, 'controles');
  const root = page.locator('homemanager-test');
  const none = async name => {
    await goTo(page, 'ficha');
    await expect(nameOf(root)).toHaveValue(name);
    const s = await held(page);
    expect(s.id).toBe('');
    expect(saved(world, s).changed).toEqual([]);
    await goTo(page, 'controles');
  };
  await editRemote(page, 'Spare remote');
  await none('Spare remote');

  const office = world.ha.controls['ir:office-ac'].name || 'office-ac';
  await root.locator('.cp2 .panel .li.rli', { hasText: office }).first().click();
  await root.locator('.cp2 .panel').getByRole('button', { name: 'Duplicate', exact: true }).click();
  await root.locator('.dlg19-back').getByRole('button', { name: 'Duplicate', exact: true }).click();
  await root.locator('.cp2 .panel').getByRole('button', { name: 'Edit', exact: true }).first().click();
  await none('Office AC (copy)');

  await root.getByRole('button', { name: 'Create a new remote' }).click();
  await root.getByRole('button', { name: 'AC', exact: true }).click();
  for (let i = 0; i < 3; i++) await root.locator('.wzfoot .btn.pri').click();
  await root.getByRole('button', { name: 'No, go on' }).click();
  await root.getByRole('button', { name: 'Create the remote' }).click();
  await expect.poll(() => page.evaluate(() => window.hm.api().screen())).toBe('disenador');
  await none('Remote of ac');
  await goTo(page, 'uso');
  await pencil(page, 'Lounge AC');
  await expect(nameOf(root)).toHaveValue('Lounge AC');
  expect(errors).toEqual([]);
});

test("the Ficha's «Create a remote» makes it for its own symbol", async ({ page }) => {
  const world = demoWorld();
  const errors = await open(page, world);
  const root = await pencil(page, 'Boiler');
  await section(root, 'Accessories');
  await ficha(root).locator('.ptabs19').getByRole('tab', { name: 'Buttons' }).click();
  await root.getByRole('button', { name: 'Put a new control on the plan' }).click();
  await root.getByRole('button', { name: 'Create a remote' }).click();
  await root.locator('.dlg19-back').getByRole('button', { name: 'Save', exact: true }).click();
  await root.getByRole('button', { name: 'Fan', exact: true }).click();
  for (let i = 0; i < 3; i++) await root.locator('.wzfoot .btn.pri').click();
  await root.getByRole('button', { name: 'No, go on' }).click();
  await root.getByRole('button', { name: 'Create the remote' }).click();
  await expect.poll(() => page.evaluate(() => window.hm.api().screen())).toBe('disenador');
  await goTo(page, 'ficha');
  await expect(nameOf(root)).toHaveValue('Boiler');
  const s = await held(page);
  expect(s.id).toBe('boiler');
  expect(JSON.stringify(s.controls)).not.toContain('light.ceiling_fan_light');
  const { home, changed } = saved(world, s);
  expect(changed).toEqual(['boiler']);
  expect(home.symbols.find(x => x.id === 'boiler').controls).toEqual([s.remote]);
  expect(errors).toEqual([]);
});
