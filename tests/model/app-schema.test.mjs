// The home document of the new program: validateHome over tests/fixtures/app-schema/ and world-demo.json.
// tests/integration/test_app_validation.py runs the Python validator over the same files and expects
// the same problems, so both validators agree on every fixture.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  LIMITS,
  SCHEMA_VERSION,
  SYMBOL_TYPES,
  SYMBOL_TYPE_IDS,
  FIELD_DEFAULTS,
  VOCABULARIES,
  designButtonIds,
  homeBytes,
  proposeSymbolType,
  resolveKey,
  validateHome,
  withDefaults,
} from '../../.work/hm-ui/model/schema.js';
import { sizeHome } from '../fixtures/app-schema/make.mjs';

const read = rel => JSON.parse(readFileSync(new URL(`../fixtures/${rel}`, import.meta.url), 'utf8'));
const BASES = {
  minimal: 'app-schema/valid/minimal.json',
  size: 'app-schema/valid/size.json',
  'world-demo': 'world-demo.json',
};
const CASES = read('app-schema/cases.json');
const SHARED = read('app-schema/limits.json');

const found = problems => problems.map(p => [p.path, p.code]).sort((a, b) => (a.join(' ') < b.join(' ') ? -1 : 1));
const sorted = expect => [...expect].sort((a, b) => (a.join(' ') < b.join(' ') ? -1 : 1));

/**
 * The `zones` edit: every space gets `rings` rings of `points` points, and spaces are added up to `spaces`,
 * to measure the biggest zones the limits allow. Shares have 5 decimals, as the interface writes them;
 * test_app_validation.py builds the same numbers.
 */
function fillZones(doc, { spaces, rings, points }) {
  const share = n => (10000 + (n % 89990)) / 100000;
  for (let i = doc.spaces.length; i < spaces; i++)
    doc.spaces.push({ id: `extra-${i + 1}`, name: `Extra ${i + 1}`, icon: 'room', zone: null, area: '' });
  doc.spaces.forEach((s, i) => {
    s.zone = Array.from({ length: rings }, (_, r) =>
      Array.from({ length: points }, (_, j) => [share(i * 997 + r * 131 + j * 17), share(i * 593 + r * 71 + j * 29)]),
    );
  });
}

/** The parent of the last key of `path`, walking from `doc`. */
const parentOf = (doc, path) => path.slice(0, -1).reduce((o, k) => o[k], doc);

function build(c) {
  if ('doc' in c) return c.doc;
  const doc = read(BASES[c.base]);
  for (const e of c.edits || []) {
    if ('set' in e) {
      const o = parentOf(doc, e.set);
      const key = e.set.at(-1);
      // defineProperty so a key such as __proto__ becomes a field, as JSON.parse would make it
      Object.defineProperty(o, key, { value: e.value, enumerable: true, writable: true, configurable: true });
    } else if ('delete' in e) {
      const o = parentOf(doc, e.delete);
      const key = e.delete.at(-1);
      if (Array.isArray(o)) o.splice(key, 1);
      else delete o[key];
    } else if ('push' in e) {
      parentOf(doc, [...e.push, 0]).push(e.value);
    } else if ('zones' in e) {
      fillZones(doc, e.zones);
    } else throw new Error(`unknown edit in ${c.name}`);
  }
  if (c.pad) doc.padding = 'x'.repeat(c.pad);
  return c.defaults ? withDefaults(doc) : doc;
}

test('the valid fixtures have no problems', () => {
  for (const [name, rel] of Object.entries(BASES)) assert.deepEqual(validateHome(read(rel)), [], name);
});

test('every case gives exactly the problems it names', () => {
  const names = new Set();
  for (const c of CASES) {
    assert.ok(!names.has(c.name), `case named twice: ${c.name}`);
    names.add(c.name);
    const problems = validateHome(build(c));
    assert.deepEqual(found(problems), sorted(c.expect), c.name);
    for (const p of problems) assert.ok(typeof p.message === 'string' && p.message.length > 0, `${c.name}: ${p.path}`);
  }
});

test('the validator never throws', () => {
  const circular = read(BASES.minimal);
  circular.spaces.push({ self: circular });
  for (const doc of [null, undefined, 42, 'home', true, [], circular])
    assert.deepEqual(found(validateHome(doc)), [['', 'type']], String(doc));
  assert.deepEqual(
    found(validateHome({})),
    [['schemaVersion', 'required']]
      .concat(
        [
          'id',
          'name',
          'plan',
          'spaces',
          'symbols',
          'panels',
          'alerts',
          'automationsInNow',
          'settings',
        ].map(k => [k, 'required']),
      )
      .sort((a, b) => (a.join(' ') < b.join(' ') ? -1 : 1)),
  );
});

