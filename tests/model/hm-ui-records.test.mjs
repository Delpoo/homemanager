// What Home Assistant recorded, for the charts (src/hm-ui/model/records.ts, docs/hm-ui-model.md «Records»), over the
// invented demo home and a server that is a function here. A stretch nobody recorded is never filled in.
import assert from 'node:assert/strict';
import { afterEach, beforeEach, mock, test } from 'node:test';
import { refusal } from '../../.work/hm-ui/adapter/test-entry.js';
import { createModel } from '../../.work/hm-ui/model/model.js';
import { ANSWER_MS, createRecords, measure, stretches } from '../../.work/hm-ui/model/test-entry.js';
import { demoWorld } from '../hm-ui/demo-world.mjs';

const HOUR = 3_600_000;
const NOW = new Date(2026, 0, 15, 10, 30).getTime();
beforeEach(() => mock.timers.enable({ apis: ['setTimeout', 'Date'], now: NOW }));
afterEach(() => mock.timers.reset());
const settle = async () => {
  for (let i = 0; i < 4; i++) await new Promise(r => setImmediate(r));
};
const POWER = 'sensor.main_meter_power';
const number = v => (v === null ? null : Number(v));

function lab(answer) {
  const world = demoWorld();
  const model = createModel(world);
  const sent = [];
  const it = { model, sent, told: 0, answer };
  const send = async message => {
    sent.push(message);
    return it.answer(message);
  };
  it.records = createRecords({ model, send });
  it.records.subscribe(() => it.told++);
  it.report = (id, change) => {
    const was = world.ha.states[id];
    world.ha.states = { ...world.ha.states, [id]: { ...was, ...change } };
    model.replaceWorld(world);
    it.records.check();
  };
  return it;
}
const rows = (id, ...list) => ({ [id]: list.map(([ago, s, a]) => ({ s, a: a ?? {}, lu: (NOW - ago * HOUR) / 1000 })) });

test('a stretch is the mean of what was so, for as long as it was, and null where nobody knows', () => {
  const marks = [
    { at: 0, value: '10' },
    { at: 30, value: '20' },
    { at: 60, value: null },
    { at: 150, value: '40' },
  ];
  const at = (from, to, now = 1000) => measure(marks, { from, to }, now, number);
  assert.deepEqual(at(0, 60), { mean: 15, min: 10, max: 20, known: 60 });
  assert.deepEqual(at(0, 100), { mean: 15, min: 10, max: 20, known: 60 });
  assert.deepEqual(at(60, 150), { mean: null, min: null, max: null, known: 0 });
  // what is still so lasts until now, not until the end of the stretch
  assert.deepEqual(at(100, 300, 200), { mean: 40, min: 40, max: 40, known: 50 });
  assert.deepEqual(at(300, 400, 200), { mean: null, min: null, max: null, known: 0 });
  // said this very moment: seen, but for no time yet
  assert.deepEqual(at(0, 300, 150), { mean: 15, min: 10, max: 40, known: 60 });
  // and so it was when this device's clock went back a little since; a stretch to come has nothing
  assert.deepEqual(at(0, 300, 140), { mean: 15, min: 10, max: 40, known: 60 });
  assert.deepEqual(at(200, 300, 160), { mean: null, min: null, max: null, known: 0 });
  assert.equal(measure([], { from: 0, to: 10 }, 10, number).mean, null);
});

test('the stretches follow this device’s calendar and end with the one now running', () => {
  const hour = (d, h) => new Date(2026, 0, d, h).getTime();
  const [today, day, week, month] = ['today', '24h', '7d', '30d'].map(s => stretches(s, NOW));
  assert.deepEqual([today.length, today[0].from, today[23].to], [24, hour(15, 0), hour(16, 0)]);
  assert.deepEqual([day.length, day[0].from, day[23]], [24, hour(14, 11), { from: hour(15, 10), to: hour(15, 11) }]);
  assert.deepEqual([week.length, week[0].from, week[6]], [7, hour(9, 0), { from: hour(15, 0), to: hour(16, 0) }]);
  assert.deepEqual([month.length, month[29].to], [30, hour(16, 0)]);
  const fives = stretches('1h', NOW);
  assert.equal(fives.length, 12, 'the last hour, by its five minutes');
  assert.ok(fives.every((p, k) => p.to - p.from === 5 * 60_000 && (!k || p.from === fives[k - 1].to)));
  assert.ok(fives.at(-1).from <= NOW && NOW < fives.at(-1).to);
  const halves = stretches('24h', NOW, 2);
  assert.deepEqual([halves.length, halves[1].to], [48, day[0].to]);
});

test('it is asked once, only reads, and what the states say goes on from there', async () => {
  const it = lab(() => rows(POWER, [25, '100'], [5, 'unavailable'], [4, '300']));
  assert.equal(it.records.of(POWER, '', '24h').phase, 'waiting');
  await settle();
  const { phase, marks } = it.records.of(POWER, '', '24h');
  assert.equal(phase, 'known');
  const values = marks.map(m => [(NOW - m.at) / HOUR, m.value]);
  // the demo home's meter says 640 W now
  assert.deepEqual(values, [
    [25, '100'],
    [5, null],
    [4, '300'],
    [0, '640'],
  ]);
  mock.timers.tick(HOUR);
  it.report(POWER, { state: '900' });
  it.report('sensor.hall_temperature', { state: '30' });
  assert.deepEqual(it.records.of(POWER, '', '24h').marks.at(-1), { at: NOW + HOUR, value: '900' });
  assert.equal(it.told, 2);
  it.report(POWER, { state: 'unavailable' });
  assert.equal(it.records.of(POWER, '', '24h').marks.at(-1).value, null);
  assert.deepEqual(
    it.sent.map(m => [m.type, m.entity_ids, m.no_attributes]),
    [['history/history_during_period', [POWER], true]],
  );
});

