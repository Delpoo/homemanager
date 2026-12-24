import { expect } from '@playwright/test';
import { test } from '../browser/local-test.mjs';
import { demoWorld } from './demo-world.mjs';

// The Ficha on the demo home (PLAN §6 «Etapa 2», line F). Each symbol opens its own Ficha by id, so two symbols
// of one type never share one; a symbol shows every control it uses; the space menu lists the spaces drawn on the
// plan (and the symbol's own, when it is one that is not); the position shows two decimals of where the symbol
// is, without the field jumping while one types; the device lists come from the home (each device's place, its
// readings).
async function openUso(page, world) {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(o => window.hm.open(o), { world });
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  await page.evaluate(() => window.hm.api().tab('uso'));
  return errors;
}

// From Uso, as a person does: the symbol on the plan, then «Edit symbol»
async function openFicha(page, name) {
  const root = page.locator('homemanager-test');
  await root.locator(`.u2 .usym-body[aria-label="${name}"]`).click();
  await root.getByRole('button', { name: 'Edit symbol' }).click();
  await expect(root.getByRole('textbox', { name: 'Device name' })).toHaveValue(name);
  return root;
}

// Back to Uso with no symbol picked, as a person does: the Ficha's Back, then «Back to Now»
async function backToUso(page) {
  const root = page.locator('homemanager-test');
  await root.locator('.f2:not(.cp2)').getByRole('button', { name: 'Back', exact: true }).first().click();
  await root.getByRole('button', { name: 'Back to Now' }).click();
  await expect.poll(() => page.evaluate(() => window.hm.api().navDepth())).toBe(0);
}

const fixed = n => String(Math.round(n * 100) / 100);

// A section of the Ficha's side (Devices, More options), opened when it is closed
async function section(root, name) {
  const head = root.locator('.f2:not(.cp2) .mhb', { hasText: name });
  if ((await head.getAttribute('aria-expanded')) !== 'true') await head.click();
  await expect(head).toHaveAttribute('aria-expanded', 'true');
}
const xyOf = root => root.locator('.f2:not(.cp2) input.tx.n[type="number"]');

// Two symbols of one type (the demo home's TVs). A phone reaches the second by moving Uso's plan, which Uso's own
// tests cover; the Ficha it opens is the same
const twoTvs = world => world.home.symbols.filter(s => ['lounge-tv', 'kitchen-tv'].includes(s.id));
const PHONE = 'the second symbol is reached by moving the plan';

// Opening the second one changes nothing: its Ficha starts with no unsaved change, so Back asks nothing
test('two symbols of one type each open their own Ficha', async ({ page }, info) => {
  test.skip(!!info.project.use.isMobile, PHONE);
  const world = demoWorld('en');
  const tvs = twoTvs(world);
  expect(tvs.map(s => s.type)).toEqual(['tv', 'tv']);
  const errors = await openUso(page, world);
  for (const s of tvs) {
    const root = await openFicha(page, s.name);
    await expect(root.getByRole('combobox', { name: 'Space' })).toHaveValue(s.space);
    await expect(root.locator('#tedit-chg')).toBeHidden();
    await section(root, 'More options');
    const xy = xyOf(root);
    await expect(xy.nth(0)).toHaveValue(fixed(s.position.x));
    await expect(xy.nth(1)).toHaveValue(fixed(s.position.y));
    await backToUso(page);
  }
  expect(errors).toEqual([]);
});

test("the space menu lists the spaces on the plan, and the symbol's own", async ({ page }, info) => {
  test.skip(!!info.project.use.isMobile, PHONE);
  const world = demoWorld('en');
  const onPlan = world.home.spaces.filter(sp => sp.zone && sp.zone.length);
  const off = world.home.spaces.find(sp => !(sp.zone && sp.zone.length));
  expect(off).toBeTruthy();
  const [a, b] = twoTvs(world);
  b.space = off.id;
  await openUso(page, world);
  let root = await openFicha(page, a.name);
  const menu = () => root.getByRole('combobox', { name: 'Space' });
  expect(await menu().locator('option').allTextContents()).toEqual([...onPlan.map(sp => sp.name), 'No space']);
  await backToUso(page);
  root = await openFicha(page, b.name);
  await expect(menu()).toHaveValue(off.id);
  expect(await menu().locator('option').allTextContents()).toEqual([
    ...world.home.spaces.filter(sp => onPlan.includes(sp) || sp === off).map(sp => sp.name),
    'No space',
  ]);
});

