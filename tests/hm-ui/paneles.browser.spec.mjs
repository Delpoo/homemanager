import { expect } from '@playwright/test';
import { assemble } from '../../scripts/hm-ui-assemble.mjs';
import { test } from '../browser/local-test.mjs';
import { block } from '../fixtures/app-schema/make.mjs';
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
  // Nothing is sent from here, so it says so and changes nothing (paneles-orders.browser.spec.mjs has the rest)
  await power.click();
  await expect(root.locator('.pan19 .toast')).toHaveText('Nothing is sent yet');
  await expect(power).toHaveClass(/\bon\b/);

  // The second fan has its own state: given its own panel, the first leaves, and the panel shows the second, off as
  // Home Assistant says
  await mode(root, 'Edit');
  await root
    .locator('.pan19 .use22', { hasText: 'Ceiling fan' })
    .getByRole('button', { name: 'Give it its own panel' })
    .click();
  await expect(users(root)).toHaveText(['Tower fan']);
  await expect(head(root)).toHaveText('Tower fan');
  await mode(root, 'Use');
  await expect(power).not.toHaveClass(/\bon\b/);

  await mode(root, 'Edit');
  await root.getByRole('button', { name: 'Use on another symbol' }).click();
  await root.getByRole('option', { name: /Ceiling fan/ }).click();
  await expect(users(root)).toHaveText(['Tower fan', 'Ceiling fan']);

  await pickPanel(root, 'Now');
  await expect(onNow(root)).toContainText(['Lounge AC', 'Reading lamp', 'Ceiling fan', 'Den purifier']);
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

// —— The way back to the home document (docs/hm-ui-model.md, «Panels») ————————————————————————————————————

/** The interface as it is, plus a door to what the save layer will call: the home with the screen's panels. */
function withPanelsHome() {
  const text = assemble({ root: process.cwd() });
  const parts = text.split('return HM_API;');
  expect(parts).toHaveLength(2);
  return parts.join('return Object.assign(HM_API, { panelsHome: () => homeWithPanels22() });');
}

/** Paneles on `world` (none: a start with no home) with that door; `home()` is the document it would save. */
async function openWithHome(page, world, lang = 'en') {
  const errors = [];
  page.on('pageerror', e => errors.push(String(e.message || e)));
  page.on('console', m => m.type() === 'error' && errors.push(m.text()));
  const body = withPanelsHome();
  await page.route('**/panels-home.js', route => route.fulfill({ status: 200, contentType: 'text/javascript', body }));
  await page.goto('/tests/browser/fixtures/hm-ui.html');
  await page.waitForFunction(() => window.hm?.ready);
  await page.evaluate(
    async ([world, lang]) => {
      const { start } = await import('/panels-home.js');
      const el = document.createElement('homemanager-test');
      el.mountOptions = { ...el.mountOptions, start, ...(world && { world }) };
      document.getElementById('slot').append(el);
      el.hass = { language: lang, locale: { language: lang }, themes: { darkMode: false }, user: { id: 'u1' } };
      window.hm.panels.push(el);
    },
    [world, lang],
  );
  await page.waitForFunction(() => window.hm.root(0).querySelector('#root')?.children.length > 0);
  await page.evaluate(() => window.hm.api().tab('paneles'));
  const root = page.locator('homemanager-test');
  await expect(root.locator('.pan19 .pf-head')).toBeVisible();
  return { root, errors, home: () => page.evaluate(() => window.hm.api().panelsHome()) };
}

const listed = root => root.locator('.pan19 .blk-b');
const drawn = root => root.locator('.pan19 .pf-body .bwrap');
const done = root => root.locator('.pan19').getByRole('button', { name: 'Done' }).click();
const editor = root => root.locator('.pan19 .panel-body');
const row = (root, name) => editor(root).locator('.itemed').nth(name);
const segment = (root, group, name) =>
  editor(root).getByRole('radiogroup', { name: group }).getByRole('radio', { name }).click();
