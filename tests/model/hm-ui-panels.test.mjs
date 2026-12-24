// Panels: home document → Panels screen → home document (docs/hm-ui-model.md, «Panels»). Each block of the schema
// comes back identical, an edit of the screen changes only its own field, and the product's templates are document
// blocks. The screen itself (parts/08-paneles.js) is tested in tests/hm-ui/paneles.browser.spec.mjs.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  createModel,
  docAction,
  docBlock,
  emptyHome,
  homeWithPanels,
  keepHidden,
  newBlock,
  panelTemplate,
  panelView,
  screenAction,
  screenBlock,
  setPanelBlocks,
} from '../../.work/hm-ui/model/model.js';
import {
  ACTION_DATA_KEYS,
  BLOCK_TYPES,
  FIELD_DEFAULTS,
  SCENES,
  SYMBOL_TYPE_IDS,
  WINDOWS,
  validateHome,
} from '../../.work/hm-ui/model/schema.js';
import { block } from '../fixtures/app-schema/make.mjs';

const DEMO = JSON.parse(readFileSync(new URL('../fixtures/world-demo.json', import.meta.url), 'utf8'));

/** Frozen all the way down: a conversion that wrote on the document would throw. */
const freeze = v => {
  if (v && typeof v === 'object') Object.values(Object.freeze(v)).forEach(freeze);
  return v;
};
/** The screen's catalogue name of a type, as the part passes it. */
const CATALOGUE = ['Bloque', 'Block'];
const shown = (doc, panel = 'now') => screenBlock(freeze(doc), panel, CATALOGUE);
const refKey = ref => (ref === 'now' ? 'now' : ref.replace(/^(type|own):/, ''));

const entity = (id, attribute = '') => ({ entity: id, attribute });
const reading = id => ({ reading: id });
const item = (name, source, extra) => ({ name, source, ...extra });

const HERO = { win: 'curtain', winSide: 'r', land: 'city', time: 'sunset', fabric: '#C9B79C' };
const KEYS = {
  mode: 'keys',
  keys: ['power', 'cool'],
  names: { power: 'On and off', cool: '' },
  icons: { cool: 'snow' },
  icon: 'ac',
};

/**
 * Each type of block with every field away from its default, in each kind of panel that takes it another way:
 * `[where, block]`. Now names entities (attributes too) and symbols, a type's panel only readings; an own panel both.
 */
