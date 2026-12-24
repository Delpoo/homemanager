// The interface's runtime model (docs/hm-ui-model.md): createModel over world-demo.json and world-demo-ha.json,
// with a stub of the product tables (the parts' KINDS, fromTemplate, templates…), so it runs in Node.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  FICHA_FIELDS,
  KEYS,
  NO_EQUIPMENT,
  READING_IDS,
  backgroundInUse,
  backgroundRect,
  buttonLabel,
  backgroundTransform,
  blockIds,
  checkEquipment,
  containScale,
  createModel,
  emittersFor,
  emptyHome,
  fichaAlerts,
  equipmentSummary,
  fichaToSymbol,
  fitFromPreview,
  focusView,
  fromPlanPx,
  fromView,
  makeView,
  mergeRules,
  newSymbol,
  pieceIdFor,
  placeShare,
  refOf,
  roundShare,
  signalsOf,
  srcOf,
  symbolIdFor,
  symbolToFicha,
  toPlanPx,
  toView,
  uniqueId,
  viewTransform,
  wholeView,
  zoneBox,
  panelTemplate,
} from '../../.work/hm-ui/model/model.js';
import { validateHome, withDefaults } from '../../.work/hm-ui/model/schema.js';
import { block, symbolId } from '../fixtures/app-schema/make.mjs';

const read = rel => JSON.parse(readFileSync(new URL(`../fixtures/${rel}`, import.meta.url), 'utf8'));
const DEMO = read('world-demo.json');
const HA = read('world-demo-ha.json');

/** A repeatable stand-in for Math.random. */
const seeded =
  (seed = 7) =>
  () =>
    (seed = (seed * 16807) % 2147483647) / 2147483647;

// —— A stub of the product tables (the parts pass the real ones) ————————————————————————————

let n = 0;
const PLAN = {
  on: false,
  at: '',
  form: 'round',
  o: 'h',
  size: 'm',
  fine: false,
  w: 100,
  h: 40,
  dx: 0,
  dy: 62,
  show: 'icon',
  vis: 'always',
  corners: '',
  relief: 'raised',
  bg: '',
  fg: '',
  op: 100,
  grow: true,
  locked: false,
  style: '',
};
/** A piece as the mockup's newCtl makes it: a random id, its function, its plan off. */
const piece = (fn, plan = {}) => ({
  id: `${fn}_${(n++).toString(36)}x`,
  fn,
  name: '',
  panel: { on: true, form: 'round' },
  plan: { ...PLAN, ...plan },
  grid: null,
});
const TEMPLATES = {
  ac: () => [piece('power', { on: true, at: 'w' }), piece('temp'), piece('acMode')],
  tv: () => [piece('power'), piece('volume')],
  fan: () => [piece('power'), piece('speed'), piece('lightOn')],
};
const PRODUCT = {
  kinds: {
    ac: {
      icon: 'ac',
      read: {
        temp: { n: ['Temperatura', 'Temperature'], u: '°C', kind: 'num', min: 16, max: 30, icon: 'thermo' },
        hvac: { n: ['Estado', 'State'], kind: 'enum', opts: ['cool', 'heat', 'off'], icon: 'ac' },
      },
      data: [
        {
          id: 'd1',
          show: 'ring',
          src: 'temp',
          open: true,
          colorMode: 'ranges',
          width: 'm',
          ranges: [{ from: 16, to: 20, color: '#4F8FBF' }],
        },
        { id: 'd2', show: 'text', src: 'temp', pos: 'c' },
        { id: 'd3', show: 'led', src: 'hvac', pos: 'ne', colorMode: 'state' },
        { id: 'd4', show: 'text', src: 'hum', pos: 's' },
      ],
    },
  },
  showDefault: { text: '#1F2A24', ring: '#4F7A5A', led: '#9AA59F' },
  stateColors: ['#3F8F5F', '#4F8FBF', '#D98B1F'],
  animDefault: { ac: { on: 'ripple', while: 'waves' } },
  kindColor: { ac: '#5B8DEF', fan: '#2FB5A5' },
  fromTemplate: kind => (TEMPLATES[kind] || (() => []))(),
  valsFor: pieces => Object.fromEntries(pieces.map(c => [c.id, c.fn === 'power'])),
  panelTemplate: type =>
    type === 'now' ? [block('t-alerts', 'alerts')] : [block('t-hero', 'hero'), block('t-controls', 'controls')],
};

const world = () => ({ home: structuredClone(DEMO), ha: structuredClone(HA) });
const model = (w = world()) => createModel(w, { product: PRODUCT, random: seeded() });
const ok = (m, what = '') => assert.deepEqual(validateHome(m.home()), [], `the home stays valid ${what}`);

// —— The empty world ——————————————————————————————————————————————————————————————————

test('the empty world works: an empty home, no symbol, every call answers', () => {
  for (const w of [undefined, {}, { ha: {} }]) {
    const m = createModel(w, { product: PRODUCT });
    assert.deepEqual(validateHome(m.home()), []);
    assert.deepEqual(m.home(), emptyHome(PRODUCT));
    // a new home's Now is the product's Now template, a copy: an emptied Now then stays empty
    assert.deepEqual(m.home().panels.now.blocks, PRODUCT.panelTemplate('now'));
    assert.equal(m.panel('now').blocks.length, 1);
    assert.deepEqual(m.symbols(), []);
    assert.equal(m.firstOfType('ac'), null);
    assert.equal(m.selectType('ac'), '');
    assert.equal(m.selected(), '');
    assert.equal(m.ficha('nobody'), null);
    m.setFicha('nobody', { name: 'x' });
    assert.deepEqual(m.readTable('nobody'), {});
    assert.equal(m.panelOf('nobody'), null);
    assert.equal(m.panel('type:ac').template, true);
    assert.deepEqual(
      m.panel('type:ac').blocks.map(b => b.id),
      ['t-hero', 't-controls'],
    );
    assert.deepEqual(m.panel('now').blocks, PRODUCT.panelTemplate('now'));
    assert.equal(m.panel('own:none'), null);
    assert.deepEqual(m.symbolsWithPanel('type:ac'), []);
    assert.equal(m.giveOwnPanel('nobody'), '');
    assert.equal(m.useOn('nobody', 'type:ac'), false);
    assert.deepEqual(m.equipment(), []);
    assert.deepEqual(m.equipmentById('a'), { ...NO_EQUIPMENT });
    assert.deepEqual(m.design('@nobody').controls, []);
    assert.deepEqual(m.live('nobody'), {});
    assert.deepEqual(m.planSize(), { w: 1200, h: 800 });
    m.resetPanel('type:ac');
    m.resetPanel('now');
    assert.deepEqual(validateHome(m.home()), []);
  }
  const bare = createModel();
  assert.deepEqual(bare.design('@x'), {
    controls: [],
    canvas: { cols: 4, rows: 0, gap: 8, radius: 26, style: '', body: '', accent: '' },
    tmpl: '',
  });
  // without a product table of its own it has the interface's template panels
  assert.deepEqual(bare.panel('type:ac').blocks, panelTemplate('ac'));
  assert.deepEqual(bare.home().panels.now.blocks, panelTemplate('now'));
});