async function choose(root, label, option, nth = 0) {
  await editor(root).getByRole('button', { name: label, exact: true }).nth(nth).click();
  await editor(root).getByRole('option', { name: option }).first().click();
}

const source = (entity, attribute = '') => ({ entity, attribute });
/** Now with every type of block, and in each one what the screen does not draw. */
const RICH = [
  block('t-alerts', 'alerts', { scope: 'warn', space: 'den', max: 3 }),
  block('b-hero', 'hero', {
    title: 'Front window',
    source: source('cover.office_shutter', 'current_position'),
    read: source('climate.lounge_ac', 'current_temperature'),
    win: 'curtain',
    winSide: 'r',
  }),
  block('b-tiles', 'tiles', {
    items: [
      {
        name: 'Lounge',
        source: source('climate.lounge_ac', 'current_temperature'),
        sub: source('climate.lounge_ac', 'current_humidity'),
      },
      { name: '', source: source('sensor.den_purifier_pm25'), sub: null },
    ],
  }),
  block('b-chart', 'chart', { source: source('climate.lounge_ac', 'current_temperature'), period: '30d' }),
  block('t-energy', 'energy', { source: source('sensor.main_meter_power', 'last_period') }),
  block('b-ctl', 'controls', {
    symbol: 'lounge-ac',
    mode: 'keys',
    keys: ['power', 'turbo', 'cool'],
    names: { cool: 'Chill' },
  }),
  block('b-remote', 'controls', { control: 'ir:den-tv', mode: 'one', icon: 'tv' }),
  block('b-switches', 'switches', {
    items: [{ name: 'Swing', source: source('fan.ceiling_fan', 'oscillating'), icon: 'fan' }],
  }),
  block('t-on', 'on', { space: 'lounge', allOff: true }),
  block('t-shortcuts', 'shortcuts', {
    items: [
      { name: 'Evening', icon: 'moon', action: { do: 'scene', entity: 'scene.evening' } },
      {
        name: 'Read',
        icon: '',
        action: { do: 'service', entity: 'light.reading_lamp', service: 'turn_on', data: { brightness_pct: 20 } },
      },
    ],
  }),
  block('t-autos', 'autos', { switches: false }),
  block('t-timers', 'timers', {
    shortcuts: [
      { minutes: 40, action: { do: 'service', entity: 'light.reading_lamp', service: 'turn_off', data: {} } },
      { minutes: 20, action: { do: 'key', symbol: 'lounge-ac', key: 'off' } },
      { minutes: 90, action: { do: 'key', symbol: 'lounge-tv', key: 'off' } },
    ],
  }),
  block('b-readings', 'readings', { symbol: 'vacuum', open: true }),
  block('b-log', 'log', { symbol: 'vacuum' }),
];
const richWorld = () => {
  const world = demoWorld();
  world.home.panels.now.blocks = structuredClone(RICH);
  return world;
};

test('the panels go back to the document as they came, each block opened and closed', async ({ page }) => {
  const world = richWorld();
  const { root, errors, home } = await openWithHome(page, world);
  expect(await home()).toEqual(world.home);
  for (const name of ['Now', 'Light', 'Fan', 'Purifier', 'Plant']) {
    if (name !== 'Now') await pickPanel(root, name);
    const count = await listed(root).count();
    expect(count).toBeGreaterThan(1);
    for (let i = 0; i < count; i++) {
      await listed(root).nth(i).click();
      await done(root);
    }
  }
  expect(await home()).toEqual(world.home);
  expect(errors).toEqual([]);
});