const FULL = {
  hero: [
    ['now', { scene: 'fan', source: entity('fan.ceiling', 'percentage'), read: entity('sensor.den_pm25'), ...HERO }],
    ['type:cover', { scene: 'window', source: reading('state'), read: reading('current_position'), ...HERO }],
  ],
  tiles: [
    [
      'now',
      {
        items: [
          item('Lounge', entity('climate.lounge_ac', 'current_temperature'), {
            sub: entity('climate.lounge_ac', 'current_humidity'),
          }),
          item('', entity('sensor.den_pm25'), { sub: null }),
          item('Lounge set', entity('climate.lounge_ac', 'temperature'), { sub: entity('sensor.den_pm25') }),
        ],
      },
    ],
    ['own:quiet-ac', { items: [item('Inside', reading('temperature'), { sub: entity('sensor.den_pm25', 'unit') })] }],
  ],
  chart: [
    [
      'now',
      { source: entity('climate.lounge_ac', 'current_temperature'), period: '30d', style: 'bars', color: '#123ABC' },
    ],
    ['type:plant', { source: reading('moisture'), period: '7d', style: 'bars', color: '#123ABC' }],
  ],
  energy: [
    ['now', { source: entity('sensor.main_meter_power', 'last_period') }],
    ['own:quiet-ac', { source: reading('power') }],
  ],
  controls: [
    ['now', { symbol: 'lounge-ac', control: '', ...KEYS }],
    ['now', { symbol: '', control: 'ir:lounge', ...KEYS, mode: 'one' }],
    ['type:ac', { symbol: '', control: '', ...KEYS, keys: [] }],
  ],
  switches: [
    [
      'now',
      {
        items: [
          item('Boiler', entity('switch.boiler'), { icon: 'fire' }),
          item('', entity('fan.ceiling', 'oscillating'), { icon: '' }),
        ],
      },
    ],
    ['type:purifier', { items: [item('Lamp', reading('uv'), { icon: 'sun' })] }],
  ],
  alerts: [['now', { scope: 'crit', space: 'lounge', max: 10 }]],
  on: [['now', { space: 'lounge', allOff: false }]],
  shortcuts: [
    [
      'now',
      {
        items: [
          { name: 'Evening', icon: 'moon', action: { do: 'scene', entity: 'scene.evening' } },
          { name: '', icon: '', action: { do: 'automation', entity: 'automation.morning_blinds' } },
          { name: 'TV', icon: 'tv', action: { do: 'open', symbol: 'den-tv' } },
          { name: 'Fan', icon: 'fan', action: { do: 'key', symbol: 'ceiling-fan', key: 'off' } },
          {
            name: 'Read',
            icon: 'bulb',
            action: { do: 'service', entity: 'light.reading_lamp', service: 'turn_on', data: { brightness_pct: 20 } },
          },
        ],
      },
    ],
    ['own:quiet-ac', { items: [{ name: 'Off', icon: 'power', action: { do: 'key', symbol: '', key: 'off' } }] }],
  ],
  autos: [['now', { switches: false }]],
  timers: [
    [
      'now',
      {
        shortcuts: [
          {
            minutes: 1,
            action: { do: 'service', entity: 'cover.den', service: 'set_cover_position', data: { position: 40 } },
          },
          { minutes: 20, action: { do: 'key', symbol: 'lounge-ac', key: 'off' } },
          { minutes: 30, action: { do: 'service', entity: 'light.reading_lamp', service: 'turn_off', data: {} } },
          { minutes: 1440, action: { do: 'key', symbol: 'den-tv', key: 'off' } },
        ],
        other: false,
      },
    ],
    ['type:cover', { shortcuts: [{ minutes: 45, action: { do: 'key', symbol: '', key: 'close' } }], other: false }],
  ],
  readings: [
    ['now', { symbol: 'vacuum', open: true }],
    ['type:robot', { symbol: '', open: true }],
  ],
  log: [
    ['now', { symbol: 'vacuum' }],
    ['type:plant', { symbol: '' }],
  ],
};
const full = (type, i = 0) => {
  const [where, fields] = FULL[type][i];
  return [where, block(`b-${type}${i}`, type, { title: 'Mine', size: 'half', show: false, ...fields })];
};

/** The panels of a home as the screen has them: every one, untouched. */
const refsOf = home => [
  'now',
  ...Object.keys(home.panels.types).map(t => `type:${t}`),
  ...home.panels.own.map(p => `own:${p.id}`),
];
const screenOf = (home, ref) => {
  const view = panelView(home, ref, panelTemplate);
  return view.blocks.map(b => screenBlock(b, view.type || 'now', CATALOGUE));
};

// —— Document → screen → document ————————————————————————————————————————————————————————————————

for (const type of BLOCK_TYPES) {
  test(`${type}: comes back identical with every field set, in each kind of panel`, () => {
    assert.ok(FULL[type]?.length, `no sample of ${type}`);
    FULL[type].forEach((_, i) => {
      const [where, doc] = full(type, i);
      assert.deepEqual(validateHome(setPanelBlocks(DEMO, where, [doc])), [], `the sample is valid in ${where}`);
      for (const lang of ['es', 'en']) {
        const b = shown(doc, refKey(where));
        assert.equal(docBlock(b, lang), doc, `${where}: the very same block`);
        // and not only because it is the same object: a copy of what the screen holds gives the same document
        assert.deepEqual(docBlock(structuredClone(b), lang), doc, where);
        // the fields the way back writes are each right by themselves, whatever another one says
        assert.deepEqual(docBlock({ ...b, show: true }, lang), { ...doc, show: true }, where);
      }
    });
  });

  test(`${type}: comes back identical with its defaults, an empty title included`, () => {
    for (const doc of [block(`b-${type}`, type), block(`t-${type}`, type), newBlock(`b-${type}`, type)])
      for (const panel of ['now', 'purifier', 'ac', 'tv'])
        for (const lang of ['es', 'en']) {
          const b = shown(doc, panel);
          assert.equal(doc.title, '');
          assert.notEqual(b.title[0], '', 'the screen shows a name for an empty title');
          assert.equal(docBlock(b, lang), doc);
          assert.deepEqual(docBlock({ ...structuredClone(b), show: false }, lang), { ...doc, show: false });
        }
  });
}

