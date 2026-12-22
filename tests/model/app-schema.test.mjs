// The home document of the new program: validateHome over tests/fixtures/app-schema/ and world-demo.json.
// tests/integration/test_app_validation.py runs the Python validator over the same files and expects
// the same problems, so both validators agree on every fixture.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  FULL_KEYS,
  LIMITS,
  SCHEMA_VERSION,
  SYMBOL_TYPES,
  SYMBOL_TYPE_IDS,
  FIELD_DEFAULTS,
  TYPE_KEYS,
  VOCABULARIES,
  designButtonIds,
  homeBytes,
  normalizeHome,
  proposeSymbolType,
  resolveKey,
  validateHome,
  withDefaults,
} from '../../.work/hm-ui/model/schema.js';
import { readingId, readingsOf, sizeHome } from '../fixtures/app-schema/make.mjs';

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
        ['id', 'name', 'plan', 'spaces', 'symbols', 'panels', 'alerts', 'automationsInNow', 'settings'].map(k => [
          k,
          'required',
        ]),
      )
      .sort((a, b) => (a.join(' ') < b.join(' ') ? -1 : 1)),
  );
});

test('the limits and lists match the shared copy the Python validator reads', () => {
  assert.equal(SHARED.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(SHARED.limits, { ...LIMITS });
  assert.deepEqual(SHARED.defaults, JSON.parse(JSON.stringify(FIELD_DEFAULTS)));
  assert.deepEqual(SHARED.typeKeys, JSON.parse(JSON.stringify(TYPE_KEYS)));
  assert.deepEqual(SHARED.vocabularies, JSON.parse(JSON.stringify(VOCABULARIES)));
  assert.deepEqual(Object.keys(SYMBOL_TYPES), [...SYMBOL_TYPE_IDS]);
  for (const [type, keys] of Object.entries(FULL_KEYS))
    for (const key of keys) assert.ok(TYPE_KEYS[type][key], `${type} ${key}`);
});

test('every field with a default has a case that leaves it out', () => {
  const left = (field, list) =>
    CASES.some(c => c.defaults && (c.edits || []).some(e => e.delete && e.delete.at(-1) === field && list(e.delete)));
  for (const field of Object.keys(FIELD_DEFAULTS.ownPanel))
    assert.ok(
      left(field, p => p.at(-3) === 'own'),
      `ownPanel.${field}`,
    );
  for (const [type, fields] of Object.entries(FIELD_DEFAULTS.blocks))
    for (const field of Object.keys(fields))
      assert.ok(
        left(field, p => p.at(-3) === 'blocks'),
        `blocks.${type}.${field}`,
      );
});

test('the size fixture is what make.mjs builds and stays well under the limit', () => {
  const doc = read(BASES.size);
  assert.deepEqual(doc, sizeHome());
  assert.equal(doc.spaces.length, 25);
  assert.equal(doc.symbols.length, 40);
  assert.equal(doc.panels.own.length, 10);
  assert.ok(homeBytes(doc) < LIMITS.homeBytes / 8, `size home is ${homeBytes(doc)} bytes`);
});

test('the demo home has two symbols of each type and two on each type panel', () => {
  const doc = read(BASES['world-demo']);
  for (const type of SYMBOL_TYPE_IDS) assert.ok(doc.symbols.filter(s => s.type === type).length >= 2, type);
  for (const type of Object.keys(doc.panels.types))
    assert.ok(doc.symbols.filter(s => s.type === type && s.panel === '').length >= 2, type);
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
      { id: 'power', fn: 'toggle', buttons: ['power-on', 'power-off'], holdButton: '', sequence: [] },
      { id: 'temp', fn: 'stepper', buttons: ['temp-up', 'temp-down'], holdButton: 'temp-up', sequence: [] },
      {
        id: 'night',
        fn: 'sequence',
        buttons: [],
        holdButton: '',
        sequence: [{ button: 'power-on' }, { wait: 500 }, { button: 'mode-night' }],
      },
      { id: 'blank', fn: 'action', buttons: [''], holdButton: '', sequence: [] },
    ],
  };
  assert.deepEqual(designButtonIds(design), ['power-on', 'power-off', 'temp-up', 'temp-down', 'mode-night']);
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

test('normalizeHome rounds the shares to 5 decimals, as normalize_home does', () => {
  for (const [value, rounded] of read('app-schema/rounding.json')) {
    const doc = { symbols: [{ position: { x: value, y: value } }], spaces: [{ zone: [[[value, value]]] }] };
    const out = normalizeHome(doc);
    assert.deepEqual(out.symbols[0].position, { x: rounded, y: rounded }, String(value));
    assert.deepEqual(out.spaces[0].zone, [[[rounded, rounded]]], String(value));
  }
  const doc = read(BASES['world-demo']);
  doc.symbols[0].position.x = 0.123456789;
  doc.spaces[0].zone[0][0] = [0.0000049, 0.9999951];
  const before = JSON.stringify(doc);
  const out = normalizeHome(doc);
  assert.equal(JSON.stringify(doc), before);
  assert.equal(out.symbols[0].position.x, 0.12346);
  assert.deepEqual(out.spaces[0].zone[0][0], [0, 1]);
  assert.deepEqual(validateHome(out), []);
  assert.equal(normalizeHome(read(BASES.size)).symbols.length, 40);
  assert.deepEqual(normalizeHome(read(BASES.size)), read(BASES.size));
  for (const odd of [
    null,
    undefined,
    42,
    'home',
    [],
    {},
    { symbols: 1, spaces: [null, { zone: 7 }, { zone: [1, [2]] }] },
  ])
    assert.deepEqual(normalizeHome(odd), odd);
});

// —— world-demo-ha.json: the invented HA the demo home lives in ——

const HA = read('world-demo-ha.json');
const buttonsOf = control => HA.controls[control]?.buttons;
/** What HA says of an entity, for the reading ids: its device class (state) and translation key (registry). */
const infoOf = entities =>
  Object.fromEntries(
    entities.map(e => [
      e,
      { device_class: HA.states[e]?.attributes.device_class, translation_key: HA.registry[e]?.translation_key },
    ]),
  );

test('a reading id is the device class, else the translation key, else the object id without the device', () => {
  const doc = read(BASES['world-demo']);
  for (const s of doc.symbols) {
    assert.deepEqual(
      s.readings.filter(r => r.attribute === ''),
      readingsOf(s.entities, infoOf(s.entities)),
      s.id,
    );
    for (const r of s.readings.filter(x => x.attribute !== '')) assert.equal(r.id, readingId(r.attribute), s.id);
  }
  assert.deepEqual(
    readingsOf(['climate.unit', 'sensor.unit_temperature', 'sensor.outside_temperature', 'switch.unit'], {
      'sensor.unit_temperature': { device_class: 'temperature' },
      'sensor.outside_temperature': { device_class: 'temperature' },
    }).map(r => r.id),
    ['state', 'temperature', 'temperature_2', 'unit'],
  );
  assert.equal(readingId('batteryLevel'), 'battery_level');
  assert.equal(readingId('Filter life'), 'filter_life');
  assert.equal(readingId('PM2.5'), 'pm2_5');
  assert.equal(readingId('2nd floor'), 'r_2nd_floor');
  assert.equal(readingId('°'), 'value');
  assert.equal(readingId('x'.repeat(60)), 'x'.repeat(40));
});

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
        if (k === 'attribute' && x && !(x in (HA.states[v.entity]?.attributes || {})))
          missing.push(`${path}.${k} ${x}`);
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
  // [key, use]: a control block's keys (in `full` the whole control, or the type's FULL_KEYS on a symbol with
  // none, plus `keys`), and a timers block's, where `power` turns the device on (TIMER_KEYS)
  const keysOf = (b, symbol, type) => {
    if (b.type === 'timers') return b.shortcuts.filter(t => t.action.do === 'key').map(t => [t.action.key, 'timer']);
    if (b.type !== 'controls') return [];
    const full = b.mode === 'full' && !symbol.controls.length ? FULL_KEYS[type] || [] : [];
    return [...full, ...(b.keys || [])].map(k => [k, 'block']);
  };
  const leftOut = [];
  const resolved = {};
  for (const [type, panel] of Object.entries(doc.panels.types))
    for (const symbol of doc.symbols.filter(s => s.type === type && s.panel === ''))
      for (const b of panel.blocks) {
        for (const src of sourcesOf(b)) if (!readingOf(symbol, src.reading)) leftOut.push([symbol.id, src.reading]);
        for (const [key, use] of keysOf(b, symbol, type)) {
          const r = resolveKey(symbol, key, buttonsOf, use);
          if (r) resolved[`${symbol.id} ${key}`] = r;
          else leftOut.push([symbol.id, key]);
        }
      }
  // one blind has a control and one has none: the same panel opens both
  assert.deepEqual(resolved['lounge-blind open'], { control: 'rf:lounge-blind', button: 'up' });
  assert.deepEqual(resolved['office-shutter open'], { entity: 'cover.office_shutter', service: 'open_cover' });
  assert.deepEqual(resolved['office-shutter close'], { entity: 'cover.office_shutter', service: 'close_cover' });
  // a tv whose main entity is a remote: power toggles it
  assert.deepEqual(resolved['kitchen-tv power'], { entity: 'remote.kitchen_tv', service: 'toggle' });
  assert.deepEqual(resolved['lounge-tv mute'], { control: 'ir:lounge-tv', button: 'mute' });
  assert.ok(
    readingOf(
      doc.symbols.find(s => s.id === 'office-shutter'),
      'current_position',
    ),
  );
  // a block whose reading or key a symbol does not have is left out for that symbol only; in `full`, a
  // symbol with no control draws only the keys its entity has a service for (KEY_SERVICES needs no values)
  assert.deepEqual(leftOut, [
    ['den-ac', 'temperature'],
    ['kitchen-tv', 'volume_up'],
    ['kitchen-tv', 'mute'],
    ['tower-fan', 'speed_1'],
    ['tower-fan', 'speed_3'],
    ['tower-fan', 'speed_6'],
    ['tower-fan', 'light'],
    ['mop', 'battery'],
    ['den-purifier', 'auto'],
    ['den-purifier', 'night'],
    ['den-purifier', 'favorite'],
    ['office-purifier', 'auto'],
    ['office-purifier', 'night'],
    ['office-purifier', 'favorite'],
    ['office-purifier', 'uv'],
  ]);
});