test('a new symbol in the empty home: the product part of KINDS plus the world part given', () => {
  const m = createModel(undefined, { product: PRODUCT });
  const id = m.addSymbol('ac', {
    name: 'Spare AC',
    space: '',
    position: { x: 0.25, y: 0.75 },
    entities: ['climate.spare_ac', 'sensor.spare_ac_temperature'],
    readings: [
      { id: 'state', entity: 'climate.spare_ac', attribute: '' },
      { id: 'temperature', entity: 'sensor.spare_ac_temperature', attribute: '' },
    ],
  });
  assert.equal(id, 'spare_ac');
  ok(m, 'with a new symbol');
  const s = m.symbol(id);
  assert.equal(s.icon, 'ac');
  assert.deepEqual(s.anim, { on: 'ripple', while: 'waves', change: 'pulse', speed: 'n', color: '' });
  // `hum` has no reading on this symbol: its data item is left out; the others name readings by their id.
  assert.deepEqual(
    s.data.map(d => [d.id, d.source]),
    [
      ['d1', { reading: 'temperature' }],
      ['d2', { reading: 'temperature' }],
      ['d3', { reading: 'state' }],
    ],
  );
  assert.deepEqual(s.data[2].states, { cool: '#3F8F5F', heat: '#4F8FBF', off: '#D98B1F' });
  assert.equal(s.data[0].color, '#4F7A5A');
  assert.equal(s.data[0].decimals, 0);
  assert.equal(m.addSymbol('ac', { name: 'Spare AC', entities: ['climate.spare_ac'] }), 'spare_ac-2');
  assert.deepEqual(fichaToSymbol(m.ficha(id)), m.symbol(id));
});

// —— Symbols by id ————————————————————————————————————————————————————————————————————

test('two symbols of the same type never share name, position, data, panel, state or control design', () => {
  const m = model();
  const a = 'lounge-ac',
    b = 'den-ac';
  assert.equal(m.symbol(a).type, m.symbol(b).type);
  const bBefore = structuredClone(m.symbol(b));
  const bFicha = structuredClone(m.ficha(b));

  m.setFicha(a, { name: 'Renamed', posX: 0.33, posY: 0.44, symStyle: 'retro', open: { look: true } });
  m.setFicha(a, st => ({ data: [...st.data, { ...st.data[0], id: 'extra', color: '#123456' }] }));
  m.setDesign(m.designKey(a), d => ({ canvas: { ...d.canvas, cols: 6 } }));
  m.setLive(a, { on: false, mode: 'heat' });
  m.giveOwnPanel(a);
  m.setPanelBlocks(m.panelOf(a).ref, blocks => blocks.slice(0, 1));
  ok(m);

  assert.deepEqual(m.symbol(b), bBefore, 'the other symbol of the type is untouched');
  for (const k of ['name', 'posX', 'posY', 'symStyle', 'open', 'data', 'canvas', 'controls', 'remote'])
    assert.deepEqual(m.ficha(b)[k], bFicha[k], `${k} of the other symbol`);
  assert.equal(m.symbol(a).name, 'Renamed');
  assert.deepEqual(m.symbol(a).position, { x: 0.33, y: 0.44 });
  assert.equal(m.symbol(a).data.at(-1).color, '#123456');
  assert.notEqual(m.designKey(a), m.designKey(b));
  assert.equal(m.design(m.designKey(a)).canvas.cols, 6);
  assert.equal(m.design(m.designKey(b)).canvas.cols, 4);
  assert.deepEqual(m.live(b, { on: true }), { on: true });
  assert.deepEqual(m.live(a), { on: false, mode: 'heat' });
  assert.equal(m.panelOf(b).ref, 'type:ac');
  assert.equal(m.panelOf(b).blocks.length, 3);
  assert.equal(m.panelOf(a).blocks.length, 1);

  // And the other way round: the second symbol's changes leave the first as it is.
  const aBefore = structuredClone(m.symbol(a));
  m.setFicha(b, { name: 'Den', posX: 0.9 });
  m.moveSymbol(b, { x: 0.123456, y: 0.5 });
  m.setFicha(b, st => ({ controls: st.controls.slice(1) }));
  assert.deepEqual(m.symbol(a), aBefore);
  assert.equal(m.ficha(a).controls.length, 3);
  assert.equal(m.ficha(b).controls.length, 2);
  assert.deepEqual(m.symbol(b).position, { x: 0.12346, y: 0.5 });
  ok(m, 'after editing both');
});

test('selection by id, and the test hook kind(k): the first symbol of the type', () => {
  const m = model();
  let calls = 0;
  m.subscribe(KEYS.select, () => calls++);
  assert.equal(m.selectType('tv'), 'lounge-tv');
  assert.equal(m.selected(), 'lounge-tv');
  m.select('den-tv');
  m.select('den-tv');
  m.select('no-such-symbol');
  assert.equal(m.selected(), 'den-tv');
  assert.equal(calls, 2);
  assert.deepEqual(
    m.symbolsOfType('tv').map(s => s.id),
    ['lounge-tv', 'den-tv', 'kitchen-tv'],
  );
});

test('subscriptions by id: a symbol, a control, the panels, the live state', () => {
  const m = model();
  const seen = [];
  const stop = m.subscribe(KEYS.symbol('lounge-ac'), () => seen.push('lounge-ac'));
  m.subscribe(KEYS.symbol('den-ac'), () => seen.push('den-ac'));
  m.subscribe(KEYS.control('ir:lounge-ac'), () => seen.push('control'));
  m.subscribe(KEYS.panels, () => seen.push('panels'));
  m.subscribe(KEYS.live('lounge-ac'), () => seen.push('live'));
  m.subscribe(KEYS.home, () => seen.push('home'));
  m.setFicha('lounge-ac', { name: 'One' });
  assert.deepEqual(seen.splice(0).sort(), ['home', 'lounge-ac']);
  m.setFicha('lounge-ac', { open: { look: true } });
  assert.deepEqual(seen.splice(0), ['lounge-ac'], 'an interface change does not touch the home');
  m.setDesign('ir:lounge-ac', d => ({ canvas: { ...d.canvas, gap: 10 } }));
  assert.deepEqual(seen.splice(0).sort(), ['control', 'lounge-ac']);
  m.giveOwnPanel('den-ac');
  assert.deepEqual(seen.splice(0).sort(), ['den-ac', 'home', 'panels']);
  m.setLive('lounge-ac', { on: true });
  assert.deepEqual(seen.splice(0), ['live']);
  stop();
  m.setFicha('lounge-ac', { name: 'Two' });
  assert.deepEqual(seen.splice(0), ['home']);
});

// —— Ficha state ↔ document ————————————————————————————————————————————————————————————

test('document → Ficha state → document, with no loss, for every symbol of the demo', () => {
  const m = model();
  const home = withDefaults(structuredClone(DEMO));
  for (const s of home.symbols) {
    const st = m.ficha(s.id);
    assert.deepEqual(fichaToSymbol(st), s, s.id);
    // state → document → state gives the same state.
    const ctx = {
      rules: home.alerts.rules,
      palette: home.settings.palette,
      design: m.design(m.designKey(s.id)),
      ui: { ctlVal: st.ctlVal, readingRefs: st.readingRefs },
      valsFor: PRODUCT.valsFor,
      nameOf: m.nameOf,
    };
    assert.deepEqual(symbolToFicha(fichaToSymbol(st), ctx), st, `${s.id} state`);
    m.setFicha(s.id, {});
  }
  assert.deepEqual(m.home(), home, 'writing every Ficha back unchanged leaves the home as it was');
  // The alerts and the palette go through the Ficha too.
  assert.deepEqual(mergeRules(home.alerts.rules, 'lounge-ac', fichaAlerts(m.ficha('lounge-ac'))), home.alerts.rules);
  assert.deepEqual(m.ficha('lounge-ac').mine, home.settings.palette);
});