test('every value a field may take comes back: scenes, windows, sources and what they show', () => {
  for (const scene of SCENES)
    for (const win of WINDOWS)
      for (const source of [null, reading('state'), entity('fan.ceiling'), entity('fan.ceiling', 'percentage')]) {
        const doc = block('t-hero', 'hero', { scene, win, source, read: source });
        assert.deepEqual(docBlock({ ...shown(doc), size: 'half' }, 'en'), { ...doc, size: 'half' });
      }
  for (const keys of [null, [], ['power']])
    assert.deepEqual(
      docBlock({ ...shown(block('t-controls', 'controls', { keys })), size: 'half' }, 'en').keys,
      keys,
      '«the first three» (null) and «none» are two things',
    );
});

test('the demo home comes back identical, panel by panel', () => {
  const home = freeze(structuredClone(DEMO));
  const refs = refsOf(home);
  assert.ok(refs.length > 10 && refs.some(r => r.startsWith('own:')), 'the demo has panels of the three kinds');
  for (const ref of refs) {
    const view = panelView(home, ref, panelTemplate);
    const back = screenOf(home, ref).map(b => docBlock(structuredClone(b), 'en'));
    assert.deepEqual(back, view.blocks, ref);
    assert.equal(homeWithPanels(home, [[ref, screenOf(home, ref)]], 'es'), home, `${ref}: nothing to save`);
  }
  assert.equal(
    homeWithPanels(
      home,
      refs.map(ref => [ref, screenOf(home, ref)]),
      'en',
    ),
    home,
  );
});

// —— What the screen shows ————————————————————————————————————————————————————————————————————————

test('an empty title or name shows its default one, and stays empty in the document', () => {
  const [, , tiles, switches] = panelTemplate('purifier');
  assert.deepEqual(shown(tiles, 'purifier').title, ['Lecturas', 'Readings']);
  assert.deepEqual(shown({ ...tiles, id: 'b-other' }, 'purifier').title, CATALOGUE, 'only the template’s own block');
  assert.deepEqual(shown(switches, 'purifier').items[0].name, ['Luz UV', 'UV light']);
  // by what it reads, not by its place
  const turned = {
    ...switches,
    items: [switches.items[1], switches.items[0], item('', reading('other'), { icon: '' })],
  };
  assert.deepEqual(
    shown(turned, 'purifier').items.map(it => it.name[1]),
    ['Child lock', 'UV light', ''],
  );
  // typing over it writes what was typed; deleting it, or typing the default again, keeps ''
  const b = shown(switches, 'purifier');
  const typed = (title, lang = 'en') => docBlock({ ...b, title }, lang).title;
  assert.equal(typed('Extras'), 'Extras');
  assert.equal(typed(''), '');
  assert.equal(typed('Device settings'), '');
  assert.equal(typed('Device settings', 'es'), 'Device settings', 'the default of the viewer’s language');
});

test('a block’s own title can be emptied', () => {
  const doc = block('t-on', 'on', { title: 'Lights' });
  assert.deepEqual(shown(doc).title, ['Lights', 'Lights']);
  assert.deepEqual(docBlock({ ...shown(doc), title: '' }, 'en'), { ...doc, title: '' });
});

// —— Actions ——————————————————————————————————————————————————————————————————————————————————————

