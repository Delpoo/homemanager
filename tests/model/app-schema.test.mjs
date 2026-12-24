// The home document of the new program: validateHome over tests/fixtures/app-schema/ and world-demo.json.
// tests/integration/test_app_validation.py runs the Python validator over the same files and expects
// the same problems, so both validators agree on every fixture.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import {
  BUTTON_FUNCTIONS,
  FULL_KEYS,
  LIMITS,
  SCHEMA_VERSION,
  SYMBOL_TYPES,
  SYMBOL_TYPE_IDS,
  FIELD_DEFAULTS,
  KEY_SERVICES,
  KEY_VALUE_SERVICES,
  PURIFIER_PRESETS,
  RF_ROLE_FUNCTIONS,
  TIMER_KEYS,
  TOGGLE_FUNCTIONS,
  TYPE_KEYS,
  VOCABULARIES,
  designButtonIds,
  homeBytes,
  isButtonFunction,
  normalizeHome,
  proposeSymbolType,
  resolveKey,
  svgSize,
  validateHome,
  withDefaults,
} from '../../.work/hm-ui/model/schema.js';
import {
  attributeReadingId,
  fullHome,
  readingId,
  readingsOf,
  sizeHome,
  symbolId,
} from '../fixtures/app-schema/make.mjs';