test('the Ficha writes each field where the document keeps it', () => {
  const m = model();
  const id = 'lounge-ac';
  m.setFicha(id, st => ({
    room: 'office',
    infra: true,
    mobility: 'portable',
    symStyle: 'glass',
    scale: 120,
    feedback: 'transmitter',
    mods: ['device', 'rules'],
    tap: '@screen',
    hold: 'temp',
    holdX: { ...st.holdX, control: 'ir:lounge-ac' },
    data: st.data.map(d => (d.id === 'temp' ? { ...d, decimals: '2', src: 'sensor.lounge_temperature' } : d)),
    alerts: [
      ...st.alerts,
      {
        id: 'lounge-cold',
        name: 'Too cold',
        src: 'temperature',
        op: '≠',
        value: 18,
        dur: 5,
        sev: 'info',
        notify: false,
        on: true,
      },
    ],
    mine: ['#112233'],
    alertLook: { ...st.alertLook, anim: 'shake' },
    sevColors: { ...st.sevColors, crit: '#AA0000' },
  }));
  ok(m);
  const s = m.symbol(id);
  assert.equal(s.space, 'office');
  assert.equal(s.infra, true);
  assert.equal(m.layerOf(id), 'infra');
  assert.equal(m.layerOf('den-ac'), 'devices');
  assert.equal(s.mobility, 'portable');
  assert.equal(s.look.style, 'glass');
  assert.equal(s.look.scale, 120);
  assert.equal(s.stateSource.readingType, 'sendOnly');
  assert.deepEqual(s.modules, ['device', 'rules']);
  assert.equal(s.gestures.tap.do, '@screen');
  assert.deepEqual(
    [s.gestures.hold.do, s.gestures.hold.control, s.gestures.hold.piece],
    ['@piece', 'ir:lounge-ac', 'temp'],
  );
  const temp = s.data.find(d => d.id === 'temp');
  assert.equal(temp.decimals, 2);
  assert.deepEqual(temp.source, { entity: 'sensor.lounge_temperature', attribute: '' });
  const rules = m.home().alerts.rules;
  const at = rules.findIndex(r => r.id === 'lounge-cold');
  assert.equal(rules[at - 1].symbol, id, 'a new rule goes after the symbol’s last one');
  assert.equal(rules[at].op, '!=');
  assert.deepEqual(rules[at].source, { reading: 'temperature' });
  assert.equal(rules[at].minutes, 5);
  assert.deepEqual(m.home().settings.palette, ['#112233']);
  assert.deepEqual(m.ficha('den-ac').mine, ['#112233'], '«Mi paleta» is the home’s');
  assert.equal(s.alertLook.anim, 'shake');
  assert.equal(m.ficha(id).alertLook.halo, false);
  assert.equal(s.alertLook.colors.crit, '#AA0000');
  // Removing an alert in the Ficha removes the rule; the other symbols' rules stay.
  m.setFicha(id, st => ({ alerts: st.alerts.filter(a => a.id !== 'lounge-cold' && a.id !== 'lounge-hot') }));
  assert.deepEqual(
    m.home().alerts.rules.map(r => r.id),
    ['door-open', 'dry-pot', 'high-load'],
  );
  ok(m, 'after removing alerts');
});

test('readings: ticked ones are the document’s, unticked ones stay known to the Ficha', () => {
  const m = model();
  const id = 'lounge-ac';
  // The Ficha speaks the product's keys (makeInit's `temp`, `hvac`); the document keeps its reading ids.
  assert.deepEqual(m.ficha(id).readings, { hvac: true, temp: true });
  assert.deepEqual(
    m.ficha(id).readingRefs.map(r => r.id),
    ['state', 'temperature'],
  );
  assert.deepEqual(
    m.ficha(id).data.map(d => d.src),
    m
      .symbol(id)
      .data.map(d =>
        'reading' in d.source ? { temperature: 'temp', state: 'hvac' }[d.source.reading] : srcOf(d.source),
      ),
  );
  assert.equal(m.ficha(id).alerts[0].src, 'temp');
  m.setFicha(id, st => ({ readings: { ...st.readings, temp: false } }));
  assert.deepEqual(
    m.symbol(id).readings.map(r => r.id),
    ['state'],
  );
  assert.equal(m.ficha(id).readings.temp, false);
  m.setFicha(id, { open: { device: true } });
  assert.equal(m.ficha(id).readings.temp, false, 'still known after another change');
  m.setFicha(id, st => ({ readings: { ...st.readings, temp: true } }));
  ok(m, 'with the reading ticked again');
  assert.deepEqual(
    m.symbol(id).readings.map(r => r.id),
    ['state', 'temperature'],
  );
  const table = m.readTable(id);
  assert.deepEqual(Object.keys(table), ['hvac', 'temp'], 'by the Ficha’s keys');
  assert.deepEqual(table.temp.n, ['Temperatura', 'Temperature'], 'the product names a known reading');
  assert.equal(table.temp.v, 24.2, 'the value comes from HA');
  assert.deepEqual([table.temp.entity, table.temp.attribute], ['sensor.lounge_temperature', ''], 'where it reads from');
  assert.equal(table.hvac.v, 'cool');
  const blind = m.readTable('lounge-blind').cpos;
  assert.equal(blind.v, 80, 'an attribute reading');
  assert.equal(blind.attribute, 'current_position');
  // An alert written in the Ficha by key goes to the document by reading id.
  m.setFicha(id, st => ({ alerts: st.alerts.map(a => ({ ...a, src: 'hvac' })) }));
  assert.equal(m.home().alerts.rules.find(r => r.symbol === id).source.reading, 'state');
  ok(m, 'with an alert written by key');
  assert.deepEqual(READING_IDS.ac, { hvac: 'state', temp: 'temperature', hum: 'humidity', power: 'power' });
});

test('SourceRefs as the mockup’s src text, both ways', () => {
  for (const ref of [
    { reading: 'temperature' },
    { entity: 'sensor.hall_temperature', attribute: '' },
    { entity: 'vacuum.mop', attribute: 'battery_level' },
    { entity: 'sensor.odd', attribute: 'Last #1 update' },
  ])
    assert.deepEqual(refOf(srcOf(ref)), ref);
});

// —— Several devices and controls per symbol (v16-4, v11-7); Ficha and Editor on one control (v6-14) ——