test('each action becomes a text and comes back as it was, services and domains included', () => {
  const data = Object.fromEntries(ACTION_DATA_KEYS.slice(0, 3).map((k, i) => [k, i + 1]));
  for (const [action, text] of [
    [{ do: 'scene', entity: 'scene.evening' }, 'scene:evening'],
    [{ do: 'automation', entity: 'automation.morning_blinds' }, 'auto:morning_blinds'],
    [{ do: 'open', symbol: 'den-tv' }, 'open:den-tv'],
    [{ do: 'key', symbol: 'lounge-ac', key: 'temp_up' }, 'key:lounge-ac:temp_up'],
    [{ do: 'key', symbol: '', key: 'off' }, 'key::off'],
    [
      { do: 'service', entity: 'button.desk_light_rf_on', service: 'press', data: {} },
      'svc:button.desk_light_rf_on:press',
    ],
  ]) {
    assert.equal(screenAction(action), text);
    assert.deepEqual(docAction(text), action, 'picked anew');
    assert.equal(docAction(text, action), action, 'left as it was');
  }
  const service = { do: 'service', entity: 'light.reading_lamp', service: 'turn_on', data };
  assert.equal(
    docAction(screenAction(service), service),
    service,
    'a service keeps the values the screen does not show',
  );
  assert.deepEqual(docAction('scene:evening', service), { do: 'scene', entity: 'scene.evening' }, 'another was picked');
});

test('a shortcut with no action is refused by the schema, never turned into another action', () => {
  const b = shown(block('b-s', 'shortcuts'));
  const next = docBlock({ ...b, items: [{ name: ['Nuevo', 'New'], icon: 'star', act: '' }] }, 'en');
  assert.deepEqual(next.items, [{ name: 'New', icon: 'star', action: { do: '' } }]);
  const errors = validateHome(setPanelBlocks(DEMO, 'now', [next]));
  assert.ok(errors.length > 0, 'the document has no empty action');
  assert.ok(
    errors.every(e => e.path.startsWith('panels.now.blocks[0].items[0].action')),
    JSON.stringify(errors),
  );
});

// —— Each edit changes its own field only ————————————————————————————————————————————————————————

const at = (list, i, patch) => list.map((x, j) => (j === i ? { ...x, ...patch } : x));
const without = (list, i) => list.filter((_, j) => j !== i);
const swap = list => [list[1], list[0], ...list.slice(2)];
/** An edit of the items, on the screen and in the document alike. */
const items = (change, docChange) => [b => ({ items: change(b.items) }), d => ({ items: docChange(d.items) })];
const NEW_VALUE = { name: ['Valor nuevo', 'New value'], src: 'sensor.den_pm25' };