test('the position keeps what one types until it is set, then shows two decimals', async ({ page }) => {
  const world = demoWorld('en');
  const s = world.home.symbols.find(x => x.type === 'ac' && x.position);
  s.mobility = 'free';
  await openUso(page, world);
  const root = await openFicha(page, s.name);
  await section(root, 'More options');
  const x = xyOf(root).first();
  await x.fill('');
  await x.pressSequentially('0.315');
  await expect(x).toHaveValue('0.315');
  await x.press('Enter');
  await x.blur();
  await expect(x).toHaveValue('0.32');
});

test('a symbol with two controls lists both', async ({ page }) => {
  const world = demoWorld('en');
  const s = world.home.symbols.find(x => x.type === 'ac' && x.position && x.controls.length);
  const other = Object.keys(world.ha.controls).find(c => /^(ir|rf):/.test(c) && !s.controls.includes(c));
  s.controls = [...s.controls, other];
  const errors = await openUso(page, world);
  const root = await openFicha(page, s.name);
  await section(root, 'Devices');
  const names = await root.locator('.f2:not(.cp2) .li.dev19 b.ell').allTextContents();
  for (const c of s.controls) expect(names.join(' | ')).toContain(world.ha.controls[c].name || c.slice(3));
  expect(errors).toEqual([]);
});

// A light that comes only from Home Assistant has Uso's Control tab, as the mockup's lamp; the Ficha's «Open in
// Controls» opens this symbol's own learned control (it opened the home's first one for any other)
test("a Home Assistant light has a Control tab, and «Open in Controls» opens the symbol's own control", async ({
  page,
}, info) => {
  test.skip(!!info.project.use.isMobile, PHONE);
  const world = demoWorld();
  const errors = await openUso(page, world);
  const root = page.locator('homemanager-test');
  await root.locator('.u2 .usym-body[aria-label="Reading lamp"]').click();
  await expect(root.getByRole('tab', { name: 'Control' })).toBeVisible();
  await root.getByRole('button', { name: 'Back to Now' }).click();
  await openFicha(page, 'Office AC');
  await section(root, 'Devices');
  await root.locator('.f2:not(.cp2)').getByRole('button', { name: 'Open in Controls' }).click();
  await expect(root.locator('.cp2')).toContainText(world.ha.controls['ir:office-ac'].name || 'office-ac');
  expect(errors).toEqual([]);
});

// Dragging a piece of the plan selects none of the page's text (stage 2, round 2: the browser painted the symbol's
// name, its space, Edit, Use and the top bar blue while a piece moved, also in the mockup); a tap on it still opens
// its control's card, and a text field still takes typing. The empty home's Ficha has a control on its plan (the
// demo home's controls are learned remotes, read from stage 3)
test('dragging a piece selects no text, and a tap on it still opens its control', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'a mouse drag, once');
  const errors = await openUso(page, undefined);
  await page.evaluate(() => window.hm.api().go('ficha'));
  const root = page.locator('homemanager-test');
  const piece = root.locator('.f2:not(.cp2) .stage .pctl.edit').first();
  await expect(piece).toBeVisible();
  // the tap first: the drag takes the piece off the plan
  await piece.click();
  await expect(root.locator('.f2:not(.cp2) .item.flash.open')).toHaveCount(1);
  await piece.scrollIntoViewIfNeeded();
  const b = await piece.boundingBox();
  const [x, y] = [b.x + b.width / 2, b.y + b.height / 2];
  const selected = () =>
    page.evaluate(() => {
      const r = window.hm.root();
      return String((r.getSelection && r.getSelection()) || '') + String(document.getSelection() || '');
    });
  await page.mouse.move(x, y);
  await page.mouse.down();
  for (let k = 1; k <= 10; k++) await page.mouse.move(x - 40 * k, y + 12 * k);
  await page.mouse.up();
  expect(await selected()).toBe('');
  const name = root.getByRole('textbox', { name: 'Device name' });
  await name.fill('Hall AC');
  await expect(name).toHaveValue('Hall AC');
  expect(errors).toEqual([]);
});