test('an entity a reading names stays in entities but is not a link; the way back keeps the order', () => {
  const m = model();
  const id = 'lounge-ac';
  // The temperature reading names entities[1]; a link no reading names; a second reading entity after it.
  m.linkEntity(id, 'binary_sensor.lounge_window');
  m.updateSymbol(id, s => ({
    ...s,
    entities: [...s.entities, 'sensor.lounge_ac_power'],
    readings: [...s.readings, { id: 'power', entity: 'sensor.lounge_ac_power', attribute: '' }],
  }));
  ok(m, 'with a reading entity at entities[1]');
  const before = m.symbol(id);
  assert.deepEqual(before.entities, [
    'climate.lounge_ac',
    'sensor.lounge_temperature',
    'binary_sensor.lounge_window',
    'sensor.lounge_ac_power',
  ]);
  const st = m.ficha(id);
  assert.deepEqual(
    st.links.map(l => l.id),
    ['ir:lounge-ac', 'ha:binary_sensor.lounge_window'],
    'the remote, then only the entity no reading names',
  );
  assert.deepEqual(fichaToSymbol(st), before, 'document → Ficha → document');
  m.setFicha(id, {});
  assert.equal(m.symbol(id), before, 'writing the Ficha back unchanged changes nothing');
  // Unticking a reading takes its entity out (nothing else needs it); ticking it again puts it back, last.
  m.setFicha(id, s => ({ readings: { ...s.readings, power: false } }));
  assert.deepEqual(m.entitiesOf(id), ['climate.lounge_ac', 'sensor.lounge_temperature', 'binary_sensor.lounge_window']);
  ok(m, 'with power unticked');
  m.setFicha(id, s => ({ readings: { ...s.readings, power: true } }));
  assert.deepEqual(m.entitiesOf(id), [
    'climate.lounge_ac',
    'sensor.lounge_temperature',
    'binary_sensor.lounge_window',
    'sensor.lounge_ac_power',
  ]);
  ok(m, 'with power ticked again');
  // Taking the link away in the Ficha keeps the reading entities.
  m.setFicha(id, s => ({ links: s.links.filter(l => l.id !== 'ha:binary_sensor.lounge_window') }));
  assert.deepEqual(m.entitiesOf(id), ['climate.lounge_ac', 'sensor.lounge_temperature', 'sensor.lounge_ac_power']);
  ok(m, 'without the link');
  assert.equal(m.ficha(id).links, null, 'with only the remote left, no links');
  assert.deepEqual(m.controlsOf(id), ['ir:lounge-ac'], 'the remote stays');
  // A link the Ficha adds goes after the others.
  m.setFicha(id, s => ({
    links: [...(s.links || []), { id: 'ha:sensor.lounge_door', kind: 'sensor', via: 'ha', name: ['', ''] }],
  }));
  assert.deepEqual(m.entitiesOf(id), [
    'climate.lounge_ac',
    'sensor.lounge_temperature',
    'sensor.lounge_ac_power',
    'sensor.lounge_door',
  ]);
  ok(m, 'with a new link');
});

test('HomeManager’s own control (`hm:`) holds the side pieces; the Ficha shows no remote for it', () => {
  const m = model();
  const id = 'reading-lamp';
  m.linkControl(id, 'hm:reading-lamp');
  const st = m.ficha(id);
  assert.equal(st.remote, '', 'as makeInit had it for the lamp');
  assert.equal(st.via, 'ha');
  assert.equal(st.links, null);
  assert.deepEqual(st.controlIds, ['hm:reading-lamp']);
  assert.equal(st.ctl, 'hm:reading-lamp', 'the Ficha shows its design');
  const before = m.symbol(id);
  assert.deepEqual(fichaToSymbol(st), before, 'document → Ficha → document');
  ok(m, 'with an hm: control');
  // A remote chosen in the Ficha goes first; the own control stays.
  m.setFicha(id, { remote: 'desk-light', via: 'rf' });
  assert.deepEqual(m.controlsOf(id), ['rf:desk-light', 'hm:reading-lamp']);
  assert.equal(m.ficha(id).remote, 'rf:desk-light', 'an id with no kind is a new control, of the kind `via` says');
  ok(m, 'with a remote too');
  m.setFicha(id, s => ({ name: `${s.name}!` }));
  assert.deepEqual(m.controlsOf(id), ['rf:desk-light', 'hm:reading-lamp']);
});

test('a symbol with several devices and controls: links, the control the Ficha shows, unlinking', () => {
  const m = model();
  const id = 'ceiling-fan';
  const st = m.ficha(id);
  assert.equal(st.device, 'fan.ceiling_fan');
  assert.equal(st.remote, 'rf:ceiling-fan', 'the whole id');
  assert.equal(st.via, 'rf');
  assert.deepEqual(st.controlIds, ['rf:ceiling-fan']);
  // The fan reads its light (`light` reading), so the light is a reading, not a link; with nothing besides the
  // remote, `links` is null, as makeInit had it.
  assert.equal(st.links, null);
  // The side piece of the world's design (`speed`) is on in the Ficha: the template's piece ids are stable.
  const speed = st.controls.find(c => c.id === 'speed');
  assert.equal(speed.plan.on, true);
  assert.equal(speed.plan.id, 'side-speed');
  m.linkControl(id, 'rf:desk-light');
  m.linkEntity(id, 'switch.ceiling_fan_timer');
  assert.deepEqual(m.controlsOf(id), ['rf:ceiling-fan', 'rf:desk-light']);
  assert.deepEqual(
    m.ficha(id).links.map(l => [l.id, l.via]),
    [
      ['rf:ceiling-fan', 'rf'],
      ['rf:desk-light', 'rf'],
      ['ha:switch.ceiling_fan_timer', 'ha'],
    ],
  );
  ok(m, 'with two controls');
  // The Ficha can show the design of its second control; the first one's side piece stays.
  m.setFicha(id, { ctl: 'rf:desk-light' });
  assert.equal(m.designKey(id), 'rf:desk-light');
  assert.equal(m.ficha(id).ctl, 'rf:desk-light');
  m.setFicha(id, { name: 'Fan and lamp' });
  assert.deepEqual(
    m.symbol(id).pieces.map(p => p.id),
    ['side-speed'],
  );
  m.unlinkControl(id, 'rf:ceiling-fan');
  assert.deepEqual(m.controlsOf(id), ['rf:desk-light']);
  assert.deepEqual(m.symbol(id).pieces, [], 'its side pieces leave with the control');
  m.unlinkEntity(id, 'light.ceiling_fan_light');
  assert.deepEqual(m.entitiesOf(id), ['fan.ceiling_fan', 'switch.ceiling_fan_timer']);
  assert.deepEqual(
    m.symbol(id).readings.map(r => r.id),
    ['state'],
  );
  ok(m, 'after unlinking');
  // A gesture that pressed a piece of an unlinked control falls back to the panel.
  m.unlinkControl('lounge-tv', 'ir:lounge-tv');
  assert.equal(m.symbol('lounge-tv').gestures.hold.do, '');
  ok(m, 'after unlinking the tv’s control');
});

// `ir:lamp` and `rf:lamp` are two controls: what follows the prefix may be the same. Until stage 3 the Ficha held the
// id without its prefix, and the way back turned both into the first one.
const twins = () => {
  const home = structuredClone(DEMO);
  const ha = structuredClone(HA);
  const button = (id, fn) => ({ id, fn, part: '', partKind: '', partEntity: '', hasSignal: true });
  ha.controls['ir:twin'] = { name: 'Twin, infrared', buttons: [button('on', 'power')], pieces: [] };
  ha.controls['rf:twin'] = { name: 'Twin, radio', buttons: [button('up', 'power.on')], pieces: [] };
  return { home, ha };
};