/** What each control of the screen writes on its block, and what of the document may change by it. */
const EDITS = {
  hero: [
    ['scene', () => ({ scene: 'plant' }), () => ({ scene: 'plant' })],
    ['window type', () => ({ win: 'roller' }), () => ({ win: 'roller' })],
    ['window side', () => ({ winSide: 'l' }), () => ({ winSide: 'l' })],
    ['outside', () => ({ land: 'sky' }), () => ({ land: 'sky' })],
    ['sky', () => ({ time: 'night' }), () => ({ time: 'night' })],
    ['fabric', () => ({ fabric: '' }), () => ({ fabric: '' })],
    ['reading', () => ({ read: 'sensor.other' }), () => ({ read: entity('sensor.other') })],
    ['no reading', () => ({ read: '' }), () => ({ read: null })],
  ],
  tiles: [
    [
      'name',
      ...items(
        l => at(l, 0, { name: 'Den' }),
        l => at(l, 0, { name: 'Den' }),
      ),
    ],
    [
      'source',
      ...items(
        l => at(l, 0, { src: 'sensor.other' }),
        l => at(l, 0, { source: entity('sensor.other') }),
      ),
    ],
    [
      'humidity off',
      ...items(
        l => at(l, 0, { sub: '', sub0: l[0].sub }),
        l => at(l, 0, { sub: null }),
      ),
    ],
    [
      'humidity off and on',
      ...items(
        l => at(l, 0, { sub: l[0].sub, sub0: l[0].sub }),
        l => l,
      ),
    ],
    ['up', ...items(swap, swap)],
    [
      'remove',
      ...items(
        l => without(l, 0),
        l => without(l, 0),
      ),
    ],
    [
      'add',
      ...items(
        l => [...l, { ...NEW_VALUE, sub: '' }],
        l => [...l, item('New value', entity('sensor.den_pm25'), { sub: null })],
      ),
    ],
  ],
  chart: [
    ['source', () => ({ src: 'sensor.other' }), () => ({ source: entity('sensor.other') })],
    ['period', () => ({ period: '24h' }), () => ({ period: '24h' })],
    ['shape', () => ({ style: 'line' }), () => ({ style: 'line' })],
    ['colour', () => ({ color: '#000000' }), () => ({ color: '#000000' })],
  ],
  energy: [['source', () => ({ src: 'sensor.other' }), () => ({ source: entity('sensor.other') })]],
  controls: [
    [
      'which control',
      () => ({ ctl: 'den-tv', keys: null, names: {}, icons: {} }),
      () => ({ symbol: 'den-tv', control: '', keys: null, names: {}, icons: {} }),
    ],
    ['how it looks', () => ({ mode: 'one' }), () => ({ mode: 'one' })],
    ['icon', () => ({ icon: 'star' }), () => ({ icon: 'star' })],
    ['buttons', () => ({ keys: ['heat'] }), () => ({ keys: ['heat'] })],
    ['button name', b => ({ names: { ...b.names, power: 'Go' } }), d => ({ names: { ...d.names, power: 'Go' } })],
    ['button icon', b => ({ icons: { ...b.icons, power: 'star' } }), d => ({ icons: { ...d.icons, power: 'star' } })],
  ],
  switches: [
    [
      'name',
      ...items(
        l => at(l, 1, { name: 'Swing' }),
        l => at(l, 1, { name: 'Swing' }),
      ),
    ],
    [
      'source',
      ...items(
        l => at(l, 1, { src: 'switch.pump' }),
        l => at(l, 1, { source: entity('switch.pump') }),
      ),
    ],
    ['up', ...items(swap, swap)],
    [
      'remove',
      ...items(
        l => without(l, 0),
        l => without(l, 0),
      ),
    ],
    [
      'add',
      ...items(
        l => [...l, { ...NEW_VALUE, icon: '' }],
        l => [...l, item('New value', entity('sensor.den_pm25'), { icon: '' })],
      ),
    ],
  ],
  alerts: [
    ['which', () => ({ scope: 'all' }), () => ({ scope: 'all' })],
    ['space', () => ({ room: '' }), () => ({ space: '' })],
    ['up to', () => ({ max: 4 }), () => ({ max: 4 })],
  ],
  on: [
    ['space', () => ({ room: '' }), () => ({ space: '' })],
    ['turn all off', () => ({ allOff: true }), () => ({ allOff: true })],
  ],
  shortcuts: [
    [
      'name',
      ...items(
        l => at(l, 4, { name: 'Lamp' }),
        l => at(l, 4, { name: 'Lamp' }),
      ),
    ],
    [
      'icon',
      ...items(
        l => at(l, 4, { icon: 'sun' }),
        l => at(l, 4, { icon: 'sun' }),
      ),
    ],
    [
      'action',
      ...items(
        l => at(l, 4, { act: 'open:den-tv' }),
        l => at(l, 4, { action: { do: 'open', symbol: 'den-tv' } }),
      ),
    ],
    ['up', ...items(swap, swap)],
    [
      'remove',
      ...items(
        l => without(l, 0),
        l => without(l, 0),
      ),
    ],
    [
      'add',
      ...items(
        l => [...l, { name: ['Acceso nuevo', 'New shortcut'], icon: 'star', act: 'scene:evening' }],
        l => [...l, { name: 'New shortcut', icon: 'star', action: { do: 'scene', entity: 'scene.evening' } }],
      ),
    ],
  ],
  autos: [['switches', () => ({ sw: true }), () => ({ switches: true })]],
  // the screen shows the keys only (1 and 3 of the four): the services stay where they were
  timers: [
    [
      'minutes',
      b => ({ quick: at(b.quick, 0, { min: 25 }) }),
      d => ({ shortcuts: at(d.shortcuts, 1, { minutes: 25 }) }),
    ],
    [
      'device',
      b => ({ quick: at(b.quick, 1, { dev: 'ceiling-fan', key: 'off' }) }),
      d => ({ shortcuts: at(d.shortcuts, 3, { action: { do: 'key', symbol: 'ceiling-fan', key: 'off' } }) }),
    ],
    [
      'what it does',
      b => ({ quick: at(b.quick, 0, { key: 'cool' }) }),
      d => ({ shortcuts: at(d.shortcuts, 1, { action: { do: 'key', symbol: 'lounge-ac', key: 'cool' } }) }),
    ],
    ['remove the first', b => ({ quick: without(b.quick, 0) }), d => ({ shortcuts: without(d.shortcuts, 1) })],
    ['remove the last', b => ({ quick: without(b.quick, 1) }), d => ({ shortcuts: without(d.shortcuts, 3) })],
    [
      'add',
      b => ({ quick: [...b.quick, { dev: 'den-tv', key: 'off', min: 15 }] }),
      d => ({ shortcuts: [...d.shortcuts, { minutes: 15, action: { do: 'key', symbol: 'den-tv', key: 'off' } }] }),
    ],
    [
      'remove every one',
      () => ({ quick: [] }),
      d => ({ shortcuts: d.shortcuts.filter(s => s.action.do === 'service') }),
    ],
  ],
  readings: [],
  log: [],
};
const COMMON = [
  ['title', () => ({ title: 'Other' }), () => ({ title: 'Other' })],
  ['width', () => ({ size: 'full' }), () => ({ size: 'full' })],
  ['show', () => ({ show: true }), () => ({ show: true })],
];