test('each edit on the screen changes its own field of the document', async ({ page }) => {
  const world = richWorld();
  const { root, errors, home } = await openWithHome(page, world);
  const doc = structuredClone(world.home);
  const now = doc.panels.now;
  const by = id => now.blocks.find(b => b.id === id);
  const open = id =>
    listed(root)
      .nth(now.blocks.findIndex(b => b.id === id))
      .click();
  /** Edits one block and checks the whole document: `change` is all that may differ. */
  const edit = async (what, id, act, change) => {
    await test.step(what, async () => {
      await open(id);
      await act();
      change(by(id));
      expect(await home()).toEqual(doc);
      await done(root);
    });
  };
  const title = editor(root).getByRole('textbox').first();

  await edit(
    'an empty title',
    't-alerts',
    () => title.fill('Watch'),
    b => (b.title = 'Watch'),
  );
  await edit(
    'back to the default title',
    't-alerts',
    () => title.fill(''),
    b => (b.title = ''),
  );
  await edit(
    'the title of a block that had one',
    'b-hero',
    () => title.fill(''),
    b => (b.title = ''),
  );
  await edit(
    'width',
    'b-chart',
    () => segment(root, 'Width', 'Half'),
    b => (b.size = 'half'),
  );
  await edit(
    'the window’s land',
    'b-hero',
    () => segment(root, 'Outside', 'City'),
    b => (b.land = 'city'),
  );
  await edit(
    'period',
    'b-chart',
    () => segment(root, 'Period', '7 days'),
    b => (b.period = '7d'),
  );
  await edit(
    'a value’s name',
    'b-tiles',
    () => row(root, 1).getByRole('textbox').fill('Den air'),
    b => {
      b.items[1].name = 'Den air';
    },
  );
  await edit(
    'a value’s order',
    'b-tiles',
    () => row(root, 1).getByRole('button', { name: 'Up' }).click(),
    b => b.items.reverse(),
  );
  await edit(
    '«Humidity below» off and on',
    'b-tiles',
    async () => {
      const below = row(root, 1).getByRole('switch', { name: 'Humidity below' });
      await below.click();
      await expect(below).toHaveAttribute('aria-checked', 'false');
      await below.click();
    },
    () => {},
  );
  await edit(
    'how a control looks',
    'b-ctl',
    () => segment(root, 'How it looks', 'Full'),
    b => (b.mode = 'full'),
  );
  await edit(
    'back to buttons',
    'b-ctl',
    () => segment(root, 'How it looks', 'Buttons'),
    b => (b.mode = 'keys'),
  );
  await edit(
    'a button',
    'b-ctl',
    () => editor(root).locator('.ked-r').nth(2).getByRole('switch').click(),
    b => b.keys.push('heat'),
  );
  await edit(
    'the same control again',
    'b-ctl',
    () => choose(root, 'Which remote', /Lounge AC/),
    () => {},
  );
  await edit(
    'a button’s name',
    'b-ctl',
    () => editor(root).locator('.ked-r').first().getByRole('textbox').fill('Go'),
    b => (b.names.power = 'Go'),
  );
  await edit(
    'which control',
    'b-remote',
    () => choose(root, 'Which remote', /Ceiling fan/),
    b => {
      Object.assign(b, { symbol: 'ceiling-fan', control: '' });
    },
  );
  await edit(
    'a switch’s name',
    'b-switches',
    () => row(root, 0).getByRole('textbox').fill('Turn'),
    b => {
      b.items[0].name = 'Turn';
    },
  );
  await edit(
    'which alerts',
    't-alerts',
    () => segment(root, 'Which', 'Critical'),
    b => (b.scope = 'crit'),
  );
  await edit(
    'how many alerts',
    't-alerts',
    () => editor(root).getByRole('button', { name: 'More' }).click(),
    b => (b.max = 4),
  );
  await edit(
    '«Turn all off»',
    't-on',
    () =>
      editor(root)
        .getByRole('switch', { name: /Turn all off/ })
        .click(),
    b => (b.allOff = false),
  );
  await edit(
    'a shortcut’s name',
    't-shortcuts',
    () => row(root, 1).getByRole('textbox').fill('Book'),
    b => {
      b.items[1].name = 'Book';
    },
  );
  await edit(
    'a shortcut’s action',
    't-shortcuts',
    async () => {
      await row(root, 0).locator('.ep-cur').click();
      await row(root, 0).locator('.ep-row', { hasText: 'Open Den TV' }).click();
    },
    b => (b.items[0].action = { do: 'open', symbol: 'den-tv' }),
  );
  await edit(
    'a timer’s minutes',
    't-timers',
    () => editor(root).locator('.tq-ed').first().getByRole('textbox').fill('25'),
    b => (b.shortcuts[1].minutes = 25),
  );
  await edit(
    'what a timer does',
    't-timers',
    () => choose(root, 'What it does', /Cool/),
    b => (b.shortcuts[1].action.key = 'cool'),
  );
  await edit(
    'the same device again',
    't-timers',
    () => choose(root, 'Device', /Lounge AC/),
    () => {},
  );
  await edit(
    'one timer less',
    't-timers',
    () => editor(root).locator('.tq-ed').first().getByRole('button', { name: 'Remove' }).click(),
    b => b.shortcuts.splice(1, 1),
  );
  await edit(
    'the timers’ «Other»',
    't-timers',
    () => editor(root).getByRole('switch', { name: /Other/ }).click(),
    b => (b.other = false),
  );

  // no further than the document takes
  await edit(
    'a title too long',
    't-on',
    () => title.fill('x'.repeat(70)),
    b => (b.title = 'x'.repeat(60)),
  );
  await edit(
    'a name too long',
    'b-switches',
    () => row(root, 0).getByRole('textbox').fill('y'.repeat(50)),
    b => (b.items[0].name = 'y'.repeat(40)),
  );
  await edit(
    'a timer too long',
    't-timers',
    () => editor(root).locator('.tq-ed').first().getByRole('textbox').fill('5000'),
    b => (b.shortcuts[1].minutes = 1440),
  );

  await test.step('hide and move a block', async () => {
    const card = root.locator('.pan19 .blk').nth(1);
    await card.getByRole('button', { name: 'Hide' }).click();
    now.blocks[1].show = false;
    expect(await home()).toEqual(doc);
    await card.getByRole('button', { name: 'Up' }).click();
    now.blocks.unshift(...now.blocks.splice(1, 1));
    expect(await home()).toEqual(doc);
  });
  await test.step('remove a block', async () => {
    await open('b-log');
    await root.getByRole('button', { name: 'Remove block' }).click();
    await root.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
    now.blocks = now.blocks.filter(b => b.id !== 'b-log');
    expect(await home()).toEqual(doc);
  });
  expect(errors).toEqual([]);
});