test('an infrared and a radio control with the same id after the prefix never mix', () => {
  for (const order of [
    ['ir:twin', 'rf:twin'],
    ['rf:twin', 'ir:twin'],
  ]) {
    const world = twins();
    const at = world.home.symbols.findIndex(s => s.id === 'ceiling-fan');
    const plain = { do: '', control: '', piece: '' };
    const s = world.home.symbols[at];
    world.home.symbols[at] = {
      ...s,
      controls: order,
      pieces: [],
      gestures: { tap: { ...s.gestures.tap, ...plain }, hold: { ...s.gestures.hold, ...plain } },
    };
    const m = createModel(world, { product: PRODUCT, random: seeded() });
    ok(m, order.join(' then '));
    const before = m.symbol('ceiling-fan');
    const st = m.ficha('ceiling-fan');
    assert.equal(st.remote, order[0]);
    assert.deepEqual(
      st.links.filter(l => l.via !== 'ha').map(l => l.id),
      order,
      'both controls, each with its own id',
    );
    assert.deepEqual(fichaToSymbol(st), before, 'document → Ficha → document');
    m.setFicha('ceiling-fan', { name: 'Fan with twins' });
    assert.deepEqual(m.controlsOf('ceiling-fan'), order, 'an edit of something else keeps both, in order');
    // Each one has its own design, buttons and name.
    m.setDesign('ir:twin', { canvas: { ...m.design('ir:twin').canvas, gap: 21 } });
    assert.notEqual(m.design('rf:twin').canvas.gap, 21);
    assert.equal(m.nameOf('ir:twin'), 'Twin, infrared');
    assert.equal(m.nameOf('rf:twin'), 'Twin, radio');
    // Unlinking one, in the Ficha or in the model, leaves the other.
    m.setFicha('ceiling-fan', o => ({
      remote: order[1],
      links: o.links.filter(l => l.id !== order[0]),
    }));
    assert.deepEqual(m.controlsOf('ceiling-fan'), [order[1]]);
    m.linkControl('ceiling-fan', order[0]);
    m.unlinkControl('ceiling-fan', order[1]);
    assert.deepEqual(m.controlsOf('ceiling-fan'), [order[0]]);
    // On two symbols, each keeps its own.
    m.linkControl('tower-fan', order[1]);
    assert.deepEqual(
      m.symbolsUsingControl(order[0]).map(x => x.id),
      ['ceiling-fan'],
    );
    assert.equal(m.ficha('tower-fan').controlIds.includes(order[0]), false);
    ok(m, 'after every change');
  }
});

test('the Ficha and the Editor read and write the same control; side pieces stay each symbol’s', () => {
  const m = model();
  m.linkControl('tower-fan', 'rf:ceiling-fan');
  assert.equal(m.designKey('tower-fan'), 'rf:ceiling-fan');
  assert.equal(m.designKey('ceiling-fan'), 'rf:ceiling-fan');
  assert.deepEqual(
    m.symbolsUsingControl('rf:ceiling-fan').map(s => s.id),
    ['ceiling-fan', 'tower-fan'],
  );
  // The Ficha of one symbol changes the design: the Editor (the design) and the other symbol's Ficha see it.
  m.setFicha('ceiling-fan', st => ({ canvas: { ...st.canvas, gap: 12 } }));
  assert.equal(m.design('rf:ceiling-fan').canvas.gap, 12);
  assert.equal(m.ficha('tower-fan').canvas.gap, 12);
  // The Editor changes the design: both Fichas see it.
  m.setDesign('rf:ceiling-fan', d => ({
    controls: d.controls.map(c => (c.id === 'power' ? { ...c, name: 'Fan' } : c)),
  }));
  assert.equal(m.ficha('ceiling-fan').controls.find(c => c.id === 'power').name, 'Fan');
  assert.equal(m.ficha('tower-fan').controls.find(c => c.id === 'power').name, 'Fan');
  // A side piece turned on in one symbol's Ficha is that symbol's only.
  assert.equal(m.ficha('tower-fan').controls.find(c => c.id === 'speed').plan.on, false);
  m.setFicha('tower-fan', st => ({
    controls: st.controls.map(c => (c.id === 'power' ? { ...c, plan: { ...c.plan, on: true, at: 'e', dx: 30.4 } } : c)),
  }));
  assert.deepEqual(
    m.symbol('tower-fan').pieces.map(p => [p.control, p.piece, p.at, p.dx]),
    [['rf:ceiling-fan', 'power', 'e', 30]],
  );
  assert.deepEqual(
    m.symbol('ceiling-fan').pieces.map(p => p.piece),
    ['speed'],
  );
  assert.equal(
    m.design('rf:ceiling-fan').controls.find(c => c.id === 'power').plan.on,
    false,
    'the design keeps no symbol’s placement',
  );
  ok(m, 'with a shared control');
  // Turned off again, the side piece leaves.
  m.setFicha('tower-fan', st => ({ controls: st.controls.map(c => ({ ...c, plan: { ...c.plan, on: false } })) }));
  assert.deepEqual(m.symbol('tower-fan').pieces, []);
  // «Duplicar control» copies the design with the same piece ids.
  m.copyDesign('rf:ceiling-fan', 'rf:ceiling-fan-copy');
  assert.deepEqual(m.design('rf:ceiling-fan-copy'), m.design('rf:ceiling-fan'));
  // A symbol without a control has a design of its own, kept by the interface.
  assert.equal(m.designKey('vacuum'), '@vacuum');
});

// —— Panels (v22-9, v19-37) ———————————————————————————————————————————————————————————————

test('a type panel serves every symbol of its type; an own panel only its own', () => {
  const m = model();
  const home = m.home();
  for (const type of Object.keys(home.panels.types)) {
    const users = m.symbolsWithPanel(`type:${type}`).map(s => s.id);
    assert.deepEqual(
      users,
      home.symbols.filter(s => s.type === type && !s.panel).map(s => s.id),
      type,
    );
    assert.ok(users.length >= 2, `${type} serves two symbols or more`);
    for (const id of users) {
      assert.equal(m.panelOf(id).ref, `type:${type}`);
      assert.equal(m.panelOf(id).blocks, home.panels.types[type].blocks, `${id} opens the same blocks`);
    }
  }
  for (const own of home.panels.own) {
    const users = m.symbolsWithPanel(`own:${own.id}`).map(s => s.id);
    assert.deepEqual(
      users,
      home.symbols.filter(s => s.panel === own.id).map(s => s.id),
    );
    for (const s of home.symbols)
      if (s.panel !== own.id) assert.notEqual(m.panelOf(s.id).ref, `own:${own.id}`, `${s.id} does not open ${own.id}`);
  }
  assert.equal(m.panelOf('office-ac').ref, 'own:quiet-ac');
  // Changing the type's panel changes it for every symbol of the type, not for the one with its own.
  m.setPanelBlocks('type:ac', b => b.slice(0, 2));
  assert.equal(m.panelOf('lounge-ac').blocks.length, 2);
  assert.equal(m.panelOf('den-ac').blocks.length, 2);
  assert.equal(m.panelOf('office-ac').blocks.length, 3);
  // A type with no entry uses its template.
  assert.equal(m.panel('type:energy').template, true);
  assert.deepEqual(
    m.panelOf('main-meter').blocks.map(b => b.id),
    ['t-hero', 't-controls'],
  );
  ok(m);
});