for (const type of BLOCK_TYPES)
  test(`${type}: each edit of the screen changes its own field only`, () => {
    const [where, doc] = full(type);
    for (const [what, onScreen, inDocument] of [...COMMON, ...EDITS[type]]) {
      const b = shown(doc, refKey(where));
      const next = docBlock({ ...b, ...onScreen(b) }, 'en');
      assert.deepEqual(next, { ...doc, ...inDocument(doc) }, what);
      assert.deepEqual(validateHome(setPanelBlocks(DEMO, where, [next])), [], `${what}: still valid`);
    }
  });

test('an edit of one block leaves every other block and panel the very same', () => {
  const home = freeze(structuredClone(DEMO));
  const next = homeWithPanels(
    home,
    refsOf(home).map(ref => [ref, screenOf(home, ref).map((b, i) => (ref === 'now' && !i ? { ...b, max: 7 } : b))]),
    'en',
  );
  const changed = structuredClone(DEMO);
  changed.panels.now.blocks[0].max = 7;
  assert.deepEqual(next, changed);
  assert.equal(next.panels.types, home.panels.types);
  assert.equal(next.panels.own, home.panels.own);
  assert.equal(next.symbols, home.symbols);
  next.panels.now.blocks.slice(1).forEach((b, i) => assert.equal(b, home.panels.now.blocks[i + 1]));
  assert.deepEqual(validateHome(next), []);
});

test('what the screen does not show of a list keeps its place', () => {
  const odd = x => x % 2 === 1;
  assert.deepEqual(keepHidden([1, 2, 3, 4], odd, [1, 3]), [1, 2, 3, 4]);
  assert.deepEqual(keepHidden([1, 2, 3, 4], odd, [3, 1]), [3, 4, 1, 2], 'after the one it followed');
  assert.deepEqual(keepHidden([1, 2, 3, 4], odd, [3]), [2, 3, 4], 'whose neighbour left: after the one before');
  assert.deepEqual(keepHidden([2, 1], odd, [1, 5]), [2, 1, 5]);
  assert.deepEqual(keepHidden([2, 4], odd, []), [2, 4]);
});