test('the limits and lists match the shared copy the Python validator reads', () => {
  assert.equal(SHARED.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(SHARED.limits, { ...LIMITS });
  assert.deepEqual(SHARED.defaults, JSON.parse(JSON.stringify(FIELD_DEFAULTS)));
  assert.deepEqual(SHARED.vocabularies, JSON.parse(JSON.stringify(VOCABULARIES)));
  assert.deepEqual(Object.keys(SYMBOL_TYPES), [...SYMBOL_TYPE_IDS]);
});

test('the size fixture is what make.mjs builds and stays well under the limit', () => {
  const doc = read(BASES.size);
  assert.deepEqual(doc, sizeHome());
  assert.equal(doc.spaces.length, 25);
  assert.equal(doc.symbols.length, 40);
  assert.equal(doc.panels.own.length, 10);
  assert.ok(homeBytes(doc) < LIMITS.homeBytes / 8, `size home is ${homeBytes(doc)} bytes`);
});

test('the demo home has two symbols of each full type and some of the others', () => {
  const doc = read(BASES['world-demo']);
  const count = type => doc.symbols.filter(s => s.type === type).length;
  for (const type of ['ac', 'tv', 'light', 'fan', 'robot', 'cover']) assert.equal(count(type), 2, type);
  assert.ok(doc.symbols.some(s => !['ac', 'tv', 'light', 'fan', 'robot', 'cover'].includes(s.type)));
  assert.ok(doc.spaces.length >= 3);
  assert.equal(doc.plan.backgrounds.length, 2);
  assert.ok(doc.panels.own.length >= 2);
  assert.ok(doc.alerts.rules.length > 0);
});

test('Agregar aparato proposes a type from the entities, controlled ones first', () => {
  const e = (entity_id, device_class) => ({ entity_id, device_class });
  assert.equal(proposeSymbolType([e('sensor.t', 'temperature'), e('climate.unit')]), 'ac');
  assert.equal(proposeSymbolType([e('media_player.screen', 'tv')]), 'tv');
  assert.equal(proposeSymbolType([e('remote.box')]), 'tv');
  assert.equal(proposeSymbolType([e('fan.unit'), e('sensor.pm', 'pm25')]), 'purifier');
  assert.equal(proposeSymbolType([e('fan.unit'), e('air_quality.unit')]), 'purifier');
  assert.equal(proposeSymbolType([e('fan.unit')]), 'fan');
  assert.equal(proposeSymbolType([e('light.unit'), e('sensor.p', 'power')]), 'light');
  assert.equal(proposeSymbolType([e('vacuum.unit')]), 'robot');
  assert.equal(proposeSymbolType([e('cover.unit')]), 'cover');
  assert.equal(proposeSymbolType([e('switch.unit'), e('sensor.p', 'power')]), 'custom');
  assert.equal(proposeSymbolType([e('sensor.m', 'moisture')]), 'plant');
  assert.equal(proposeSymbolType([e('binary_sensor.d', 'door')]), 'door');
  assert.equal(proposeSymbolType([e('sensor.h', 'humidity')]), 'climate');
  assert.equal(proposeSymbolType([e('sensor.e', 'energy')]), 'energy');
  assert.equal(proposeSymbolType([e('sensor.x')]), 'custom');
  assert.equal(proposeSymbolType([]), 'custom');
});

test('a control design names its buttons once each', () => {
  const design = {
    pieces: [
      { id: 'power', fn: 'toggle', buttons: ['power_on', 'power_off'], holdButton: '', sequence: [] },
      { id: 'temp', fn: 'stepper', buttons: ['temp_up', 'temp_down'], holdButton: 'temp_up', sequence: [] },
      {
        id: 'night',
        fn: 'sequence',
        buttons: [],
        holdButton: '',
        sequence: [{ button: 'power_on' }, { wait: 500 }, { button: 'mode_night' }],
      },
      { id: 'blank', fn: 'action', buttons: [''], holdButton: '', sequence: [] },
    ],
  };
  assert.deepEqual(designButtonIds(design), ['power_on', 'power_off', 'temp_up', 'temp_down', 'mode_night']);
});

test('withDefaults fills a copy and never throws', () => {
  const doc = read(BASES['world-demo']);
  delete doc.panels.own[0].name;
  delete doc.panels.types.ac.blocks[0].win;
  const before = JSON.stringify(doc);
  const filled = withDefaults(doc);
  assert.equal(JSON.stringify(doc), before);
  assert.equal(filled.panels.own[0].name, '');
  assert.equal(filled.panels.types.ac.blocks[0].win, 'roller');
  assert.deepEqual(validateHome(filled), []);
  for (const odd of [null, undefined, 42, 'home', [], {}, { panels: [] }, { panels: { now: 1, types: [], own: {} } }])
    assert.deepEqual(withDefaults(odd), odd);
  assert.deepEqual(withDefaults({ panels: { own: [null, { blocks: [1, { type: 'hero' }] }] } }), {
    panels: { own: [null, { name: '', blocks: [1, { type: 'hero', ...FIELD_DEFAULTS.blocks.hero }] }] },
  });
});

// —— world-demo-ha.json: the invented HA the demo home lives in ——

const HA = read('world-demo-ha.json');
const buttonsOf = control => HA.controls[control]?.buttons;

test('every entity and control the demo home names is in its HA', () => {
  const doc = read(BASES['world-demo']);
  const missing = [];
  const walk = (v, key, path) => {
    if (Array.isArray(v)) {
      if (key === 'entities' || key === 'automationsInNow')
        v.forEach((x, i) => HA.states[x] || missing.push(`${path}[${i}] ${x}`));
      if (key === 'controls') v.forEach((x, i) => HA.controls[x] || missing.push(`${path}[${i}] ${x}`));
      v.forEach((x, i) => walk(x, '', `${path}[${i}]`));
    } else if (v && typeof v === 'object') {
      for (const [k, x] of Object.entries(v)) {
        if ((k === 'entity' || k === 'sensor') && x && !HA.states[x]) missing.push(`${path}.${k} ${x}`);
        if (k === 'attribute' && x && !(x in (HA.states[v.entity]?.attributes || {}))) missing.push(`${path}.${k} ${x}`);
        if (k === 'control' && x && !HA.controls[x]) missing.push(`${path}.${k} ${x}`);
        if (k === 'piece' && x && !HA.controls[v.control]?.pieces.includes(x)) missing.push(`${path}.${k} ${x}`);
        walk(x, k, `${path}.${k}`);
      }
    }
  };
  walk(doc, '', '');
  assert.deepEqual(missing, []);
});

test('a type panel serves every symbol of its type: its keys and readings resolve per symbol', () => {
  const doc = read(BASES['world-demo']);
  const readingOf = (symbol, id) => {
    const r = symbol.readings.find(x => x.id === id);
    if (!r) return null;
    const state = HA.states[r.entity];
    assert.ok(state && (r.attribute === '' || r.attribute in state.attributes), `${symbol.id} ${id}`);
    return r;
  };
  const sourcesOf = b =>
    [b.source, b.read, ...(b.items || []).flatMap(x => [x.source, x.sub])].filter(x => x && 'reading' in x);
  const keysOf = b => [
    ...(b.type === 'controls' && b.control === '' ? b.keys || [] : []),
    ...(b.type === 'timers' ? b.shortcuts.filter(t => t.action.do === 'key').map(t => t.action.key) : []),
  ];
  const leftOut = [];
  const resolved = {};
  for (const [type, panel] of Object.entries(doc.panels.types))
    for (const symbol of doc.symbols.filter(s => s.type === type))
      for (const b of panel.blocks) {
        for (const src of sourcesOf(b)) if (!readingOf(symbol, src.reading)) leftOut.push([symbol.id, src.reading]);
        for (const key of keysOf(b)) {
          const r = resolveKey(symbol, key, buttonsOf);
          if (r) resolved[`${symbol.id} ${key}`] = r;
          else leftOut.push([symbol.id, key]);
        }
      }
  // one blind has a control and one has none: the same panel opens both
  assert.deepEqual(resolved['lounge-blind open'], { control: 'lounge-blind-rf', button: 'open' });
  assert.deepEqual(resolved['office-shutter open'], { entity: 'cover.office_shutter', service: 'open_cover' });
  assert.deepEqual(resolved['office-shutter close'], { entity: 'cover.office_shutter', service: 'close_cover' });
  assert.ok(readingOf(doc.symbols.find(s => s.id === 'office-shutter'), 'current_position'));
  // a block whose reading a symbol does not have is left out for that symbol only
  assert.deepEqual(leftOut, [
    ['office-ac', 'temperature'],
    ['mop', 'battery'],
  ]);
});

test('the keys Now and the own panels name resolve on their symbols', () => {
  const doc = read(BASES['world-demo']);
  const symbol = id => doc.symbols.find(s => s.id === id);
  const keys = [];
  for (const b of doc.panels.now.blocks) {
    if (b.type === 'controls' && b.symbol) for (const k of b.keys) keys.push([b.symbol, k]);
    for (const a of [...(b.items || []), ...(b.type === 'timers' ? b.shortcuts : [])].map(x => x.action))
      if (a?.do === 'key') keys.push([a.symbol, a.key]);
  }
  for (const own of doc.panels.own)
    for (const s of doc.symbols.filter(x => x.panel === own.id))
      for (const b of own.blocks) {
        if (b.type === 'controls' && b.control === '') for (const k of b.keys || []) keys.push([b.symbol || s.id, k]);
        if (b.type === 'timers')
          for (const t of b.shortcuts) if (t.action.do === 'key') keys.push([t.action.symbol || s.id, t.action.key]);
      }
  assert.ok(keys.length >= 8);
  for (const [id, key] of keys) assert.ok(resolveKey(symbol(id), key, buttonsOf), `${id} ${key}`);
  assert.deepEqual(resolveKey(symbol('lounge-ac'), 'off', buttonsOf), { entity: 'climate.lounge_ac', service: 'turn_off' });
  assert.deepEqual(resolveKey(symbol('ceiling-fan'), 'off', buttonsOf), { control: 'ceiling-fan-rf', button: 'off' });
  assert.equal(resolveKey(symbol('fridge'), 'off', buttonsOf), null);
});