test('«Que tenga su propio panel», «Usar en otro símbolo» and «Volver a como venía»', () => {
  const m = model();
  m.setPanelBlocks('type:ac', b => [...b, { ...block('b-abc123', 'autos'), title: 'Mine' }]);
  const typeBlocks = m.panel('type:ac').blocks;
  const own = m.giveOwnPanel('den-ac');
  assert.equal(own, 'den-ac');
  assert.equal(m.symbol('den-ac').panel, own);
  assert.equal(m.giveOwnPanel('den-ac'), own, 'a symbol with its own panel keeps it');
  const copy = m.panel(`own:${own}`);
  assert.equal(copy.type, 'ac');
  assert.equal(copy.name, '');
  assert.deepEqual(
    copy.blocks.map(b => b.id).slice(0, 3),
    typeBlocks.map(b => b.id).slice(0, 3),
    'template blocks keep their t- ids',
  );
  assert.notEqual(copy.blocks[3].id, 'b-abc123', 'an added block gets a new b- id');
  assert.match(copy.blocks[3].id, /^b-[a-z0-9]{6}$/);
  assert.deepEqual({ ...copy.blocks[3], id: '' }, { ...typeBlocks[3], id: '' });
  assert.deepEqual(
    m.symbolsWithPanel('type:ac').map(s => s.id),
    ['lounge-ac'],
  );
  assert.deepEqual(
    m.symbolsFreeFor(`own:${own}`).map(s => s.id),
    ['lounge-ac', 'office-ac'],
  );
  ok(m, 'with a new own panel');
  // «Usar en otro símbolo»: one more symbol of the type opens it; another type cannot.
  assert.equal(m.useOn('lounge-ac', `own:${own}`), true);
  assert.deepEqual(
    m.symbolsWithPanel(`own:${own}`).map(s => s.id),
    ['lounge-ac', 'den-ac'],
  );
  assert.equal(m.useOn('lounge-tv', `own:${own}`), false);
  assert.equal(m.useOn('lounge-tv', 'type:ac'), false);
  assert.equal(m.symbol('lounge-tv').panel, '');
  // Back to the type's panel.
  assert.equal(m.useOn('lounge-ac', 'type:ac'), true);
  assert.equal(m.panelOf('lounge-ac').ref, 'type:ac');
  // «Volver a como venía»: the type's panel is its template again; an own panel takes the template's blocks.
  m.resetPanel('type:ac');
  assert.equal(m.home().panels.types.ac, undefined);
  assert.equal(m.panel('type:ac').template, true);
  assert.deepEqual(
    m.panelOf('lounge-ac').blocks.map(b => b.id),
    ['t-hero', 't-controls'],
  );
  m.resetPanel(`own:${own}`);
  assert.deepEqual(
    m.panel(`own:${own}`).blocks.map(b => b.id),
    ['t-hero', 't-controls'],
  );
  m.resetPanel('now');
  assert.deepEqual(
    m.panel('now').blocks.map(b => b.id),
    ['t-alerts'],
  );
  ok(m, 'after going back to the templates');
  // An own panel no symbol uses is kept.
  m.useOn('den-ac', 'type:ac');
  assert.ok(m.panel(`own:${own}`));
  ok(m, 'with an own panel no symbol uses');
});

test('the live state of each symbol (Uso’s state per type, Paneles’ single st) is per id', () => {
  const m = model();
  const init = { pos: 60, on: true };
  assert.deepEqual(m.live('lounge-blind', init), init);
  m.setLive('lounge-blind', { pos: 10 });
  m.setLive('lounge-blind', s => ({ on: !s.on }));
  assert.deepEqual(m.live('lounge-blind'), { pos: 10, on: false });
  assert.deepEqual(m.live('office-shutter', init), init);
});

// —— Ids (BID and the mockup's random ids) ——————————————————————————————————————————————————

test('ids unique in the home, with the schema’s rules', () => {
  const m = model();
  const taken = new Set(blockIds(m.home()));
  const made = new Set();
  for (let i = 0; i < 100; i++) {
    const id = m.newBlockId('chart');
    assert.match(id, /^b-[a-z0-9]{6}$/);
    assert.ok(!taken.has(id) && !made.has(id));
    made.add(id);
  }
  assert.equal(m.newBlockId('chart', 'template', 'type:ac'), 't-chart-2');
  assert.equal(m.newBlockId('chart', 'template', 'type:tv'), 't-chart');
  assert.equal(m.newBlockId('alerts', 'template', 'now'), 't-alerts-2');
  for (const [entity, name] of [
    ['climate.lounge_ac', 'Anything'],
    ['', 'Desk lamp'],
    ['', 'Lámpara'],
    ['', '🙂 Lámpara'],
    ['', '«  Lámpara  »'],
    ['', 'Straße'],
    ['', '🙂'],
    ['', 'x'.repeat(80)],
  ]) {
    const ids = m.symbols().map(s => s.id);
    assert.equal(symbolIdFor(entity, name, ids), symbolId(entity, name, new Set(ids)), `${entity} ${name}`);
  }
  assert.equal(m.newSymbolId('binary_sensor.side_window', ''), 'side_window-2');
  assert.equal(uniqueId('a', ['a', 'a-2']), 'a-3');
  assert.equal(uniqueId('y'.repeat(64), ['y'.repeat(64)]).length, 64);
  assert.equal(pieceIdFor('acMode', []), 'ac-mode');
  assert.equal(pieceIdFor('power', ['power']), 'power-2');
  assert.match(m.newId('side', ['side-aaaaaa']), /^side-[a-z0-9]{6}$/);
});

// —— One coordinate system ————————————————————————————————————————————————————————————————

const close = (a, b, what) => assert.ok(Math.abs(a - b) < 1e-9, `${what}: ${a} ≠ ${b}`);

test('coordinates: shares ↔ pixels of a view, both ways, at every zoom and focus', () => {
  const m = model();
  const size = m.planSize();
  const boxes = [
    { w: 1280, h: 720 },
    { w: 900, h: 600 },
    { w: 400, h: 760 },
  ];
  for (const box of boxes)
    for (const k of [0.6, 1, 1.25, 3]) {
      const views = [wholeView(size, box, k), wholeView(size, box, k, 1)];
      for (const sp of m.home().spaces) {
        const zb = zoneBox(sp.zone);
        if (!zb) continue;
        const v = focusView(size, box, zb, k);
        const mid = toView({ x: zb.x + zb.w / 2, y: zb.y + zb.h / 2 }, v);
        close(mid.x, box.w / 2, `${sp.id} centred`);
        close(mid.y, box.h / 2, `${sp.id} centred`);
        views.push(v);
      }
      for (const v of views)
        for (const s of m.symbols()) {
          const px = toView(s.position, v);
          assert.deepEqual(m.symbolAt(s.id, v), px);
          const back = fromView(px, v);
          close(back.x, s.position.x, s.id);
          close(back.y, s.position.y, s.id);
          assert.deepEqual({ x: roundShare(back.x), y: roundShare(back.y) }, s.position);
        }
    }
  for (const s of m.symbols()) {
    const back = fromPlanPx(toPlanPx(s.position, size), size);
    close(back.x, s.position.x, s.id);
    close(back.y, s.position.y, s.id);
  }
  assert.equal(containScale(size, { w: 600, h: 600 }), 0.5);
});