test('an attribute is read from the attributes, and an entity that was away had none', async () => {
  const a = t => ({ current_temperature: t });
  const it = lab(() => rows('climate.lounge_ac', [9, 'cool', a(22)], [6, 'unavailable', a(22)], [3, 'off', {}]));
  it.records.of('climate.lounge_ac', 'current_temperature', '7d');
  await settle();
  const { marks } = it.records.of('climate.lounge_ac', 'current_temperature', '7d');
  assert.deepEqual(
    marks.slice(0, 3).map(m => m.value),
    [22, null, null],
  );
  assert.equal(it.sent[0].no_attributes, false);
});

test('a month of what is measured is its hourly means, and an hour with none is unknown', async () => {
  const cut = Math.floor(NOW / HOUR - 2) * HOUR;
  const it = lab(m =>
    m.type.startsWith('recorder/')
      ? {
          [POWER]: [
            { start: cut - 4 * HOUR, end: cut - 3 * HOUR, mean: 50 },
            { start: cut - 3 * HOUR, end: cut - 2 * HOUR, mean: 70 },
            { start: cut - HOUR, end: cut, mean: 90 },
          ],
        }
      : { [POWER]: [{ s: '640', a: {}, lu: cut / 1000 }] },
  );
  it.report(POWER, { attributes: { ...it.model.ha().states[POWER].attributes, state_class: 'measurement' } });
  it.records.of(POWER, '', '30d');
  await settle();
  const { marks } = it.records.of(POWER, '', '30d');
  assert.deepEqual(
    marks.map(m => [(m.at - cut) / HOUR, m.value]),
    [
      [-4, 50],
      [-3, 70],
      [-2, null],
      [-1, 90],
      [0, null],
      [0, '640'],
    ],
  );
  assert.deepEqual(it.sent.map(m => m.type).sort(), [
    'history/history_during_period',
    'recorder/statistics_during_period',
  ]);
});

test('nothing recorded, refused, not answered and answered nonsense are each told apart, with nothing made up', async () => {
  const said = async answer => {
    const it = lab(answer);
    it.records.of('sensor.nobody', '', '24h');
    await settle();
    mock.timers.tick(ANSWER_MS);
    const { phase, code, marks } = it.records.of('sensor.nobody', '', '24h');
    return [phase, code, marks.length];
  };
  assert.deepEqual(await said(() => ({})), ['none', '', 0]);
  assert.deepEqual(await said(() => Promise.reject(refusal('unknown_command'))), ['failed', 'unknown_command', 0]);
  assert.deepEqual(await said(() => new Promise(() => {})), ['failed', 'no_answer', 0]);
  for (const odd of [null, [], { 'sensor.nobody': 'x' }, { 'sensor.nobody': [{ s: '1' }] }])
    assert.deepEqual(await said(() => odd), ['failed', 'invalid_answer', 0]);
});

test('what failed is asked again a minute later at the earliest, and only when a chart is there', async () => {
  const it = lab(() => Promise.reject(refusal('home_assistant_error')));
  const look = () => it.records.of(POWER, '', '24h').phase;
  look();
  await settle();
  it.report(POWER, { state: '10' });
  assert.equal(look(), 'failed');
  mock.timers.tick(61_000);
  assert.equal(it.sent.length, 1);
  it.answer = () => rows(POWER, [3, '5']);
  assert.equal(look(), 'failed');
  await settle();
  assert.deepEqual([look(), it.sent.length], ['known', 2]);
});

test('while the connection is lost nobody knows, and once it is back what was missed is read', async () => {
  const it = lab(() => rows(POWER, [3, '640']));
  it.records.of(POWER, '', '24h');
  await settle();
  mock.timers.tick(HOUR);
  it.records.lost();
  it.report(POWER, { state: '700' });
  const lost = it.records.of(POWER, '', '24h').marks;
  assert.deepEqual(lost.at(-1), { at: NOW + HOUR, value: null });
  it.answer = () => rows(POWER, [3, '640'], [-1.5, '700']);
  it.records.back();
  await settle();
  const back = it.records.of(POWER, '', '24h').marks;
  assert.deepEqual(
    back.map(m => m.value),
    ['640', '700'],
  );
  assert.equal(it.sent.length, 2);
});

test('each value of a symbol says where it is recorded, or that nothing records it', () => {
  const { model } = lab();
  const where = (id, field) => {
    const r = model.recorded(id, field);
    return r && [r.entity, r.attribute].filter(Boolean).join(' ');
  };
  assert.equal(where('lounge-ac', 'set'), 'climate.lounge_ac temperature');
  assert.equal(where('main-meter', 'power'), POWER);
  assert.equal(where('main-meter', 'temp'), null);
  assert.equal(where('office-ac', 'power'), 'sensor.office_ac_power', 'the plug its state is measured by');
  assert.equal(where('lounge-ac', 'power'), null);
  assert.equal(where('nobody', 'on'), null);
  const door = model.recorded('back-door', 'on');
  assert.deepEqual([door.entity, ...['on', 'off', null].map(door.read)], ['binary_sensor.back_door', 1, 0, null]);
  // only what it was sent is known of it
  assert.equal(where('desk-light', 'on'), null);
  const kw = { ...model.ha().states, 'sensor.kw': { state: '1.5', attributes: { unit_of_measurement: 'kW' } } };
  model.replaceWorld({ home: model.home(), ha: { ...model.ha(), states: kw } });
  assert.deepEqual(
    [model.recordedValue('sensor.kw', '').read('1.5'), model.recordedValue('sensor.kw', '').power],
    [1500, true],
  );
  assert.equal(model.recordedValue('sensor.nobody', ''), null);
});