test('a key presses the button whose function serves it, else calls the main entity', () => {
  const doc = read(BASES['world-demo']);
  const symbol = id => doc.symbols.find(s => s.id === id);
  const keys = [];
  for (const b of doc.panels.now.blocks) {
    if (b.type === 'controls' && b.symbol) for (const k of b.keys) keys.push([b.symbol, k, 'block']);
    for (const a of (b.items || []).map(x => x.action)) if (a?.do === 'key') keys.push([a.symbol, a.key, 'block']);
    if (b.type === 'timers')
      for (const t of b.shortcuts) if (t.action.do === 'key') keys.push([t.action.symbol, t.action.key, 'timer']);
  }
  for (const own of doc.panels.own)
    for (const s of doc.symbols.filter(x => x.panel === own.id))
      for (const b of own.blocks) {
        if (b.type === 'controls' && b.control === '')
          for (const k of b.keys || []) keys.push([b.symbol || s.id, k, 'block']);
        if (b.type === 'timers')
          for (const t of b.shortcuts)
            if (t.action.do === 'key') keys.push([t.action.symbol || s.id, t.action.key, 'timer']);
      }
  assert.ok(keys.length >= 9);
  for (const [id, key, use] of keys) assert.ok(resolveKey(symbol(id), key, buttonsOf, use), `${id} ${key} ${use}`);
  const r = (id, key) => resolveKey(symbol(id), key, buttonsOf);
  // button ids are slugs of the names the owner gave; the function finds them
  assert.deepEqual(r('office-ac', 'power'), { control: 'ir:office-ac', button: 'encender' });
  assert.deepEqual(r('office-ac', 'temp_down'), { control: 'ir:office-ac', button: 'temp-2' });
  assert.deepEqual(r('den-ac', 'power'), { control: 'ir:den-ac', button: 'on-off' });
  assert.deepEqual(r('den-ac', 'cool'), { control: 'ir:den-ac', button: 'mode-cool' });
  assert.deepEqual(r('den-tv', 'power'), { control: 'ir:den-tv', button: 'on' });
  assert.deepEqual(r('ceiling-fan', 'light'), { control: 'rf:ceiling-fan', button: 'lamp' });
  // a button before the entity's service; a single toggle never serves «off»
  assert.deepEqual(r('office-ac', 'off'), { control: 'ir:office-ac', button: 'apagar' });
  assert.deepEqual(r('ceiling-fan', 'off'), { control: 'rf:ceiling-fan', button: 'fan-off' });
  assert.deepEqual(r('lounge-ac', 'off'), { entity: 'climate.lounge_ac', service: 'turn_off' });
  assert.equal(r('den-ac', 'off'), null);
  // a key of no function and no service, and a type with no keys
  assert.equal(r('den-ac', 'dry'), null);
  assert.equal(r('fridge', 'off'), null);
  assert.equal(r('water-pump', 'power'), null);
  assert.deepEqual(r('lounge-ac', 'power'), { control: 'ir:lounge-ac', button: 'power' });
});