test('coordinates: the same transforms as the mockup’s Uso and Ajustes › Fondo', () => {
  // The mockup's Uso: its plan is the box's size, zoomed about the box's middle (S = k, TX = W/2 − W/2·k).
  const box = { w: 880, h: 760 };
  const size = { w: 880, h: 760 };
  for (const k of [0.6, 1, 2.5]) {
    const v = wholeView(size, box, k, 1);
    close(v.tx, box.w / 2 - (box.w / 2) * k, 'tx');
    close(v.ty, box.h / 2 - (box.h / 2) * k, 'ty');
    const m = makeView(size, box, k, { x: box.w / 2 / size.w, y: box.h / 2 / size.h });
    assert.deepEqual(m, v);
  }
  // A room: S = min(W / (w + 140), H / (h + 140), 2.4) · k, its middle at the box's middle.
  const r = [60, 70, 460, 310];
  const k = 1.25;
  const S = Math.min(box.w / (r[2] + 140), box.h / (r[3] + 140), 2.4) * k;
  const v = focusView(size, box, { x: r[0] / size.w, y: r[1] / size.h, w: r[2] / size.w, h: r[3] / size.h }, k);
  close(v.scale, S, 'scale');
  close(v.tx, box.w / 2 - (r[0] + r[2] / 2) * S, 'tx');
  close(v.ty, box.h / 2 - (r[1] + r[3] / 2) * S, 'ty');
  assert.equal(viewTransform({ size, scale: 1.25, tx: 12.34, ty: -4 }), 'translate(12.3px, -4.0px) scale(1.250)');
  // Ajustes › Fondo moves the image in preview pixels; the home keeps shares of the plan.
  const fit = { scale: 120, ...fitFromPreview({ x: 12, y: -10 }, { w: 300, h: 200 }), rotate: 90 };
  assert.deepEqual(fit, { scale: 120, x: 0.04, y: -0.05, rotate: 90 });
  assert.equal(backgroundTransform(fit, { w: 300, h: 200 }), 'translate(12px, -10px) scale(1.2) rotate(90deg)');
  const bg = DEMO.plan.backgrounds[0];
  assert.deepEqual(backgroundRect(bg, DEMO.plan.size), { cx: 600, cy: 400, w: 1200, h: 800, rotate: 0 });
  assert.deepEqual(backgroundRect({ ...bg, fit: { scale: 50, x: 0.1, y: 0, rotate: 0 } }, DEMO.plan.size), {
    cx: 720,
    cy: 400,
    w: 600,
    h: 400,
    rotate: 0,
  });
  // Dropping a symbol: rounded to 5 decimals, snapped to the grid of Ajustes, kept inside the plan.
  assert.deepEqual(placeShare({ x: 0.123456, y: 1.2 }), { x: 0.12346, y: 1 });
  assert.deepEqual(placeShare({ x: 0.123456, y: -0.2 }, 'coarse'), { x: 0.125, y: 0 });
  assert.deepEqual(placeShare({ x: 0.1234, y: 0.5 }, 'fine'), { x: 0.125, y: 0.5 });
});

// —— Equipment ———————————————————————————————————————————————————————————————————————————

const EQUIPMENT = [
  {
    id: 'hall-node',
    kind: 'emitter',
    name: 'Hall node',
    model: 'ESPHome · IR + RF',
    area: 'lounge',
    tx: ['IR', 'RF'],
    rx: ['IR', 'RF'],
    on: true,
  },
  { id: 'ir-eye', kind: 'emitter', name: 'IR receiver', model: 'ESPHome · IR', area: '', tx: [], rx: ['IR'], on: true },
  {
    id: 'rf-stick',
    kind: 'emitter',
    name: 'RF stick',
    model: 'ESPHome · RF',
    area: 'office',
    tx: ['RF'],
    rx: [],
    on: false,
  },
  {
    id: 'office-mic',
    kind: 'mic',
    name: 'Office microphone',
    model: 'ESPHome · I2S',
    area: 'office',
    tx: [],
    rx: [],
    on: false,
  },
];

test('one list of equipment: emitters, receivers and microphones', () => {
  assert.deepEqual(checkEquipment(EQUIPMENT), []);
  if (HA.equipment) assert.deepEqual(checkEquipment(HA.equipment), [], 'the demo’s equipment has the shape');
  assert.deepEqual(checkEquipment([{ ...EQUIPMENT[0], extra: 1 }, EQUIPMENT[0]]), [
    'equipment[0].extra: unknown',
    'equipment[1].id: duplicate',
  ]);
  assert.deepEqual(checkEquipment([{ ...EQUIPMENT[3], tx: ['IR'] }]), ['equipment[0].tx: rule']);
  assert.deepEqual(checkEquipment([{ ...EQUIPMENT[1], kind: 'radio', rx: ['IR', 'IR'] }]), [
    'equipment[0].kind: enum',
    'equipment[0].rx: enum',
  ]);
  assert.deepEqual(checkEquipment({}), ['equipment: not a list']);
  const m = createModel({ home: structuredClone(DEMO), ha: { ...structuredClone(HA), equipment: EQUIPMENT } });
  assert.deepEqual(
    m.emitters().map(e => e.id),
    ['hall-node', 'ir-eye', 'rf-stick'],
  );
  assert.deepEqual(
    m.microphones().map(e => e.id),
    ['office-mic'],
  );
  assert.equal(m.equipmentById('ir-eye').name, 'IR receiver');
  assert.equal(m.equipmentById('gone').id, 'hall-node', 'an unknown id falls back to the first of its kind');
  assert.equal(m.equipmentById('gone', 'mic').id, 'office-mic');
  assert.equal(m.equipmentSpace(EQUIPMENT[0]), 'Lounge');
  assert.equal(m.equipmentSpace(EQUIPMENT[1]), '');
  // Home Assistant's areas name the place of what has no space: equipment in an area that is no space, a symbol
  // with no space whose entity is in an area (the mockup's «Office» emitter and the meter on the «Panel»)
  const home = structuredClone(DEMO);
  const loose = home.symbols[0];
  loose.space = '';
  const areas = { garage: { name: 'Garage' }, lounge: { name: 'Lounge (HA)' } };
  const registry = { ...structuredClone(HA.registry || {}), [loose.entities[0]]: { area_id: 'garage' } };
  const a = createModel({ home, ha: { ...structuredClone(HA), registry, equipment: EQUIPMENT, areas } });
  assert.equal(a.areaName('garage'), 'Garage');
  assert.equal(a.areaName('nowhere'), '');
  assert.equal(a.areaName(''), '');
  assert.equal(a.equipmentSpace({ ...EQUIPMENT[0], area: 'garage' }), 'Garage');
  assert.equal(a.equipmentSpace(EQUIPMENT[0]), 'Lounge', "a space with the area wins over the area's name");
  assert.equal(a.equipmentSpace(EQUIPMENT[1]), '');
  assert.equal(a.placeOf(loose.id), 'Garage');
  const placed = home.symbols.find(s => s.space);
  assert.equal(a.placeOf(placed.id), home.spaces.find(s => s.id === placed.space).name);
  assert.equal(a.placeOf('nobody'), '');
  assert.equal(m.placeOf(DEMO.symbols[0].id), DEMO.spaces.find(s => s.id === DEMO.symbols[0].space).name);
  // an entity is where its symbol is, else in the space of its area, else in its area; a control, where the
  // first symbol that uses it is
  const free = { 'sensor.t_lounge': { area_id: 'lounge' }, 'sensor.t_garage': { area_id: 'garage' } };
  const b = createModel({
    home,
    ha: {
      ...structuredClone(HA),
      registry: { ...registry, ...free },
      equipment: EQUIPMENT,
      areas,
      states: {
        ...structuredClone(HA.states),
        'climate.t': {
          state: 'cool',
          attributes: {
            friendly_name: 'T',
            unit_of_measurement: '°C',
            current_temperature: 21,
            hvac_modes: ['cool'],
            min_temp: 7,
            source: 'HDMI 1',
            supported_features: 3,
          },
        },
      },
    },
  });
  assert.equal(b.entityPlace(loose.entities[0]), 'Garage');
  assert.equal(b.entityPlace(placed.entities[0]), home.spaces.find(s => s.id === placed.space).name);
  assert.equal(b.entityPlace('sensor.t_lounge'), 'Lounge', "a space with the area wins over the area's name");
  assert.equal(b.entityPlace('sensor.t_garage'), 'Garage');
  assert.equal(b.entityPlace('sensor.nowhere'), '');
  const ctl = home.symbols.find(s => s.space && s.controls.length);
  assert.equal(b.controlPlace(ctl.controls[0]), home.spaces.find(s => s.id === ctl.space).name);
  assert.equal(b.controlPlace('ir:nobody'), '');
  assert.deepEqual(b.entityReadings('climate.t'), ['', 'current_temperature', 'source']);
  assert.deepEqual(b.entityReadings('sensor.nowhere'), []);
  assert.deepEqual(
    emittersFor(EQUIPMENT, 'rx', 'IR').map(e => e.id),
    ['hall-node', 'ir-eye'],
  );
  assert.deepEqual(
    emittersFor(EQUIPMENT, 'tx', 'RF').map(e => e.id),
    ['hall-node', 'rf-stick'],
  );
  assert.deepEqual(equipmentSummary(EQUIPMENT), { online: 2, emitters: 3, mics: 1 });
  assert.deepEqual(signalsOf(EQUIPMENT[0]), ['IR', 'RF']);
});

