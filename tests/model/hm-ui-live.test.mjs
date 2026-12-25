// What Uso shows of each device (`liveValues`, docs/hm-ui-model.md «Live values»): only what Home Assistant's states
// say, by the symbol's state source, and null where nobody says it. Every home and value is invented.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { KEYS, createModel, reportedOn } from '../../.work/hm-ui/model/model.js';

const text = rel => readFileSync(new URL(`../../${rel}`, import.meta.url), 'utf8');
const HOME = JSON.parse(text('tests/fixtures/world-demo.json'));
const HA = JSON.parse(text('tests/fixtures/world-demo-ha.json'));
const copy = v => JSON.parse(JSON.stringify(v));

/**
 * The live values of the demo home with these entities changed (null: gone), this patch of the symbol and what the
 * server assumes of the symbols that only send.
 */
function values(id, states = {}, symbol = {}, assumed = undefined) {
  const home = copy(HOME);
  const ha = copy(HA);
  Object.assign(
    home.symbols.find(s => s.id === id),
    symbol,
  );
  for (const [entity, state] of Object.entries(states))
    if (state === null) delete ha.states[entity];
    else ha.states[entity] = { attributes: {}, ...state };
  return createModel({ home, ha, images: {}, assumed }).liveValues(id);
}
const picked = (all, like) => Object.fromEntries(Object.keys(like).map(k => [k, all[k]]));
const says = (id, like, ...rest) => assert.deepEqual(picked(values(id, ...rest), like), like, id);

test('each type of device gives what its entities report in the demo home', () => {
  says('lounge-ac', { on: true, mode: 'cool', set: 23, temp: 24.2, humidity: null, fan: null, swing: null });
  says('office-ac', { on: false, mode: null, set: 22, temp: null, power: 3 });
  says('reading-lamp', { on: true, bri: 50, ct: null });
  says('lounge-tv', { on: false, vol: null, mute: null, source: null, sources: [] });
  says('den-tv', { on: true, source: null });
  says('ceiling-fan', { on: true, speed: 50, light: false, oscillate: null });
  says('tower-fan', { on: false, speed: 0, light: null });
  says('vacuum', { on: false, state: 'docked', cleaning: false, battery: 90, suction: null });
  says('mop', { state: 'docked', battery: null });
  says('lounge-blind', { on: true, pos: 80, tilt: null });
  says('office-shutter', { on: false, pos: 0 });
  says('den-purifier', { on: true, pm: 8, speed: 30 });
  says('back-door', { on: false, battery: null });
  says('hall-climate', { temp: 21.5, tempUnit: '°C', humidity: 48, battery: null });
  says('main-meter', { power: 640 });
  says('freezer', { temp: -18, power: null });
  says('herb-pot', { moisture: 35 });
  says('basil', { state: 'ok', moisture: 38 });
  says('boiler', { on: false });
});

test('what Home Assistant has more to say about is read too', () => {
  const climate = {
    state: 'heat_cool',
    attributes: {
      temperature: 21.5,
      current_temperature: 20,
      current_humidity: 44,
      fan_mode: 'low',
      swing_mode: 'off',
    },
  };
  // the symbol's own thermometer comes before the air's
  says(
    'lounge-ac',
    { on: true, mode: 'auto', set: 21.5, temp: 24.2, humidity: 44, fan: 'low', swing: false },
    { 'climate.lounge_ac': climate },
  );
  says('lounge-ac', { temp: 20 }, { 'climate.lounge_ac': climate, 'sensor.lounge_temperature': null });
  says('lounge-ac', { mode: 'fan' }, { 'climate.lounge_ac': { state: 'fan_only' } });
  const lamp = attributes => ({ 'light.reading_lamp': { state: 'on', attributes } });
  says('reading-lamp', { bri: 100, ct: 2700 }, lamp({ brightness: 255, color_temp_kelvin: 2700 }));
  says('reading-lamp', { bri: null, ct: 4000 }, lamp({ color_temp: 250 }));
  says(
    'lounge-tv',
    { on: true, vol: 35, mute: true, source: 'HDMI 2', sources: ['TV', 'HDMI 2'] },
    {
      'media_player.lounge_tv': {
        state: 'playing',
        attributes: { volume_level: 0.35, is_volume_muted: true, source: 'HDMI 2', source_list: ['TV', 'HDMI 2'] },
      },
    },
  );
  // closed is 0 % by itself; open without a position does not say how much
  says('lounge-blind', { on: false, pos: 0 }, { 'cover.lounge_blind': { state: 'closed' } });
  says('lounge-blind', { on: true, pos: null }, { 'cover.lounge_blind': { state: 'open' } });
  says(
    'vacuum',
    { on: true, cleaning: true, suction: 'Turbo', battery: 71 },
    {
      'vacuum.vacuum_robot': { state: 'cleaning', attributes: { fan_speed: 'Turbo', battery_level: 71 } },
      'sensor.vacuum_robot_battery': null,
    },
  );
  says(
    'main-meter',
    { power: 1250 },
    { 'sensor.main_meter_power': { state: '1.25', attributes: { unit_of_measurement: 'kW' } } },
  );
  says(
    'hall-climate',
    { temp: 70, tempUnit: '°F' },
    { 'sensor.hall_temperature': { state: '70', attributes: { unit_of_measurement: '°F' } } },
  );
});