test('in a timer, power turns the device on and a toggle needs a known state', () => {
  const doc = read(BASES['world-demo']);
  const symbol = id => doc.symbols.find(s => s.id === id);
  const timer = (s, key = 'power') => resolveKey(s, key, buttonsOf, 'timer');
  // an air with a «power.on» button: that button, in a block and in a timer
  assert.deepEqual(timer(symbol('office-ac')), { control: 'ir:office-ac', button: 'encender' });
  // an IR air with only a toggle and no state source: no «power» in its timers, the toggle in its blocks
  assert.equal(symbol('den-ac').stateSource.readingType, 'sendOnly');
  assert.equal(timer(symbol('den-ac')), null);
  assert.deepEqual(resolveKey(symbol('den-ac'), 'power', buttonsOf), { control: 'ir:den-ac', button: 'on-off' });
  // the same air with a measured state: the toggle, pressed only if the air is off then
  const measured = {
    ...symbol('den-ac'),
    stateSource: { entity: '', attribute: '', readingType: 'measured', sensor: 'sensor.den_ac_power', threshold: 10 },
  };
  assert.deepEqual(timer(measured), { control: 'ir:den-ac', button: 'on-off', whenOff: true });
  // a climate without buttons, and one whose control has only a toggle: the entity's turn_on
  const bare = {
    type: 'ac',
    controls: [],
    entities: ['climate.lounge_ac'],
    stateSource: symbol('lounge-ac').stateSource,
  };
  assert.deepEqual(timer(bare), { entity: 'climate.lounge_ac', service: 'turn_on' });
  assert.deepEqual(timer(symbol('lounge-ac')), { entity: 'climate.lounge_ac', service: 'turn_on' });
  assert.deepEqual(resolveKey(symbol('lounge-ac'), 'power', buttonsOf), { control: 'ir:lounge-ac', button: 'power' });
  // a tv whose main entity is a remote, a light only of HA, a fan with a toggle and its own state
  assert.deepEqual(timer(symbol('kitchen-tv')), { entity: 'remote.kitchen_tv', service: 'turn_on' });
  assert.deepEqual(timer(symbol('reading-lamp')), { entity: 'light.reading_lamp', service: 'turn_on' });
  assert.deepEqual(timer(symbol('ceiling-fan')), { entity: 'fan.ceiling_fan', service: 'turn_on' });
  // the other keys are the same in a timer
  assert.deepEqual(timer(symbol('office-ac'), 'off'), { control: 'ir:office-ac', button: 'apagar' });
  assert.equal(timer(symbol('den-ac'), 'off'), null);
  assert.deepEqual(timer(symbol('lounge-blind'), 'close'), { control: 'rf:lounge-blind', button: 'down' });
});