/** What a shortcut's editor says it does, and the drawing beside it. */
const says = item => item.locator('.ep-cur .ep-tx b');
const picture = item => item.locator('.ep-cur .ep-ic svg').innerHTML();
const addBlock = (root, name) => root.locator('.pan19 .cat19 .gtile', { hasText: name }).click();

test('a new shortcut has the action its editor shows', async ({ page }) => {
  const world = demoWorld();
  const { root, errors, home } = await openWithHome(page, world);
  const evening = { do: 'scene', entity: 'scene.evening' };
  await addBlock(root, 'Shortcuts');
  await expect(says(row(root, 0))).toHaveText('Scene · scene.evening');
  await editor(root).getByRole('button', { name: 'Add shortcut' }).click();
  await expect(says(row(root, 1))).toHaveText('Scene · scene.evening');
  const blocks = (await home()).panels.now.blocks;
  expect(blocks.slice(0, -1)).toEqual(world.home.panels.now.blocks);
  expect(blocks.at(-1)).toEqual({
    id: expect.stringMatching(/^b-/),
    type: 'shortcuts',
    title: '',
    size: 'full',
    show: true,
    items: [
      { name: 'Night', icon: 'moon', action: evening },
      { name: 'New shortcut', icon: 'star', action: evening },
    ],
  });
  await done(root);
  // a type's panel names no symbol, so its new shortcut takes a scene or an automation
  await pickPanel(root, 'Fan');
  await addBlock(root, 'Shortcuts');
  await expect(says(row(root, 0))).toHaveText('Scene · scene.evening');
  expect((await home()).panels.types.fan.blocks.at(-1).items[0].action).toEqual(evening);
  expect(errors).toEqual([]);
});