test('what nobody reports is null for every device: gone, unavailable (whatever it kept) or unknown', () => {
  const quiet = {
    gone: () => null,
    unavailable: s => ({ ...s, state: 'unavailable' }),
    unknown: () => ({ state: 'unknown', attributes: {} }),
  };
  for (const [how, change] of Object.entries(quiet))
    for (const { id, type } of HOME.symbols) {
      const all = values(id, Object.fromEntries(Object.entries(HA.states).map(([e, s]) => [e, change(s)])));
      const said = Object.entries(all).filter(([k, v]) => v !== null && !['tempUnit', 'sources'].includes(k));
      assert.deepEqual(said, [], `${type} ${id}, ${how}`);
      assert.deepEqual([all.tempUnit, all.sources], ['°C', []], id);
    }
  // one entity away leaves the others' values
  says('hall-climate', { temp: null, humidity: 48 }, { 'sensor.hall_temperature': { state: 'unavailable' } });
  says('lounge-ac', { on: null, set: null, temp: 24.2 }, { 'climate.lounge_ac': { state: 'unavailable' } });
});

test('on and off follow the state source: measured by its power, never guessed when it only sends', () => {
  const sensor = (state, unit = 'W') => ({
    'sensor.office_ac_power': { state, attributes: { unit_of_measurement: unit } },
  });
  // 25 W is this symbol's threshold: exactly it is not above it
  says('office-ac', { on: false, power: 25 }, sensor('25'));
  says('office-ac', { on: true, power: 26 }, sensor('26'));
  says('office-ac', { on: true, power: 800 }, sensor('0.8', 'kW'));
  says('office-ac', { on: null, power: null, set: 22 }, sensor('unavailable'));
  for (const id of ['den-ac', 'desk-light', 'fridge']) says(id, { on: null });
  // an entity of its own does not make a device that only sends known
  const sendOnly = { ...HOME.symbols.find(s => s.id === 'reading-lamp').stateSource, readingType: 'sendOnly' };
  says('reading-lamp', { on: null, bri: 50 }, {}, { stateSource: sendOnly });
  const attribute = { ...sendOnly, readingType: 'reported', entity: 'climate.lounge_ac', attribute: 'aux' };
  const aux = v => ({ 'climate.lounge_ac': { state: 'off', attributes: { aux: v } } });
  says('lounge-ac', { on: true }, aux('on'), { stateSource: attribute });
  says('lounge-ac', { on: false }, aux(false), { stateSource: attribute });
  says('lounge-ac', { on: null }, aux('warming'), { stateSource: attribute });
  says('lounge-ac', { on: null }, {}, { stateSource: { ...attribute, entity: '', attribute: '' } });
});

const SINCE = '2026-01-01T10:00:00+00:00';

test('what a device that only sends was last sent is assumed, never known; with nothing sent it is neither', () => {
  const sent = on => ({ 'den-ac': { on, at: SINCE } });
  says('den-ac', { on: null, assumed: null });
  says('den-ac', { on: null, assumed: { on: true, at: SINCE }, set: null, mode: null }, {}, {}, sent(true));
  says('den-ac', { on: null, assumed: { on: false, at: SINCE } }, {}, {}, sent(false));
  says('desk-light', { on: null, assumed: null }, {}, {}, sent(true));
  // the symbol was given a state to read and the server has not heard yet: what it assumed says nothing of it
  const { stateSource } = HOME.symbols.find(s => s.id === 'lounge-ac');
  says('den-ac', { on: true, assumed: null }, {}, { stateSource }, sent(false));
  says('den-ac', { on: null, assumed: null }, { 'climate.lounge_ac': null }, { stateSource }, sent(false));
});

