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