// The gesture walk «a piece in the Ficha, dropped outside the panel» presses the preview board where no piece takes
// the pointer, and leaves past the panel's left edge: the browser selected the board's spaces, the panel and the top
// bar (also in the mockup). The board starts no selection
test('a drag that starts on the preview board selects no text', async ({ page }, info) => {
  test.skip(info.project.name !== 'desktop', 'a mouse drag, once');
  const errors = await openUso(page, undefined);
  await page.evaluate(() => window.hm.api().go('ficha'));
  const board = page.locator('homemanager-test .f2:not(.cp2) .ps-board');
  await expect(board).toBeVisible();
  await board.scrollIntoViewIfNeeded();
  const at = await page.evaluate(() => {
    const r = window.hm.root();
    const q = r.querySelector('.f2:not(.cp2) .ps-board').getBoundingClientRect();
    for (let y = q.top + 40; y < q.bottom - 10; y += 8)
      for (let x = q.left + 10; x < q.right - 10; x += 8) {
        const e = r.elementFromPoint(x, y);
        if (e && (e.classList.contains('ps-zoom') || e.classList.contains('ps-board'))) return { x, y };
      }
    return null;
  });
  expect(at, 'a spot of the board with nothing on it').not.toBeNull();
  await page.mouse.move(at.x, at.y);
  await page.mouse.down();
  for (let k = 1; k <= 12; k++) await page.mouse.move(at.x - ((at.x - 1) * k) / 12, at.y + 3 * k);
  await page.mouse.up();
  const selected = await page.evaluate(() => {
    const r = window.hm.root();
    return String((r.getSelection && r.getSelection()) || '') + String(document.getSelection() || '');
  });
  expect(selected).toBe('');
  expect(errors).toEqual([]);
});

// The same press on the other empty surfaces: a spot of each screen's plan (the Editor's board) where nothing takes
// the pointer and no text is drawn, dragged out past the left edge, selects nothing either
for (const screen of ['uso', 'ficha', 'controles', 'disenador', 'paneles', 'ajustes'])
  test(`a drag from an empty spot of ${screen}'s plan selects no text`, async ({ page }, info) => {
    test.skip(info.project.name !== 'desktop', 'a mouse drag, once');
    const errors = await openUso(page, demoWorld('en'));
    await page.evaluate(s => window.hm.api().tab(s), screen);
    await page.waitForTimeout(400);
    const at = await page.evaluate(() => {
      const r = window.hm.root();
      const bg = [...r.querySelectorAll('#root [data-hm-plan-bg]')].find(i => i.checkVisibility());
      const stage =
        (bg && (bg.closest('.stage') || bg.parentElement)) ||
        [...r.querySelectorAll('.stage')].find(e => e.offsetParent !== null && e.getBoundingClientRect().width > 100);
      if (!stage) return null;
      const q = stage.getBoundingClientRect();
      const busy =
        'button, a, input, textarea, select, [role="button"], [role="slider"], [role="switch"], [role="tab"], .pctl, .usym, .cel, .sym-tag, .sym-led, .sym-badge, .stage-hint';
      for (let y = q.top + 20; y < q.bottom - 20; y += 10)
        for (let x = q.left + 20; x < q.right - 20; x += 10) {
          const e = r.elementFromPoint(x, y);
          if (!e || !stage.contains(e) || e.closest(busy)) continue;
          if ([...e.childNodes].some(n => n.nodeType === 3 && n.textContent.trim())) continue;
          return {
            x,
            y,
            in: String(stage.className).trim().replace(/\s+/g, '.'),
            what:
              e.tagName.toLowerCase() +
              '.' +
              String(e.className.baseVal ?? e.className)
                .trim()
                .replace(/\s+/g, '.'),
          };
        }
      return null;
    });
    expect(at, `an empty spot of ${screen}'s plan`).not.toBeNull();
    await page.mouse.move(at.x, at.y);
    await page.mouse.down();
    for (let k = 1; k <= 12; k++) await page.mouse.move(at.x - ((at.x - 1) * k) / 12, at.y + 3 * k);
    await page.mouse.up();
    const selected = await page.evaluate(() => {
      const r = window.hm.root();
      return String((r.getSelection && r.getSelection()) || '') + String(document.getSelection() || '');
    });
    expect(selected, `pressed on ${at.what} at ${Math.round(at.x)},${Math.round(at.y)}, in ${at.in}`).toBe('');
    expect(errors).toEqual([]);
  });