test('an entity that says it assumes its own state confirms nothing either', () => {
  const fan = (state, more) => ({ 'fan.ceiling_fan': { state, attributes: { percentage: 50, ...more } } });
  says('ceiling-fan', { on: true, assumed: null }, fan('on', { assumed_state: false }));
  says('ceiling-fan', { on: null, assumed: { on: true, at: null }, speed: 50 }, fan('on', { assumed_state: true }));
  says('ceiling-fan', { on: null, assumed: { on: false, at: null } }, fan('off', { assumed_state: true }));
  // nothing sent yet, or away
  for (const state of ['unknown', 'unavailable'])
    says('ceiling-fan', { on: null, assumed: null }, fan(state, { assumed_state: true }));
  // the power of a sensor of its own is a measure whatever its entity assumes
  const air = { state: 'cool', attributes: { assumed_state: true } };
  says('office-ac', { on: false, assumed: null }, { 'climate.office_ac': air });
});

test('the model tells who shows a symbol when what is assumed of it changes, and only then', () => {
  const model = createModel({ home: copy(HOME), ha: copy(HA), images: {} });
  const told = [];
  model.subscribe(KEYS.assumed, changed => told.push([...changed].sort()));
  const assumed = { 'den-ac': { on: true, at: SINCE } };
  model.replaceWorld({ assumed });
  model.replaceWorld({ assumed: copy(assumed) });
  assert.deepEqual(told.splice(0), [['assumed', 'symbol:den-ac']]);
  assert.deepEqual(model.liveValues('den-ac').assumed, { on: true, at: SINCE });
  model.replaceWorld({ ha: copy(HA) });
  assert.ok(model.liveValues('den-ac').assumed, 'a world that does not say leaves it');
  model.replaceWorld({ assumed: null });
  assert.equal(model.liveValues('den-ac').assumed, null);
  assert.deepEqual(told, [['assumed', 'symbol:den-ac']]);
});

test('the alerts are the server’s list: null until it says, and none is a list too', () => {
  const model = createModel({ home: copy(HOME), ha: copy(HA), images: {} });
  const told = [];
  model.subscribe(KEYS.alerts, changed => told.push([...changed]));
  assert.equal(model.alerts(), null);
  const alert = { id: 'rule:x', kind: 'rule', name: 'X', severity: 'warn', symbol: '', since: SINCE };
  for (const alerts of [[], [], [{ ...alert, silencedUntil: null }], null]) model.replaceWorld({ alerts });
  assert.equal(model.alerts(), null);
  assert.deepEqual(told, [['alerts'], ['alerts'], ['alerts']]);
});

test('a state is read as on or off with the server’s own words', () => {
  const py = text('custom_components/homemanager/state_source.py');
  const words = name =>
    [...py.match(new RegExp(`^${name} = frozenset\\(\\{([^}]*)\\}`, 'm'))[1].matchAll(/"([a-z_]+)"/g)].map(m => m[1]);
  const on = words('_ON_WORDS');
  const off = words('_OFF_WORDS');
  assert.ok(on.length > 20 && off.length > 10);
  for (const w of on) assert.equal(reportedOn('sensor.x', w, true), true, w);
  for (const w of off) assert.equal(reportedOn('sensor.x', w, true), false, w);
  for (const w of ['', 'none', 'unknown', 'unavailable', 'something else'])
    assert.equal(reportedOn('sensor.x', w, true), null, w);
  // a domain's own words first, only for its main state
  assert.equal(reportedOn('climate.x', 'preheating', true), true);
  assert.equal(reportedOn('climate.x', 'preheating', false), null);
  assert.equal(reportedOn('media_player.x', 'idle', true), true);
  assert.equal(reportedOn('vacuum.x', 'error', true), false);
  assert.equal(reportedOn('sensor.x', '0.0', true), false);
  assert.equal(reportedOn('sensor.x', 12, true), true);
});

test('the model gives them for the states it has now, of a symbol or of an entity by its id', () => {
  const model = createModel({ home: copy(HOME), ha: copy(HA), images: {} });
  assert.equal(model.liveValues('nobody'), null);
  assert.equal(model.liveValues('switch.nobody'), null);
  assert.equal(model.liveValues('light.reading_lamp').on, true);
  assert.equal(model.liveValues('reading-lamp').bri, 50);
  const ha = copy(HA);
  ha.states['light.reading_lamp'] = { state: 'off', attributes: {} };
  model.replaceWorld({ ha });
  for (const id of ['reading-lamp', 'light.reading_lamp'])
    assert.deepEqual(picked(model.liveValues(id), { on: 0, bri: 0 }), { on: false, bri: null });
});