// —— The product's templates ——————————————————————————————————————————————————————————————————————

test('the templates are document blocks: valid where they go, with their t- ids and no title of their own', () => {
  const made = ['now', ...SYMBOL_TYPE_IDS].filter(type => panelTemplate(type).length);
  assert.deepEqual([...made].sort(), ['ac', 'cover', 'fan', 'light', 'now', 'plant', 'purifier']);
  for (const type of made) {
    const blocks = panelTemplate(type);
    const ref = type === 'now' ? 'now' : `type:${type}`;
    assert.deepEqual(validateHome(setPanelBlocks(DEMO, ref, blocks)), [], type);
    for (const b of blocks) {
      assert.equal(b.id, `t-${b.type}`);
      assert.equal(b.title, '');
      const s = screenBlock(b, type, CATALOGUE);
      assert.ok(s.title[0] && s.title[1] && s.title !== CATALOGUE, `${type} ${b.id}: its title in both languages`);
      if (['tiles', 'switches'].includes(b.type))
        for (const it of s.items) assert.ok(it.name[0] && it.name[1], `${type} ${b.id}: ${it.src} has no name`);
    }
    blocks[0].title = 'Changed';
    assert.equal(panelTemplate(type)[0].title, '', 'each call gives a copy');
  }
  assert.deepEqual(panelTemplate('nobody'), []);
});

test('a type’s panel gets an entry when it is changed, and loses it when it is the template again', () => {
  const home = freeze(structuredClone(DEMO));
  const bare = freeze({ ...home, panels: { ...home.panels, types: {} } });
  const untouched = screenOf(bare, 'type:fan');
  assert.equal(homeWithPanels(bare, [['type:fan', untouched]], 'en'), bare, 'untouched: no entry');
  const edited = at(untouched, 0, { size: 'half' });
  const next = homeWithPanels(bare, [['type:fan', edited]], 'en');
  assert.deepEqual(next.panels.types, { fan: { blocks: at(panelTemplate('fan'), 0, { size: 'half' }) } });
  assert.deepEqual(validateHome(next), []);
  const back = homeWithPanels(next, [['type:fan', panelTemplate('fan').map(b => screenBlock(b, 'fan'))]], 'en');
  assert.deepEqual(back, bare, '«Back to how it came»');
});

test('a new home starts with Now’s template, and an emptied Now stays empty', () => {
  const product = { panelTemplate };
  const home = emptyHome(product);
  assert.deepEqual(
    home.panels.now.blocks.map(b => b.type),
    ['alerts', 'tiles', 'on', 'autos', 'timers', 'shortcuts'],
  );
  assert.deepEqual(home.panels.now.blocks, panelTemplate('now'));
  assert.deepEqual(validateHome(home), []);

  const model = createModel(undefined, { product });
  assert.deepEqual(model.panel('now').blocks, panelTemplate('now'));
  const emptied = model.panel('now').screen.homeWithPanels(model.home(), [['now', []]], 'en');
  assert.deepEqual(emptied.panels.now, { ...home.panels.now, blocks: [] });
  assert.deepEqual(validateHome(emptied), []);
  // read again, as after a save: still empty
  const again = createModel({ home: emptied }, { product });
  assert.deepEqual(again.panel('now').blocks, []);
  assert.equal(homeWithPanels(again.home(), [['now', screenOf(again.home(), 'now')]], 'en'), again.home());
});

test('a new block has every field of its type, the ones a stored block may lack included', () => {
  for (const type of BLOCK_TYPES) {
    const b = newBlock(`b-${type}`, type);
    assert.deepEqual(Object.keys(b).sort(), Object.keys(block('b', type)).sort(), type);
    for (const [k, v] of Object.entries(FIELD_DEFAULTS.blocks[type] || {})) assert.equal(b[k], v, `${type}.${k}`);
  }
});