for (const [lang, none, add] of [
  ['en', 'No action', 'Add shortcut'],
  ['es', 'Sin acción', 'Agregar acceso'],
])
  test(`a shortcut with nothing to do says so (${lang})`, async ({ page }) => {
    // no scene and no automation: a type's panel has nothing to offer; Now still opens the first symbol
    const world = demoWorld();
    for (const id of Object.keys(world.ha.states)) if (/^(scene|automation)\./.test(id)) delete world.ha.states[id];
    const { root, errors, home } = await openWithHome(page, world, lang);
    await addBlock(root, lang === 'en' ? 'Shortcuts' : 'Accesos');
    await expect(says(row(root, 0))).toHaveText(lang === 'en' ? 'Open Lounge AC' : 'Abrir Lounge AC');
    const opens = { do: 'open', symbol: 'lounge-ac' };
    expect((await home()).panels.now.blocks.at(-1).items[0].action).toEqual(opens);
    const other = await picture(row(root, 0));
    await root
      .locator('.pan19')
      .getByRole('button', { name: lang === 'en' ? 'Done' : 'Listo' })
      .click();

    await pickPanel(root, lang === 'en' ? 'Fan' : 'Ventilador');
    await addBlock(root, lang === 'en' ? 'Shortcuts' : 'Accesos');
    await editor(root).getByRole('button', { name: add }).click();
    for (const i of [0, 1]) {
      await expect(says(row(root, i))).toHaveText(none);
      expect(await picture(row(root, i))).not.toBe('');
      expect(await picture(row(root, i))).not.toBe(other);
    }
    const items = (await home()).panels.types.fan.blocks.at(-1).items;
    expect(items.map(it => it.action)).toEqual([{ do: '' }, { do: '' }]);
    expect(errors).toEqual([]);
  });

const NOW_TEMPLATE = ['t-alerts', 't-tiles', 't-on', 't-autos', 't-timers', 't-shortcuts'];
test("an emptied Now stays empty; a start with no home shows Now's template", async ({ page }) => {
  const world = demoWorld();
  world.home.panels.now.blocks = [];
  const { root, errors, home } = await openWithHome(page, world);
  await expect(root.locator('.pan19 .pf-head')).toContainText('Now');
  await expect(drawn(root)).toHaveCount(0);
  await expect(listed(root)).toHaveCount(0);
  expect((await home()).panels.now).toEqual(world.home.panels.now);
  // emptied by hand: gone from the document, and still gone after another screen
  await addBlock(root, 'Alerts');
  await expect(drawn(root)).toHaveCount(1);
  expect((await home()).panels.now.blocks).toHaveLength(1);
  await root.getByRole('button', { name: 'Remove block' }).click();
  await root.getByRole('alertdialog').getByRole('button', { name: 'Remove' }).click();
  await page.evaluate(() => window.hm.api().tab('uso'));
  await page.evaluate(() => window.hm.api().tab('paneles'));
  await expect(root.locator('.pan19 .pf-head')).toBeVisible();
  await expect(drawn(root)).toHaveCount(0);
  expect(await home()).toEqual(world.home);
  // «Back to how it came» is what brings the template
  await root.locator('.pan19').getByRole('button', { name: 'Back to how it came' }).click();
  await root.getByRole('alertdialog').getByRole('button', { name: 'Go back' }).click();
  expect((await home()).panels.now.blocks.map(b => b.id)).toEqual(NOW_TEMPLATE);
  expect(errors).toEqual([]);

  await page.unroute('**/panels-home.js');
  const fresh = await openWithHome(page, null);
  await expect(listed(fresh.root)).toHaveCount(NOW_TEMPLATE.length);
  expect((await fresh.home()).panels.now.blocks.map(b => b.id)).toEqual(NOW_TEMPLATE);
  expect(fresh.errors).toEqual([]);
});