const read = rel => JSON.parse(readFileSync(new URL(`../fixtures/${rel}`, import.meta.url), 'utf8'));
const BASES = {
  minimal: 'app-schema/valid/minimal.json',
  size: 'app-schema/valid/size.json',
  full: 'app-schema/valid/full.json',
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
  assert.deepEqual(SHARED.functions.catalogue, JSON.parse(JSON.stringify(BUTTON_FUNCTIONS)));
  assert.deepEqual(SHARED.functions.rfRoles, JSON.parse(JSON.stringify(RF_ROLE_FUNCTIONS)));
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

/** Every place of a document as `path → the values found there`, list positions and map keys as `*`. */
function places(doc) {
  const MAPS = ['types', 'names', 'icons', 'states', 'data'];
  const out = new Map();
  const visit = (value, path) => {
    if (!out.has(path)) out.set(path, new Set());
    out.get(path).add(value !== null && typeof value === 'object' ? (Object.keys(value).length ? '…' : '∅') : value);
    if (value === null || typeof value !== 'object') return;
    const parent = path.split('.').at(-1);
    for (const [key, item] of Object.entries(value)) {
      const map = !Array.isArray(value) && MAPS.includes(parent);
      if (map) out.set(`${path}#`, (out.get(`${path}#`) || new Set()).add(key));
      visit(item, `${path}.${Array.isArray(value) || map ? '*' : key}`);
    }
  };
  visit(doc, '');
  return out;
}

/** Where the values of each list of allowed values go in a document. */
const PLACES = {
  SYMBOL_TYPE_IDS: '.symbols.*.type',
  STYLE_IDS: '.symbols.*.look.style',
  POS9: '.symbols.*.data.*.pos',
  POS8: '.symbols.*.pieces.*.at',
  MOBILITY: '.symbols.*.mobility',
  READING_TYPES: '.symbols.*.stateSource.readingType',
  MODULES: '.symbols.*.modules.*',
  SHAPES: '.symbols.*.look.shape',
  SHOW_TYPES: '.symbols.*.data.*.show',
  SINGLE_SHOW: '.symbols.*.data.*.show',
  COLOR_MODES: '.symbols.*.data.*.colorMode',
  SIZES3: '.symbols.*.data.*.width',
  FILL_FROM: '.symbols.*.data.*.from',
  ANIM_ON: '.symbols.*.anim.on',
  ANIM_WHILE: '.symbols.*.anim.while',
  ANIM_CHANGE: '.symbols.*.anim.change',
  ANIM_SPEED: '.symbols.*.anim.speed',
  ALERT_ANIM: '.symbols.*.alertLook.anim',
  ALERT_MARK: '.symbols.*.alertLook.mark',
  SEVERITIES: '.alerts.rules.*.severity',
  GESTURE_DO: '.symbols.*.gestures.tap.do',
  CHOICE_DO: '.symbols.*.gestures.*.options.*.do',
  FALLBACKS: '.symbols.*.gestures.tap.fallback',
  PIECE_SIZES: '.symbols.*.pieces.*.size',
  PIECE_SHOW: '.symbols.*.pieces.*.show',
  PIECE_VIS: '.symbols.*.pieces.*.vis',
  CORNERS: '.symbols.*.pieces.*.corners',
  RELIEF: '.symbols.*.pieces.*.relief',
  ORIENT: '.symbols.*.pieces.*.o',
  ROTATIONS: '.plan.backgrounds.*.fit.rotate',
  IMAGE_FORMATS: '.plan.backgrounds.*.*.format',
  BLOCK_TYPES: '.panels.now.blocks.*.type',
  BLOCK_SIZES: '.panels.now.blocks.*.size',
  SCENES: '.panels.now.blocks.*.scene',
  WINDOWS: '.panels.now.blocks.*.win',
  WINDOW_SIDES: '.panels.now.blocks.*.winSide',
  LANDS: '.panels.now.blocks.*.land',
  SKIES: '.panels.now.blocks.*.time',
  PERIODS: '.panels.now.blocks.*.period',
  CHART_STYLES: '.panels.now.blocks.*.style',
  CONTROL_MODES: '.panels.now.blocks.*.mode',
  ALERT_SCOPES: '.panels.now.blocks.*.scope',
  SHORTCUT_DO: '.panels.now.blocks.*.items.*.action.do',
  ACTION_DATA_KEYS: '.panels.now.blocks.*.items.*.action.data#',
  RULE_OPS: '.alerts.rules.*.op',
};

test('the full fixture is what make.mjs builds and uses every value the schema allows', () => {
  const doc = read(BASES.full);
  assert.equal(JSON.stringify(doc), JSON.stringify(fullHome()));
  const at = places(doc);
  const found = place => {
    const parts = place.split('.');
    const hits = [...at].filter(
      ([path]) =>
        path.split('.').length === parts.length && path.split('.').every((p, k) => parts[k] === '*' || parts[k] === p),
    );
    return new Set(hits.flatMap(([, values]) => [...values]));
  };
  for (const [name, values] of Object.entries(VOCABULARIES)) {
    // the browser's own schemes are refused, and a timer's actions are two of a shortcut's
    if (name === 'WEB_SCHEMES' || name === 'DEVICE_DO') continue;
    assert.ok(PLACES[name], `${name}: say where its values go`);
    const seen = found(PLACES[name]);
    for (const value of values) assert.ok(seen.has(value), `${name} ${JSON.stringify(value)}`);
  }
  // every field with a default is there with a value that is not the default, and with the default itself
  for (const [type, fields] of Object.entries(FIELD_DEFAULTS.blocks))
    for (const [field, value] of Object.entries(fields)) {
      const seen = new Set(doc.panels.now.blocks.filter(b => b.type === type).map(b => b[field]));
      assert.ok(seen.has(value) && seen.size > 1, `${type}.${field}`);
    }
  assert.deepEqual(
    doc.panels.own.map(own => own.name),
    ['', ' Vacío '],
  );
  // the values that look like nothing, where the schema takes them
  for (const [place, nothing] of [
    ['.panels.now.blocks.*.keys', null],
    ['.panels.now.blocks.*.keys', '∅'],
    ['.panels.now.blocks.*.names', '∅'],
    ['.panels.now.blocks.*.items.*.action.data.*', 0],
    ['.panels.now.blocks.*.items.*.action.data.*', ''],
    ['.panels.now.blocks.*.items.*.sub', null],
    ['.panels.types.*.blocks', '∅'],
    ['.panels.own.*.blocks.*.source', null],
    ['.symbols.*.modules', '∅'],
    ['.symbols.*.data.*.decimals', null],
    ['.symbols.*.data.*.decimals', 0],
    ['.symbols.*.data.*.unit', false],
    ['.symbols.*.stateSource.threshold', 0],
    ['.symbols.*.look.opacity', 0],
    ['.symbols.*.position.x', 0],
    ['.symbols.*.space', ''],
    ['.spaces.*.zone', null],
    ['.plan.backgrounds.*.dark', null],
    ['.alerts.rules.*.value', 0],
    ['.alerts.rules.*.minutes', 0],
  ])
    assert.ok(found(place).has(nothing), `${place} ${JSON.stringify(nothing)}`);
});

test('saving a home changes nothing of it, however many times', () => {
  // as text, so that the order of the keys counts too
  for (const [name, rel] of Object.entries(BASES)) {
    const text = JSON.stringify(read(rel));
    assert.equal(JSON.stringify(normalizeHome(withDefaults(read(rel)))), text, name);
  }
  // every share with 5 decimals is already what it rounds to
  const points = Array.from({ length: 100001 }, (_, n) => [n / 100000, n / 100000]);
  const [space] = read(BASES['world-demo']).spaces;
  const doc = { ...read(BASES['world-demo']), spaces: [{ ...space, zone: [points] }] };
  assert.deepEqual(normalizeHome(doc).spaces[0].zone[0], points);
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

test('a fan whose preset modes are a purifier’s is proposed as a purifier', () => {
  const fan = preset_modes => ({ entity_id: 'fan.unit', device_class: null, preset_modes });
  // Xiaomi's modes, Philips', Levoit's (case and spaces ignored)
  assert.equal(proposeSymbolType([fan(['Auto', 'Silent', 'Favorite'])]), 'purifier');
  assert.equal(proposeSymbolType([fan(['auto', ' Allergen ', 'sleep'])]), 'purifier');
  assert.equal(proposeSymbolType([fan(['bacteria'])]), 'purifier');
  assert.equal(proposeSymbolType([fan(['auto', 'sleep', 'pet', 'turbo'])]), 'purifier');
  // a fan's own modes say nothing
  assert.equal(proposeSymbolType([fan(['normal', 'nature', 'sleep', 'auto'])]), 'fan');
  assert.equal(proposeSymbolType([fan([])]), 'fan');
  assert.equal(proposeSymbolType([fan(null)]), 'fan');
  assert.equal(proposeSymbolType([fan('favorite')]), 'fan');
  assert.equal(proposeSymbolType([fan([3, null])]), 'fan');
  // only the fan's own modes count; an air or a humidifier with such a mode is no purifier sign
  assert.equal(
    proposeSymbolType([fan(['normal']), { entity_id: 'humidifier.unit', preset_modes: ['favorite'] }]),
    'fan',
  );
  assert.equal(proposeSymbolType([{ entity_id: 'climate.unit', preset_modes: ['favorite'] }, fan(['favorite'])]), 'ac');
  // the sensors still say it on their own
  assert.equal(proposeSymbolType([fan(['normal']), { entity_id: 'sensor.pm', device_class: 'pm25' }]), 'purifier');
  assert.deepEqual([...PURIFIER_PRESETS], ['favorite', 'allergen', 'bacteria', 'pollution', 'pollen', 'pet']);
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
/** A loose button with its signal, as the controls list gives it. */
const loose = (id, fn) => ({ id, fn, part: '', partKind: '', partEntity: '', hasSignal: true });
/** What HA says of an entity, for the reading ids: its device class (state) and translation key (registry). */
const infoOf = entities =>
  Object.fromEntries(
    entities.map(e => [
      e,
      { device_class: HA.states[e]?.attributes.device_class, translation_key: HA.registry[e]?.translation_key },
    ]),
  );

test('a reading id: the main entity is state, another its class, translation key or object id', () => {
  const doc = read(BASES['world-demo']);
  for (const s of doc.symbols) {
    assert.deepEqual(
      s.readings.filter(r => r.attribute === ''),
      readingsOf(s.entities, infoOf(s.entities)),
      s.id,
    );
    for (const r of s.readings.filter(x => x.attribute !== ''))
      assert.equal(r.id, attributeReadingId(r.entity, r.attribute), s.id);
  }
  assert.deepEqual(
    readingsOf(['climate.unit', 'sensor.unit_temperature', 'sensor.outside_temperature', 'switch.unit'], {
      'sensor.unit_temperature': { device_class: 'temperature' },
      'sensor.outside_temperature': { device_class: 'temperature' },
    }).map(r => r.id),
    ['state', 'temperature', 'temperature_2', 'unit'],
  );
  // the main entity is state whatever its class, so two blinds, a door and a window, a tv and a remote match
  for (const [main, deviceClass] of [
    ['cover.a_blind', 'blind'],
    ['cover.a_shutter', 'shutter'],
    ['cover.a_curtain', undefined],
    ['binary_sensor.a_door', 'door'],
    ['binary_sensor.a_window', 'window'],
    ['media_player.a_tv', 'tv'],
    ['remote.a_tv', undefined],
    ['sensor.a_counter', undefined],
  ])
    assert.equal(readingsOf([main], { [main]: { device_class: deviceClass } })[0].id, 'state', main);
  // except a main sensor with a class, which is what it measures: a meter's power, a plant's moisture
  for (const [main, deviceClass] of [
    ['sensor.a_meter_power', 'power'],
    ['sensor.a_meter_energy', 'energy'],
    ['sensor.a_pot', 'moisture'],
  ])
    assert.equal(readingsOf([main], { [main]: { device_class: deviceClass } })[0].id, deviceClass, main);
  // so a climate reads temperature and humidity whichever comes first
  const classes = {
    'sensor.c_temperature': { device_class: 'temperature' },
    'sensor.c_humidity': { device_class: 'humidity' },
  };
  assert.deepEqual(
    readingsOf(['sensor.c_temperature', 'sensor.c_humidity'], classes).map(r => r.id),
    ['temperature', 'humidity'],
  );
  assert.deepEqual(
    readingsOf(['sensor.c_humidity', 'sensor.c_temperature'], classes).map(r => r.id),
    ['humidity', 'temperature'],
  );
  const idsOf = id => doc.symbols.find(x => x.id === id).readings.map(r => r.id);
  assert.deepEqual(idsOf('pantry-climate'), ['humidity', 'temperature']);
  assert.deepEqual(idsOf('hall-climate'), ['temperature', 'humidity']);
  // a plant reads moisture from a moisture sensor, or from a plant entity's attribute (its main entity is state)
  assert.deepEqual(idsOf('herb-pot'), ['moisture']);
  assert.deepEqual(idsOf('basil'), ['state', 'moisture']);
  assert.equal(doc.symbols.find(x => x.id === 'basil').readings[1].attribute, 'moisture');
  // and only the main entity is: another that would be `state` takes `<domain>_state`, also when the main
  // entity is a sensor with a class (a washer's power and its washing state), and so does an attribute
  assert.deepEqual(
    readingsOf(['switch.plug', 'sensor.plug_state'], { 'switch.plug': { device_class: 'outlet' } }).map(r => r.id),
    ['state', 'sensor_state'],
  );
  assert.deepEqual(
    readingsOf(['sensor.washer', 'sensor.washer_state'], {
      'sensor.washer': { device_class: 'power' },
    }).map(r => r.id),
    ['power', 'sensor_state'],
  );
  assert.deepEqual(
    readingsOf(['sensor.box_temperature', 'switch.box_mode'], {
      'sensor.box_temperature': { device_class: 'temperature' },
      'switch.box_mode': { translation_key: 'state' },
    }).map(r => r.id),
    ['temperature', 'switch_state'],
  );
  assert.equal(attributeReadingId('vacuum.robot', 'state'), 'vacuum_state');
  assert.equal(attributeReadingId('cover.blind', 'current_position'), 'current_position');
  // the demo's blinds and lounge tv have a class in its HA and still read `state`
  for (const id of ['lounge-blind', 'office-shutter', 'lounge-tv']) {
    const s = doc.symbols.find(x => x.id === id);
    assert.ok(HA.states[s.entities[0]].attributes.device_class, id);
    assert.equal(s.readings[0].id, 'state', id);
  }
  assert.equal(readingId('batteryLevel'), 'battery_level');
  assert.equal(readingId('Filter life'), 'filter_life');
  assert.equal(readingId('PM2.5'), 'pm2_5');
  assert.equal(readingId('2nd floor'), 'r_2nd_floor');
  assert.equal(readingId('°'), 'value');
  assert.equal(readingId('x'.repeat(60)), 'x'.repeat(40));
  // accents go, as in a symbol's id; a capital run ends before its last capital when a lowercase follows
  assert.equal(readingId('Température'), 'temperature');
  assert.equal(readingId('Última actualización'), 'ultima_actualizacion');
  assert.equal(readingId('Ångström'), 'angstrom');
  assert.equal(readingId('HTTPServer'), 'http_server');
  assert.equal(readingId('lastUpdatedAt'), 'last_updated_at');
  assert.equal(readingId('CO2Level'), 'co2_level');
  // letters that are not a letter and an accent are written with plain letters
  assert.equal(readingId('Straße'), 'strasse');
  assert.equal(readingId('Øresund'), 'oresund');
  assert.equal(readingId('PM25'), 'pm25');
});

test('a new symbol id comes from the main entity, else the name, and is always a valid id', () => {
  assert.equal(symbolId('climate.lounge_ac', 'Anything'), 'lounge_ac');
  assert.equal(symbolId('', 'Desk lamp'), 'desk-lamp');
  assert.equal(symbolId('', 'Lámpara'), 'lampara');
  assert.equal(symbolId('', '🙂 Lámpara'), 'lampara');
  assert.equal(symbolId('', '-a'), 'a');
  assert.equal(symbolId('', '__x'), 'x');
  assert.equal(symbolId('', '«  Lámpara  »'), 'lampara');
  assert.equal(symbolId('', 'Łódź'), 'lodz');
  assert.equal(symbolId('', 'Straße'), 'strasse');
  assert.equal(symbolId('', '🙂'), 'symbol');
  assert.equal(symbolId('', '🙂', new Set(['symbol'])), 'symbol-2');
  assert.equal(symbolId('', 'Desk lamp', new Set(['desk-lamp', 'desk-lamp-2'])), 'desk-lamp-3');
  const long = 'a'.repeat(70);
  assert.equal(symbolId('', long), 'a'.repeat(64));
  assert.equal(symbolId('', long, new Set(['a'.repeat(64)])), `${'a'.repeat(62)}-2`);
  assert.equal(symbolId(`sensor.${'b'.repeat(70)}`, ''), 'b'.repeat(64));
  const taken = new Set(
    Array.from({ length: 12 }, (_, n) => (n ? `${'c'.repeat(64 - `-${n + 1}`.length)}-${n + 1}` : 'c'.repeat(64))),
  );
  assert.equal(symbolId('', 'c'.repeat(80), taken), `${'c'.repeat(61)}-13`);
  const SYMBOL_ID = /^[a-z0-9][a-z0-9_-]{0,63}$/;
  for (const name of ['🙂 Lámpara', '-a', '__x', '🙂', long, ' Ölçer ', 'A/B', '...', '_', '- -'])
    for (const t of [new Set(), new Set([symbolId('', name)])]) assert.match(symbolId('', name, t), SYMBOL_ID, name);
});

test('an SVG is stored at its viewBox scaled to fit both size limits, keeping its shape', () => {
  assert.deepEqual(svgSize(800, 600), { w: 800, h: 600 });
  assert.deepEqual(svgSize(10000, 10000), { w: 6324, h: 6324 });
  assert.deepEqual(svgSize(32768, 1000), { w: 16384, h: 500 });
  assert.deepEqual(svgSize(100000, 10), { w: 16384, h: 1 });
  assert.deepEqual(svgSize(0.4, 0.4), { w: 1, h: 1 });
  for (const [w, h] of [
    [0, 10],
    [10, -1],
    [NaN, 10],
    [Infinity, 10],
  ])
    assert.equal(svgSize(w, h), null);
  let seed = 1;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 5000; i++) {
    const w = 1 + rnd() * 60000;
    const h = 1 + rnd() * (i % 2 ? 60000 : 3000);
    const r = svgSize(w, h);
    assert.ok(r.w <= LIMITS.imagePixels && r.h <= LIMITS.imagePixels && r.w * r.h <= LIMITS.imageArea, `${w} ${h}`);
    if (r.w >= 100 && r.h >= 100) assert.ok(Math.abs(r.w / r.h / (w / h) - 1) < 0.02, `${w} ${h}`);
    if (w <= LIMITS.imagePixels && h <= LIMITS.imagePixels && w * h <= LIMITS.imageArea)
      assert.deepEqual(r, { w: Math.floor(w), h: Math.floor(h) });
  }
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
  // a blind whose only buttons are a position piece's Open and Close (FN position, m:3916: up, down)
  const steps = { ...symbol('office-shutter'), controls: ['ir:blind-steps'], entities: [] };
  const stepsOf = control =>
    control === 'ir:blind-steps'
      ? [loose('abrir', 'position.up'), loose('cerrar', 'position.down')]
      : buttonsOf(control);
  assert.deepEqual(resolveKey(steps, 'open', stepsOf), { control: 'ir:blind-steps', button: 'abrir' });
  assert.deepEqual(resolveKey(steps, 'close', stepsOf), { control: 'ir:blind-steps', button: 'cerrar' });
  assert.equal(resolveKey(steps, 'stop', stepsOf), null);
  assert.deepEqual(resolveKey(steps, 'close', stepsOf, 'timer'), { control: 'ir:blind-steps', button: 'cerrar' });
  assert.deepEqual(resolveKey(steps, 'off', stepsOf, 'timer'), { control: 'ir:blind-steps', button: 'cerrar' });
  assert.deepEqual(r('lounge-ac', 'power'), { control: 'ir:lounge-ac', button: 'power' });
});

test('a key presses only buttons of its own part, and only buttons that have their signal', () => {
  const doc = read(BASES['world-demo']);
  const known = { entity: '', attribute: '', readingType: 'reported', sensor: '', threshold: 10 };
  const make = (type, controls, entities = []) => ({ type, controls, entities, stateSource: known });
  const b = (id, fn, part = '', partKind = '', partEntity = '', hasSignal = true) => ({
    id,
    fn,
    part,
    partKind,
    partEntity,
    hasSignal,
  });
  const remotes = {
    // two lamps on one RF remote: two light parts, each with its entity
    'rf:two-lamps': [
      b('a-on', 'power.on', 'lamp-a', 'light', 'light.lamp_a'),
      b('a-off', 'power.off', 'lamp-a', 'light', 'light.lamp_a'),
      b('b-on', 'power.on', 'lamp-b', 'light', 'light.lamp_b'),
      b('b-off', 'power.off', 'lamp-b', 'light', 'light.lamp_b'),
    ],
    // two fans and their lights on one remote
    'rf:two-fans': [
      b('f1-off', 'power.off', 'fan-1', 'fan', 'fan.fan_1'),
      b('l1', 'power', 'light-1', 'light', 'light.fan_1_light'),
      b('f2-off', 'power.off', 'fan-2', 'fan', 'fan.fan_2'),
      b('l2', 'power', 'light-2', 'light', 'light.fan_2_light'),
    ],
    // a new hm: control: its buttons have their functions and no signal yet
    'hm:new-ac': [b('power', 'power', '', '', '', false), b('off', 'power.off', '', '', '', false)],
    // a fan with a light whose buttons are loose (an IR remote before stage 5)
    'ir:fan-light': [b('fan', 'power'), b('light', 'lightOn'), b('light-off', 'lightOn.off')],
    // an «all off» button that is the off role of a fan part and of a light part: one row per role, same id
    'rf:all-off': [
      b('fan-on', 'power.on', 'fan', 'fan', 'fan.x'),
      b('all-off', 'power.off', 'fan', 'fan', 'fan.x'),
      b('light-on', 'power.on', 'light', 'light', 'light.x'),
      b('all-off', 'power.off', 'light', 'light', 'light.x'),
    ],
  };
  const bo = control => remotes[control] ?? buttonsOf(control);
  const r = (s, key, use) => resolveKey(s, key, bo, use);
  // two parts of the same kind: each lamp presses its own part, in a block and in a timer
  const lampA = make('light', ['rf:two-lamps'], ['light.lamp_a']);
  const lampB = make('light', ['rf:two-lamps'], ['light.lamp_b']);
  assert.deepEqual(r(lampA, 'power'), { control: 'rf:two-lamps', button: 'a-on' });
  assert.deepEqual(r(lampB, 'power'), { control: 'rf:two-lamps', button: 'b-on' });
  assert.deepEqual(r(lampB, 'off'), { control: 'rf:two-lamps', button: 'b-off' });
  assert.deepEqual(r(lampB, 'off', 'timer'), { control: 'rf:two-lamps', button: 'b-off' });
  // a symbol that names neither of two parts of a kind presses neither
  assert.equal(r(make('light', ['rf:two-lamps']), 'power'), null);
  // the second fan of a remote with two, and its light
  const fan2 = make('fan', ['rf:two-fans'], ['fan.fan_2', 'light.fan_2_light']);
  assert.deepEqual(r(fan2, 'off'), { control: 'rf:two-fans', button: 'f2-off' });
  assert.deepEqual(r(fan2, 'light'), { control: 'rf:two-fans', button: 'l2' });
  // the ceiling fan's remote (world-demo-ha.json) has a fan part and a light part: a light symbol made for its
  // light presses the light, its toggle read as `power`, never the fan; the fan symbol reads it as `lightOn`
  assert.deepEqual(buttonsOf('rf:ceiling-fan').find(x => x.id === 'lamp').fn, 'power');
  const fanLight = make('light', ['rf:ceiling-fan'], ['light.ceiling_fan_light']);
  assert.deepEqual(r(fanLight, 'power'), { control: 'rf:ceiling-fan', button: 'lamp' });
  assert.deepEqual(r(fanLight, 'off'), { entity: 'light.ceiling_fan_light', service: 'turn_off' });
  assert.deepEqual(r(fanLight, 'off', 'timer'), { entity: 'light.ceiling_fan_light', service: 'turn_off' });
  const ceilingFan = doc.symbols.find(s => s.id === 'ceiling-fan');
  assert.deepEqual(ceilingFan.entities, ['fan.ceiling_fan', 'light.ceiling_fan_light']);
  assert.deepEqual(r(ceilingFan, 'power'), { control: 'rf:ceiling-fan', button: 'fan' });
  assert.deepEqual(r(ceilingFan, 'light'), { control: 'rf:ceiling-fan', button: 'lamp' });
  // naming no part entity, the single part of each kind is the symbol's; a fan part never serves a light
  const bareLight = { ...make('light', ['rf:ceiling-fan']), stateSource: { ...known, readingType: 'sendOnly' } };
  assert.deepEqual(r(bareLight, 'power'), { control: 'rf:ceiling-fan', button: 'lamp' });
  assert.equal(r(bareLight, 'off'), null);
  assert.deepEqual(r(make('fan', ['rf:ceiling-fan']), 'light'), { control: 'rf:ceiling-fan', button: 'lamp' });
  // a fan symbol that names only its fan: the light part is another symbol's
  assert.equal(r(make('fan', ['rf:ceiling-fan'], ['fan.ceiling_fan']), 'light'), null);
  // a button still waiting for its signal is never pressed: a new hm: control beside a climate calls the climate
  const newAc = make('ac', ['hm:new-ac'], ['climate.spare_ac']);
  assert.deepEqual(r(newAc, 'off'), { entity: 'climate.spare_ac', service: 'turn_off' });
  assert.deepEqual(r(newAc, 'power'), { entity: 'climate.spare_ac', service: 'toggle' });
  assert.deepEqual(r(newAc, 'power', 'timer'), { entity: 'climate.spare_ac', service: 'turn_on' });
  assert.equal(r(make('ac', ['hm:new-ac']), 'power'), null);
  // only `hasSignal: true` is a signal: a missing field or another value is none
  assert.equal(
    resolveKey(make('ac', ['ir:z']), 'power', () => [{ id: 'p', fn: 'power' }]),
    null,
  );
  assert.equal(
    resolveKey(make('ac', ['ir:z']), 'power', () => [{ ...b('p', 'power'), hasSignal: 0 }]),
    null,
  );
  // a label is only the name a button shows: it never changes what a key presses, and a button with a label and
  // no function yet («Temp +» before «Qué botón es») is pressed by no key
  assert.deepEqual(
    resolveKey(make('ac', ['ir:z']), 'power', () => [{ ...b('p', 'power'), label: 'On / off' }]),
    { control: 'ir:z', button: 'p' },
  );
  assert.equal(
    resolveKey(make('ac', ['ir:z']), 'power', () => [{ ...b('t', ''), label: 'Temp +' }]),
    null,
  );
  // a fan with a light and no parts: on a light symbol its loose power buttons are the fan's, and its lightOn
  // ones are the light's power; the fan symbol keeps both as they are
  const irLight = { ...make('light', ['ir:fan-light']), stateSource: { ...known, readingType: 'sendOnly' } };
  assert.deepEqual(r(irLight, 'power'), { control: 'ir:fan-light', button: 'light' });
  assert.deepEqual(r(irLight, 'off'), { control: 'ir:fan-light', button: 'light-off' });
  assert.deepEqual(r(irLight, 'off', 'timer'), { control: 'ir:fan-light', button: 'light-off' });
  assert.deepEqual(r(make('fan', ['ir:fan-light']), 'power'), { control: 'ir:fan-light', button: 'fan' });
  assert.deepEqual(r(make('fan', ['ir:fan-light']), 'light'), { control: 'ir:fan-light', button: 'light' });
  // a button with two roles, listed once per role: the light finds its «all off»
  assert.deepEqual(r(make('light', ['rf:all-off'], ['light.x']), 'off'), { control: 'rf:all-off', button: 'all-off' });
  assert.deepEqual(r(make('light', ['rf:all-off'], ['light.x']), 'power'), {
    control: 'rf:all-off',
    button: 'light-on',
  });
  // other functions of the mockup's catalogue that serve a key: «Un modo (Frío)», Lamas › Oscilar (an option,
  // so a timer presses it too) and a fan's night mode on a purifier
  const one = (type, fn, key, use) => resolveKey(make(type, ['ir:x']), key, () => [b('x', fn)], use);
  assert.deepEqual(one('ac', 'oneMode', 'cool'), { control: 'ir:x', button: 'x' });
  assert.deepEqual(one('ac', 'vane.swing', 'swing'), { control: 'ir:x', button: 'x' });
  assert.deepEqual(one('ac', 'vane.swing', 'swing', 'timer'), { control: 'ir:x', button: 'x' });
  assert.deepEqual(one('purifier', 'fanMode.night', 'night'), { control: 'ir:x', button: 'x' });
});

test('services with values are stage 4 data: they complete «Completo» of an air or a purifier only of HA', () => {
  for (const [key, byDomain] of Object.entries(KEY_VALUE_SERVICES)) {
    assert.ok(
      Object.values(TYPE_KEYS).some(keys => Object.hasOwn(keys, key)),
      key,
    );
    for (const domain of Object.keys(byDomain)) assert.ok(['climate', 'fan'].includes(domain), `${key} ${domain}`);
  }
  const served = (key, domain) =>
    Object.hasOwn(KEY_SERVICES[key] || {}, domain) || Object.hasOwn(KEY_VALUE_SERVICES[key] || {}, domain);
  for (const key of FULL_KEYS.ac) assert.ok(served(key, 'climate'), key);
  // a purifier's night mode by any of its usual names (Xiaomi's is «Silent»)
  assert.deepEqual(KEY_VALUE_SERVICES.night.fan, { service: 'set_preset_mode', presets: ['sleep', 'night', 'silent'] });
  for (const key of FULL_KEYS.purifier) assert.ok(served(key, 'fan'), key);
  // a fan's light is its own light entity, not a service of the fan
  assert.deepEqual(
    FULL_KEYS.fan.filter(key => !served(key, 'fan')),
    ['light'],
  );
});

/** The RF role names the browser may read for a light part on a symbol that is not a light (resolveKey). */
const LIGHT_READINGS = ['lightOn', 'lightOn.on', 'lightOn.off'];

test('every function a key looks for is one the FN catalogue or an RF role gives', () => {
  for (const [type, keys] of Object.entries(TYPE_KEYS))
    for (const [key, fns] of Object.entries(keys))
      for (const fn of fns) assert.ok(isButtonFunction(fn), `${type} ${key} ${fn}`);
  for (const [id, control] of Object.entries(HA.controls))
    for (const b of control.buttons) {
      assert.ok(isButtonFunction(b.fn), `${id} ${b.id} ${b.fn}`);
      // `label` is optional: when there, a text, right after the id (ControlButton)
      const label = 'label' in b ? ['label'] : [];
      assert.deepEqual(
        Object.keys(b),
        ['id', ...label, 'fn', 'part', 'partKind', 'partEntity', 'hasSignal'],
        `${id} ${b.id}`,
      );
      if (label.length) assert.equal(typeof b.label, 'string', `${id} ${b.id} label`);
    }
  // the names the first table had, which no button can have
  for (const fn of ['light', 'light.on', 'fanMode.auto', 'fanMode.favorite', 'speed.x', 'acMode.cool.x', 'coverPad'])
    assert.equal(isButtonFunction(fn), false, fn);
  // a level sent by advancing or cyclic options are one button, the bare id; no key uses them
  for (const fn of ['speed', 'fanMode', 'numpad.0_9']) assert.equal(isButtonFunction(fn), true, fn);
  // every RF role gives a function, and a light part's read on a fan is one too
  for (const roles of Object.values(RF_ROLE_FUNCTIONS))
    for (const fn of Object.values(roles)) assert.ok(isButtonFunction(fn), fn);
  for (const fn of LIGHT_READINGS) assert.ok(isButtonFunction(fn), fn);
  // the toggles a timer never presses blindly are the bare FN toggles the keys use
  const bare = Object.values(TYPE_KEYS)
    .flatMap(keys => Object.values(keys).flat())
    .filter(fn => !fn.includes('.') && BUTTON_FUNCTIONS[fn][0] === 'toggle');
  assert.deepEqual([...new Set(bare)].sort(), [...TOGGLE_FUNCTIONS].sort());
});

test('the server stores only the functions the shared catalogue allows', () => {
  // the same names test_app_validation.py checks with is_button_function
  for (const fn of SHARED.functions.valid) assert.equal(isButtonFunction(fn), true, fn);
  for (const fn of SHARED.functions.invalid) assert.equal(isButtonFunction(fn), false, JSON.stringify(fn));
  // a value sent by level names the level, with its decimals (docs/app-schema.md, «A function and its parts»)
  assert.ok(isButtonFunction('temp.24.5') && isButtonFunction('fanSpeed6.6') && !isButtonFunction('acMode.24'));
  for (const fn of [null, undefined, 3, ['power']]) assert.equal(isButtonFunction(fn), false, String(fn));
});

test('in a timer a key never toggles blindly', () => {
  const doc = read(BASES['world-demo']);
  const symbol = id => doc.symbols.find(s => s.id === id);
  const spare = {
    'ir:fan-light': [loose('light', 'lightOn'), loose('light-on', 'lightOn.on')],
    'ir:robot': [loose('clean', 'clean')],
    'ir:robot-2': [loose('clean', 'clean'), loose('start', 'clean.start')],
    'ir:air': [loose('on-off', 'power'), loose('swing', 'swing'), loose('eco', 'eco')],
    'ir:fan': [loose('on-off', 'power'), loose('dir', 'direction')],
  };
  const bo = control => spare[control] ?? buttonsOf(control);
  const timer = (s, key = 'power') => resolveKey(s, key, bo, 'timer');
  const block = (s, key) => resolveKey(s, key, bo);
  const known = { entity: '', attribute: '', readingType: 'measured', sensor: 'sensor.den_ac_power', threshold: 10 };
  const make = (type, controls, entities = []) => ({ type, controls, entities, stateSource: known });
  // power turns on: a «power.on» button, else the main entity's turn_on, even beside a toggle
  assert.deepEqual(timer(symbol('office-ac')), { control: 'ir:office-ac', button: 'encender' });
  assert.deepEqual(timer(symbol('lounge-ac')), { entity: 'climate.lounge_ac', service: 'turn_on' });
  assert.deepEqual(block(symbol('lounge-ac'), 'power'), { control: 'ir:lounge-ac', button: 'power' });
  assert.deepEqual(timer(make('ac', [], ['climate.lounge_ac'])), { entity: 'climate.lounge_ac', service: 'turn_on' });
  assert.deepEqual(timer(symbol('kitchen-tv')), { entity: 'remote.kitchen_tv', service: 'turn_on' });
  assert.deepEqual(timer(symbol('reading-lamp')), { entity: 'light.reading_lamp', service: 'turn_on' });
  assert.deepEqual(timer(symbol('ceiling-fan')), { entity: 'fan.ceiling_fan', service: 'turn_on' });
  // off turns off: a «power.off» button, else the main entity's turn_off
  assert.deepEqual(timer(symbol('office-ac'), 'off'), { control: 'ir:office-ac', button: 'apagar' });
  assert.deepEqual(timer(symbol('ceiling-fan'), 'off'), { control: 'rf:ceiling-fan', button: 'fan-off' });
  assert.deepEqual(timer(symbol('den-tv'), 'off'), { control: 'ir:den-tv', button: 'off' });
  assert.deepEqual(timer(symbol('lounge-ac'), 'off'), { entity: 'climate.lounge_ac', service: 'turn_off' });
  // an IR air with only a toggle and no state: neither power nor off in its timers; the toggle in its blocks
  assert.equal(symbol('den-ac').stateSource.readingType, 'sendOnly');
  assert.equal(timer(symbol('den-ac')), null);
  assert.equal(timer(symbol('den-ac'), 'off'), null);
  assert.deepEqual(block(symbol('den-ac'), 'power'), { control: 'ir:den-ac', button: 'on-off' });
  assert.equal(block(symbol('den-ac'), 'off'), null);
  // the same air with a measured state: the toggle, pressed only if the air is off (power) or on (off) then
  const measured = { ...symbol('den-ac'), stateSource: known };
  assert.deepEqual(timer(measured), { control: 'ir:den-ac', button: 'on-off', when: 'off' });
  assert.deepEqual(timer(measured, 'off'), { control: 'ir:den-ac', button: 'on-off', when: 'on' });
  // keys that only toggle are left out of timers, even with a known state; a direct button serves
  assert.deepEqual(block(symbol('ceiling-fan'), 'light'), { control: 'rf:ceiling-fan', button: 'lamp' });
  assert.equal(timer(symbol('ceiling-fan'), 'light'), null);
  assert.deepEqual(block(make('fan', ['ir:fan-light']), 'light'), { control: 'ir:fan-light', button: 'light' });
  assert.deepEqual(timer(make('fan', ['ir:fan-light']), 'light'), { control: 'ir:fan-light', button: 'light-on' });
  assert.deepEqual(block(make('robot', ['ir:robot']), 'clean'), { control: 'ir:robot', button: 'clean' });
  assert.equal(timer(make('robot', ['ir:robot']), 'clean'), null);
  assert.deepEqual(timer(make('robot', ['ir:robot'], ['vacuum.spare']), 'clean'), {
    entity: 'vacuum.spare',
    service: 'start',
  });
  assert.deepEqual(timer(make('robot', ['ir:robot-2']), 'clean'), { control: 'ir:robot-2', button: 'start' });
  assert.deepEqual(block(make('robot', ['ir:robot-2']), 'clean'), { control: 'ir:robot-2', button: 'clean' });
  assert.deepEqual(block(symbol('lounge-tv'), 'mute'), { control: 'ir:lounge-tv', button: 'mute' });
  assert.equal(timer(symbol('lounge-tv'), 'mute'), null);
  for (const key of ['swing', 'eco']) {
    assert.deepEqual(block(make('ac', ['ir:air']), key), { control: 'ir:air', button: key });
    assert.equal(timer(make('ac', ['ir:air']), key), null, key);
  }
  assert.deepEqual(block(make('fan', ['ir:fan']), 'direction'), { control: 'ir:fan', button: 'dir' });
  assert.equal(timer(make('fan', ['ir:fan']), 'direction'), null);
  // the other keys are the same in a timer
  assert.deepEqual(timer(symbol('office-ac'), 'temp_down'), { control: 'ir:office-ac', button: 'temp-2' });
  assert.deepEqual(timer(symbol('den-ac'), 'cool'), { control: 'ir:den-ac', button: 'mode-cool' });
  assert.deepEqual(timer(symbol('lounge-blind'), 'close'), { control: 'rf:lounge-blind', button: 'down' });
  assert.deepEqual(timer(symbol('vacuum'), 'clean'), { entity: 'vacuum.vacuum_robot', service: 'start' });
  assert.deepEqual(timer(symbol('vacuum'), 'dock'), { entity: 'vacuum.vacuum_robot', service: 'return_to_base' });
  // no service a timer calls toggles, and the cover type, which has no power, has no toggle either
  for (const [key, services] of Object.entries(KEY_SERVICES))
    if (key !== 'power') for (const service of Object.values(services)) assert.notEqual(service, 'toggle', key);
  for (const t of Object.values(TIMER_KEYS))
    for (const service of Object.values(t.services)) assert.notEqual(service, 'toggle');
  assert.equal(Object.hasOwn(KEY_SERVICES.power, 'cover'), false);
});