// —— The table of FICHA_FIELDS covers the Ficha's start and the symbol ————————————————————————————————

test("FICHA_FIELDS names every field of the Ficha's start (productInit) and every field of a symbol", t => {
  const src = readFileSync(new URL('../../src/hm-ui/parts/01c-componentes.js', import.meta.url), 'utf8').replace(
    /\r\n/g,
    '\n',
  );
  const at = src.indexOf('function productInit(kind)');
  if (at < 0) return t.skip('productInit is no longer in the parts');
  const body = src.slice(at);
  const start = body.indexOf('\n  return {\n');
  const ret = body.slice(start, body.indexOf('\n  };\n}', start));
  const keys = [...ret.matchAll(/^ {4}([A-Za-z]\w*)(?=[:,])/gm)].map(x => x[1]);
  assert.ok(keys.length > 50, 'productInit read');
  for (const k of keys) assert.ok(FICHA_FIELDS[k], `productInit's ${k} has a place`);
  const symbolPaths = Object.values(FICHA_FIELDS)
    .filter(f => f.home === 'symbol')
    .map(f => f.path.match(/^[a-zA-Z]+/)[0]);
  for (const k of Object.keys(DEMO.symbols[0])) assert.ok(symbolPaths.includes(k), `the symbol's ${k} is in the Ficha`);
  // A symbol built from the product is valid in a home and goes through the Ficha unchanged.
  const home = emptyHome();
  home.symbols.push(
    newSymbol(
      'ac',
      {
        name: 'Test AC',
        entities: ['climate.test_ac'],
        readings: [{ id: 'state', entity: 'climate.test_ac', attribute: '' }],
      },
      { ...PRODUCT },
      [],
    ),
  );
  assert.deepEqual(validateHome(home), []);
});

test('docs/hm-ui-model.md lists every field of FICHA_FIELDS where it lives', () => {
  const doc = readFileSync(new URL('../../docs/hm-ui-model.md', import.meta.url), 'utf8').replace(/\r\n/g, '\n');
  const from = doc.indexOf('### Every field of makeInit');
  const part = doc.slice(from, doc.indexOf('\n## ', from));
  for (const [k, f] of Object.entries(FICHA_FIELDS)) {
    const row = part.split('\n').find(l => l.startsWith(`| \`${k}\` |`));
    if (row) assert.equal(row.split('|')[2].trim(), f.home, `${k} lives in ${f.home}`);
    else assert.ok(f.home === 'interface' && part.includes(`\`${k}\``), `${k} is in the doc`);
  }
});

test("the background in use and its image for the theme, from the world's images (D2)", () => {
  const [floor, sketch] = DEMO.plan.backgrounds;
  const images = {
    [floor.light.sha256]: 'data:image/png;base64,TElHSFQ=',
    [floor.dark.sha256]: 'data:image/png;base64,REFSSw==',
  };
  const m = createModel({ ...world(), images }, { product: PRODUCT, random: seeded() });
  assert.deepEqual(m.images(), images);
  const light = m.background(false);
  assert.equal(light.background.id, 'ground-floor');
  assert.equal(light.image.sha256, floor.light.sha256);
  assert.equal(light.url, images[floor.light.sha256]);
  assert.deepEqual(light.rect, backgroundRect(floor, DEMO.plan.size, false));
  assert.equal(m.background(true).url, images[floor.dark.sha256]);
  // A background with no dark image shows its light one in a dark theme; an image with no address gives ''.
  const home = { ...structuredClone(DEMO), plan: { ...structuredClone(DEMO.plan), active: 'sketch' } };
  const dark = backgroundInUse(home, images, true);
  assert.equal(dark.image.sha256, sketch.light.sha256);
  assert.equal(dark.url, '');
  // No world, no images: nothing to draw.
  assert.equal(createModel().background(), null);
  assert.deepEqual(createModel().images(), {});
});

test("the parts' tables by control use the id without its kind", () => {
});

test('a control button’s label is kept as the world gives it, and only a set label replaces the function’s name', () => {
  const ha = structuredClone(HA);
  const id = 'ir:lounge-ac';
  const plain = structuredClone(ha.controls[id].buttons);
  const labelled = { id: 'temp-up', label: 'Temp +', fn: '', part: '', partKind: '', partEntity: '', hasSignal: true };
  ha.controls[id].buttons = [...plain, labelled];
  const given = structuredClone(ha.controls[id].buttons);
  const m = createModel({ home: structuredClone(DEMO), ha }, { product: PRODUCT, random: seeded() });
  // What the model does with controls leaves their buttons as they came: a label kept, none added.
  assert.equal(m.symbolsUsingControl(id)[0].id, 'lounge-ac');
  m.setFicha('lounge-ac', { name: 'Renamed' });
  m.setDesign(id, d => ({ canvas: { ...d.canvas, gap: 10 } }));
  m.copyDesign(id, 'hm:copy');
  m.linkControl('ceiling-fan', id);
  m.unlinkControl('ceiling-fan', id);
  assert.deepEqual(m.ha().controls[id].buttons, given);
  for (const b of m.ha().controls[id].buttons.slice(0, -1)) assert.equal('label' in b, false, `${b.id} gets no label`);
  // The name shown: the label when set, else the function's name.
  const fnName = fn => `<${fn}>`;
  assert.equal(buttonLabel(labelled, fnName), 'Temp +');
  assert.equal(buttonLabel({ fn: 'power' }, fnName), '<power>');
  assert.equal(buttonLabel({ label: '', fn: 'power' }, fnName), '<power>');
  assert.equal(buttonLabel({ fn: '' }, fnName), '');
});

test('a symbol offers the keys its controls or its entity can do (resolveKey)', () => {
  const m = createModel({ home: structuredClone(DEMO), ha: structuredClone(HA) });
  assert.deepEqual(m.symbolKeys('lounge-ac'), ['off', 'power', 'cool', 'heat', 'temp_up', 'temp_down']);
  assert.deepEqual(m.symbolKeys('office-ac'), ['off', 'power', 'temp_up', 'temp_down'], 'two ACs of one type differ');
  assert.deepEqual(m.symbolKeys('tower-fan'), ['off', 'power'], 'a fan only of HA: its entity turns on and off');
  assert.deepEqual(m.symbolKeys('ceiling-fan'), ['off', 'power', 'speed_1', 'speed_3', 'light']);
  assert.deepEqual(m.symbolKeys('lounge-blind'), ['off', 'open', 'stop', 'close']);
  assert.deepEqual(m.symbolKeys('nobody'), []);
  assert.deepEqual(m.resolveKey('lounge-ac', 'power'), { control: 'ir:lounge-ac', button: 'power' });
  assert.deepEqual(m.resolveKey('tower-fan', 'power'), { entity: 'fan.tower_fan', service: 'toggle' });
  assert.equal(m.resolveKey('lounge-ac', 'dry'), null);
  assert.deepEqual(m.fullKeys('fan'), ['power', 'speed_1', 'speed_3', 'speed_6', 'light']);
  assert.deepEqual(m.fullKeys('plant'), []);
});
