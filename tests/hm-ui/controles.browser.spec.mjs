import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// Controles on the demo home (PLAN §6 «Etapa 2», line K). Its list and its plan are the home's learned controls
// (`ir:`, `rf:`; HomeManager's own `hm:` ones stay in their Ficha), each with its learned buttons, and the symbols
// that use them. A new control gets from the symbol it is made for: a new fan remote's «Light» and «Brightness»
// drive the fan's own light entity when the symbol has one (v24's ceiling fan did it with a fixed entity), so they
// work before anything is learned; a fan without a light gets them waiting for a learned button, dimmed like the
// fan's own keys.
async function openControles(page, world) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.open(o), { world });
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  await page.evaluate(() => window.hm.api().tab('controles'));
  return errors;
}

// the create wizard with nothing learned: Fan, its starting design, no learning, no extra buttons, created
async function createFanRemote(page) {
  const root = page.locator('homemanager-test');
  await root.getByRole('button', { name: 'Create a new remote' }).click();
  await root.getByRole('button', { name: 'Fan', exact: true }).click();
  for (let i = 0; i < 3; i++) await root.locator('.wzfoot .btn.pri').click();
  await root.getByRole('button', { name: 'No, go on' }).click();
  await root.getByRole('button', { name: 'Create the remote' }).click();
  await expect(root.locator('.cel[title="Light"] .ctl')).toHaveCount(1);
  return page.evaluate(() =>
    Object.fromEntries(
      [...window.hm.root().querySelectorAll('.cel[title]')]
        .filter(c => c.offsetParent)
        .map(c => [c.title, c.querySelector('.ctl').classList.contains('inactive')]),
    ),
  );
}

test("the list and the plan are the home's learned controls", async ({ page }) => {
  const world = demoWorld();
  world.ha.controls['hm:own'] = { name: 'Own', buttons: [], pieces: [] };
  const learned = Object.entries(world.ha.controls).filter(([id]) => /^(ir|rf):/.test(id));
  const errors = await openControles(page, world);
  const list = await page.evaluate(() =>
    [...window.hm.root().querySelectorAll('#mod-c-learned .rli')].map(b => [
      b.querySelector('b').textContent,
      b.querySelector('.sub').textContent,
    ]),
  );
  expect(list).toEqual(
    learned.map(([id, c]) => [c.name || id.slice(3), `${c.buttons.filter(b => b.hasSignal).length} buttons`]),
  );
  const users = world.home.symbols.filter(s => s.position && s.controls.some(c => /^(ir|rf):/.test(c)));
  const plan = page.locator('homemanager-test .cp2 .stage .btnsym');
  await expect(plan).toHaveCount(users.length);
  const first = users[0].controls.find(c => /^(ir|rf):/.test(c));
  expect(await plan.first().getAttribute('title')).toBe(world.ha.controls[first].name || first.slice(3));
  await plan.first().click();
  await expect(plan.first()).toHaveClass(/picked/);
  expect(errors).toEqual([]);
});

test("a new fan remote's light keys drive the fan's own light", async ({ page }) => {
  const world = demoWorld();
  const fan = world.home.symbols.find(s => s.type === 'fan');
  expect(fan.entities.some(e => e.startsWith('light.'))).toBe(true);
  const errors = await openControles(page, world);
  const dimmed = await createFanRemote(page);
  expect(dimmed.Light).toBe(false);
  expect(dimmed.Brightness).toBe(false);
  expect(dimmed.Power, 'the fan itself waits for its learned buttons').toBe(true);
  expect(errors).toEqual([]);
});

test('a new remote for a fan with no light waits for the light keys to be learned', async ({ page }) => {
  const world = demoWorld();
  const fan = world.home.symbols.find(s => s.type === 'fan');
  fan.entities = fan.entities.filter(e => !e.startsWith('light.'));
  const errors = await openControles(page, world);
  const dimmed = await createFanRemote(page);
  expect(dimmed.Light).toBe(true);
  expect(dimmed.Brightness).toBe(true);
  expect(errors).toEqual([]);
});

// A purifier and a type outside the six drawn ones (the demo home's boiler, «custom»), each with a learned control of
// its own: Controles draws both on its plan, each opens its remote, and its Edit reaches the Editor. Stage 2's first
// audit found the screen fell over: such a control's kind was the symbol's type, which no drawing knows.
test('a learned control of a type outside the six drawn ones opens like any other', async ({ page }, info) => {
  test.skip(!!info.project.use.isMobile, "the plan's buttons, on a wide screen");
  const world = demoWorld();
  const ir = structuredClone(world.ha.controls['ir:den-ac']);
  ir.name = 'Purifier remote';
  if (ir.design) delete ir.design.tmpl;
  world.ha.controls['ir:purifier-remote'] = ir;
  const rf = structuredClone(world.ha.controls['rf:desk-light']);
  rf.name = 'Boiler remote';
  world.ha.controls['rf:boiler-remote'] = rf;
  world.home.symbols.find(s => s.id === 'den-purifier').controls = ['ir:purifier-remote'];
  world.home.symbols.find(s => s.id === 'boiler').controls = ['rf:boiler-remote'];
  const root = page.locator('homemanager-test');
  for (const name of ['Purifier remote', 'Boiler remote']) {
    const errors = await openControles(page, world);
    // drawn on the plan (the purifier's sits under another one's there), opened from the list
    await expect(root.locator(`.cp2 .stage .btnsym[title="${name}"]`)).toHaveCount(1);
    await root.locator('.cp2 .panel .li.rli', { hasText: name }).click();
    await expect(root.locator('.cp2 .panel').first()).toContainText(name);
    await root.locator('.cp2 .panel').getByRole('button', { name: /^Edit/ }).first().click();
    await expect.poll(() => page.evaluate(() => window.hm.api().screen())).toBe('disenador');
    expect(errors).toEqual([]);
  }
});

// `ir:twin` and `rf:twin` are two controls: Controles lists both, each opens its own buttons, and each symbol opens
// its own from the plan. Until stage 3 the list was kept by the id without its prefix, so one of them was missing.
test('an infrared and a radio control with the same id after the prefix are two controls', async ({ page }, info) => {
  test.skip(!!info.project.use.isMobile, "the plan's buttons, on a wide screen");
  const world = demoWorld();
  const button = (id, label) => ({ id, fn: '', label, part: '', partKind: '', partEntity: '', hasSignal: true });
  world.ha.controls['ir:twin'] = { name: 'Infrared twin', buttons: [button('a', 'Only infrared')], pieces: [] };
  world.ha.controls['rf:twin'] = { name: 'Radio twin', buttons: [button('a', 'Only radio')], pieces: [] };
  world.home.symbols.find(s => s.id === 'den-purifier').controls = ['ir:twin'];
  world.home.symbols.find(s => s.id === 'boiler').controls = ['rf:twin'];
  const root = page.locator('homemanager-test');
  for (const [name, mine, other] of [
    ['Infrared twin', 'Only infrared', 'Only radio'],
    ['Radio twin', 'Only radio', 'Only infrared'],
  ]) {
    const errors = await openControles(page, world);
    await expect(root.locator(`.cp2 .stage .btnsym[title="${name}"]`)).toHaveCount(1);
    await expect(root.locator('.cp2 .panel .li.rli', { hasText: name })).toHaveCount(1);
    await root.locator('.cp2 .panel .li.rli', { hasText: name }).click();
    const panel = root.locator('.cp2 .panel').first();
    await expect(panel).toContainText(name);
    await expect(panel).toContainText(mine);
    await expect(panel).not.toContainText(other);
    expect(errors).toEqual([]);
  }
});
