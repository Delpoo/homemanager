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
  VOCABULARIES,
  designButtonIds,
  homeBytes,
  proposeSymbolType,
  validateHome,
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
    } else throw new Error(`unknown edit in ${c.name}`);
  }
  if (c.pad) doc.padding = 'x'.repeat(c.pad);
  return doc;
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
          'timerShortcuts',
          'settings',
        ].map(k => [k, 'required']),
      )
      .sort((a, b) => (a.join(' ') < b.join(' ') ? -1 : 1)),
  );
});

test('the limits and lists match the shared copy the Python validator reads', () => {
  assert.equal(SHARED.schemaVersion, SCHEMA_VERSION);
  assert.deepEqual(SHARED.limits, { ...LIMITS });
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
